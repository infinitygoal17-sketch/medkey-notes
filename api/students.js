/* Owner student directory.

   GET /api/students            every account on the site, with its exam activity
   GET /api/students?user=<id>  one student, with every attempt and the full review

   Owner only: the caller's Supabase session is checked against the owners table,
   exactly like /api/visits. Accounts come from the Supabase admin API with the
   service key, which is why this has to be a server route: auth.users is never
   readable from the browser.

   Read-only. Nothing here writes a row, changes a mark or resets an attempt. */
import { gradeOne } from './_lib/grade.js';

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE;
const ANON = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json', 'Content-Type': 'application/json' };

async function rest(path, init = {}) {
    const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) { const e = new Error(`supabase ${r.status} ${await r.text().catch(() => '')}`); e.status = r.status; throw e; }
    const txt = await r.text();
    return txt ? JSON.parse(txt) : null;
}

async function callerOf(token) {
    if (!token) return null;
    const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const u = await r.json();
    return u && u.email ? { id: u.id, email: String(u.email).toLowerCase() } : null;
}

async function isOwner(email) {
    const rows = await rest(`owners?select=email&email=eq.${encodeURIComponent(email)}&limit=1`);
    return Array.isArray(rows) && rows.length > 0;
}

/* Every account. Supabase pages this at 1000 a page; the cap keeps one bad day from
   turning into an unbounded loop. */
async function accounts() {
    const out = [];
    for (let page = 1; page <= 10; page++) {
        const r = await fetch(`${SB}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: H, signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw new Error(`admin users ${r.status}`);
        const j = await r.json();
        const users = Array.isArray(j.users) ? j.users : [];
        for (const u of users) {
            const md = u.user_metadata || {};
            out.push({
                id: u.id,
                email: String(u.email || '').toLowerCase(),
                google_name: String(md.full_name || md.name || '').trim(),
                created_at: u.created_at,
                last_sign_in_at: u.last_sign_in_at || null,
                confirmed: !!(u.email_confirmed_at || u.confirmed_at),
            });
        }
        if (users.length < 1000) break;
    }
    return out;
}

const when = v => (v ? Date.parse(v) : 0);

/* The review of one submitted attempt, in the same shape the student's own page uses.
   Kept here rather than shared with /api/exam so the exam endpoint is not touched. */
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
            item.missed = (q.points || []).map((p, j) => (hit.has(j) ? null : p.text)).filter(Boolean);
        }
        return item;
    }).filter(Boolean);
}

/* Certificates. The table records that a certificate was made: a row, the file it
   points at, the mark it was made for, and when the row was created. It records
   nothing about sending: there is no sent_at column and no code that emails a
   certificate, so this never claims one went out. What it can say truthfully is
   whether the student can see it, which the exam's settings decide. */
function certsFor(email, rows, examBySlug) {
    const e = String(email || '').toLowerCase();
    if (!e) return [];
    return (rows || [])
        .filter(c => String(c.email || '').toLowerCase() === e || (Array.isArray(c.alt_emails) && c.alt_emails.map(x => String(x).toLowerCase()).includes(e)))
        .map(c => {
            const exam = examBySlug.get(c.exam_slug) || null;
            return {
                exam_slug: c.exam_slug,
                exam_title: exam ? exam.title : c.exam_slug,
                kind: c.kind,
                score: c.score === null || c.score === undefined ? null : Number(c.score),
                file_name: c.file_name || null,
                issued_at: c.created_at || null,
                visible: !!(exam && exam.settings && exam.settings.certificates === 'show'),
            };
        });
}

const brief = (att, exam) => ({
    id: att.id,
    slug: exam ? exam.slug : null,
    title: exam ? exam.title : null,
    year: exam ? exam.year || null : null,
    status: att.status,
    score: att.score === null || att.score === undefined ? null : Number(att.score),
    max: att.max_score === null || att.max_score === undefined ? null : Number(att.max_score),
    started_at: att.started_at,
    submitted_at: att.submitted_at || null,
    deadline: att.deadline,
    end_reason: att.end_reason || null,
});

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET') { res.status(405).json({ error: 'method' }); return; }
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    try {
        const user = await callerOf(token);
        if (!user) { res.status(401).json({ error: 'sign in' }); return; }
        if (!(await isOwner(user.email))) { res.status(403).json({ error: 'not owner' }); return; }

        const url = new URL(req.url, 'http://x');
        const one = String(url.searchParams.get('user') || '').trim();

        const [people, exams, attempts, profiles, certs] = await Promise.all([
            accounts(),
            rest('exams?select=id,slug,title,year,questions,settings,closes_at,published'),
            rest('exam_attempts?select=id,user_id,email,name,exam_id,status,score,max_score,started_at,submitted_at,saved_at,deadline,end_reason,qids,answers,detail,overrides&order=started_at.desc'),
            rest('students?select=user_id,name,email,year,college,updated_at'),
            rest('certificates?select=id,exam_slug,email,alt_emails,name,score,kind,file_name,created_at&order=created_at.desc'),
        ]);
        const examById = new Map((exams || []).map(e => [e.id, e]));
        const examBySlug = new Map((exams || []).map(e => [e.slug, e]));
        const profById = new Map((profiles || []).map(p => [p.user_id, p]));
        const attsByUser = new Map();
        for (const a of attempts || []) {
            if (!attsByUser.has(a.user_id)) attsByUser.set(a.user_id, []);
            attsByUser.get(a.user_id).push(a);
        }

        if (one) {
            const person = people.find(p => p.id === one);
            const list = attsByUser.get(one) || [];
            if (!person && !list.length) { res.status(404).json({ error: 'no student' }); return; }
            const prof = profById.get(one) || null;
            const email = person ? person.email : String(list[0].email || '').toLowerCase();
            const name = (prof && prof.name) || (person && person.google_name) || (list[0] && list[0].name) || email;
            res.status(200).json({
                certificates: certsFor(email, certs, examBySlug),
                student: {
                    id: one,
                    email,
                    name,
                    is_account: !!person,
                    joined_at: person ? person.created_at : null,
                    last_sign_in_at: person ? person.last_sign_in_at : null,
                    year: prof ? prof.year : null,
                    college: prof ? prof.college : null,
                },
                attempts: list.map(a => {
                    const e = examById.get(a.exam_id) || null;
                    const submitted = a.status === 'submitted';
                    return { ...brief(a, e), review: submitted && e ? reviewOf(e, a) : null, answers: a.answers || {} };
                }),
                now: Date.now(),
            });
            return;
        }

        /* The list: one row per account, with its own activity folded in. */
        const rows = people.map(p => {
            const list = attsByUser.get(p.id) || [];
            const prof = profById.get(p.id) || null;
            const submitted = list.filter(a => a.status === 'submitted');
            const last = list.slice().sort((x, y) => when(y.submitted_at || y.saved_at || y.started_at) - when(x.submitted_at || x.saved_at || x.started_at))[0] || null;
            const lastSeen = list.reduce((m, a) => Math.max(m, when(a.submitted_at), when(a.saved_at), when(a.started_at)), 0);
            const lastActive = Math.max(when(p.last_sign_in_at), lastSeen);
            const graded = submitted.filter(a => a.score !== null && a.score !== undefined && a.max_score);
            return {
                id: p.id,
                email: p.email,
                name: (prof && prof.name) || p.google_name || p.email.split('@')[0],
                year: prof ? prof.year : null,
                college: prof ? prof.college : null,
                joined_at: p.created_at,
                last_sign_in_at: p.last_sign_in_at,
                last_active: lastActive ? new Date(lastActive).toISOString() : null,
                attempts: list.length,
                submitted: submitted.length,
                avg: graded.length ? Math.round(graded.reduce((s, a) => s + (Number(a.score) / Number(a.max_score)), 0) / graded.length * 100) : null,
                last_attempt: last ? brief(last, examById.get(last.exam_id) || null) : null,
                certificates: certsFor(p.email, certs, examBySlug),
            };
        }).sort((a, b) => when(b.last_active) - when(a.last_active));

        /* Attempts whose account no longer exists: still people who sat an exam. */
        const known = new Set(people.map(p => p.id));
        const orphans = new Map();
        for (const a of attempts || []) {
            if (known.has(a.user_id)) continue;
            const cur = orphans.get(a.user_id) || { id: a.user_id, email: a.email, name: a.name, attempts: 0, submitted: 0, last_active: null, last_attempt: null, certificates: certsFor(a.email, certs, examBySlug) };
            cur.attempts += 1;
            if (a.status === 'submitted') cur.submitted += 1;
            const at = a.submitted_at || a.saved_at || a.started_at;
            if (!cur.last_active || when(at) > when(cur.last_active)) { cur.last_active = at; cur.last_attempt = brief(a, examById.get(a.exam_id) || null); }
            orphans.set(a.user_id, cur);
        }

        /* Certificates whose email is neither an account nor an attempt. These are
           people who were issued a certificate and would otherwise be invisible in
           this list, so they get their own block instead of being dropped. */
        const accountEmails = new Set(people.map(p => p.email));
        const attemptEmails = new Set((attempts || []).map(a => String(a.email || '').toLowerCase()));
        const loose = new Map();
        for (const c of certs || []) {
            const e = String(c.email || '').toLowerCase();
            if (!e || accountEmails.has(e) || attemptEmails.has(e)) continue;
            const exam = examBySlug.get(c.exam_slug) || null;
            const cur = loose.get(e) || { email: e, name: c.name || e, certificates: [] };
            cur.certificates.push({
                exam_slug: c.exam_slug,
                exam_title: exam ? exam.title : c.exam_slug,
                kind: c.kind,
                score: c.score === null || c.score === undefined ? null : Number(c.score),
                file_name: c.file_name || null,
                issued_at: c.created_at || null,
                visible: !!(exam && exam.settings && exam.settings.certificates === 'show'),
            });
            loose.set(e, cur);
        }

        res.status(200).json({ students: rows, orphans: [...orphans.values()], loose: [...loose.values()], total: rows.length, now: Date.now() });
    } catch (e) {
        console.error('students', e && e.message);
        res.status(502).json({ error: 'unavailable' });
    }
}
