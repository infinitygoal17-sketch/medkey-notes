import { useEffect, useRef } from 'react';
import {
    WebGLRenderer, Scene, OrthographicCamera, InstancedMesh, BoxGeometry, MeshLambertMaterial,
    DirectionalLight, AmbientLight, Object3D, Color, InstancedBufferAttribute,
} from 'three';

/**
 * CubeWord: the word "MedKey" built from small cubes, drawn behind the hero.
 * The word is sampled from an offscreen 2D canvas, one box per lit cell, drawn with one
 * InstancedMesh. Each box rests tilted a little so a darker face catches the light and the
 * field reads like scales. The pointer lifts, turns and recolours the boxes near it.
 * Touch and reduced-motion get a slow wave instead of hover. Pointer events are off.
 */

const WORD = 'MedKey';
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i: number) => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };

function cssColor(name: string, fallback: string) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return new Color(v || fallback);
}

export default function CubeWord({ host }: { host: HTMLElement }) {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current!;
        const coarse = window.matchMedia('(hover: none)').matches;
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const auto = coarse; // wave only where there is no pointer; with a mouse, only hover lights the cubes
        let renderer: WebGLRenderer;
        try { renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); }
        catch { return; }
        renderer.setClearColor(0x000000, 0);
        const scene = new Scene();
        const camera = new OrthographicCamera(-1, 1, 1, -1, -400, 400);
        camera.position.z = 200;
        const key = new DirectionalLight(0xffffff, 2.2); key.position.set(-0.6, 0.8, 1);
        const fill = new DirectionalLight(0xffffff, 0.35); fill.position.set(0.8, -0.5, 0.6);
        scene.add(key, fill, new AmbientLight(0xffffff, 0.55));
        const geo = new BoxGeometry(1, 1, 1);
        const mat = new MeshLambertMaterial({ color: 0xffffff });

        let mesh: InstancedMesh | null = null;
        let N = 0, W = 0, H = 0, cell = 8;
        let px: Float32Array, py: Float32Array, rx: Float32Array, ry: Float32Array, heat: Float32Array, seed: Float32Array;
        let baseC = new Color(), accC = new Color(), inkC = new Color();
        const dummy = new Object3D();
        const col = new Color(), tmp = new Color();
        const ptr = { x: -1e4, y: -1e4, active: false };
        let raf = 0, visible = true, last = 0, running = false, frames = 0, tStart = 0;

        const readTheme = () => {
            const bg = cssColor('--bg', '#fbfaf6'); inkC = cssColor('--ink', '#12212f'); accC = cssColor('--acc', '#0a8f98');
            const dark = bg.getHSL({ h: 0, s: 0, l: 0 }).l < 0.4;
            baseC = bg.clone().lerp(inkC, dark ? 0.2 : 0.16);
            (mat as any)._dark = dark;
        };

        const build = () => {
            const r = host.getBoundingClientRect();
            W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
            canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
            camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2; camera.updateProjectionMatrix();
            // sample the word
            const tw = Math.min(W * 0.9, 1000);
            const lines = W < 600 ? ['Med', 'Key'] : [WORD];   // phones stack the word so the letters stay big and clear
            const target = W < 600 ? 30 : 62;            // cubes across the widest line
            cell = tw / target;
            const cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
            const SS = 8;                                 // supersample so strokes come out solid
            const off = document.createElement('canvas'); off.width = cols * SS; off.height = rows * SS;
            const g = off.getContext('2d', { willReadFrequently: true })!;
            const face = 'Inter, "Helvetica Neue", Arial, sans-serif';
            let fs = rows * SS * 0.4;
            g.font = `700 ${fs}px ${face}`;
            const widest = Math.max(...lines.map(l => g.measureText(l).width));
            fs = fs * (tw / cell * SS) / widest;
            g.font = `700 ${fs}px ${face}`;
            g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#000';
            g.lineWidth = fs * 0.035; g.lineJoin = 'round'; g.strokeStyle = '#000';
            const capH = g.measureText('M').actualBoundingBoxAscent;
            const lh = fs * 0.98;
            lines.forEach((l, k) => {
                const yb = rows * SS / 2 + (k - (lines.length - 1) / 2) * lh + capH / 2 - (lines.length === 1 ? fs * 0.1 : 0);
                g.strokeText(l, cols * SS / 2, yb); g.fillText(l, cols * SS / 2, yb);
            });
            const data = g.getImageData(0, 0, cols * SS, rows * SS).data;
            const pts: number[] = [];
            for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
                let sum = 0;
                for (let yy = 0; yy < SS; yy++) for (let xx = 0; xx < SS; xx++) sum += data[(((y * SS + yy) * cols * SS) + x * SS + xx) * 4 + 3];
                if (sum / (SS * SS * 255) > 0.45) pts.push(x, y);
            }
            N = pts.length / 2;
            px = new Float32Array(N); py = new Float32Array(N); rx = new Float32Array(N); ry = new Float32Array(N); heat = new Float32Array(N); seed = new Float32Array(N);
            const ox = (W - cols * cell) / 2, oy = (H - rows * cell) / 2;
            for (let i = 0; i < N; i++) {
                px[i] = ox + (pts[i * 2] + 0.5) * cell - W / 2;
                py[i] = H / 2 - (oy + (pts[i * 2 + 1] + 0.5) * cell);
                seed[i] = hash(i + 1);
            }
            if (mesh) { scene.remove(mesh); mesh.dispose(); }
            mesh = new InstancedMesh(geo, mat, N);
            mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(N * 3), 3);
            mesh.frustumCulled = false;
            scene.add(mesh);
            readTheme();
            start();
        };

        const frame = (t: number) => {
            raf = 0;
            if (!mesh || !visible || document.hidden) { running = false; return; }
            const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
            const time = t / 1000;
            if (!tStart) tStart = t;
            // pointer source
            let X = ptr.x, Y = ptr.y, act = ptr.active;
            if (auto) {
                const sp = reduce ? 0.12 : 0.22;
                X = Math.sin(time * sp * 2) * W * 0.42 + Math.sin(time * 0.31) * W * 0.05;
                Y = Math.sin(time * sp * 1.3 + 1) * H * 0.18;
                act = true;
            }
            const R = Math.max(70, Math.min(150, W * 0.14));
            let moving = false;
            const dark = (mat as any)._dark as boolean;
            for (let i = 0; i < N; i++) {
                const dx = px[i] - X, dy = py[i] - Y;
                const d = Math.sqrt(dx * dx + dy * dy);
                const tgt = act ? 1 - smooth(R * 0.15, R, d) : 0;
                const k = tgt > heat[i] ? 1 - Math.exp(-dt * 14) : 1 - Math.exp(-dt * 2.6);
                heat[i] += (tgt - heat[i]) * k;
                if (heat[i] > 0.004) moving = true;
                const h = heat[i];
                // resting scale-like tilt: neighbours alternate a little; plus slow shimmer
                const s = seed[i];
                const idle = Math.sin(time * 0.6 + s * 6.28) * 0.06;
                const bx = (s - 0.5) * 0.34 + idle;
                const by = (hash(i + 77) - 0.5) * 0.34 - idle;
                // hovered cubes turn away from the pointer so the dark face shows
                const nx = d > 0.01 ? dx / d : 0, ny = d > 0.01 ? dy / d : 0;
                rx[i] = bx + h * (-ny * 1.15 + Math.sin(time * 2 + s * 9) * 0.2);
                ry[i] = by + h * (nx * 1.15);
                dummy.position.set(px[i], py[i], h * cell * 1.6);
                dummy.rotation.set(rx[i], ry[i], h * (s - 0.5) * 0.8);
                const sc = cell * (0.94 + h * 0.06);
                dummy.scale.set(sc, sc, cell * 0.7);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
                // colour: rest tone, then accent shifting toward ink/hue per cube
                col.copy(baseC);
                if (h > 0.003) {
                    tmp.copy(accC).offsetHSL((s - 0.5) * 0.14 + Math.sin(time * 0.8 + d * 0.02) * 0.04, 0.1, dark ? 0.04 : -0.02);
                    col.lerp(tmp, Math.min(1, h * 1.15));
                }
                // lambert shading scales colour, so lift rest colour a bit in light theme
                mesh.setColorAt(i, col);
            }
            mesh.instanceMatrix.needsUpdate = true;
            mesh.instanceColor!.needsUpdate = true;
            renderer.render(scene, camera);
            frames++;
            if (auto || ptr.active || moving) raf = requestAnimationFrame(frame);
            else running = false;
        };
        const start = () => { if (!running && visible) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } };

        const onMove = (e: PointerEvent) => {
            if (e.pointerType === 'touch') return;
            const r = host.getBoundingClientRect();
            ptr.x = e.clientX - r.left - W / 2; ptr.y = H / 2 - (e.clientY - r.top); ptr.active = true; start();
        };
        const onLeave = () => { ptr.active = false; start(); };
        if (!auto) { host.addEventListener('pointermove', onMove); host.addEventListener('pointerleave', onLeave); }
        const ro = new ResizeObserver(() => build()); ro.observe(host);
        const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }); io.observe(host);
        const mo = new MutationObserver(() => { readTheme(); start(); });
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'lang'] });
        const onVis = () => { if (!document.hidden) start(); };
        document.addEventListener('visibilitychange', onVis);
        (window as any).__cubeStats = () => ({ frames, N, cell, W, H, ms: performance.now() - tStart });
        build();
        document.fonts?.load('700 100px Inter').then(() => build()).catch(() => {});

        return () => {
            cancelAnimationFrame(raf); running = false;
            host.removeEventListener('pointermove', onMove); host.removeEventListener('pointerleave', onLeave);
            ro.disconnect(); io.disconnect(); mo.disconnect(); document.removeEventListener('visibilitychange', onVis);
            geo.dispose(); mat.dispose(); mesh?.dispose(); renderer.dispose();
        };
    }, [host]);

    return <canvas ref={ref} className="mk-cubes" aria-hidden="true" />;
}
