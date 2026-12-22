/* The one door to the content tables.
   Session: an HMAC-signed cookie, 30 minutes. Limits: per IP, per minute, keyed by
   an HMAC of the address so no raw IP is stored anywhere.
   The service key never leaves the server. */
import crypto from 'node:crypto';

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE;
const SECRET = process.env.MK_SIGN || 'dev-only';

const WINDOW_MS = 60_000;
const PER_MIN = 240;
const buckets = new Map();

const ipOf = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
/* The limiter only needs to tell addresses apart, so it keys on an HMAC of the
   address: same limits, and the stored counter cannot be turned back into an IP. */
const keyOf = ip => crypto.createHmac('sha256', SECRET).update('rl:' + ip).digest('base64url').slice(0, 32);

function hit(ip) {
    const now = Date.now();
    const b = buckets.get(ip);
    if (!b || now - b.start > WINDOW_MS) { buckets.set(ip, { start: now, n: 1 }); return { ok: true, left: PER_MIN - 1 }; }
    b.n += 1;
    return { ok: b.n <= PER_MIN, left: Math.max(0, PER_MIN - b.n) };
}

/* Durable counter: one shared row per IP, so the limit holds across instances.
   Falls back to the in-memory bucket if the call fails, so a hiccup never blocks readers. */
async function durableHit(key) {
    try {
        const r = await fetch(`${SB}/rest/v1/rpc/rl_hit`, {
            method: 'POST',
            headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ p_key: key, p_limit: PER_MIN }),
        });
        if (!r.ok) return null;
        return Number(await r.json());
    } catch { return null; }
}

const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
function mint() {
    const payload = `${crypto.randomBytes(12).toString('base64url')}|${Date.now() + 30 * 60_000}`;
    return `${Buffer.from(payload).toString('base64url')}.${sign(payload)}`;
}
function valid(token) {
    if (!token) return false;
    const [body, sig] = String(token).split('.');
    if (!body || !sig) return false;
    const payload = Buffer.from(body, 'base64url').toString();
    if (sign(payload) !== sig) return false;
    return Number(payload.split('|')[1]) > Date.now();
}
const cookieOf = req => (String(req.headers.cookie || '').match(/(?:^|;\s*)mk_s=([^;]+)/) || [])[1] || '';

async function sbGet(path) {
    const r = await fetch(`${SB}/rest/v1/${path}`, {
        headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json' },
    });
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    return r.json();
}

async function signFile(path) {
    const r = await fetch(`${SB}/storage/v1/object/sign/additions/${path.split('/').map(encodeURIComponent).join('/')}`, {
        method: 'POST',
        headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresIn: 300 }),
    });
    if (!r.ok) { const e = new Error(`sign ${r.status}`); e.status = r.status; throw e; }
    const j = await r.json();
    return j.signedURL ? `${SB}/storage/v1${j.signedURL}` : null;
}

/* The catalog changes rarely, so each server instance keeps it for 30 seconds: a crowd
   opening the site at once (an exam) costs a handful of reads instead of four per visitor.
   A manual reload (?r=) always reads fresh. */
const DURABLE_AFTER = 40;
const CAT = new Map();
function catalog(withAdds, fresh) {
    const k = withAdds ? 'a' : 'n';
    const c = CAT.get(k);
    if (!fresh && c && c.until > Date.now()) return c.p;
    const p = Promise.all([
        sbGet('modules?select=*&order=year.asc,position.asc'),
        sbGet('files?select=*&kind=eq.note&order=created_at.desc'),
        withAdds ? sbGet('additions?select=*&order=position.asc,created_at.desc') : Promise.resolve([]),
        sbGet('subjects?select=*&order=position.asc,created_at.asc'),
    ]).then(r => ({ ok: true, r }), e => ({ ok: false, e }));
    p.then(v => { if (!v.ok) CAT.delete(k); });
    CAT.set(k, { until: Date.now() + 30_000, p });
    return p;
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const key = keyOf(ipOf(req));
    const url = new URL(req.url, 'http://x');
    const file = url.searchParams.get('file');
    const want = url.searchParams.get('key');
    /* The reads and the limit counter start together, so a cold call costs one
       round trip to Supabase instead of two. A failed read is caught here and
       rethrown below, so it can never surface as an unhandled rejection. */
    const dataP = file ? null : catalog(!!want, url.searchParams.has('r'));

    /* The shared counter in the database is only consulted once an address is already busy
       in this instance, so a normal visit costs no database write. */
    const local = hit(key);
    const count = local.ok && PER_MIN - local.left <= DURABLE_AFTER ? null : await durableHit(key);
    const gate = count === null ? local : { ok: count <= PER_MIN, left: Math.max(0, PER_MIN - count) };
    res.setHeader('X-RateLimit-Limit', String(PER_MIN));
    res.setHeader('X-RateLimit-Remaining', String(gate.left));
    if (!gate.ok) { res.status(429).json({ error: 'too many requests' }); return; }

    const token = cookieOf(req);
    const fresh = valid(token) ? null : mint();
    if (fresh) res.setHeader('Set-Cookie', `mk_s=${fresh}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=1800`);
    if (!valid(token) && !fresh) { res.status(401).json({ error: 'no session' }); return; }

    try {
        if (file) {
            const u = await signFile(file);
            if (!u) { res.status(404).json({ error: 'not found' }); return; }
            res.status(200).json({ url: u, expires: 300 });
            return;
        }
        const d = await dataP;
        if (!d.ok) throw d.e;
        const [modules, files, additions, subjects] = d.r;
        /* A visitor who already holds a session may reuse this for a few seconds, so
           a quick refresh paints from the browser cache instead of waiting on us. */
        if (!fresh) res.setHeader('Cache-Control', 'private, max-age=15, stale-while-revalidate=45');
        res.status(200).json({ modules, files, additions, subjects, signed: true });
    } catch (e) {
        res.status(e && e.status === 400 ? 404 : 502).json({ error: 'content unavailable' });
    }
}
