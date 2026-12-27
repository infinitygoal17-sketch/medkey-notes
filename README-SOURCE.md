# MedKey study notes: source

Live site: https://medkey-notes.vercel.app
Backend: Supabase project mjisicnnkbkqtugpprsk (tables: modules, files, additions, owners; storage buckets: notes, additions)
Hosting: Vercel project prj_f3Py8Uhg9AuQQMYSTZTCGkUfDscJ, team team_bXGUBKcza6YVGuAas72BoEIU

## Build and deploy
    npm install
    npm run build            # output in dist/
    npx vercel deploy --prod --yes --token <VERCEL_TOKEN>

.env.production holds VITE_SUPABASE_URL and the public anon key (safe to publish; row level security protects writes).

## Layout
- src/App.tsx: public pages (home, year, module, additions list, addition article, sign-in)
- src/owner.tsx: owner dashboard (notes upload, additions editor with rich text, ordering)
- src/i18n.tsx: Arabic/English dictionary, language provider (default Arabic, RTL), date formatting
- src/lib.ts: Supabase client, session, catalog hooks, storage helpers
- src/style.css: all styling, single light theme, logical properties for RTL
- src/fonts/palestine.otf: the Palestine Arabic font, restricted to Arabic codepoints via unicode-range
- src/rich.tsx: TipTap editor used only in the owner chunk

## UI animation libraries (added 2026-12-03)
Tailwind CSS v3 + the shadcn toolchain are set up so animated-component registries work:
- Skiper UI: registered as "@skiper-ui" in components.json. Add components with:
    npx shadcn@latest add @skiper-ui/skiperNN
  Free components only; pro components need a license key (not purchased).
- Vengeance UI: add components by URL, e.g.:
    npx shadcn@latest add https://raw.githubusercontent.com/Ashutoshx7/VengeanceUI/main/public/r/<name>.json
- Installed examples: src/components/ui/skiper-ui/skiper31.tsx (scroll text reveal),
  src/components/ui/skiper-ui/skiper3.tsx (play button), src/components/ui/animated-rays.tsx.
  None are rendered yet; import them where wanted.
- Animmaster Lib (animmasterlib.dev) is a PAID copy-paste library; not installed.

Notes: Tailwind preflight is disabled (tailwind.config.cjs) so the existing design in
src/style.css is untouched. Registry styles live in src/tw.css (imported after style.css).
Path alias "@" maps to src/. Postcss config is postcss.config.cjs (.cjs because package type is module).

## Content endpoint and protection (Dec 2026)

- `api/content.js` is the only server-side door to the content tables. It mints a 30-minute HttpOnly signed session (HMAC, `MK_SIGN`), limits each IP to 90 requests a minute, signs file links for 5 minutes, and reads with `SUPABASE_SERVICE_ROLE`. The browser never sees that key.
- The per-IP counter lives in Postgres: table `public.rl_hits` plus `public.rl_hit(p_key, p_limit)`, called over REST with the service key. An in-memory bucket in the function is only the fallback.
- `service_role` needed `select` on `public.modules`, `public.files`, `public.additions`, `public.subjects`; granted on 5 Dec 2026.
- Vercel env vars used by the function: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE`, `MK_SIGN`.
- The frontend falls back to a direct Supabase read if `/api/content` fails, so a bad deploy cannot blank the site.
- Still open: the anon key in the bundle can still read those tables. Closing that means revoking anon select and moving the owner's dashboard reads onto authenticated policies, which has to be verified with the owner signed in.
- The content guard (`src/guard.tsx`) runs on the book page only (`/note`). The subject additions are free to print, save and share.

## Cutover: closing direct public reads (RUN on 5 Dec 2026)

Status: done. `VITE_ALLOW_DIRECT_READS=false` is set in the Vercel env, production was rebuilt with it (the direct fallback is gone from the bundle), and `revoke select on public.modules, public.files, public.subjects from anon;` has been applied. The public key now gets 401 on those three tables; the site reads through `/api/content` with the service role. Additions were already authenticated-only. Rollback if ever needed is the one `grant` line below plus the flag set back to true.

The published build reads through `/api/content`. `VITE_ALLOW_DIRECT_READS` (Vercel env, inlined at build time) controls whether a failed endpoint may still fall back to reading Supabase directly from the browser. Unset or `true` keeps that safety net; `false` turns it off.

To close the direct public door:

1. Set `VITE_ALLOW_DIRECT_READS=false` in the Vercel project env and redeploy `main`. Confirm the served bundle carries the flag off (the direct fallback is gone, and a failed endpoint shows the retry notice instead of empty pages).
2. In Supabase SQL: `revoke select on public.modules, public.files, public.subjects from anon;`
   `additions` is already authenticated-only through RLS (no anon policy), so nothing to do there.
3. Verify: an anon REST call with the public key to those tables returns permission denied (42501); the site still renders every page through `/api/content`; a signed-in student still reads additions; the owner still reads and writes everything in the editor (his session is the authenticated role, untouched by this revoke).

Rollback, one line: `grant select on public.modules, public.files, public.subjects to anon;` and set `VITE_ALLOW_DIRECT_READS=true` if the fallback should come back.

What this does and does not buy: it closes direct public database access with the key that ships in the page, and it makes bulk retrieval go through a per-IP limit. It does not make visible material impossible to copy: a signed-in student can still read, select, print and save what they are allowed to see, and a phone camera beats every one of these controls.

## Notifications (web push, Dec 2026)

- `api/push.js` saves devices (`public.push_subs`) and sends notifications with the `web-push` package. Owner-only actions check the caller's Supabase session against `owners`. Migration: `supabase/migrations/20261227_push.sql` (applied 27 Dec 2026; rollback lines in the file).
- `public/sw.js` is the service worker. It only shows notifications and opens the link; it caches nothing.
- Vercel env: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET` (production + preview). Optional `VAPID_SUBJECT`.
- Students turn notifications on from the exam notice at the bottom of the page or the Exams page. iPhone needs the site added to the Home Screen first (iOS 16.4+).
- The owner sends from Dashboard → Exams and notifications: "exam is open", "reminder", or a custom message to everyone or one year.
- Automatic sends: `POST /api/push {"a":"tick"}` with `Authorization: Bearer $CRON_SECRET` announces an exam once an hour before it opens and once when it opens (`push_log` makes each one go out once). Call it every 5 minutes from a timer, e.g. Supabase pg_cron + pg_net, once the code is on production.
