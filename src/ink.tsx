import React, { useEffect, useRef, useState } from 'react';
import { reduced } from './ui';

/* Motion that means something: words are written, lines are drawn, and both answer the scroll.
   One small driver feeds every element a number from 0 to 1 (--p) for how far it has come up the
   screen; the CSS decides what that does. Reduced motion gets the finished state at once. */

type Item = { el: HTMLElement; from: number; to: number; p: number; put: (p: number) => void };
const items = new Set<Item>();
let raf = 0, last = 0;
function step(now: number) {
    raf = 0;
    const ease = 1 - Math.pow(.84, Math.min(12, Math.max(1, (now - last) / 16.7))); last = now; // the same pace on slow and fast screens
    const vh = innerHeight; let busy = false;
    const tops = [...items].map(i => [i, i.el.getBoundingClientRect().top] as const);
    const end = scrollY + vh >= document.documentElement.scrollHeight - 4; // what cannot scroll further is finished
    for (const [i, top] of tops) {
        const goal = end && top < vh ? 1 : Math.min(1, Math.max(0, (i.from * vh - top) / ((i.from - i.to) * vh)));
        const next = Math.abs(goal - i.p) < .002 ? goal : i.p + (goal - i.p) * ease;
        if (next !== i.p) { i.p = next; i.put(next); busy = true; }
    }
    if (busy) raf = requestAnimationFrame(step);
}
const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
if (typeof window !== 'undefined') { addEventListener('scroll', wake, { passive: true }); addEventListener('resize', wake); }

/* --p runs from 0 when the element's top is at `from` of the screen height to 1 at `to`.
   A number set on a big element is worked out again for everything inside it on every frame, so a heavy
   scene passes `put` and touches only the parts that moved. */
export function useProgress<E extends HTMLElement>(from = .95, to = .5, put?: (el: E, p: number) => void) {
    const ref = useRef<E>(null);
    useEffect(() => {
        const el = ref.current; if (!el) return;
        const set = (p: number) => put ? put(el, p) : el.style.setProperty('--p', p.toFixed(4));
        if (reduced()) { set(1); return; }
        const it: Item = { el, from, to, p: 0, put: set };
        set(0);
        items.add(it);
        const ro = new ResizeObserver(wake); ro.observe(document.documentElement); wake();
        return () => { items.delete(it); ro.disconnect(); };
    }, [from, to]); // eslint-disable-line react-hooks/exhaustive-deps
    return ref;
}

export function useSeen<E extends Element>(margin = '0px 0px -14% 0px') {
    const ref = useRef<E>(null);
    const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined' || reduced());
    useEffect(() => {
        if (seen || !ref.current) return;
        const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: margin });
        io.observe(ref.current);
        return () => io.disconnect();
    }, [seen, margin]);
    return [ref, seen] as const;
}

/* A line of text written word by word, in reading direction, at the speed of a hand. */
export function Write({ children, as: As = 'span', className = '', delay = 0, speed = 1, id, dir }: { children: string; as?: 'h1' | 'h2' | 'h3' | 'p' | 'span'; className?: string; delay?: number; speed?: number; id?: string; dir?: 'auto' | 'ltr' | 'rtl' }) {
    const [ref, seen] = useSeen<HTMLElement>();
    let at = delay;
    const ltr = !/[\u0600-\u06FF]/.test(children);
    return React.createElement(As, { ref, id, dir, className: `mk-wr${ltr ? ' is-ltr' : ''}${seen ? ' is-in' : ''} ${className}` },
        children.split(' ').map((w, i) => {
            const dur = (.16 + Math.min(14, w.length) * .045) / speed, s = { ['--at' as string]: `${at.toFixed(2)}s`, ['--du' as string]: `${dur.toFixed(2)}s` } as React.CSSProperties;
            at += dur * .82;
            return <React.Fragment key={i}>{i > 0 && ' '}<span style={s}>{w}</span></React.Fragment>;
        }));
}

/* A heartbeat drawn by the scroll: the rule that opens a section. */
export function PulseRule({ className = '' }: { className?: string }) {
    const ref = useProgress<HTMLDivElement>(.98, .62);
    return <div ref={ref} className={`mk-prule ${className}`} aria-hidden="true">
        <svg viewBox="0 0 600 40" preserveAspectRatio="none"><path pathLength={1} d="M0 28 H236 Q250 28 256 22 Q262 28 272 28 L282 28 L288 33 L298 3 L309 38 L316 28 H334 Q348 28 356 18 Q364 28 376 28 H600" /></svg>
    </div>;
}

/* A Lucide icon that draws itself: every stroke gets the same nominal length. */
export function Drawn({ children, className = '' }: { children: React.ReactNode; className?: string }) {
    const [ref, seen] = useSeen<HTMLSpanElement>();
    useEffect(() => { ref.current?.querySelectorAll('path,circle,line,rect,polyline,ellipse').forEach(e => e.setAttribute('pathLength', '1')); });
    return <span ref={ref} className={`mk-drawn${seen ? ' is-in' : ''} ${className}`} aria-hidden="true">{children}</span>;
}
