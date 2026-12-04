import React from "react";

/**
 * PulseShelf — MedKey hero illustration.
 * A small library of medical books resting on a shelf, with one calm
 * heartbeat line drawn above it. A soft light travels along the line now
 * and then. Every colour comes from CSS variables, so it follows the theme.
 */

const SHELF_Y = 282;

type Book = { x: number; w: number; h: number; tone: string; label: string; lean?: number };

// Upright spines, left to right. `lean` tilts a book against its neighbour.
const UPRIGHT: Book[] = [
    { x: 48, w: 36, h: 168, tone: "t1", label: "ANATOMY" },
    { x: 86, w: 28, h: 146, tone: "t2", label: "PHYSIOLOGY" },
    { x: 116, w: 40, h: 186, tone: "t3", label: "PATHOLOGY" },
    { x: 158, w: 25, h: 134, tone: "t4", label: "HISTOLOGY" },
    { x: 185, w: 33, h: 160, tone: "t5", label: "BIOCHEMISTRY" },
    { x: 256, w: 27, h: 150, tone: "t1", label: "PHARMACOLOGY", lean: -14 },
];

// A short stack lying flat, bottom to top.
const STACK = [
    { x: 300, w: 140, h: 22, tone: "t6" },
    { x: 308, w: 126, h: 18, tone: "t2" },
    { x: 303, w: 132, h: 20, tone: "t1" },
];

// One clean beat between two long flat runs.
const ECG = "M0 72 H236 L250 72 L258 60 L266 72 L276 72 L284 30 L296 112 L306 72 L318 72 Q330 56 342 72 H480";

function Spine({ b, i }: { b: Book; i: number }) {
    const top = SHELF_Y - b.h;
    const cx = b.x + b.w / 2;
    const inner = (
        <>
            <rect x={b.x} y={top} width={b.w} height={b.h} rx={3.5} className={`bk-body ${b.tone}`} />
            <rect x={b.x} y={top} width={4} height={b.h} rx={2} className="bk-edge" />
            <rect x={b.x + 5} y={top + 14} width={b.w - 10} height={2.5} rx={1} className="bk-band" />
            <rect x={b.x + 5} y={top + 20} width={b.w - 10} height={1.2} rx={.6} className="bk-band" />
            <rect x={b.x + 5} y={SHELF_Y - 22} width={b.w - 10} height={2.5} rx={1} className="bk-band" />
            <text x={cx} y={top + b.h / 2 + 4} transform={`rotate(-90 ${cx} ${top + b.h / 2})`} textAnchor="middle" className={`bk-label ${b.tone}`}>{b.label}</text>
        </>
    );
    return (
        <g className="bk" style={{ ["--i" as any]: i }}>
            {b.lean ? <g transform={`rotate(${b.lean} ${b.x} ${SHELF_Y})`}>{inner}</g> : inner}
        </g>
    );
}

export function PulseShelf() {
    return (
        <div className="mk-shelf" aria-hidden="true">
            <svg viewBox="0 0 480 330" role="presentation">
                <defs>
                    <linearGradient id="mkEcgFade" x1="0" x2="1" y1="0" y2="0">
                        <stop offset="0" stopColor="var(--acc)" stopOpacity="0" />
                        <stop offset=".25" stopColor="var(--acc)" stopOpacity=".55" />
                        <stop offset=".75" stopColor="var(--acc)" stopOpacity=".55" />
                        <stop offset="1" stopColor="var(--acc)" stopOpacity="0" />
                    </linearGradient>
                    <radialGradient id="mkShelfGlow" cx=".5" cy=".55" r=".5">
                        <stop offset="0" stopColor="var(--acc)" stopOpacity=".16" />
                        <stop offset="1" stopColor="var(--acc)" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id="mkShelfShade" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0" stopColor="var(--ink)" stopOpacity=".12" />
                        <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
                    </linearGradient>
                </defs>

                <ellipse cx="240" cy="190" rx="240" ry="130" fill="url(#mkShelfGlow)" />

                {/* heartbeat */}
                <path className="ecg-base" d={ECG} stroke="url(#mkEcgFade)" fill="none" />
                <path className="ecg-run" d={ECG} pathLength={1000} fill="none" />

                {/* books */}
                {UPRIGHT.map((b, i) => <Spine key={b.label} b={b} i={i} />)}
                <g className="bk bk-stack" style={{ ["--i" as any]: 6 }}>
                    {(() => {
                        let y = SHELF_Y;
                        return STACK.map((s, k) => {
                            y -= s.h;
                            return (
                                <g key={k}>
                                    <rect x={s.x} y={y} width={s.w} height={s.h} rx={3.5} className={`bk-body ${s.tone}`} />
                                    <rect x={s.x + s.w - 4} y={y} width={4} height={s.h} rx={2} className="bk-edge" />
                                    <rect x={s.x + 14} y={y + 4} width={2} height={s.h - 8} rx={1} className="bk-band" />
                                    <rect x={s.x + s.w - 20} y={y + 4} width={2} height={s.h - 8} rx={1} className="bk-band" />
                                </g>
                            );
                        });
                    })()}
                    {/* small plant on the stack */}
                    <g className="bk-plant">
                        <path d="M372 200 C360 182 356 168 362 154 C372 166 376 182 372 200 Z" className="leaf" />
                        <path d="M372 200 C384 184 392 172 404 168 C400 184 390 194 372 200 Z" className="leaf l2" />
                        <path d="M372 200 C366 188 350 180 340 180 C344 192 356 198 372 200 Z" className="leaf l2" />
                        <path d="M357 198 H387 L383 222 H361 Z" className="pot" />
                    </g>
                </g>

                {/* shelf */}
                <rect x="20" y={SHELF_Y} width="440" height="9" rx="3" className="plank" />
                <rect x="28" y={SHELF_Y + 9} width="424" height="22" fill="url(#mkShelfShade)" />
            </svg>
        </div>
    );
}

export default PulseShelf;
