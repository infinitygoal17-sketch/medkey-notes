import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { getSb } from './lib';
import { useI18n } from './i18n';

/* بلوك الامتحان. The questions and the key stay on the server (/api/exam); this page
   only ever holds the questions the student is answering, in that student's order.
   The runner is calm on purpose: one question at a time, nothing else on screen. */

type Kind = 'mcq' | 'complete' | 'define' | 'reason';
type Q = { id: string; type: Kind; text: string; marks: number; options?: { id: string; text: string }[] };
type Pub = { slug: string; title: string; subtitle?: string; duration_min: number; opens_at?: string | null; closes_at?: string | null; state: 'open' | 'soon' | 'closed' | 'hidden'; counts: Record<Kind, number>; max: number; now: number };
type Result = { status: 'submitted'; end_reason: string | null; score: number | null; max: number; submitted_at: string };
type Active = { status: 'active'; id: string; deadline: string; name: string; email: string; code: string; answers: Record<string, string> };

const T = {
    ar: {
        block: 'بلوك الامتحان', blockSub: 'امتحانات أونلاين مجانية. ادخل بحساب جوجل، وجاوب في هدوء.',
        enter: 'ادخل الامتحان', results: 'النتائج', none: 'مفيش امتحانات مفتوحة دلوقتي.',
        min: 'دقيقة', q: 'سؤال', marks: 'درجة', soon: 'يفتح', closed: 'اتقفل', open: 'مفتوح',
        mcq: 'اختر الإجابة الصحيحة', complete: 'أكمل', define: 'عرّف', reason: 'علّل',
        signTitle: 'سجّل دخولك الأول', signSub: 'الامتحان بحساب جوجل، عشان كل طالب يدخل مرة واحدة ونتيجته تتسجل باسمه.', signBtn: 'الدخول بجوجل',
        rules: 'قبل ما تبدأ', start: 'ابدأ الامتحان', starting: 'بنجهّز امتحانك…', yourName: 'اسمك زي ما هيظهر في النتيجة',
        r1: 'الوقت {m} دقيقة، والعدّاد بيبدأ أول ما تدوس ابدأ.',
        r2: 'لو خرجت من الصفحة، أو فتحت تطبيق أو تاب تاني، أو قفلت الشاشة الكاملة، امتحانك بيتسلّم فوراً بإجاباتك لحد اللحظة دي.',
        r3: 'اقفل الإشعارات وحط الموبايل على وضع عدم الإزعاج، عشان مكالمة واحدة ممكن تقفل الامتحان.',
        r4: 'إجاباتك بتتحفظ أول بأول. الأسئلة المكتوبة بتتصحح بالمعنى، مش لازم نفس كلام الكتاب.',
        r5: 'متعملش ريفريش للصفحة: ده بيقفل الامتحان.',
        once: 'عندك محاولة واحدة بس.',
        prev: 'السابق', next: 'التالي', finish: 'تسليم الامتحان', answered: 'اتجاوب {n} من {t}',
        sure: 'تسلّم الامتحان دلوقتي؟', sureLeft: 'لسه فيه {n} سؤال من غير إجابة.', sureAll: 'جاوبت كل الأسئلة.', yes: 'أيوه، سلّم', back: 'ارجع للأسئلة',
        typeHere: 'اكتب إجابتك هنا…', saving: 'بيتحفظ…', saved: 'اتحفظ', offline: 'مفيش نت، هنحفظ أول ما يرجع',
        done: 'امتحانك اتسلّم', score: 'درجتك', after: 'الدرجة النهائية ممكن تتعدل بعد مراجعة الدكتور للأسئلة المكتوبة.',
        why_submit: 'سلّمت الامتحان بنفسك.', why_timeout: 'الوقت خلص واتسلّم لوحده.', why_left: 'اتسلّم لأنك خرجت من صفحة الامتحان.',
        why_fullscreen: 'اتسلّم لأنك قفلت الشاشة الكاملة.', why_screenshot: 'اتسلّم لأنك حاولت تاخد سكرين شوت.', why_reload: 'اتسلّم لأن الصفحة اتفتحت من جديد أو من جهاز تاني.',
        soonAt: 'الامتحان يفتح {t}', closedNow: 'الامتحان ده اتقفل.', err: 'حصلت مشكلة في الاتصال. جرّب تاني.', retry: 'جرّب تاني', loading: 'بيحمّل…', home: 'الرئيسية',
        left: 'متبقي',
    },
    en: {
        block: 'Exam block', blockSub: 'Free online exams. Sign in with Google and answer at your own pace.',
        enter: 'Enter the exam', results: 'Results', none: 'No exams are open right now.',
        min: 'min', q: 'questions', marks: 'marks', soon: 'Opens', closed: 'Closed', open: 'Open',
        mcq: 'Choose the correct answer', complete: 'Complete', define: 'Define', reason: 'Give reason',
        signTitle: 'Sign in first', signSub: 'The exam uses your Google account, so each student sits it once under their own name.', signBtn: 'Sign in with Google',
        rules: 'Before you start', start: 'Start the exam', starting: 'Preparing your exam…', yourName: 'Your name as it will appear on the result',
        r1: 'You have {m} minutes. The timer starts when you press Start.',
        r2: 'If you leave this page, open another app or tab, or exit full screen, your exam is submitted at once with your answers so far.',
        r3: 'Turn off notifications and use Do Not Disturb: one call can end the exam.',
        r4: 'Your answers save as you go. Written answers are marked by meaning, not word for word.',
        r5: 'Do not refresh the page: that ends the exam.',
        once: 'You have one attempt only.',
        prev: 'Previous', next: 'Next', finish: 'Submit exam', answered: '{n} of {t} answered',
        sure: 'Submit the exam now?', sureLeft: '{n} questions are still unanswered.', sureAll: 'You answered every question.', yes: 'Yes, submit', back: 'Back to the questions',
        typeHere: 'Write your answer here…', saving: 'Saving…', saved: 'Saved', offline: 'Offline, will save when back',
        done: 'Your exam is submitted', score: 'Your score', after: 'The final mark may change after the doctor reviews the written answers.',
        why_submit: 'You submitted it yourself.', why_timeout: 'Time ran out and it was submitted automatically.', why_left: 'It was submitted because you left the exam page.',
        why_fullscreen: 'It was submitted because you exited full screen.', why_screenshot: 'It was submitted because a screenshot was attempted.', why_reload: 'It was submitted because the page was opened again or on another device.',
        soonAt: 'The exam opens {t}', closedNow: 'This exam is closed.', err: 'Connection problem. Please try again.', retry: 'Try again', loading: 'Loading…', home: 'Home',
        left: 'Left',
    },
};
type Key = keyof typeof T.ar;
function useT() {
    const { lang } = useI18n();
    const d = T[lang === 'en' ? 'en' : 'ar'];
    return { lang, x: (k: Key, v?: Record<string, string | number>) => String(d[k]).replace(/\{(\w+)\}/g, (_, n) => String(v?.[n] ?? '')) };
}

async function token() {
    const { data } = await (await getSb()).auth.getSession();
    return data.session?.access_token || '';
}
async function api(method: 'GET' | 'POST', q: string, body?: unknown, keepalive = false) {
    const tok = await token();
    const r = await fetch('/api/exam' + q, {
        method, keepalive, cache: 'no-store',
        headers: { ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e: any = new Error(j.error || String(r.status)); e.status = r.status; e.body = j; throw e; }
    return j;
}

const fmtWhen = (iso: string, lang: string) => new Date(iso).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const countQ = (c: Record<Kind, number>) => (c.mcq || 0) + (c.complete || 0) + (c.define || 0) + (c.reason || 0);

/* ---------------- /exam ---------------- */
export function ExamHub({ owner }: { owner: boolean }) {
    const { x, lang } = useT();
    const [list, setList] = useState<Pub[] | null>(null);
    const [err, setErr] = useState(false);
    const load = useCallback(() => { setErr(false); api('GET', '').then(j => setList(j.exams || [])).catch(() => setErr(true)); }, []);
    useEffect(load, [load]);
    return <>
        <section className="mk-hero mk-hero-s"><h1>{x('block')}</h1><p>{x('blockSub')}</p></section>
        {err && <p className="mk-empty" role="alert">{x('err')} <button type="button" className="mk-linkbtn" onClick={load}>{x('retry')}</button></p>}
        {!list && !err && <p className="mk-empty">{x('loading')}</p>}
        {list && !list.length && <p className="mk-empty">{x('none')}</p>}
        <div className="mk-exam-list">
            {(list || []).map(e => <div key={e.slug} className="mk-exam-item">
                <div className="mk-exam-item-h">
                    <h2>{e.title}</h2>
                    <span className={`mk-exam-state is-${e.state}`}>{e.state === 'open' ? x('open') : e.state === 'soon' ? x('soon') : x('closed')}</span>
                </div>
                {e.subtitle && <p className="mk-exam-sub" dir="auto">{e.subtitle}</p>}
                <ul className="mk-exam-facts">
                    <li><b>{e.duration_min}</b> {x('min')}</li>
                    <li><b>{countQ(e.counts)}</b> {x('q')}</li>
                    <li><b>{e.max}</b> {x('marks')}</li>
                </ul>
                {e.state === 'soon' && e.opens_at && <p className="mk-exam-sub">{x('soonAt', { t: fmtWhen(e.opens_at, lang) })}</p>}
                <div className="mk-exam-actions">
                    <Link className="mk-btn mk-btn-note" to={`/exam/${e.slug}`}>{x('enter')}</Link>
                    {owner && <Link className="mk-btn mk-btn-add" to={`/owner/exam/${e.slug}`}>{x('results')}</Link>}
                </div>
            </div>)}
        </div>
    </>;
}

/* ---------------- /exam/:slug ---------------- */
export function ExamPage({ email, ready }: { email: string | null; ready: boolean }) {
    const { slug = '' } = useParams();
    const { x, lang } = useT();
    const [info, setInfo] = useState<any>(null);
    const [err, setErr] = useState('');
    const [run, setRun] = useState<{ att: Active; qs: Q[]; skew: number; k: string } | null>(null);
    const [res, setRes] = useState<Result | null>(null);
    const [busy, setBusy] = useState(false);
    const [name, setName] = useState('');

    const load = useCallback(async () => {
        setErr('');
        try {
            const j = await api('GET', '?slug=' + encodeURIComponent(slug));
            setInfo(j);
            if (j.me) setName(n => n || j.me.name || '');
            if (j.attempt && j.attempt.status === 'submitted') setRes(j.attempt);
            /* An attempt still running here means the student left or reloaded: close it. */
            if (j.attempt && j.attempt.status === 'active') {
                const s = await api('POST', '', { a: 'start', slug, k: 'reopen-' + Math.random().toString(36).slice(2) });
                if (s.attempt && s.attempt.status === 'submitted') setRes(s.attempt);
            }
        } catch (e: any) { setErr(e.status === 404 ? 'none' : 'net'); }
    }, [slug]);
    useEffect(() => { if (ready) load(); }, [ready, email, load]);

    const start = async () => {
        setBusy(true); setErr('');
        const k = crypto.getRandomValues(new Uint32Array(4)).join('-');
        /* Full screen needs the click itself, so ask before the network call. */
        try { const el: any = document.documentElement; if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' }); } catch { /* iPhone has none: the other locks still hold */ }
        try {
            const j = await api('POST', '', { a: 'start', slug, k, name: name.trim() });
            if (j.attempt.status === 'submitted') { setRes(j.attempt); leaveFull(); }
            else setRun({ att: j.attempt, qs: j.questions, skew: (j.now || Date.now()) - Date.now(), k });
        } catch (e: any) {
            leaveFull();
            if (e.status === 403 && e.body && e.body.exam) setInfo((i: any) => ({ ...i, exam: e.body.exam }));
            else setErr('net');
        } finally { setBusy(false); }
    };

    if (!ready || (!info && !err)) return <p className="mk-empty">{x('loading')}</p>;
    if (err === 'none') return <p className="mk-empty">{x('none')}</p>;
    if (run) return <Runner slug={slug} att={run.att} qs={run.qs} skew={run.skew} k={run.k} onDone={r => { setRun(null); setRes(r); leaveFull(); }} />;
    if (res) return <ResultView r={res} title={info?.exam?.title} />;
    if (!email || !info?.signed) return <section className="mk-auth mk-exam-intro">
        <h1>{x('signTitle')}</h1><p className="mk-auth-s">{x('signSub')}</p>
        <Link className="mk-btn mk-btn-note" to={`/account?next=${encodeURIComponent('/exam/' + slug)}`}>{x('signBtn')}</Link>
    </section>;
    const e: Pub = info.exam;
    return <section className="mk-exam-intro">
        <p className="mk-kick">{x('block')}</p>
        <h1>{e.title}</h1>
        {e.subtitle && <p className="mk-exam-sub" dir="auto">{e.subtitle}</p>}
        <ul className="mk-exam-facts">
            <li><b>{e.duration_min}</b> {x('min')}</li>
            <li><b>{countQ(e.counts)}</b> {x('q')}</li>
            <li><b>{e.max}</b> {x('marks')}</li>
        </ul>
        <div className="mk-exam-mix">
            {(['mcq', 'complete', 'define', 'reason'] as Kind[]).filter(k => e.counts[k]).map(k => <span key={k}>{x(k)} <b>{e.counts[k]}</b></span>)}
        </div>
        {e.state === 'soon' && <p className="mk-exam-note">{e.opens_at ? x('soonAt', { t: fmtWhen(e.opens_at, lang) }) : x('soon')}</p>}
        {e.state === 'closed' && <p className="mk-exam-note">{x('closedNow')}</p>}
        {e.state === 'open' && <>
            <div className="mk-exam-rules">
                <h2>{x('rules')}</h2>
                <ol>
                    <li>{x('r1', { m: e.duration_min })}</li>
                    <li><b>{x('r2')}</b></li>
                    <li>{x('r3')}</li>
                    <li>{x('r5')}</li>
                    <li>{x('r4')}</li>
                </ol>
                <p className="mk-exam-once">{x('once')}</p>
            </div>
            <label className="mk-exam-name">
                <span>{x('yourName')}</span>
                <input value={name} onChange={ev => setName(ev.target.value)} maxLength={80} autoComplete="name" />
            </label>
            <button type="button" className="mk-btn mk-btn-note mk-exam-go" onClick={start} disabled={busy || !name.trim()}>{busy ? x('starting') : x('start')}</button>
        </>}
        {err === 'net' && <p className="mk-err" role="alert">{x('err')}</p>}
    </section>;
}

function leaveFull() { try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* nothing to leave */ } }

function ResultView({ r, title }: { r: Result; title?: string }) {
    const { x } = useT();
    const why = ('why_' + (r.end_reason || 'submit')) as Key;
    const pct = r.score !== null && r.max ? Math.round((r.score / r.max) * 100) : null;
    return <section className="mk-exam-intro mk-exam-done">
        <span className="mk-exam-tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
        <h1>{x('done')}</h1>
        {title && <p className="mk-exam-sub">{title}</p>}
        {r.score !== null && <div className="mk-exam-score"><span>{x('score')}</span><b dir="ltr">{r.score} / {r.max}</b>{pct !== null && <i dir="ltr">{pct}%</i>}</div>}
        <p className="mk-exam-note">{x(why in T.ar ? why : 'why_submit')}</p>
        <p className="mk-exam-sub">{x('after')}</p>
        <Link className="mk-btn mk-btn-add" to="/">{x('home')}</Link>
    </section>;
}

/* ---------------- the runner ---------------- */
function Runner({ slug, att, qs, skew, k, onDone }: { slug: string; att: Active; qs: Q[]; skew: number; k: string; onDone: (r: Result) => void }) {
    const { x } = useT();
    const [i, setI] = useState(0);
    const [ans, setAns] = useState<Record<string, string>>(att.answers || {});
    const [left, setLeft] = useState(() => Date.parse(att.deadline) - (Date.now() + skew));
    const [save, setSave] = useState<'idle' | 'saving' | 'saved' | 'off'>('idle');
    const [confirm, setConfirm] = useState(false);
    const [grid, setGrid] = useState(false);
    const ended = useRef(false);
    const ansRef = useRef(ans); ansRef.current = ans;
    const dirty = useRef(false);
    const wasFull = useRef(!!document.fullscreenElement);

    const end = useCallback(async (reason: string) => {
        if (ended.current) return;
        ended.current = true;
        const body = { a: 'submit', slug, k, answers: ansRef.current, reason };
        try { const j = await api('POST', '', body, true); onDone(j.attempt); }
        catch { onDone({ status: 'submitted', end_reason: reason, score: null, max: 0, submitted_at: new Date().toISOString() }); }
    }, [slug, k, onDone]);

    /* Autosave: shortly after a change, and every 30 seconds while anything is unsaved. */
    const flush = useCallback(async () => {
        if (!dirty.current || ended.current) return;
        dirty.current = false; setSave('saving');
        try { const j = await api('POST', '', { a: 'save', slug, k, answers: ansRef.current }); if (j.attempt) { ended.current = true; onDone(j.attempt); return; } setSave('saved'); }
        catch { dirty.current = true; setSave('off'); }
    }, [slug, k, onDone]);
    useEffect(() => { const t = setTimeout(flush, 1500); return () => clearTimeout(t); }, [ans, flush]);
    useEffect(() => { const t = setInterval(flush, 30000); return () => clearInterval(t); }, [flush]);

    /* The clock is the server's. */
    useEffect(() => {
        const t = setInterval(() => {
            const l = Date.parse(att.deadline) - (Date.now() + skew);
            setLeft(l);
            if (l <= 0) end('timeout');
        }, 500);
        return () => clearInterval(t);
    }, [att.deadline, skew, end]);

    /* The locks. Leaving the page in any way ends the attempt. */
    useEffect(() => {
        const fine = window.matchMedia('(pointer: fine)').matches;
        let blurT = 0;
        const onVis = () => { if (document.visibilityState === 'hidden') end('left'); };
        const onHide = () => end('left');
        const onBlur = () => { if (!fine) return; blurT = window.setTimeout(() => { if (!document.hasFocus()) end('left'); }, 1000); };
        const onFocus = () => clearTimeout(blurT);
        const onFull = () => { if (wasFull.current && !document.fullscreenElement) end('fullscreen'); if (document.fullscreenElement) wasFull.current = true; };
        const inField = (e: Event) => !!(e.target as Element | null)?.closest?.('textarea, input');
        const stop = (e: Event) => { if (e.type === 'paste' || !inField(e)) e.preventDefault(); };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'PrintScreen' || (e.metaKey && e.shiftKey && ['3', '4', '5', 's', 'S'].includes(e.key))) { e.preventDefault(); end('screenshot'); return; }
            const mod = e.ctrlKey || e.metaKey;
            if (e.key === 'F12' || (mod && ['p', 's', 'u', 'c', 'x'].includes(e.key.toLowerCase()) && !inField(e)) || (mod && e.key.toLowerCase() === 'v') || (mod && e.shiftKey && ['i', 'j', 'c'].includes(e.key.toLowerCase()))) e.preventDefault();
        };
        const onUp = (e: KeyboardEvent) => { if (e.key === 'PrintScreen') end('screenshot'); };
        const onPop = () => end('left');
        history.pushState({ mkExam: 1 }, '');
        document.addEventListener('visibilitychange', onVis);
        window.addEventListener('pagehide', onHide);
        window.addEventListener('blur', onBlur);
        window.addEventListener('focus', onFocus);
        document.addEventListener('fullscreenchange', onFull);
        window.addEventListener('popstate', onPop);
        ['contextmenu', 'copy', 'cut', 'paste', 'dragstart', 'selectstart'].forEach(t => document.addEventListener(t, stop));
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('keyup', onUp, true);
        document.documentElement.classList.add('mk-exam-on');
        return () => {
            document.removeEventListener('visibilitychange', onVis);
            window.removeEventListener('pagehide', onHide);
            window.removeEventListener('blur', onBlur);
            window.removeEventListener('focus', onFocus);
            document.removeEventListener('fullscreenchange', onFull);
            window.removeEventListener('popstate', onPop);
            ['contextmenu', 'copy', 'cut', 'paste', 'dragstart', 'selectstart'].forEach(t => document.removeEventListener(t, stop));
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('keyup', onUp, true);
            document.documentElement.classList.remove('mk-exam-on');
            clearTimeout(blurT);
            /* Navigating away inside the site counts as leaving too. */
            if (!ended.current) end('left');
        };
    }, [end]);

    const set = (id: string, v: string) => { dirty.current = true; setAns(a => ({ ...a, [id]: v })); };
    const q = qs[i];
    const done = qs.filter(z => (ans[z.id] || '').trim()).length;
    const mm = Math.max(0, Math.floor(left / 60000)), ss = Math.max(0, Math.floor(left / 1000) % 60);
    const hh = Math.floor(mm / 60);
    const clock = hh ? `${hh}:${String(mm % 60).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    const mark = useMemo(() => {
        const s = `${att.name} · ${att.email} · ${att.code}`.replace(/[<&>"]/g, '');
        const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='220'><text x='0' y='120' transform='rotate(-22 210 110)' fill='rgba(128,128,128,0.16)' font-family='system-ui,sans-serif' font-size='15'>${s}</text></svg>`;
        return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
    }, [att]);

    return createPortal(<div className="mk-run" dir="rtl">
        <header className="mk-run-top">
            <div className={`mk-run-clock${left < 5 * 60000 ? ' is-low' : ''}`} aria-live="off"><span>{x('left')}</span><b dir="ltr">{clock}</b></div>
            <button type="button" className="mk-run-count" onClick={() => setGrid(g => !g)} aria-expanded={grid}>{x('answered', { n: done, t: qs.length })}</button>
            <span className={`mk-run-save is-${save}`}>{save === 'saving' ? x('saving') : save === 'saved' ? x('saved') : save === 'off' ? x('offline') : ''}</span>
        </header>
        <div className="mk-run-bar"><i style={{ width: `${((i + 1) / qs.length) * 100}%` }} /></div>
        {grid && <nav className="mk-run-grid" aria-label="questions">
            {qs.map((z, n) => <button key={z.id} type="button" className={`${n === i ? 'is-cur' : ''} ${(ans[z.id] || '').trim() ? 'is-ans' : ''}`} onClick={() => { setI(n); setGrid(false); }}>{n + 1}</button>)}
        </nav>}
        <main className="mk-run-main">
            <div className="mk-run-card" key={q.id}>
                <p className="mk-run-kind">{x(q.type)} <span>· {q.marks} {x('marks')}</span></p>
                <div className="mk-run-q" dir="ltr"><span className="mk-run-n">{i + 1}</span><p>{q.text}</p></div>
                {q.type === 'mcq' && <div className="mk-run-opts" dir="ltr" role="radiogroup">
                    {(q.options || []).map((o, n) => <button key={o.id} type="button" role="radio" aria-checked={ans[q.id] === o.id} className={ans[q.id] === o.id ? 'is-on' : ''} onClick={() => set(q.id, o.id)}>
                        <span className="mk-run-l">{String.fromCharCode(97 + n)}</span><span>{o.text}</span>
                    </button>)}
                </div>}
                {q.type === 'complete' && <input className="mk-run-in" dir="auto" value={ans[q.id] || ''} onChange={e => set(q.id, e.target.value)} placeholder={x('typeHere')} maxLength={300} autoComplete="off" spellCheck={false} />}
                {(q.type === 'define' || q.type === 'reason') && <textarea className="mk-run-in mk-run-ta" dir="auto" value={ans[q.id] || ''} onChange={e => set(q.id, e.target.value)} placeholder={x('typeHere')} maxLength={4000} rows={6} autoComplete="off" spellCheck={false} />}
            </div>
        </main>
        <footer className="mk-run-foot">
            <button type="button" className="mk-btn mk-btn-add" onClick={() => setI(n => Math.max(0, n - 1))} disabled={i === 0}>{x('prev')}</button>
            {i < qs.length - 1
                ? <button type="button" className="mk-btn mk-btn-note" onClick={() => setI(n => Math.min(qs.length - 1, n + 1))}>{x('next')}</button>
                : <button type="button" className="mk-btn mk-btn-note" onClick={() => setConfirm(true)}>{x('finish')}</button>}
        </footer>
        {i < qs.length - 1 && <button type="button" className="mk-run-submit" onClick={() => setConfirm(true)}>{x('finish')}</button>}
        {confirm && <div className="mk-run-modal" role="dialog" aria-modal="true">
            <div>
                <h2>{x('sure')}</h2>
                <p>{qs.length - done ? x('sureLeft', { n: qs.length - done }) : x('sureAll')}</p>
                <div className="mk-run-modal-b">
                    <button type="button" className="mk-btn mk-btn-note" onClick={() => end('submit')}>{x('yes')}</button>
                    <button type="button" className="mk-btn mk-btn-add" onClick={() => setConfirm(false)}>{x('back')}</button>
                </div>
            </div>
        </div>}
        <div className="mk-run-wm" style={{ backgroundImage: mark }} aria-hidden="true" />
        <div className="mk-run-id" aria-hidden="true" dir="ltr">{att.name} · {att.code}</div>
    </div>, document.body);
}

/* ---------------- /owner/exam/:slug ---------------- */
type Att = { id: string; name: string; email: string; status: string; started_at: string; submitted_at: string | null; end_reason: string | null; score: number | null; max_score: number | null; qids: string[]; answers: Record<string, string>; overrides: Record<string, number>; detail: Record<string, { got: number; max: number; points?: number[]; auto?: number }> | null };
export function ExamAdmin() {
    const { slug = '' } = useParams();
    const { x, lang } = useT();
    const [data, setData] = useState<{ exam: any; attempts: Att[] } | null>(null);
    const [err, setErr] = useState('');
    const [open, setOpen] = useState<string | null>(null);
    const [showKey, setShowKey] = useState(false);
    const load = useCallback(() => { api('GET', `?slug=${encodeURIComponent(slug)}&admin=1`).then(setData).catch(e => setErr(e.status === 403 ? 'owner' : 'net')); }, [slug]);
    useEffect(load, [load]);
    if (err) return <p className="mk-empty">{err === 'owner' ? 'Owner only.' : x('err')}</p>;
    if (!data) return <p className="mk-empty">{x('loading')}</p>;
    const byId = new Map<string, any>((data.exam.questions || []).map((q: any) => [q.id, q]));
    const done = data.attempts.filter(a => a.status === 'submitted');
    const avg = done.length ? Math.round((done.reduce((s, a) => s + (a.score || 0), 0) / done.length) * 10) / 10 : 0;
    const ar = lang !== 'en';
    const why: Record<string, string> = { submit: ar ? 'سلّم' : 'submitted', timeout: ar ? 'الوقت' : 'time', left: ar ? 'خرج' : 'left', fullscreen: ar ? 'شاشة كاملة' : 'full screen', screenshot: ar ? 'سكرين' : 'screenshot', reload: ar ? 'فتح تاني' : 'reopened' };
    const override = async (att: Att, qid: string, v: string) => {
        const j = await api('POST', '', { a: 'override', slug, attempt: att.id, qid, marks: v === '' ? null : Number(v) });
        if (j.attempt) setData(d => d && { ...d, attempts: d.attempts.map(a => a.id === att.id ? j.attempt : a) });
    };
    const reset = async (att: Att) => { await api('POST', '', { a: 'reset', slug, attempt: att.id }); load(); };
    const csv = () => {
        const rows = [['name', 'email', 'score', 'max', 'status', 'reason', 'started', 'submitted']].concat(data.attempts.map(a => [a.name, a.email, String(a.score ?? ''), String(a.max_score ?? ''), a.status, a.end_reason || '', a.started_at, a.submitted_at || '']));
        const blob = new Blob(['\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
        const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = `${slug}-results.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    };
    return <section className="mk-exam-admin">
        <h1>{data.exam.title}</h1>
        <div className="mk-exam-stats">
            <div><b>{data.attempts.length}</b><span>{ar ? 'دخلوا' : 'started'}</span></div>
            <div><b>{done.length}</b><span>{ar ? 'سلّموا' : 'submitted'}</span></div>
            <div><b dir="ltr">{avg} / {data.exam.max}</b><span>{ar ? 'المتوسط' : 'average'}</span></div>
        </div>
        <div className="mk-exam-actions">
            <button type="button" className="mk-btn mk-btn-note" onClick={csv}>{ar ? 'تنزيل النتائج (CSV)' : 'Download results (CSV)'}</button>
            <button type="button" className="mk-btn mk-btn-add" onClick={load}>{ar ? 'تحديث' : 'Refresh'}</button>
            <button type="button" className="mk-btn mk-btn-add" onClick={() => setShowKey(s => !s)}>{ar ? 'الأسئلة والإجابات' : 'Questions and key'}</button>
        </div>
        {showKey && <ol className="mk-exam-key" dir="ltr">
            {(data.exam.questions || []).map((q: any) => <li key={q.id} className={q.flag ? 'is-flag' : ''}>
                <p><b>[{q.type}]</b> {q.text}</p>
                {q.type === 'mcq' ? <p>✓ {(q.options.find((o: any) => o.id === q.answer) || {}).text}</p> : <p>✓ {q.model}</p>}
                {q.flag && <p className="mk-err">{q.flag}</p>}
            </li>)}
        </ol>}
        <div className="mk-exam-table">
            {data.attempts.map(a => <div key={a.id} className="mk-exam-row">
                <button type="button" className="mk-exam-row-h" onClick={() => setOpen(o => o === a.id ? null : a.id)}>
                    <span><b>{a.name}</b><small dir="ltr">{a.email}</small></span>
                    <span dir="ltr" className="mk-exam-row-s">{a.status === 'active' ? '…' : `${a.score} / ${a.max_score}`}</span>
                    <span className={`mk-exam-why is-${a.end_reason || 'active'}`}>{a.status === 'active' ? (ar ? 'بيحل' : 'in progress') : why[a.end_reason || 'submit']}</span>
                </button>
                {open === a.id && <div className="mk-exam-row-b">
                    {(a.qids || []).filter(id => byId.get(id) && byId.get(id).type !== 'mcq').map(id => {
                        const q = byId.get(id); const dt = a.detail?.[id];
                        return <div key={id} className="mk-exam-ans" dir="ltr">
                            <p className="mk-exam-ans-q">{q.text}</p>
                            <p className="mk-exam-ans-a">{a.answers?.[id] || '—'}</p>
                            {q.points && <p className="mk-exam-ans-p">{q.points.map((p: any, n: number) => <span key={n} className={dt?.points?.includes(n) ? 'is-hit' : ''}>{p.text}</span>)}</p>}
                            <label className="mk-exam-ans-m">{ar ? 'الدرجة' : 'Mark'} <input type="number" min={0} max={q.marks} step={0.5} defaultValue={a.overrides?.[id] ?? dt?.got ?? 0} onBlur={e => override(a, id, e.target.value)} /> / {q.marks}{dt?.auto !== undefined && <small> (auto {dt.auto})</small>}</label>
                        </div>;
                    })}
                    <p className="mk-exam-mcq">{ar ? 'الاختياري' : 'MCQ'}: <b dir="ltr">{(a.qids || []).filter(id => byId.get(id)?.type === 'mcq').reduce((s, id) => s + (a.detail?.[id]?.got || 0), 0)} / {(a.qids || []).filter(id => byId.get(id)?.type === 'mcq').length}</b></p>
                    <button type="button" className="mk-linkbtn mk-del" onClick={() => { if (window.confirm(ar ? 'تمسح محاولة الطالب ده وتسمح له يدخل تاني؟' : 'Delete this attempt and let the student sit again?')) reset(a); }}>{ar ? 'السماح بدخول تاني' : 'Allow another attempt'}</button>
                </div>}
            </div>)}
        </div>
    </section>;
}
