import React, { useRef } from 'react';
import { useProgress } from './ink';
import { kindStyle } from './kinds';
import type { UpdateKind } from './lib';

/* A page of the Book, drawn: four printed passages, and the pen mark each kind of update leaves on it.
   The scroll story takes them one page each; the before/after page has all four on one sheet. */

const Ln = ({ x = 30, y, w }: { x?: number; y: number; w: number }) => <rect className="mk-pa-ln" x={x} y={y - 7} width={w} height="6" rx="3" />;
const PRINT: Record<UpdateKind, React.ReactNode> = {
    questions: <><text x="30" y="20" className="is-b">12.</text><text x="58" y="20">The first cell to reach a site</text><text x="58" y="42">of acute inflammation is the:</text>
        <text x="64" y="72">A</text><text x="86" y="72">Macrophage</text><text x="210" y="72">B</text><text x="232" y="72">Neutrophil</text><rect className="mk-pa-key" x="55" y="55" width="134" height="25" rx="3" /></>,
    correction: <><text x="30" y="20">Acute inflammation starts within</text><text x="30" y="46">minutes and lasts for <tspan>months.</tspan></text><Ln y={72} w={278} /><Ln y={90} w={210} /></>,
    removed: <><text x="30" y="20" className="is-b">Special stains of amyloid</text><Ln y={42} w={296} /><Ln y={60} w={270} /><Ln y={78} w={288} /><Ln y={96} w={180} /></>,
    new: <><text x="30" y="20" className="is-b">Stages of wound healing</text><text x="30" y="46">1. Hemostasis</text><text x="172" y="46">2. Inflammation</text><text x="30" y="72">3. Proliferation</text></>,
};
const m = (d: string, a = 0) => <path className="mk-pm-s" style={{ ['--a' as string]: a }} pathLength={1} d={d} />;
const MARK: Record<UpdateKind, React.ReactNode> = {
    questions: <>{m('M60 58 L184 78')}{m('M184 57 L60 78', .12)}{m('M308 51 C260 42 201 48 199 67 C197 88 258 92 296 86 C338 79 336 54 284 48', .3)}</>,
    correction: <>{m('M196 43 L270 38')}<text className="mk-pm-t" style={{ ['--a' as string]: .3 }} x="280" y="47">days</text>{m('M279 54 q22 5 42 -1', .6)}</>,
    removed: <>{m('M22 6 L334 104')}{m('M334 4 L22 106', .35)}</>,
    new: <>{m('M160 86 L170 70 L180 86')}<text className="mk-pm-t" style={{ ['--a' as string]: .35 }} x="190" y="74">4. Remodeling</text>{m('M190 84 q40 7 118 -1', .6)}</>,
};
const KINDS: UpdateKind[] = ['questions', 'correction', 'removed', 'new'];

export function PageArt({ kinds, marks = true, print = true, lead = 40, step = 116 }: { kinds: UpdateKind[]; marks?: boolean; print?: boolean; lead?: number; step?: number }) {
    return <svg className="mk-pa" viewBox="0 0 360 500" aria-hidden="true">
        {kinds.map((k, i) => <g key={k} transform={`translate(0 ${lead + i * step})`}>{print && PRINT[k]}{marks && <g style={kindStyle(k)}>{MARK[k]}</g>}</g>)}
        {print && kinds.length === 1 && [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => <Ln key={i} y={lead + 150 + i * 28} w={[300, 286, 296, 200, 0, 292, 300, 274, 296, 140][i]} />)}
        {print && <text className="mk-pa-no" x="180" y="486" textAnchor="middle">{kinds.length > 1 ? 44 : 40 + KINDS.indexOf(kinds[0])}</text>}
    </svg>;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const near = (p: number, i: number, half: number, rise: number) => clamp((half - Math.abs(p - .27 - i * .15)) * rise);
/* Where everything stands at p of the way through. Only what changed since the last frame is written. */
export function turn(el: HTMLElement, p: number) {
    const put = (e: HTMLElement, k: string, v: number) => { const s = v.toFixed(4); if (e.style.getPropertyValue(k) !== s) e.style.setProperty(k, s); };
    const open = clamp((p - .07) * 8) * (1 - clamp((p - .84) * 9));
    el.querySelectorAll<HTMLElement>('.mk-lay').forEach(l => put(l, '--lo', open));
    // a page slides out of the stack and rises to face you; the pen marks it, and the mark stays
    el.querySelectorAll<HTMLElement>('.mk-lay.is-page').forEach((l, i) => { put(l, '--lon', near(p, i, .082, 28)); l.classList.toggle('is-marked', p > .215 + i * .15); });
    el.querySelectorAll<HTMLElement>('.mk-apart-say').forEach((t, i, all) => put(t, '--lon', i === 0 ? 1 - clamp((p - .12) * 18) : i === all.length - 1 ? clamp((p - .87) * 14) : near(p, i - 1, .067, 44)));
}

/* The Book comes apart while the page is held still: each corrected page slides out with its mark being
   drawn, then everything goes back in and the Book closes, up to date. Driven only by the scroll (the section is 360vh tall, so 260vh of travel). */
export function BookApart({ id, heading, intro, end, items }: { id: string; heading: React.ReactNode; intro: string; end: string; items: { kind: UpdateKind; name: string; text: string }[] }) {
    const ref = useProgress<HTMLElement>(0, -2.6, turn);
    return <section ref={ref} className="mk-apart" id={id}>
        <div className="mk-apart-stage">
            <div className="mk-apart-tx">
                {heading}
                <div className="mk-apart-says">
                    <p className="mk-apart-say mk-ysec-p is-first">{intro}</p>
                    <dl>{items.map((it, i) => <div key={it.kind} className="mk-apart-say" style={{ ...kindStyle(it.kind), ['--i' as string]: i }}><dt>{it.name}</dt><dd>{it.text}</dd></div>)}</dl>
                    <p className="mk-apart-say mk-ysec-p is-last">{end}</p>
                </div>
            </div>
            <div className="mk-apart-3d" aria-hidden="true"><div className="mk-apart-body">
                <div className="mk-lay is-back" />
                {KINDS.map((k, i) => <React.Fragment key={k}>
                    {[2, 1].map(f => <div key={f} className="mk-lay is-fill" style={{ ['--i' as string]: i, ['--f' as string]: f }} />)}
                    <div className="mk-lay is-page" style={{ ...kindStyle(k), ['--i' as string]: i }}><PageArt kinds={[k]} /></div>
                </React.Fragment>)}
                <div className="mk-lay is-cover"><i /><b>Med<em>Key</em></b><svg viewBox="0 0 200 40"><path d="M4 26 H62 Q70 26 74 20 Q78 26 86 26 H96 L102 32 L112 4 L122 36 L128 26 H142 Q152 26 158 17 Q164 26 174 26 H196" /></svg></div>
            </div></div>
        </div>
    </section>;
}

/* The same page before and after, compared with a finger. Until it is touched, the scroll moves it. */
export function BeforeAfter({ before, after, label }: { before: string; after: string; label: string }) {
    const ref = useProgress<HTMLDivElement>(.8, .1);
    const at = useRef<HTMLInputElement>(null);
    const put = (pct: number) => { const v = Math.min(98, Math.max(2, pct)); ref.current?.style.setProperty('--c', `${v}%`); if (at.current) at.current.value = String(Math.round(v)); };
    const drag = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); put(((e.clientX - r.left) / r.width) * 100); };
    return <div ref={ref} className="mk-ba" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e); }}>
        <div className="mk-ba-pg"><PageArt kinds={KINDS} marks={false} /></div>
        <div className="mk-ba-pg is-after"><PageArt kinds={KINDS} /></div>
        <span className="mk-ba-l is-before">{before}</span><span className="mk-ba-l is-aft">{after}</span>
        <input ref={at} type="range" min={2} max={98} defaultValue={50} dir="ltr" aria-label={label} onChange={e => put(Number(e.target.value))} />
        <i className="mk-ba-h" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6 L3 12 L9 18 M15 6 L21 12 L15 18" /></svg></i>
    </div>;
}
