import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, FileUp, Plus } from 'lucide-react';
import { sb } from './sb';
import { fmtSize, itemsOf, kindOf, plain, type Addition, type Mod, type Subject, type UpdateItem, type UpdateKind } from './lib';
import { useI18n } from './i18n';
import { KIND_ORDER, KindIcon, kindStyle } from './kinds';
import { RichEditor } from './rich';
import { Fix } from './updates';
import { Arw, YEARS } from './ui';

/* Posting an update, one question per screen: which year, which module, which subject, what changed,
   the content, then the update exactly as a student will see it. The step is in the address, so the
   phone's Back button goes back one question instead of leaving the page. */

const T = {
    ar: {
        years: 'لأنهي سنة؟', mod: 'أنهي موديول؟', sub: 'أنهي مادة؟', kind: 'إيه اللي حصل؟', content: 'اكتب التعديل', preview: 'الطالب هيشوفه كده', doneNew: 'التعديل نزل', doneEdit: 'التعديل اتحفظ',
        same: 'نفس المكان اللي فات', newMod: 'موديول جديد', newSub: 'مادة جديدة', modPh: 'اسم الموديول', subPh: 'اسم المادة', add: 'ضيف', general: 'عام للموديول كله',
        kinds: { questions: ['أسئلة اتصلّحت', 'رقم السؤال والإجابة الصح'], correction: ['جزء اتصحّح', 'كلام في الكتاب كان غلط واتعدّل'], removed: ['جزء اتلغى', 'موجود في الكتاب بس مش مطلوب'], new: ['حاجة جديدة', 'مش موجودة في الكتاب خالص'] } as Record<UpdateKind, [string, string]>,
        title: 'العنوان', titlePh: { questions: 'مثلًا: أسئلة محاضرة الالتهاب', correction: 'مثلًا: تصحيح جدول صفحة 20', removed: 'مثلًا: جزء الـ Amyloidosis صفحة 44', new: 'مثلًا: ملخص Cell Repair' } as Record<UpdateKind, string>,
        qn: 'رقم السؤال', qnPh: 'س 12', qa: 'الإجابة الصح أو التصحيح', qw: 'السبب (لو تحب)', another: 'سؤال كمان', del: 'امسح السؤال',
        file: 'الملف', pick: 'اختار ملف من جهازك', pickS: 'PDF أو صورة', change: 'غيّر الملف', drop: 'شيل الملف', why: 'السبب', whyPh: 'ليه اتغيّر؟ الطالب هيشوف السبب ده.', text: 'الشرح',
        addFile: 'ارفع ملف', addWhy: 'اكتب السبب', addText: 'اكتب شرح',
        next: 'شوفه قبل ما ينزل', back: 'رجوع', cancel: 'اقفل من غير حفظ', lose: 'اللي كتبته هيضيع. تقفل؟', publish: 'نزّله دلوقتي', save: 'احفظ التعديل', busy: 'بينزل…',
        needTitle: 'اكتب العنوان الأول.', needQ: 'اكتب سؤال واحد على الأقل.', imp: 'مهم قد إيه؟', normal: 'عادي', push: 'ابعت إشعار لطلبة السنة دي',
        upErr: 'الملف ما اترفعش: ', saveErr: 'ما اتحفظش: ', pushT: 'تعديل جديد في {s}', pushed: 'والإشعار اتبعت لـ {n} جهاز.', pushErr: 'بس الإشعار ما اتبعتش. جرّب تبعته من صفحة الإشعارات.',
        see: 'شوفه في الموقع', more: 'نزّل تعديل تاني هنا', home: 'لوحة التحكم', step: 'خطوة {a} من 6', empty: 'لسه مفيش حاجة هنا. ضيف أول واحد.',
    },
    en: {
        years: 'Which year?', mod: 'Which module?', sub: 'Which subject?', kind: 'What happened?', content: 'Write the update', preview: 'What students will see', doneNew: 'The update is live', doneEdit: 'The update is saved',
        same: 'Same place as last time', newMod: 'New module', newSub: 'New subject', modPh: 'Module name', subPh: 'Subject name', add: 'Add', general: 'The whole module',
        kinds: { questions: ['Questions were fixed', 'Question number and the right answer'], correction: ['A part was corrected', 'Something in the Book was wrong'], removed: ['A part was cancelled', 'In the Book but not required'], new: ['Something new', 'Not in the Book at all'] } as Record<UpdateKind, [string, string]>,
        title: 'Title', titlePh: { questions: 'e.g. Inflammation lecture questions', correction: 'e.g. Table on page 20', removed: 'e.g. Amyloidosis part, page 44', new: 'e.g. Cell Repair summary' } as Record<UpdateKind, string>,
        qn: 'Question number', qnPh: 'Q12', qa: 'The right answer or the correction', qw: 'Reason (optional)', another: 'Another question', del: 'Remove this question',
        file: 'File', pick: 'Choose a file from your device', pickS: 'PDF or image', change: 'Change the file', drop: 'Remove the file', why: 'Reason', whyPh: 'Why did it change? Students will see this.', text: 'Explanation',
        addFile: 'Add a file', addWhy: 'Add the reason', addText: 'Add an explanation',
        next: 'See it before it goes live', back: 'Back', cancel: 'Close without saving', lose: 'What you wrote will be lost. Close?', publish: 'Post it now', save: 'Save the update', busy: 'Posting…',
        needTitle: 'Write the title first.', needQ: 'Write at least one question.', imp: 'How important is it?', normal: 'Normal', push: 'Notify the students of this year',
        upErr: 'The file did not upload: ', saveErr: 'Not saved: ', pushT: 'New update in {s}', pushed: 'The notification went to {n} devices.', pushErr: 'But the notification was not sent. Try it from the notifications page.',
        see: 'See it on the site', more: 'Post another one here', home: 'Dashboard', step: 'Step {a} of 6', empty: 'Nothing here yet. Add the first one.',
    },
};

export type OwnerC = { mods: Mod[]; adds: Addition[]; subjects: Subject[]; loading: boolean; reload: () => void };
export type Place = { year: number; slug: string; sub: string };
type Field = 'why' | 'text' | 'file';
type Draft = Place & { kind: UpdateKind | null; title: string; rows: UpdateItem[]; reason: string; html: string; imp: number; file: File | null; dropFile: boolean };

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `m-${Date.now()}`;
const extOf = (n: string) => (n.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
const blank = (): UpdateItem => ({ q: '', t: '', r: '' });
const BASE: Record<UpdateKind, Field[]> = { questions: [], correction: ['file', 'why'], removed: ['why'], new: ['file', 'text'] };

export async function insertMod(c: OwnerC, year: number, name: string) {
    const slug = slugify(name);
    const r = await sb.from('modules').insert({ year, slug, name, position: c.mods.filter(m => m.year === year).length + 1 });
    if (r.error) throw new Error(r.error.message);
    c.reload(); return slug;
}
export async function insertSub(c: OwnerC, year: number, module: string, name: string) {
    const r = await sb.from('subjects').insert({ year, module, name, position: c.subjects.filter(s => s.year === year && s.module === module).length + 1 }).select().single();
    if (r.error) throw new Error(r.error.message);
    c.reload(); return (r.data as Subject).id;
}

/* One answer to a question: a full-width row, easy to hit with a thumb. */
function Pick({ on, onClick, icon, label, sub, style }: { on?: boolean; onClick: () => void; icon?: React.ReactNode; label: string; sub?: string; style?: React.CSSProperties }) {
    return <button type="button" className={`mk-pick${on ? ' is-on' : ''}`} style={style} onClick={onClick}>{icon}<span><b><bdi>{label}</bdi></b>{sub && <small>{sub}</small>}</span><Arw size={20} /></button>;
}
function NewName({ label, ph, add, onAdd }: { label: string; ph: string; add: string; onAdd: (name: string) => Promise<void> }) {
    const [open, setOpen] = useState(false); const [v, setV] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    if (!open) return <button type="button" className="mk-pick is-new" onClick={() => setOpen(true)}><Plus size={22} aria-hidden="true" /><span><b>{label}</b></span></button>;
    return <form className="mk-pick-new" onSubmit={async e => { e.preventDefault(); if (!v.trim()) return; setBusy(true); setErr(''); try { await onAdd(v.trim()); } catch (x) { setErr((x as Error).message); } setBusy(false); }}>
        <input autoFocus value={v} onChange={e => setV(e.target.value)} placeholder={ph} aria-label={ph} /><button className="mk-btn mk-btn-note" disabled={busy || !v.trim()}>{add}</button>
        {err && <p className="mk-err" role="alert">{err}</p>}
    </form>;
}

export function AddFlow({ c, initial, last, token, onPlace }: { c: OwnerC; initial: Addition | null; last: Place; token: () => Promise<string | null>; onPlace: (p: Place) => void }) {
    const { d, lang } = useI18n(); const x = T[lang];
    const nav = useNavigate(); const [sp, setSp] = useSearchParams();
    const [f, setF] = useState<Draft>(() => initial
        ? { year: initial.year, slug: initial.module, sub: initial.subject_id || 'general', kind: kindOf(initial), title: initial.title, rows: itemsOf(initial).length ? itemsOf(initial) : [blank()], reason: initial.reason || '', html: initial.body_html || '', imp: initial.importance || 0, file: null, dropFile: false }
        : { year: 0, slug: '', sub: '', kind: null, title: '', rows: [blank()], reason: '', html: '', imp: 0, file: null, dropFile: false });
    const set = (p: Partial<Draft>) => setF(o => ({ ...o, ...p }));
    const [opened, setOpened] = useState<Field[]>([]);
    const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [push, setPush] = useState(false);
    const [done, setDone] = useState<{ url: string; note: string } | null>(null);

    const rows = f.rows.map(r => ({ q: (r.q || '').trim(), t: (r.t || '').trim(), r: (r.r || '').trim() })).filter(r => r.q || r.t || r.r);
    const hasText = !!plain(f.html).trim();
    const bad = !f.title.trim() ? x.needTitle : f.kind === 'questions' && !rows.length && !hasText ? x.needQ : '';
    const max = !f.year ? 0 : !f.slug ? 1 : !f.sub ? 2 : !f.kind ? 3 : bad ? 4 : 5;
    const asked = sp.get('s'); const step = Math.min(max, Math.max(0, asked === null ? (initial ? 4 : 0) : Number(asked) || 0));
    const go = (s: number) => { setMsg(''); setSp(p => { const n = new URLSearchParams(p); n.set('s', String(s)); return n; }); };
    useEffect(() => { window.scrollTo(0, 0); }, [step, done]);
    const dirty = !done && !!(f.title.trim() || rows.length || f.reason.trim() || hasText || f.file);
    useEffect(() => {
        if (!dirty) return;
        const stop = (e: BeforeUnloadEvent) => e.preventDefault();
        addEventListener('beforeunload', stop); return () => removeEventListener('beforeunload', stop);
    }, [dirty]);

    const mods = c.mods.filter(m => m.year === f.year), subs = c.subjects.filter(s => s.year === f.year && s.module === f.slug);
    const nameOf = (p: Place) => ({ m: c.mods.find(m => m.year === p.year && m.slug === p.slug)?.name || '', s: p.sub === 'general' ? x.general : c.subjects.find(s => s.id === p.sub)?.name || '' });
    const hasGeneral = (year: number, slug: string) => c.adds.some(a => a.year === year && a.module === slug && !a.subject_id);
    const here = nameOf(f), was = nameOf(last);

    const fields = f.kind ? (['file', 'text', 'why'] as Field[]).filter(k => BASE[f.kind!].includes(k) || opened.includes(k) || (k === 'why' && f.reason) || (k === 'text' && hasText) || (k === 'file' && (f.file || initial?.file_path))) : [];
    const keepsFile = !!initial?.file_path && !f.dropFile && !f.file;
    const setRow = (i: number, p: Partial<UpdateItem>) => setF(o => ({ ...o, rows: o.rows.map((r, k) => (k === i ? { ...r, ...p } : r)) }));

    const draft = useMemo<Addition>(() => ({
        ...(initial || {}), id: 'draft', year: f.year, module: f.slug, subject_id: f.sub === 'general' ? null : f.sub, title: f.title.trim(), kind: f.kind, reason: f.reason.trim(),
        items: f.kind === 'questions' ? rows : [], importance: f.imp, body_html: hasText ? f.html : '', color: null, position: 0,
        file_path: f.file ? f.file.name : keepsFile ? initial!.file_path : null, file_name: f.file ? f.file.name : keepsFile ? initial!.file_name : null, file_size: f.file ? f.file.size : keepsFile ? initial!.file_size : null,
        created_at: initial?.created_at || new Date().toISOString(), updated_at: new Date().toISOString(),
    } as Addition), [f, step]); // eslint-disable-line react-hooks/exhaustive-deps

    const publish = async () => {
        if (bad) { go(4); setMsg(bad); return; }
        setBusy(true); setMsg('');
        let { file_path, file_name, file_size } = { file_path: initial?.file_path ?? null, file_name: initial?.file_name ?? null, file_size: initial?.file_size ?? null };
        const old = (f.dropFile || f.file) ? file_path : null;
        if (old) { file_path = file_name = null; file_size = null; }
        if (f.file) {
            const p = `${f.year}/${f.slug}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extOf(f.file.name)}`;
            const up = await sb.storage.from('additions').upload(p, f.file, { contentType: f.file.type || undefined });
            if (up.error) { setMsg(x.upErr + up.error.message); setBusy(false); return; }
            file_path = p; file_name = f.file.name; file_size = f.file.size;
        }
        const row = { year: f.year, module: f.slug, title: f.title.trim(), kind: f.kind, reason: f.reason.trim(), items: f.kind === 'questions' ? rows : [], importance: f.imp, body_html: hasText ? f.html : '', file_path, file_name, file_size };
        const subject_id = f.sub === 'general' ? null : f.sub;
        const same = c.adds.filter(a => a.year === f.year && a.module === f.slug && (a.subject_id ?? null) === subject_id);
        const r = initial
            ? await sb.from('additions').update({ ...row, updated_at: new Date().toISOString() }).eq('id', initial.id)
            : await sb.from('additions').insert({ ...row, subject_id, position: (same.length ? Math.min(...same.map(a => a.position)) : 0) - 1 });
        if (r.error) { setMsg(x.saveErr + r.error.message); setBusy(false); return; }
        /* The old file goes only once the new version is saved, so a failed save never loses it. */
        if (old) await sb.storage.from('additions').remove([old]);
        const url = `/year/${f.year}/${f.slug}/${f.sub === 'general' ? 'additions' : `subjects/${f.sub}`}`;
        let note = '';
        if (push) {
            try {
                const tok = await token();
                const q = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify({ a: 'send', title: x.pushT.replace('{s}', f.sub === 'general' ? here.m : here.s), body: f.title.trim(), url, year: f.year }) });
                if (!q.ok) throw 0;
                note = x.pushed.replace('{n}', String((await q.json()).sent ?? 0));
            } catch { note = x.pushErr; }
        }
        onPlace({ year: f.year, slug: f.slug, sub: f.sub });
        setBusy(false); setDone({ url, note }); c.reload();
    };

    if (done) return <section className="mk-flow is-done">
        <svg className="mk-flow-ok" viewBox="0 0 120 100" aria-hidden="true"><path pathLength={1} d="M12 56 L44 88 L110 12" /></svg>
        <h1>{initial ? x.doneEdit : x.doneNew}</h1>
        <p role="status"><bdi>{f.title}</bdi>. {done.note}</p>
        <div className="mk-flow-end">
            {!initial && <button type="button" className="mk-btn mk-btn-note" onClick={() => { setDone(null); setPush(false); setOpened([]); set({ kind: null, title: '', rows: [blank()], reason: '', html: '', imp: 0, file: null }); setSp({ do: 'new', s: '3' }, { replace: true }); }}>{x.more}</button>}
            <Link className="mk-btn mk-btn-add" to={done.url}>{x.see}</Link>
            <Link className="mk-btn mk-btn-add" to="/owner">{x.home}</Link>
        </div>
    </section>;

    const crumbs = [f.year && d.yearName[f.year], here.m, here.s, f.kind && x.kinds[f.kind][0]].slice(0, Math.max(step, 0));
    const heads = [x.years, x.mod, x.sub, x.kind, x.content, x.preview];
    return <section className="mk-flow">
        <div className="mk-flow-bar"><span style={{ ['--done' as string]: (step + 1) / 6 }} aria-hidden="true" /><p>{x.step.replace('{a}', String(step + 1))}</p>
            <button type="button" onClick={() => { if (!dirty || confirm(x.lose)) nav('/owner'); }}>{x.cancel}</button></div>
        {crumbs.length > 0 && <p className="mk-flow-crumbs">{crumbs.map((n, i) => (n ? (initial && i < 3 ? <span key={i} dir="auto">{n}</span> : <button key={i} type="button" dir="auto" onClick={() => go(i)}>{n}</button>) : null))}</p>}
        <h1 key={step}>{heads[step]}</h1>

        {step === 0 && <div className="mk-picks">
            {was.m && was.s && <Pick on label={x.same} sub={`${d.yearName[last.year]}، ${was.m}، ${was.s}`} onClick={() => { set(last); go(3); }} />}
            {YEARS.map(y => <Pick key={y} label={d.yearName[y]} onClick={() => { set({ year: y, ...(y === f.year ? {} : { slug: '', sub: '' }) }); go(1); }} />)}
        </div>}
        {step === 1 && <div className="mk-picks">
            {!c.loading && !mods.length && <p className="mk-flow-hint">{x.empty}</p>}
            {mods.map(m => <Pick key={m.id} label={m.name} onClick={() => { set({ slug: m.slug, ...(m.slug === f.slug ? {} : { sub: '' }) }); go(2); }} />)}
            <NewName label={x.newMod} ph={x.modPh} add={x.add} onAdd={async n => { const slug = await insertMod(c, f.year, n); set({ slug, sub: '' }); go(2); }} />
        </div>}
        {step === 2 && <div className="mk-picks">
            {!c.loading && !subs.length && !hasGeneral(f.year, f.slug) && <p className="mk-flow-hint">{x.empty}</p>}
            {subs.map(s => <Pick key={s.id} label={s.name} onClick={() => { set({ sub: s.id }); go(3); }} />)}
            {hasGeneral(f.year, f.slug) && <Pick label={x.general} onClick={() => { set({ sub: 'general' }); go(3); }} />}
            <NewName label={x.newSub} ph={x.subPh} add={x.add} onAdd={async n => { const sub = await insertSub(c, f.year, f.slug, n); set({ sub }); go(3); }} />
        </div>}
        {step === 3 && <div className="mk-picks">
            {KIND_ORDER.map(k => <Pick key={k} style={kindStyle(k)} icon={<KindIcon kind={k} size={30} />} label={x.kinds[k][0]} sub={x.kinds[k][1]} onClick={() => { set({ kind: k }); go(4); }} />)}
        </div>}
        {step === 4 && f.kind && <form className="mk-flow-form" onSubmit={e => { e.preventDefault(); if (bad) setMsg(bad); else go(5); }}>
            <label><span>{x.title}</span><input value={f.title} onChange={e => set({ title: e.target.value })} placeholder={x.titlePh[f.kind]} dir="auto" /></label>
            {f.kind === 'questions' && <div className="mk-flow-qs">
                {f.rows.map((r, i) => <fieldset key={i}>
                    <label className="is-n"><span>{x.qn}</span><input value={r.q || ''} placeholder={x.qnPh} dir="auto" onChange={e => setRow(i, { q: e.target.value })} /></label>
                    <label><span>{x.qa}</span><textarea rows={2} value={r.t || ''} dir="auto" onChange={e => setRow(i, { t: e.target.value })} /></label>
                    <label><span>{x.qw}</span><textarea rows={1} value={r.r || ''} dir="auto" onChange={e => setRow(i, { r: e.target.value })} /></label>
                    {f.rows.length > 1 && <button type="button" className="mk-flow-x" onClick={() => set({ rows: f.rows.filter((_, k) => k !== i) })}>{x.del}</button>}
                </fieldset>)}
                <button type="button" className="mk-flow-plus" onClick={() => set({ rows: [...f.rows, blank()] })}><Plus size={20} aria-hidden="true" />{x.another}</button>
            </div>}
            {fields.includes('file') && <div className="mk-flow-file"><span>{x.file}</span>
                <label><input type="file" onChange={e => { const file = e.target.files?.[0]; if (file) set({ file, ...(f.title.trim() ? {} : { title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') }) }); }} />
                    <FileUp size={30} strokeWidth={1.6} aria-hidden="true" /><b dir="auto">{f.file?.name || (keepsFile && initial!.file_name) || x.pick}</b><small>{f.file ? fmtSize(f.file.size) : keepsFile ? x.change : x.pickS}</small></label>
                {(f.file || keepsFile) && <button type="button" className="mk-flow-x" onClick={() => set(f.file ? { file: null } : { dropFile: true })}>{x.drop}</button>}
            </div>}
            {fields.includes('text') && <div><span>{x.text}</span><RichEditor value={f.html} onChange={html => set({ html })} /></div>}
            {fields.includes('why') && <label><span>{x.why}</span><textarea rows={2} value={f.reason} placeholder={x.whyPh} dir="auto" onChange={e => set({ reason: e.target.value })} /></label>}
            {fields.length < 3 && <p className="mk-flow-extra">{([['file', x.addFile], ['text', x.addText], ['why', x.addWhy]] as [Field, string][]).filter(([k]) => !fields.includes(k)).map(([k, l]) => <button key={k} type="button" className="mk-flow-plus" onClick={() => setOpened(o => [...o, k])}><Plus size={20} aria-hidden="true" />{l}</button>)}</p>}
            {msg && <p className="mk-err" role="alert">{msg}</p>}
            <div className="mk-flow-end is-stick"><button className="mk-btn mk-btn-note">{x.next}<Arw size={18} /></button></div>
        </form>}
        {step === 5 && <>
            <div className="mk-flow-prev"><ol className="mk-fx-list"><Fix a={draft} preview /></ol></div>
            <div className="mk-flow-imp" role="group" aria-label={x.imp}><span>{x.imp}</span>{[0, 1, 2, 3].map(k => <button key={k} type="button" aria-pressed={f.imp === k} onClick={() => set({ imp: k })}>{k ? d.imp[k] : x.normal}</button>)}</div>
            <label className="mk-flow-push"><input type="checkbox" checked={push} onChange={e => setPush(e.target.checked)} /><i aria-hidden="true"><Check size={18} strokeWidth={3} /></i>{x.push}</label>
            {msg && <p className="mk-err" role="alert">{msg}</p>}
            <div className="mk-flow-end is-stick"><button type="button" className="mk-btn mk-btn-note" disabled={busy} onClick={publish}>{busy ? x.busy : initial ? x.save : x.publish}</button><button type="button" className="mk-btn mk-btn-add" disabled={busy} onClick={() => go(4)}>{x.back}</button></div>
        </>}
    </section>;
}
