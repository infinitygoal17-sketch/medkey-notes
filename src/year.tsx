import React, { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, RefreshCw } from 'lucide-react';
import { Book3D } from './components/book3d';
import { ExamSheet, useExams } from './exam-sheet';
import { useI18n } from './i18n';
import { ecgPath } from './ecg';
import { PulseRule, useProgress, useSeen, Write } from './ink';
import { KIND_DESC, KIND_LABEL, KIND_ORDER } from './kinds';
import type { Mod, Subject } from './lib';
import { BeforeAfter, BookApart } from './page-art';
import { NotifyButton } from './notify';
import { Arw, Flatline, MAPS_URL, ModIcon, TG_GROUP, TG_TEAM, TelegramIcon, YEARS, modulesLabel, saveYear, subjectsLabel } from './ui';

/* Everything a student of one year needs, on the first page of that year's book:
   the modules, the year's exams, how the updates work, where to buy the Book, the group. */

const T = {
    ar: {
        years: 'السنين', mods: 'الموديولات', exams: 'الامتحانات', upd: 'التعديلات', book: 'الكتاب',
        examsOf: 'امتحانات السنة {y}', noExams: 'مفيش امتحانات للسنة دي دلوقتي. فعّل الإشعارات وهنبعتلك أول ما ينزل امتحان.', allExams: 'كل الامتحانات',
        updH: 'إزاي تقرا التعديلات؟', updP: 'لو حاجة اتغيّرت بعد طباعة الكتاب، بننزّلها هنا. كل تعديل بيقولك تعمل إيه في كتابك بالظبط. انزل وشوف الأنواع الأربعة.',
        updEnd: 'نقلت التعديلات؟ كتابك كده محدّث زي آخر طبعة.', baH: 'نفس الصفحة، قبل وبعد', baP: 'اسحب الخط على الصفحة وشوف التعديلات بتغيّر إيه.', before: 'قبل', after: 'بعد',
        bookH: 'فين الكتاب؟', examErr: 'مش قادرين نجيب الامتحانات دلوقتي.',
    },
    en: {
        years: 'Years', mods: 'Modules', exams: 'Exams', upd: 'Updates', book: 'The Book',
        examsOf: 'Year {y} exams', noExams: 'No exams for this year right now. Turn on notifications and we will tell you when one is posted.', allExams: 'All exams',
        updH: 'How to read the updates', updP: 'When something changes after the Book is printed, it is posted here. Each update tells you exactly what to do in your copy. Scroll to see the four kinds.',
        updEnd: 'Copied them all? Your Book is as good as the latest print.', baH: 'The same page, before and after', baP: 'Drag the line across the page to see what the updates change.', before: 'Before', after: 'After',
        bookH: 'Where is the Book?', examErr: 'We cannot load the exams right now.',
    },
};

function Leaf({ m, subs }: { m: Mod; subs: Subject[] }) {
    const { t, lang } = useI18n();
    const ref = useProgress<HTMLElement>(1, .55);
    const base = `/year/${m.year}/${m.slug}`;
    return <article ref={ref} className="mk-leaf">
        <Link to={base} className="mk-leaf-book" tabIndex={-1} aria-hidden="true">
            <Book3D title={<span dir="auto">{m.name}</span>} emblem={<ModIcon name={m.name} size={44} stroke={1.3} />} spine={<span className="mk-sp-t"><span dir="ltr">{m.name}</span></span>} />
        </Link>
        <div className="mk-leaf-tx">
            <h3><Link to={base}><Write dir="ltr" speed={1.5}>{m.name}</Write></Link></h3>
            {subs.length > 0 && <p><span className="mk-sr">{subjectsLabel(lang, t, subs.length)}: </span><bdi>{subs.map(s => s.name).join(lang === 'ar' ? '، ' : ', ')}</bdi></p>}
            <div className="mk-leaf-acts">
                <Link className="mk-btn mk-btn-note" to={`${base}/note`}><BookOpen size={17} strokeWidth={1.8} aria-hidden="true" />{t('note')}</Link>
                <Link className="mk-btn mk-btn-add" to={`${base}/subjects`}><RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" />{t('additions')}</Link>
            </div>
        </div>
    </article>;
}

function HowUpdates({ x }: { x: typeof T.ar }) {
    const { t } = useI18n();
    return <>
        <BookApart id="updates" heading={<Write as="h2">{x.updH}</Write>} intro={x.updP} end={x.updEnd} items={KIND_ORDER.map(k => ({ kind: k, name: t(KIND_LABEL[k]), text: t(KIND_DESC[k]) }))} />
        <section className="mk-ysec mk-bas" aria-labelledby="mk-ba-h">
            <div><Write as="h2" id="mk-ba-h">{x.baH}</Write><p className="mk-ysec-p">{x.baP}</p></div>
            <BeforeAfter before={x.before} after={x.after} label={x.baH} />
        </section>
    </>;
}

function BookPlace({ x }: { x: typeof T.ar }) {
    const { t } = useI18n();
    const ref = useProgress<HTMLElement>(.85, .3);
    return <section ref={ref} className="mk-ysec mk-place2" id="book" aria-labelledby="mk-pl-h">
        <div>
            <Write as="h2" id="mk-pl-h">{x.bookH}</Write>
            <p className="mk-place2-n">{t('bookshopName')}</p>
            <p className="mk-ysec-p">{t('bookshopAddr')}</p>
            <a className="mk-btn mk-btn-note" href={MAPS_URL} target="_blank" rel="noreferrer">{t('openMaps')}<Arw size={17} /></a>
            <Link className="mk-place2-why" to="/why-print">{t('whyLinkLong')}</Link>
        </div>
        <svg className="mk-route" viewBox="0 0 420 300" aria-hidden="true">
            <path className="mk-route-st" d="M-10 236 H430 M120 -10 V310 M-10 92 H430 M318 -10 V310" />
            <path className="mk-route-go" pathLength={1} d="M400 236 H140 Q120 236 120 216 V112 Q120 92 140 92 H206" />
            <g className="mk-route-pin"><circle cx="222" cy="92" r="26" /><path d="M222 104 c-10 -11 -14 -17 -14 -23 a14 14 0 0 1 28 0 c0 6 -4 12 -14 23Z" /><circle className="mk-route-eye" cx="222" cy="81" r="5" /></g>
        </svg>
    </section>;
}

export function Strip() {
    const { d } = useI18n();
    const ref = useProgress<HTMLDivElement>(1, -.2);
    const row = [...d.marqueeItems, ...d.marqueeItems, ...d.marqueeItems];
    /* Moves with the page, not on its own: it slides as you scroll past it. */
    return <div className="mk-strip" ref={ref} aria-hidden="true"><div>{row.map((s, i) => <span key={i}>{s}</span>)}</div></div>;
}

/* Loaded when the reader gets near it. */
function DotHeart() {
    const ref = useRef<HTMLCanvasElement>(null);
    const [mark, near] = useSeen<HTMLDivElement>('900px 0px');
    useEffect(() => {
        if (!near || !ref.current) return;
        let off: (() => void) | null = null, gone = false; const c = ref.current;
        import('./components/heart').then(m => { if (!gone) off = m.heart(c, matchMedia('(prefers-reduced-motion: reduce)').matches); if (!gone && !off) c.hidden = true; }).catch(() => { c.hidden = true; });
        return () => { gone = true; off?.(); };
    }, [near]);
    return <div ref={mark} className="mk-heart" aria-hidden="true"><canvas ref={ref} /></div>;
}

const BAND = ecgPath(1200, [120, 360, 600, 840, 1080], 104, 64, 52);
export function GroupBand() {
    const { t } = useI18n();
    return <section className="mk-tgband has-heart" aria-labelledby="mk-tg-h">
        <svg className="mk-tgband-ecg" viewBox="0 0 1200 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d={BAND} /></svg>
        <DotHeart />
        <div className="mk-tgband-tx">
            <Write as="h2" id="mk-tg-h">{t('tgGroup')}</Write>
            <p>{t('tgTeamLead')} <a href={TG_TEAM} target="_blank" rel="noreferrer"><span dir="ltr">@Medkey_team</span></a></p>
        </div>
        <a className="mk-btn mk-tgband-btn" href={TG_GROUP} target="_blank" rel="noreferrer">{t('tgJoin')}<Arw size={18} /></a>
    </section>;
}

export function YearPage({ n, mods, subjects, loading, email, ready, owner }: { n: number; mods: Mod[]; subjects: Subject[]; loading: boolean; email: string | null; ready: boolean; owner: boolean }) {
    const { t, d, lang } = useI18n(); const x = T[lang];
    const fromBook = !!(useLocation().state as { book?: boolean } | null)?.book;
    const { list, done, err } = useExams(email, ready);
    useEffect(() => saveYear(n), [n]);
    const ms = mods.filter(m => m.year === n);
    const ex = (list || []).filter(e => !e.year || e.year === n);
    const jump = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
    return <div className="mk-year">
        <section className="mk-yhead">
            <nav className="mk-yrs" aria-label={x.years}>{YEARS.map(y => <Link key={y} to={`/year/${y}`} replace aria-current={y === n ? 'page' : undefined}>{d.yearName[y]}</Link>)}</nav>
            <Write as="h1" delay={fromBook ? .1 : .05} speed={.9}>{t('yearTitle', { y: d.yearName[n] })}</Write>
            <PulseRule className="is-now" />
            <p className="mk-ytoc">
                <a href="#mods" onClick={jump('mods')}>{modulesLabel(lang, t, ms.length)}</a>
                <a href="#exams" onClick={jump('exams')}>{x.exams}</a>
                <a href="#updates" onClick={jump('updates')}>{x.upd}</a>
                <a href="#book" onClick={jump('book')}>{x.book}</a>
            </p>
        </section>
        <section className="mk-ysec" id="mods" aria-labelledby="mk-mods-h">
            <h2 id="mk-mods-h" className="mk-sr">{x.mods}</h2>
            {loading && !ms.length && <div className="mk-leaves">{[0, 1].map(k => <div key={k} className="mk-leaf-skel" aria-hidden="true" />)}</div>}
            {!loading && !ms.length && <div className="mk-empty mk-empty-year"><Flatline /><p>{t('emptyYear')}</p>
                <a className="mk-btn mk-btn-add" href={TG_GROUP} target="_blank" rel="noreferrer"><TelegramIcon size={16} />{t('tgFollow')}</a></div>}
            <div className="mk-leaves">{ms.map(m => <Leaf key={m.id} m={m} subs={subjects.filter(s => s.year === m.year && s.module === m.slug)} />)}</div>
        </section>
        <section className="mk-ysec" id="exams" aria-labelledby="mk-ex-h">
            <PulseRule />
            <Write as="h2" id="mk-ex-h">{x.examsOf.replace('{y}', d.yearName[n])}</Write>
            {ex.map(e => <ExamSheet key={e.slug} e={e} done={done.get(e.slug)} owner={owner} as="h3" />)}
            {list && !ex.length && <p className="mk-ysec-p">{x.noExams}</p>}
            {err && <p className="mk-ysec-p" role="alert">{x.examErr}</p>}
            <div className="mk-ysec-acts"><NotifyButton /><Link className="mk-go" to="/exam">{x.allExams}<Arw size={18} /></Link></div>
        </section>
        <HowUpdates x={x} />
        <BookPlace x={x} />
        <Strip />
        <GroupBand />
    </div>;
}
