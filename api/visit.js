/* First-party visit counter.
   One row per device per day: the device is an HMAC of address + user agent, so
   nothing raw is stored. The page calls this after it paints, so it never delays
   the content, and a failure is silent. */
import crypto from 'node:crypto';

const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE;
const SECRET = process.env.MK_SIGN || 'dev-only';

const ipOf = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
const uaOf = req => String(req.headers['user-agent'] || '').slice(0, 200);
const devOf = (ip, ua) => crypto.createHmac('sha256', SECRET).update('v:' + ip + '|' + ua).digest('base64url').slice(0, 32);

/* The dashboard and the account page are the owner's own screens, not visits. */
const PRIVATE = /^\/(owner|account)(\/|$)/;
/* Crawlers, link previews and uptime checks are not readers. */
const BOT = /bot|crawl|spider|slurp|headless|preview|curl|wget|python-requests|vercel|monitor|facebookexternalhit|embedly|whatsapp|telegrambot/i;

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') { res.status(204).end(); return; }
    const path = String((req.body && req.body.p) || '/').slice(0, 120);
    const ua = uaOf(req);
    if (PRIVATE.test(path) || BOT.test(ua)) { res.status(204).end(); return; }
    /* The day rolls over in Cairo, where the owner reads the number. */
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
    try {
        await fetch(`${SB}/rest/v1/rpc/visit_bump`, {
            method: 'POST',
            headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ p_day: day, p_dev: devOf(ipOf(req), ua) }),
        });
    } catch { /* counting must never surface to the reader */ }
    res.status(204).end();
}
