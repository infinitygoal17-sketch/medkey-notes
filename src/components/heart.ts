/* A heart made of dots, on plain WebGL (no library): the shape is a few rounded solids melted together,
   its surface is sampled into points, and the points beat, turn, gather with the scroll and part around
   the finger. */

type V = [number, number, number];
type Part = { a: V; b: V; ra: number; rb: number; vessel?: boolean };
const PARTS: Part[] = [
    { a: [.1, .06, -.06], b: [.44, -.76, .1], ra: .62, rb: .22 },            // left ventricle, down to the apex
    { a: [-.26, .06, .2], b: [.26, -.6, .26], ra: .46, rb: .22 },            // right ventricle
    { a: [-.6, .34, .02], b: [-.54, .08, .04], ra: .33, rb: .32 },           // right atrium
    { a: [.24, .44, -.36], b: [-.1, .44, -.36], ra: .34, rb: .3 },           // left atrium
    { a: [.62, .42, .04], b: [.5, .28, .16], ra: .13, rb: .16 },             // its appendage
    { a: [-.1, .42, .12], b: [-.2, .92, .08], ra: .2, rb: .19, vessel: true },   // aorta: up, over, down
    { a: [-.2, .92, .08], b: [-.06, 1.16, 0], ra: .19, rb: .19, vessel: true },
    { a: [-.06, 1.16, 0], b: [.22, 1.2, -.16], ra: .19, rb: .18, vessel: true },
    { a: [.22, 1.2, -.16], b: [.44, .98, -.34], ra: .18, rb: .165, vessel: true },
    { a: [.44, .98, -.34], b: [.46, .5, -.5], ra: .165, rb: .14, vessel: true },
    { a: [-.1, 1.26, -.02], b: [-.16, 1.46, -.03], ra: .07, rb: .055, vessel: true },
    { a: [.1, 1.3, -.1], b: [.11, 1.5, -.1], ra: .055, rb: .045, vessel: true },
    { a: [.26, 1.28, -.18], b: [.33, 1.46, -.19], ra: .055, rb: .045, vessel: true },
    { a: [.06, .34, .36], b: [.26, .76, .16], ra: .22, rb: .18, vessel: true },  // pulmonary trunk and branches
    { a: [.26, .76, .16], b: [.8, .84, -.14], ra: .13, rb: .1, vessel: true },
    { a: [-.56, .5, -.04], b: [-.52, 1.08, -.06], ra: .145, rb: .135, vessel: true }, // vena cava
    { a: [-.54, 0, -.2], b: [-.54, -.42, -.26], ra: .14, rb: .12, vessel: true },
];
/* the arteries that run over the front of the heart */
const LINES: V[][] = [
    [[.24, .4, .5], [.3, .14, .66], [.38, -.16, .6], [.46, -.46, .46], [.5, -.82, .3]],
    [[.31, .1, .66], [.54, -.04, .52], [.68, -.24, .34], [.68, -.48, .22]],
    [[.38, -.16, .6], [.18, -.32, .66], [.02, -.5, .52]],
    [[-.12, .4, .5], [-.3, .22, .66], [-.44, 0, .56], [-.36, -.26, .5], [-.12, -.52, .46]],
    [[-.42, .02, .58], [-.16, -.12, .7], [.02, -.2, .68]],
];

const cap = (p: V, q: Part) => {
    const bx = q.b[0] - q.a[0], by = q.b[1] - q.a[1], bz = q.b[2] - q.a[2], px = p[0] - q.a[0], py = p[1] - q.a[1], pz = p[2] - q.a[2];
    const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (q.ra + (q.rb - q.ra) * h);
};
function field(p: V) {
    let d = 9, vessel = false, near = 9;
    for (const q of PARTS) {
        const e = cap(p, q); if (e < near) { near = e; vessel = !!q.vessel; }
        const k = q.vessel ? .05 : .11, h = Math.max(k - Math.abs(d - e), 0) / k;
        d = Math.min(d, e) - h * h * k * .25;
    }
    return { d, vessel };
}
const normal = (p: V): V => {
    const e = .012, g = [0, 1, 2].map(i => { const a = [...p] as V, b = [...p] as V; a[i] += e; b[i] -= e; return field(a).d - field(b).d; }), l = Math.hypot(g[0], g[1], g[2]) || 1;
    return [g[0] / l, g[1] / l, g[2] / l];
};
const settle = (p: V, steps = 3) => { let n: V = [0, 0, 1]; for (let i = 0; i < steps; i++) { n = normal(p); const d = field(p).d; p = [p[0] - n[0] * d, p[1] - n[1] * d, p[2] - n[2] * d]; } return { p, n }; };

function sample(count: number) {
    const out: number[] = []; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; // the same heart every time
    const put = (p: V, n: V, kind: number) => out.push(...p, ...n, kind, rnd());
    for (let made = 0, tries = 0; made < count && tries < count * 30; tries++) {
        const q: V = [-1.02 + rnd() * 2, -1.08 + rnd() * 2.66, -.85 + rnd() * 1.7], f = field(q);
        if (Math.abs(f.d) > .09) continue;
        const { p, n } = settle(q, 2); put(p, n, f.vessel ? 1 : 0); made++;
    }
    for (const l of LINES) for (let i = 0; i < l.length - 1; i++) for (let k = 0; k < 46; k++) {
        const t = k / 46, j = (rnd() - .5) * .022, { p, n } = settle([0, 1, 2].map(c => l[i][c] + (l[i + 1][c] - l[i][c]) * t + j) as V);
        put([p[0] + n[0] * .012, p[1] + n[1] * .012, p[2] + n[2] * .012], n, 2);
    }
    return new Float32Array(out);
}

const VERT = `attribute vec3 a_p,a_n; attribute vec2 a_k; uniform vec2 u_rot,u_view; uniform vec3 u_ptr; uniform float u_g,u_t,u_px,u_beat; varying float v_a,v_k;
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);} mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
void main(){ float sd=a_k.y, g=smoothstep(sd*.45,.55+sd*.45,u_g);
 vec3 far=vec3(sin(sd*913.)*2.6,cos(sd*547.)*1.9+sin(u_t*.25+sd*40.)*.12,sin(sd*331.)*1.6);
 float low=smoothstep(1.,-.6,a_p.y); vec3 p=a_p-a_n*u_beat*.055*(.35+low)-vec3(.02,.24,0.); p*=1.-u_beat*.025;
 mat3 r=rx(u_rot.y)*ry(u_rot.x); p=r*mix(far,p,g); vec3 n=r*a_n;
 float w=4.6/(4.6-p.z); vec2 q=p.xy*w; vec2 d=q-u_ptr.xy; float l=length(d)+.001, push=u_ptr.z*exp(-l*l*5.); q+=d/l*push*.24+vec2(-d.y,d.x)*push*.7; w+=push*.5;
 gl_Position=vec4(q*u_view,0.,1.); v_k=a_k.x; float face=smoothstep(-.35,.75,n.z), lit=.42+.62*max(0.,dot(n,normalize(vec3(-.55,.6,.75))));
 v_a=mix(.5*(1.-sd*.6),mix(.05,lit,face)+step(1.5,a_k.x)*.35*face,g); gl_PointSize=u_px*w*(a_k.x>1.5?1.3:.6+sd*.5)*mix(.8,1.,face)*mix(.75,1.15,lit); }`;
const FRAG = `precision mediump float; varying float v_a,v_k; uniform vec3 u_c0,u_c1,u_c2;
void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.36,d)*v_a; vec3 c=v_k>1.5?u_c2:v_k>.5?u_c1:u_c0; gl_FragColor=vec4(c*a,a); }`;

const rgb = (css: string): V => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!; c.fillStyle = css; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; };

export function heart(canvas: HTMLCanvasElement, still: boolean) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true }); if (!gl) return null;
    const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram()!; gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    const pts = sample(innerWidth < 700 ? 9000 : 15000), n = pts.length / 8;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
    ([['a_p', 3, 0], ['a_n', 3, 12], ['a_k', 2, 24]] as const).forEach(([k, c, o]) => { const l = gl.getAttribLocation(pr, k); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, o); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = (k: string) => gl.getUniformLocation(pr, k), U = { rot: u('u_rot'), view: u('u_view'), ptr: u('u_ptr'), g: u('u_g'), t: u('u_t'), px: u('u_px'), beat: u('u_beat') };
    const paint = () => { const s = getComputedStyle(canvas); ['--h0', '--h1', '--h2'].forEach((v, i) => gl.uniform3fv(u(`u_c${i}`), rgb(s.getPropertyValue(v).trim() || '#0a7d86'))); };
    let W = 1, H = 1, unit = 1, g = still ? 1 : 0, yaw = -.25, spin = 0, on = false, raf = 0, px = 9, py = 9, pz = 0, want = 0, drag: number | null = null, last = 0;
    const size = () => { const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; gl.viewport(0, 0, canvas.width, canvas.height); unit = Math.min(H / 3.05, W / 2.1); gl.uniform2f(U.view, unit / (W / 2), unit / (H / 2)); gl.uniform1f(U.px, Math.max(1.7, unit * .0165) * d); };
    const bump = (t: number, at: number, w: number) => Math.exp(-((t - at) ** 2) / w);
    const draw = (ms: number) => {
        const t = ms / 1000, top = canvas.getBoundingClientRect().top, goal = still ? 1 : Math.min(1, Math.max(0, (innerHeight * .92 - top) / (innerHeight * .5)));
        const f = Math.min(8, Math.max(1, (ms - last) / 16.7)); last = ms; g += (goal - g) * (1 - .91 ** f); pz += (want - pz) * (1 - .9 ** f); spin *= .95; if (drag === null) yaw += spin;
        const b = (t % 1.2) / 1.2, beat = still ? 0 : (bump(b, .16, .0022) + bump(b, .36, .003) * .55) * g;
        gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(U.rot, yaw + (still ? 0 : Math.sin(t * .35) * .5), .08); gl.uniform3f(U.ptr, px, py, pz); gl.uniform1f(U.g, g); gl.uniform1f(U.t, t); gl.uniform1f(U.beat, beat);
        gl.drawArrays(gl.POINTS, 0, n);
    };
    const loop = (ms: number) => { draw(ms); raf = on ? requestAnimationFrame(loop) : 0; };
    const at = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); px = (e.clientX - r.left - W / 2) / unit; py = -(e.clientY - r.top - H / 2) / unit; };
    const move = (e: PointerEvent) => { at(e); want = 1; if (drag !== null) { spin = (e.clientX - drag) * .008; yaw += spin; drag = e.clientX; } };
    const down = (e: PointerEvent) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); move(e); }, up = () => { drag = null; want = 0; };
    if (!still) { canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => canvas.addEventListener(k, up)); }
    const ro = new ResizeObserver(() => { size(); if (!on) draw(0); }); size(); paint(); draw(0); ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting && !still; if (on && !raf) raf = requestAnimationFrame(loop); }, { rootMargin: '60px' }); io.observe(canvas);
    const mo = new MutationObserver(() => { paint(); draw(performance.now()); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { on = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
}
