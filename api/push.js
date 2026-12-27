/* Browser notifications (web push).

   GET  /api/push                          { key }  the public VAPID key the browser subscribes with
   POST { a:'sub',   sub, lang, year }     save this device (anyone; no account needed)
   POST { a:'unsub', endpoint }            forget this device
   POST { a:'stats' }                      owner: how many devices, and the last sends
   POST { a:'send',  title, body, url, year? }   owner: send a message now
   POST { a:'exam',  slug, kind }          owner: announce an exam now (kind 'open' or 'soon')
   POST { a:'tick' }                       timer: announce exams that open within the hour, and
                                           exams that just opened. Each goes out once per opening
                                           time (push_log). Needs Authorization: Bearer CRON_SECRET,
                                           or an owner's session.

   Devices live in public.push_subs, server-only (service role). Dead devices (404/410 from the
   push service) are removed as we go. Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE,
   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, optional VAPID_SUBJECT and CRON_SECRET. */
import webpush from 'web-push';

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE;
const ANON = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const PUB = process.env.VAPID_PUBLIC_KEY || '';
const PRIV = process.env.VAPID_PRIVATE_KEY || '';
const SUBJECT = process.env.VAPID_SUBJECT || 'https://medkey-notes.vercel.app';
const CRON = process.env.CRON_SECRET || '';
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json', 'Content-Type': 'application/json' };
if (PUB && PRIV) webpush.setVapidDetails(SUBJECT, PUB, PRIV);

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

/* A few saves a minute per address is plenty for real people. */
const HITS = new Map();
function limited(ip) {
    const now = Date.now(), h = HITS.get(ip);
    if (!h || h.until < now) { HITS.set(ip, { n: 1, until: now + 60_000 }); if (HITS.size > 5000) HITS.clear(); return false; }
    return ++h.n > 12;
}

const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
/* Exam titles are written "عربي · English": each device gets its own language. */
const titleIn = (t, lang) => { const p = String(t || '').split(' · '); return clip(lang === 'en' ? (p[1] || p[0]) : p[0], 90); };
const timeIn = (iso, lang) => new Date(iso).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' });

function examMessage(exam, kind, lang) {
    const name = titleIn(exam.title, lang), url = `/exam/${exam.slug}`, tag = `exam-${exam.slug}-${kind}`;
    if (kind === 'open') return lang === 'en'
        ? { title: 'The exam is open now', body: `${name}. Tap to start.`, url, tag }
        : { title: 'الامتحان بدأ دلوقتي', body: `${name}. دوس وادخل.`, url, tag };
    const at = exam.opens_at ? timeIn(exam.opens_at, lang) : '';
    return lang === 'en'
        ? { title: 'Exam coming up', body: at ? `${name} opens ${at}.` : `${name} opens soon.`, url, tag }
        : { title: 'الامتحان كمان شوية', body: at ? `${name} يبدأ ${at}.` : `${name} قرّب يبدأ.`, url, tag };
}

/* Send one message (or one per language) to every device, or to one year plus the
   devices that follow every year. Returns the counts. */
async function sendAll(make, year) {
    const filter = year ? `&or=(year.is.null,year.eq.${Number(year)})` : '';
    const subs = (await rest(`push_subs?select=endpoint,p256dh,auth,lang${filter}`)) || [];
    let sent = 0, failed = 0; const dead = [];
    const queue = subs.slice();
    async function worker() {
        for (let s = queue.shift(); s; s = queue.shift()) {
            const msg = make(s.lang === 'en' ? 'en' : 'ar');
            try {
                await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                    JSON.stringify({ ...msg, lang: s.lang, dir: s.lang === 'en' ? 'ltr' : 'rtl' }), { TTL: 6 * 3600, urgency: 'high' });
                sent++;
            } catch (e) {
                failed++;
                if (e && (e.statusCode === 404 || e.statusCode === 410)) dead.push(s.endpoint);
            }
        }
    }
    await Promise.all(Array.from({ length: Math.min(24, subs.length) }, worker));
    for (let i = 0; i < dead.length; i += 50) {
        const list = dead.slice(i, i + 50).map(e => `"${e.replace(/"/g, '')}"`).join(',');
        await rest(`push_subs?endpoint=in.(${encodeURIComponent(list)})`, { method: 'DELETE' }).catch(() => {});
    }
    return { sent, failed, removed: dead.length, devices: subs.length };
}

async function logSend(row) {
    /* The unique index makes a second automatic send for the same opening fail here, which is what we want. */
    return rest('push_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
}

async function tick(now = Date.now()) {
    const from = new Date(now - 20 * 60_000).toISOString(), to = new Date(now + 65 * 60_000).toISOString();
    const exams = (await rest(`exams?select=slug,title,year,opens_at&published=is.true&opens_at=gte.${from}&opens_at=lte.${to}`)) || [];
    const done = [];
    for (const exam of exams) {
        const kind = Date.parse(exam.opens_at) <= now ? 'open' : 'soon';
        /* Claim the slot first, so two timers running at once can't both send. */
        try { await logSend({ kind, ref: exam.slug, ref_at: exam.opens_at, title: exam.title }); } catch { continue; }
        const r = await sendAll(lang => examMessage(exam, kind, lang), exam.year);
        await rest(`push_log?kind=eq.${kind}&ref=eq.${encodeURIComponent(exam.slug)}&ref_at=eq.${encodeURIComponent(exam.opens_at)}`,
            { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sent: r.sent, failed: r.failed }) }).catch(() => {});
        done.push({ slug: exam.slug, kind, ...r });
    }
    return done;
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    try {
        if (req.method === 'GET') { res.status(200).json({ key: PUB || null }); return; }
        if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return; }
        let body = req.body;
        if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
        body = body || {};
        const a = String(body.a || '');
        const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';

        if (a === 'sub') {
            if (limited(ip)) { res.status(429).json({ error: 'slow down' }); return; }
            const s = body.sub || {};
            const endpoint = String(s.endpoint || ''), p256dh = String((s.keys || {}).p256dh || ''), auth = String((s.keys || {}).auth || '');
            if (!/^https:\/\/[^\s]{10,900}$/.test(endpoint) || !/^[\w-]{20,200}$/.test(p256dh) || !/^[\w-]{8,100}$/.test(auth)) { res.status(400).json({ error: 'bad subscription' }); return; }
            const year = [1, 2, 3, 4, 5].includes(Number(body.year)) ? Number(body.year) : null;
            await rest('push_subs?on_conflict=endpoint', {
                method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
                body: JSON.stringify({ endpoint, p256dh, auth, lang: body.lang === 'en' ? 'en' : 'ar', year, updated_at: new Date().toISOString() }),
            });
            res.status(200).json({ ok: true }); return;
        }
        if (a === 'unsub') {
            const endpoint = String(body.endpoint || '');
            if (endpoint) await rest(`push_subs?endpoint=eq.${encodeURIComponent(endpoint)}`, { method: 'DELETE' });
            res.status(200).json({ ok: true }); return;
        }

        /* Everything below sends or reads counts: owner, or the timer with its secret. */
        const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        const byTimer = !!CRON && bearer === CRON;
        if (!byTimer) {
            const user = await callerOf(bearer);
            if (!user) { res.status(401).json({ error: 'sign in' }); return; }
            if (!(await isOwner(user.email))) { res.status(403).json({ error: 'not owner' }); return; }
        }
        if ((a === 'send' || a === 'exam' || a === 'tick') && !(PUB && PRIV)) { res.status(503).json({ error: 'push keys missing' }); return; }

        if (a === 'tick') { res.status(200).json({ done: await tick() }); return; }
        if (byTimer) { res.status(403).json({ error: 'timer can only tick' }); return; }

        if (a === 'stats') {
            const [subs, log] = await Promise.all([
                rest('push_subs?select=year,lang'),
                rest('push_log?select=kind,ref,title,sent,failed,created_at&order=created_at.desc&limit=6'),
            ]);
            const byYear = { all: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
            for (const s of subs || []) byYear[s.year || 'all']++;
            res.status(200).json({ devices: (subs || []).length, byYear, log: log || [], ready: !!(PUB && PRIV) }); return;
        }
        if (a === 'send') {
            const title = clip(body.title, 80), text = clip(body.body, 240);
            const url = /^\/[\w\-/?=&#.%]*$/.test(String(body.url || '')) ? String(body.url) : '/';
            if (!title) { res.status(400).json({ error: 'title' }); return; }
            const year = [1, 2, 3, 4, 5].includes(Number(body.year)) ? Number(body.year) : null;
            const r = await sendAll(() => ({ title, body: text, url, tag: 'mk-' + Date.now() }), year);
            await logSend({ kind: 'manual', title, sent: r.sent, failed: r.failed }).catch(() => {});
            res.status(200).json(r); return;
        }
        if (a === 'exam') {
            const kind = body.kind === 'soon' ? 'soon' : 'open';
            const rows = await rest(`exams?select=slug,title,year,opens_at&slug=eq.${encodeURIComponent(String(body.slug || ''))}&limit=1`);
            const exam = rows && rows[0];
            if (!exam) { res.status(404).json({ error: 'no exam' }); return; }
            const r = await sendAll(lang => examMessage(exam, kind, lang), exam.year);
            await logSend({ kind: 'manual', ref: exam.slug, title: exam.title, sent: r.sent, failed: r.failed }).catch(() => {});
            res.status(200).json(r); return;
        }
        res.status(400).json({ error: 'action' });
    } catch (e) {
        res.status(500).json({ error: 'server', detail: String(e && e.message || e).slice(0, 200) });
    }
}
