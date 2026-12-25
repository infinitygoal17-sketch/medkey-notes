/* LOAD TEST — preview branch only, never merged.
   Runs N fake students through the real /api/exam and /api/content code (same database
   calls a real student causes), on a hidden test exam with 50 questions, then checks
   that every answer reached the database. The summary is stored on the test exam row. */
import crypto from 'node:crypto';
import examHandler from './exam.js';
import contentHandler from './content.js';

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json', 'Content-Type': 'application/json' };
const GATE = '4b7bfaae94e27aab98f4cde5a8bb3cdc1ca382e497d5e3cea3816b1f8225072f';
/* Count every call the site code makes to Supabase while the test runs. */
const RAW = globalThis.fetch.bind(globalThis);
let COUNT = null;
globalThis.fetch = (u, init) => {
    if (COUNT && typeof u === 'string' && SB && u.startsWith(SB)) {
        const path = u.slice(SB.length).split('?')[0].replace(/\/rest\/v1\//, '').replace(/^\/(auth|storage)\/v1.*/, '$1');
        const k = ((init && init.method) || 'GET') + ' ' + path;
        COUNT.by[k] = (COUNT.by[k] || 0) + 1; COUNT.total++;
        const sec = Math.floor((Date.now() - COUNT.t0) / 1000); COUNT.sec[sec] = (COUNT.sec[sec] || 0) + 1;
    }
    return RAW(u, init);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

export const config = { maxDuration: 300 };

async function rest(path, init = {}) {
    const r = await RAW(`${SB}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
    const t = await r.text();
    if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`);
    return t ? JSON.parse(t) : null;
}

function call(handler, method, url, { token, body, ip } = {}) {
    return new Promise(resolve => {
        const res = {
            statusCode: 200, h: {},
            setHeader(k, v) { this.h[k] = v; },
            status(c) { this.statusCode = c; return this; },
            json(o) { resolve({ status: this.statusCode, body: o }); },
            end() { resolve({ status: this.statusCode, body: null }); },
        };
        const headers = { 'user-agent': 'Mozilla/5.0 (loadtest)', 'x-forwarded-for': ip || '10.9.0.1' };
        if (token) headers.authorization = 'Bearer ' + token;
        Promise.resolve(handler({ method, url, headers, body }, res)).catch(e => resolve({ status: 599, body: { error: String(e && e.message) } }));
    });
}

export default async function handler(req, res) {
    const url = new URL(req.url, 'http://x');
    if (crypto.createHash('sha256').update(String(url.searchParams.get('key') || '')).digest('hex') !== GATE) { res.status(404).end(); return; }
    if (url.searchParams.get('jwks')) { const r = await fetch(`${SB}/auth/v1/.well-known/jwks.json`); const j = await r.json().catch(() => ({})); res.status(200).json({ status: r.status, keys: (j.keys || []).map(k => ({ alg: k.alg, kty: k.kty, use: k.use })) }); return; }
    const N = Math.min(Number(url.searchParams.get('n')) || 500, 1000);
    const spread = (Number(url.searchParams.get('spread')) || 45) * 1000;   // starts spread over
    const every = (Number(url.searchParams.get('every')) || 15) * 1000;     // save interval per student
    const run = (Number(url.searchParams.get('run')) || 150) * 1000;        // when the clock "runs out"
    const jitter = (Number(url.searchParams.has('jitter') ? url.searchParams.get('jitter') : 20)) * 1000; // hand-in spread
    globalThis.__LT = crypto.randomBytes(6).toString('hex');

    /* the hidden test exam: an exact copy of the real exam's questions and settings (src=patho-1) */
    const srcSlug = String(url.searchParams.get('src') || 'patho-1');
    const real = (await rest(`exams?select=questions,settings,duration_min&slug=eq.${encodeURIComponent(srcSlug)}&limit=1`))[0];
    const qs = real.questions;
    const NQ = qs.length;
    const slug = 'lt500-' + Date.now();
    const ex = (await rest('exams', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ slug, title: 'Load test (hidden)', published: false, duration_min: real.duration_min, questions: qs, settings: { ...(real.settings || {}), loadtest: true, params: { N, spread, every, run, jitter } } }) }))[0];
    const examId = ex.id;

    const stats = {};
    const rec = (kind, ms, ok, code) => { const s = stats[kind] || (stats[kind] = { n: 0, err: 0, codes: {}, t: [] }); s.n++; if (!ok) { s.err++; s.codes[code] = (s.codes[code] || 0) + 1; } s.t.push(ms); };
    const timed = async (kind, fn, okOf = r => r.status < 500) => { const t0 = Date.now(); const r = await fn(); rec(kind, Date.now() - t0, okOf(r), r.status + (r.body && r.body.error ? ':' + r.body.error : '')); return r; };
    const ans = (q, n) => q.options[(n + q.id.charCodeAt(2)) % q.options.length].id;
    const problems = [];
    const T0 = Date.now();
    COUNT = { t0: T0, total: 0, by: {}, sec: {} };

    const student = async n => {
        const tok = 'lt:' + n, ip = `10.9.${n >> 8}.${n & 255}`;
        await sleep(Math.random() * spread);
        await timed('content', () => call(contentHandler, 'GET', '/api/content', { ip }));
        await timed('page', () => call(examHandler, 'GET', `/api/exam?slug=${slug}`, { token: tok, ip }));
        /* half are new to the site: the welcome form saves their name and year first */
        if (n % 2 === 0) await timed('welcome', () => call(examHandler, 'POST', '/api/exam', { token: tok, ip, body: { a: 'profile', name: 'Load Test Student', year: 1 } }));
        let k = 'k' + n + '-' + Math.random().toString(36).slice(2);
        let st;
        for (let i = 0; i < 6; i++) {
            st = await timed('start', () => call(examHandler, 'POST', '/api/exam', { token: tok, ip, body: { a: 'start', slug, k, name: 'Load Test Student', dev: 'ltdev-' + globalThis.__LT + '-' + n } }));
            if (st.status === 200 && st.body.questions) break;
            await sleep(2000 * 2 ** i);
        }
        if (!st || !st.body || !st.body.questions) { problems.push({ n, step: 'start', r: st && st.status }); return; }
        const myQs = st.body.questions;
        const mine = {};
        const leaver = n % 5 === 0;
        let left = false;
        while (Date.now() - T0 < run) {
            await sleep(every * (0.8 + Math.random() * 0.4));
            const now = Date.now() - T0;
            const upto = Math.min(myQs.length, Math.ceil(myQs.length * Math.min(1, now / (run * 0.9))));
            for (let i = 0; i < upto; i++) mine[myQs[i].id] = ans(myQs[i], n);
            if (now >= run) break;
            /* one in five leaves mid-exam and comes back on a fresh page */
            if (leaver && !left && now > run / 2) {
                left = true;
                const oldK = k; k = 'k' + n + '-back-' + Math.random().toString(36).slice(2);
                const back = await timed('resume', () => call(examHandler, 'POST', '/api/exam', { token: tok, ip, body: { a: 'start', slug, k, name: 'Load Test Student', again: true } }));
                if (!back.body || !back.body.questions) problems.push({ n, step: 'resume', r: back.status, b: back.body });
                const stale = await timed('stale-save', () => call(examHandler, 'POST', '/api/exam', { token: tok, ip, body: { a: 'save', slug, k: oldK, answers: mine } }));
                if (!stale.body || !stale.body.moved) problems.push({ n, step: 'stale', b: stale.body });
            }
            const sv = await timed('save', () => call(examHandler, 'POST', '/api/exam', { token: tok, ip, body: { a: 'save', slug, k, answers: mine, leaves: left ? [{ at: new Date().toISOString(), s: 12 }] : [] } }), r => r.status === 200 && r.body && r.body.ok);
            if (sv.body && sv.body.attempt) { problems.push({ n, step: 'save-ended', b: sv.body }); return; }
        }
        for (const q of myQs) mine[q.id] = ans(q, n);
        await sleep(Math.random() * jitter);
        for (let i = 0; i < 8; i++) {
            const r = await timed('submit', () => call(examHandler, 'POST', '/api/exam', { token: tok, ip, body: { a: 'submit', slug, k, answers: mine, reason: 'submit' } }), r => r.status === 200 && r.body && r.body.attempt && r.body.attempt.status === 'submitted');
            if (r.body && r.body.attempt && r.body.attempt.status === 'submitted') { await sleep(Math.random() * 5000); await timed('me', () => call(examHandler, 'GET', '/api/exam?me=1', { token: tok, ip })); return; }
            await sleep(Math.min(20_000, 2000 * 2 ** i) + Math.random() * 2000);
        }
        problems.push({ n, step: 'submit-failed' });
    };
    await Promise.all(Array.from({ length: N }, (_, i) => student(i)));
    const took = Date.now() - T0;
    const counted = COUNT; COUNT = null;
    const secs = Object.values(counted.sec);
    const db = { total: counted.total, perStudent: +(counted.total / N).toFixed(1), peakPerSec: Math.max(0, ...secs), avgPerSec: +(counted.total / Math.max(1, took / 1000)).toFixed(1), by: counted.by };

    /* did every answer land? */
    const rows = await rest(`exam_attempts?select=status,answers,leaves,score&exam_id=eq.${examId}`);
    const scored = rows.filter(r => r.status === 'submitted' && r.score !== null).length;
    const full = rows.filter(r => r.status === 'submitted' && Object.keys(r.answers || {}).length === NQ).length;
    const sum = {};
    for (const [k, s] of Object.entries(stats)) {
        const t = s.t.sort((a, b) => a - b);
        sum[k] = { n: s.n, err: s.err, codes: s.codes, p50: t[Math.floor(t.length * 0.5)], p95: t[Math.floor(t.length * 0.95)], max: t[t.length - 1] };
    }
    const out = { slug, examId, N, NQ, took, db, attempts: rows.length, submitted: rows.filter(r => r.status === 'submitted').length, all50: full, scored, withLeaves: rows.filter(r => (r.leaves || []).length).length, problems: problems.slice(0, 30), problemCount: problems.length, sum };
    await rest(`exams?id=eq.${examId}`, { method: 'PATCH', body: JSON.stringify({ settings: { loadtest: true, params: { N, spread, every, run, jitter }, result: out } }) }).catch(() => {});
    res.status(200).json(out);
}
