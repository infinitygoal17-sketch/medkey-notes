/* Photographs the home shelf from the live 3D scene, so the page can show it at once.
   Run it after changing src/components/book-scene.ts or the theme colours:
     npx vite --port 5173 &   node scripts/shelf-photos.cjs [version]
   Writes public/shelf/<version>/<row|pile>-<ar|en>-<theme>.webp (the whole shelf) and drop-... (each book cut out,
   for the moment they fall into place) and prints the measurements used in v7.css.
   Raise the version when the pictures change: they are cached for a year. Needs Playwright. */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const V = process.argv[2] || '1', OUT = path.join(__dirname, '../public/shelf', V);
const THEMES = ['light', 'sand', 'purple', 'dark', 'sanddark', 'purpledark'];
const VIEWS = { row: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, width: 1500, strip: 360 }, pile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, width: 900, strip: 560 } };
const MX = .05, MY = { row: .16, pile: .07 }; // room around the books for their shadows
(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    await Promise.all(Object.entries(VIEWS).flatMap(([view, v]) => ['ar', 'en'].map(async lang => {
        const c = await b.newContext({ viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor }); const p = await c.newPage();
        await p.addInitScript(l => { localStorage.setItem('medkey-lang.v1', l); sessionStorage.setItem('mk-3d', '0'); }, lang);
        await p.route('**/api/**', r => r.fulfill({ contentType: 'application/json', body: '{"modules":[],"files":[],"additions":[],"subjects":[],"exams":[]}' }));
        await p.goto('http://localhost:5173/'); await p.waitForSelector('.mk-home.is-flat'); await p.evaluate(() => document.fonts.ready);
        let cuts = null; for (const theme of THEMES) {
            const r = await p.evaluate(async ({ theme, lang, width, MX, my, stripW, cuts }) => {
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
                const f = v => +v.toFixed(3);
                /* each book alone, cut out, one under the other in a strip: these fall into place */
                const solo = i => { scene.solo(i); const o = document.createElement('canvas'); o.width = canvas.width; o.height = canvas.height; o.getContext('2d').drawImage(canvas, 0, 0); return o; };
                const all = [0, 1, 2, 3, 4].map(solo);
                const at = cuts || (() => { const b = all.map(o => { const d = o.getContext('2d').getImageData(0, 0, o.width, o.height).data; let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (let j = 0; j < o.height; j++) for (let q = 0; q < o.width; q++) if (d[(j * o.width + q) * 4 + 3] > 8) { if (q < x0) x0 = q; if (q > x1) x1 = q; if (j < y0) y0 = j; if (j > y1) y1 = j; } return [x0 - 2, y0 - 2, x1 + 3, y1 + 3]; });
                    return { cw: Math.max(...b.map(q => q[2] - q[0])), ch: Math.max(...b.map(q => q[3] - q[1])), p: b.map(q => [q[0], q[1]]) }; })();
                const strip = document.createElement('canvas'), z = stripW / at.cw, cell = Math.round(at.ch * z); strip.width = stripW; strip.height = cell * 5; const sg = strip.getContext('2d'); sg.imageSmoothingQuality = 'high';
                all.forEach((o, i) => sg.drawImage(o, at.p[i][0], at.p[i][1], at.cw, at.ch, 0, i * cell, stripW, cell));
                scene.dispose();
                return { strip: strip.toDataURL('image/webp', .7), cuts: at, place: [f(at.cw / k / w), f(at.ch / k / h), at.p.map(q => [f((q[0] / k - x) / w), f((q[1] / k - y) / h)])], url: out.toDataURL('image/webp', .72), ar: f(w / h), box: box.map(q => [f((q.x - x) / w), f((q.y - y) / h), f(q.w / w), f(q.h / h)]) };
            }, { theme, lang, width: v.width, MX, my: MY[view], stripW: v.strip, cuts });
            cuts = r.cuts; const st = Buffer.from(r.strip.split(',')[1], 'base64'); fs.writeFileSync(path.join(OUT, `drop-${view}-${lang}-${theme}.webp`), st);
            const buf = Buffer.from(r.url.split(',')[1], 'base64'); fs.writeFileSync(path.join(OUT, `${view}-${lang}-${theme}.webp`), buf);
            console.log(view, lang, theme, Math.round(buf.length / 1024) + ' KB', 'strip ' + Math.round(st.length / 1024) + ' KB', theme === 'light' ? JSON.stringify([r.ar, r.box]) + ' DROP ' + JSON.stringify(r.place) : '');
        }
        await c.close();
    })));
    await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
