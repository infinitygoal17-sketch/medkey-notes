import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/* One frosted-glass stat card row for the owner dashboard.
   Numbers come from the caller: nothing here invents a figure. */
export type Stat = { key: string; value: string; label: string; chip: string; mute?: boolean };

/* The lift is a pointer affordance, so it must not fire on a phone tap. */
const hoverCapable = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export function GlassStats({ items, caption }: { items: Stat[]; caption: string }) {
    const still = useReducedMotion();
    const lift = !still && hoverCapable();
    return <div className="mk-stats-wrap">
        <p className="mk-stats-cap">{caption}</p>
        <div className="mk-stats">
            {items.map((s, i) => <motion.div
                key={s.key}
                className={`mk-stat${s.mute ? ' is-mute' : ''}`}
                initial={still ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: .4, delay: i * .06, ease: [.32, .72, 0, 1] }}
                whileHover={lift ? { y: -5 } : undefined}
            >
                <span className="mk-stat-glow" aria-hidden="true" />
                <span className="mk-stat-num">{s.value}</span>
                <span className="mk-stat-lab">{s.label}</span>
                <span className="mk-stat-chip">{s.chip}</span>
            </motion.div>)}
        </div>
    </div>;
}
