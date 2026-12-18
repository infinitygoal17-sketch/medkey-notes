/* Exams. The questions and the answer key live only in Supabase (table exams) and
   are read here with the service key; the browser only ever gets the questions it
   is answering, without answers, in its own shuffled order.

   GET  /api/exam                     published exams (public)
   GET  /api/exam?slug=s              one exam + the caller's attempt status
   GET  /api/exam?slug=s&admin=1      owner: questions with answers + all attempts
   POST {a:'start',  slug, k, name}   begin (or resume the same page load)
   POST {a:'save',   slug, k, answers}
   POST {a:'submit', slug, k, answers, reason}
   POST {a:'override', slug, attempt, qid, marks}   owner
   POST {a:'reset',    slug, attempt}               owner: let the student sit again

   Rules: one attempt per Google account. Each page load carries a random key k; a
   start from another page load (reload, second device, back after leaving) ends the
   running attempt with what it saved. Time is the server's. */
import crypto from 'node:crypto';
import { gradeAll } from './_lib/grade.js';

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE;
const ANON = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json', 'Content-Type': 'application/json' };
const GRACE_MS = 90_000;

async function rest(path, init = {}) {
    const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
    if (!r.ok) { const e = new Error(`supabase ${r.status} ${await r.text().catch(() => '')}`); e.status = r.status; throw e; }
    const txt = await r.text();
    return txt ? JSON.parse(txt) : null;
}

async function userOf(token) {
    if (!token) return null;
    const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u || !u.id || !u.email) return null;
    const md = u.user_metadata || {};
    return { id: u.id, email: String(u.email).toLowerCase(), name: String(md.full_name || md.name || '').slice(0, 80) };
}
async function isOwner(email) {
    const o = await rest(`owners?select=email&email=eq.${encodeURIComponent(email)}`);
    return Array.isArray(o) && o.length > 0;
}

async function examBySlug(slug) {
    const rows = await rest(`exams?select=*&slug=eq.${encodeURIComponent(slug)}&limit=1`);
    return rows && rows[0] ? rows[0] : null;
}
async function attemptOf(examId, userId) {
    const rows = await rest(`exam_attempts?select=*&exam_id=eq.${examId}&user_id=eq.${userId}&limit=1`);
    return rows && rows[0] ? rows[0] : null;
}

/* Seeded shuffle, so the same attempt always sees the same order. */
function rng(seed) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* Which questions this attempt gets, in its order: MCQs first (a random `pick.mcq` of
   them when the bank is bigger), then the written ones grouped by kind. */
function chooseQuestions(exam, seed) {
    const r = rng(seed);
    const qs = exam.questions || [];
    const pick = (exam.settings && exam.settings.pick) || {};
    let mcq = shuffle(qs.filter(q => q.type === 'mcq'), r);
    if (pick.mcq && mcq.length > pick.mcq) mcq = mcq.slice(0, pick.mcq);
    const written = ['complete', 'define', 'reason'].flatMap(t => shuffle(qs.filter(q => q.type === t), r));
    return [...mcq, ...written].map(q => q.id);
}
function forStudent(exam, qids, seed) {
    const r = rng(seed + ':opts');
    const byId = new Map((exam.questions || []).map(q => [q.id, q]));
    return qids.map(id => byId.get(id)).filter(Boolean).map(q => ({
        id: q.id, type: q.type, text: q.text, marks: q.marks || 1,
        options: q.type === 'mcq' ? ((exam.settings && exam.settings.keep_option_order) || q.keep_order ? q.options : shuffle(q.options, r)).map(o => ({ id: o.id, text: o.text })) : undefined,
    }));
}

function windowState(exam, now) {
    if (!exam.published) return 'hidden';
    if (exam.opens_at && now < Date.parse(exam.opens_at)) return 'soon';
    if (exam.closes_at && now >= Date.parse(exam.closes_at)) return 'closed';
    return 'open';
}
const pub = (exam, now) => ({
    slug: exam.slug, title: exam.title, subtitle: exam.subtitle, duration_min: exam.duration_min,
    opens_at: exam.opens_at, closes_at: exam.closes_at, state: windowState(exam, now),
    counts: countsOf(exam), max: maxOf(exam), now,
});
function countsOf(exam) {
    const pick = (exam.settings && exam.settings.pick) || {};
    const c = { mcq: 0, complete: 0, define: 0, reason: 0 };
    for (const q of exam.questions || []) c[q.type] = (c[q.type] || 0) + 1;
    if (pick.mcq && c.mcq > pick.mcq) c.mcq = pick.mcq;
    return c;
}
function maxOf(exam) {
    const pick = (exam.settings && exam.settings.pick) || {};
    const qs = exam.questions || [];
    const mcq = qs.filter(q => q.type === 'mcq');
    const n = pick.mcq && mcq.length > pick.mcq ? pick.mcq : mcq.length;
    const mcqMarks = mcq.length ? (mcq[0].marks || 1) * n : 0;
    return mcqMarks + qs.filter(q => q.type !== 'mcq').reduce((s, q) => s + (q.marks || 1), 0);
}

function cleanAnswers(exam, qids, answers) {
    const out = {};
    if (!answers || typeof answers !== 'object') return out;
    const byId = new Map((exam.questions || []).map(q => [q.id, q]));
    for (const id of qids) {
        const v = answers[id];
        if (v === undefined || v === null) continue;
        const q = byId.get(id);
        if (!q) continue;
        if (q.type === 'mcq') { if (typeof v === 'string' && q.options.some(o => o.id === v)) out[id] = v; }
        else if (typeof v === 'string') out[id] = v.slice(0, 4000);
    }
    return out;
}

/* End an attempt once. The status filter makes a second, racing call a no-op. */
async function finalize(exam, att, reason, answers) {
    const qs = (exam.questions || []).filter(q => (att.qids || []).includes(q.id));
    const ans = answers || att.answers || {};
    const g = gradeAll(qs, ans, att.overrides || {});
    const rows = await rest(`exam_attempts?id=eq.${att.id}&status=eq.active`, {
        method: 'PATCH', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ status: 'submitted', submitted_at: new Date().toISOString(), end_reason: reason, answers: ans, score: g.score, max_score: g.max, detail: g.detail }),
    });
    if (rows && rows[0]) return rows[0];
    return attemptOf(att.exam_id, att.user_id);
}

const result = (exam, att) => ({
    status: att.status, end_reason: att.end_reason || null,
    score: exam.settings && exam.settings.hide_score ? null : att.score, max: att.max_score,
    submitted_at: att.submitted_at,
});

function bodyOf(req) {
    if (req.body && typeof req.body === 'object') return req.body;
    try { return JSON.parse(String(req.body || '{}')); } catch { return {}; }
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const now = Date.now();
    try {
        const url = new URL(req.url, 'http://x');
        const body = req.method === 'POST' ? bodyOf(req) : {};
        const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || String(body.tok || '');
        const slug = String(url.searchParams.get('slug') || body.slug || '').slice(0, 80);

        if (req.method === 'GET' && !slug) {
            const rows = await rest('exams?select=slug,title,subtitle,duration_min,opens_at,closes_at,published,questions,settings&published=eq.true&order=created_at.desc');
            res.status(200).json({ exams: (rows || []).map(e => pub(e, now)), now });
            return;
        }
        const exam = slug ? await examBySlug(slug) : null;
        if (!exam) { res.status(404).json({ error: 'no exam' }); return; }

        const user = await userOf(token);

        if (req.method === 'GET' && url.searchParams.get('admin')) {
            if (!user || !(await isOwner(user.email))) { res.status(403).json({ error: 'owner only' }); return; }
            let atts = await rest(`exam_attempts?select=*&exam_id=eq.${exam.id}&order=started_at.asc`);
            /* Close attempts whose time ran out while nobody was watching. */
            for (let i = 0; i < atts.length; i++) {
                const a = atts[i];
                if (a.status === 'active' && now > Date.parse(a.deadline) + GRACE_MS) atts[i] = await finalize(exam, a, 'timeout');
            }
            res.status(200).json({ exam: { ...pub(exam, now), questions: exam.questions, settings: exam.settings }, attempts: atts, now });
            return;
        }

        if (req.method === 'GET') {
            const out = { exam: pub(exam, now), signed: !!user };
            if (user) {
                out.me = { name: user.name, email: user.email };
                out.owner = await isOwner(user.email);
                let att = await attemptOf(exam.id, user.id);
                if (att && att.status === 'active' && now > Date.parse(att.deadline) + GRACE_MS) att = await finalize(exam, att, 'timeout');
                if (att) out.attempt = att.status === 'active' ? { status: 'active' } : result(exam, att);
            }
            if (exam.published === false && !out.owner) { res.status(404).json({ error: 'no exam' }); return; }
            res.status(200).json(out);
            return;
        }

        if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
        if (!user) { res.status(401).json({ error: 'sign in' }); return; }
        const a = String(body.a || '');
        const k = String(body.k || '').slice(0, 64);

        if (a === 'override' || a === 'reset') {
            if (!(await isOwner(user.email))) { res.status(403).json({ error: 'owner only' }); return; }
            const rows = await rest(`exam_attempts?select=*&id=eq.${encodeURIComponent(String(body.attempt || ''))}&exam_id=eq.${exam.id}`);
            const att = rows && rows[0];
            if (!att) { res.status(404).json({ error: 'no attempt' }); return; }
            if (a === 'reset') {
                await rest(`exam_attempts?id=eq.${att.id}`, { method: 'DELETE' });
                res.status(200).json({ ok: true });
                return;
            }
            const qid = String(body.qid || '');
            const overrides = { ...(att.overrides || {}) };
            if (body.marks === null || body.marks === '' || body.marks === undefined) delete overrides[qid]; else overrides[qid] = Number(body.marks);
            const qs = (exam.questions || []).filter(q => (att.qids || []).includes(q.id));
            const g = gradeAll(qs, att.answers || {}, overrides);
            const up = await rest(`exam_attempts?id=eq.${att.id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ overrides, score: g.score, max_score: g.max, detail: g.detail }) });
            res.status(200).json({ attempt: up && up[0] });
            return;
        }

        if (exam.published === false && !(await isOwner(user.email))) { res.status(404).json({ error: 'no exam' }); return; }
        let att = await attemptOf(exam.id, user.id);

        if (a === 'start') {
            if (!k) { res.status(400).json({ error: 'key' }); return; }
            if (att && att.status !== 'active') { res.status(200).json({ attempt: result(exam, att) }); return; }
            if (att && att.status === 'active') {
                if (att.page_key === k && now <= Date.parse(att.deadline)) {
                    res.status(200).json({ attempt: { status: 'active', id: att.id, deadline: att.deadline, name: att.name, email: att.email, code: att.id.slice(0, 6).toUpperCase(), answers: att.answers || {} }, questions: forStudent(exam, att.qids, att.id), now });
                    return;
                }
                att = await finalize(exam, att, now > Date.parse(att.deadline) ? 'timeout' : 'reload');
                res.status(200).json({ attempt: result(exam, att) });
                return;
            }
            const st = windowState(exam, now);
            if (st !== 'open') { res.status(403).json({ error: st, exam: pub(exam, now) }); return; }
            const id = crypto.randomUUID();
            const dur = (Number(exam.duration_min) || 120) * 60_000;
            const end = exam.closes_at ? Math.min(now + dur, Date.parse(exam.closes_at)) : now + dur;
            const name = String(body.name || user.name || user.email).replace(/\s+/g, ' ').trim().slice(0, 80) || user.email;
            const qids = chooseQuestions(exam, id);
            try {
                const rows = await rest('exam_attempts', {
                    method: 'POST', headers: { Prefer: 'return=representation' },
                    body: JSON.stringify({ id, exam_id: exam.id, user_id: user.id, email: user.email, name, page_key: k, status: 'active', started_at: new Date(now).toISOString(), deadline: new Date(end).toISOString(), qids, answers: {}, ua: String(req.headers['user-agent'] || '').slice(0, 200) }),
                });
                att = rows[0];
            } catch (e) {
                /* Two starts raced: the other one won. Treat this one as a second page load. */
                if (e.status === 409) { res.status(409).json({ error: 'retry' }); return; }
                throw e;
            }
            res.status(200).json({ attempt: { status: 'active', id: att.id, deadline: att.deadline, name: att.name, email: att.email, code: att.id.slice(0, 6).toUpperCase(), answers: {} }, questions: forStudent(exam, att.qids, att.id), now });
            return;
        }

        if (!att) { res.status(404).json({ error: 'no attempt' }); return; }
        if (att.status !== 'active') { res.status(200).json({ attempt: result(exam, att) }); return; }
        if (att.page_key !== k) { att = await finalize(exam, att, 'reload'); res.status(200).json({ attempt: result(exam, att) }); return; }

        const late = now > Date.parse(att.deadline) + GRACE_MS;
        if (a === 'save') {
            if (late) { att = await finalize(exam, att, 'timeout'); res.status(200).json({ attempt: result(exam, att) }); return; }
            const answers = { ...(att.answers || {}), ...cleanAnswers(exam, att.qids, body.answers) };
            await rest(`exam_attempts?id=eq.${att.id}&status=eq.active`, { method: 'PATCH', body: JSON.stringify({ answers, saved_at: new Date(now).toISOString() }) });
            res.status(200).json({ ok: true, now });
            return;
        }
        if (a === 'submit') {
            const reasons = ['submit', 'left', 'timeout', 'fullscreen', 'screenshot'];
            const reason = reasons.includes(body.reason) ? body.reason : 'submit';
            const answers = late ? (att.answers || {}) : { ...(att.answers || {}), ...cleanAnswers(exam, att.qids, body.answers) };
            att = await finalize(exam, att, late ? 'timeout' : reason, answers);
            res.status(200).json({ attempt: result(exam, att) });
            return;
        }
        res.status(400).json({ error: 'action' });
    } catch (e) {
        console.error('exam', e && e.message);
        res.status(502).json({ error: 'unavailable' });
    }
}
