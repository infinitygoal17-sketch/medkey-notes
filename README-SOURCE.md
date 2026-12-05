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
