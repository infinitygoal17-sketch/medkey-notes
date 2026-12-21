import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { sb } from './sb';
import { fmtSize, kindOf, itemsOf, type Mod, type FileRow, type Addition, type Subject, type UpdateKind, type UpdateItem } from './lib';
import { KIND_ORDER, KIND_LABEL, KIND_DESC, KindIcon, kindStyle } from './kinds';
import { RichEditor } from './rich';
import { useI18n, fmtDate } from './i18n';
import { GlassStats } from './components/glass-stats';
import { OwnerExams } from './exam';

type C = { mods: Mod[]; files: FileRow[]; adds: Addition[]; subjects: Subject[]; loading: boolean; reload: () => void; email: string | null; ready: boolean; owner: boolean };
const YEARS = [1, 2, 3, 4, 5];
const share = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `m-${Date.now()}`;
const extOf = (n: string) => (n.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';

function Imp({ level }: { level: number }) {
    const { d } = useI18n();
    if (!level) return null;
    return <span className={`mk-imp mk-imp-${level}`}><i>{[0, 1, 2].map(k => <u key={k} className={k < level ? 'on' : ''} />)}</i>{d.imp[level]}</span>;
}

export function AdditionEditor({ year, slug, subjectId, initial, minPos, onDone }: { year: number; slug: string; subjectId: string | null; initial: Addition | null; minPos: number; onDone: (saved: boolean) => void }) {
    const { t, d } = useI18n();
    const [title, setTitle] = useState(initial?.title ?? '');
    /* A correction is the common case, so the picker opens on it. Nothing is saved
       without the admin seeing the four kinds first. */
    const [kind, setKind] = useState<UpdateKind>(initial?.kind ?? 'questions');
    const [reason, setReason] = useState(initial?.reason ?? '');
    const [rows, setRows] = useState<UpdateItem[]>(() => (itemsOf(initial ?? ({} as Addition)).length ? itemsOf(initial!) : [{ q: '', t: '', r: '' }]));
    const [imp, setImp] = useState(initial?.importance ?? 0);
    const [html, setHtml] = useState(initial?.body_html ?? '');
    const [file, setFile] = useState<File | null>(null);
    const [removeFile, setRemoveFile] = useState(false);
    const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
    const fin = useRef<HTMLInputElement>(null);
    const filled = rows
        .map(x => ({ q: (x.q ?? '').trim(), t: (x.t ?? '').trim(), r: (x.r ?? '').trim() }))
        .filter(x => x.q || x.t || x.r);
    const setRow = (i: number, patch: Partial<UpdateItem>) => setRows(r => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
    const save = async () => {
        if (!title.trim()) { setMsg(t('needTitle')); return; }
        if (kind === 'questions' && filled.length === 0 && !html.trim()) { setMsg(t('needQuestions')); return; }
        setBusy(true); setMsg('');
        let file_path = initial?.file_path ?? null, file_name = initial?.file_name ?? null, file_size = initial?.file_size ?? null;
        if ((removeFile || file) && file_path) { await sb.storage.from('additions').remove([file_path]); file_path = file_name = null; file_size = null; }
        if (file) {
            const p = `${year}/${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extOf(file.name)}`;
            const up = await sb.storage.from('additions').upload(p, file, { contentType: file.type || undefined });
            if (up.error) { setMsg(t('uploadFailed') + up.error.message); setBusy(false); return; }
            file_path = p; file_name = file.name; file_size = file.size;
        }
        const row = {
            year, module: slug, ...(initial ? {} : { subject_id: subjectId }),
            title: title.trim(), kind, reason: reason.trim(),
            items: kind === 'questions' ? filled : [],
            importance: imp, body_html: html, file_path, file_name, file_size,
        };
        const r = initial
            ? await sb.from('additions').update({ ...row, updated_at: new Date().toISOString() }).eq('id', initial.id)
            : await sb.from('additions').insert({ ...row, position: minPos - 1 });
        setBusy(false);
        if (r.error) setMsg(t('saveFailed') + r.error.message); else onDone(true);
    };
    return <div className="mk-edit">
        <h2 className="mk-sub">{initial ? t('editorEdit') : t('editorNew')}</h2>
        <div className="mk-fld"><span>{t('editorKind')} <small>{t('kindHint')}</small></span>
            <div className="mk-kinds" role="radiogroup" aria-label={t('editorKind')}>
                {KIND_ORDER.map(k => <button key={k} type="button" role="radio" aria-checked={kind === k}
                    className={`mk-kind${kind === k ? ' is-on' : ''}`} style={kindStyle(k)} onClick={() => setKind(k)}>
                    <span className="mk-kind-ic"><KindIcon kind={k} size={18} /></span>
                    <b>{t(KIND_LABEL[k])}</b>
                    <small>{t(KIND_DESC[k])}</small>
                </button>)}
            </div></div>
        <label className="mk-fld"><span>{t('fTitle')}</span><input value={title} onChange={e => setTitle(e.target.value)} placeholder={t('titlePh')} /></label>
        {kind === 'questions' && <div className="mk-fld"><span>{t('editorQuestions')} <small>{t('editorQuestionsHint')}</small></span>
            <div className="mk-qrows">
                {rows.map((x, i) => <div className="mk-qrow" key={i}>
                    <input className="mk-qin" value={x.q ?? ''} aria-label={t('itemQ')} placeholder={t('itemQPh')} onChange={e => setRow(i, { q: e.target.value })} />
                    <textarea className="mk-qta" rows={2} value={x.t ?? ''} aria-label={t('itemFix')} placeholder={t('itemFixPh')} onChange={e => setRow(i, { t: e.target.value })} />
                    <textarea className="mk-qta mk-qwhy" rows={1} value={x.r ?? ''} aria-label={t('itemWhy')} placeholder={t('itemWhyPh')} onChange={e => setRow(i, { r: e.target.value })} />
                    <button type="button" className="mk-qdel" aria-label={t('removeRow')} title={t('removeRow')}
                        onClick={() => setRows(r => (r.length > 1 ? r.filter((_, k) => k !== i) : [{ q: '', t: '', r: '' }]))}>✕</button>
                </div>)}
                <button type="button" className="mk-btn mk-btn-add mk-qadd" onClick={() => setRows(r => [...r, { q: '', t: '', r: '' }])}>{t('addQuestion')}</button>
            </div></div>}
        <label className="mk-fld"><span>{kind === 'questions' ? t('editorNote') : t('editorReason')}</span><textarea className="mk-reason-in" rows={2} value={reason} placeholder={t('reasonPh')} onChange={e => setReason(e.target.value)} /></label>
        <div className="mk-fld"><span>{t('fImp')}</span>
            <div className="mk-mode" role="radiogroup">
                {[0, 1, 2, 3].map(k => <button key={k} type="button" role="radio" aria-checked={imp === k} className={imp === k ? 'is-on' : ''} onClick={() => setImp(k)}>{k ? d.imp[k] : t('normal')}</button>)}
            </div></div>
        <div className="mk-fld"><span>{t('fContent')}</span><RichEditor value={html} onChange={setHtml} /></div>
        <div className="mk-fld"><span>{t('fAttach')} <small>{t('attachHint')}</small></span>
            {initial?.file_path && !removeFile && !file && <p className="mk-cur">{t('currentFile')} {initial.file_name} <button type="button" onClick={() => setRemoveFile(true)}>{t('remove')}</button></p>}
            <label className="mk-drop mk-drop-s"><input ref={fin} type="file" onChange={e => setFile(e.target.files?.[0] ?? null)} /><strong>{file ? file.name : t('chooseFile')}</strong></label></div>
        <div className="mk-edit-actions">
            <button type="button" className="mk-btn mk-btn-note mk-submit" disabled={busy} onClick={save}>{busy ? t('saving') : initial ? t('saveChanges') : t('publish')}</button>
            <button type="button" className="mk-btn mk-btn-add mk-cancel" onClick={() => onDone(false)}>{t('cancel')}</button>
        </div>
        {msg && <p className="mk-err" role="alert">{msg}</p>}
    </div>;
}

type DragState = { id: string; startY: number; dy: number; over: number; top: number; left: number; width: number; height: number };

function AdditionsAdmin({ c, year, slug, subjectId }: { c: C; year: number; slug: string; subjectId: string | null }) {
    const { t, d, lang } = useI18n();
    const [orderOverride, setOrderOverride] = useState<string[] | null>(null);
    const items = c.adds.filter(a => a.year === year && a.module === slug && (a.subject_id ?? null) === subjectId).sort((a, b) => {
        if (orderOverride) {
            const x = orderOverride.indexOf(a.id), y = orderOverride.indexOf(b.id);
            if (x !== -1 || y !== -1) return (x === -1 ? orderOverride.length : x) - (y === -1 ? orderOverride.length : y);
        }
        return a.position - b.position || +new Date(b.created_at) - +new Date(a.created_at);
    });
    const [edit, setEdit] = useState<Addition | 'new' | null>(null);
    const [msg, setMsg] = useState('');
    const [drag, setDrag] = useState<DragState | null>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const press = useRef<{ id: string; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
    const dragRef = useRef<DragState | null>(null);
    const flip = useRef<Map<string, number> | null>(null);
    dragRef.current = drag;
    useEffect(() => setEdit(null), [year, slug, subjectId]);
    useEffect(() => { setOrderOverride(null); setDrag(null); }, [c.adds, year, slug, subjectId]);
    const minPos = items.length ? Math.min(...items.map(a => a.position)) : 0;
    const persistOrder = async (order: string[]) => {
        setOrderOverride(order);
        const res = await Promise.all(order.map((id, k) => sb.from('additions').update({ position: k }).eq('id', id)));
        const bad = res.find(r => r.error);
        if (bad) { setOrderOverride(null); setMsg(bad.error!.message); }
        c.reload();
    };
    const move = async (i: number, dir: -1 | 1) => {
        const j = i + dir; if (j < 0 || j >= items.length) return;
        const order = items.map(a => a.id); [order[i], order[j]] = [order[j], order[i]];
        const res = await Promise.all(order.map((id, k) => sb.from('additions').update({ position: k }).eq('id', id)));
        const bad = res.find(r => r.error); if (bad) setMsg(bad.error!.message); c.reload();
    };
    const del = async (a: Addition) => {
        if (!confirm(t('deleteConfirm', { title: a.title }))) return;
        if (a.file_path) await sb.storage.from('additions').remove([a.file_path]);
        await sb.from('additions').delete().eq('id', a.id); c.reload();
    };

    // drag-to-reorder: grab the handle (mouse or touch) or long-press the card on touch
    const startDrag = (e: React.PointerEvent, a: Addition, li: HTMLElement) => {
        const r = li.getBoundingClientRect();
        setDrag({ id: a.id, startY: e.clientY, dy: 0, over: items.findIndex(x => x.id === a.id), top: li.offsetTop, left: li.offsetLeft, width: r.width, height: r.height });
        try { navigator.vibrate?.(15); } catch { }
    };
    const onGripDown = (e: React.PointerEvent, a: Addition) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault(); e.stopPropagation();
        const li = (e.currentTarget as HTMLElement).closest('li'); if (!li) return;
        startDrag(e, a, li as HTMLElement);
    };
    const onCardDown = (e: React.PointerEvent, a: Addition) => {
        if (e.pointerType !== 'touch') return;
        if ((e.target as HTMLElement).closest('button, a, input, [contenteditable]')) return;
        const li = e.currentTarget as HTMLElement;
        const { clientX: x, clientY: y } = e;
        clearTimeout(press.current?.timer);
        press.current = {
            id: a.id, x, y, timer: setTimeout(() => { press.current = null; startDrag(e, a, li); }, 400)
        };
    };
    const cancelPress = (x: number, y: number) => {
        const p = press.current; if (!p) return;
        if (Math.hypot(x - p.x, y - p.y) > 10) { clearTimeout(p.timer); press.current = null; }
    };
    useEffect(() => {
        if (!drag) return;
        const computeOver = (clientY: number): number => {
            const ul = listRef.current; if (!ul) return dragRef.current?.over ?? 0;
            const nodes = Array.from(ul.querySelectorAll<HTMLElement>('li[data-id]'));
            let s = 0;
            for (const n of nodes) { const r = n.getBoundingClientRect(); if (clientY > r.top + r.height / 2) s++; else break; }
            return s;
        };
        const onMove = (e: PointerEvent) => {
            const d0 = dragRef.current; if (!d0) return;
            const over = computeOver(e.clientY);
            if (over !== d0.over && listRef.current) {
                flip.current = new Map(Array.from(listRef.current.querySelectorAll<HTMLElement>('li[data-id]')).map(n => [n.dataset.id!, n.getBoundingClientRect().top]));
            }
            setDrag({ ...d0, dy: e.clientY - d0.startY, over });
        };
        const onUp = () => {
            const d0 = dragRef.current; setDrag(null); flip.current = null;
            if (!d0) return;
            const idx = items.findIndex(x => x.id === d0.id);
            if (d0.over !== idx && idx !== -1) {
                const order = items.filter(x => x.id !== d0.id).map(x => x.id);
                order.splice(d0.over, 0, d0.id);
                persistOrder(order);
            }
        };
        const stopScroll = (e: TouchEvent) => e.preventDefault();
        const stopMenu = (e: Event) => e.preventDefault();
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
        document.addEventListener('touchmove', stopScroll, { passive: false });
        document.addEventListener('contextmenu', stopMenu);
        return () => {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onUp);
            document.removeEventListener('touchmove', stopScroll);
            document.removeEventListener('contextmenu', stopMenu);
        };
    }, [!!drag]);
    // FLIP: ease the other cards into their new slots when the gap moves
    useEffect(() => {
        const ul = listRef.current, rects = flip.current; flip.current = null;
        if (!ul || !rects) return;
        for (const n of Array.from(ul.querySelectorAll<HTMLElement>('li[data-id]'))) {
            const old = rects.get(n.dataset.id!); if (old === undefined) continue;
            const delta = old - n.getBoundingClientRect().top; if (!delta) continue;
            n.style.transition = 'none'; n.style.transform = `translateY(${delta}px)`;
            n.getBoundingClientRect();
            n.style.transition = ''; n.style.transform = '';
        }
    }, [drag?.over]);

    if (!slug) return <p className="mk-empty">{t('pickModule')}</p>;
    if (subjectId === null && !c.adds.some(a => a.year === year && a.module === slug && !a.subject_id)) return <p className="mk-empty">{t('pickSubject')}</p>;
    if (edit) return <AdditionEditor year={year} slug={slug} subjectId={subjectId} initial={edit === 'new' ? null : edit} minPos={minPos} onDone={saved => { setEdit(null); if (saved) { setMsg(t('saved')); c.reload(); } }} />;

    const grip = <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">{[0, 6, 12].map(y => <g key={y}><circle cx="3.5" cy={y + 3} r="1.7" /><circle cx="10.5" cy={y + 3} r="1.7" /></g>)}</svg>;
    const cardBody = (a: Addition, i: number, ghost = false) => <>
        <button type="button" className="mk-grip" aria-label={t('dragReorder')} title={t('dragReorder')} tabIndex={ghost ? -1 : 0} aria-hidden={ghost || undefined} onPointerDown={ghost ? undefined : e => onGripDown(e, a)}>{grip}</button>
        <span className="mk-ord-strip" />
        <div className="mk-ord-main"><b>{a.title}</b><span><span className="mk-ord-kind" style={kindStyle(kindOf(a))}><KindIcon kind={kindOf(a)} size={13} />{t(KIND_LABEL[kindOf(a)])}</span><Imp level={a.importance} /><small>{fmtDate(a.created_at, lang)}{a.file_path ? t('fileAttached') : ''}</small></span></div>
        <div className="mk-ord-btns">
            <button type="button" aria-label={t('moveUp')} disabled={ghost || i === 0} tabIndex={ghost ? -1 : 0} onClick={() => move(i, -1)}>▲</button>
            <button type="button" aria-label={t('moveDown')} disabled={ghost || i === items.length - 1} tabIndex={ghost ? -1 : 0} onClick={() => move(i, 1)}>▼</button>
            <button type="button" disabled={ghost} tabIndex={ghost ? -1 : 0} onClick={() => setEdit(a)}>{t('edit')}</button>
            <button type="button" className="mk-del" disabled={ghost} tabIndex={ghost ? -1 : 0} onClick={() => del(a)}>{t('del')}</button>
        </div>
    </>;

    const rest = drag ? items.filter(a => a.id !== drag.id) : items;
    const dragged = drag ? items.find(a => a.id === drag.id) : undefined;
    return <div>
        <button type="button" className="mk-btn mk-btn-note mk-submit" onClick={() => { setMsg(''); setEdit('new'); }}>{t('newAddition')}</button>
        {msg && <p className="mk-msg" role="status">{msg}</p>}
        <h2 className="mk-sub">{t('orderTitle')} <small>{t('orderHint')}</small></h2>
        {items.length === 0 ? <p className="mk-empty">{t('noAdditions')}</p> : <ul className={`mk-ord${drag ? ' is-dragging' : ''}`} ref={listRef}>
            {rest.map((a, k) => {
                const i = items.findIndex(x => x.id === a.id);
                return <React.Fragment key={a.id}>
                    {drag && k === drag.over && <li className="mk-ord-ph" style={{ height: drag.height }} aria-hidden="true" />}
                    <li data-id={a.id} style={{ ['--tone' as any]: a.color || 'var(--line)' }} onPointerDown={e => onCardDown(e, a)} onPointerMove={e => cancelPress(e.clientX, e.clientY)} onPointerUp={() => { clearTimeout(press.current?.timer); press.current = null; }} onPointerCancel={() => { clearTimeout(press.current?.timer); press.current = null; }}>{cardBody(a, i)}</li>
                </React.Fragment>;
            })}
            {drag && drag.over >= rest.length && <li className="mk-ord-ph" style={{ height: drag.height }} aria-hidden="true" />}
            {drag && dragged && <li className="mk-ord-drag" aria-hidden="true" style={{ ['--tone' as any]: dragged.color || 'var(--line)', top: drag.top, left: drag.left, width: drag.width, height: drag.height, transform: `translateY(${drag.dy}px)` }}>{cardBody(dragged, -1, true)}</li>}
        </ul>}
        {items.length > 1 && <p className="mk-draghint">{t('dragHint')}</p>}
    </div>;
}

export function Owner({ c }: { c: C }) {
    const { t, lang } = useI18n();
    const [year, setYear] = useState(1);
    const ms = c.mods.filter(m => m.year === year);
    const [slug, setSlug] = useState('');
    const [tab, setTab] = useState<'add' | 'note'>('add');
    const [title, setTitle] = useState('');
    const [picked, setPicked] = useState<File[]>([]);
    const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
    const [newMod, setNewMod] = useState('');
    const [sub, setSub] = useState('');
    const [newSub, setNewSub] = useState('');
    const subs = c.subjects.filter(x => x.year === year && x.module === slug);
    const hasGeneral = c.adds.some(a => a.year === year && a.module === slug && !a.subject_id);
    const input = useRef<HTMLInputElement>(null);
    const [vis, setVis] = useState<{ visitors: number; views: number } | null>(null);
    useEffect(() => {
        let live = true;
        (async () => {
            try {
                const { data } = await sb.auth.getSession();
                const tok = data.session?.access_token;
                if (!tok) return;
                const r = await fetch('/api/visits', { headers: { Authorization: 'Bearer ' + tok } });
                if (!r.ok) return;
                const j = await r.json();
                if (live) setVis({ visitors: Number(j.visitors) || 0, views: Number(j.views) || 0 });
            } catch { /* the card stays empty rather than wrong */ }
        })();
        return () => { live = false; };
    }, []);
    useEffect(() => { if (!ms.find(m => m.slug === slug)) setSlug(ms[0]?.slug ?? ''); }, [year, c.mods]);
    useEffect(() => { if (sub === 'general' ? !hasGeneral : !subs.find(x => x.id === sub)) setSub(subs[0]?.id ?? (hasGeneral ? 'general' : '')); }, [year, slug, c.subjects, c.adds]);
    if (!c.ready) return <p className="mk-empty">{t('loading')}</p>;
    if (!c.email) return <Navigate to="/account?next=/owner" replace />;
    if (!c.owner) return <section className="mk-auth"><h1>{t('ownerOnlyTitle')}</h1><p className="mk-auth-s">{t('ownerOnlySub', { email: c.email })}</p></section>;
    const upload = async () => {
        if (!slug || !picked.length) return;
        setBusy(true); setMsg(''); let ok = 0;
        for (const f of picked) {
            const path = `${year}/${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extOf(f.name)}`;
            setMsg(t('uploading', { i: ok + 1, n: picked.length }));
            const up = await sb.storage.from('notes').upload(path, f, { contentType: f.type || undefined });
            if (up.error) { setMsg(t('uploadFailed') + up.error.message); setBusy(false); return; }
            const ti = (picked.length === 1 && title.trim()) || f.name.replace(/\.[^.]+$/, '');
            const ins = await sb.from('files').insert({ year, module: slug, kind: 'note', title: ti, path, size: f.size });
            if (ins.error) { setMsg(t('savedNoListing') + ins.error.message); setBusy(false); return; }
            ok++;
        }
        setBusy(false); setPicked([]); setTitle(''); if (input.current) input.current.value = '';
        setMsg(t('publishedOk', { n: ok })); c.reload();
    };
    const addMod = async () => {
        const name = newMod.trim(); if (!name) return;
        const r = await sb.from('modules').insert({ year, slug: slugify(name), name, position: ms.length + 1 });
        if (r.error) setMsg(r.error.message); else { setNewMod(''); setMsg(t('moduleAdded', { name, y: year })); c.reload(); }
    };
    const addSub = async () => {
        const name = newSub.trim(); if (!name || !slug) return;
        const r = await sb.from('subjects').insert({ year, module: slug, name, position: subs.length + 1 }).select().single();
        if (r.error) setMsg(t('subjectFailed') + r.error.message); else { setNewSub(''); setSub((r.data as Subject).id); setMsg(t('subjectAdded', { name })); c.reload(); }
    };
    const delSub = async (x: Subject) => {
        if (c.adds.some(a => a.subject_id === x.id)) { setMsg(t('subjectHasAdds')); return; }
        if (!confirm(t('deleteSubjectConfirm', { name: x.name }))) return;
        const r = await sb.from('subjects').delete().eq('id', x.id);
        if (r.error) setMsg(r.error.message); else { setSub(''); c.reload(); }
    };
    const delNote = async (f: FileRow) => {
        if (!confirm(t('deleteNoteConfirm', { title: f.title }))) return;
        await sb.storage.from('notes').remove([f.path]); await sb.from('files').delete().eq('id', f.id); c.reload();
    };
    const mine = c.files.filter(f => f.year === year && f.module === slug);
    /* Cards must not flash a zero while the catalog is still on its way. */
    const num = (n: number) => (c.loading ? '—' : String(n));
    const pctChip = (n: number, d: number, key: 'statWithAdds' | 'statWithNotes' | 'statWithFile') => (c.loading ? '—' : d === 0 ? t('statNoneYet') : t(key, { p: share(n, d) }));
    return <section className="mk-owner">
        <h1>{t('dashTitle')}</h1>
        <p className="mk-auth-s">{t('dashSub')}</p>
        <Link to="/owner/students" className="mk-stu-dashlink">
            <span><b>{t('stTitle')}</b><small>{t('stSub')}</small></span>
            <span className="mk-arw" aria-hidden="true" />
        </Link>
        <GlassStats caption={t('statCaption')} items={[
            { key: 'subjects', value: num(c.subjects.length), label: t('statSubjects'), chip: pctChip(c.subjects.filter(s => c.adds.some(a => a.subject_id === s.id)).length, c.subjects.length, 'statWithAdds') },
            { key: 'modules', value: num(c.mods.length), label: t('statModules'), chip: pctChip(c.mods.filter(m => c.files.some(f => f.year === m.year && f.module === m.slug)).length, c.mods.length, 'statWithNotes') },
            { key: 'adds', value: num(c.adds.length), label: t('statAdditions'), chip: pctChip(c.adds.filter(a => a.file_path).length, c.adds.length, 'statWithFile'), mute: !c.loading && c.adds.length === 0 },
            { key: 'visitors', value: vis ? String(vis.visitors) : '—', label: t('statVisitors'), chip: vis ? t('statViews', { n: vis.views }) : '—', mute: !vis },
        ]} />
        <OwnerExams />
        <div className="mk-step"><b>1</b><div><span className="mk-lab">{t('stepYear')}</span>
            <div className="mk-yrs">{YEARS.map(n => <button key={n} type="button" className={`mk-tab mk-tab-s${n === year ? ' is-on' : ''}`} onClick={() => setYear(n)}><b>{n}</b></button>)}</div></div></div>
        <div className="mk-step"><b>2</b><div><span className="mk-lab">{t('stepModule')}</span>
            {ms.length > 0 && <div className="mk-others">{ms.map(m => <button key={m.id} type="button" className={`mk-opt${m.slug === slug ? ' is-on' : ''}`} onClick={() => setSlug(m.slug)}>{m.name}</button>)}</div>}
            <div className="mk-inline"><input value={newMod} onChange={e => setNewMod(e.target.value)} placeholder={t('newModule')} /><button type="button" className="mk-btn mk-btn-add" onClick={addMod}>{t('addModule')}</button></div></div></div>
        <div className="mk-step"><b>3</b><div><span className="mk-lab">{t('stepWhat')}</span>
            <div className="mk-mode"><button type="button" className={tab === 'add' ? 'is-on' : ''} onClick={() => setTab('add')}>{t('tabAdd')}</button><button type="button" className={tab === 'note' ? 'is-on' : ''} onClick={() => setTab('note')}>{t('tabNote')}</button></div></div></div>
        {tab === 'add' && <div className="mk-step"><b>4</b><div><span className="mk-lab">{t('stepSubject')}</span>
            <p className="mk-hint">{t('subjectsHint')}</p>
            {(subs.length > 0 || hasGeneral) && <div className="mk-others">
                {subs.map(x => <button key={x.id} type="button" className={`mk-opt${x.id === sub ? ' is-on' : ''}`} onClick={() => setSub(x.id)}>{x.name}</button>)}
                {hasGeneral && <button type="button" className={`mk-opt${sub === 'general' ? ' is-on' : ''}`} onClick={() => setSub('general')}>{t('generalSubject')}</button>}
            </div>}
            <div className="mk-inline"><input value={newSub} onChange={e => setNewSub(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addSub(); }} placeholder={t('newSubject')} disabled={!slug} /><button type="button" className="mk-btn mk-btn-add" disabled={!slug || !newSub.trim()} onClick={addSub}>{t('addSubject')}</button></div>
            {sub && sub !== 'general' && !c.adds.some(a => a.subject_id === sub) && <div><button type="button" className="mk-del" onClick={() => delSub(subs.find(x => x.id === sub)!)}>{t('deleteSubject')}</button></div>}
            {msg && tab === 'add' && <p className="mk-msg" role="status">{msg}</p>}
        </div></div>}
        {tab === 'add' ? (sub ? <AdditionsAdmin c={c} year={year} slug={slug} subjectId={sub === 'general' ? null : sub} /> : <p className="mk-empty">{t('pickSubject')}</p>) : <>
            <label className="mk-drop"><input ref={input} type="file" multiple onChange={e => setPicked(Array.from(e.target.files ?? []))} />
                <strong>{picked.length ? picked.map(f => f.name).join('، ') : t('pickFiles')}</strong><small>{t('filesHint')}</small></label>
            {picked.length === 1 && <input className="mk-title" value={title} onChange={e => setTitle(e.target.value)} placeholder={t('titleOptional')} />}
            <button type="button" className="mk-btn mk-btn-note mk-submit" style={{ marginTop: 12 }} disabled={busy || !slug || !picked.length} onClick={upload}>{busy ? t('publishing') : t('publish')}</button>
            {msg && <p className="mk-msg" role="status">{msg}</p>}
            <h2 className="mk-sub">{t('noteFiles')}{slug ? ` · ${ms.find(m => m.slug === slug)?.name ?? ''}` : ''}</h2>
            {mine.length === 0 ? <p className="mk-empty">{t('nothingYet')}</p> : <ul className="mk-files mk-files-o">{mine.map(f => <li key={f.id}><div><span>{f.title}</span><small>{fmtDate(f.created_at, lang)}{f.size ? ' · ' + fmtSize(f.size) : ''}</small></div><button type="button" onClick={() => delNote(f)}>{t('del')}</button></li>)}</ul>}
        </>}
    </section>;
}
