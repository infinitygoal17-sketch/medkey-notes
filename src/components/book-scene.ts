import {
    ACESFilmicToneMapping, AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight,
    DoubleSide, Euler, Group, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera,
    PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Raycaster, RepeatWrapping, Scene, ShadowMaterial,
    SRGBColorSpace, Vector2, Vector3, WebGLRenderer, type Material, type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';

/* The home page's one scene: the five years as five real books.
   Wide screens: they stand in a row. Tall screens: they lie in a pile with the spines to the
   reader, so every year's name is read straight. The page's heartbeat (src/ecg.tsx) runs under
   them and calls thump(): each book answers as it goes by.
   open(year) takes the book off the shelf, opens it and goes into the page: the page colour is
   the site's own background, so the next route starts on the same sheet of paper. */

export type SceneText = { title: string[]; meta: string; label: string }; // per year: cover lines, module count, spine label
export type SceneOpts = {
    canvas: HTMLCanvasElement;
    spot: HTMLElement;             // the box in the layout the books should fill
    lang: 'ar' | 'en';
    text: SceneText[];             // five of them
    displayFont: string;           // the site's heading font, as resolved by the browser
    still: boolean;                // reduced motion
    onSlow?: () => void;           // this device cannot keep up
    steady?: boolean;              // never judge the device (tests)
    onBox: (i: number, box: { x: number; y: number; w: number; h: number }) => void; // where each book is on screen
    onHover: (i: number | null) => void;
};
export type BookScene = { open: (i: number, done: () => void) => void; focus: (i: number | null) => void; pick: (x: number, y: number) => number | null; point: (x: number, y: number) => void; setMeta: (meta: string[]) => void; thump: (i: number | null) => void; solo: (i: number | null) => void; dispose: () => void };

const W = 1.78, H = 2.5, C = 0.034;               // cover width, height, board thickness
const TH = [0.5, 0.46, 0.52, 0.44, 0.48];         // each book's thickness
const SC = [0.97, 1, 0.94, 0.985, 0.955];         // and its scale, so the row is not a ruler
const FOIL = '#f8e2ae';

/* One emblem per year, stamped on the cover (paths from Lucide, ISC licence). */
const EMBLEM: string[][] = [
    ['M17 10c.7-.7 1.69 0 2.5 0a2.5 2.5 0 1 0 0-5 .5.5 0 0 1-.5-.5 2.5 2.5 0 1 0-5 0c0 .81.7 1.8 0 2.5l-7 7c-.7.7-1.69 0-2.5 0a2.5 2.5 0 0 0 0 5c.28 0 .5.22.5.5a2.5 2.5 0 1 0 5 0c0-.81-.7-1.8 0-2.5Z'],
    ['M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5', 'M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27'],
    ['M6 18h8', 'M3 22h18', 'M14 22a7 7 0 1 0 0-14h-1', 'M9 14h2', 'M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z', 'M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3'],
    ['M12 18V5', 'M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4', 'M17.997 5.125a4 4 0 0 1 2.526 5.77', 'M18 18a4 4 0 0 0 2-7.464', 'M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517', 'M6 18a4 4 0 0 1-2-7.464', 'M6.003 5.125a4 4 0 0 0-2.526 5.77', 'M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5'],
    ['M11 2v2', 'M5 2v2', 'M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1', 'M8 15a6 6 0 0 0 12 0v-3', 'M22 10a2 2 0 1 1-4 0a2 2 0 1 1 4 0'],
];

const css = (name: string, fallback: string) => new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback);
const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/* Everything printed is drawn twice: once in colour, once as a metal/roughness map, so the
   foil really is metal and catches the light while the cloth stays matt. */
type Print = { ctx: CanvasRenderingContext2D; ink: string };
function printed(w: number, h: number, cloth: Color, draw: (p: Print) => void, aniso: number) {
    const col = canvasOf(w, h), mr = canvasOf(w, h);
    const a = col.getContext('2d')!, b = mr.getContext('2d')!;
    a.fillStyle = '#' + cloth.getHexString(); a.fillRect(0, 0, w, h);
    const g = a.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.16)');
    a.fillStyle = g; a.fillRect(0, 0, w, h);
    b.fillStyle = 'rgb(0,205,0)'; b.fillRect(0, 0, w, h);
    draw({ ctx: a, ink: FOIL }); draw({ ctx: b, ink: 'rgb(0,105,150)' });
    const map = new CanvasTexture(col); map.colorSpace = SRGBColorSpace; map.anisotropy = aniso;
    const surf = new CanvasTexture(mr); surf.anisotropy = aniso;
    return { map, surf };
}
function ecg(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, a: number) {
    const k = w / 120;
    ctx.beginPath();
    [[0, 0], [38, 0], [42, -.18], [46, 0], [52, 0], [55, .18], [60, -1], [65, .4], [69, 0], [82, 0], [88, -.28], [95, 0], [120, 0]]
        .forEach(([px, py], i) => (i ? ctx.lineTo(x + px * k, y + py * a) : ctx.moveTo(x, y)));
    ctx.stroke();
}

function linen() {
    const n = 96, c = canvasOf(n, n), x = c.getContext('2d')!, d = x.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
        const v = 128 + ((i % 2) ? 26 : -26) * ((Math.floor(i / n) % 2) ? 1 : -1) + (Math.random() - .5) * 60;
        d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(9, 12);
    return t;
}
function pageEdges() {
    const c = canvasOf(8, 256), x = c.getContext('2d')!;
    x.fillStyle = '#f1ede2'; x.fillRect(0, 0, 8, 256);
    for (let y = 0; y < 256; y += 2) { x.fillStyle = `rgba(110,98,74,${.08 + Math.random() * .22})`; x.fillRect(0, y, 8, 1); }
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = RepeatWrapping;
    return t;
}

/* A rounded spine: a strip bent outwards. u runs along the book's height, v across its thickness,
   so the lettering is drawn straight on a wide canvas. */
function spineGeometry(t: number, dir: number) {
    const n = 14, bulge = 0.085, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) {
        const a = (i / n - .5) * Math.PI, z = Math.sin(a) * t / 2, x = dir * (W / 2 + Math.cos(a) * bulge);
        for (const y of [-H / 2, H / 2]) { pos.push(x, y, z); uv.push(dir > 0 ? (y + H / 2) / H : 1 - (y + H / 2) / H, (z + t / 2) / t); }
    }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
}

type Book = {
    root: Group; hinge: Group; leaves: Group[]; hit: Mesh; page: MeshBasicMaterial; head: MeshBasicMaterial;
    home: { p: Vector3; q: Quaternion; s: number }; out: { p: Vector3; q: Quaternion };
    hop: number; vel: number; lift: number; want: number;
};

export async function createBookScene(o: SceneOpts): Promise<BookScene> {
    const { canvas, spot, lang, still } = o;
    const dir = lang === 'ar' ? 1 : -1; // Arabic books are bound on the right
    const coarse = matchMedia('(hover: none)').matches;
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    const dpr = devicePixelRatio || 1; renderer.setPixelRatio(Math.min(dpr, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    /* The covers are lettered in the site's own fonts: wait for them, but not for ever. */
    const face = o.displayFont;
    /* only weights the page itself already uses, so the scene downloads no font of its own */
    const small = lang === 'ar' ? `'IBM Plex Sans Arabic', sans-serif` : `Inter, sans-serif`;
    await Promise.race([
        Promise.all([document.fonts.load(`80px ${face}`, o.text[0].title.join(' ')), document.fonts.load(`600 40px ${small}`, 'MedKey ' + o.text[0].title[0])]),
        new Promise(r => setTimeout(r, 1800)),
    ]).catch(() => {});

    const scene = new Scene();
    const cam = new PerspectiveCamera(28, 1, 0.05, 60);
    const pm = new PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = 0.42;

    const key = new DirectionalLight(0xfff6e8, 2.5);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: .5, far: 22 });
    scene.add(key, key.target, new AmbientLight(0xffffff, 0.35));
    const glow = coarse ? null : new PointLight(0xffffff, 0, 5.5, 1.6); // the beat's light on the covers
    if (glow) scene.add(glow);
    const floorMat = new ShadowMaterial({ opacity: .2, depthWrite: false });
    const floor = new Mesh(new PlaneGeometry(60, 30), floorMat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

    const bump = linen(), edge = pageEdges();
    const trash: { dispose: () => void }[] = [bump, edge, env, pm, floorMat, floor.geometry];
    const keep = <T extends { dispose: () => void }>(x: T) => { trash.push(x); return x; };

    /* ---- colours: one family, from the accent down to near-ink ---- */
    const books: Book[] = [];
    let accent = new Color(), bg = new Color(), dark = false;
    const cloths: MeshStandardMaterial[][] = [];
    const clothOf = (i: number) => {
        const base = css('--acc-btn', '#0a7b84'), deep = dark ? new Color('#16232c') : new Color('#10212e');
        return base.clone().lerp(deep, [0, .3, .54, .74, .9][i]);
    };
    const readTheme = () => {
        accent = css('--acc', '#0a8f98'); bg = css('--bg', '#ffffff');
        dark = bg.getHSL({ h: 0, s: 0, l: 0 }).l < .35;
        floorMat.opacity = dark ? .5 : .2;
        glow?.color.copy(accent.clone().lerp(new Color('#ffffff'), .25));
    };
    readTheme();

    const drawCover = (i: number) => (p: Print) => {
        const c = p.ctx, w = 712, h = 1000; c.save();
        c.strokeStyle = c.fillStyle = p.ink; c.lineCap = c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 3; c.strokeRect(44, 44, w - 88, h - 88);
        c.lineWidth = 1.5; c.strokeRect(56, 56, w - 112, h - 112);
        c.direction = 'ltr'; c.font = `600 34px ${small}`; c.fillText('MedKey', w / 2, 112);
        const s = 10.4; c.save(); c.translate(w / 2 - 12 * s, 178); c.scale(s, s); c.lineWidth = .82;
        EMBLEM[i].forEach(d => c.stroke(new Path2D(d))); c.restore();
        c.direction = lang === 'ar' ? 'rtl' : 'ltr';
        const T = o.text[i].title; const size = lang === 'ar' ? 128 : 112;
        c.font = `${lang === 'ar' ? 400 : 600} ${size}px ${face}`;
        T.forEach((line, k) => { let f = size; while (c.measureText(line).width > w - 150 && f > 40) { f -= 4; c.font = `${lang === 'ar' ? 400 : 600} ${f}px ${face}`; } c.lineWidth = 2; c.strokeText(line, w / 2, 545 + k * size * 1.12); c.fillText(line, w / 2, 545 + k * size * 1.12); });
        c.lineWidth = 5; ecg(c, 120, 830, w - 240, 56);
        c.font = `600 34px ${small}`; c.fillText(o.text[i].meta, w / 2, 900);
        c.restore();
    };
    const drawSpine = (i: number, t: number) => (p: Print) => {
        const w = 1280, h = Math.round(1280 * t / H), c = p.ctx, ar = lang === 'ar'; c.save();
        c.strokeStyle = c.fillStyle = p.ink; c.lineCap = c.lineJoin = 'round'; c.textBaseline = 'middle';
        for (const x of [58, 70, w - 58, w - 70]) { c.lineWidth = 3; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
        const near = ar ? w - 110 : 110, far = ar ? 110 : w - 110;
        c.direction = ar ? 'rtl' : 'ltr'; c.textAlign = 'start';
        let f = Math.round(h * (ar ? .56 : .5)); c.font = `${ar ? 400 : 600} ${f}px ${face}`;
        c.lineWidth = 2; c.strokeText(o.text[i].label, near, h * .5); c.fillText(o.text[i].label, near, h * .5);
        const room = w - 220 - 70 - c.measureText(o.text[i].label).width;
        c.textAlign = 'end'; c.font = `600 ${Math.round(h * .2)}px ${small}`;
        /* never into the title: a long count gets smaller */
        for (let m = h * .2; c.measureText(o.text[i].meta).width > room && m > h * .11;) c.font = `600 ${Math.round(m -= 2)}px ${small}`;
        c.fillText(o.text[i].meta, far, h * .5);
        c.restore();
        return f;
    };

    const spineH = (t: number) => Math.round(1280 * t / H);
    const paint = (i: number) => {
            const b = books[i], t = TH[i], cloth = clothOf(i);
            const [coverM, spineM, plain] = cloths[i];
            for (const m of [coverM, spineM]) { m.map?.dispose(); m.metalnessMap?.dispose(); }
            const cv = printed(712, 1000, cloth, drawCover(i), aniso), sp = printed(1280, spineH(t), cloth, drawSpine(i, t), aniso);
            coverM.map = cv.map; coverM.metalnessMap = coverM.roughnessMap = cv.surf;
            spineM.map = sp.map; spineM.metalnessMap = spineM.roughnessMap = sp.surf;
            plain.color.copy(cloth);
            b.page.color.copy(bg);
            b.head.map?.dispose(); b.head.map = null;
            [coverM, spineM, plain].forEach(m => { m.needsUpdate = true; });
    };
    /* The first page is only lettered for the book that is being opened. */
    const paintHead = (i: number) => {
        const b = books[i]; if (b.head.map) return;
        const hc = canvasOf(1024, 1440), hx = hc.getContext('2d')!;
        hx.fillStyle = '#' + css('--ink', '#12212f').getHexString(); hx.textAlign = 'center'; hx.textBaseline = 'middle'; hx.direction = lang === 'ar' ? 'rtl' : 'ltr';
        hx.font = `${lang === 'ar' ? 400 : 600} 150px ${face}`; hx.lineWidth = 2; hx.strokeStyle = hx.fillStyle; hx.strokeText(o.text[i].label, 512, 620, 860); hx.fillText(o.text[i].label, 512, 620, 860);
        hx.strokeStyle = '#' + accent.getHexString(); hx.lineWidth = 7; hx.lineCap = hx.lineJoin = 'round'; ecg(hx, 232, 800, 560, 74);
        const ht = new CanvasTexture(hc); ht.colorSpace = SRGBColorSpace; ht.anisotropy = aniso; b.head.map = ht; b.head.needsUpdate = true;
    };

    /* ---- build the five books ---- */
    const edgeMat = keep(new MeshStandardMaterial({ map: edge, roughness: .92, metalness: 0 }));
    const endpaper = keep(new MeshStandardMaterial({ color: '#efe6d2', roughness: .95 }));
    for (let i = 0; i < 5; i++) {
        const t = TH[i], root = new Group();
        const mk = () => keep(new MeshStandardMaterial({ roughness: 1, metalness: 1, bumpMap: bump, bumpScale: .55 }));
        const coverM = mk(), spineM = mk();
        const plain = keep(new MeshStandardMaterial({ roughness: .82, metalness: 0, bumpMap: bump, bumpScale: .55 }));
        cloths.push([coverM, spineM, plain]);
        const page = keep(new MeshBasicMaterial({ toneMapped: false }));
        const head = keep(new MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false }));

        const board = keep(new BoxGeometry(W, H, C));
        const back = new Mesh(board, plain); back.position.z = -(t - C) / 2;
        const block = new Mesh(keep(new BoxGeometry(W - .09, H - .11, t - 2 * C)), [edgeMat, edgeMat, edgeMat, edgeMat, page, page] as Material[]);
        block.position.x = dir * .03;
        const print = new Mesh(keep(new PlaneGeometry(W - .1, H - .12)), head); print.position.set(dir * .03, 0, t / 2 - C + .003); print.visible = false;
        const spine = new Mesh(keep(spineGeometry(t, dir)), spineM); spineM.side = DoubleSide;
        const hinge = new Group(); hinge.position.set(dir * W / 2, 0, (t - C) / 2);
        const front = new Mesh(board, [plain, plain, plain, plain, coverM, endpaper] as Material[]); front.position.x = -dir * W / 2;
        hinge.add(front);
        const leafGeo = keep(new PlaneGeometry(W - .1, H - .12));
        const leaves = [0, 1, 2].map(k => {
            const g = new Group(); g.position.set(dir * (W / 2 - .02), 0, t / 2 - C + .004 * (3 - k)); g.visible = false;
            const m = new Mesh(leafGeo, keep(new MeshStandardMaterial({ color: '#fffaf0', roughness: .95, side: DoubleSide, emissive: '#fffaf0', emissiveIntensity: .42 })));
            m.position.x = -dir * (W - .1) / 2; m.castShadow = true; g.add(m); return g;
        });
        const hit = new Mesh(keep(new BoxGeometry(W + .12, H, t)), keep(new MeshBasicMaterial({ visible: false }))); hit.userData.i = i;
        [back, block, spine, front].forEach(m => { m.castShadow = m.receiveShadow = true; });
        root.add(back, block, print, spine, hinge, hit, ...leaves);
        scene.add(root);
        books.push({ root, hinge, leaves, hit, page, head, home: { p: new Vector3(), q: new Quaternion(), s: SC[i] }, out: { p: new Vector3(), q: new Quaternion() }, hop: 0, vel: 0, lift: 0, want: 0 });
        (books[i] as Book & { print?: Mesh }).print = print;
    }
    /* One book at a time, giving the page a chance to answer in between. */
    const breathe = () => new Promise(r => setTimeout(r));
    for (let i = 0; i < 5; i++) {
        paint(i);
        for (const m of cloths[i].slice(0, 2)) for (const t of [m.map, m.metalnessMap]) if (t) { renderer.initTexture(t); await breathe(); }
    }

    /* ---- layout ---- */
    let pile = false, vw = 1, vh = 1, off = { x: 0, y: 0 }, camBase = new Vector3(), look = new Vector3();
    const view = { k: 1 }; // 1: books sit in the layout's spot; 0: centred on the whole screen (while opening)
    const applyView = () => { cam.setViewOffset(vw, vh, off.x * view.k, off.y * view.k, vw, vh); };
    const layout = () => {
        vw = innerWidth; vh = innerHeight; renderer.setSize(vw, vh, false);
        const r = spot.getBoundingClientRect();
        const whole = spot.parentElement!.getBoundingClientRect(); pile = whole.width / Math.max(1, whole.height) < 1.3; // the same question the stylesheet asks
        cam.aspect = vw / vh;
        const box: Vector3[] = [], gap = 1.62;
        const tan = Math.tan(MathUtils.degToRad(cam.fov / 2));
        if (pile) {
            let y = 0; const yaw = [-.05, .07, -.03, .05, -.02], sx = [.03, -.06, .05, -.03, .02];
            for (let i = 4; i >= 0; i--) {
                const s = SC[i], t = TH[i] * s;
                const m = new Matrix4().makeBasis(new Vector3(0, 0, dir), new Vector3(dir, 0, 0), new Vector3(0, 1, 0));
                const q = new Quaternion().setFromRotationMatrix(m).premultiply(new Quaternion().setFromEuler(new Euler(0, yaw[i], 0)));
                books[i].home.p.set(sx[i], y + t / 2, 0); books[i].home.q.copy(q);
                books[i].out.p.set(sx[i], y + t / 2 + .02, .34); books[i].out.q.copy(q);
                y += t + .012;
            }
            for (const x of [-1.32, 1.32]) for (const z of [-1, 1.7]) for (const yy of [-.05, y + .05]) box.push(new Vector3(x, yy, z === 1.7 && yy > 1 ? .95 : z));
            look.set(0, y * .46, .1); camBase.set(0, .5, 1).normalize();
            key.position.set(-1.6 * dir, 9, 5.4); key.target.position.set(0, 1, -.2);
        } else {
            for (let i = 0; i < 5; i++) {
                const n = 2 - i, x = dir * n * gap, h = H * SC[i];
                books[i].home.p.set(x, h / 2, -.12 * Math.abs(n) + (i % 2 ? .05 : 0));
                books[i].home.q.setFromEuler(new Euler(0, -dir * .56 - n * dir * .03, 0));
                books[i].out.p.set(x + dir * .1, h / 2 + .06, .55);
                books[i].out.q.setFromEuler(new Euler(0, -dir * .24, 0));
            }
            const gapEnd = 2 * gap + 1.02; for (const x of [-gapEnd, gapEnd]) for (const yy of [-.02, 2.62]) box.push(new Vector3(x, yy, yy < 0 ? 1.3 : 0));
            look.set(0, 1.2, 0); camBase.set(0, .2, 1).normalize();
            key.position.set(-1.8 * dir, 8.5, 7); key.target.position.set(0, .8, 0);
        }
        /* Back the camera off until the books fit the spot, then slide the picture so they sit in it. */
        let lo = 3, hi = 60;
        const fits = (d: number) => {
            cam.position.copy(look).addScaledVector(camBase, d); cam.lookAt(look); cam.updateMatrixWorld();
            let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
            for (const v of box) { const p = v.clone().applyMatrix4(cam.matrixWorldInverse); const X = p.x / -p.z / tan * vh / 2, Y = p.y / -p.z / tan * vh / 2; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
            return { w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
        };
        for (let k = 0; k < 26; k++) { const m = (lo + hi) / 2, f = fits(m); if (f.w > r.width || f.h > r.height) lo = m; else hi = m; }
        const f = fits(hi); camDist = hi; canvas.dataset.fit = `${f.w.toFixed(1)} ${f.h.toFixed(1)}`;
        off = { x: -(r.left + r.width / 2 - vw / 2) + f.cx, y: -(r.top + r.height / 2 - vh / 2) - f.cy };
        applyView(); cam.updateProjectionMatrix();
        place();
        report();
    };
    let camDist = 10;
    const tmpP = new Vector3(), tmpQ = new Quaternion();
    const place = () => books.forEach((b, i) => {
        if (i === opening) return;
        tmpP.lerpVectors(b.home.p, b.out.p, b.lift); tmpQ.slerpQuaternions(b.home.q, b.out.q, b.lift);
        b.root.position.copy(tmpP); b.root.position.y += b.hop + drop[i]; b.root.quaternion.copy(tmpQ);
        if (tilt[i]) b.root.rotateZ(tilt[i]);
        b.root.scale.setScalar(b.home.s);
    });
    /* plain objects, not arrays: gsap reads an array as a list of targets */
    const drop: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 }, tilt: Record<number, number> = { ...drop };
    let opening = -1;

    /* Tell the page where each book is, so the real links (keyboard, screen readers) sit on top of them. */
    const report = () => {
        scene.updateMatrixWorld();
        books.forEach((b, i) => {
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const t = TH[i];
            const m = new Matrix4().compose(b.home.p, b.home.q, new Vector3(b.home.s, b.home.s, b.home.s));
            for (const x of [-W / 2, W / 2]) for (const y of [-H / 2, H / 2]) for (const z of [-t / 2, t / 2]) {
                if (pile && x * dir < 0) continue; // the spine is what you see of a lying book
                const p = new Vector3(x, y, z).applyMatrix4(m).project(cam);
                const X = (p.x + 1) / 2 * vw, Y = (1 - p.y) / 2 * vh;
                x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
            }
            o.onBox(i, { x: x0, y: y0 + scrollY, w: x1 - x0, h: y1 - y0 });
        });
    };

    /* ---- input ---- */
    const ray = new Raycaster(), ndc = new Vector2(), aim = { x: 0, y: 0 }, sway = { x: 0, y: 0 };
    const pick = (x: number, y: number) => {
        ndc.set(x / vw * 2 - 1, 1 - y / vh * 2); ray.setFromCamera(ndc, cam);
        const h = ray.intersectObjects(books.map(b => b.hit), false)[0];
        return h ? (h.object.userData.i as number) : null;
    };
    let hover: number | null = null;
    const setHover = (i: number | null) => { if (hover === i) return; hover = i; books.forEach((b, k) => { b.want = k === i ? 1 : 0; }); o.onHover(i); if (still) { books.forEach(b => { b.lift = b.want; }); place(); draw(); } };
    const point = (x: number, y: number) => {
        if (opening >= 0) return;
        aim.x = x / vw - .5; aim.y = y / vh - .5;
        setHover(pick(x, y));
    };

    /* ---- the loop ---- */
    const draw = () => renderer.render(scene, cam);
    let raf = 0, last = performance.now(), drawn = 0;
    const due: Record<number, number> = {}; // when each book is to be lifted by the beat
    /* Watch the first seconds, once the page has settled. The picture stays sharp: a phone that saves power shows 30 frames
       a second, and that is fine. Really slow: a little less sharp. Still slow: hand the shelf back to its photograph. */
    let n = 0, sum = 0, ratio = renderer.getPixelRatio(), settled = !!o.steady; const least = Math.min(dpr, 1.5);
    const judge = (ms: number) => {
        if (settled || ms > 600 || opening >= 0) return;
        n++; if (n < 12) return;
        sum += ms; if (sum < 1200) return;
        const avg = sum / (n - 11); n = sum = 0;
        if (avg < 48) settled = true;
        else if (ratio > least) { ratio = least; renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false); }
        else { settled = true; if (avg > 70) o.onSlow?.(); }
    };
    const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        judge(now - last);
        if (dead) return;
        const dt = Math.min(.05, (now - last) / 1000); last = now;
        if (document.visibilityState !== 'visible') return;
        let moving = opening >= 0;
        if (glow && glow.intensity) { glow.intensity = glow.intensity < .02 ? 0 : glow.intensity * Math.exp(-dt * 3.4); moving = true; }
        books.forEach((b, i) => {
            if (due[i] && now >= due[i]) { due[i] = 0; if (opening < 0) b.vel += pile ? .5 : 1; }
            b.vel += (-b.hop * 120 - b.vel * 9) * dt; b.hop += b.vel * dt; if (b.hop < 0) { b.hop = 0; b.vel *= -.25; }
            if (b.hop < .0004 && Math.abs(b.vel) < .01) b.hop = b.vel = 0;
            const d = (b.want - b.lift) * Math.min(1, dt * 10); b.lift = Math.abs(b.want - b.lift) < .001 ? b.want : b.lift + d;
            if (b.hop || b.vel || b.lift !== b.want || drop[i]) moving = true;
        });
        /* the shadows are drawn again only when a book moves; the slow sway in between needs half the frames */
        if (moving || rested) renderer.shadowMap.needsUpdate = true;
        if (!moving && !rested && now - drawn < 30) return;
        rested = moving; const step = Math.min(.05, (now - drawn) / 1000); drawn = now;
        if (opening < 0) {
            const wob = coarse ? Math.sin(now / 2600) * .16 : aim.x;
            sway.x += (wob * .9 - sway.x) * Math.min(1, step * 3); sway.y += ((coarse ? 0 : aim.y) * .5 - sway.y) * Math.min(1, step * 3);
            cam.position.copy(look).addScaledVector(camBase, camDist); cam.position.x += sway.x; cam.position.y -= sway.y; cam.lookAt(look);
        }
        place(); draw();
    };
    let rested = true; // the last frame drawn still had something moving in it

    /* ---- take a book, open it, go in ---- */
    let tl: gsap.core.Timeline | null = null, dead = false;
    const open = (i: number, done: () => void) => {
        if (opening >= 0) return;
        if (still) { done(); return; }
        opening = i; hover = null;
        const b = books[i], print = (b as Book & { print?: Mesh }).print!;
        paintHead(i);
        const camP = cam.position.clone(), camQ = cam.quaternion.clone(), fwd = new Vector3(0, 0, -1).applyQuaternion(camQ);
        const tan = Math.tan(MathUtils.degToRad(cam.fov / 2)), T2 = TH[i] / 2;
        /* near: the whole book in view. deep: its first page is wider and taller than the screen. */
        const near = Math.max(H / (2 * tan * .74), (W * 1.12) / (2 * tan * cam.aspect * .9)) + T2;
        const deep = Math.min((H - .3) / (2 * tan), (W - .3) / (2 * tan * cam.aspect)) * .84 + T2;
        const from = { p: b.root.position.clone(), q: b.root.quaternion.clone(), s: b.root.scale.x }, st = { f: 0, z: near };
        const put = () => {
            const to = camP.clone().addScaledVector(fwd, st.z);
            /* centre on the page once it is open, not on the closed book */
            to.addScaledVector(new Vector3(1, 0, 0).applyQuaternion(camQ), -dir * .03);
            b.root.position.lerpVectors(from.p, to, st.f); b.root.position.y += Math.sin(Math.min(1, st.f) * Math.PI) * .35;
            b.root.quaternion.slerpQuaternions(from.q, camQ, st.f);
            b.root.scale.setScalar(from.s + (1 - from.s) * st.f);
        };
        b.leaves.forEach(l => { l.visible = true; }); print.visible = true;
        tl = gsap.timeline({ onComplete: () => { if (!dead) done(); } })
            .to(st, { f: 1, duration: .46, ease: 'power3.inOut', onUpdate: put }, 0)
            .to(view, { k: 0, duration: .46, ease: 'power3.inOut', onUpdate: applyView }, 0)
            .to(drop, { duration: .5, ease: 'power2.in', ...Object.fromEntries([0, 1, 2, 3, 4].map(k => [k, k === i ? 0 : -7])) }, 0)
            .to(b.hinge.rotation, { y: dir * 2.75, duration: .56, ease: 'power2.inOut' }, .34)
            .to(b.leaves.map(l => l.rotation), { y: dir * 2.7, duration: .46, ease: 'power2.inOut', stagger: .07 }, .42)
            .to(st, { z: deep, duration: .52, ease: 'power2.in', onUpdate: put }, .66)
            .to(b.head, { opacity: 0, duration: .2 }, .98);
        floor.visible = false; key.castShadow = true;
    };

    /* ---- start ---- */
    const ro = new ResizeObserver(() => { if (opening < 0) { layout(); if (still) draw(); } });
    layout(); ro.observe(spot); ro.observe(document.documentElement);
    const onScroll = () => { if (opening < 0) { layout(); if (still) draw(); } };
    addEventListener('scroll', onScroll, { passive: true });
    const mo = new MutationObserver(() => { readTheme(); renderer.shadowMap.needsUpdate = true; books.forEach((_, i) => paint(i)); if (still) draw(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    /* Shaders are built off the main thread where the browser can; nothing is shown until they are ready. */
    await renderer.compileAsync(scene, cam).catch(() => {});
    draw();
    if (!still) { last = performance.now(); raf = requestAnimationFrame(frame); }

    return {
        open, pick, point,
        focus: i => setHover(i),
        /* the heartbeat passes under a book: it lifts and catches the light. null: the whole pile, from the bottom up */
        thump: i => {
            if (opening >= 0) return;
            if (i === null) books.forEach((_, k) => { due[k] = performance.now() + (4 - k) * 45; });
            else { due[i] = 1; if (glow) { glow.position.set(books[i].home.p.x, .7, 1.7); glow.intensity = dark ? 10 : 7; } }
        },
        /* one book alone, without its shadow: for the pictures that fall into place (scripts/shelf-photos.cjs) */
        solo: i => { books.forEach((b, k) => { b.root.visible = i === null || i === k; }); floor.visible = i === null; draw(); },
        setMeta: meta => { meta.forEach((m, i) => { if (o.text[i].meta !== m) { o.text[i].meta = m; paint(i); } }); if (still) draw(); },
        dispose: () => {
            dead = true; cancelAnimationFrame(raf); tl?.kill(); ro.disconnect(); mo.disconnect(); removeEventListener('scroll', onScroll);
            cloths.flat().forEach(m => { m.map?.dispose(); m.metalnessMap?.dispose(); });
            books.forEach(b => (b.head.map as Texture | null)?.dispose());
            trash.forEach(x => x.dispose()); renderer.dispose(); renderer.forceContextLoss();
        },
    };
}
