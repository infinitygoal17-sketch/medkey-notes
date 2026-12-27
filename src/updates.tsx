import React, { useCallback, useState } from 'react';
import { FileText } from 'lucide-react';
import { useI18n, fmtDate } from './i18n';
import { openAttachment, fmtSize, kindOf, itemsOf, plain, type Addition, type UpdateItem, type UpdateKind } from './lib';
import { useProgress } from './ink';
import { KIND_ORDER, KIND_LABEL, KindIcon, kindStyle } from './kinds';
import { Prose } from './prose';
import { plural } from './ui';

/* An update is a job for a pen: "correct this", "cross this out", "add this to your copy".
   Each one opens with that instruction, shows what to write without a tap, puts its file one tap
   away, and can be ticked off once it is copied into the Book. */

const T = {
    ar: {
        do: { questions: 'صلّح السؤال ده', correction: 'صحّح الجزء ده', removed: 'اشطب الجزء ده', new: 'زوّد ده في كتابك' } as Record<UpdateKind, string>,
        doQ: ['صلّح السؤال ده', 'صلّح السؤالين دول', 'صلّح ال{n} أسئلة دول', 'صلّح ال{n} سؤال دول'],
        copied: 'نقلته في كتابي', copy: 'علّم إنك نقلته', changed: 'اتعدّل بعد ما نقلته، بص عليه تاني.',
        prog: 'نقلت {a} من {b} في كتابك', progAll: 'كتابك محدّث، نقلت كل التعديلات.', prog0: 'كل ما تنقل تعديل في كتابك علّم عليه، عشان تعرف وصلت فين.',
        why: 'ليه؟', open: 'افتح الملف', pdf: 'ملف PDF', all: 'الكل', filter: 'نوع التعديل', more: 'اقرا الباقي', less: 'اقفل',
        fresh: 'جديد', none: 'لسه مفيش محتوى.', q: 'سؤال',
    },
    en: {
        do: { questions: 'Correct this question', correction: 'Correct this part', removed: 'Cross this part out', new: 'Add this to your copy' } as Record<UpdateKind, string>,
        doQ: ['Correct this question', 'Correct these 2 questions', 'Correct these {n} questions', 'Correct these {n} questions'],
        copied: 'Copied into my Book', copy: 'Tick when copied', changed: 'Changed since you copied it. Have another look.',
        prog: '{a} of {b} copied into your Book', progAll: 'Your Book is up to date: every update is copied.', prog0: 'Tick each update once you copy it into your Book, so you know where you stopped.',
        why: 'Why?', open: 'Open the file', pdf: 'PDF file', all: 'All', filter: 'Kind of update', more: 'Read the rest', less: 'Close',
        fresh: 'New', none: 'No content yet.', q: 'Question',
    },
};
const useX = () => { const { lang } = useI18n(); return { lang, x: T[lang] }; };

const FRESH_MS = 14 * 24 * 60 * 60 * 1000;
const isFresh = (a: Addition) => Date.now() - +new Date(a.updated_at || a.created_at) < FRESH_MS;

/* Ticks live on the student's device: { update id: the version they copied }. */
const COPIED_KEY = 'medkey-copied.v1';
const readCopied = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(COPIED_KEY) || '{}') || {}; } catch { return {}; } };
const verOf = (a: Addition) => a.updated_at || a.created_at;

export function ReasonBlock({ text }: { text: string }) {
    const { x } = useX();
    return text ? <p className="mk-fx-why"><b>{x.why}</b> <bdi>{text}</bdi></p> : null;
}

export function QList({ items }: { items: UpdateItem[] }) {
    const { x } = useX();
    if (!items.length) return null;
    return <ol className="mk-fx-qs">{items.map((q, i) => <li key={i}>
        <span className="mk-fx-qn" dir="auto">{q.q?.trim() || `${x.q} ${i + 1}`}<svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M70 7 C38 -2 4 12 5 31 C6 52 40 58 64 54 C90 49 99 34 93 20 C86 4 58 2 36 8" /></svg></span>
        <div>
            {q.t && <p className="mk-fx-fix"><span><bdi>{q.t}</bdi></span></p>}
            {q.r && <ReasonBlock text={q.r} />}
        </div>
    </li>)}</ol>;
}

export function KindBadge({ kind }: { kind: UpdateKind }) {
    const { t } = useI18n();
    return <span className="mk-fx-kind" style={kindStyle(kind)}><KindIcon kind={kind} size={18} />{t(KIND_LABEL[kind])}</span>;
}

/* The same view a student gets is what the owner sees while writing one (preview). */
export function Fix({ a, copied, onCopy, preview = false }: { a: Addition; copied?: string; onCopy?: () => void; preview?: boolean }) {
    const { d } = useI18n(); const { x, lang } = useX();
    const ref = useProgress<HTMLLIElement>(.96, .62);
    const [open, setOpen] = useState(false);
    const kind = kindOf(a), items = itemsOf(a), reason = (a.reason ?? '').trim();
    const text = a.body_html ? plain(a.body_html) : '', long = text.length > 420;
    const is = !!copied && copied === verOf(a), stale = !!copied && !is;
    const verb = kind === 'questions' && items.length ? plural(lang, items.length, x.doQ[0], x.doQ[1], x.doQ[2], x.doQ[3]).replace('{n}', String(items.length)) : x.do[kind];
    return <li ref={ref} className={`mk-fx is-${kind}${is ? ' is-copied' : ''}${preview ? ' is-preview' : ''}`} style={kindStyle(kind)}>
        <div className="mk-fx-head">
            <p className="mk-fx-do"><KindIcon kind={kind} size={22} /><b>{verb}</b></p>
            <p className="mk-fx-meta">
                {isFresh(a) && <span className="mk-fx-new">{x.fresh}</span>}
                {a.importance > 0 && <span className={`mk-fx-imp is-${a.importance}`}>{d.imp[a.importance]}</span>}
                <time dateTime={a.created_at}>{fmtDate(a.created_at, lang)}</time>
            </p>
        </div>
        <h2><span><bdi>{a.title}</bdi></span></h2>
        {stale && <p className="mk-fx-stale">{x.changed}</p>}
        <QList items={items} />
        <ReasonBlock text={reason} />
        {a.body_html && text && <div className={`mk-fx-body${long && !open ? ' is-cut' : ''}`}><Prose html={a.body_html} /></div>}
        {long && <button type="button" className="mk-fx-more" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? x.less : x.more}</button>}
        {!text && !items.length && !reason && !a.file_path && <p className="mk-fx-why">{x.none}</p>}
        <div className="mk-fx-acts">
            {a.file_path && <button type="button" className="mk-btn mk-btn-note" onClick={() => { if (!preview) openAttachment(a.file_path!); }}>
                <FileText size={18} strokeWidth={1.8} aria-hidden="true" />{x.open}<small dir="ltr">{[/\.pdf$/i.test(a.file_name || a.file_path) ? 'PDF' : '', fmtSize(a.file_size)].filter(Boolean).join(' ')}</small>
            </button>}
            {onCopy && <button type="button" className="mk-fx-tick" aria-pressed={is} onClick={onCopy}>
                <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" /><path pathLength={1} d="M8 17 l6 7 L27 5" /></svg>{is ? x.copied : x.copy}
            </button>}
        </div>
    </li>;
}

export function UpdatesList({ items }: { items: Addition[] }) {
    const { t } = useI18n(); const { x } = useX();
    const [copied, setCopied] = useState(readCopied);
    const [only, setOnly] = useState<UpdateKind | null>(null);
    const toggle = useCallback((a: Addition) => setCopied(c => {
        const n = { ...c }; if (n[a.id] === verOf(a)) delete n[a.id]; else n[a.id] = verOf(a);
        try { localStorage.setItem(COPIED_KEY, JSON.stringify(n)); } catch { /* private mode: the ticks last for this visit */ }
        return n;
    }), []);
    const kinds = KIND_ORDER.filter(k => items.some(a => kindOf(a) === k));
    const shown = only && kinds.includes(only) ? items.filter(a => kindOf(a) === only) : items;
    const n = items.filter(a => copied[a.id] === verOf(a)).length;
    return <div className="mk-fxs">
        <div className="mk-fx-prog" role="status" style={{ ['--done' as string]: n / items.length }}>
            <p>{n === 0 ? x.prog0 : n === items.length ? x.progAll : x.prog.replace('{a}', String(n)).replace('{b}', String(items.length))}</p>
            <span aria-hidden="true"><i /></span>
        </div>
        {kinds.length > 1 && <div className="mk-fx-filter" role="group" aria-label={x.filter}>
            <button type="button" aria-pressed={!only} onClick={() => setOnly(null)}>{x.all} <small>{items.length}</small></button>
            {kinds.map(k => <button key={k} type="button" aria-pressed={only === k} style={kindStyle(k)} onClick={() => setOnly(k)}>{t(KIND_LABEL[k])} <small>{items.filter(a => kindOf(a) === k).length}</small></button>)}
        </div>}
        <ol className="mk-fx-list">{shown.map(a => <Fix key={a.id} a={a} copied={copied[a.id]} onCopy={() => toggle(a)} />)}</ol>
    </div>;
}
