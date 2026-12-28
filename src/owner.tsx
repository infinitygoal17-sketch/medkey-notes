import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, BookOpen, ClipboardCheck, Plus, Trash2, Upload, Users } from 'lucide-react';
import { sb } from './sb';
import { fmtSize, kindOf, type Mod, type FileRow, type Addition, type Subject } from './lib';
import { KIND_LABEL, KindIcon, kindStyle } from './kinds';
import { useI18n, fmtDate } from './i18n';
import { MotionConfig } from 'framer-motion';
import { GlassStats } from './components/glass-stats';
import { OwnerExams } from './exam';
import { OwnerPush } from './notify';
import { AddFlow, insertMod, insertSub, type Place } from './owner-add';
import { Arw, YEARS } from './ui';

type C = { mods: Mod[]; files: FileRow[]; adds: Addition[]; subjects: Subject[]; loading: boolean; reload: () => void; email: string | null; ready: boolean; owner: boolean };
const share = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);
const extOf = (n: string) => (n.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';

function Imp({ level }: { level: number }) {
    const { d } = useI18n();
    if (!level) return null;
    return <span className={`mk-imp mk-imp-${level}`}><i>{[0, 1, 2].map(k => <u key={k} className={k < level ? 'on' : ''} />)}</i>{d.imp[level]}</span>;
}

type DragState = { id: string; startY: number; dy: number; over: number; top: number; left: number; width: number; height: number };

function AdditionsAdmin({ c, year, slug, subjectId, onEdit }: { c: C; year: number; slug: string; subjectId: string | null; onEdit: (a: Addition) => void }) {
    const { t, d, lang } = useI18n();
    const [orderOverride, setOrderOverride] = useState<string[] | null>(null);
    const items = c.adds.filter(a => a.year === year && a.module === slug && (a.subject_id ?? null) === subjectId).sort((a, b) => {
        if (orderOverride) {
            const x = orderOverride.indexOf(a.id), y = orderOverride.indexOf(b.id);
            if (x !== -1 || y !== -1) return (x === -1 ? orderOverride.length : x) - (y === -1 ? orderOverride.length : y);
        }
        return a.position - b.position || +new Date(b.created_at) - +new Date(a.created_at);
    });
    const [msg, setMsg] = useState('');
    const [drag, setDrag] = useState<DragState | null>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const press = useRef<{ id: string; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
    const dragRef = useRef<DragState | null>(null);
    const flip = useRef<Map<string, number> | null>(null);
    dragRef.current = drag;
    useEffect(() => { setOrderOverride(null); setDrag(null); }, [c.adds, year, slug, subjectId]);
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

    const grip = <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">{[0, 6, 12].map(y => <g key={y}><circle cx="3.5" cy={y + 3} r="1.7" /><circle cx="10.5" cy={y + 3} r="1.7" /></g>)}</svg>;
    const cardBody = (a: Addition, i: number, ghost = false) => <>
        <button type="button" className="mk-grip" aria-label={t('dragReorder')} title={t('dragReorder')} tabIndex={ghost ? -1 : 0} aria-hidden={ghost || undefined} onPointerDown={ghost ? undefined : e => onGripDown(e, a)}>{grip}</button>
        <span className="mk-ord-strip" />
        <div className="mk-ord-main"><b>{a.title}</b><span><span className="mk-ord-kind" style={kindStyle(kindOf(a))}><KindIcon kind={kindOf(a)} size={13} />{t(KIND_LABEL[kindOf(a)])}</span><Imp level={a.importance} /><small>{fmtDate(a.created_at, lang)}{a.file_path ? t('fileAttached') : ''}</small></span></div>
        <div className="mk-ord-btns">
            <button type="button" aria-label={t('moveUp')} disabled={ghost || i === 0} tabIndex={ghost ? -1 : 0} onClick={() => move(i, -1)}>▲</button>
            <button type="button" aria-label={t('moveDown')} disabled={ghost || i === items.length - 1} tabIndex={ghost ? -1 : 0} onClick={() => move(i, 1)}>▼</button>
            <button type="button" disabled={ghost} tabIndex={ghost ? -1 : 0} onClick={() => onEdit(a)}>{t('edit')}</button>
            <button type="button" className="mk-del" disabled={ghost} tabIndex={ghost ? -1 : 0} onClick={() => del(a)}>{t('del')}</button>
        </div>
    </>;

    const rest = drag ? items.filter(a => a.id !== drag.id) : items;
    const dragged = drag ? items.find(a => a.id === drag.id) : undefined;
    return <div>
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

const PLACE_KEY = 'medkey-owner-place.v1';
function readPlace(): Place {
    try {
        const p = JSON.parse(localStorage.getItem(PLACE_KEY) || '{}');
        return { year: YEARS.includes(p.year) ? p.year : 1, slug: String(p.slug || ''), sub: String(p.sub || '') };
    } catch { return { year: 1, slug: '', sub: '' }; }
}
const ownerToken = async () => { const { data } = await sb.auth.getSession(); return data.session?.access_token ?? null; };

const H = {
    ar: {
        ask: 'عايز تعمل إيه؟', add: 'نزّل تعديل', addS: 'سؤال اتصلّح، جزء اتلغى، أو حاجة جديدة', files: 'ارفع ملف للكتاب', filesS: 'PDF أو سلايدات لموديول',
        exams: 'الامتحانات والإشعارات', examsS: 'النتايج، والتصحيح، وإشعار للطلبة', list: 'رتّب أو عدّل اللي نزل', listS: 'غيّر الترتيب، عدّل، أو امسح', stu: 'الطلبة', stuS: 'مين سجّل، ودرجاته، وصفحته',
        last: 'آخر اللي نزل', edit: 'عدّل', back: 'لوحة التحكم', nums: 'الموقع بالأرقام',
    },
    en: {
        ask: 'What do you want to do?', add: 'Post an update', addS: 'A fixed question, a cancelled part, or something new', files: 'Upload a Book file', filesS: 'PDF or slides for a module',
        exams: 'Exams and notifications', examsS: 'Results, marking, and a message to students', list: 'Reorder or edit what is posted', listS: 'Change the order, edit, or delete', stu: 'Students', stuS: 'Who signed up, their marks and pages',
        last: 'Latest updates', edit: 'Edit', back: 'Dashboard', nums: 'The site in numbers',
    },
};

/* The dashboard asks one question, "what do you want to do?", and each answer is its own screen. */
export function Owner({ c }: { c: C }) {
    const { t, d, lang } = useI18n(); const h = H[lang];
    const [sp] = useSearchParams(); const nav = useNavigate();
    const view = sp.get('do') || '';
    const [place, setPlace] = useState(readPlace);
    const { year, slug, sub } = place;
    const setYear = (year: number) => setPlace(p => ({ ...p, year })), setSlug = (slug: string) => setPlace(p => ({ ...p, slug })), setSub = (sub: string) => setPlace(p => ({ ...p, sub }));
    const ms = c.mods.filter(m => m.year === year);
    const [title, setTitle] = useState('');
    const [picked, setPicked] = useState<File[]>([]);
    const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
    const [newMod, setNewMod] = useState('');
    const [newSub, setNewSub] = useState('');
    const [adding, setAdding] = useState<'' | 'mod' | 'sub'>('');
    const subs = c.subjects.filter(x => x.year === year && x.module === slug);
    const hasGeneral = c.adds.some(a => a.year === year && a.module === slug && !a.subject_id);
    const input = useRef<HTMLInputElement>(null);
    const [vis, setVis] = useState<{ visitors: number; views: number } | null>(null);
    useEffect(() => {
        let live = true;
        (async () => {
            try {
                const tok = await ownerToken();
                if (!tok) return;
                const r = await fetch('/api/visits', { headers: { Authorization: 'Bearer ' + tok } });
                if (!r.ok) return;
                const j = await r.json();
                if (live) setVis({ visitors: Number(j.visitors) || 0, views: Number(j.views) || 0 });
            } catch { /* the card stays empty rather than wrong */ }
        })();
        return () => { live = false; };
    }, []);
    useEffect(() => { if (!c.loading && !ms.find(m => m.slug === slug)) setSlug(ms[0]?.slug ?? ''); }, [year, c.mods, c.loading]);
    useEffect(() => { if (!c.loading && (sub === 'general' ? !hasGeneral : !subs.find(x => x.id === sub))) setSub(subs[0]?.id ?? (hasGeneral ? 'general' : '')); }, [year, slug, c.subjects, c.adds, c.loading]);
    useEffect(() => { try { localStorage.setItem(PLACE_KEY, JSON.stringify(place)); } catch { } }, [place]);
    useEffect(() => { setMsg(''); setAdding(''); }, [view, year, slug]);
    useEffect(() => { if (view && view !== 'new' && view !== 'edit') window.scrollTo(0, 0); }, [view]);
    if (!c.ready) return <p className="mk-empty">{t('loading')}</p>;
    if (!c.email) return <Navigate to="/account?next=/owner" replace />;
    if (!c.owner) return <section className="mk-auth"><h1>{t('ownerOnlyTitle')}</h1><p className="mk-auth-s">{t('ownerOnlySub', { email: c.email })}</p></section>;

    const editId = view === 'edit' ? sp.get('id') : null, editing = editId ? c.adds.find(a => a.id === editId) : undefined;
    if (view === 'new' || editing) return <div className="mk-owner mk-own2"><AddFlow key={editId || 'new'} c={c} initial={editing || null} last={place} token={ownerToken} onPlace={setPlace} /></div>;
    if (view === 'edit' && c.loading) return <p className="mk-empty">{t('loading')}</p>;
    const edit = (a: Addition) => nav(`/owner?do=edit&id=${a.id}`);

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
        try { const s2 = await insertMod(c, year, name); setNewMod(''); setAdding(''); setSlug(s2); setMsg(t('moduleAdded', { name, y: year })); } catch (e) { setMsg((e as Error).message); }
    };
    const addSub = async () => {
        const name = newSub.trim(); if (!name || !slug) return;
        try { const id = await insertSub(c, year, slug, name); setNewSub(''); setAdding(''); setSub(id); setMsg(t('subjectAdded', { name })); } catch (e) { setMsg(t('subjectFailed') + (e as Error).message); }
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
    const modName = ms.find(m => m.slug === slug)?.name ?? '';

    if (view === 'list' || view === 'files' || view === 'exams') return <section className="mk-owner mk-own2">
        <Link className="mk-own-back" to="/owner"><Arw size={18} />{h.back}</Link>
        <h1>{view === 'list' ? h.list : view === 'files' ? h.files : h.exams}</h1>
        {view !== 'exams' && <div className="mk-place" aria-label={t('placeTitle')}>
            <div className="mk-place-row">
                <span className="mk-place-k">{t('stepYear')}</span>
                <div className="mk-chips">{YEARS.map(n => <button key={n} type="button" className={`mk-chip mk-chip-n${n === year ? ' is-on' : ''}`} aria-pressed={n === year} onClick={() => setYear(n)}>{n}</button>)}</div>
            </div>
            <div className="mk-place-row">
                <span className="mk-place-k">{t('stepModule')}</span>
                <div className="mk-chips">
                    {ms.map(m => <button key={m.id} type="button" dir="auto" className={`mk-chip${m.slug === slug ? ' is-on' : ''}`} aria-pressed={m.slug === slug} onClick={() => setSlug(m.slug)}>{m.name}</button>)}
                    <button type="button" className="mk-chip mk-chip-new" aria-expanded={adding === 'mod'} onClick={() => setAdding(adding === 'mod' ? '' : 'mod')}><Plus size={15} aria-hidden="true" />{t('ownNew')}</button>
                </div>
                {adding === 'mod' && <div className="mk-inline"><input autoFocus value={newMod} onChange={e => setNewMod(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addMod(); }} placeholder={t('newModule')} /><button type="button" className="mk-btn mk-btn-note" disabled={!newMod.trim()} onClick={addMod}>{t('addModule')}</button></div>}
            </div>
            {view === 'list' && slug && <div className="mk-place-row">
                <span className="mk-place-k">{t('stepSubject')}</span>
                <div className="mk-chips">
                    {subs.map(x => <button key={x.id} type="button" dir="auto" className={`mk-chip${x.id === sub ? ' is-on' : ''}`} aria-pressed={x.id === sub} onClick={() => setSub(x.id)}>{x.name}</button>)}
                    {hasGeneral && <button type="button" className={`mk-chip${sub === 'general' ? ' is-on' : ''}`} aria-pressed={sub === 'general'} onClick={() => setSub('general')}>{t('generalSubject')}</button>}
                    <button type="button" className="mk-chip mk-chip-new" aria-expanded={adding === 'sub'} onClick={() => setAdding(adding === 'sub' ? '' : 'sub')}><Plus size={15} aria-hidden="true" />{t('ownNew')}</button>
                </div>
                {(adding === 'sub' || (!c.loading && !subs.length && !hasGeneral)) && <div className="mk-inline"><input autoFocus={adding === 'sub'} value={newSub} onChange={e => setNewSub(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addSub(); }} placeholder={t('newSubject')} /><button type="button" className="mk-btn mk-btn-note" disabled={!newSub.trim()} onClick={addSub}>{t('addSubject')}</button></div>}
                {sub && sub !== 'general' && !c.adds.some(a => a.subject_id === sub) && <button type="button" className="mk-own-del" onClick={() => { const x = subs.find(q => q.id === sub); if (x) delSub(x); }}><Trash2 size={14} aria-hidden="true" />{t('deleteSubject')}</button>}
            </div>}
        </div>}
        {msg && view !== 'exams' && <p className="mk-msg" role="status">{msg}</p>}

        {view === 'list' && (!slug ? <p className="mk-empty">{t('pickModule')}</p> : sub ? <AdditionsAdmin c={c} year={year} slug={slug} subjectId={sub === 'general' ? null : sub} onEdit={edit} /> : <p className="mk-empty">{t('pickSubject')}</p>)}

        {view === 'files' && (!slug ? <p className="mk-empty">{t('pickModule')}</p> : <div className="mk-own-files">
            <label className="mk-drop"><input ref={input} type="file" multiple onChange={e => setPicked(Array.from(e.target.files ?? []))} />
                <Upload size={26} aria-hidden="true" />
                <strong>{picked.length ? picked.map(f => f.name).join('، ') : t('pickFiles')}</strong><small>{t('filesHint')}</small></label>
            {picked.length === 1 && <input className="mk-title" value={title} onChange={e => setTitle(e.target.value)} placeholder={t('titleOptional')} />}
            <button type="button" className="mk-btn mk-btn-note mk-submit" disabled={busy || !slug || !picked.length} onClick={upload}>{busy ? t('publishing') : t('publish')}</button>
            <h2 className="mk-sub">{t('noteFiles')} <small dir="auto">{modName}</small></h2>
            {mine.length === 0 ? <p className="mk-empty">{t('nothingYet')}</p> : <ul className="mk-files mk-files-o">{mine.map(f => <li key={f.id}><div><span>{f.title}</span><small>{fmtDate(f.created_at, lang)} {f.size ? <bdi>{fmtSize(f.size)}</bdi> : ''}</small></div><button type="button" onClick={() => delNote(f)}>{t('del')}</button></li>)}</ul>}
        </div>)}

        {view === 'exams' && <>
            <OwnerExams />
            <OwnerPush token={ownerToken} />
        </>}
    </section>;

    const latest = [...c.adds].sort((a, b) => +new Date(b.updated_at || b.created_at) - +new Date(a.updated_at || a.created_at)).slice(0, 5);
    const where = (a: Addition) => [d.yearName[a.year], c.mods.find(m => m.year === a.year && m.slug === a.module)?.name, c.subjects.find(s => s.id === a.subject_id)?.name].filter(Boolean).join(lang === 'ar' ? '، ' : ', ');
    return <section className="mk-owner mk-own2 is-hub">
        <h1>{h.ask}</h1>
        <Link className="mk-own-go" to="/owner?do=new"><Plus size={34} strokeWidth={1.8} aria-hidden="true" /><span><b>{h.add}</b><small>{h.addS}</small></span><Arw size={26} /></Link>
        <ul className="mk-own-menu">
            {([['/owner?do=exams', h.exams, h.examsS, ClipboardCheck], ['/owner?do=files', h.files, h.filesS, BookOpen], ['/owner?do=list', h.list, h.listS, ArrowDownUp], ['/owner/students', h.stu, h.stuS, Users]] as const).map(([to, b, s, Ic]) =>
                <li key={to}><Link to={to}><Ic size={26} strokeWidth={1.6} aria-hidden="true" /><span><b>{b}</b><small>{s}</small></span><Arw size={20} /></Link></li>)}
        </ul>
        {latest.length > 0 && <>
            <h2>{h.last}</h2>
            <ul className="mk-own-last">{latest.map(a => <li key={a.id} style={kindStyle(kindOf(a))}>
                <KindIcon kind={kindOf(a)} size={22} /><div><b><bdi>{a.title}</bdi></b><small><bdi>{where(a)}</bdi> <time>{fmtDate(a.updated_at || a.created_at, lang)}</time></small></div>
                <button type="button" onClick={() => edit(a)}>{h.edit}</button>
            </li>)}</ul>
        </>}
        <h2>{h.nums}</h2>
        <MotionConfig reducedMotion="user"><GlassStats caption={t('statCaption')} items={[
            { key: 'subjects', value: num(c.subjects.length), label: t('statSubjects'), chip: pctChip(c.subjects.filter(s => c.adds.some(a => a.subject_id === s.id)).length, c.subjects.length, 'statWithAdds') },
            { key: 'modules', value: num(c.mods.length), label: t('statModules'), chip: pctChip(c.mods.filter(m => c.files.some(f => f.year === m.year && f.module === m.slug)).length, c.mods.length, 'statWithNotes') },
            { key: 'adds', value: num(c.adds.length), label: t('statAdditions'), chip: pctChip(c.adds.filter(a => a.file_path).length, c.adds.length, 'statWithFile'), mute: !c.loading && c.adds.length === 0 },
            { key: 'visitors', value: vis ? String(vis.visitors) : '—', label: t('statVisitors'), chip: vis ? t('statViews', { n: vis.views }) : '—', mute: !vis },
        ]} /></MotionConfig>
    </section>;
}
