import React, { useRef } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(DrawSVGPlugin, MotionPathPlugin, useGSAP);

/**
 * PulseShelf — MedKey hero visual, animated with GSAP.
 * An ECG trace runs across a shelf of medical books. A light travels the
 * trace, and each book glows and rises softly as the beat passes over it.
 * Themes itself via CSS vars (--acc, --line, --mute, --bg).
 */

// One beat: small sharp rise, a narrow spike, small sharp fall — the heartbeat
// from the MK mark, not broad domes.
const BEAT = (x: number) =>
    `L${x + 64} 100 L${x + 70} 91 L${x + 76} 100 L${x + 106} 100 L${x + 110} 104 L${x + 116} 58 L${x + 123} 132 L${x + 129} 97 L${x + 133} 100 L${x + 162} 100 L${x + 169} 89 L${x + 176} 100 L${x + 300} 100`;

const ECG = "M0 100 " + [0, 300, 600, 900].map(BEAT).join(" ");

const SHELF_Y = 218;

type Book = { x: number; w: number; h: number; c: string; r: number; t: string };

const BOOKS: Book[] = [
    { x: 380, w: 22, h: 66, c: "b1", r: 0, t: "HISTO" },
    { x: 406, w: 27, h: 82, c: "b2", r: 0, t: "ANATOMY" },
    { x: 437, w: 19, h: 58, c: "b1", r: 0, t: "GENE" },
    { x: 460, w: 24, h: 74, c: "b3", r: 0, t: "PHYSIO" },
    { x: 488, w: 21, h: 63, c: "b1", r: 0, t: "MICRO" },
    { x: 513, w: 25, h: 78, c: "b2", r: 0, t: "BIOCHEM" },
    { x: 542, w: 18, h: 60, c: "b4", r: -9, t: "" },
    { x: 640, w: 24, h: 76, c: "b2", r: 0, t: "PATHO" },
    { x: 668, w: 20, h: 62, c: "b1", r: 0, t: "IMMUNO" },
    { x: 692, w: 26, h: 84, c: "b3", r: 0, t: "PHARMA" },
    { x: 722, w: 19, h: 58, c: "b1", r: 0, t: "PARA" },
    { x: 745, w: 23, h: 70, c: "b2", r: 0, t: "MEDICINE" },
    { x: 772, w: 21, h: 64, c: "b1", r: 0, t: "SURGERY" },
    { x: 797, w: 18, h: 56, c: "b4", r: 8, t: "" },
];

function Spine({ b }: { b: Book }) {
    const top = SHELF_Y - b.h;
    const cx = b.x + b.w / 2;
    return (
        <g className={`mk-book ${b.c}`} data-cx={cx}>
            <g transform={b.r ? `rotate(${b.r} ${cx} ${SHELF_Y})` : undefined}>
                <rect className="glow" filter="url(#mkSoft)" x={b.x - 3} y={top - 3} width={b.w + 6} height={b.h + 3} rx={6} />
                <rect className="body" x={b.x} y={top} width={b.w} height={b.h} rx={3} />
                <rect className="shine" x={b.x + 2} y={top + 2} width={3} height={b.h - 4} rx={1.5} />
                <rect className="band" x={b.x + 3} y={top + 7} width={b.w - 6} height={2} rx={1} />
                <rect className="band" x={b.x + 3} y={SHELF_Y - 10} width={b.w - 6} height={2} rx={1} />
                {b.t && b.h > 56 && (
                    <text className="label" x={cx} y={top + b.h / 2} transform={`rotate(-90 ${cx} ${top + b.h / 2})`} textAnchor="middle" dominantBaseline="central">
                        {b.t}
                    </text>
                )}
            </g>
        </g>
    );
}

export function PulseShelf() {
    const root = useRef<HTMLDivElement>(null);

    useGSAP(() => {
        const el = root.current!;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const books = gsap.utils.toArray<SVGGElement>(".mk-book", el);
        const base = el.querySelector<SVGPathElement>(".mk-ecg-base")!;
        const run = el.querySelector(".mk-ecg-run")!;
        const dot = el.querySelector(".mk-ecg-dot")!;
        if (reduce) {
            gsap.set([run, dot], { autoAlpha: 0 });
            return;
        }

        // the beat's light washes over each book as it passes
        const centers = books.map(b => Number(b.dataset.cx));
        const glows = books.map(b => gsap.quickSetter(b.querySelector(".glow"), "opacity"));
        const lifts = books.map(b => gsap.quickTo(b, "y", { duration: 0.5, ease: "power3.out" }));
        const shine = (x: number) => {
            centers.forEach((c, i) => {
                const k = Math.max(0, 1 - Math.abs(x - c) / 70);
                glows[i](k * 0.9);
                lifts[i](-k * 5);
            });
        };

        // intro: the trace draws itself, the shelf spreads, the books rise
        const intro = gsap.timeline({ defaults: { ease: "expo.out" } });
        intro
            .from(base, { drawSVG: "0%", duration: 2, ease: "power2.inOut" })
            .from(el.querySelector(".shelf"), { scaleX: 0, transformOrigin: "50% 50%", duration: 1.2 }, 0.2)
            .from(books, { y: 26, autoAlpha: 0, duration: 1.1, stagger: { each: 0.06, from: "center" } }, 0.35);

        // loop: a short bright segment glides the trace with a glowing head
        gsap.set(run, { drawSVG: "0% 0%" });
        gsap.set(dot, { autoAlpha: 0 });
        const loop = gsap.timeline({ repeat: -1, delay: 1.6, defaults: { ease: "none" } });
        loop
            .fromTo(run, { drawSVG: "0% 0%" }, { drawSVG: "92% 100%", duration: 5.2 }, 0)
            .to(dot, { autoAlpha: 1, duration: 0.4 }, 0)
            .to(dot, {
                duration: 5.2,
                motionPath: { path: base, align: base, alignOrigin: [0.5, 0.5] },
                onUpdate: () => shine(gsap.getProperty(dot, "x") as number),
            }, 0)
            .to(dot, { autoAlpha: 0, duration: 0.4 }, 4.8)
            .to(run, { drawSVG: "100% 100%", duration: 0.4 }, 5.2);

        // the heart quickens while the visitor is over the hero
        const hero = el.parentElement;
        const fast = () => gsap.to(loop, { timeScale: 1.8, duration: 0.6, ease: "power2.out" });
        const calm = () => gsap.to(loop, { timeScale: 1, duration: 0.9, ease: "power2.out" });
        hero?.addEventListener("mouseenter", fast);
        hero?.addEventListener("mouseleave", calm);
        return () => {
            hero?.removeEventListener("mouseenter", fast);
            hero?.removeEventListener("mouseleave", calm);
        };
    }, { scope: root });

    return (
        <div className="mk-pulse" aria-hidden="true" ref={root}>
            <svg viewBox="0 0 1200 220" preserveAspectRatio="xMidYMid slice">
                <defs>
                    <linearGradient id="mkEcgFade" x1="0" x2="1200" y1="0" y2="0" gradientUnits="userSpaceOnUse">
                        <stop offset="0" stopColor="var(--acc)" stopOpacity="0" />
                        <stop offset=".18" stopColor="var(--acc)" stopOpacity="1" />
                        <stop offset=".82" stopColor="var(--acc)" stopOpacity="1" />
                        <stop offset="1" stopColor="var(--acc)" stopOpacity="0" />
                    </linearGradient>
                    <filter id="mkSoft" x="-50%" y="-50%" width="200%" height="200%">
                        <feGaussianBlur stdDeviation="6" />
                    </filter>
                </defs>
                <g className="mk-books">
                    <rect x="360" y={SHELF_Y} width="480" height="2.5" rx="1" className="shelf" />
                    {BOOKS.map((b, i) => <Spine key={i} b={b} />)}
                </g>
                <path className="mk-ecg-base" d={ECG} fill="none" stroke="url(#mkEcgFade)" />
                <path className="mk-ecg-run" d={ECG} fill="none" />
                <g className="mk-ecg-dot">
                    <circle r="11" className="halo" filter="url(#mkSoft)" />
                    <circle r="3.6" className="core" />
                </g>
            </svg>
        </div>
    );
}

export default PulseShelf;
