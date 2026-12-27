import React from 'react';
import { useI18n } from '../i18n';
import { BookFaces } from './book3d';

/* Step one of "your book in two steps": the five years stand as five books on a heartbeat.
   The shelf is the flat line of an ECG trace that runs the full width of the screen; a monitor
   sweep draws it left to right, and each book lifts as the beat passes under it. Picking a year
   pulls its book out and turns it to show the cover. Arrow keys move along the shelf, and the
   number keys 1-5 still work. */

const YEARS = [1, 2, 3, 4, 5];
const HEIGHTS = [0, 0.9, 0.97, 1, 0.94, 0.88];

export function plural(lang: string, n: number, one: string, two: string, few: string, many: string) {
    if (lang !== 'ar') return n === 1 ? one : few;
    return n === 1 ? one : n === 2 ? two : n <= 10 ? few : many;
}

/* One P-QRS-T complex starting at x, on baseline b, R wave of height a. */
function complex(x: number, b: number, a: number, k: number) {
    const s = (v: number) => (x + v * k).toFixed(1);
    return ` H${s(14)} Q${s(24)} ${b - 9 * k} ${s(34)} ${b}`
        + ` H${s(46)} L${s(52)} ${b + 6 * k} L${s(60)} ${b - a} L${s(68)} ${b + a * 0.22} L${s(76)} ${b}`
        + ` H${s(92)} Q${s(107)} ${b - a * 0.17} ${s(122)} ${b} H${s(150)}`;
}

/* The whole trace: complexes on both sides of the shelf, a flat line under the books.
   When a side is too narrow for a whole complex (phones), one complex is centred on its
   R wave in that margin, so the beat still shows; the rest of it hides behind the books. */
function tracePath(w: number, b: number, z0: number, z1: number, a: number, k: number) {
    const cw = 150 * k, gap = 92 * k, pad = 34 * k, r = 60 * k;
    const xs: number[] = [];
    if (z0 < cw + pad) xs.push(z0 / 2 - r);
    else for (let x = z0 - pad - cw; x > -cw * 0.6; x -= cw + gap) xs.unshift(x);
    if (w - z1 < cw + pad) xs.push(z1 + (w - z1) / 2 - r);
    else for (let x = z1 + pad; x + cw * 0.6 < w; x += cw + gap) xs.push(x);
    let d = `M0 ${b}`, end = 0;
    for (const x of xs) {
        if (x > end) d += ` H${x.toFixed(1)}`;
        d += complex(Math.max(x, end), b, a, k);
        end = Math.max(x, end) + cw;
    }
    return d + (end < w ? ` H${w}` : '');
}

function useMonitor(stage: React.RefObject<HTMLDivElement>, shelf: React.RefObject<HTMLDivElement>, books: React.MutableRefObject<(HTMLButtonElement | null)[]>) {
    const svg = React.useRef<SVGSVGElement>(null);
    const oldP = React.useRef<SVGPathElement>(null);
    const newP = React.useRef<SVGPathElement>(null);
    const head = React.useRef<SVGCircleElement>(null);
    React.useEffect(() => {
        const st = stage.current, sh = shelf.current, sv = svg.current, po = oldP.current, pn = newP.current, hd = head.current;
        if (!st || !sh || !sv || !po || !pn || !hd) return;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)');
        let L = 0, W = 0, raf = 0, t0 = performance.now(), shown = true, sweep = -1;
        const beat: number[] = [];
        const build = () => {
            const r = sv.getBoundingClientRect(), s = sh.getBoundingClientRect();
            W = r.width;
            const sink = parseFloat(getComputedStyle(st).getPropertyValue('--sink')) || 0;
            const b = s.bottom - r.top + sink;
            const k = W < 640 ? 0.6 : 1;
            const a = Math.min(b - 10, (W < 640 ? 70 : 112));
            sv.setAttribute('viewBox', `0 0 ${W.toFixed(0)} ${r.height.toFixed(0)}`);
            const d = tracePath(W, b, s.left - r.left, s.right - r.left, a, k);
            po.setAttribute('d', d); pn.setAttribute('d', d);
            L = po.getTotalLength();
            if (still.matches) { po.style.strokeDasharray = 'none'; pn.style.strokeDasharray = '0 1'; hd.style.opacity = '0'; }
        };
        const frame = (now: number) => {
            raf = requestAnimationFrame(frame);
            if (!shown || !L) return;
            const speed = W < 640 ? 210 : 330; // px per second along the trace
            const gap = 54, fresh = W < 640 ? 110 : 170;
            const cycle = (L + gap) / speed * 1000;
            const n = Math.floor((now - t0) / cycle);
            const s = ((now - t0) % cycle) / cycle * (L + gap);
            po.style.strokeDasharray = `${s.toFixed(1)} ${gap} ${L.toFixed(1)}`;
            pn.style.strokeDasharray = `0 ${Math.max(0, s - fresh).toFixed(1)} ${Math.min(s, fresh).toFixed(1)} ${L.toFixed(1)}`;
            const p = po.getPointAtLength(Math.min(s, L));
            hd.setAttribute('cx', p.x.toFixed(1)); hd.setAttribute('cy', p.y.toFixed(1));
            hd.style.opacity = s > L ? '0' : '1';
            if (n !== sweep) { sweep = n; beat.length = 0; }
            const r = sv.getBoundingClientRect();
            books.current.forEach((el, v) => {
                if (!el || beat[v]) return;
                const q = el.getBoundingClientRect();
                const x = p.x + r.left;
                if (x >= q.left && x <= q.right) {
                    beat[v] = 1;
                    el.classList.remove('is-beat'); void el.offsetWidth; el.classList.add('is-beat');
                }
            });
        };
        build();
        const ro = new ResizeObserver(build);
        ro.observe(st);
        const io = new IntersectionObserver(([e]) => { shown = e.isIntersecting; }, { rootMargin: '80px' });
        io.observe(st);
        const vis = () => { shown = document.visibilityState === 'visible'; };
        document.addEventListener('visibilitychange', vis);
        if (!still.matches) raf = requestAnimationFrame(frame);
        /* the picked book changes the shelf width: rebuild once it has settled */
        const tr = (e: TransitionEvent) => { if (e.propertyName === 'width') build(); };
        sh.addEventListener('transitionend', tr);
        return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', vis); sh.removeEventListener('transitionend', tr); };
    }, [stage, shelf, books]);
    return { svg, oldP, newP, head };
}

export function YearShelf({ n, setN, counts, onPick }: { n: number; setN: (v: number) => void; counts: number[]; onPick?: (v: number) => void }) {
    const { t, d, lang } = useI18n();
    const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
    const stage = React.useRef<HTMLDivElement>(null);
    const shelf = React.useRef<HTMLDivElement>(null);
    const mon = useMonitor(stage, shelf, refs);
    const pick = (v: number) => { setN(v); onPick?.(v); };
    const onKey = (e: React.KeyboardEvent) => {
        const rtl = lang === 'ar';
        const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
        const back = rtl ? 'ArrowRight' : 'ArrowLeft';
        let v = n;
        if (e.key === fwd) v = Math.min(5, n + 1);
        else if (e.key === back) v = Math.max(1, n - 1);
        else if (e.key === 'Home') v = 1;
        else if (e.key === 'End') v = 5;
        else return;
        e.preventDefault();
        setN(v);
        refs.current[v]?.focus();
    };
    return <div className="mk-stage" ref={stage}>
        <svg className="mk-mon" ref={mon.svg} aria-hidden="true" focusable="false">
            <defs>
                <linearGradient id="mk-mon-fade" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0" stopColor="currentColor" stopOpacity="0" />
                    <stop offset=".08" stopColor="currentColor" stopOpacity="1" />
                    <stop offset=".92" stopColor="currentColor" stopOpacity="1" />
                    <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
            </defs>
            <path className="mk-mon-old" ref={mon.oldP} />
            <path className="mk-mon-new" ref={mon.newP} />
            <circle className="mk-mon-head" ref={mon.head} r="4.5" />
        </svg>
        <div className="mk-shelf" ref={shelf} role="tablist" aria-label={t('pickYear')} onKeyDown={onKey}>
            {YEARS.map(v => {
                const c = counts[v] || 0;
                const meta = c ? plural(lang, c, t('modules1'), t('modules2'), t('modulesCount', { n: c }), t('modulesMany', { n: c })) : t('comingSoon');
                return <button
                    key={v}
                    ref={el => { refs.current[v] = el; }}
                    type="button"
                    role="tab"
                    id={`mk-yt-${v}`}
                    aria-selected={v === n}
                    aria-controls="mk-mods"
                    tabIndex={v === n ? 0 : -1}
                    aria-label={`${t('yearTitle', { y: d.yearName[v] })}, ${meta}`}
                    className={`mk-bk mk-bk-${v}${v === n ? ' is-on' : ''}${c ? '' : ' is-empty'}`}
                    style={{ ['--hf' as string]: HEIGHTS[v] } as React.CSSProperties}
                    onClick={() => pick(v)}
                    onAnimationEnd={e => e.currentTarget.classList.remove('is-beat')}
                >
                    <span className="mk-bk-body">
                        <BookFaces
                            title={<>{lang === 'ar' ? 'السنة' : 'Year'}<br />{d.yearName[v]}</>}
                            meta={meta}
                            spine={<>
                                <b className="mk-sp-n">{v}</b>
                                <span className="mk-sp-t"><span>{t('yearTitle', { y: d.yearName[v] })}</span></span>
                                <i className="mk-sp-mk" dir="ltr">MK</i>
                            </>}
                        />
                    </span>
                </button>;
            })}
        </div>
    </div>;
}
