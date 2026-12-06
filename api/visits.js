/* Today's visitors for the owner dashboard, from our own counter.
   Owner only: the caller's Supabase session is checked against the owners table. */
const SB = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE;
const ANON = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json' };

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) { res.status(401).json({ error: 'no session' }); return; }
    try {
        const u = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } });
        if (!u.ok) { res.status(401).json({ error: 'bad session' }); return; }
        const email = (await u.json()).email;
        if (!email) { res.status(401).json({ error: 'bad session' }); return; }
        const o = await fetch(`${SB}/rest/v1/owners?select=email&email=eq.${encodeURIComponent(email)}`, { headers: H });
        const owners = await o.json();
        if (!Array.isArray(owners) || owners.length === 0) { res.status(403).json({ error: 'not owner' }); return; }
        const r = await fetch(`${SB}/rest/v1/rpc/visits_today`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: '{}' });
        if (!r.ok) { res.status(502).json({ error: 'counter unavailable' }); return; }
        const j = await r.json();
        const row = Array.isArray(j) ? j[0] : j;
        res.status(200).json({ visitors: Number(row && row.visitors) || 0, views: Number(row && row.views) || 0 });
    } catch {
        res.status(502).json({ error: 'counter unavailable' });
    }
}
