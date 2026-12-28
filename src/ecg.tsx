import React, { useEffect, useRef } from 'react';
import { reduced } from './ui';

/* One heartbeat for the whole site, shaped like a real trace: a soft P wave, a sharp QRS, a soft T wave.
   The line is always whole; a point of light runs along it and leaves a tail, as on a monitor.
   Drawn on its own small canvas at the screen's full sharpness, whatever the 3D scene behind it can afford. */

/* The height of the trace (-.3 … 1) at u, measured in beat widths from the middle of the beat. */
const QRS = [[-.085, 0], [-.05, -.12], [0, 1], [.05, -.3], [.092, 0]];
const wave = (u: number) => .13 * Math.exp(-((u + .27) ** 2) / .0026) + .23 * Math.exp(-((u - .31) ** 2) / .0062);
const beat: [number, number][] = [];
for (let u = -.5; u < -.09; u += .012) beat.push([u, wave(u)]);
beat.push(...(QRS as [number, number][]));
for (let u = .104; u <= .56; u += .012) beat.push([u, wave(u)]);

/* Beats `size` wide around each of `at`, on a line from 0 to w. */
const trace = (w: number, at: number[], size: number, base: number, amp: number) => {
    const p: [number, number][] = [[0, base]];
    for (const c of at) for (const [u, v] of beat) { const x = c + u * size; if (x > p[p.length - 1][0] && x < w) p.push([x, base - v * amp]); }
    p.push([w, base]);
    return p;
};
/* The same trace as an SVG path, for what is printed and does not move. */
export const ecgPath = (w: number, at: number[], size: number, base: number, amp: number) =>
    'M' + trace(w, at, size, base, amp).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');

export type Grid = { cell: number; at: number }; // distance between beats, and where one of them stands
const evenly = (_: HTMLElement, w: number): Grid => { const n = Math.max(2, Math.round(w / 230)); return { cell: w / n, at: w / n / 2 }; };

export function Ecg({ className = '', grid = evenly, onBeat }: { className?: string; grid?: (el: HTMLElement, w: number) => Grid; onBeat?: (x: number) => void }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const cb = useRef({ grid, onBeat }); cb.current = { grid, onBeat };
    useEffect(() => {
        const el = ref.current!, g = el.getContext('2d'); if (!g) return;
        const still = reduced(), rest = document.createElement('canvas'), r = rest.getContext('2d')!;
        let w = 0, h = 0, k = 1, cell = 200, beats: number[] = [], line = new Path2D(), pts: [number, number][] = [], rgb = '11,122,131', dark = false;
        let raf = 0, last = 0, x = 0, first = true, seen = false;
        const ink1 = (a: number) => `rgba(${rgb},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
        const fade = (c: CanvasRenderingContext2D, a: number) => {
            const f = c.createLinearGradient(0, 0, w, 0), side = Math.min(.2, 70 / w);
            for (const [o, v] of [[0, 0], [side, a], [1 - side, a], [1, 0]]) f.addColorStop(o, ink1(v));
            return f;
        };
        const measure = () => {
            w = el.clientWidth; h = el.clientHeight; if (!w || !h) return;
            k = Math.min(3, devicePixelRatio || 1);
            for (const c of [el, rest]) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
            const G = cb.current.grid(el, w); cell = G.cell; beats = [];
            for (let c = G.at - Math.ceil(G.at / cell) * cell; c < w + cell; c += cell) if (c > 14 && c < w - 14) beats.push(c);
            pts = trace(w, beats, Math.min(cell * .92, h * 2.5), h * .72, h * .6);
            line = new Path2D(); pts.forEach(([a, b], i) => (i ? line.lineTo(a, b) : line.moveTo(a, b)));
            ink();
        };
        const ink = () => {
            /* whatever notation the theme uses, a painted pixel is plain red, green and blue */
            r.setTransform(1, 0, 0, 1, 0, 0); r.clearRect(0, 0, 1, 1); r.fillStyle = getComputedStyle(el).color; r.fillRect(0, 0, 1, 1);
            rgb = [...r.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(); dark = /dark/.test(document.documentElement.getAttribute('data-theme') || '');
            r.setTransform(k, 0, 0, k, 0, 0); r.clearRect(0, 0, w, h);
            r.lineJoin = r.lineCap = 'round'; r.lineWidth = 2; r.strokeStyle = fade(r, still ? .8 : dark ? .42 : .36); r.stroke(line);
            paint();
        };
        const yAt = (v: number) => { let i = 1; while (i < pts.length - 1 && pts[i][0] < v) i++; const [a, b] = [pts[i - 1], pts[i]]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (v - a[0]) / (b[0] - a[0] || 1))); };
        const paint = () => {
            g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.width, el.height);
            if (still) { g.drawImage(rest, 0, 0); return; }
            /* the first run draws the line; after that it is always there */
            const upTo = first ? Math.max(0, Math.min(w, x)) : w;
            if (upTo > 0) g.drawImage(rest, 0, 0, Math.round(upTo * k), el.height, 0, 0, Math.round(upTo * k), el.height);
            const tail = Math.min(cell * 1.15, w * .6);
            if (x <= 0 || x - tail >= w) return;
            const edge = Math.min(1, Math.max(0, Math.min(x, w - x) / Math.min(70, w * .2)));
            g.setTransform(k, 0, 0, k, 0, 0); g.save(); g.beginPath(); g.rect(x - tail, 0, tail, h); g.clip();
            g.lineJoin = g.lineCap = 'round';
            const lit = (a: number) => {
                const f = g.createLinearGradient(x - tail, 0, x, 0);
                for (const [o, v] of [[0, 0], [.45, .22], [.8, .7], [1, 1]]) {
                    const at = x - tail + tail * o, side = Math.min(1, Math.max(0, Math.min(at, w - at) / Math.min(70, w * .2)));
                    f.addColorStop(o, ink1(v * a * side));
                }
                return f;
            };
            for (const [lw, a] of [[14, .07], [7, .16], [2.6, 1]]) { g.lineWidth = lw; g.strokeStyle = lit(a); g.stroke(line); }
            g.restore();
            if (x < w) {
                const y = yAt(x), halo = g.createRadialGradient(x, y, 0, x, y, 13);
                halo.addColorStop(0, ink1(.46 * edge)); halo.addColorStop(1, ink1(0));
                g.fillStyle = halo; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill();
                g.globalAlpha = edge; g.fillStyle = dark ? '#fff' : ink1(1); g.beginPath(); g.arc(x, y, 3.1, 0, 7); g.fill(); g.globalAlpha = 1;
            }
        };
        const tick = (now: number) => {
            raf = requestAnimationFrame(tick);
            const dt = Math.min(.05, (now - last) / 1000); last = now;
            const was = x; x += dt * (first ? Math.max(cell / .95, w / 1.7) : cell / .95);
            if (cb.current.onBeat) for (const b of beats) if (was < b && x >= b) cb.current.onBeat(b + el.getBoundingClientRect().left);
            if (x > w + cell * 1.15) { x = -cell * .25; first = false; }
            paint();
        };
        const go = () => { const on = seen && !document.hidden && !still; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } };
        const ro = new ResizeObserver(measure); ro.observe(el);
        const io = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; go(); }); io.observe(el);
        const mo = new MutationObserver(ink); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        document.addEventListener('visibilitychange', go);
        return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect(); document.removeEventListener('visibilitychange', go); };
    }, []);
    return <canvas ref={ref} className={`mk-ecg ${className}`} aria-hidden="true" />;
}
