import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Link, Route, Routes, useLocation, useNavigate, useNavigationType, useParams, useSearchParams, Navigate } from 'react-router-dom';
import { motion, MotionConfig, useScroll } from 'framer-motion';
import logo from './photos/logo.webp';
import logoSand from './photos/logo-sand.webp';
import logoPurple from './photos/logo-purple.webp';
import logoDark from './photos/logo-dark.webp';
import logoSandDark from './photos/logo-sand-dark.webp';
import logoWhitePurple from './photos/logo-white-purple.webp';
import { Book3D } from './components/book3d';
import { BookOpen, ClipboardCheck, Clock, MapPin, RefreshCw, Lock, Check, X, Navigation, UserRound, LayoutDashboard, LogOut } from 'lucide-react';
import { Arw, Flatline, LAST_KEY, MAPS_URL, ModIcon, SHOP_PIN, TG_GROUP, TG_TEAM, TelegramIcon, WhatsAppIcon, YEARS, YEAR_KEY, pad, subjectsLabel } from './ui';
import { Home } from './home';
import { YearPage } from './year';
import { Write } from './ink';
import { getSb, useSession, useCatalog, openAttachment, fmtSize, kindOf, itemsOf, type Mod, type FileRow, type Addition, type Subject } from './lib';
import { UpdatesList, KindBadge, ReasonBlock, QList } from './updates';
import { KIND_ORDER, KIND_LABEL, KindIcon, kindStyle } from './kinds';
import { Prose } from './prose';
import { ContentGuard } from './guard';
import { VisitBeacon } from './visit';
import { useBuildCheck } from './buildcheck';
import { useElastic } from './elastic';
const CubeWord = React.lazy(() => import('./components/cube-word'));
function CubeBand() {
    const [on, setOn] = useState(false);
    const [host, setHost] = useState<HTMLElement | null>(null);
    useEffect(() => {
        const go = () => setOn(true);
        const w = window as any;
        let id: any, t0: any;
        /* The cube field is decoration: start it after the page has loaded and the main thread is idle. */
        const arm = () => { t0 = setTimeout(() => { id = w.requestIdleCallback ? w.requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 900); }, 600); };
        if (document.readyState === 'complete') arm(); else window.addEventListener('load', arm, { once: true });
        return () => { window.removeEventListener('load', arm); clearTimeout(t0); w.cancelIdleCallback ? w.cancelIdleCallback(id) : clearTimeout(id); };
    }, []);
    return <div ref={setHost} className="mk-cubeband" aria-hidden="true">
        {on && host ? <React.Suspense fallback={null}><CubeWord host={host} /></React.Suspense> : null}
    </div>;
}
import { ExamNotice } from './notify';
import { LangProvider, useI18n, fmtDate } from './i18n';

type Ctx = { mods: Mod[]; files: FileRow[]; adds: Addition[]; subjects: Subject[]; loading: boolean; error: boolean; reload: () => void; email: string | null; ready: boolean; owner: boolean };


const THEME_V2 = 'medkey-theme.v2';
const THEME_LEGACY = 'medkey-theme.v1';
type Mode = 'light' | 'dark';
type Accent = 'teal' | 'sand' | 'purple';
/* Six palettes: the three accents, each in a light and a dark mode. */
const THEME_ID: Record<string, string> = {
    'light:teal': 'light', 'light:sand': 'sand', 'light:purple': 'purple',
    'dark:teal': 'dark', 'dark:sand': 'sanddark', 'dark:purple': 'purpledark',
};
/* Anyone whose browser still holds one of the five old theme names lands on the
   matching mode and accent instead of an unstyled page. */
const LEGACY_TO_CHOICE: Record<string, string> = {
    light: 'light:teal', sand: 'light:sand', purple: 'light:purple',
    dark: 'dark:teal', purpledark: 'dark:purple', sanddark: 'dark:sand',
};
const CHOICE_TO_LEGACY: Record<string, string> = Object.fromEntries(Object.entries(LEGACY_TO_CHOICE).map(([k, v]) => [v, k]));
const ACCENT_DOT: Record<Accent, string> = { teal: '#0a7b84', sand: '#c58f1c', purple: '#7c3aed' };

function readChoice(): { mode: Mode; accent: Accent } {
    const ok = (m: string, a: string) => (m === 'light' || m === 'dark') && (a === 'teal' || a === 'sand' || a === 'purple');
    try {
        const v2 = localStorage.getItem(THEME_V2);
        if (v2) { const [m, a] = v2.split(':'); if (ok(m, a)) return { mode: m as Mode, accent: a as Accent }; }
        const v1 = localStorage.getItem(THEME_LEGACY);
        if (v1) { const mapped = LEGACY_TO_CHOICE[v1]; if (mapped) { const [m, a] = mapped.split(':'); return { mode: m as Mode, accent: a as Accent }; } }
    } catch {}
    return { mode: 'light', accent: 'teal' };
}

function SunIcon({ size = 18 }: { size?: number }) {
    return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.4v2.2M12 19.4v2.2M2.4 12h2.2M19.4 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6" />
    </svg>;
}
function MoonIcon({ size = 18 }: { size?: number }) {
    return <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6a7.1 7.1 0 1 0 11 11Z" />
    </svg>;
}

const PANEL_W = 268;
function ThemeMenu() {
    const { d } = useI18n();
    const [choice, setChoice] = useState<{ mode: Mode; accent: Accent }>(readChoice);
    const [open, setOpen] = useState(false);
    const [shown, setShown] = useState(false);
    const btnRef = React.useRef<HTMLButtonElement>(null);
    const panelRef = React.useRef<HTMLDivElement>(null);
    const closeTimer = React.useRef<number | null>(null);
    const [pos, setPos] = useState({ top: 0, right: 0, ox: 0, oy: 0, caret: 22 });
    const id = `${choice.mode}:${choice.accent}`;
    useEffect(() => {
        const themeName = THEME_ID[id] || 'light';
        if (themeName === 'light') document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', themeName);
        try {
            localStorage.setItem(THEME_V2, id);
            localStorage.setItem(THEME_LEGACY, CHOICE_TO_LEGACY[id] || 'light');
        } catch {}
    }, [id]);
    /* One circular sweep from the button reveals the whole new palette at once,
       so the page does not fill in surface by surface. Falls back to a single
       frame swap where the browser has no view transitions or motion is reduced. */
    const applyChoice = (next: { mode: Mode; accent: Accent }) => {
        const nextId = `${next.mode}:${next.accent}`;
        const themeName = THEME_ID[nextId] || 'light';
        const root = document.documentElement;
        const write = () => {
            if (themeName === 'light') root.removeAttribute('data-theme');
            else root.setAttribute('data-theme', themeName);
            try {
                localStorage.setItem(THEME_V2, nextId);
                localStorage.setItem(THEME_LEGACY, CHOICE_TO_LEGACY[nextId] || 'light');
            } catch {}
        };
        const btn = btnRef.current;
        const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
        if (!btn || reduce || typeof doc.startViewTransition !== 'function') {
            root.classList.add('mk-theming');
            setChoice(next);
            write();
            requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('mk-theming')));
            return;
        }
        const r = btn.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const radius = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));
        root.style.setProperty('--mk-tx', `${Math.round(cx)}px`);
        root.style.setProperty('--mk-ty', `${Math.round(cy)}px`);
        root.style.setProperty('--mk-tr', `${Math.ceil(radius)}px`);
        root.classList.add('mk-theming');
        const done = () => {
            root.classList.remove('mk-theming');
            root.style.removeProperty('--mk-tx');
            root.style.removeProperty('--mk-ty');
            root.style.removeProperty('--mk-tr');
        };
        const t = doc.startViewTransition(() => {
            flushSync(() => setChoice(next));
            write();
        });
        t.finished.then(done, done);
    };
    const openPanel = () => {
        const r = btnRef.current?.getBoundingClientRect();
        if (r) {
            const width = Math.min(PANEL_W, window.innerWidth - 24);
            const right = Math.min(Math.max(12, window.innerWidth - r.right), window.innerWidth - width - 12);
            const cx = r.left + r.width / 2;
            setPos({ top: Math.round(r.bottom + 10), right: Math.round(right), ox: Math.round(width - (r.right - cx)), oy: -Math.round(r.height / 2 + 10), caret: Math.round(r.right - cx) });
        }
        if (closeTimer.current) { window.clearTimeout(closeTimer.current); closeTimer.current = null; }
        setOpen(true);
        requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    };
    const closedAt = React.useRef(0);
    const lastDownAt = React.useRef(0);
    const closePanel = (back = true) => {
        closedAt.current = Date.now();
        setShown(false);
        if (closeTimer.current) window.clearTimeout(closeTimer.current);
        closeTimer.current = window.setTimeout(() => {
            setOpen(false);
            closeTimer.current = null;
            if (back) btnRef.current?.focus({ preventScroll: true });
        }, 240);
    };
    /* A tap that dismisses the panel can finish after the panel is gone and land on
       whatever is underneath, most often the theme button itself, which used to pop
       the panel straight back open on a phone. Swallow that leftover click, but only
       when its press started before the panel closed, so a fresh tap still works. */
    useEffect(() => {
        const onDown = () => { lastDownAt.current = Date.now(); };
        const onClick = (e: MouseEvent) => {
            /* Only a click whose press started before the panel closed belongs to the
               dismissing tap; a fresh press, a keyboard activation or a click far later
               goes through untouched. */
            if (!closedAt.current || !lastDownAt.current) return;
            if (lastDownAt.current > closedAt.current) return;
            if (Date.now() - closedAt.current > 2500) return;
            e.stopPropagation();
            e.preventDefault();
        };
        document.addEventListener('pointerdown', onDown, true);
        document.addEventListener('click', onClick, true);
        return () => {
            document.removeEventListener('pointerdown', onDown, true);
            document.removeEventListener('click', onClick, true);
        };
    }, []);
    useEffect(() => {
        if (!open) return;
        const down = (e: Event) => {
            const t = e.target as Node;
            if (panelRef.current && !panelRef.current.contains(t) && !btnRef.current?.contains(t)) closePanel();
        };
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') closePanel(); };
        document.addEventListener('pointerdown', down, true);
        document.addEventListener('keydown', esc);
        const first = panelRef.current?.querySelector<HTMLElement>('button');
        first?.focus({ preventScroll: true });
        return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', esc); };
    }, [open]);
    useEffect(() => () => { if (closeTimer.current) window.clearTimeout(closeTimer.current); }, []);
    const accents: { id: Accent; label: string }[] = [
        { id: 'teal', label: d.accentTeal }, { id: 'sand', label: d.accentSand }, { id: 'purple', label: d.accentPurple },
    ];
    const isDark = choice.mode === 'dark';
    const accentLabel = accents.find(a => a.id === choice.accent)?.label || '';
    return <>
        <button ref={btnRef} type="button" className="mk-lang mk-theme-btn" aria-label={`${d.appearance}: ${isDark ? d.modeDark : d.modeLight}, ${accentLabel}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => {
            /* A dismissing tap can finish its click on this button after the panel
               is gone; ignore a click that arrives right after a close so the panel
               cannot pop straight back open on a phone. */
            if (Date.now() - closedAt.current < 400) return;
            if (open) closePanel(); else openPanel();
        }}>
            {isDark ? <MoonIcon /> : <SunIcon />}
        </button>
        {open && createPortal(<>
            <div className={`mk-panel-bg${shown ? ' is-open' : ''}`} aria-hidden="true" onPointerDown={() => closePanel()} />
            <div
            ref={panelRef}
            className={`mk-panel${shown ? ' is-open' : ''}`}
            role="dialog"
            aria-label={d.appearance}
            style={{ top: pos.top, right: pos.right, ['--ox' as string]: `${pos.ox}px`, ['--oy' as string]: `${pos.oy}px` } as React.CSSProperties}
        >
            <div className="mk-panel-top">
                <button type="button" className="mk-panel-mode" aria-label={`${d.mode}: ${isDark ? d.modeDark : d.modeLight}. ${isDark ? d.toLight : d.toDark}`} onClick={() => applyChoice({ ...choice, mode: isDark ? 'light' : 'dark' })}>
                    {isDark ? <MoonIcon size={20} /> : <SunIcon size={20} />}
                </button>
                <span className="mk-panel-mode-l">{isDark ? d.modeDark : d.modeLight}</span>
            </div>
            <div className="mk-panel-sep" />
            <div className="mk-panel-accs" role="radiogroup" aria-label={d.accentColor}>
                {accents.map(a => <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={choice.accent === a.id}
                    className={`mk-panel-acc${choice.accent === a.id ? ' is-on' : ''}`}
                    onClick={() => { applyChoice({ ...choice, accent: a.id }); closePanel(); }}
                >
                    <span className="mk-panel-dot" style={{ background: ACCENT_DOT[a.id] }} aria-hidden="true">{choice.accent === a.id ? '\u2713' : ''}</span>
                    <span className="mk-panel-l">{a.label}</span>
                </button>)}
            </div>
        </div></>, document.body)}
    </>;
}

function Bar({ crumbs, c }: { crumbs?: { to?: string; label: string }[]; c: Ctx }) {
    const { t, d, lang, setLang } = useI18n();
    const nav = useNavigate();
    const [stuck, setStuck] = useState(false);
    useEffect(() => {
        const on = () => setStuck(window.scrollY > 8);
        on();
        window.addEventListener('scroll', on, { passive: true });
        return () => window.removeEventListener('scroll', on);
    }, []);
    return <>
        <header className={`mk-bar${stuck ? ' is-stuck' : ''}`}>
            <Link to="/" className="mk-mark" aria-label="MedKey"><img className="mk-logo-c" src={logo} alt="MedKey" width="600" height="458" decoding="async" /><img className="mk-logo-s" src={logoSand} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /><img className="mk-logo-p" src={logoPurple} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /><img className="mk-logo-d" src={logoDark} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /><img className="mk-logo-sd" src={logoSandDark} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /><img className="mk-logo-wp" src={logoWhitePurple} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /></Link>
            <nav className="mk-bar-nav" aria-label={t('home')}>
                <Link to="/exam" className="mk-bar-link"><ClipboardCheck size={17} strokeWidth={1.8} aria-hidden="true" />{t('examBlock')}</Link>
                <Link to="/why-print" className="mk-bar-link"><BookOpen size={17} strokeWidth={1.8} aria-hidden="true" />{t('heroShop')}</Link>
            </nav>
            <div className="mk-bar-end">
                <Link to="/exam" className="mk-bar-ic" aria-label={t('examBlock')} title={t('examBlock')}><ClipboardCheck size={18} strokeWidth={1.8} aria-hidden="true" /></Link>
                <button type="button" className="mk-lang" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label={d.langLabel} lang={lang === 'ar' ? 'en' : 'ar'}>{d.otherLang}</button>
                <ThemeMenu />
                {c.email && <Link to="/me" className="mk-pill mk-pill-ghost mk-pill-ic" aria-label={t('myPage')}><UserRound size={17} strokeWidth={1.8} aria-hidden="true" /><span className="mk-pill-tx">{t('myPage')}</span></Link>}
                {c.owner && <Link to="/owner" className="mk-pill mk-pill-ghost mk-pill-ic" aria-label={t('dashboard')}><LayoutDashboard size={17} strokeWidth={1.8} aria-hidden="true" /><span className="mk-pill-tx">{t('dashboard')}</span></Link>}
                {c.email
                    ? <button type="button" className="mk-pill mk-pill-ghost mk-pill-ic" aria-label={t('signOut')} onClick={async () => { await (await getSb()).auth.signOut(); nav('/'); }}><LogOut size={17} strokeWidth={1.8} aria-hidden="true" /><span className="mk-pill-tx">{t('signOut')}</span></button>
                    : <Link to="/account" className="mk-pill mk-pill-on">{t('signIn')}</Link>}
            </div>
        </header>
        {crumbs && <nav className="mk-crumbs" aria-label="Breadcrumb">{crumbs.map((x, i) => x.to ? <Link key={i} to={x.to}>{x.label}</Link> : <b key={i} aria-current="page">{x.label}</b>)}</nav>}
    </>;
}

function Badge({ level }: { level: number }) {
    const { d } = useI18n();
    if (!level) return null;
    return <span className={`mk-imp mk-imp-${level}`}><i>{[0, 1, 2].map(k => <u key={k} className={k < level ? 'on' : ''} />)}</i>{d.imp[level]}</span>;
}

function Gate({ next }: { next: string }) {
    const { t } = useI18n();
    return <div className="mk-gate">
        <span className="mk-gate-ic" aria-hidden="true"><Lock size={22} strokeWidth={1.8} /></span>
        <h2>{t('gateTitle')}</h2><p>{t('gateSub')}</p>
        <Link className="mk-btn mk-btn-note" to={`/account?next=${encodeURIComponent(next)}`}>{t('gateBtn')}<Arw size={17} /></Link>
    </div>;
}

function AdditionsPage({ m, c, sid }: { m: Mod; c: Ctx; sid?: string }) {
    const { t, d, lang } = useI18n();
    const subj = sid ? c.subjects.find(x => x.id === sid) : undefined;
    const items = c.adds.filter(a => a.year === m.year && a.module === m.slug && (sid ? a.subject_id === sid : !a.subject_id));
    const here = sid ? `/year/${m.year}/${m.slug}/subjects/${sid}` : `/year/${m.year}/${m.slug}/additions`;
    /* The newest change in this list, so a student who comes back knows at a glance
       whether anything moved since last time. */
    const latest = items.reduce((max, a) => Math.max(max, +new Date(a.updated_at || a.created_at)), 0);
    if (sid && !subj) return <p className="mk-empty">{c.loading ? t('loading') : t('notFoundSubject')}</p>;
    return <>
        <section className="mk-phead">
            <Write as="h1" speed={1.3}>{subj ? subj.name : t('generalSubject')}</Write>
            <p><span dir="auto">{m.name}</span>{items.length > 0 && <time dateTime={new Date(latest).toISOString()}>{t('updatedOn', { d: fmtDate(new Date(latest).toISOString(), lang) })}</time>}</p>
            {!subj && <p>{t('generalSubjectSub')}</p>}
        </section>
        {!c.ready ? <p className="mk-empty">{t('loading')}</p> : !c.email ? <Gate next={here} /> :
            items.length === 0 ? <p className="mk-empty"><Flatline />{t('noneYet')}</p> :
            <UpdatesList items={items} />}
        <p className="mk-back"><Link to={`/year/${m.year}/${m.slug}`}><span className="mk-arw" />{t('backTo', { name: m.name })}</Link></p>
    </>;
}

function AdditionPage({ m, c, id }: { m: Mod; c: Ctx; id: string }) {
    const { t, lang } = useI18n();
    const a = c.adds.find(x => x.id === id);
    const here = `/year/${m.year}/${m.slug}/additions/${id}`;
    if (!c.ready) return <p className="mk-empty">{t('loading')}</p>;
    if (!c.email) return <Gate next={here} />;
    if (!a) return <p className="mk-empty">{c.loading ? t('loading') : t('notFoundAdd')}</p>;
    const items = itemsOf(a);
    const reason = (a.reason ?? '').trim();
    return <article className="mk-article">
        <p className="mk-kick">{m.name} · {t('addTitle')}</p>
        <h1>{a.title}</h1>
        <div className="mk-art-meta"><KindBadge kind={kindOf(a)} /><Badge level={a.importance} /><small>{fmtDate(a.created_at, lang)}</small></div>
        {kindOf(a) === 'questions' ? <><QList items={items} /><ReasonBlock text={reason} /></> : <ReasonBlock text={reason} />}
        {a.file_path && <button type="button" className="mk-btn mk-btn-note mk-attach" onClick={() => openAttachment(a.file_path!)}>
            {t('openFile')}{a.file_name ? ` · ${a.file_name}` : ''}{a.file_size ? ` · ${fmtSize(a.file_size)}` : ''}
        </button>}
        {a.body_html ? <Prose html={a.body_html} /> : (!a.file_path && !items.length && !reason) && <p className="mk-empty">{t('noContent')}</p>}
        <p className="mk-back"><Link to={a.subject_id ? `/year/${m.year}/${m.slug}/subjects/${a.subject_id}` : `/year/${m.year}/${m.slug}/additions`}><span className="mk-arw" />{t('allAdditions')}</Link></p>
    </article>;
}

function ModulePage({ m, c }: { m: Mod; c: Ctx }) {
    const { t, d, lang } = useI18n();
    const sib = c.mods.filter(o => o.year === m.year);
    const i = sib.indexOf(m);
    const subs = c.subjects.filter(x => x.year === m.year && x.module === m.slug);
    useEffect(() => {
        try { localStorage.setItem(LAST_KEY, JSON.stringify({ y: m.year, s: m.slug })); localStorage.setItem(YEAR_KEY, String(m.year)); } catch { /* private mode */ }
    }, [m.year, m.slug]);
    return <>
        <section className="mk-mhero">
            <div className="mk-mhero-vis">
                <Book3D className="mk-book-lg" title={<span dir="auto">{m.name}</span>} meta={t('yearTitle', { y: d.yearName[m.year] })} spine={<b className="mk-sp-n">{m.year}</b>} />
            </div>
            <div className="mk-mhero-tx">
                <p className="mk-kick">{t('moduleKicker', { y: d.yearName[m.year], n: pad(i + 1) })}</p>
                <h1 dir="auto">{m.name}</h1>
                <nav className="mk-acts" aria-label={m.name}>
                    <MotionLink to={`/year/${m.year}/${m.slug}/note`} className="mk-act mk-act-main" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
                        <span className="mk-act-ic" aria-hidden="true"><BookOpen size={22} strokeWidth={1.7} /></span>
                        <span className="mk-act-tx"><b>{t('noteTitle')}</b><small>{t('noteTileSub')}</small></span>
                        <Arw size={20} />
                    </MotionLink>
                    <MotionLink to={`/year/${m.year}/${m.slug}/subjects`} className="mk-act" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
                        <span className="mk-act-ic" aria-hidden="true"><RefreshCw size={21} strokeWidth={1.7} /></span>
                        <span className="mk-act-tx"><b>{t('subjectsTitle')}</b><small>{subs.length ? <>{subjectsLabel(lang, t, subs.length)}: <span dir="auto">{subs.slice(0, 4).map(x => x.name).join('، ')}</span></> : t('subjectsSub')}</small></span>
                        <Arw size={20} />
                    </MotionLink>
                </nav>
            </div>
        </section>
        {sib.length > 1 && <>
            <p className="mk-label">{t('otherModules', { y: d.yearName[m.year] })}</p>
            <div className="mk-others">{sib.filter(o => o !== m).map(o => <Link key={o.id} to={`/year/${o.year}/${o.slug}`}><ModIcon name={o.name} size={17} /><span dir="auto">{o.name}</span></Link>)}</div>
        </>}
    </>;
}

function SubjectsPage({ m, c }: { m: Mod; c: Ctx }) {
    const { t } = useI18n();
    const adds = c.adds.filter(a => a.year === m.year && a.module === m.slug);
    const subs = c.subjects.filter(x => x.year === m.year && x.module === m.slug);
    const general = adds.filter(a => !a.subject_id).length;
    const count = (id: string | null) => adds.filter(a => (a.subject_id ?? null) === id).length;
    return <>
        <section className="mk-phead">
            <Write as="h1" speed={1.3}>{t('subjectsTitle')}</Write>
            <p dir="auto">{m.name}</p>
        </section>
        <div className="mk-subjs">
            {subs.length === 0 && general === 0 && <p className="mk-empty"><Flatline />{t('noSubjects')}</p>}
            {subs.map((x, k) => <MotionLink key={x.id} to={`/year/${m.year}/${m.slug}/subjects/${x.id}`} className="mk-subj" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 + k * 0.05, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
                <span className="mk-subj-n">{pad(k + 1)}</span>
                <span className="mk-subj-t" dir="auto">{x.name}<small>{c.email ? t('countAdds', { n: count(x.id) }) : <><Lock size={13} strokeWidth={2} aria-hidden="true" />{t('signInToOpen')}</>}</small></span>
                <span className="mk-subj-go" aria-hidden="true"><Arw size={18} /></span>
            </MotionLink>)}
            {general > 0 && <MotionLink to={`/year/${m.year}/${m.slug}/additions`} className="mk-subj mk-subj-gen" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
                <span className="mk-subj-n">·</span>
                <span className="mk-subj-t">{t('generalSubject')}<small>{c.email ? t('countAdds', { n: general }) : <><Lock size={13} strokeWidth={2} aria-hidden="true" />{t('signInToOpen')}</>}</small></span>
                <span className="mk-subj-go" aria-hidden="true"><Arw size={18} /></span>
            </MotionLink>}
        </div>
        <p className="mk-back"><Link to={`/year/${m.year}/${m.slug}`}><span className="mk-arw" />{t('backTo', { name: m.name })}</Link></p>
    </>;
}

function Account({ c }: { c: Ctx }) {
    const { t } = useI18n();
    const [params] = useSearchParams();
    const next = params.get('next') || '/';
    const nav = useNavigate();
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    useEffect(() => { if (c.ready && c.email) nav(next, { replace: true }); }, [c.ready, c.email]);
    const go = async () => {
        setBusy(true); setErr('');
        const r = await (await getSb()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + next, queryParams: { prompt: 'select_account' } } });
        if (r.error) { setErr(r.error.message); setBusy(false); }
    };
    return <section className="mk-auth mk-auth-v5">
        <span className="mk-auth-ic" aria-hidden="true"><Lock size={22} strokeWidth={1.8} /></span>
        <h1>{t('signInTitle')}</h1>
        <p className="mk-auth-s">{t('signInSub')}</p>
        <button type="button" className="mk-google" onClick={go} disabled={busy}>
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.6z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
            <span>{busy ? t('openingGoogle') : t('continueGoogle')}</span>
        </button>
        {err && <p className="mk-err" role="alert">{err}</p>}
        <CubeBand />
    </section>;
}

const mapsEmbed = (hl: string) => `https://www.google.com/maps?q=${encodeURIComponent(SHOP_PIN)}&hl=${hl}&z=16&output=embed`;

function LazyMap() {
    const { t, lang } = useI18n();
    const mapRef = useRef<HTMLDivElement>(null);
    const [showMap, setShowMap] = useState(false);
    useEffect(() => {
        const el = mapRef.current; if (!el || showMap) return;
        if (!('IntersectionObserver' in window)) { setShowMap(true); return; }
        const io = new IntersectionObserver(en => { if (en.some(x => x.isIntersecting)) { setShowMap(true); io.disconnect(); } }, { rootMargin: '400px' });
        io.observe(el);
        return () => io.disconnect();
    }, [showMap]);
    return <div className="mk-map" ref={mapRef}>
        {showMap && <iframe title={t('openMaps')} src={mapsEmbed(lang)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />}
    </div>;
}

function ShopSection() {
    const { t } = useI18n();
    return <>
        <p className="mk-why-get">{t('whyGet')}</p>
        <a className="mk-shop" href={MAPS_URL} target="_blank" rel="noreferrer" aria-label={t('openMaps')}>
            <span className="mk-shop-ic" aria-hidden="true"><MapPin size={22} strokeWidth={1.7} /></span>
            <b>{t('bookshopName')}</b>
            <span>{t('bookshopAddr')}</span>
            <small>{t('openMaps')}<Navigation size={14} strokeWidth={1.9} aria-hidden="true" /></small>
        </a>
        <LazyMap />
    </>;
}

function NotePage({ m }: { m: Mod }) {
    const { t, d } = useI18n();
    return <div className="mk-note">
        <div className="mk-note-book">
            <Book3D className="mk-book-lg" title={<span dir="auto">{m.name}</span>} meta={t('yearTitle', { y: d.yearName[m.year] })} spine={<b className="mk-sp-n">{m.year}</b>} />
        </div>
        <article className="mk-article mk-why">
            <p className="mk-kick" dir="auto">{m.name}</p>
            <h1>{t('noteTitle')}</h1>
            <p>{t('printOnlyMsg')}</p>
            <ShopSection />
            <p className="mk-why-more"><Link to="/why-print">{t('whyLinkLong')}</Link></p>
        </article>
    </div>;
}

function RightsPage() {
    const { t, d } = useI18n();
    return <article className="mk-article mk-why mk-rights">
        <h1>{t('rightsTitle')}</h1>
        <p>{t('rightsIntro')}</p>
        <h2>{t('rightsOwnSiteH')}</h2>
        <p>{t('rightsOwnSite')}</p>
        <h2>{t('rightsOwnBookH')}</h2>
        <p>{t('rightsOwnBook')}</p>
        <h2>{t('rightsAllowedH')}</h2>
        <ul className="mk-ok">{d.rightsAllowed.map(x => <li key={x}><Check size={16} strokeWidth={2.2} aria-hidden="true" />{x}</li>)}</ul>
        <h2>{t('rightsForbiddenH')}</h2>
        <ul className="mk-no">{d.rightsForbidden.map(x => <li key={x}><X size={16} strokeWidth={2.2} aria-hidden="true" />{x}</li>)}</ul>
        <h2>{t('rightsPrintH')}</h2>
        <p>{t('rightsPrint')}</p>
        <h2>{t('rightsPermH')}</h2>
        <p>{t('rightsPerm')} <a className="mk-why-link" href="https://t.me/Medkey_team" target="_blank" rel="noreferrer"><span dir="ltr">@Medkey_team</span></a></p>
        <h2>{t('rightsEnforceH')}</h2>
        <p>{t('rightsEnforce')}</p>
        <p className="mk-rights-upd">{t('rightsUpdated')}</p>
    </article>;
}

function WhyPrint() {
    const { t } = useI18n();
    return <article className="mk-article mk-why">
        <h1>{t('whyTitle')}</h1>
        <p>{t('whyP1')}</p>
        <p>{t('whyP2')}</p>
        <ShopSection />
    </article>;
}

const MotionLink = motion(Link);


/* Shine sweep on primary buttons: start on pointer enter or press, let it finish on its own. */
function useShine() {
    useEffect(() => {
        const start = (e: Event) => {
            const el = (e.target as Element | null)?.closest?.('.mk-btn-note') as HTMLElement | null;
            if (!el || el.classList.contains('is-shine')) return;
            el.classList.add('is-shine');
            const done = () => { el.classList.remove('is-shine'); el.removeEventListener('animationend', done); };
            el.addEventListener('animationend', done);
            window.setTimeout(done, 1200);
        };
        document.addEventListener('pointerover', start);
        document.addEventListener('pointerdown', start);
        return () => { document.removeEventListener('pointerover', start); document.removeEventListener('pointerdown', start); };
    }, []);
}

/* Every new page opens at its top; the back button still returns you where you were. */
function ScrollReset() {
    const loc = useLocation();
    const nav = useNavigationType();
    const saved = useRef(new Map<string, number>());
    useEffect(() => {
        const key = loc.key;
        const save = () => saved.current.set(key, window.scrollY);
        save();
        window.addEventListener('scroll', save, { passive: true });
        return () => { save(); window.removeEventListener('scroll', save); };
    }, [loc.key]);
    useLayoutEffect(() => {
        if (nav !== 'POP') { window.scrollTo(0, 0); return; }
        const y = saved.current.get(loc.key);
        if (!y) return;
        const back = () => { if (Math.abs(window.scrollY - y) > 4) window.scrollTo(0, y); };
        const t1 = window.setTimeout(back, 60);
        const t2 = window.setTimeout(back, 280);
        return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
    }, [loc.key, nav]);
    return null;
}

function ScrollProgress() {
    const { scrollYProgress } = useScroll();
    return <motion.div className="mk-progress" style={{ scaleX: scrollYProgress }} aria-hidden="true" />;
}

function BackTop() {
    const { t } = useI18n();
    const [show, setShow] = useState(false);
    useEffect(() => {
        const on = () => setShow(window.scrollY > 240);
        on();
        window.addEventListener('scroll', on, { passive: true });
        return () => window.removeEventListener('scroll', on);
    }, []);
    return <motion.button type="button" className="mk-top" aria-label={t('toTop')} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} initial={false} animate={{ opacity: show ? 1 : 0, scale: show ? 1 : 0.6 }} style={{ pointerEvents: show ? 'auto' : 'none' }}>
        <svg viewBox="0 0 60 20" aria-hidden="true"><path d="M0 10 H16 L22 10 L27 3 L32 17 L37 10 H60" fill="none" /></svg>
    </motion.button>;
}
const Owner = React.lazy(() => import('./owner').then(m => ({ default: m.Owner })));
const ExamHub = React.lazy(() => import('./exam').then(m => ({ default: m.ExamHub })));
const ExamPage = React.lazy(() => import('./exam').then(m => ({ default: m.ExamPage })));
const StudentHome = React.lazy(() => import('./exam').then(m => ({ default: m.StudentHome })));
const ExamAdmin = React.lazy(() => import('./exam').then(m => ({ default: m.ExamAdmin })));
const StudentsAdmin = React.lazy(() => import('./students').then(m => ({ default: m.StudentsAdmin })));
const StudentPage = React.lazy(() => import('./students').then(m => ({ default: m.StudentPage })));

function ModuleRoute({ c, bar, view }: { c: Ctx; bar: (x?: { to?: string; label: string }[]) => React.ReactNode; view?: 'list' | 'item' | 'subject' | 'note' | 'subjects' }) {
    const { t, d } = useI18n();
    const { y, slug, id, sid } = useParams();
    const m = c.mods.find(o => String(o.year) === y && o.slug === slug);
    if (!m) return <>{bar([{ to: '/', label: t('crumbHome') }])}<p className={c.loading ? 'mk-empty mk-hold' : 'mk-empty'}>{c.loading ? t('loading') : t('notFoundModule')}</p></>;
    const crumbs = [{ to: '/', label: t('crumbHome') }, { to: `/year/${m.year}`, label: t('yearTitle', { y: d.yearName[m.year] }) }, view ? { to: `/year/${m.year}/${m.slug}`, label: m.name } : { label: m.name }];
    if (view === 'note') crumbs.push({ label: t('noteTitle') });
    if (view === 'subjects') crumbs.push({ label: t('subjectsTitle') });
    if (view === 'list') crumbs.push({ label: t('generalSubject') });
    if (view === 'subject') crumbs.push({ label: c.subjects.find(x => x.id === sid)?.name ?? t('subjectsTitle') });
    if (view === 'item') crumbs.push({ to: `/year/${m.year}/${m.slug}/additions`, label: t('additions') } as any, { label: t('read') });
    return <>{bar(crumbs)}{view === 'note' ? <NotePage m={m} /> : view === 'subjects' ? <SubjectsPage m={m} c={c} /> : view === 'list' ? <AdditionsPage m={m} c={c} /> : view === 'subject' ? <AdditionsPage m={m} c={c} sid={sid} /> : view === 'item' ? <AdditionPage m={m} c={c} id={id!} /> : <ModulePage m={m} c={c} />}</>;
}

function Shell() {
    useShine();
    useBuildCheck();
    useElastic();
    const { t, d } = useI18n();
    const s = useSession();
    const cat = useCatalog(s.email);
    const c: Ctx = { ...cat, ...s };
    const bar = (crumbs?: { to?: string; label: string }[]) => <Bar crumbs={crumbs} c={c} />;
    const loc = useLocation();
    return <MotionConfig reducedMotion="user"><div className={`mk-root mk-v5 mk-v6${loc.pathname === '/' ? ' is-home' : /^\/year\/\d$/.test(loc.pathname) ? ' is-year' : ''}`}>
        <ScrollReset />
        <ScrollProgress />
        <BackTop />
        <motion.div key={loc.pathname} className={/^\/(year\/|$)/.test(loc.pathname) && !/\/(additions|subjects\/)/.test(loc.pathname) ? 'mk-page is-wide' : 'mk-page'} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}>
        {c.error && <p className="mk-empty mk-loaderr" role="alert">{t('loadErr')}{' '}<button type="button" className="mk-linkbtn" onClick={c.reload}>{t('retry')}</button></p>}
        <Routes>
            <Route path="/" element={<>{bar()}<Home mods={c.mods} loading={c.loading} /></>} />
            <Route path="/account" element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('account') }])}<Account c={c} /></>} />
            <Route path="/owner" element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('dashboard') }])}<React.Suspense fallback={<p className="mk-empty">{t('loading')}</p>}><Owner c={c} /></React.Suspense></>} />
            {YEARS.map(n => <Route key={n} path={`/year/${n}`} element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('yearTitle', { y: d.yearName[n] }) }])}<YearPage n={n} mods={c.mods} subjects={c.subjects} loading={c.loading} email={c.email} ready={c.ready} owner={c.owner} /></>} />)}
            <Route path="/exam" element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('examBlock') }])}<React.Suspense fallback={<p className="mk-empty">{t('loading')}</p>}><ExamHub owner={c.owner} email={c.email} ready={c.ready} /></React.Suspense></>} />
            <Route path="/me" element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('myPage') }])}<React.Suspense fallback={<p className="mk-empty">{t('loading')}</p>}><StudentHome email={c.email} ready={c.ready} /></React.Suspense></>} />
            <Route path="/exam/:slug" element={<>{bar([{ to: '/', label: t('crumbHome') }, { to: '/exam', label: t('examBlock') }, { label: t('examOne') }])}<React.Suspense fallback={<p className="mk-empty">{t('loading')}</p>}><ExamPage email={c.email} ready={c.ready} /></React.Suspense></>} />
            <Route path="/owner/exam/:slug" element={<>{bar([{ to: '/', label: t('crumbHome') }, { to: '/owner', label: t('dashboard') }, { label: t('examBlock') }])}<React.Suspense fallback={<p className="mk-empty">{t('loading')}</p>}><ExamAdmin /></React.Suspense></>} />

            <Route path="/owner/students" element={<>{bar([{ to: '/', label: t('crumbHome') }, { to: '/owner', label: t('dashboard') }, { label: t('stTitle') }])}<React.Suspense fallback={<p className="mk-empty">{t('loading')}</p>}><StudentsAdmin c={c} /></React.Suspense></>} />
            <Route path="/owner/student/:id" element={<>{bar([{ to: '/', label: t('crumbHome') }, { to: '/owner', label: t('dashboard') }, { to: '/owner/students', label: t('stTitle') }, { label: t('stName') }])}<React.Suspense fallback={<p className="mk-empty">{t('loading')}</p>}><StudentPage c={c} /></React.Suspense></>} />
            <Route path="/why-print" element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('whyLink') }])}<WhyPrint /></>} />
            <Route path="/rights" element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('rightsLink') }])}<RightsPage /></>} />
            <Route path="/year/:y/:slug" element={<ModuleRoute c={c} bar={bar} />} />
            <Route path="/year/:y/:slug/note" element={<ModuleRoute c={c} bar={bar} view="note" />} />
            <Route path="/year/:y/:slug/subjects" element={<ModuleRoute c={c} bar={bar} view="subjects" />} />
            <Route path="/year/:y/:slug/additions" element={<ModuleRoute c={c} bar={bar} view="list" />} />
            <Route path="/year/:y/:slug/subjects/:sid" element={<ModuleRoute c={c} bar={bar} view="subject" />} />
            <Route path="/year/:y/:slug/additions/:id" element={<ModuleRoute c={c} bar={bar} view="item" />} />
            <Route path="*" element={<>{bar([{ to: '/', label: t('crumbHome') }])}<p className="mk-empty">{t('notFoundModule')}</p></>} />
        </Routes>
        </motion.div>
        <ExamNotice />
        <ContentGuard />
        <VisitBeacon />
        {loc.pathname === '/' ? <footer className="mk-foot-min">
            <a href={TG_GROUP} target="_blank" rel="noreferrer"><TelegramIcon size={15} />{t('tgGroup')}</a>
            <Link to="/why-print">{t('heroShop')}</Link>
            <Link to="/rights">{t('rightsLink')}</Link>
            <span dir="ltr">𝓐𝓫𝓭𝓸 © {new Date().getFullYear()}</span>
        </footer> : <footer className="mk-foot">
            <div className="mk-foot-top">
                <div className="mk-foot-brand">
                    <Link to="/" className="mk-mark" aria-label="MedKey"><img className="mk-logo-c" src={logo} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /><img className="mk-logo-s" src={logoSand} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /><img className="mk-logo-p" src={logoPurple} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /><img className="mk-logo-d" src={logoDark} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /><img className="mk-logo-sd" src={logoSandDark} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /><img className="mk-logo-wp" src={logoWhitePurple} alt="MedKey" width="600" height="458" loading="lazy" decoding="async" /></Link>
                    <p>{t('footer')}</p>
                </div>
                <nav className="mk-foot-col" aria-label={t('footLinks')}>
                    <b>{t('footLinks')}</b>
                    <Link to="/exam">{t('examBlock')}</Link>
                    <Link to="/why-print">{t('whyTitle')}</Link>
                    <Link className="mk-foot-rl" to="/rights">{t('rightsLink')}</Link>
                </nav>
                <div className="mk-foot-col">
                    <b>{t('footContact')}</b>
                    <a href="https://t.me/+HAA-hAt3U4NkYjBk" target="_blank" rel="noreferrer">{t('tgGroup')}</a>
                    <span className="mk-tg-team">{t('tgTeamLead')} <a href="https://t.me/Medkey_team" target="_blank" rel="noreferrer"><span dir="ltr">@Medkey_team</span></a></span>
                </div>
            </div>
            <div className="mk-foot-word" aria-hidden="true" dir="ltr">Med<b>Key</b></div>
            <p className="mk-foot-rights">
                <span>{t('rights')}</span>{' '}
                <span dir="ltr" className="mk-foot-id">
                    <span className="mk-foot-name">𝓐𝓫𝓭𝓸</span> © {new Date().getFullYear()}
                    <a className="mk-foot-ic" href="https://wa.me/201508391728" target="_blank" rel="noreferrer" aria-label={t('contactWhatsApp')}><WhatsAppIcon /></a>
                    <a className="mk-foot-ic" href="https://t.me/+201508391728" target="_blank" rel="noreferrer" aria-label={t('contactTelegram')}><TelegramIcon /></a>
                </span>
            </p>
        </footer>}
    </div></MotionConfig>;
}

export function App() {
    return <LangProvider><Shell /></LangProvider>;
}
