import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useI18n, fmtDate } from './i18n';
import { openAttachment, fmtSize, kindOf, itemsOf, type Addition, type UpdateKind } from './lib';
import { KIND_ORDER, KIND_LABEL, KIND_DESC, KindIcon, kindStyle, WhyIcon } from './kinds';
import { Prose } from './prose';

type Key = keyof ReturnType<typeof useI18n>['d'];

const FRESH_MS = 14 * 24 * 60 * 60 * 1000;
const isFresh = (a: Addition) => Date.now() - +new Date(a.updated_at || a.created_at) < FRESH_MS;

function snippetOf(html: string) {
    return (new DOMParser().parseFromString(html.replace(/<\/(p|h2|h3|li|blockquote|ul|ol)>|<br\s*\/?>|<hr\s*\/?>/gi, ' '), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
}

export function ReasonBlock({ text }: { text: string }) {
    const { t } = useI18n();
    if (!text) return null;
    return <div className="mk-reason">
        <span className="mk-reason-ic"><WhyIcon size={16} /></span>
        <b>{t('reasonWhy' as Key)}</b>
        <p>{text}</p>
    </div>;
}

export function QList({ items }: { items: { q?: string; t?: string; r?: string }[] }) {
    const { t } = useI18n();
    if (!items.length) return null;
    return <ol className="mk-qlist">
        {items.map((x, i) => <li className="mk-q" key={i}>
            <span className="mk-qn">{x.q?.trim() || t('itemQ' as Key)}</span>
            <div className="mk-qbody">
                {x.t && <p className="mk-qt">{x.t}</p>}
                {x.r && <p className="mk-qr"><WhyIcon size={14} /><span className="mk-ql">{t('itemWhy' as Key)}</span><span>{x.r}</span></p>}
            </div>
        </li>)}
    </ol>;
}

export function KindBadge({ kind }: { kind: UpdateKind }) {
    const { t } = useI18n();
    return <span className="mk-kbadge" style={kindStyle(kind)}>
        <KindIcon kind={kind} size={14} />{t(KIND_LABEL[kind])}
    </span>;
}

/* The strip at the top: one segment per kind that actually has something in it.
   Empty kinds are not rendered at all, so the strip is always full. */
function KindRail({ groups }: { groups: { kind: UpdateKind; items: Addition[] }[] }) {
    const { t } = useI18n();
    if (groups.length < 2) return null;
    return <nav className="mk-krail" aria-label={t('updatesKinds' as Key)}>
        {groups.map(g => <button key={g.kind} type="button" className="mk-krail-seg" style={kindStyle(g.kind)}
            onClick={() => {
                const el = document.getElementById(`k-${g.kind}`);
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}>
            <span className="mk-krail-ic"><KindIcon kind={g.kind} size={17} /></span>
            <span className="mk-krail-l">{t(KIND_LABEL[g.kind])}</span>
            <span className="mk-krail-n">{g.items.length}</span>
        </button>)}
    </nav>;
}

function UpdateRow({ a, i }: { a: Addition; i: number }) {
    const { t, d, lang } = useI18n();
    const [open, setOpen] = useState(false);
    const kind = kindOf(a);
    const items = itemsOf(a);
    const reason = (a.reason ?? '').trim();
    const snippet = snippetOf(a.body_html).slice(0, 150);
    const pid = `mk-u-${a.id}`;
    return <motion.li className={`mk-urow${open ? ' is-open' : ''}`} style={kindStyle(kind)}
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        transition={{ delay: Math.min(0.32, 0.04 + i * 0.05), duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
        <span className="mk-umark" aria-hidden="true" />
        <button type="button" className="mk-ubtn" aria-expanded={open} aria-controls={pid}
            onClick={e => {
                const opening = !open;
                setOpen(opening);
                if (opening) requestAnimationFrame(() => {
                    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    if (r.top < 70 || r.top > window.innerHeight * 0.62) window.scrollTo({ top: window.scrollY + r.top - 84, behavior: 'smooth' });
                });
            }}>
            <span className="mk-umeta">
                <time dateTime={a.created_at}>{fmtDate(a.created_at, lang)}</time>
                {isFresh(a) && <span className="mk-unew">{t('newBadge' as Key)}</span>}
                {a.importance > 0 && <span className={`mk-imp mk-imp-${a.importance}`}><i>{[0, 1, 2].map(k => <u key={k} className={k < a.importance ? 'on' : ''} />)}</i>{d.imp[a.importance]}</span>}
                {a.file_path && <span className="mk-clip">{t('pdfAttached' as Key)}</span>}
                {items.length > 0 && <span className="mk-uq">{t('qCount' as Key, { n: items.length })}</span>}
            </span>
            <span className="mk-ut">{a.title}</span>
            {snippet && !open && <span className="mk-us">{snippet}{snippet.length >= 150 ? '…' : ''}</span>}
            <span className="mk-ugo" aria-hidden="true" />
        </button>
        {open && <div className="mk-upanel" id={pid} role="region" aria-label={a.title}>
            {kind === 'questions' ? <>
                <QList items={items} />
                <ReasonBlock text={reason} />
            </> : <ReasonBlock text={reason} />}
            {a.file_path && <button type="button" className="mk-btn mk-btn-note mk-attach" onClick={() => openAttachment(a.file_path!)}>
                {t('openFile' as Key)}{a.file_name ? ` · ${a.file_name}` : ''}{a.file_size ? ` · ${fmtSize(a.file_size)}` : ''}
            </button>}
            {a.body_html ? <Prose html={a.body_html} /> : (!a.file_path && !items.length && !reason) && <p className="mk-empty">{t('noContent' as Key)}</p>}
        </div>}
    </motion.li>;
}

function KindSection({ kind, items, index }: { kind: UpdateKind; items: Addition[]; index: number }) {
    const { t } = useI18n();
    return <section className="mk-ksec" id={`k-${kind}`} style={kindStyle(kind)}>
        <header className="mk-khead">
            <span className="mk-kmed"><KindIcon kind={kind} size={20} /></span>
            <h2 className="mk-ktitle">{t(KIND_LABEL[kind])}</h2>
            <span className="mk-kcount">{items.length}</span>
        </header>
        <p className="mk-kdesc">{t(KIND_DESC[kind])}</p>
        <ol className="mk-ledger">{items.map((a, i) => <UpdateRow key={a.id} a={a} i={i + index * 2} />)}</ol>
    </section>;
}

/* The whole public view: strip, then one section per kind that has content. */
export function UpdatesList({ items }: { items: Addition[] }) {
    const groups = KIND_ORDER
        .map(kind => ({ kind, items: items.filter(a => kindOf(a) === kind) }))
        .filter(g => g.items.length > 0);
    return <>
        <KindRail groups={groups} />
        {groups.map((g, i) => <KindSection key={g.kind} kind={g.kind} items={g.items} index={i} />)}
    </>;
}
