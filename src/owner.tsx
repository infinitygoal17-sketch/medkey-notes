import React, { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { sb, fmtSize, COLORS, type Mod, type FileRow, type Addition, type Subject } from './lib';
import { RichEditor } from './rich';
import { useI18n, fmtDate } from './i18n';

type C = { mods: Mod[]; files: FileRow[]; adds: Addition[]; subjects: Subject[]; loading: boolean; reload: () => void; email: string | null; ready: boolean; owner: boolean };
const YEARS = [1, 2, 3, 4, 5];
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `m-${Date.now()}`;
const extOf = (n: string) => (n.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';

function Imp({ level }: { level: number }) {
    const { d } = useI18n();
    if (!level) return null;
    return <span className={`mk-imp mk-imp-${level}`}><i>{[0, 1, 2].map(k => <u key={k} className={k < level ? 'on' : ''} />)}</i>{d.imp[level]}</span>;
}

function AdditionEditor({ year, slug, subjectId, initial, minPos, onDone }: { year: number; slug: string; subjectId: string | null; initial: Addition | null; minPos: number; onDone: (saved: boolean) => void }) {
    const { t, d } = useI18n();
    const [title, setTitle] = useState(initial?.title ?? '');
    const [color, setColor] = useState<string | null>(initial?.color ?? null);
    const [imp, setImp] = useState(initial?.importance ?? 0);
    const [html, setHtml] = useState(initial?.body_html ?? '');
    const [file, setFile] = useState<File | null>(null);
    const [removeFile, setRemoveFile] = useState(false);
    const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
    const fin = useRef<HTMLInputElement>(null);
    const save = async () => {
        if (!title.trim()) { setMsg(t('needTitle')); return; }
        setBusy(true); setMsg('');
        let file_path = initial?.file_path ?? null, file_name = initial?.file_name ?? null, file_size = initial?.file_size ?? null;
        if ((removeFile || file) && file_path) { await sb.storage.from('additions').remove([file_path]); file_path = file_name = null; file_size = null; }
        if (file) {
            const p = `${year}/${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extOf(file.name)}`;
            const up = await sb.storage.from('additions').upload(p, file, { contentType: file.type || undefined });
            if (up.error) { setMsg(t('uploadFailed') + up.error.message); setBusy(false); return; }
            file_path = p; file_name = file.name; file_size = file.size;
        }
        const row = { year, module: slug, ...(initial ? {} : { subject_id: subjectId }), title: title.trim(), color, importance: imp, body_html: html, file_path, file_name, file_size };
        const r = initial
            ? await sb.from('additions').update({ ...row, updated_at: new Date().toISOString() }).eq('id', initial.id)
            : await sb.from('additions').insert({ ...row, position: minPos - 1 });
        setBusy(false);
        if (r.error) setMsg(t('saveFailed') + r.error.message); else onDone(true);
    };
    return <div className="mk-edit">
        <h2 className="mk-sub">{initial ? t('editorEdit') : t('editorNew')}</h2>
        <label className="mk-fld"><span>{t('fTitle')}</span><input value={title} onChange={e => setTitle(e.target.value)} placeholder={t('titlePh')} /></label>
        <div className="mk-fld"><span>{t('fColor')} <small>{t('optional')}</small></span>
            <div className="mk-swatches" role="radiogroup" aria-label={t('fColor')}>
                <button type="button" role="radio" aria-checked={!color} className={`mk-sw mk-sw-none${!color ? ' is-on' : ''}`} onClick={() => setColor(null)} aria-label={t('noColor')}>∅</button>
                {COLORS.map(c => <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={`mk-sw${color === c ? ' is-on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}
            </div></div>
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

function AdditionsAdmin({ c, year, slug, subjectId }: { c: C; year: number; slug: string; subjectId: string | null }) {
    const { t, d, lang } = useI18n();
    const items = c.adds.filter(a => a.year === year && a.module === slug && (a.subject_id ?? null) === subjectId).sort((a, b) => a.position - b.position || +new Date(b.created_at) - +new Date(a.created_at));
    const [edit, setEdit] = useState<Addition | 'new' | null>(null);
    const [msg, setMsg] = useState('');
    useEffect(() => setEdit(null), [year, slug, subjectId]);
    const minPos = items.length ? Math.min(...items.map(a => a.position)) : 0;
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
    if (!slug) return <p className="mk-empty">{t('pickModule')}</p>;
    if (subjectId === null && !c.adds.some(a => a.year === year && a.module === slug && !a.subject_id)) return <p className="mk-empty">{t('pickSubject')}</p>;
    if (edit) return <AdditionEditor year={year} slug={slug} subjectId={subjectId} initial={edit === 'new' ? null : edit} minPos={minPos} onDone={saved => { setEdit(null); if (saved) { setMsg(t('saved')); c.reload(); } }} />;
    return <div>
        <button type="button" className="mk-btn mk-btn-note mk-submit" onClick={() => { setMsg(''); setEdit('new'); }}>{t('newAddition')}</button>
        {msg && <p className="mk-msg" role="status">{msg}</p>}
        <h2 className="mk-sub">{t('orderTitle')} <small>{t('orderHint')}</small></h2>
        {items.length === 0 ? <p className="mk-empty">{t('noAdditions')}</p> : <ul className="mk-ord">{items.map((a, i) => <li key={a.id} style={{ ['--tone' as any]: a.color || 'var(--line)' }}>
            <span className="mk-ord-strip" />
            <div className="mk-ord-main"><b>{a.title}</b><span><Imp level={a.importance} /><small>{fmtDate(a.created_at, lang)}{a.file_path ? t('fileAttached') : ''}</small></span></div>
            <div className="mk-ord-btns">
                <button type="button" aria-label={t('moveUp')} disabled={i === 0} onClick={() => move(i, -1)}>▲</button>
                <button type="button" aria-label={t('moveDown')} disabled={i === items.length - 1} onClick={() => move(i, 1)}>▼</button>
                <button type="button" onClick={() => setEdit(a)}>{t('edit')}</button>
                <button type="button" className="mk-del" onClick={() => del(a)}>{t('del')}</button>
            </div></li>)}</ul>}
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
    return <section className="mk-owner">
        <h1>{t('dashTitle')}</h1>
        <p className="mk-auth-s">{t('dashSub')}</p>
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
