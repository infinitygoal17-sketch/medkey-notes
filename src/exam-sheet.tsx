import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from './i18n';
import { useProgress } from './ink';
import { getSb } from './lib';
import { Arw } from './ui';

/* One exam as the sheet you will sit in front of: bubbles down the side, a stamp for its state.
   Shared by the exams page, the student's page and each year's page, and kept apart from exam.tsx
   so that a year page does not download the exam runner. */

export type Kind = 'mcq' | 'complete' | 'define' | 'reason';
export type Pub = { slug: string; title: string; subtitle?: string; duration_min: number; opens_at?: string | null; closes_at?: string | null; state: 'open' | 'soon' | 'closed' | 'hidden'; counts: Record<Kind, number>; max: number; now: number; year?: number | null; ownerTry?: boolean };
export type Done = { score: number | null; max: number };

export const fmtWhen = (iso: string, lang: string) => new Date(iso).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
export const countQ = (c: Record<Kind, number>) => (c.mcq || 0) + (c.complete || 0) + (c.define || 0) + (c.reason || 0);

const T = {
    ar: { open: 'مفتوح', soon: 'قريب', closed: 'اتقفل', hidden: 'مخفي', done: 'اتحلّ', min: 'دقيقة', q: 'سؤال', marks: 'درجة', enter: 'ادخل الامتحان', details: 'شوف التفاصيل', see: 'شوف نتيجتك وتصحيحك', results: 'النتايج', opens: 'بيفتح {t}', closes: 'بيقفل {t}', your: 'درجتك' },
    en: { open: 'Open', soon: 'Soon', closed: 'Closed', hidden: 'Hidden', done: 'Done', min: 'min', q: 'questions', marks: 'marks', enter: 'Enter the exam', details: 'See details', see: 'See your result and answers', results: 'Results', opens: 'Opens {t}', closes: 'Closes {t}', your: 'Your score' },
};

/* "امتحان الباثولوجي · General Pathology Exam": the main title in the page's language, the other as a small line under it. */
export function TitleParts({ t, as: H = 'h2' }: { t: string; as?: 'h1' | 'h2' | 'h3' }) {
    const { lang } = useI18n();
    const parts = String(t || '').split(/\s+·\s+/);
    if (parts.length < 2) return <H>{t}</H>;
    const isAr = (z: string) => /[\u0600-\u06FF]/.test(z);
    const main = parts.find(z => (lang === 'en') !== isAr(z)) || parts[0];
    const rest = parts.filter(z => z !== main).join(' · ');
    return <div className="mk-title-pair"><H>{main}</H><small><bdi>{rest}</bdi></small></div>;
}

/* Which bubble is filled on each row: fixed by the exam's name, so a sheet always looks the same. */
const marksOf = (slug: string) => Array.from({ length: 9 }, (_, i) => (slug.charCodeAt(i % slug.length) * (i + 3)) % 4);

export function ExamSheet({ e, done, owner, plain = false, as = 'h2' }: { e: Pub; done?: Done; owner?: boolean; plain?: boolean; as?: 'h1' | 'h2' | 'h3' }) {
    const { lang } = useI18n(); const x = T[lang];
    const ref = useProgress<HTMLElement>(1, .58);
    const state = done ? 'done' : e.state;
    return <article ref={ref} className={`mk-sheet is-${state}`}>
        <div className="mk-sheet-in">
            <div className="mk-sheet-bub" aria-hidden="true">{marksOf(e.slug).map((m, i) => <span key={i} style={{ ['--i' as string]: i }}>{[0, 1, 2, 3].map(k => <i key={k} className={k === m ? 'is-on' : ''} />)}</span>)}</div>
            <div className="mk-sheet-tx">
                <TitleParts t={e.title} as={as} />
                {e.subtitle && <p className="mk-sheet-sub"><bdi>{e.subtitle}</bdi></p>}
                <p className="mk-sheet-facts"><span><b>{countQ(e.counts)}</b> {x.q}</span><span><b>{e.duration_min}</b> {x.min}</span><span><b>{e.max}</b> {x.marks}</span></p>
                {e.state === 'soon' && e.opens_at && <p className="mk-sheet-when">{x.opens.replace('{t}', fmtWhen(e.opens_at, lang))}</p>}
                {e.state === 'open' && e.closes_at && !done && <p className="mk-sheet-when">{x.closes.replace('{t}', fmtWhen(e.closes_at, lang))}</p>}
                {!plain && <div className="mk-sheet-acts">
                    <Link className={`mk-btn ${state === 'open' ? 'mk-btn-note' : 'mk-btn-add'}`} to={`/exam/${e.slug}`}>{done ? x.see : e.state === 'open' ? x.enter : x.details}<Arw size={17} /></Link>
                    {owner && <Link className="mk-btn mk-btn-add" to={`/owner/exam/${e.slug}`}>{x.results}</Link>}
                </div>}
            </div>
            {done && done.score !== null
                ? <span className="mk-sheet-mark"><small>{x.your}</small><b dir="ltr">{done.score}</b><i dir="ltr">/ {done.max}</i></span>
                : <span className={`mk-stamp is-${state}`}>{x[state as keyof typeof x]}</span>}
        </div>
    </article>;
}

/* The exam list, with the student's own marks when signed in. Used where the full exam code is not loaded. */
export function useExams(email: string | null, ready: boolean) {
    const [list, setList] = useState<Pub[] | null>(null);
    const [done, setDone] = useState<Map<string, Done>>(new Map());
    const [err, setErr] = useState(false);
    useEffect(() => { fetch('/api/exam', { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject())).then(j => setList(j.exams || [])).catch(() => setErr(true)); }, []);
    useEffect(() => {
        if (!ready || !email) { setDone(new Map()); return; }
        let live = true;
        (async () => {
            const { data } = await (await getSb()).auth.getSession(); const tok = data.session?.access_token; if (!tok) return;
            const r = await fetch('/api/exam?me=1', { cache: 'no-store', headers: { Authorization: 'Bearer ' + tok } }); if (!r.ok) return;
            const j = await r.json();
            if (live) setDone(new Map((j.results || []).filter((q: { status: string }) => q.status === 'submitted').map((q: { slug: string } & Done) => [q.slug, { score: q.score, max: q.max }])));
        })().catch(() => { /* the list still works without marks */ });
        return () => { live = false; };
    }, [email, ready]);
    return { list, done, err };
}
