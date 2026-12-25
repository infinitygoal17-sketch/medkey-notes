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

   Rules: one attempt per Google account. Each page load carries a random key k. Leaving,
   reloading or opening the exam on another device never ends the attempt: the newest
   page carries on with the saved answers, and an older page is told to stop saving.
   Time is the server's. */
import crypto from 'node:crypto';
import { gradeOne, gradeAll } from './_lib/grade.js';

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE;
const ANON = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json', 'Content-Type': 'application/json' };
/* Answers that reach us up to 3 minutes after the clock (a slow network at the last moment) still count. */
const GRACE_MS = 180_000;

async function rest(path, init = {}) {
    const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) { const e = new Error(`supabase ${r.status} ${await r.text().catch(() => '')}`); e.status = r.status; throw e; }
    const txt = await r.text();
    return txt ? JSON.parse(txt) : null;
}

/* Short in-memory caches, so a busy exam doesn't send the same reads to the database again and again. */
const MEMO = new Map();
async function memo(key, ms, fn) {
    const hit = MEMO.get(key);
    if (hit && hit.until > Date.now()) return hit.p;
    const p = fn();
    MEMO.set(key, { until: Date.now() + ms, p });
    p.catch(() => MEMO.delete(key));
    if (MEMO.size > 5000) MEMO.clear();
    return p;
}

/* Signed-in check without a call to Supabase Auth: the session token is signed with the
   project's key, so we check the signature here. During a big exam this saves one Auth
   call per student per server instance (Auth limits those calls). Tokens we can't check
   this way (older signing secret) fall back to asking Auth. */
let JWKS = { at: 0, keys: null };
async function jwks() {
    if (JWKS.keys && Date.now() - JWKS.at < 600_000) return JWKS.keys;
    try {
        const r = await fetch(`${SB}/auth/v1/.well-known/jwks.json`, { signal: AbortSignal.timeout(5000) });
        const j = r.ok ? await r.json() : null;
        JWKS = { at: Date.now(), keys: (j && Array.isArray(j.keys)) ? j.keys : [] };
    } catch { JWKS = { at: Date.now() - 540_000, keys: JWKS.keys || [] }; }
    return JWKS.keys;
}
const b64json = s => JSON.parse(Buffer.from(s, 'base64url').toString());
/* Returns the user only when everything checks out; anything else (undefined) asks Supabase Auth as before. */
async function userFromJwt(token) {
    const parts = String(token).split('.');
    if (parts.length !== 3) return undefined;
    let h, p;
    try { h = b64json(parts[0]); p = b64json(parts[1]); } catch { return undefined; }
    if (h.alg !== 'ES256' && h.alg !== 'RS256') return undefined;
    const jwk = (await jwks()).find(k => k.kid === h.kid);
    if (!jwk) return undefined;
    let ok = false;
    try {
        const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
        const data = Buffer.from(parts[0] + '.' + parts[1]);
        const sig = Buffer.from(parts[2], 'base64url');
        ok = h.alg === 'ES256' ? crypto.verify('sha256', data, { key, dsaEncoding: 'ieee-p1363' }, sig) : crypto.verify('sha256', data, key, sig);
    } catch { return undefined; }
    if (!ok || !p.sub || !p.email || p.role !== 'authenticated' || !(Number(p.exp) > Date.now() / 1000 + 5)) return undefined;
    if (p.iss && SB && p.iss !== `${SB.replace(/\/+$/, '')}/auth/v1`) return undefined;
    const md = p.user_metadata || {};
    return { id: p.sub, email: String(p.email).toLowerCase(), name: String(md.full_name || md.name || '').slice(0, 80) };
}
async function userOf(token) {
    if (!token) return null;
    /* LOAD TEST BRANCH ONLY: fake students for /api/loadtest. Never merged. */
    if (globalThis.__LT && String(token).startsWith('lt:')) { const n = String(token).slice(3); const h = crypto.createHash('sha256').update('lt' + globalThis.__LT + n).digest('hex'); return { id: `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`, email: `lt${n}@test.invalid`, name: '' }; }
    const local = await userFromJwt(token).catch(() => undefined);
    if (local !== undefined) return local;
    const u = await memo('u:' + token, 120_000, () => userOfLive(token));
    if (!u) MEMO.delete('u:' + token);
    return u;
}
async function userOfLive(token) {
    const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u || !u.id || !u.email) return null;
    const md = u.user_metadata || {};
    return { id: u.id, email: String(u.email).toLowerCase(), name: String(md.full_name || md.name || '').slice(0, 80) };
}
/* The owners list is a handful of rows: each server instance reads it once every 2 minutes, not once per student. */
async function isOwner(email) {
    const o = await memo('owners', 120_000, () => rest('owners?select=email'));
    return Array.isArray(o) && o.some(r => String(r.email || '').toLowerCase() === String(email || '').toLowerCase());
}

async function profileOf(userId) {
    const rows = await rest(`students?select=name,year,college,email&user_id=eq.${userId}&limit=1`);
    return rows && rows[0] ? rows[0] : null;
}
async function saveProfile(user, name, year, college) {
    const row = { user_id: user.id, email: user.email, updated_at: new Date().toISOString() };
    if (name) row.name = name;
    if (year) row.year = year;
    if (college !== undefined) row.college = college || null;
    /* Update in one call; only a student with no profile yet needs a second one. */
    const sel = 'select=name,year,college,email';
    const up = await rest(`students?user_id=eq.${user.id}&${sel}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) });
    if (Array.isArray(up) && up[0]) return up[0];
    row.name = row.name || user.name || user.email;
    const made = await rest(`students?${sel}`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(row) });
    return made && made[0] ? made[0] : profileOf(user.id);
}
/* The times the student left the page and came back, sent along with the next save (no extra request). */
function cleanLeaves(v) {
    if (!Array.isArray(v)) return null;
    return v.slice(-50).map(l => ({ at: new Date(Date.parse(l && l.at) || Date.now()).toISOString(), s: Math.max(0, Math.min(36000, Math.round(Number(l && l.s) || 0))) }));
}
const cleanName = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 80);
/* A real full name: at least two words of letters (Arabic or Latin), nothing else. */
const nameOk = v => { const n = cleanName(v); const w = n.split(' '); return /^[\p{L}\p{M} .'\u2019-]+$/u.test(n) && w.filter(x => x.replace(/[.'\u2019-]/g, '').length >= 2).length >= 2; };
const cleanYear = v => { const n = Number(v); return n >= 1 && n <= 5 ? Math.floor(n) : null; };

async function examBySlug(slug) {
    return memo('e:' + slug, 30_000, () => examBySlugLive(slug));
}
async function examBySlugLive(slug) {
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
    if (!exam.published && !(exam.settings && exam.settings.loadtest)) return 'hidden';
    if (exam.opens_at && now < Date.parse(exam.opens_at)) return 'soon';
    if (exam.closes_at && now >= Date.parse(exam.closes_at)) return 'closed';
    return 'open';
}
const pub = (exam, now) => ({
    slug: exam.slug, title: exam.title, subtitle: exam.subtitle, year: exam.year || null, duration_min: exam.duration_min,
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

/* With settings.review 'submit' the student sees the review the moment they hand in: it is built
   from the attempt already in hand, so it costs no extra database call. */
const result = (exam, att) => {
    const now = (exam.settings && exam.settings.review === 'submit') && att.status === 'submitted';
    return {
        status: att.status, end_reason: att.end_reason || null,
        score: exam.settings && exam.settings.hide_score ? null : att.score, max: att.max_score,
        submitted_at: att.submitted_at, review_at: reviewHeld(exam) || now ? null : exam.closes_at || null, held: reviewHeld(exam),
        review: now && !reviewHeld(exam) ? reviewOf(exam, att) : undefined,
    };
};

/* The review: every question with the student's answer, right or wrong, and why.
   Students get it only once the exam has closed (or at once, if the exam says so); the owner always. */
const reviewHeld = exam => !!(exam.settings && exam.settings.review === 'hold');
const reviewOpen = (exam, now) => !reviewHeld(exam) && ((exam.settings && exam.settings.review === 'submit') || !exam.closes_at || now >= Date.parse(exam.closes_at));
function reviewOf(exam, att) {
    const byId = new Map((exam.questions || []).map(q => [q.id, q]));
    const ans = att.answers || {};
    const det = att.detail || {};
    return (att.qids || []).map((id, i) => {
        const q = byId.get(id);
        if (!q) return null;
        const d = det[id] || gradeOne(q, ans[id]);
        const marks = Number(q.marks) || 1;
        const got = Number(d.got) || 0;
        const item = { n: i + 1, type: q.type, text: q.text, your: ans[id] ?? null, got, max: d.max || marks, state: got >= (d.max || marks) ? 'right' : got > 0 ? 'half' : 'wrong' };
        if (q.type === 'mcq') { item.options = q.options; item.answer = q.answer; item.why = q.why || null; }
        else item.model = q.model || null;
        if (q.type === 'define' || q.type === 'reason') {
            const hit = new Set(Array.isArray(d.points) ? d.points : []);
            item.missed = (q.points || []).map((p, j) => hit.has(j) ? null : p.text).filter(Boolean);
        }
        return item;
    }).filter(Boolean);
}

/* Certificates corner. Each student sees only the certificate made for their own email
   (or an older email of theirs listed in alt_emails). The files sit in the private
   'certificates' bucket and are handed out as short signed links. Students see them only
   once the exam's settings say certificates:'show'; until then the owner alone sees them. */
async function certsOf(email, exams, owner) {
    const e = encodeURIComponent(email);
    const rows = await rest(`certificates?select=exam_slug,name,score,kind,path,file_name&or=(email.eq.${e},alt_emails.cs.${encodeURIComponent('{"' + email + '"}')})`);
    const bySlug = new Map(exams.map(x => [x.slug, x]));
    const out = [];
    for (const c of rows || []) {
        const ex = bySlug.get(c.exam_slug);
        const shown = !!(ex && ex.settings && ex.settings.certificates === 'show');
        if (!shown && !owner) continue;
        const sign = async p => {
            const r = await fetch(`${SB}/storage/v1/object/sign/certificates/${p}`, { method: 'POST', headers: H, body: JSON.stringify({ expiresIn: 3600 }), signal: AbortSignal.timeout(8000) });
            if (!r.ok) return null;
            const j = await r.json();
            return `${SB}/storage/v1${j.signedURL || j.signedUrl}`;
        };
        /* Some certificates are stored as a picture only; the page then builds the PDF from it. */
        const [pdf, preview] = await Promise.all([sign(c.path), sign(c.path.replace(/\.pdf$/, '.jpg'))]);
        if (!pdf && !preview) continue;
        out.push({ slug: c.exam_slug, title: ex ? ex.title : c.exam_slug, name: c.name, score: Number(c.score), max: 40, kind: c.kind, url: pdf || preview, preview, download: pdf ? pdf + '&download=' + encodeURIComponent(c.file_name) : null, file: c.file_name, hidden: !shown });
    }
    return out;
}

/* Create the attempt, then keep the student's name on their profile. Returns null when the
   student already has an attempt for this exam (the unique key says so). */
async function createAttempt(exam, user, body, k, now, ownerTry, req) {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim().slice(0, 64) || null;
    const dev = /^[a-z0-9-]{8,64}$/i.test(String(body.dev || '')) ? String(body.dev) : null;
    const id = crypto.randomUUID();
    const dur = (Number(exam.duration_min) || 120) * 60_000;
    const end = exam.closes_at && !ownerTry ? Math.min(now + dur, Date.parse(exam.closes_at)) : now + dur;
    const name = cleanName(body.name);
    const qids = chooseQuestions(exam, id);
    let att;
    try {
        const rows = await rest('exam_attempts', {
            method: 'POST', headers: { Prefer: 'return=representation' },
            body: JSON.stringify({ id, exam_id: exam.id, user_id: user.id, email: user.email, name, page_key: k, status: 'active', started_at: new Date(now).toISOString(), deadline: new Date(end).toISOString(), qids, answers: {}, device_id: dev, ip, ua: String(req.headers['user-agent'] || '').slice(0, 200) }),
        });
        att = rows[0];
    } catch (e) {
        if (e.status === 409) return null;
        throw e;
    }
    /* One write: update the name; only a student with no profile yet needs a second call. A failure here never stops the exam. */
    try {
        const stamp = new Date(now).toISOString();
        const up = await rest(`students?user_id=eq.${user.id}&select=user_id`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name, updated_at: stamp }) });
        if (!Array.isArray(up) || !up.length) await rest('students', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: user.id, email: user.email, name, year: exam.year || null, updated_at: stamp }) });
    } catch (e) { console.error('exam profile', e && e.message); }
    return { attempt: { status: 'active', id: att.id, deadline: att.deadline, name: att.name, email: att.email, code: att.id.slice(0, 6).toUpperCase(), answers: {} }, questions: forStudent(exam, att.qids, att.id), now };
}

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

        if (req.method === 'GET' && !slug && !url.searchParams.get('me')) {
            const rows = await memo('list', 30_000, () => rest('exams?select=slug,title,subtitle,year,duration_min,opens_at,closes_at,published,questions,settings&published=eq.true&order=created_at.desc'));
            res.status(200).json({ exams: (rows || []).map(e => pub(e, now)), now });
            return;
        }
        /* The student's own page: profile, every published exam, and their results. */
        if (req.method === 'GET' && url.searchParams.get('me')) {
            const user = await userOf(token);
            if (!user) { res.status(401).json({ error: 'sign in' }); return; }
            const [profile, exams, atts] = await Promise.all([
                profileOf(user.id),
                memo('listme', 30_000, () => rest('exams?select=id,slug,title,subtitle,year,duration_min,opens_at,closes_at,published,questions,settings&published=eq.true&order=created_at.desc')),
                rest(`exam_attempts?select=exam_id,status,score,max_score,end_reason,started_at,submitted_at,deadline,qids,answers,detail&user_id=eq.${user.id}&order=started_at.desc`),
            ]);
            const byId = new Map((exams || []).map(e => [e.id, e]));
            const owner = await isOwner(user.email);
            const mine = (atts || []).map(a => {
                const e = byId.get(a.exam_id);
                if (!e) return null;
                const late = a.status === 'active' && now > Date.parse(a.deadline) + GRACE_MS;
                const hide = e.settings && e.settings.hide_score;
                const done = a.status === 'submitted';
                const open = done && (owner || reviewOpen(e, now));
                return { slug: e.slug, title: e.title, year: e.year || null, status: late ? 'submitted' : a.status, score: hide ? null : a.score, max: a.max_score, end_reason: a.end_reason, submitted_at: a.submitted_at || a.started_at,
                    review_at: reviewHeld(e) ? null : e.closes_at || null, held: reviewHeld(e), review: open ? reviewOf(e, a) : null };
            }).filter(Boolean);
            const certificates = await certsOf(user.email, exams || [], owner).catch(() => []);
            res.status(200).json({ me: { email: user.email, google_name: user.name }, profile, exams: (exams || []).map(e => pub(e, now)), results: mine, certificates, owner, now });
            return;
        }
        if (req.method === 'POST' && body.a === 'profile') {
            const user = await userOf(token);
            if (!user) { res.status(401).json({ error: 'sign in' }); return; }
            if (body.name !== undefined && !nameOk(body.name)) { res.status(400).json({ error: 'name' }); return; }
            const college = body.college === undefined ? undefined : String(body.college || '').replace(/\s+/g, ' ').trim().slice(0, 120);
            const profile = await saveProfile(user, cleanName(body.name), cleanYear(body.year), college);
            res.status(200).json({ profile });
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
            const ids = [...new Set(atts.map(a => a.user_id))];
            const studs = ids.length ? await rest(`students?select=user_id,name,year&user_id=in.(${ids.join(',')})`) : [];
            const sy = new Map((studs || []).map(x => [x.user_id, x.year]));
            atts = atts.map(a => ({ ...a, year: sy.get(a.user_id) || null }));
            res.status(200).json({ exam: { ...pub(exam, now), questions: exam.questions, settings: exam.settings }, attempts: atts, now });
            return;
        }

        if (req.method === 'GET') {
            const out = { exam: pub(exam, now), signed: !!user };
            if (user) {
                /* The three reads go out together, so the page waits for one round trip. */
                let [prof, owner, att] = await Promise.all([profileOf(user.id), isOwner(user.email), attemptOf(exam.id, user.id)]);
                out.me = { name: (prof && prof.name) || user.name, email: user.email, year: prof ? prof.year : null };
                out.owner = owner;
                /* the owner can try the exam before or after its window */
                if (out.owner && out.exam.state !== 'open') { out.exam = { ...out.exam, state: 'open', ownerTry: true }; }
                if (att && att.status === 'active' && now > Date.parse(att.deadline) + GRACE_MS) att = await finalize(exam, att, 'timeout');
                if (att) out.attempt = att.status === 'active' ? { status: 'active' } : result(exam, att);
            }
            if ((exam.published === false && !(exam.settings && exam.settings.loadtest)) && !out.owner) { res.status(404).json({ error: 'no exam' }); return; }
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

        if ((exam.published === false && !(exam.settings && exam.settings.loadtest)) && !(await isOwner(user.email))) { res.status(404).json({ error: 'no exam' }); return; }
        /* Autosave in one write: only an active attempt from this same page, still inside its time. Anything else takes the full path below. */
        if (a === 'save' && k) {
            const allIds = (exam.questions || []).map(q => q.id);
            const answers = cleanAnswers(exam, allIds, body.answers);
            const cut = new Date(now - GRACE_MS).toISOString();
            const patch = { answers, saved_at: new Date(now).toISOString() };
            const lv = cleanLeaves(body.leaves);
            if (lv) patch.leaves = lv;
            const up = await rest(`exam_attempts?exam_id=eq.${exam.id}&user_id=eq.${user.id}&status=eq.active&page_key=eq.${encodeURIComponent(k)}&deadline=gte.${encodeURIComponent(cut)}&select=id`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(patch) });
            if (Array.isArray(up) && up.length === 1) { res.status(200).json({ ok: true, now }); return; }
        }
        /* A first start while the exam is open tries to create the attempt straight away: two
           database calls (the attempt, then the name) instead of four or five. Someone who
           already has an attempt gets a conflict back and takes the full path below. */
        if (a === 'start' && k && !body.again && windowState(exam, now) === 'open' && nameOk(body.name) && !(exam.settings && exam.settings.device_lock)) {
            const made = await createAttempt(exam, user, body, k, now, false, req);
            if (made) { res.status(200).json(made); return; }
        }
        let att = await attemptOf(exam.id, user.id);

        if (a === 'start') {
            if (!k) { res.status(400).json({ error: 'key' }); return; }
            if (att && att.status !== 'active') { res.status(200).json({ attempt: result(exam, att) }); return; }
            if (att && att.status === 'active') {
                if (att.page_key === k && now <= Date.parse(att.deadline)) {
                    res.status(200).json({ attempt: { status: 'active', id: att.id, deadline: att.deadline, name: att.name, email: att.email, code: att.id.slice(0, 6).toUpperCase(), answers: att.answers || {}, leaves: Array.isArray(att.leaves) ? att.leaves : [] }, questions: forStudent(exam, att.qids, att.id), now });
                    return;
                }
                /* A student who comes back (reload, closed browser, phone killed the tab, another device) carries on where they were. */
                if (now <= Date.parse(att.deadline)) {
                    if (k.startsWith('reopen-')) { res.status(200).json({ attempt: { status: 'active', resume: true }, now }); return; }
                    await rest(`exam_attempts?id=eq.${att.id}&status=eq.active`, { method: 'PATCH', body: JSON.stringify({ page_key: k }) });
                    res.status(200).json({ attempt: { status: 'active', id: att.id, deadline: att.deadline, name: att.name, email: att.email, code: att.id.slice(0, 6).toUpperCase(), answers: att.answers || {}, leaves: Array.isArray(att.leaves) ? att.leaves : [] }, questions: forStudent(exam, att.qids, att.id), now });
                    return;
                }
                att = await finalize(exam, att, 'timeout');
                res.status(200).json({ attempt: result(exam, att) });
                return;
            }
            const st = windowState(exam, now);
            const ownerTry = st !== 'open' && (await isOwner(user.email));
            if (st !== 'open' && !ownerTry) { res.status(403).json({ error: st, exam: pub(exam, now) }); return; }
            /* One account per device: the browser keeps a random id, and a second
               Google account on the same device can't start this exam. */
            if (!nameOk(body.name)) { res.status(400).json({ error: 'name' }); return; }
            const dev = /^[a-z0-9-]{8,64}$/i.test(String(body.dev || '')) ? String(body.dev) : null;
            /* Off unless the exam asks for it (settings.device_lock): brothers and friends sharing a phone can each sit the exam. */
            if (dev && exam.settings && exam.settings.device_lock && !ownerTry && !(await isOwner(user.email))) {
                const same = await rest(`exam_attempts?select=id&exam_id=eq.${exam.id}&device_id=eq.${encodeURIComponent(dev)}&user_id=neq.${user.id}&limit=1`);
                if (same && same.length) { res.status(403).json({ error: 'device', exam: pub(exam, now) }); return; }
            }
            const made = await createAttempt(exam, user, body, k, now, ownerTry, req);
            if (!made) { res.status(409).json({ error: 'retry' }); return; }
            res.status(200).json(made);
            return;
        }

        if (!att) { res.status(404).json({ error: 'no attempt' }); return; }
        if (att.status !== 'active') { res.status(200).json({ attempt: result(exam, att) }); return; }
        const late = now > Date.parse(att.deadline) + GRACE_MS;
        /* The exam was opened again on another page or device: this older page stops saving, nothing ends. */
        if (att.page_key !== k && !late && a !== 'submit') { res.status(200).json({ ok: false, moved: true, now }); return; }
        if (a === 'save') {
            if (late) { att = await finalize(exam, att, 'timeout'); res.status(200).json({ attempt: result(exam, att) }); return; }
            const answers = { ...(att.answers || {}), ...cleanAnswers(exam, att.qids, body.answers) };
            const patch = { answers, saved_at: new Date(now).toISOString() };
            const lv = cleanLeaves(body.leaves);
            if (lv) patch.leaves = lv;
            await rest(`exam_attempts?id=eq.${att.id}&status=eq.active`, { method: 'PATCH', body: JSON.stringify(patch) });
            res.status(200).json({ ok: true, now });
            return;
        }
        if (a === 'away') {
            /* A short time away (a call ringing, a glance at a notification) that came back in time: kept for the owner to see. */
            const ms = Math.max(0, Math.min(Number(body.ms) || 0, 3_600_000));
            const leaves = [...(Array.isArray(att.leaves) ? att.leaves : []), { at: new Date(now - ms).toISOString(), s: Math.round(ms / 1000) }].slice(-50);
            await rest(`exam_attempts?id=eq.${att.id}&status=eq.active`, { method: 'PATCH', body: JSON.stringify({ leaves }) });
            res.status(200).json({ ok: true, now });
            return;
        }
        if (a === 'submit') {
            const reasons = ['submit', 'left', 'timeout', 'fullscreen', 'screenshot'];
            const reason = reasons.includes(body.reason) ? body.reason : 'submit';
            const answers = late ? (att.answers || {}) : { ...(att.answers || {}), ...cleanAnswers(exam, att.qids, body.answers) };
            /* Leaving never ends an exam, and a page whose timer ran out early doesn't end an attempt that still has time. */
            const goOn = (reason === 'timeout' && now < Date.parse(att.deadline) - 60_000) || reason === 'left' || reason === 'fullscreen' || reason === 'screenshot';
            if (!late && goOn) {
                const patch = { answers, saved_at: new Date(now).toISOString() };
                if (reason !== 'timeout') patch.leaves = [...(Array.isArray(att.leaves) ? att.leaves : []), { at: new Date(now).toISOString(), s: 0, r: reason }].slice(-50);
                await rest(`exam_attempts?id=eq.${att.id}&status=eq.active`, { method: 'PATCH', body: JSON.stringify(patch) });
                res.status(200).json({ attempt: { status: 'active', resume: true, held: true, score: null, max: maxOf(exam), review_at: null } });
                return;
            }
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
