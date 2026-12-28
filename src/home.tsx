import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useI18n } from './i18n';
import { Arw, LAST_KEY, YEARS, modulesLabel, reduced, saveYear } from './ui';
import type { BookScene, SceneText } from './components/book-scene';
import type { Mod } from './lib';

/* The home page is one screen: the headline and the five years as books.
   Picking a book opens it, and its first page becomes the year page. */

/* The shelf is on screen at once as a photograph of the 3D scene (public/shelf). The live scene is built
   behind it once the page has settled, and takes its place. A device without a real graphics card, or
   one that asks to save data, simply keeps the photograph. */
const OFF = 'mk-3d';
const can3d = () => {
    try {
        const v = sessionStorage.getItem(OFF); if (v) return v === '1';
        const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
        return !!gl;
    } catch { return false; }
};
/* The books falling into place (v7.css, .mk-fall). index.html starts the very first fall, before this code has arrived:
   __mkFall is when it began, 0 while its picture is on the way, undefined when nothing has been asked for. */
const FALL = 1450;
const w = window as Window & { __mkFall?: number };
const landed = (f: () => void) => {
    let id = 0;
    const look = () => { const left = w.__mkFall ? w.__mkFall + FALL - performance.now() : 120; if (left > 0) id = window.setTimeout(look, left); else f(); };
    if (reduced()) f(); else look();
    return () => clearTimeout(id);
};
/* When the page has loaded and has nothing better to do. */
const whenQuiet = (f: () => void) => {
    let id = 0, off = false;
    const idle = () => { if (off) return; if ('requestIdleCallback' in window) requestIdleCallback(() => { if (!off) f(); }, { timeout: 900 }); else id = setTimeout(f, 150) as unknown as number; };
    if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
    return () => { off = true; clearTimeout(id); removeEventListener('load', idle); };
};

function lastModule(mods: Mod[]) {
    try {
        const j = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
        return mods.find(m => m.year === j?.y && m.slug === j?.s) || null;
    } catch { return null; }
}

export function Home({ mods, loading }: { mods: Mod[]; loading: boolean }) {
    const { t, d, lang } = useI18n();
    const nav = useNavigate();
    const spot = useRef<HTMLDivElement>(null);
    const head = useRef<HTMLHeadingElement>(null);
    const links = useRef<(HTMLAnchorElement | null)[]>([]);
    const scene = useRef<BookScene | null>(null);
    const [mode, setMode] = useState<'wait' | 'live' | 'flat'>('wait');
    const [hover, setHover] = useState<number | null>(null);
    const [going, setGoing] = useState<number | null>(null); // the photograph is being entered
    const last = useMemo(() => lastModule(mods), [mods]);
    const counts = useMemo(() => YEARS.map(y => mods.filter(m => m.year === y).length), [mods]);
    /* The covers carry the module counts, once they are known. */
    const meta = YEARS.map((_, i) => (loading && !mods.length ? '' : modulesLabel(lang, t, counts[i])));
    const metaRef = useRef(meta); metaRef.current = meta;
    const shot = useRef<HTMLDivElement>(null);
    const first = useRef(w.__mkFall !== undefined);
    const [late, setLate] = useState(() => (w.__mkFall ? performance.now() - w.__mkFall : 0));
    useLayoutEffect(() => {
        if (first.current) { first.current = false; return () => { w.__mkFall = undefined; }; }
        if (reduced()) return;
        const root = document.documentElement, im = new Image(); let gone = false;
        root.classList.remove('mk-fall'); w.__mkFall = 0; setLate(0); setMode('wait');
        im.onload = im.onerror = () => { if (gone) return; w.__mkFall = performance.now(); root.classList.add('mk-fall'); };
        im.src = getComputedStyle(shot.current!.querySelector('b')!).backgroundImage.slice(5, -2);
        return () => { gone = true; w.__mkFall = undefined; };
    }, [lang]);
    useEffect(() => { scene.current?.setMeta(metaRef.current); }, [meta.join('|')]);

    const go = (i: number) => {
        const y = i + 1, to = `/year/${y}`;
        if (going !== null) return;
        saveYear(y);
        if (scene.current) {
            document.documentElement.classList.add('mk-opening');
            scene.current.open(i, () => nav(to, { state: { book: true } }));
        } else if (reduced()) nav(to);
        else { setGoing(i); setTimeout(() => nav(to, { state: { book: true } }), 300); }
    };
    const goRef = useRef(go); goRef.current = go;

    useEffect(() => {
        if (!can3d()) { setMode('flat'); return; }
        const root = document.documentElement;
        const canvas = document.createElement('canvas');
        canvas.className = 'mk-gl'; canvas.setAttribute('aria-hidden', 'true');
        let gone = false, made: BookScene | null = null, stop = () => {};
        const free = () => links.current.forEach(a => a?.removeAttribute('style'));
        const drop = () => { made?.dispose(); made = scene.current = null; canvas.remove(); root.classList.remove('mk-point'); free(); };
        const move = (e: PointerEvent) => { if (e.pointerType !== 'touch') made?.point(e.clientX, e.clientY); };
        const hit = (e: MouseEvent) => {
            if (!made || (e.target as Element | null)?.closest?.('a,button,input,[role=dialog]')) return;
            const i = made.pick(e.clientX, e.clientY);
            if (i !== null) goRef.current(i);
        };
        const build = () => {
            if (!spot.current || !head.current) return;
            document.body.appendChild(canvas);
            const text: SceneText[] = YEARS.map((y, i) => ({
                title: [lang === 'ar' ? 'السنة' : 'Year', d.yearName[y]], label: t('yearTitle', { y: d.yearName[y] }), meta: metaRef.current[i],
            }));
            const code = import('./components/book-scene'), rest = new Promise<void>(r => { stop = landed(r); });
            Promise.all([code, rest]).then(([m]) => { if (gone) throw 0; return m.createBookScene({
                canvas, spot: spot.current!, lang, text, still: reduced(), displayFont: getComputedStyle(head.current!).fontFamily,
                onBox: (i, b) => {
                    const a = links.current[i], s = spot.current; if (!a || !s) return;
                    const r = s.getBoundingClientRect();
                    a.style.cssText = `left:${b.x - r.left}px;top:${b.y - r.top - scrollY}px;width:${b.w}px;height:${b.h}px`;
                },
                onHover: i => { setHover(i); root.classList.toggle('mk-point', i !== null); },
                onSlow: () => { try { sessionStorage.setItem(OFF, '0'); } catch { /* this visit only */ } setMode('flat'); setHover(null); setTimeout(drop, 400); },
            }); }).then(s => {
                if (gone) { s.dispose(); canvas.remove(); return; }
                made = scene.current = s; s.setMeta(metaRef.current); setMode('live'); canvas.classList.add('is-on');
            }).catch(() => { canvas.remove(); if (!gone) { free(); setMode('flat'); } });
        };
        const calm = whenQuiet(build);
        addEventListener('pointermove', move, { passive: true });
        addEventListener('click', hit);
        return () => {
            gone = true; calm(); stop(); scene.current = null;
            removeEventListener('pointermove', move); removeEventListener('click', hit);
            root.classList.remove('mk-point');
            const end = () => { made?.dispose(); canvas.remove(); };
            if (root.classList.contains('mk-opening')) {
                /* The open page now covers the screen and the year page is mounted under it: let go of it. */
                canvas.classList.add('is-leaving');
                requestAnimationFrame(() => root.classList.remove('mk-opening'));
                setTimeout(end, 340);
            } else if (made) end();
        };
    }, [lang]);

    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
            const v = Number(e.key);
            if (YEARS.includes(v) && !e.ctrlKey && !e.metaKey && !e.altKey) goRef.current(v - 1);
        };
        addEventListener('keydown', on);
        return () => removeEventListener('keydown', on);
    }, []);

    return <section className={`mk-home is-${mode}${going !== null ? ' is-going' : ''}`}>
        <div className="mk-home-tx">
            <h1 ref={head}>{t('heroTitle')}</h1>
            <p>{t('heroSub')}</p>
            {last && <Link to={`/year/${last.year}/${last.slug}`} className="mk-home-cont"><span>{t('continueAt')}</span><b dir="auto">{last.name}</b><Arw size={17} /></Link>}
        </div>
        <div className="mk-home-spot" ref={spot} data-go={going ?? undefined}><div className="mk-home-box">
            <div className="mk-shot" aria-hidden="true" ref={shot} style={{ '--late': `${late | 0}ms` } as React.CSSProperties}><i />{YEARS.map(y => <b key={lang + y} />)}</div>
            {mode === 'flat' && <svg className="mk-shot-ecg" viewBox="0 0 1920 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                {['', 'is-run'].map(c => <path key={c} className={c} pathLength={1} d="M0 62 H0 Q14 62 22 50 Q30 62 42 62 H58 L68 70 L81 6 L96 86 L106 62 H128 Q144 62 152 46 Q160 62 174 62 H320 Q334 62 342 50 Q350 62 362 62 H378 L388 70 L401 6 L416 86 L426 62 H448 Q464 62 472 46 Q480 62 494 62 H640 Q654 62 662 50 Q670 62 682 62 H698 L708 70 L721 6 L736 86 L746 62 H768 Q784 62 792 46 Q800 62 814 62 H960 Q974 62 982 50 Q990 62 1002 62 H1018 L1028 70 L1041 6 L1056 86 L1066 62 H1088 Q1104 62 1112 46 Q1120 62 1134 62 H1280 Q1294 62 1302 50 Q1310 62 1322 62 H1338 L1348 70 L1361 6 L1376 86 L1386 62 H1408 Q1424 62 1432 46 Q1440 62 1454 62 H1600 Q1614 62 1622 50 Q1630 62 1642 62 H1658 L1668 70 L1681 6 L1696 86 L1706 62 H1728 Q1744 62 1752 46 Q1760 62 1774 62 H1920" />)}
            </svg>}
            <nav aria-label={t('pickYear')}>{YEARS.map((y, i) => <a
                key={y} href={`/year/${y}`} ref={el => { links.current[i] = el; }} className="mk-home-bk"
                onFocus={e => { if (e.currentTarget.matches(':focus-visible')) scene.current?.focus(i); }}
                onBlur={() => scene.current?.focus(null)}
                onPointerEnter={e => { if (!scene.current && e.pointerType !== 'touch') setHover(i); }}
                onPointerLeave={() => { if (!scene.current) setHover(null); }}
                onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); e.stopPropagation(); go(i); }}
            ><span>{t('yearTitle', { y: d.yearName[y] })}<small>{modulesLabel(lang, t, counts[i])}</small></span></a>)}</nav>
        </div></div>
        <p className="mk-home-hint" aria-live="polite">{hover === null ? t('shelfHint') : t('openYear', { y: d.yearName[hover + 1] })}</p>
    </section>;
}
