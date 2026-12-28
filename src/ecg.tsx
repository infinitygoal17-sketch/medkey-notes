import React, { useEffect, useRef } from 'react';
import { reduced } from './ui';

/* One heartbeat for the whole site: straight strokes and sharp corners, thick, with a glow.
   (No rounded waves: the owner of the site does not want them.) The line is always whole; a light
   runs along it and leaves a long tail. It is drawn on its own small canvas at the screen's full
   sharpness, whatever the 3D scene behind it can afford. */

/* One beat, in units of its size: across from its middle, and up as a share of its height. */
const SHAPE = [[-.62, 0], [-.5, .1], [-.38, 0], [-.17, 0], [-.1, -.13], [0, 1], [.1, -.32], [.18, 0], [.36, 0], [.52, .2], [.68, 0]];

const trace = (w: number, at: number[], size: number, base: number, amp: (c: number) => number) => {
    const p: [number, number][] = [[-20, base]];
    for (const c of at) for (const [u, v] of SHAPE) p.push([c + u * size, base - v * amp(c)]);
    p.push([w + 20, base]);
    return p;
};
/* The same beats as an SVG path, for what is printed and does not move. */
export const ecgPath = (w: number, at: number[], size: number, base: number, amp: number) =>
    'M' + trace(w, at, size, base, () => amp).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');

export type Grid = {
    cell: number; at: number;                                  // distance between beats, and where one of them stands
    size?: number; amp?: number; line?: number; speed?: number;
    tall?: { from: number; to: number; amp: number };          // outside from…to the floor is open and beats stand taller
    covers?: { from: number; to: number; foot: number };       // books behind the line: above `foot` it turns pale, to be seen on them
    cues?: number[];                                           // where the passing light is reported (default: at every beat)
};
const evenly = (_: HTMLElement, w: number): Grid => ({ cell: Math.max(200, Math.min(235, w * .55)), at: w / 2 });

export function Ecg({ className = '', grid = evenly, onBeat }: { className?: string; grid?: (el: HTMLElement, w: number, h: number) => Grid; onBeat?: (i: number) => void }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const cb = useRef({ grid, onBeat }); cb.current = { grid, onBeat };
    useEffect(() => {
        const el = ref.current!, g = el.getContext('2d'); if (!g) return;
        const still = reduced(), rest = document.createElement('canvas'), lit = document.createElement('canvas');
        let w = 0, h = 0, k = 1, unit = 140, speed = 350, lw = 5, G: Grid = { cell: 225, at: 0 }, cues: number[] = [], line = new Path2D();
        let raf = 0, last = 0, x = 0, first = true, seen = false;
        const measure = () => {
            w = el.clientWidth; h = el.clientHeight; if (!w || !h) return;
            k = Math.min(3, devicePixelRatio || 1);
            for (const c of [el, rest, lit]) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
            G = cb.current.grid(el, w, h); unit = G.cell / 1.62; lw = G.line || Math.max(3, unit * .034); speed = G.speed || unit * 2.5;
            const base = h * .645, amp = Math.min(G.amp || unit * .37, h * .4) /* the rest of the height is room for the glow */, beats: number[] = [];
            for (let c = G.at - Math.ceil(G.at / G.cell) * G.cell; c < w; c += G.cell) if (c > 26 && c < w - 26) beats.push(c);
            const T = G.tall, pts = trace(w, beats, G.size || unit * .62, base, c => (T && (c < T.from || c > T.to) ? T.amp : amp));
            cues = G.cues || beats;
            line = new Path2D(); pts.forEach(([a, b], i) => (i ? line.lineTo(a, b) : line.moveTo(a, b)));
            ink();
        };
        /* Both states of the line are drawn once; running the light is then only a matter of showing a part of the second. */
        const ink = () => {
            if (!w || !h) return;
            const r = rest.getContext('2d')!, l = lit.getContext('2d')!;
            /* whatever notation the theme uses, a painted pixel is plain red, green and blue */
            r.setTransform(1, 0, 0, 1, 0, 0); r.clearRect(0, 0, 1, 1); r.fillStyle = getComputedStyle(el).color; r.fillRect(0, 0, 1, 1);
            const c = [...r.getImageData(0, 0, 1, 1).data.slice(0, 3)], dark = /dark/.test(document.documentElement.getAttribute('data-theme') || '');
            const rgb = (m: number, a: number, to = 0) => `rgba(${c.map(v => Math.round(v * m + to * (1 - m))).join()},${a})`, glow = rgb(dark ? 1 : .8, 1);
            for (const q of [r, l]) { q.setTransform(k, 0, 0, k, 0, 0); q.clearRect(0, 0, w, h); q.lineJoin = q.lineCap = 'round'; q.lineWidth = lw; }
            r.strokeStyle = dark ? rgb(still ? .85 : .62, .94) : rgb(still ? .85 : .52, .94, 250); r.stroke(line);
            l.strokeStyle = glow; l.shadowColor = glow;
            for (const [blur, a] of [[.32, .8], [.14, .8]]) { l.shadowBlur = unit * blur * k; l.globalAlpha = a; l.stroke(line); }
            l.shadowBlur = 0; l.globalAlpha = 1; l.strokeStyle = dark ? '#fff' : rgb(.62, 1); l.stroke(line);
            for (const [q, pale] of [[r, '228,217,184'], [l, '255,251,240']] as const) {
                /* on the covers: their gold at rest, near white in the light; only what is already painted changes colour */
                if (G.covers) {
                    const { from, to, foot } = G.covers, f = q.createLinearGradient(0, foot - lw * 2.4, 0, foot + lw * .4);
                    f.addColorStop(0, `rgba(${pale},1)`); f.addColorStop(1, `rgba(${pale},0)`);
                    q.globalCompositeOperation = 'source-atop'; q.fillStyle = f; q.fillRect(from, 0, to - from, h);
                }
                const side = Math.min(.14, 54 / w), f = q.createLinearGradient(0, 0, w, 0);
                for (const [o, v] of [[0, 0], [side, 1], [1 - side, 1], [1, 0]]) f.addColorStop(o, `rgba(0,0,0,${v})`);
                q.globalCompositeOperation = 'destination-in'; q.fillStyle = f; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'source-over';
            }
            paint();
        };
        const paint = () => {
            g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, el.width, el.height);
            if (still) { g.drawImage(rest, 0, 0); return; }
            const tail = Math.min(unit * 2.2, w * .75), nose = unit * .13, a = Math.max(0, Math.floor((x - tail) * k)), b = Math.min(el.width, Math.ceil((x + nose) * k));
            if (b > a) {
                g.drawImage(lit, a, 0, b - a, el.height, a, 0, b - a, el.height);
                const f = g.createLinearGradient((x - tail) * k, 0, (x + nose) * k, 0), n = tail / (tail + nose);
                for (const [o, v] of [[0, 0], [.35 * n, .07], [.62 * n, .27], [.82 * n, .6], [n, 1], [1, 0]]) f.addColorStop(o, `rgba(0,0,0,${v})`);
                g.globalCompositeOperation = 'destination-in'; g.fillStyle = f; g.fillRect(0, 0, el.width, el.height);
            }
            /* the first run draws the line; after that it is always there */
            const upTo = first ? Math.round(Math.max(0, Math.min(w, x)) * k) : el.width;
            g.globalCompositeOperation = 'destination-over'; if (upTo > 0) g.drawImage(rest, 0, 0, upTo, el.height, 0, 0, upTo, el.height);
        };
        const tick = (now: number) => {
            raf = requestAnimationFrame(tick);
            const dt = Math.min(.05, (now - last) / 1000); last = now;
            const was = x; x += dt * (first ? Math.max(speed, w / 1.7) : speed);
            cues.forEach((c, i) => { if (was < c && x >= c) cb.current.onBeat?.(i); });
            if (x > w + unit * 2.2) { x = -unit * .4; first = false; }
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
