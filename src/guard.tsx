import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18n } from './i18n';

/* One toast node for the whole session, reused so the guard never re-renders React to show it. */
let toastTimer = 0;
function toast(text: string) {
    let el = document.getElementById('mk-guard-toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'mk-guard-toast';
        el.className = 'mk-toast';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('is-on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el?.classList.remove('is-on'), 2400);
}

/* The guard belongs to the book page only. The additions are free to students: print, save, take.
   The dashboard and the account pages stay untouched. */
const isBook = (p: string) => /\/note(\/|$)/.test(p);
const SAVE_KEYS = ['s', 'p', 'u'];

export function ContentGuard() {
    const { pathname } = useLocation();
    const { t } = useI18n();
    const on = isBook(pathname);
    useEffect(() => {
        document.documentElement.classList.toggle('mk-guarded', on);
        if (!on) return;
        const inField = (e: Event) => {
            const el = e.target as Element | null;
            return !!(el && typeof el.closest === 'function' && el.closest('input, textarea, [contenteditable="true"]'));
        };
        const refuse = (e: Event) => {
            if (inField(e)) return;
            e.preventDefault();
            toast(t('guardToast'));
        };
        const onDrag = (e: Event) => {
            const el = e.target as Element | null;
            if (el && typeof el.closest === 'function' && el.closest('img')) e.preventDefault();
        };
        const onKey = (e: KeyboardEvent) => {
            if (inField(e)) return;
            const k = e.key.toLowerCase();
            const mod = e.ctrlKey || e.metaKey;
            if (e.key === 'F12' || (mod && (SAVE_KEYS.includes(k) || (e.shiftKey && ['i', 'j', 'c'].includes(k))))) {
                e.preventDefault();
                toast(t('guardToast'));
            }
        };
        document.addEventListener('contextmenu', refuse);
        document.addEventListener('copy', refuse);
        document.addEventListener('cut', refuse);
        document.addEventListener('dragstart', onDrag);
        document.addEventListener('keydown', onKey);
        return () => {
            document.documentElement.classList.remove('mk-guarded');
            document.removeEventListener('contextmenu', refuse);
            document.removeEventListener('copy', refuse);
            document.removeEventListener('cut', refuse);
            document.removeEventListener('dragstart', onDrag);
            document.removeEventListener('keydown', onKey);
        };
    }, [on, t]);
    if (!on) return null;
    return <div className="mk-printnote" aria-hidden="true">
        <h1>{t('printBlocked')}</h1>
        <p>{t('printBlockedSub')}</p>
    </div>;
}
