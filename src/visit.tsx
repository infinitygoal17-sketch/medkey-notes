import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/* Tells the counter that a reader opened a public page. One call per path per
   session; the server keeps one row per device per day. Nothing is awaited and
   nothing is shown, so this never touches how fast the page feels. */
const PRIVATE = /^\/(owner|account)(\/|$)/;

export function VisitBeacon() {
    const { pathname } = useLocation();
    useEffect(() => {
        if (PRIVATE.test(pathname)) return;
        try {
            if (sessionStorage.getItem('mk_v:' + pathname)) return;
            sessionStorage.setItem('mk_v:' + pathname, '1');
        } catch { /* private mode: count anyway */ }
        try {
            fetch('/api/visit', {
                method: 'POST',
                keepalive: true,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ p: pathname }),
            }).catch(() => {});
        } catch { /* ignore */ }
    }, [pathname]);
    return null;
}
