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
import { YearShelf, plural } from './components/year-shelf';
import { Book3D } from './components/book3d';
import { ArrowLeft, ArrowRight, BookOpen, ClipboardCheck, Clock, Dna, FlaskConical, HeartPulse, Brain, Bone, Pill, Microscope, Stethoscope, Baby, Eye, Ear, Droplets, Wind, ShieldPlus, Activity, PersonStanding, Users, Scale, Syringe, BrainCircuit, MapPin, RefreshCw, Lock, Check, X, Navigation, UserRound, LayoutDashboard, LogOut, type LucideIcon } from 'lucide-react';
import TextAnimation from './components/ui/staggerText';
import { getSb, useSession, useCatalog, openAttachment, fmtSize, kindOf, itemsOf, type Mod, type FileRow, type Addition, type Subject } from './lib';
import { UpdatesList, KindBadge, ReasonBlock, QList } from './updates';
import { KIND_ORDER, KIND_LABEL, KindIcon, kindStyle } from './kinds';
import { Prose } from './prose';
import { ContentGuard } from './guard';
import { VisitBeacon } from './visit';
import { useBuildCheck } from './buildcheck';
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

const pad = (n: number) => String(n).padStart(2, '0');
type Ctx = { mods: Mod[]; files: FileRow[]; adds: Addition[]; subjects: Subject[]; loading: boolean; error: boolean; reload: () => void; email: string | null; ready: boolean; owner: boolean };
const YEARS = [1, 2, 3, 4, 5];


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

function WhatsAppIcon({ size = 17 }: { size?: number }) {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>;
}
function TelegramIcon({ size = 17 }: { size?: number }) {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>;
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

/* One glyph per module, picked from its name, so a list of English module names reads at a glance. */
const MOD_ICONS: [RegExp, LucideIcon][] = [
    [/cardio|heart|cvs/i, HeartPulse], [/gene|dna/i, Dna], [/bio|chem|medical/i, FlaskConical],
    [/neuro|brain|cns|nerv/i, Brain], [/psych/i, BrainCircuit], [/musc|locom|bone|skelet|ortho/i, Bone],
    [/pharm|drug/i, Pill], [/disease|patho|princip|micro/i, Microscope], [/resp|lung|chest/i, Wind],
    [/renal|kidney|urin|uro/i, Droplets], [/blood|hema|haem/i, Droplets], [/immun/i, ShieldPlus],
    [/endo|hormon|metab/i, Activity], [/repro|obst|gyn|pedia|child/i, Baby], [/eye|ophth/i, Eye],
    [/\bent\b|ear|otol/i, Ear], [/surg/i, Syringe], [/community|public|family/i, Users],
    [/forens|tox|legal/i, Scale], [/body|anat|human/i, PersonStanding],
];
export function ModIcon({ name, size = 22 }: { name: string; size?: number }) {
    const I = MOD_ICONS.find(([re]) => re.test(name))?.[1] || Stethoscope;
    return <I size={size} strokeWidth={1.7} />;
}
function Arw({ size = 18 }: { size?: number }) {
    const { lang } = useI18n();
    return lang === 'ar' ? <ArrowLeft size={size} strokeWidth={1.8} aria-hidden="true" /> : <ArrowRight size={size} strokeWidth={1.8} aria-hidden="true" />;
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

function subjectsLabel(lang: string, t: ReturnType<typeof useI18n>['t'], n: number) {
    return plural(lang, n, t('subjects1'), t('subjects2'), t('subjectsN', { n }), t('subjectsMany', { n }));
}


function ModuleCard({ m, i, c }: { m: Mod; i: number; c: Ctx }) {
    const { t, lang } = useI18n();
    const subs = c.subjects.filter(x => x.year === m.year && x.module === m.slug).length;
    return <motion.article className="mk-row" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 + i * 0.06, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
        <Link to={`/year/${m.year}/${m.slug}`} className="mk-row-main" aria-label={`${m.name}, ${t('openModule')}`}>
            <span className="mk-row-n" aria-hidden="true">{pad(i + 1)}</span>
            <span className="mk-row-ic" aria-hidden="true"><ModIcon name={m.name} size={24} /></span>
            <span className="mk-row-tx">
                <span className="mk-row-t" dir="auto">{m.name}</span>
                {subs > 0 && <small className="mk-row-s">{subjectsLabel(lang, t, subs)}</small>}
            </span>
        </Link>
        <div className="mk-row-actions">
            <Link className="mk-btn mk-btn-note" to={`/year/${m.year}/${m.slug}/note`}><BookOpen size={17} strokeWidth={1.8} aria-hidden="true" />{t('note')}</Link>
            <Link className="mk-btn mk-btn-add" to={`/year/${m.year}/${m.slug}/subjects`}><RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" />{t('subjectsBtn')}</Link>
        </div>
    </motion.article>;
}

function Marquee() {
    const { d } = useI18n();
    const trackRef = React.useRef<HTMLDivElement>(null);
    useEffect(() => {
        const t = trackRef.current;
        if (!t || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        let raf = 0; let x = 0; let last = performance.now();
        const SPEED = 0.11; // px per ms
        const step = (now: number) => {
            const half = t.scrollWidth / 2;
            if (half > 0) {
                x = (x + (now - last) * SPEED) % half;
                // transform, not marginInlineStart (an inline-start margin never moved the
                // track in RTL). Direction: Arabic runs right to left, English left to right.
                // The track overflows to the right in LTR and to the left in RTL, so each
                // case is offset by one half-width to keep the strip filled while it wraps.
                const rtl = !!t.parentElement && getComputedStyle(t.parentElement).direction === 'rtl';
                t.style.transform = `translate3d(${rtl ? half - x : x - half}px, 0, 0)`;
            }
            last = now;
            raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
        // runs once: the loop reads the live track width every frame, so a language
        // switch no longer cancels and restarts it (which reset the strip to x=0)
    }, []);
    const half = [...d.marqueeItems, ...d.marqueeItems, ...d.marqueeItems, ...d.marqueeItems, ...d.marqueeItems];
    const items = [...half, ...half];
    return <div className="mk-marq" aria-hidden="true"><div className="mk-marq-track" ref={trackRef}>{items.map((x, i) => <span key={i}>{x}</span>)}</div></div>;
}

function Flatline() {
    return <svg className="mk-flat" viewBox="0 0 60 20" aria-hidden="true"><path d="M0 10 H24 L28 10 L31 6 L34 14 L37 10 H60" fill="none" /></svg>;
}

const TG_GROUP = 'https://t.me/+HAA-hAt3U4NkYjBk';

function List({ n, c }: { n: number; c: Ctx }) {
    const { t } = useI18n();
    const ms = c.mods.filter(m => m.year === n);
    return <motion.div id="mk-mods" role="tabpanel" aria-labelledby={`mk-yt-${n}`} className={c.loading ? 'mk-list is-loading' : 'mk-list'} key={n} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
        {c.loading && ms.length === 0 && [0, 1, 2, 3].map(k => <div key={k} className="mk-row mk-row-skel" aria-hidden="true"><span /><span /></div>)}
        {!c.loading && ms.length === 0 && <div className="mk-empty mk-empty-year">
            <Flatline />
            <p>{t('emptyYear')}</p>
            <a className="mk-btn mk-btn-add" href={TG_GROUP} target="_blank" rel="noreferrer"><TelegramIcon size={16} />{t('tgFollow')}</a>
        </div>}
        {ms.map((m, i) => <ModuleCard key={m.id} m={m} i={i} c={c} />)}
    </motion.div>;
}

/* One feature on the heartbeat thread: the thread spikes beside its heading when it scrolls in. */
function Feat({ cls, children, vis }: { cls: string; children: React.ReactNode; vis: React.ReactNode }) {
    const [on, setOn] = useState(false);
    return <motion.article className={`mk-feat ${cls}${on ? ' is-in' : ''}`} onViewportEnter={() => setOn(true)} viewport={{ once: true, amount: 0.45 }}>
        <svg className="mk-feat-blip" viewBox="0 0 48 64" aria-hidden="true" focusable="false"><path d="M24 0 V18 L19 24 L33 32 L13 41 L24 47 V64" pathLength={1} /></svg>
        <div className="mk-feat-tx">{children}</div>
        <div className="mk-feat-vis" aria-hidden="true">{vis}</div>
    </motion.article>;
}

function Also() {
    const { t } = useI18n();
    return <>
        <section className="mk-also" aria-labelledby="mk-also-h">
            <h2 id="mk-also-h" className="mk-sec-h">{t('alsoTitle')}</h2>
            <div className="mk-feats">
                <Feat cls="mk-feat-exam" vis={<span className="mk-mock">
                    <span className="mk-mock-top"><span>{t('mockQ')}</span><Clock size={15} strokeWidth={1.8} /></span>
                    <span className="mk-mock-q"><i /><i /></span>
                    <span className="mk-mock-o"><u /><i /></span>
                    <span className="mk-mock-o is-on"><u><Check size={12} strokeWidth={3} /></u><i /></span>
                    <span className="mk-mock-o"><u /><i /></span>
                </span>}>
                    <h3><ClipboardCheck size={26} strokeWidth={1.6} aria-hidden="true" />{t('examBlock')}</h3>
                    <p>{t('examBlockSub')}</p>
                    <Link to="/exam" className="mk-go">{t('examGo')}<Arw size={18} /></Link>
                </Feat>
                <Feat cls="mk-feat-upd" vis={<span className="mk-feed">{KIND_ORDER.map(k => <span key={k} className="mk-feed-row">
                    <span className="mk-kchip" style={kindStyle(k)}><KindIcon kind={k} size={15} />{t(KIND_LABEL[k])}</span><i /></span>)}</span>}>
                    <h3><RefreshCw size={25} strokeWidth={1.6} aria-hidden="true" />{t('updTitle')}</h3>
                    <p>{t('legend')}</p>
                </Feat>
                <Feat cls="mk-feat-shop" vis={<span className="mk-mapart"><i className="mk-pin" /></span>}>
                    <h3><MapPin size={26} strokeWidth={1.6} aria-hidden="true" />{t('bookshopName')}</h3>
                    <p>{t('shopKick')}: {t('bookshopAddr')}</p>
                    <a href={MAPS_URL} target="_blank" rel="noreferrer" className="mk-go">{t('openMaps')}<Navigation size={16} strokeWidth={1.8} aria-hidden="true" /></a>
                </Feat>
            </div>
        </section>
        <section className="mk-tgband" aria-labelledby="mk-tg-h">
            <svg className="mk-tgband-ecg" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40 H180 L190 40 L198 46 L210 8 L222 52 L230 40 H330 Q345 30 360 40 H600" /></svg>
            <span className="mk-tgband-ic" aria-hidden="true"><TelegramIcon size={30} /></span>
            <div className="mk-tgband-tx">
                <h2 id="mk-tg-h">{t('tgGroup')}</h2>
                <p>{t('tgTeamLead')} <a href="https://t.me/Medkey_team" target="_blank" rel="noreferrer"><span dir="ltr">@Medkey_team</span></a></p>
            </div>
            <a className="mk-btn mk-tgband-btn" href={TG_GROUP} target="_blank" rel="noreferrer">{t('tgJoin')}<Arw size={18} /></a>
        </section>
    </>;
}

const YEAR_KEY = 'medkey-year.v1';
const LAST_KEY = 'medkey-last.v1';
function readYear() {
    try { const v = Number(localStorage.getItem(YEAR_KEY)); return YEARS.includes(v) ? v : 1; } catch { return 1; }
}
function useLastModule(c: Ctx) {
    return React.useMemo(() => {
        try {
            const j = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
            return c.mods.find(m => m.year === j?.y && m.slug === j?.s) || null;
        } catch { return null; }
    }, [c.mods]);
}

function Home({ c }: { c: Ctx }) {
    const { t, d, lang } = useI18n();
    const [n, setN] = useState(readYear);
    useEffect(() => { try { localStorage.setItem(YEAR_KEY, String(n)); } catch { /* private mode */ } }, [n]);
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
            const v = Number(e.key);
            if (YEARS.includes(v)) setN(v);
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    }, []);
    const last = useLastModule(c);
    const counts = [0, ...YEARS.map(v => c.mods.filter(m => m.year === v).length)];
    const count = counts[n];
    /* On a phone the module list sits below the shelf: after a pick, bring its heading into view. */
    const onPick = () => {
        const el = document.getElementById('mk-step2');
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (r.top > window.innerHeight * 0.72) window.scrollTo({ top: window.scrollY + r.top - 90, behavior: 'smooth' });
    };
    return <>
        <section className="mk-hero mk-hero-v6">
            <div className="mk-hero-copy">
                <motion.p className="mk-kick" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: 'easeOut' }}><svg className="mk-kick-ecg" viewBox="0 0 60 20" aria-hidden="true"><path d="M0 10 H16 L22 10 L27 3 L32 17 L37 10 H60" fill="none" /></svg>{d.heroKicker}</motion.p>
                <h1><TextAnimation divideBy="word" delay={0.1}>{t('heroTitle')}</TextAnimation></h1>
                <motion.p className="mk-hero-sub" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.5, ease: 'easeOut' }}>{t('heroSub')}</motion.p>
                {last && <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.45, ease: 'easeOut' }}>
                    <Link to={`/year/${last.year}/${last.slug}`} className="mk-cont"><Clock size={16} strokeWidth={1.9} aria-hidden="true" /><span>{t('continueAt')}</span><b dir="auto">{last.name}</b><Arw size={16} /></Link>
                </motion.div>}
            </div>
            <YearShelf n={n} setN={setN} counts={counts} onPick={onPick} />
            <p className="mk-shelf-cap"><span className="mk-stp-n" aria-hidden="true">1</span>{t('pickYear')}<span className="mk-shelf-hint">{t('shelfHint')}</span></p>
        </section>
        <Marquee />
        <section className="mk-mods-sec" aria-labelledby="mk-step2-h">
            <div className="mk-head" id="mk-step2">
                <p className="mk-stp"><span className="mk-stp-n" aria-hidden="true">2</span>{t('pickMod')}</p>
                <h2 id="mk-step2-h" aria-live="polite">{t('yearTitle', { y: d.yearName[n] })}</h2>
                <span className="mk-head-c">{count ? plural(lang, count, t('modules1'), t('modules2'), t('modulesCount', { n: count }), t('modulesMany', { n: count })) : t('comingSoon')}</span>
            </div>
            <List n={n} c={c} />
        </section>
        <Also />
    </>;
}

function YearPage({ n, c }: { n: number; c: Ctx }) {
    const { t, d } = useI18n();
    return <>
        <section className="mk-hero mk-hero-s"><p className="mk-kick">{t('pickMod')}</p><h1>{t('yearTitle', { y: d.yearName[n] })}</h1></section>
        <List n={n} c={c} />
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
        <section className="mk-hero mk-hero-s">
            <p className="mk-kick">{t('subjectKicker', { y: d.yearName[m.year], n: m.name })}</p>
            <h1>{subj ? subj.name : t('generalSubject')}</h1>
            <p className="mk-lede">{subj ? t('additionsLede') : t('generalSubjectSub')}</p>
            {items.length > 0 && <p className="mk-ulatest">{t('updatedOn', { d: fmtDate(new Date(latest).toISOString(), lang) })}</p>}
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
        <section className="mk-hero mk-hero-s">
            <p className="mk-kick" dir="auto">{m.name}</p>
            <h1>{t('subjectsTitle')}</h1>
            <p className="mk-lede">{t('subjectsSub')}</p>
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

/* His own dropped pin for مكتبة أبشر, confirmed as the shop's address in Asyut
   (5 Dec 2026). The map and the link land on that point, not on a street search;
   the line under the name stays the directions he dictated. */
const SHOP_PIN = '27.200435,31.170589';
const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(SHOP_PIN);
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
    const { t, d } = useI18n();
    const s = useSession();
    const cat = useCatalog(s.email);
    const c: Ctx = { ...cat, ...s };
    const bar = (crumbs?: { to?: string; label: string }[]) => <Bar crumbs={crumbs} c={c} />;
    const loc = useLocation();
    return <MotionConfig reducedMotion="user"><div className="mk-root mk-v5 mk-v6">
        <ScrollReset />
        <ScrollProgress />
        <BackTop />
        <motion.div key={loc.pathname} className={/^\/(year\/|$)/.test(loc.pathname) && !/\/(additions|subjects\/)/.test(loc.pathname) ? 'mk-page is-wide' : 'mk-page'} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}>
        {c.error && <p className="mk-empty mk-loaderr" role="alert">{t('loadErr')}{' '}<button type="button" className="mk-linkbtn" onClick={c.reload}>{t('retry')}</button></p>}
        <Routes>
            <Route path="/" element={<>{bar()}<Home c={c} /></>} />
            <Route path="/account" element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('account') }])}<Account c={c} /></>} />
            <Route path="/owner" element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('dashboard') }])}<React.Suspense fallback={<p className="mk-empty">{t('loading')}</p>}><Owner c={c} /></React.Suspense></>} />
            {YEARS.map(n => <Route key={n} path={`/year/${n}`} element={<>{bar([{ to: '/', label: t('crumbHome') }, { label: t('yearTitle', { y: d.yearName[n] }) }])}<YearPage n={n} c={c} /></>} />)}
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
        <footer className="mk-foot">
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
        </footer>
    </div></MotionConfig>;
}

export function App() {
    return <LangProvider><Shell /></LangProvider>;
}
