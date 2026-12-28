/* Photographs the home shelf from the live 3D scene, so the page can show it at once.
   Run it after changing src/components/book-scene.ts or the theme colours:
     npx vite --port 5173 &   node scripts/shelf-photos.cjs [version]
   Writes public/shelf/<version>/<row|pile>-<ar|en>-<theme>.webp and prints the measurements used in v7.css.
   Raise the version when the pictures change: they are cached for a year. Needs Playwright. */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const V = process.argv[2] || '1', OUT = path.join(__dirname, '../public/shelf', V);
const THEMES = ['light', 'sand', 'purple', 'dark', 'sanddark', 'purpledark'];
const VIEWS = { row: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, width: 1500 }, pile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, width: 900 } };
const MX = .05, MY = { row: .16, pile: .07 }; // room around the books for their shadows
(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    await Promise.all(Object.entries(VIEWS).flatMap(([view, v]) => ['ar', 'en'].map(async lang => {
        const c = await b.newContext({ viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor }); const p = await c.newPage();
        await p.addInitScript(l => { localStorage.setItem('medkey-lang.v1', l); sessionStorage.setItem('mk-3d', '0'); }, lang);
        await p.route('**/api/**', r => r.fulfill({ contentType: 'application/json', body: '{"modules":[],"files":[],"additions":[],"subjects":[],"exams":[]}' }));
        await p.goto('http://localhost:5173/'); await p.waitForSelector('.mk-home.is-flat'); await p.evaluate(() => document.fonts.ready);
        for (const theme of THEMES) {
            const r = await p.evaluate(async ({ theme, lang, width, MX, my }) => {
                const root = document.documentElement; if (theme === 'light') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', theme);
                const { createBookScene } = await import('/src/components/book-scene.ts');
                const N = lang === 'ar' ? ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'] : ['One', 'Two', 'Three', 'Four', 'Five'];
                const spot = document.querySelector('.mk-home-spot'), s = spot.getBoundingClientRect(), canvas = document.createElement('canvas'), box = [];
                const links = [...document.querySelectorAll('.mk-home-bk > span')].map(e => e.firstChild.textContent);
                const scene = await createBookScene({ canvas, spot, lang, still: true, bare: true, displayFont: getComputedStyle(document.querySelector('.mk-home h1')).fontFamily,
                    text: links.map((label, i) => ({ title: label.split(' '), label, meta: '' })), onBox: (i, q) => { box[i] = q; }, onHover: () => {} });
                const k = canvas.width / innerWidth, [w, h] = canvas.dataset.fit.split(' ').map(Number), x = s.x + (s.width - w) / 2, y = s.y + (s.height - h) / 2;
                const out = document.createElement('canvas'); out.width = width; out.height = Math.round(width * h * (1 + 2 * my) / (w * (1 + 2 * MX)));
                const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, (x - w * MX) * k, (y - h * my) * k, w * (1 + 2 * MX) * k, h * (1 + 2 * my) * k, 0, 0, out.width, out.height);
                scene.dispose();
                const f = v => +v.toFixed(3);
                return { url: out.toDataURL('image/webp', .72), ar: f(w / h), box: box.map(q => [f((q.x - x) / w), f((q.y - y) / h), f(q.w / w), f(q.h / h)]) };
            }, { theme, lang, width: v.width, MX, my: MY[view] });
            const buf = Buffer.from(r.url.split(',')[1], 'base64'); fs.writeFileSync(path.join(OUT, `${view}-${lang}-${theme}.webp`), buf);
            console.log(view, lang, theme, Math.round(buf.length / 1024) + ' KB', theme === 'light' ? JSON.stringify([r.ar, r.box]) : '');
        }
        await c.close();
    })));
    await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
