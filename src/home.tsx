import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useI18n } from './i18n';
import { YearShelf } from './components/year-shelf';
import { Arw, LAST_KEY, YEARS, modulesLabel, readYear, reduced, saveYear } from './ui';
import type { BookScene, SceneText } from './components/book-scene';
import type { Mod } from './lib';

/* The home page is one screen: the headline and the five years as books.
   Picking a book opens it, and its first page becomes the year page. */

const hasWebGL = () => {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2')); } catch { return false; }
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
    const [mine] = useState(readYear);
    const last = useMemo(() => lastModule(mods), [mods]);
    const counts = useMemo(() => YEARS.map(y => mods.filter(m => m.year === y).length), [mods]);
    /* The covers carry the module counts, so the scene waits for the catalogue (it is already on its way). */
    const key = loading ? '' : `${lang}|${counts.join()}`;

    const go = (i: number) => {
        const y = i + 1, to = `/year/${y}`;
        saveYear(y);
        if (!scene.current) { nav(to); return; }
        document.documentElement.classList.add('mk-opening');
        scene.current.open(i, () => nav(to, { state: { book: true } }));
    };
    const goRef = useRef(go); goRef.current = go;

    useEffect(() => {
        if (!key || !spot.current || !head.current) return;
        if (!hasWebGL()) { setMode('flat'); return; }
        const root = document.documentElement;
        const canvas = document.createElement('canvas');
        canvas.className = 'mk-gl'; canvas.setAttribute('aria-hidden', 'true');
        document.body.appendChild(canvas);
        const text: SceneText[] = YEARS.map((y, i) => ({
            title: [lang === 'ar' ? 'السنة' : 'Year', d.yearName[y]], label: t('yearTitle', { y: d.yearName[y] }), meta: modulesLabel(lang, t, counts[i]),
        }));
        let gone = false, made: BookScene | null = null;
        const move = (e: PointerEvent) => { if (e.pointerType !== 'touch') made?.point(e.clientX, e.clientY); };
        const hit = (e: MouseEvent) => {
            if (!made || (e.target as Element | null)?.closest?.('a,button,input,[role=dialog]')) return;
            const i = made.pick(e.clientX, e.clientY);
            if (i !== null) goRef.current(i);
        };
        import('./components/book-scene').then(m => m.createBookScene({
            canvas, spot: spot.current!, lang, text, still: reduced(), displayFont: getComputedStyle(head.current!).fontFamily,
            onBox: (i, b) => {
                const a = links.current[i], s = spot.current; if (!a || !s) return;
                const r = s.getBoundingClientRect();
                a.style.cssText = `left:${b.x - r.left}px;top:${b.y - r.top - scrollY}px;width:${b.w}px;height:${b.h}px`;
            },
            onHover: i => { setHover(i); root.classList.toggle('mk-point', i !== null); },
        })).then(s => {
            if (gone) { s.dispose(); canvas.remove(); return; }
            made = scene.current = s; setMode('live'); canvas.classList.add('is-on');
        }).catch(() => { if (!gone) { canvas.remove(); setMode('flat'); } });
        addEventListener('pointermove', move, { passive: true });
        addEventListener('click', hit);
        return () => {
            gone = true; scene.current = null;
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
    }, [key]);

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

    return <section className={`mk-home is-${mode}`}>
        <div className="mk-home-tx">
            <h1 ref={head}>{t('heroTitle')}</h1>
            <p>{t('heroSub')}</p>
            {last && <Link to={`/year/${last.year}/${last.slug}`} className="mk-home-cont"><span>{t('continueAt')}</span><b dir="auto">{last.name}</b><Arw size={17} /></Link>}
        </div>
        <div className="mk-home-spot" ref={spot}>
            {mode === 'flat'
                ? <YearShelf n={mine || 1} setN={() => {}} counts={[0, ...counts]} onPick={v => go(v - 1)} />
                : <nav aria-label={t('pickYear')}>{YEARS.map((y, i) => <a
                    key={y} href={`/year/${y}`} ref={el => { links.current[i] = el; }} className="mk-home-bk"
                    onFocus={e => { if (e.currentTarget.matches(':focus-visible')) scene.current?.focus(i); }}
                    onBlur={() => scene.current?.focus(null)}
                    onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); e.stopPropagation(); go(i); }}
                ><span>{t('yearTitle', { y: d.yearName[y] })}<small>{modulesLabel(lang, t, counts[i])}</small></span></a>)}</nav>}
        </div>
        <p className="mk-home-hint" aria-live="polite">{hover === null ? t('shelfHint') : t('openYear', { y: d.yearName[hover + 1] })}</p>
    </section>;
}
