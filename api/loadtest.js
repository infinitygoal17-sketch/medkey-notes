/* Load test for the exam block. Preview branch only, never merged.
   Simulates N students against Supabase with the same calls /api/exam makes,
   on a hidden test exam, and stores the numbers on that exam row. */
import crypto from 'node:crypto';

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json', 'Content-Type': 'application/json' };
const GATE = '5cc84cc545fb10adc7ab42fe86b384c6ae8c39ed9fdd985476a349090c22fa1f';
const sleep = ms => new Promise(r => setTimeout(r, ms));

export const config = { maxDuration: 300 };

export default async function handler(req, res) {
    const url = new URL(req.url, 'http://x');
    const key = String(url.searchParams.get('key') || '');
    if (crypto.createHash('sha256').update(key).digest('hex') !== GATE) { res.status(404).end(); return; }
    const N = Math.min(Number(url.searchParams.get('n')) || 500, 1000);
    const startSpread = (Number(url.searchParams.get('spread')) || 60) * 1000;   // starts spread over this
    const saveEvery = (Number(url.searchParams.get('every')) || 30) * 1000;     // save interval per student
    const runFor = (Number(url.searchParams.get('run')) || 180) * 1000;         // whole test length before submits
    const label = String(url.searchParams.get('label') || 'run');

    const stats = {};
    const rec = (kind, ms, ok, code) => {
        const s = stats[kind] || (stats[kind] = { n: 0, err: 0, codes: {}, t: [] });
        s.n++; if (!ok) { s.err++; s.codes[code] = (s.codes[code] || 0) + 1; } s.t.push(ms);
    };
    const call = async (kind, path, init = {}, base = '/rest/v1/') => {
        const t0 = Date.now();
        try {
            const r = await fetch(`${SB}${base}${path}`, { ...init, headers: { ...H, ...(init.headers || {}) }, signal: AbortSignal.timeout(8000) });
            const txt = await r.text();
            rec(kind, Date.now() - t0, r.ok, r.status);
            return r.ok ? (txt ? JSON.parse(txt) : null) : null;
        } catch (e) { rec(kind, Date.now() - t0, false, e && e.name === 'TimeoutError' ? 'timeout' : 'net'); return null; }
    };

    /* the hidden test exam */
    const real = await call('setup', 'exams?select=questions&slug=eq.pharma-1&limit=1');
    const qs = (real && real[0] && real[0].questions) || [];
    const slug = 'loadtest-' + Date.now();
    const ex = await call('setup', 'exams', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ slug, title: 'Load test (hidden)', published: false, duration_min: 120, questions: qs, settings: { loadtest: true } }) });
    if (!ex || !ex[0]) { res.status(500).json({ error: 'setup', stats }); return; }
    const examId = ex[0].id;
    const someUser = await call('setup', 'students?select=user_id&limit=1');
    const authUser = someUser && someUser[0] && someUser[0].user_id;
    const ids = qs.map(q => q.id);
    const fill = () => { const a = {}; for (const id of ids) { const q = qs.find(x => x.id === id); a[id] = q.type === 'mcq' ? q.options[Math.floor(Math.random() * q.options.length)].id : 'some written answer about receptors and drug binding'; } return a; };

    const T0 = Date.now();
    const student = async (n) => {
        await sleep(Math.random() * startSpread);
        const uid = crypto.randomUUID();
        /* start: sign-in check, profile, attempt lookup, device check, insert */
        if (authUser) await call('auth', `admin/users/${authUser}`, {}, '/auth/v1/');
        await call('start', `students?select=name,year,college,email&user_id=eq.${uid}&limit=1`);
        await call('start', `exam_attempts?select=*&exam_id=eq.${examId}&user_id=eq.${uid}&limit=1`);
        await call('start', `exam_attempts?select=id&exam_id=eq.${examId}&device_id=eq.dev-${n}&user_id=neq.${uid}&limit=1`);
        const k = 'k' + n;
        const ins = await call('start', 'exam_attempts', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ exam_id: examId, user_id: uid, email: `lt${n}@test.invalid`, name: 'Load Test ' + n, page_key: k, status: 'active', started_at: new Date().toISOString(), deadline: new Date(Date.now() + 7200e3).toISOString(), qids: ids, answers: {}, device_id: 'dev-' + n }) });
        if (!ins || !ins[0]) return;
        const id = ins[0].id;
        /* answering: one save request per interval */
        while (Date.now() - T0 < runFor) {
            await sleep(saveEvery * (0.8 + Math.random() * 0.4));
            if (Date.now() - T0 >= runFor) break;
            await call('save', `exam_attempts?exam_id=eq.${examId}&user_id=eq.${uid}&status=eq.active&page_key=eq.${k}&select=id`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ answers: fill(), saved_at: new Date().toISOString() }) });
        }
        /* submit: read the attempt, write the graded result */
        await sleep(Math.random() * 30000);
        await call('submit', `exam_attempts?select=*&id=eq.${id}&limit=1`);
        await call('submit', `exam_attempts?id=eq.${id}&status=eq.active`, { method: 'PATCH', body: JSON.stringify({ status: 'submitted', end_reason: 'submit', submitted_at: new Date().toISOString(), score: 20, max_score: 40, answers: fill() }) });
    };
    await Promise.all(Array.from({ length: N }, (_, i) => student(i)));

    const sum = {};
    for (const [k, s] of Object.entries(stats)) {
        const t = s.t.sort((a, b) => a - b);
        sum[k] = { n: s.n, err: s.err, codes: s.codes, p50: t[Math.floor(t.length * 0.5)], p95: t[Math.floor(t.length * 0.95)], max: t[t.length - 1] };
    }
    const out = { label, N, startSpread, saveEvery, runFor, secs: Math.round((Date.now() - T0) / 1000), sum };
    await call('setup', `exam_attempts?exam_id=eq.${examId}`, { method: 'DELETE' });
    await call('setup', `exams?id=eq.${examId}`, { method: 'PATCH', body: JSON.stringify({ settings: { loadtest: true, result: out } }) });
    res.status(200).json(out);
}
