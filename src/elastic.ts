import { useEffect } from 'react';
import { reduced } from './ui';

/* Main buttons lean toward the pointer, stretch the way they are pulled, and spring back when it leaves.
   On touch they follow the finger while it is down. Never inside a running exam. */
const PICK = '.mk-btn-note, .mk-tgband-btn, .mk-own-go', REACH = 46;

export function useElastic() {
    useEffect(() => {
        if (reduced()) return;
        let held: HTMLElement | null = null, raf = 0, x = 0, y = 0, touch = false;
        const drop = () => {
            if (!held) return; const el = held; held = null; el.classList.add('is-springy');
            ['--ex', '--ey', '--sx', '--sy'].forEach(k => el.style.removeProperty(k));
            window.setTimeout(() => { if (held !== el) el.classList.remove('is-springy'); }, 820);
        };
        const lean = () => {
            raf = 0; let best: HTMLElement | null = null, bd = REACH, box: DOMRect | null = null;
            if (!document.querySelector('.mk-run')) for (const el of document.querySelectorAll<HTMLElement>(PICK)) {
                if (touch && el !== held) continue;
                const r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
                const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
                if (d < bd) { bd = d; best = el; box = r; }
            }
            if (!best || !box || (best as HTMLButtonElement).disabled) return drop();
            if (best !== held) { drop(); held = best; best.classList.remove('is-springy'); }
            const pull = 1 - bd / REACH, dx = Math.max(-1, Math.min(1, (x - box.left - box.width / 2) / (box.width / 2 + REACH))), dy = Math.max(-1, Math.min(1, (y - box.top - box.height / 2) / (box.height / 2 + REACH)));
            best.style.setProperty('--ex', `${(dx * 13 * pull).toFixed(1)}px`); best.style.setProperty('--ey', `${(dy * 9 * pull).toFixed(1)}px`);
            best.style.setProperty('--sx', (1 + Math.abs(dx) * .07 * pull).toFixed(3)); best.style.setProperty('--sy', (1 + (Math.abs(dy) * .1 - Math.abs(dx) * .05) * pull).toFixed(3));
        };
        const move = (e: PointerEvent) => { touch = e.pointerType !== 'mouse'; if (touch && !held) return; x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(lean); };
        const down = (e: PointerEvent) => { if (e.pointerType === 'mouse') return; const el = (e.target as Element).closest?.<HTMLElement>(PICK); if (el) { held = el; el.classList.remove('is-springy'); move(e); } };
        const up = (e: PointerEvent) => { if (e.pointerType !== 'mouse') drop(); };
        addEventListener('pointermove', move, { passive: true }); addEventListener('pointerdown', down, { passive: true });
        addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('scroll', drop, { passive: true }); document.documentElement.addEventListener('pointerleave', drop);
        return () => { cancelAnimationFrame(raf); drop(); removeEventListener('pointermove', move); removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('scroll', drop); document.documentElement.removeEventListener('pointerleave', drop); };
    }, []);
}
