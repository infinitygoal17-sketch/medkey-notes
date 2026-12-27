/* Exam notices and browser notifications.

   ExamNotice: a small card at the bottom of the page while an exam is open, or when one
   opens within three days, with a link to it and a button that turns on notifications.
   NotifyButton: turns this device's notifications on or off (web push, /api/push).
   OwnerPush: the owner's panel to send a notification now and see how many devices get it. */
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, BellOff, BellRing, Clock, Send, X } from 'lucide-react';
import { useI18n } from './i18n';

const T = {
    ar: {
        live: 'امتحان شغال دلوقتي', soon: 'الامتحان الجاي', enter: 'ادخل', details: 'التفاصيل', close: 'إخفاء',
        on: 'الإشعارات شغالة', turnOn: 'نبّهني', turnOff: 'وقّف الإشعارات', turning: 'لحظة…',
        denied: 'الإشعارات مقفولة من المتصفح. افتحها من إعدادات الموقع.',
        ios: 'على الآيفون: دوس مشاركة ثم «إضافة إلى الشاشة الرئيسية»، وافتح ميدكي من الأيقونة، وبعدين فعّل الإشعارات.',
        unsupported: 'المتصفح ده مش بيدعم الإشعارات.', failed: 'مقدرناش نفعّل الإشعارات. جرّب تاني.',
        onHint: 'هيوصلك إشعار لما امتحان يقرّب يبدأ ولما يبدأ.',
        pTitle: 'الإشعارات', pSub: 'ابعت إشعار يوصل على موبايلات وأجهزة الطلبة اللي فعّلوه، حتى لو الموقع مقفول.',
        devices: 'جهاز مفعّل', perYear: 'سنة {y}: {n}', allYears: 'كل السنين: {n}',
        auto: 'تلقائي: إشعار قبل الامتحان بساعة وإشعار لحظة ما يبدأ، لو المؤقّت متظبط.',
        exNow: 'ابعت: الامتحان بدأ', exSoon: 'ابعت: تذكير قبل البداية',
        custom: 'رسالة من عندك', fTitle: 'العنوان', fTitlePh: 'مثلاً: نزل تعديل جديد في الفارما',
        fBody: 'الرسالة', fBodyPh: 'سطر أو اتنين', fYear: 'مين يوصله', everyone: 'الكل', yearN: 'سنة {y}',
        fLink: 'يفتح على', linkHome: 'الرئيسية', linkExams: 'الامتحانات',
        send: 'ابعت', sending: 'بنبعت…', sentOk: 'اتبعت لـ {n} جهاز.', sentSome: 'اتبعت لـ {n} جهاز، و{f} ماوصلش.',
        noKeys: 'مفاتيح الإشعارات مش متظبطة على السيرفر لسه.', err: 'حصلت مشكلة. جرّب تاني.', last: 'آخر إشعارات',
        sure: 'هيتبعت لكل الأجهزة المفعّلة دلوقتي. تمام؟',
    },
    en: {
        live: 'Exam open now', soon: 'Next exam', enter: 'Go in', details: 'Details', close: 'Hide',
        on: 'Notifications on', turnOn: 'Notify me', turnOff: 'Turn off notifications', turning: 'One moment…',
        denied: 'Notifications are blocked in your browser. Allow them in the site settings.',
        ios: 'On iPhone: tap Share, then "Add to Home Screen", open MedKey from the icon, then turn notifications on.',
        unsupported: 'This browser does not support notifications.', failed: 'Could not turn notifications on. Try again.',
        onHint: 'You will get a notification before an exam opens and when it opens.',
        pTitle: 'Notifications', pSub: 'Send a notification to every student device that turned them on, even with the site closed.',
        devices: 'devices on', perYear: 'Year {y}: {n}', allYears: 'All years: {n}',
        auto: 'Automatic: one an hour before an exam and one when it opens, once the timer is set up.',
        exNow: 'Send: exam is open', exSoon: 'Send: reminder before it opens',
        custom: 'Your own message', fTitle: 'Title', fTitlePh: 'e.g. New update in Pharma',
        fBody: 'Message', fBodyPh: 'A line or two', fYear: 'Who gets it', everyone: 'Everyone', yearN: 'Year {y}',
        fLink: 'Opens', linkHome: 'Home', linkExams: 'Exams',
        send: 'Send', sending: 'Sending…', sentOk: 'Sent to {n} devices.', sentSome: 'Sent to {n} devices; {f} did not get it.',
        noKeys: 'Notification keys are not set on the server yet.', err: 'Something went wrong. Try again.', last: 'Recent notifications',
        sure: 'This goes to every device that has notifications on. Send it?',
    },
};
type K = keyof typeof T.ar;
function useN() {
    const { lang } = useI18n();
    const x = (k: K, v?: Record<string, string | number>) => T[lang === 'en' ? 'en' : 'ar'][k].replace(/\{(\w+)\}/g, (_, n) => String(v?.[n] ?? ''));
    return { x, lang };
}
const titleIn = (t: string, lang: string) => { const p = t.split(' · '); return lang === 'en' ? (p[1] || p[0]) : p[0]; };
const whenIn = (iso: string, lang: string) => new Date(iso).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { weekday: 'long', hour: 'numeric', minute: '2-digit' });

/* ---------------- this device's notifications ---------------- */

export type PushState = 'unsupported' | 'ios' | 'denied' | 'off' | 'on';
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export async function pushState(): Promise<PushState> {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return isIos() && !standalone() ? 'ios' : 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return sub ? 'on' : 'off';
}
const b64 = (s: string) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
const readYear = () => { try { const n = Number(localStorage.getItem('medkey-year.v1')); return n >= 1 && n <= 5 ? n : null; } catch { return null; } };

export async function pushOn(lang: string): Promise<PushState> {
    const st = await pushState();
    if (st === 'unsupported' || st === 'ios' || st === 'denied') return st;
    if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'denied' : 'off';
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    const { key } = await fetch('/api/push', { cache: 'no-store' }).then(r => r.json());
    if (!key) throw new Error('no key');
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a: 'sub', sub: sub.toJSON(), lang, year: readYear() }) });
    if (!r.ok) throw new Error('save');
    return 'on';
}
export async function pushOff(): Promise<PushState> {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
        await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ a: 'unsub', endpoint: sub.endpoint }) }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
    }
    return 'off';
}

export function NotifyButton({ compact = false }: { compact?: boolean }) {
    const { x, lang } = useN();
    const [st, setSt] = useState<PushState | null>(null);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState('');
    useEffect(() => { pushState().then(setSt).catch(() => setSt('unsupported')); }, []);
    if (!st || st === 'unsupported') return null;
    const flip = async () => {
        setBusy(true); setMsg('');
        try {
            const next = st === 'on' ? await pushOff() : await pushOn(lang);
            setSt(next);
            if (next === 'denied') setMsg(x('denied'));
            else if (next === 'on') setMsg(x('onHint'));
        } catch { setMsg(x('failed')); }
        setBusy(false);
    };
    if (st === 'ios') return <p className="mk-ntf-help">{x('ios')}</p>;
    return <span className={`mk-ntf-wrap${compact ? ' is-compact' : ''}`}>
        <button type="button" className={`mk-ntf-btn${st === 'on' ? ' is-on' : ''}`} onClick={flip} disabled={busy || st === 'denied'}
            aria-pressed={st === 'on'} title={st === 'on' ? x('turnOff') : x('turnOn')}>
            {st === 'on' ? <BellRing size={17} aria-hidden="true" /> : st === 'denied' ? <BellOff size={17} aria-hidden="true" /> : <Bell size={17} aria-hidden="true" />}
            <span>{busy ? x('turning') : st === 'on' ? x('on') : x('turnOn')}</span>
        </button>
        {(msg || st === 'denied') && !compact && <small className="mk-ntf-help" role="status">{msg || x('denied')}</small>}
    </span>;
}

/* ---------------- the notice at the bottom of the page ---------------- */

type Ex = { slug: string; title: string; year?: number | null; duration_min: number; opens_at?: string | null; closes_at?: string | null; state: 'open' | 'soon' | 'closed' | 'hidden' };
const HIDE_KEY = 'medkey-notice-hidden.v1';

/* "Open now" means the exam opened recently or has a closing time still ahead. Exams with
   no closing time stay technically open for good; they stop counting as news after a day. */
function pick(list: Ex[], now: number, year: number | null): { e: Ex; live: boolean } | null {
    const mine = list.filter(e => !year || !e.year || e.year === year);
    const live = mine.find(e => e.state === 'open' && (e.closes_at ? Date.parse(e.closes_at) > now : !!e.opens_at && now - Date.parse(e.opens_at) < (e.duration_min * 60_000 + 24 * 3600_000)));
    if (live) return { e: live, live: true };
    const soon = mine.filter(e => e.state === 'soon' && e.opens_at && Date.parse(e.opens_at) - now < 3 * 24 * 3600_000)
        .sort((a, b) => Date.parse(a.opens_at!) - Date.parse(b.opens_at!))[0];
    return soon ? { e: soon, live: false } : null;
}

export function ExamNotice() {
    const { x, lang } = useN();
    const loc = useLocation();
    const [list, setList] = useState<Ex[] | null>(null);
    const [hidden, setHidden] = useState<string[]>(() => { try { return JSON.parse(sessionStorage.getItem(HIDE_KEY) || '[]'); } catch { return []; } });
    const [now, setNow] = useState(Date.now());
    const load = useCallback(() => {
        fetch('/api/exam', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => { if (j && Array.isArray(j.exams)) { setList(j.exams); setNow(Date.now()); } }).catch(() => {});
    }, []);
    useEffect(() => {
        load();
        /* Check again every few minutes, so a page left open notices the exam starting. */
        const id = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 4 * 60_000);
        return () => window.clearInterval(id);
    }, [load]);
    const off = /^\/(exam\/|owner)/.test(loc.pathname);
    const hit = list ? pick(list, now, readYear()) : null;
    if (off || !hit) return null;
    const key = `${hit.e.slug}:${hit.live ? 'live' : 'soon'}`;
    if (hidden.includes(key)) return null;
    const hide = () => { const h = [...hidden, key]; setHidden(h); try { sessionStorage.setItem(HIDE_KEY, JSON.stringify(h)); } catch { } };
    return <aside className={`mk-notice${hit.live ? ' is-live' : ''}`} role="status" aria-live="polite">
        <span className="mk-notice-ic" aria-hidden="true">{hit.live ? <i className="mk-notice-dot" /> : <Clock size={18} />}</span>
        <span className="mk-notice-tx">
            <small>{hit.live ? x('live') : x('soon')}</small>
            <b dir="auto">{titleIn(hit.e.title, lang)}</b>
            {!hit.live && hit.e.opens_at && <span>{whenIn(hit.e.opens_at, lang)}</span>}
        </span>
        <span className="mk-notice-acts">
            {!hit.live && <NotifyButton compact />}
            <Link className="mk-notice-go" to={`/exam/${hit.e.slug}`}>{hit.live ? x('enter') : x('details')}</Link>
            <button type="button" className="mk-notice-x" onClick={hide} aria-label={x('close')} title={x('close')}><X size={16} /></button>
        </span>
    </aside>;
}

/* ---------------- owner: send a notification ---------------- */

type Stats = { devices: number; byYear: Record<string, number>; log: { kind: string; ref: string | null; title: string; sent: number; failed: number; created_at: string }[]; ready: boolean };

export function OwnerPush({ token }: { token: () => Promise<string | null> }) {
    const { x, lang } = useN();
    const [exams, setExams] = useState<Ex[]>([]);
    useEffect(() => { fetch('/api/exam', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => { if (j && Array.isArray(j.exams)) setExams(j.exams); }).catch(() => {}); }, []);
    const [stats, setStats] = useState<Stats | null>(null);
    const [busy, setBusy] = useState('');
    const [msg, setMsg] = useState('');
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [year, setYear] = useState(0);
    const [url, setUrl] = useState('/');
    const call = useCallback(async (payload: Record<string, unknown>) => {
        const tok = await token();
        const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(payload) });
        const j = await r.json().catch(() => ({}));
        if (r.status === 503) throw new Error(x('noKeys'));
        if (!r.ok) throw new Error(x('err'));
        return j;
    }, [token, x]);
    const load = useCallback(() => { call({ a: 'stats' }).then(setStats).catch(() => setStats(null)); }, [call]);
    useEffect(load, [load]);
    const send = async (id: string, payload: Record<string, unknown>) => {
        if (!confirm(x('sure'))) return;
        setBusy(id); setMsg('');
        try {
            const r = await call(payload);
            setMsg(r.failed ? x('sentSome', { n: r.sent, f: r.failed }) : x('sentOk', { n: r.sent }));
            if (id === 'custom') { setTitle(''); setBody(''); }
            load();
        } catch (e) { setMsg((e as Error).message); }
        setBusy('');
    };
    const live = exams.filter(e => e.state !== 'closed');
    return <section className="mk-push" aria-labelledby="mk-push-h">
        <div className="mk-push-head">
            <span className="mk-push-ic" aria-hidden="true"><BellRing size={22} /></span>
            <div><h2 id="mk-push-h">{x('pTitle')}</h2><p>{x('pSub')}</p></div>
            <div className="mk-push-count"><b>{stats ? stats.devices : '—'}</b><small>{x('devices')}</small></div>
        </div>
        {stats && stats.devices > 0 && <p className="mk-push-years">
            {stats.byYear.all > 0 && <span>{x('allYears', { n: stats.byYear.all })}</span>}
            {[1, 2, 3, 4, 5].filter(y => stats.byYear[y] > 0).map(y => <span key={y}>{x('perYear', { y, n: stats.byYear[y] })}</span>)}
        </p>}
        {stats && !stats.ready && <p className="mk-err" role="alert">{x('noKeys')}</p>}
        {live.length > 0 && <div className="mk-push-exams">
            {live.map(e => <div key={e.slug} className="mk-push-exam">
                <b dir="auto">{titleIn(e.title, lang)}</b>
                <div>
                    <button type="button" className="mk-btn mk-btn-note" disabled={!!busy} onClick={() => send('o' + e.slug, { a: 'exam', slug: e.slug, kind: 'open' })}><Send size={16} aria-hidden="true" />{busy === 'o' + e.slug ? x('sending') : x('exNow')}</button>
                    <button type="button" className="mk-btn mk-btn-add" disabled={!!busy} onClick={() => send('s' + e.slug, { a: 'exam', slug: e.slug, kind: 'soon' })}><Clock size={16} aria-hidden="true" />{busy === 's' + e.slug ? x('sending') : x('exSoon')}</button>
                </div>
            </div>)}
        </div>}
        <p className="mk-hint">{x('auto')}</p>
        <form className="mk-push-form" onSubmit={e => { e.preventDefault(); if (title.trim()) send('custom', { a: 'send', title, body, url, year: year || null }); }}>
            <h3>{x('custom')}</h3>
            <label className="mk-fld"><span>{x('fTitle')}</span><input value={title} maxLength={80} onChange={e => setTitle(e.target.value)} placeholder={x('fTitlePh')} /></label>
            <label className="mk-fld"><span>{x('fBody')}</span><textarea rows={2} value={body} maxLength={240} onChange={e => setBody(e.target.value)} placeholder={x('fBodyPh')} /></label>
            <div className="mk-push-row">
                <div className="mk-fld"><span>{x('fYear')}</span>
                    <div className="mk-chips" role="radiogroup">{[0, 1, 2, 3, 4, 5].map(y => <button key={y} type="button" role="radio" aria-checked={year === y} className={`mk-chip${year === y ? ' is-on' : ''}`} onClick={() => setYear(y)}>{y ? x('yearN', { y }) : x('everyone')}</button>)}</div></div>
                <div className="mk-fld"><span>{x('fLink')}</span>
                    <div className="mk-chips" role="radiogroup">{[['/', x('linkHome')], ['/exam', x('linkExams')]].map(([u, l]) => <button key={u} type="button" role="radio" aria-checked={url === u} className={`mk-chip${url === u ? ' is-on' : ''}`} onClick={() => setUrl(u)}>{l}</button>)}</div></div>
            </div>
            <button type="submit" className="mk-btn mk-btn-note mk-push-send" disabled={!!busy || !title.trim()}><Send size={17} aria-hidden="true" />{busy === 'custom' ? x('sending') : x('send')}</button>
        </form>
        {msg && <p className="mk-msg" role="status">{msg}</p>}
        {stats && stats.log.length > 0 && <div className="mk-push-log"><h3>{x('last')}</h3><ul>{stats.log.map((l, i) => <li key={i}><span dir="auto">{titleIn(l.title, lang)}</span><small>{new Date(l.created_at).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {l.sent}</small></li>)}</ul></div>}
    </section>;
}
