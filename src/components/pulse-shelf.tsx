import React from "react";

/**
 * PulseShelf — MedKey hero visual.
 * An ECG heartbeat trace with a glowing pulse traveling along it,
 * over a shelf of book spines. Themes itself via CSS vars (--acc, --line, --mute).
 */

const BEAT = (x: number) =>
    `L${x + 60} 100 Q${x + 70} 90 ${x + 80} 100 L${x + 112} 100 L${x + 120} 58 L${x + 130} 132 L${x + 140} 100 L${x + 160} 100 Q${x + 180} 78 ${x + 200} 100 L${x + 300} 100`;

const ECG = "M0 100 " + [0, 300, 600, 900].map(BEAT).join(" ");

const SPINES_LEFT = [
    { x: 380, w: 22, h: 66, c: "b1", r: 0 },
    { x: 406, w: 27, h: 82, c: "b2", r: 0 },
    { x: 437, w: 19, h: 58, c: "b1", r: 0 },
    { x: 460, w: 24, h: 74, c: "b3", r: 0 },
    { x: 488, w: 21, h: 63, c: "b1", r: 0 },
    { x: 513, w: 25, h: 78, c: "b2", r: 0 },
    { x: 542, w: 18, h: 60, c: "b4", r: -9 },
];
const SPINES_RIGHT = [
    { x: 640, w: 24, h: 76, c: "b2", r: 0 },
    { x: 668, w: 20, h: 62, c: "b1", r: 0 },
    { x: 692, w: 26, h: 84, c: "b3", r: 0 },
    { x: 722, w: 19, h: 58, c: "b1", r: 0 },
    { x: 745, w: 23, h: 70, c: "b2", r: 0 },
    { x: 772, w: 21, h: 64, c: "b1", r: 0 },
    { x: 797, w: 18, h: 56, c: "b4", r: 8 },
];

const SHELF_Y = 218;

function Spine({ x, w, h, c, r }: { x: number; w: number; h: number; c: string; r: number }) {
    return (
        <rect
            x={x}
            y={SHELF_Y - h}
            width={w}
            height={h}
            rx={3}
            className={c}
            transform={r ? `rotate(${r} ${x + w / 2} ${SHELF_Y})` : undefined}
        />
    );
}

export function PulseShelf() {
    return (
        <div className="mk-pulse" aria-hidden="true">
            <svg viewBox="0 0 1200 220" preserveAspectRatio="xMidYMid slice">
                <g className="mk-books">
                    <rect x="360" y={SHELF_Y} width="480" height="2.5" rx="1" className="shelf" />
                    {SPINES_LEFT.map((s, i) => <Spine key={"l" + i} {...s} />)}
                    {SPINES_RIGHT.map((s, i) => <Spine key={"r" + i} {...s} />)}
                </g>
                <path className="mk-ecg-base" d={ECG} pathLength={1200} fill="none" />
                <path className="mk-ecg-run" d={ECG} pathLength={1200} fill="none" />
                <circle className="mk-ecg-dot" r="4.5">
                    <animateMotion dur="4.8s" repeatCount="indefinite" path={ECG} />
                </circle>
            </svg>
        </div>
    );
}

export default PulseShelf;
