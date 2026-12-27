import React, { useRef } from "react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(DrawSVGPlugin, MotionPathPlugin, useGSAP);

/**
 * EcgHero — the home page opens on a sheet of ECG paper.
 * A sweep bar crosses the sheet in reading direction: behind it the trace is
 * printed and the title is inked over its own faint outline. Afterwards a
 * light travels the trace now and then, and lights the year volumes it passes.
 * In the dark theme the same sheet reads as a patient monitor.
 */

const W = 1200;
const MID = 70;

/** One calibration pulse, then sinus beats. Mirrored for right-to-left reading. */
function ecgPath(rtl: boolean) {
    const X = (x: number) => (rtl ? W - x : x).toFixed(1);
    const p: string[] = [];
    const M = (x: number, y: number) => p.push(`M${X(x)} ${y}`);
    const L = (x: number, y: number) => p.push(`L${X(x)} ${y}`);
    const Q = (cx: number, cy: number, x: number, y: number) => p.push(`Q${X(cx)} ${cy} ${X(x)} ${y}`);
    M(0, MID); L(40, MID);
    L(40, MID - 40); L(72, MID - 40); L(72, MID); // 1 mV calibration square
    L(130, MID);
    for (let x = 130; x + 260 <= W; x += 260) {
        L(x + 18, MID); Q(x + 31, MID - 12, x + 44, MID); // P
        L(x + 62, MID); L(x + 69, MID + 8); L(x + 79, MID - 54); L(x + 89, MID + 22); L(x + 97, MID); // QRS
        L(x + 122, MID); Q(x + 145, MID - 22, x + 168, MID); // T
        L(x + 260, MID);
    }
    L(W, MID);
    return p.join(" ");
}

type Props = {
    title: string;
    sub: string;
    rtl: boolean;
    strip: React.ReactNode;
    children: React.ReactNode; // the shelf of year volumes
};

export function EcgHero({ title, sub, rtl, strip, children }: Props) {
    const root = useRef<HTMLElement>(null);
    const d = ecgPath(rtl);

    useGSAP(() => {
        const el = root.current!;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const ink = el.querySelector<HTMLElement>(".mk-ecg-ink")!;
        const trace = el.querySelector<HTMLElement>(".mk-ecg-trace")!;
        const base = el.querySelector<SVGPathElement>(".mk-ecg-base")!;
        const run = el.querySelector<SVGPathElement>(".mk-ecg-run")!;
        const dot = el.querySelector<SVGGElement>(".mk-ecg-dot")!;
        const bar = el.querySelector<HTMLElement>(".mk-ecg-bar")!;
        const vols = () => Array.from(el.querySelectorAll<HTMLElement>(".mk-vol"));

        if (reduce) {
            gsap.set([run, dot, bar], { autoAlpha: 0 });
            return;
        }

        // ---- intro: the sweep prints the trace and inks the title ----
        const clipTo = (node: HTMLElement, sweepScreen: number) => {
            const r = node.getBoundingClientRect();
            const shown = Math.min(r.width, Math.max(0, rtl ? r.right - sweepScreen : sweepScreen - r.left));
            const hide = r.width - shown;
            node.style.clipPath = rtl ? `inset(-40px 0 -40px ${hide}px)` : `inset(-40px ${hide}px -40px 0)`;
        };
        const state = { p: 0 };
        const paint = () => {
            const hr = el.getBoundingClientRect();
            const travel = hr.width + 80;
            const x = state.p * travel - 40; // from the start edge
            el.style.setProperty("--sweep", `${x}px`);
            const screen = rtl ? hr.right - x : hr.left + x;
            clipTo(ink, screen);
            clipTo(trace, screen);
        };
        paint();

        const intro = gsap.timeline({ defaults: { ease: "expo.out" } });
        intro
            .fromTo(bar, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: "none" }, 0)
            .to(state, { p: 1, duration: 2.6, ease: "power2.inOut", onUpdate: paint }, 0)
            .to(bar, { autoAlpha: 0, duration: 0.4, ease: "none" }, 2.35)
            .from(".mk-ecg-sub", { y: 18, autoAlpha: 0, duration: 1, clearProps: "all" }, 1.5)
            .from(vols(), { y: 70, autoAlpha: 0, duration: 1.2, stagger: 0.08, clearProps: "transform,opacity,visibility" }, 1.1)
            .from(".mk-plank", { scaleX: 0, duration: 1.4, clearProps: "transform" }, 0.9)
            .add(() => { ink.style.clipPath = ""; trace.style.clipPath = ""; });

        // ---- loop: a light runs the trace and wakes each volume it passes ----
        const glow = (sx: number) => {
            for (const v of vols()) {
                const r = v.getBoundingClientRect();
                const k = Math.max(0, 1 - Math.abs(sx - (r.left + r.width / 2)) / (r.width * 1.4));
                v.style.setProperty("--pulse", k.toFixed(3));
            }
        };
        gsap.set(run, { drawSVG: "0% 0%" });
        gsap.set(dot, { autoAlpha: 0 });
        const loop = gsap.timeline({ repeat: -1, repeatDelay: 1.4, delay: 3, defaults: { ease: "none" } });
        loop
            .fromTo(run, { drawSVG: "0% 0%" }, { drawSVG: "93% 100%", duration: 4.6 }, 0)
            .to(dot, { autoAlpha: 1, duration: 0.3 }, 0)
            .to(dot, {
                duration: 4.6,
                motionPath: { path: base, align: base, alignOrigin: [0.5, 0.5] },
                onUpdate: () => {
                    const r = dot.getBoundingClientRect();
                    glow(r.left + r.width / 2);
                },
            }, 0)
            .to(dot, { autoAlpha: 0, duration: 0.3 }, 4.3)
            .to(run, { drawSVG: "100% 100%", duration: 0.35 }, 4.6)
            .add(() => glow(-9999));

        return () => {
            ink.style.clipPath = "";
            trace.style.clipPath = "";
            vols().forEach(v => v.style.removeProperty("--pulse"));
        };
    }, { scope: root, dependencies: [rtl], revertOnUpdate: true });

    return (
        <section className="mk-ecg" ref={root}>
            <div className="mk-ecg-strip">{strip}</div>
            <h1 className="mk-ecg-title">
                <span className="mk-ecg-ghost" aria-hidden="true">{title}</span>
                <span className="mk-ecg-ink">{title}</span>
            </h1>
            <div className="mk-ecg-trace" aria-hidden="true">
                <svg viewBox={`0 0 ${W} 120`} preserveAspectRatio="xMidYMid slice">
                    <defs>
                        <filter id="mkDotBlur" x="-100%" y="-100%" width="300%" height="300%">
                            <feGaussianBlur stdDeviation="7" />
                        </filter>
                    </defs>
                    <path className="mk-ecg-base" d={d} fill="none" />
                    <path className="mk-ecg-run" d={d} fill="none" />
                    <g className="mk-ecg-dot">
                        <circle r="13" className="halo" filter="url(#mkDotBlur)" />
                        <circle r="4" className="core" />
                    </g>
                </svg>
            </div>
            <div className="mk-ecg-foot">
                <p className="mk-ecg-sub">{sub}</p>
                <div className="mk-shelf-wrap">{children}</div>
            </div>
            <div className="mk-plank" aria-hidden="true" />
            <span className="mk-ecg-bar" aria-hidden="true" />
        </section>
    );
}

export default EcgHero;
