import { useEffect } from 'react';

/* A tab that stays open keeps running the build it loaded, so a fix can sit on
   the server while the reader still sees the old page. When the site is
   redeployed, pick the new build up quietly the next time the tab comes back
   into view, and put the reader back where he was standing.
   Never on the dashboard, never while a field is focused, at most once per
   build, and never in a reload loop. */
const OWNER_PREFIX = '/owner';
const MARK_KEY = 'mk-build-mark';
const HOLD_KEY = 'mk-build-hold';
const MIN_GAP = 180000;

function entryAsset(): string | null {
    const el = document.querySelector('script[type="module"][src]') as HTMLScriptElement | null;
    const m = (el?.getAttribute('src') || '').match(/index-[A-Za-z0-9_-]+\.js/);
    return m ? m[0] : null;
}

function editableFocused(): boolean {
    const a = document.activeElement as HTMLElement | null;
    if (!a) return false;
    return a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable === true;
}

function read(key: string): any {
    try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return null; }
}

export function useBuildCheck() {
    useEffect(() => {
        const current = entryAsset();
        if (!current) return;

        /* We just reloaded ourselves: hand the reader back his place. */
        const hold = read(HOLD_KEY);
        if (hold) {
            sessionStorage.removeItem(HOLD_KEY);
            if (hold.asset === current && hold.path === location.pathname + location.search && Date.now() - hold.at < 60000 && hold.y > 0) {
                requestAnimationFrame(() => window.scrollTo(0, hold.y));
            }
        }

        let busy = false;
        let last = Date.now();
        const check = async () => {
            if (busy || document.visibilityState !== 'visible') return;
            if (location.pathname.indexOf(OWNER_PREFIX) === 0) return;
            if (editableFocused()) return;
            const now = Date.now();
            if (now - last < MIN_GAP) return;
            last = now;
            busy = true;
            try {
                const res = await fetch('/?mkb=' + now, { cache: 'no-store' });
                if (!res.ok) return;
                const m = (await res.text()).match(/index-[A-Za-z0-9_-]+\.js/);
                if (!m || m[0] === current) return;
                const mark = read(MARK_KEY);
                if (mark && mark.to === m[0] && now - mark.at < 60000) return;
                sessionStorage.setItem(MARK_KEY, JSON.stringify({ to: m[0], at: now }));
                sessionStorage.setItem(HOLD_KEY, JSON.stringify({ asset: m[0], path: location.pathname + location.search, y: Math.round(window.scrollY), at: now }));
                location.reload();
            } catch {
                /* offline or blocked: try again next time the tab comes back */
            } finally {
                busy = false;
            }
        };
        const onReturn = () => { if (document.visibilityState === 'visible') void check(); };
        document.addEventListener('visibilitychange', onReturn);
        window.addEventListener('focus', onReturn);
        window.addEventListener('pageshow', onReturn);
        return () => {
            document.removeEventListener('visibilitychange', onReturn);
            window.removeEventListener('focus', onReturn);
            window.removeEventListener('pageshow', onReturn);
        };
    }, []);
}
