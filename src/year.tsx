import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, RefreshCw } from 'lucide-react';
import { Book3D } from './components/book3d';
import { ExamSheet, useExams } from './exam-sheet';
import { useI18n } from './i18n';
import { PulseRule, useProgress, Write } from './ink';
import { KIND_DESC, KIND_LABEL, KIND_ORDER, kindStyle } from './kinds';
import type { Mod, Subject, UpdateKind } from './lib';
import { NotifyButton } from './notify';
import { Arw, Flatline, MAPS_URL, ModIcon, TG_GROUP, TG_TEAM, TelegramIcon, YEARS, modulesLabel, saveYear, subjectsLabel } from './ui';

/* Everything a student of one year needs, on the first page of that year's book:
   the modules, the year's exams, how the updates work, where to buy the Book, the group. */

const T = {
    ar: {
        years: 'السنين', mods: 'الموديولات', exams: 'الامتحانات', upd: 'التعديلات', book: 'الكتاب',
        examsOf: 'امتحانات السنة {y}', noExams: 'مفيش امتحانات للسنة دي دلوقتي. فعّل الإشعارات وهنبعتلك أول ما ينزل امتحان.', allExams: 'كل الامتحانات',
        updH: 'إزاي تقرا التعديلات؟', updP: 'لو حاجة اتغيّرت بعد طباعة الكتاب، بننزّلها هنا. كل تعديل بيقولك تعمل إيه في كتابك بالظبط.',
        bookH: 'فين الكتاب؟', examErr: 'مش قادرين نجيب الامتحانات دلوقتي.',
    },
    en: {
        years: 'Years', mods: 'Modules', exams: 'Exams', upd: 'Updates', book: 'The Book',
        examsOf: 'Year {y} exams', noExams: 'No exams for this year right now. Turn on notifications and we will tell you when one is posted.', allExams: 'All exams',
        updH: 'How to read the updates', updP: 'When something changes after the Book is printed, it is posted here. Each update tells you exactly what to do in your copy.',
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

/* A page of the Book being corrected by hand while the student scrolls: each of the four kinds
   of update is the mark they will make in their own copy. */
const PAGE_LINES = [92, 100, 84, 0, 96, 88, 100, 70, 0, 100, 94, 80, 0, 98, 86];
function MarkedPage() {
    return <svg className="mk-mpage" viewBox="0 0 360 440" aria-hidden="true">
        <path className="mk-mpage-paper" d="M14 8 H340 Q350 8 350 18 V422 Q350 432 340 432 H14 Z" />
        <path className="mk-mpage-gut" d="M14 8 V432" />
        {PAGE_LINES.map((w, i) => w > 0 && <rect key={i} className="mk-mpage-ln" x={326 - w * 2.7} y={42 + i * 25} width={w * 2.7} height="7" rx="3.5" />)}
        <g style={kindStyle('questions')}><circle className="mk-mk" style={{ ['--a' as string]: 0 }} pathLength={1} cx="312" cy="46" r="17" /><path className="mk-mk" style={{ ['--a' as string]: .07 }} pathLength={1} d="M58 52 q14 -16 26 -2 t24 -4" /></g>
        <g style={kindStyle('correction')}><path className="mk-mk" style={{ ['--a' as string]: .25 }} pathLength={1} d="M196 148 L276 144" /><path className="mk-mk" style={{ ['--a' as string]: .33 }} pathLength={1} d="M188 128 q8 -14 16 -2 t16 -3 t16 2 t16 -4 t14 3" /><path className="mk-mk" style={{ ['--a' as string]: .4 }} pathLength={1} d="M60 172 l9 10 l18 -24" /></g>
        <g style={kindStyle('removed')}><path className="mk-mk" style={{ ['--a' as string]: .5 }} pathLength={1} d="M330 262 L60 324 M60 262 L330 324" /></g>
        <g style={kindStyle('new')}><path className="mk-mk" style={{ ['--a' as string]: .75 }} pathLength={1} d="M176 372 L186 356 L196 372" /><path className="mk-mk" style={{ ['--a' as string]: .82 }} pathLength={1} d="M250 346 q8 -14 16 0 t16 -2 t16 2 M108 346 q10 -16 20 -1 t18 -3 t18 3 t18 -4" /></g>
    </svg>;
}
function HowUpdates({ x }: { x: typeof T.ar }) {
    const { t } = useI18n();
    const ref = useProgress<HTMLElement>(.72, .08);
    return <section ref={ref} className="mk-ysec mk-how" id="updates" aria-labelledby="mk-how-h">
        <MarkedPage />
        <div>
            <Write as="h2" id="mk-how-h">{x.updH}</Write>
            <p className="mk-ysec-p">{x.updP}</p>
            <dl>{KIND_ORDER.map((k: UpdateKind, i) => <div key={k} style={{ ...kindStyle(k), ['--a' as string]: i * .25 } as React.CSSProperties}><dt>{t(KIND_LABEL[k])}</dt><dd>{t(KIND_DESC[k])}</dd></div>)}</dl>
        </div>
    </section>;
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

export function GroupBand() {
    const { t } = useI18n();
    return <section className="mk-tgband" aria-labelledby="mk-tg-h">
        <svg className="mk-tgband-ecg" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40 H180 L190 40 L198 46 L210 8 L222 52 L230 40 H330 Q345 30 360 40 H600" /></svg>
        <span className="mk-tgband-ic" aria-hidden="true"><TelegramIcon size={30} /></span>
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
