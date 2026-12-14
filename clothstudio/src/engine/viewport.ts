// Vederea principală: un singur canvas WebGL care arată modelul 3D, foaia UV sau pe amândouă (BOTH).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Compositor, stickerFrame, stickerHalf, QUAD_BASE } from './compositor';
import { SolidSet } from './solid';
import { mannequin, type Garment } from './garment';
import type { Layer, StudioDocument, Vec3 } from '../state/types';
import type { BodyPart } from './gta';
import { paintAt, endStroke } from './paint';
import type { CameraView, ViewMode, Tool } from '../state/store';
import { maskAt, endMask } from './mask';
import { ZoneMask, faceAtUv, quadOf } from './zone';
import { callHost } from '../platform';

export interface ViewportEvents {
  /** stickerul a fost mutat pe haină */
  stickerMove(id: string, pos: Vec3, normal: Vec3): void;
  stickerResize(id: string, size: number): void;
  uvMove(id: string, offset: [number, number]): void;
  uvResize(id: string, scale: number): void;
  /** o trăsătură de pensulă s-a terminat: desenul ca PNG */
  paintCommit(id: string, dataUrl: string): void;
  /** click pe altă haină din outfit: devine piesa editată */
  selectPiece(id: string): void;
  /** pipeta a luat o culoare de pe haină */
  colorPicked(hex: string): void;
  /** click pe un panou (insulă UV) cu unealta de umplere */
  panelPicked(island: number): void;
  /** o trăsătură de radieră pe strat s-a terminat: masca ca PNG */
  maskCommit(id: string, dataUrl: string): void;
  /** radiera fără strat selectat */
  eraserNeedsLayer(): void;
  /** zona s-a schimbat (alegere, baghetă, pensulă, dreptunghi) */
  zoneChanged(): void;
}

interface OtherPiece { id: string; garment: Garment; compositor: Compositor; group: THREE.Group; docKey: unknown; garmentKey: string; doc: StudioDocument; solids: SolidSet }

const TARGET = new THREE.Vector3(0, 1.08, 0);

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly compositor: Compositor;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
  private controls: OrbitControls;
  private garmentGroup = new THREE.Group();
  private wireGroup = new THREE.Group();
  private body = mannequin();
  private gtaBody = new THREE.Group();
  private bodyVisible = true;
  private hideBodyComponents = new Set<string>();
  private others = new Map<string, OtherPiece>();
  private othersGroup = new THREE.Group();
  /** obiectele 3D (nasturi, embleme) ale hainei editate */
  solids = new SolidSet();
  private garmentSerial = 0;
  private downAt: THREE.Vector2 | null = null;
  private tool: Tool = 'none';
  setTool(t: Tool) { this.tool = t; this.renderer.domElement.style.cursor = t === 'none' ? '' : 'crosshair'; }
  private eraser = { size: 4, hardness: 0.6, restore: false };
  setEraser(e: { size: number; hardness: number; restore: boolean }) { this.eraser = e; }
  private material: THREE.MeshStandardMaterial;
  private hemi: THREE.HemisphereLight;
  private key: THREE.DirectionalLight;
  private rim: THREE.DirectionalLight;
  private frame: THREE.LineSegments;

  private uvScene = new THREE.Scene();
  private uvCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  private uvPlane: THREE.Mesh;
  private uvWire = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x6fb7c2, transparent: true, opacity: 0.3 }));
  private uvBox: THREE.LineSegments;
  private uvView = { cx: 0.5, cy: 0.5, zoom: 0.9 };

  private mode: ViewMode = 'both';
  private doc: StudioDocument | null = null;
  private selected: Layer | null = null;
  private garment: Garment | null = null;
  private needsComposite = true;
  private raf = 0;
  private ro: ResizeObserver;
  private drag: null | {
    kind: 'sticker' | 'uv' | 'pan' | 'paint' | 'mask' | 'zbrush' | 'zrect' | 'zface'; id?: string; start: THREE.Vector2;
    startOffset?: [number, number]; startView?: { cx: number; cy: number };
    op?: 'add' | 'sub'; uv0?: [number, number]; ev?: PointerEvent;
  } = null;
  private raycaster = new THREE.Raycaster();
  private guide!: THREE.Line;
  private grid!: THREE.GridHelper;

  /**
   * O poză a hainei din unghiul dat (0 = față, 180 = spate, 90 = stânga purtătorului), pe fundal transparent,
   * fără grilă și fără ramele de selecție. Pentru afișul de prezentare și video-ul 360°.
   */
  capture(yawDeg: number, w: number, h: number, withBody: boolean): HTMLCanvasElement {
    const r = this.renderer;
    // încadrare: pedul întreg sau doar hainele
    const box = new THREE.Box3();
    if (withBody && this.bodyVisible) box.set(new THREE.Vector3(-0.45, 0, -0.3), new THREE.Vector3(0.45, 1.85, 0.3));
    else {
      if (this.garment) box.union(this.garment.box);
      for (const o of this.others.values()) box.union(o.garment.box);
    }
    if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0.5, -0.3), new THREE.Vector3(0.5, 1.6, 0.3));
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(24, w / h, 0.05, 50);
    const vfov = THREE.MathUtils.degToRad(cam.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * cam.aspect);
    const rad = Math.max(size.x, size.z) / 2;
    const dist = Math.max((size.y / 2) / Math.tan(vfov / 2), rad / Math.tan(hfov / 2)) * 1.12 + rad;
    const a = THREE.MathUtils.degToRad(yawDeg);
    cam.position.set(c.x + Math.sin(a) * dist, c.y + size.y * 0.04, c.z + Math.cos(a) * dist);
    cam.lookAt(c);
    // lumina vine din spatele camerei, ca fiecare parte să fie luminată la fel
    const keyPos = this.key.position.clone(), rimPos = this.rim.position.clone();
    this.key.position.set(Math.sin(a + 0.5) * 3, 2.6, Math.cos(a + 0.5) * 3);
    this.rim.position.set(-Math.sin(a) * 2.5, 2, -Math.cos(a) * 2.5);
    const hide = [this.grid, this.frame, this.wireGroup];
    const was = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    const bodyWas = [this.body.visible, this.gtaBody.visible];
    if (!withBody) { this.body.visible = false; this.gtaBody.visible = false; }

    const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.UnsignedByteType });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const prevTarget = r.getRenderTarget();
    const sc = r.getScissorTest();
    r.setScissorTest(false);
    r.setRenderTarget(rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.scene, cam);
    const px = new Uint8Array(w * h * 4);
    r.readRenderTargetPixels(rt, 0, 0, w, h, px);
    r.setRenderTarget(prevTarget);
    r.setScissorTest(sc);
    rt.dispose();
    hide.forEach((o, i) => { o.visible = was[i]; });
    [this.body.visible, this.gtaBody.visible] = bodyWas;
    this.key.position.copy(keyPos); this.rim.position.copy(rimPos);

    // rândurile vin de jos în sus
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  constructor(private host: HTMLElement, private ev: ViewportEvents) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    // dacă placa video resetează editorul (prea multă memorie), designurile dispar: anunțăm și reîncărcăm
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      callHost('log', { text: 'WebGL: contextul plăcii video s-a pierdut' }).catch(() => {});
      const n = document.createElement('div');
      n.className = 'gl-lost';
      n.textContent = 'Placa video a resetat previzualizarea. Se reîncarcă… (designul e salvat automat)';
      document.body.appendChild(n);
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => window.location.reload());
    host.appendChild(this.renderer.domElement);
    const el = this.renderer.domElement;
    el.style.display = 'block';
    el.style.width = '100%';
    el.style.height = '100%';

    // ascultătorii noștri înaintea celor de la OrbitControls, ca să putem opri rotirea la nevoie
    el.addEventListener('pointerdown', this.onPointerDown, { capture: true });
    el.addEventListener('wheel', this.onWheel, { capture: true, passive: false });
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    this.compositor = new Compositor(this.renderer, () => this.refreshHelpers());

    this.camera.position.set(0, 1.12, 4.6);
    this.controls = new OrbitControls(this.camera, el);
    this.controls.target.copy(TARGET);
    this.controls.enableDamping = true;
    this.controls.minDistance = 0.15;
    this.controls.maxDistance = 9;
    this.controls.update();

    this.hemi = new THREE.HemisphereLight(0xdfefff, 0x1b2a30, 1.2);
    this.key = new THREE.DirectionalLight(0xffffff, 2.2);
    this.key.position.set(1.6, 2.6, 3);
    this.rim = new THREE.DirectionalLight(0x7fe6ff, 1.2);
    this.rim.position.set(-2.5, 2, -2.5);
    this.scene.add(this.hemi, this.key, this.rim);

    const grid = new THREE.GridHelper(8, 32, 0x2b4a55, 0x16303a);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.45;
    this.scene.add(grid);
    this.grid = grid;
    this.wireGroup.visible = false;
    this.scene.add(this.body, this.gtaBody, this.garmentGroup, this.othersGroup, this.wireGroup, this.solids.group);

    this.material = srgbMap(new THREE.MeshStandardMaterial({ map: this.compositor.out.texture, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }));

    // dreptunghiul care arată stickerul selectat
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(new Array(8 * 3 + 6).fill(0), 3));
    this.frame = new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ color: 0xd6b26c, depthTest: false, transparent: true }));
    this.frame.renderOrder = 10;
    // ghidajul de centru: apare cât timp stickerul e lipit pe mijloc
    const gg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)]);
    this.guide = new THREE.Line(gg, new THREE.LineDashedMaterial({ color: 0x5fd2e4, dashSize: 0.02, gapSize: 0.015, depthTest: false, transparent: true, opacity: 0.9 }));
    this.guide.renderOrder = 11;
    this.guide.visible = false;
    this.frame.visible = false;
    this.scene.add(this.frame);
    this.scene.add(this.guide);

    // foaia UV
    const pg = new THREE.PlaneGeometry(1, 1);
    pg.translate(0.5, 0.5, 0);
    // pe ecran y = 1 - v (v = 0 sus), deci UV-ul planului e (x, 1 - y)
    const uvAttr = pg.getAttribute('uv');
    for (let i = 0; i < uvAttr.count; i++) uvAttr.setY(i, 1 - uvAttr.getY(i));
    this.uvPlane = new THREE.Mesh(pg, srgbMap(new THREE.MeshBasicMaterial({ map: this.compositor.out.texture })));
    this.uvZone = new THREE.Mesh(pg, this.zoneMat);
    this.uvZone.position.z = 0.0008;
    this.uvZone.renderOrder = 4;
    this.uvZone.visible = false;
    this.uvScene.add(checker(), this.uvPlane, this.uvWire, this.uvZone);
    {
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(new Array(12).fill(0), 3));
      this.zoneRect = new THREE.LineLoop(rg, new THREE.LineDashedMaterial({ color: 0x5fd2e4, dashSize: 0.01, gapSize: 0.007 }));
      this.zoneRect.visible = false;
      this.uvScene.add(this.zoneRect);
    }
    const bb = new THREE.BufferGeometry();
    bb.setAttribute('position', new THREE.Float32BufferAttribute(new Array(24).fill(0), 3));
    this.uvBox = new THREE.LineSegments(bb, new THREE.LineBasicMaterial({ color: 0xd6b26c }));
    this.uvBox.visible = false;
    this.uvScene.add(this.uvBox);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.loop();
  }

  /** Dreptunghiul din foaia UV ocupat de haina editată (pentru „întinde pe toată haina”). */
  uvBounds(): { u0: number; v0: number; u1: number; v1: number; sheetAspect: number } | null {
    const g = this.garment;
    if (!g) return null;
    let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
    for (const geo of g.parts) {
      const uv = geo.getAttribute('uv');
      if (!uv) continue;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
      }
    }
    if (!isFinite(u0)) return null;
    return { u0, v0, u1, v1, sheetAspect: this.compositor.width / this.compositor.height };
  }

  /** Pixelii piesei din outfit așa cum se văd acum (fără randare la rezoluție mare), pentru proba live. */
  piecePixels(id: string) {
    const o = this.others.get(id);
    return o ? o.compositor.readPixels() : null;
  }

  /** Pixelii texturii unei piese din outfit (pentru export). */
  readPiece(id: string, layers?: Layer[]) {
    const o = this.others.get(id);
    if (!o) return null;
    const full = o.doc.textureSize;
    const doc = layers ? { ...o.doc, layers } : o.doc;
    const wasSmall = o.compositor.width < full;
    if (wasSmall) o.compositor.setGarment(o.garment, full);
    o.compositor.render(doc);
    const px = o.compositor.readPixels();
    if (wasSmall) o.compositor.setGarment(o.garment, Math.min(1024, full));
    if (wasSmall || layers) o.compositor.render(o.doc);
    return px;
  }
  /** Încarcă imaginile unor straturi (pentru export de variante care nu s-au văzut încă). */
  async warmLayers(layers: Layer[], images: Record<string, string>) {
    for (let i = 0; i < 20; i++) {
      const pending = layers.some((l) => l.visible && l.kind !== 'color' && !this.compositor.sources.get(l, images));
      if (!pending) return;
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------- starea venită din aplicație ----------

  setGarment(g: Garment, textureSize: number) {
    this.garment = g;
    this.garmentGroup.clear();
    this.wireGroup.clear();
    this.zoneOverlays = [];
    for (const geo of g.parts) {
      const m = new THREE.Mesh(geo, this.material);
      this.garmentGroup.add(m);
      const w = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x46d6e6, wireframe: true, transparent: true, opacity: 0.25 }));
      this.wireGroup.add(w);
    }
    this.compositor.setGarment(g, textureSize);
    this.garmentSerial++;
    this.solids.clear();
    // zona: un strat peste haină care întunecă tot ce nu e în zona aleasă (nu se lovește la click)
    for (const geo of g.parts) {
      const o = new THREE.Mesh(geo, this.zoneMat);
      o.raycast = () => {};
      o.renderOrder = 5;
      o.visible = this.zoneOn;
      this.garmentGroup.add(o);
      this.zoneOverlays.push(o);
    }
    this.applyNormal(this.material, g);
    this.buildUvWire(g);
    // altă haină = altă foaie: zona veche nu mai are sens
    this.zone.resize(this.compositor.width, this.compositor.height);
    this.setZoneOn(false);
    this.needsComposite = true;
    if (!this.bodyVisible) this.frameView();
  }

  /* ---------- Zona: lucrezi doar pe o parte a hainei (un panou, steagul, cartușierele) ---------- */
  readonly zone = new ZoneMask();
  private zoneOn = false;
  private zoneMat = new THREE.ShaderMaterial({
    uniforms: { uZone: { value: this.zone.tex }, uDim: { value: 0.7 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D uZone; uniform float uDim; varying vec2 vUv;
      void main() {
        float m = texture2D(uZone, vec2(vUv.x, 1.0 - vUv.y)).a;
        // în zonă: o tentă turcoaz abia vizibilă; în afară: întunecat
        vec4 inside = vec4(0.37, 0.82, 0.89, 0.07);
        vec4 outside = vec4(0.02, 0.05, 0.08, uDim);
        gl_FragColor = mix(outside, inside, m);
      }`,
    transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  private zoneOverlays: THREE.Mesh[] = [];
  private uvZone!: THREE.Mesh;
  private zoneRect: THREE.LineLoop | null = null;

  currentGarment() { return this.garment; }

  /** Arată / ascunde întunecarea din afara zonei. */
  setZoneOn(on: boolean) {
    this.zoneOn = on;
    this.zoneOverlays.forEach((o) => (o.visible = on));
    if (this.uvZone) this.uvZone.visible = on;
  }
  /** „Vezi doar zona”: restul hainei aproape dispare. */
  setZoneIsolate(on: boolean) { this.zoneMat.uniforms.uDim.value = on ? 0.95 : 0.7; }

  /** Setările uneltei Zonă, din bara de jos. */
  private zoneTool: { mode: 'part' | 'face' | 'wand' | 'brush' | 'rect'; op: 'new' | 'add' | 'sub'; tolerance: number; size: number; whole: boolean; quad: boolean } =
    { mode: 'part', op: 'new', tolerance: 30, size: 3, whole: false, quad: true };
  private faceSeen = new Set<string>();
  /** Pătratul (sau triunghiul) din plasă de sub punctul (u, v) intră în zonă / iese din ea. */
  private zoneFace(u: number, v: number, op: 'add' | 'sub') {
    const g = this.garment;
    if (!g) return;
    const f = faceAtUv(g, u, v);
    if (!f) return;
    const key = `${f.gi}:${f.t}`;
    if (this.faceSeen.has(key)) return;
    const tris = quadOf(g, f.gi, f.t, this.zoneTool.quad);
    this.faceSeen.add(key);
    this.zone.tris(tris, op);
  }
  setZoneTool(t: Partial<Viewport['zoneTool']>) { this.zoneTool = { ...this.zoneTool, ...t }; }

  /** Părțile (insulele) care sunt în mare parte în zonă. */
  zoneIslands(): number[] {
    const g = this.garment;
    if (!g) return [];
    const d = this.zone.data();
    const count = new Map<number, [number, number]>();
    for (const geo of g.parts) {
      const uv = geo.getAttribute('uv'), il = geo.getAttribute('island');
      if (!uv || !il) continue;
      for (let i = 0; i < il.count; i++) {
        const id = Math.round(il.getX(i));
        const c = count.get(id) ?? [0, 0];
        c[1]++;
        if (this.zone.inside(uv.getX(i), uv.getY(i), d)) c[0]++;
        count.set(id, c);
      }
    }
    return [...count.entries()].filter(([, [a, n]]) => a / n > 0.5).map(([id]) => id);
  }

  /** Unde e zona: dreptunghiul pe foaie și un punct 3D (pentru stickere și cameră). */
  zoneInfo(): { u0: number; v0: number; u1: number; v1: number; pos: Vec3; normal: Vec3; sizeCm: number } | null {
    const g = this.garment;
    const b = this.zone.bounds();
    if (!g || !b) return null;
    const d = this.zone.data();
    const c = new THREE.Vector3(), nrm = new THREE.Vector3(), p3 = new THREE.Vector3(), n3 = new THREE.Vector3();
    const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    let n = 0;
    for (const geo of g.parts) {
      const uv = geo.getAttribute('uv'), ps = geo.getAttribute('position'), ns = geo.getAttribute('normal');
      if (!uv) continue;
      for (let i = 0; i < uv.count; i++) {
        if (!this.zone.inside(uv.getX(i), uv.getY(i), d)) continue;
        p3.fromBufferAttribute(ps, i); c.add(p3); min.min(p3); max.max(p3);
        if (ns) { n3.fromBufferAttribute(ns, i); nrm.add(n3); }
        n++;
      }
    }
    if (!n) {
      // zonă mică, fără vârfuri înăuntru (de ex. un petec desenat cu pensula): mijlocul hainei
      const fp = this.frontPoint(0.7, 'front');
      return fp ? { ...b, pos: fp.pos, normal: fp.normal, sizeCm: 10 } : null;
    }
    c.divideScalar(n);
    if (nrm.lengthSq() < 1e-6) nrm.set(0, 0, 1);
    nrm.normalize();
    const hit = this.castOnGarment(c.clone().addScaledVector(nrm, 0.4), nrm.clone().negate());
    const size = max.clone().sub(min);
    const dims = [size.x, size.y, size.z].sort((x, y) => x - y);
    const ext = dims[1] > 0.005 ? dims[1] : dims[2];
    return { ...b, pos: hit?.pos ?? (c.toArray() as Vec3), normal: hit?.normal ?? (nrm.toArray() as Vec3), sizeCm: Math.max(2, Math.round(ext * 100 * 0.9)) };
  }

  /** Camera se apropie de zonă, din fața ei. */
  focusOn(pos: Vec3, normal: Vec3, sizeCm: number) {
    const P = new THREE.Vector3(...pos), N = new THREE.Vector3(...normal).normalize();
    const dist = THREE.MathUtils.clamp((sizeCm / 100) * 3.2, 0.3, 3);
    this.controls.target.copy(P);
    this.camera.position.copy(P).addScaledVector(N, dist).add(new THREE.Vector3(0, dist * 0.08, 0));
    this.controls.update();
  }

  /** Simetrie stânga-dreapta pentru pensulă, radieră și pensula de zonă (doar când lucrezi pe haina 3D). */
  private symmetry = false;
  setSymmetry(on: boolean) { this.symmetry = on; }
  /** Punctul în oglindă (față de mijlocul hainei), ca UV. */
  private mirrorUv(p: THREE.Vector2): { u: number; v: number } | null {
    const g = this.garment;
    const hit = this.hitGarment(p);
    if (!g || !hit) return null;
    const mp = hit.point.clone(); mp.x = 2 * g.centerX - mp.x;
    const mn = hit.normal.clone(); mn.x = -mn.x;
    this.raycaster.set(mp.clone().addScaledVector(mn, 0.05), mn.clone().negate());
    const h2 = this.raycaster.intersectObjects(this.garmentGroup.children, false)[0];
    if (!h2?.uv || h2.distance > 0.12) return null;
    return { u: h2.uv.x, v: h2.uv.y };
  }
  private brushMirror(region: string | null, p: THREE.Vector2, op: 'add' | 'sub', phase: 'start' | 'move') {
    if (!this.symmetry || region !== 'r3') return;
    const m = this.mirrorUv(p);
    if (m) this.zone.brush(m.u, m.v, this.zoneTool.size, op, phase, 1);
  }

  /** O operație din unealta Zonă, într-un punct de pe foaie (u, v) și pe partea `island`. */
  private zoneAt(u: number, v: number, island: number, e: PointerEvent) {
    const t = this.zoneTool;
    const op: 'add' | 'sub' = e.altKey || t.op === 'sub' ? 'sub' : 'add';
    const fresh = !e.altKey && !e.shiftKey && !e.ctrlKey && t.op === 'new';
    if (fresh) this.zone.clear();
    const g = this.garment;
    if (t.mode === 'part' && g && island >= 0) this.zone.islands(g, [island], op);
    else if (t.mode === 'wand') {
      const px = this.compositor.readPixels();
      this.zone.wand(px, u, v, t.tolerance, op, !t.whole && g && island >= 0 ? { g, ids: [island] } : undefined);
    }
    this.zoneChanged();
  }
  private zoneChanged() {
    const any = !!this.zone.bounds();
    this.setZoneOn(any);
    this.ev.zoneChanged();
  }

  /** Foaia UV se încadrează pe zonă (sau înapoi pe toată foaia). */
  frameUv(b: { u0: number; v0: number; u1: number; v1: number } | null) {
    if (!b) { this.uvView = { cx: 0.5, cy: 0.5, zoom: 0.9 }; return; }
    const aspectSheet = this.compositor.height / this.compositor.width;
    const { uv } = this.regions();
    const w = uv?.w ?? 600, h = uv?.h ?? 600;
    const bw = Math.max(0.02, b.u1 - b.u0), bh = Math.max(0.02, (b.v1 - b.v0) * aspectSheet);
    // viewH = max(aspect, h/w) / zoom; vrem ca zona să încapă cu margine
    const base = Math.max(aspectSheet, h / w);
    const needH = Math.max(bh, bw * (h / w)) * 1.35;
    this.uvView = { cx: (b.u0 + b.u1) / 2, cy: 1 - (b.v0 + b.v1) / 2, zoom: THREE.MathUtils.clamp(base / needH, 0.3, 12) };
  }

  /** Relieful original din joc (normal map): cutele și cusăturile se văd și peste design. */
  private normalStrength = 1;
  /**
   * Relieful pe materialul 3D: harta de normale a compozitorului (straturile în relief — broderie, puff, petec… —
   * plus relieful original al hainei, cât cere glisorul „Relief”).
   */
  private applyNormal(mat: THREE.MeshStandardMaterial, g: Garment | null, comp: Compositor = this.compositor) {
    comp.setOrigNormal(g?.normalMap ?? null, this.normalStrength);
    const map = comp.hasNormal ? comp.normalOut.texture : null;
    if (mat.normalMap !== map) { mat.normalMap = map; mat.needsUpdate = true; }
    mat.normalScale.set(1, 1);
  }
  setNormalStrength(v: number) {
    this.normalStrength = v;
    this.compositor.setOrigNormal(this.garment?.normalMap ?? null, v);
    this.needsComposite = true;
    for (const o of this.others.values()) { o.compositor.setOrigNormal(o.garment.normalMap ?? null, v); o.docKey = null; }
  }

  setDoc(doc: StudioDocument, selected: Layer | null) {
    if (doc !== this.doc) this.needsComposite = true;
    this.doc = doc;
    this.selected = selected;
    this.updateHelpers();
  }

  setMode(m: ViewMode) { this.mode = m; this.resize(); }
  setBody(v: boolean) { const changed = v !== this.bodyVisible; this.bodyVisible = v; this.updateBody(); if (changed) this.frameView(); }

  hasGtaBody() { return this.gtaBody.children.length > 0; }
  /** Așteaptă pedul real din GTA (până la `ms`), ca pozele să nu iasă cu manechinul. */
  async waitBody(ms = 10000) {
    for (let t = 0; t < ms && !this.hasGtaBody(); t += 250) await new Promise((r) => setTimeout(r, 250));
    return this.hasGtaBody();
  }
  /** Haina activă și restul outfit-ului sunt încărcate (pentru pozele salvării). */
  async waitOutfit(others: number, ms = 20000) {
    for (let t = 0; t < ms && (!this.garment || this.others.size < others); t += 250) await new Promise((r) => setTimeout(r, 250));
  }

  /** Corpul real al pedului din GTA V (înlocuiește manechinul). null = manechinul simplu. */
  setGtaBody(parts: BodyPart[] | null) {
    this.gtaBody.clear();
    for (const p of parts ?? []) {
      const mat = new THREE.MeshStandardMaterial({ map: p.map, color: p.map ? 0xffffff : 0xc99a7a, roughness: 0.7, metalness: 0, side: THREE.DoubleSide });
      for (const g of p.geos) {
        const m = new THREE.Mesh(g, mat);
        m.userData.component = p.component;
        this.gtaBody.add(m);
      }
    }
    this.updateBody();
  }

  /** Ascunde componentele corpului pe care le înlocuiesc hainele purtate (de ex. pantalonii de bază). */
  setHiddenBodyComponents(c: string[]) { this.hideBodyComponents = new Set(c); this.updateBody(); }

  /** Celelalte haine din outfit: fiecare cu textura ei compusă, redesenată doar când i se schimbă designul. */
  setOthers(list: { id: string; garment: Garment; garmentKey: string; doc: StudioDocument }[]) {
    const keep = new Set(list.map((x) => x.id));
    for (const [id, o] of this.others) if (!keep.has(id)) { this.othersGroup.remove(o.group); o.compositor.dispose(); this.others.delete(id); }
    for (const it of list) {
      let o = this.others.get(it.id);
      if (!o || o.garmentKey !== it.garmentKey) {
        if (o) { this.othersGroup.remove(o.group); o.compositor.dispose(); }
        const compositor = new Compositor(this.renderer, () => { const x = this.others.get(it.id); if (x) x.docKey = null; });
        // piesele care nu se editează acum se văd la 1024 (memoria plăcii video); la export se fac la calitate întreagă
        compositor.setGarment(it.garment, Math.min(1024, it.doc.textureSize));
        const mat = srgbMap(new THREE.MeshStandardMaterial({ map: compositor.out.texture, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }));
        this.applyNormal(mat, it.garment, compositor);
        const group = new THREE.Group();
        for (const geo of it.garment.parts) { const m = new THREE.Mesh(geo, mat); m.userData.pieceId = it.id; group.add(m); }
        const solids = new SolidSet();
        group.add(solids.group);
        this.othersGroup.add(group);
        o = { id: it.id, garment: it.garment, compositor, group, docKey: null, garmentKey: it.garmentKey, doc: it.doc, solids };
        this.others.set(it.id, o);
      }
      o.doc = it.doc;
      if (o.docKey !== it.doc) {
        o.compositor.render(it.doc);
        o.docKey = it.doc;
        const m0 = o.group.children[0] as THREE.Mesh | undefined;
        if (m0) this.applyNormal(m0.material as THREE.MeshStandardMaterial, o.garment, o.compositor);
        this.updateOtherSolids(o);
      }
    }
  }

  /** Încadrează camera: tot pedul când se vede, altfel haina editată (centrată). */
  frameView() {
    const box = new THREE.Box3();
    if (this.bodyVisible) box.set(new THREE.Vector3(-0.5, 0, -0.3), new THREE.Vector3(0.5, 1.85, 0.3));
    else {
      // fără ped: haina pe care o editezi, în mijlocul ecranului
      if (this.garment) box.union(this.garment.box);
      else for (const o of this.others.values()) box.union(o.garment.box);
      if (box.isEmpty()) return;
    }
    const c = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length() / 2;
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const dist = Math.max(0.5, (r / Math.sin(fov / 2)) * 1.05);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (!isFinite(dir.x) || dir.lengthSq() < 0.5) dir.set(0, 0, 1);
    this.controls.target.copy(c);
    this.camera.position.copy(c).addScaledVector(dir, dist);
    this.controls.update();
  }

  private updateBody() {
    const hasGta = this.gtaBody.children.length > 0;
    this.body.visible = this.bodyVisible && !hasGta;
    this.gtaBody.visible = this.bodyVisible && hasGta;
    for (const m of this.gtaBody.children) m.visible = !this.hideBodyComponents.has(m.userData.component);
  }
  setWire(v: boolean) { this.uvWire.visible = v; }
  setLight(v: number) {
    this.hemi.intensity = 0.4 + v * 1.2;
    this.key.intensity = 0.6 + v * 2.4;
    this.rim.intensity = 0.3 + v * 1.1;
  }

  setCamera(view: CameraView) {
    const d = this.camera.position.distanceTo(this.controls.target) || 4.2;
    const dir = { front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0] }[view];
    const t = this.controls.target;
    this.camera.position.set(t.x + dir[0] * d, t.y + 0.05, t.z + dir[2] * d);
    this.controls.update();
  }

  private updateOtherSolids(o: OtherPiece) {
    const targets = o.group.children.filter((c) => (c as THREE.Mesh).isMesh);
    o.solids.update(o.doc.layers, o.doc.images, o.compositor.sources, targets, o.garment.centerX, o.garmentKey);
  }

  // ---------- desen ----------

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    for (const o of this.others.values()) if (o.docKey === null) {
      o.compositor.render(o.doc);
      o.docKey = o.doc;
      const m0 = o.group.children[0] as THREE.Mesh | undefined;
      if (m0) this.applyNormal(m0.material as THREE.MeshStandardMaterial, o.garment, o.compositor);
      this.updateOtherSolids(o);
    }
    if (this.needsComposite && this.doc) {
      this.needsComposite = false;
      this.compositor.render(this.doc);
      this.applyNormal(this.material, this.garment);
      if (this.garment) this.solids.update(this.doc.layers, this.doc.images, this.compositor.sources, this.garmentGroup.children, this.garment.centerX, String(this.garmentSerial));
    }
    this.controls.update();
    this.draw();
  };

  private regions() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (this.mode === '3d') return { r3: { x: 0, y: 0, w, h }, uv: null };
    if (this.mode === 'uv') return { r3: null, uv: { x: 0, y: 0, w, h } };
    const half = Math.floor(w / 2);
    return { r3: { x: 0, y: 0, w: half, h }, uv: { x: half, y: 0, w: w - half, h } };
  }

  private draw() {
    const r = this.renderer;
    const { r3, uv } = this.regions();
    const H = this.host.clientHeight;
    r.setScissorTest(true);
    r.setRenderTarget(null);
    r.setViewport(0, 0, this.host.clientWidth, H);
    r.setScissor(0, 0, this.host.clientWidth, H);
    r.clear();
    if (r3) {
      r.setViewport(r3.x, H - r3.y - r3.h, r3.w, r3.h);
      r.setScissor(r3.x, H - r3.y - r3.h, r3.w, r3.h);
      const aspect = r3.w / Math.max(1, r3.h);
      this.camera.aspect = aspect;
      // în ferestre înguste lărgim unghiul vertical, ca haina să încapă și pe lățime
      const hfov = THREE.MathUtils.degToRad(26);
      this.camera.fov = aspect < 1.2 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / aspect)) : 28;
      this.camera.updateProjectionMatrix();
      r.render(this.scene, this.camera);
    }
    if (uv) {
      r.setViewport(uv.x, H - uv.y - uv.h, uv.w, uv.h);
      r.setScissor(uv.x, H - uv.y - uv.h, uv.w, uv.h);
      r.setClearColor(0x03090c, 1);
      r.clear();
      r.setClearColor(0x000000, 0);
      this.updateUvCam(uv.w, uv.h);
      r.render(this.uvScene, this.uvCam);
    }
    r.setScissorTest(false);
  }

  private updateUvCam(w: number, h: number) {
    const { cx, cy, zoom } = this.uvView;
    const aspectSheet = this.compositor.height / this.compositor.width;
    // foaia are 1 x aspectSheet unități; o încadrăm
    const viewH = (Math.max(aspectSheet, h / w) / zoom);
    const viewW = viewH * (w / h);
    this.uvPlane.scale.set(1, aspectSheet, 1);
    this.uvWire.scale.set(1, aspectSheet, 1);
    this.uvZone.scale.set(1, aspectSheet, 1);
    this.zoneRect?.scale.set(1, aspectSheet, 1);
    this.uvBox.scale.set(1, aspectSheet, 1);
    this.uvCam.left = cx - viewW / 2;
    this.uvCam.right = cx + viewW / 2;
    this.uvCam.top = cy * aspectSheet + viewH / 2;
    this.uvCam.bottom = cy * aspectSheet - viewH / 2;
    this.uvCam.updateProjectionMatrix();
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.renderer.setSize(w, h, false);
  }

  /**
   * Hărțile UV ale tuturor hainelor (cea activă + restul outfit-ului), la `size` px:
   * `wire` = doar liniile, pe fundal transparent (șablon pentru Photoshop), `withTex` = textura originală + liniile.
   */
  uvMaps(size = 4096): { id: string; wire: HTMLCanvasElement; withTex: HTMLCanvasElement | null }[] {
    const list: { id: string; g: Garment }[] = [];
    if (this.garment) list.push({ id: this.doc?.pieceId ?? 'p0', g: this.garment });
    for (const [id, o] of this.others) list.push({ id, g: o.garment });
    return list.map(({ id, g }) => {
      const draw = (cv: HTMLCanvasElement, color: string) => {
        const x = cv.getContext('2d')!;
        x.lineWidth = Math.max(1, size / 2048);
        x.lineJoin = 'round';
        x.strokeStyle = color;
        x.beginPath();
        for (const geo of g.parts) {
          const uv = geo.getAttribute('uv');
          if (!uv) continue;
          const idx = geo.getIndex();
          const n = idx ? idx.count : uv.count;
          const get = (i: number) => (idx ? idx.getX(i) : i);
          for (let i = 0; i + 2 < n; i += 3) {
            const a = get(i), b = get(i + 1), c = get(i + 2);
            x.moveTo(uv.getX(a) * size, uv.getY(a) * size);
            x.lineTo(uv.getX(b) * size, uv.getY(b) * size);
            x.lineTo(uv.getX(c) * size, uv.getY(c) * size);
            x.closePath();
          }
        }
        x.stroke();
      };
      const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
      const wire = mk();
      draw(wire, 'rgba(0, 0, 0, 0.95)');
      let withTex: HTMLCanvasElement | null = null;
      const img = g.baseMap?.image as CanvasImageSource | undefined;
      if (img) {
        withTex = mk();
        const x = withTex.getContext('2d')!;
        x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
        try { x.drawImage(img, 0, 0, size, size); } catch { /* imagine indisponibilă */ }
        draw(withTex, 'rgba(90, 225, 240, 0.85)');
      }
      return { id, wire, withTex };
    });
  }

  private buildUvWire(g: Garment) {
    const pts: number[] = [];
    for (const geo of g.parts) {
      const uv = geo.getAttribute('uv');
      const idx = geo.getIndex();
      const n = idx ? idx.count : uv.count;
      const get = (i: number) => (idx ? idx.getX(i) : i);
      for (let i = 0; i + 2 < n; i += 3) {
        const a = get(i), b = get(i + 1), c = get(i + 2);
        for (const [p, q] of [[a, b], [b, c], [c, a]]) {
          pts.push(uv.getX(p), 1 - uv.getY(p), 0.001, uv.getX(q), 1 - uv.getY(q), 0.001);
        }
      }
    }
    this.uvWire.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.uvWire.geometry = geo;
  }

  /** Colțurile stickerului pe haină (3D), în ordinea (-1,-1), (1,-1), (1,1), (-1,1). */
  private stickerCorners(l: Layer) {
    const src = this.compositor.sources.get(l, this.doc?.images ?? {});
    const f = stickerFrame(new THREE.Vector3(...l.sticker.normal), l.sticker.rotation);
    const half = stickerHalf(l, src);
    const P = new THREE.Vector3(...l.sticker.pos).addScaledVector(f.N, 0.004);
    const q = l.quad;
    const c = QUAD_BASE.map(([sx, sy], i) => P.clone().addScaledVector(f.T, (sx + (q?.[i][0] ?? 0)) * half.x).addScaledVector(f.B, (sy + (q?.[i][1] ?? 0)) * half.y));
    return { c, P, N: f.N };
  }

  /** Colțurile imaginii pe foaia UV (u, v; v = 0 sus), aceleași formule ca în shader. */
  private uvCorners(l: Layer): [number, number][] {
    const src = this.compositor.sources.get(l, this.doc?.images ?? {});
    const W = this.compositor.width, H = this.compositor.height;
    const a = THREE.MathUtils.degToRad(l.uv.rotation);
    const [ox, oy] = l.uv.offset;
    const hx = l.uv.scale / 2;
    const hy = (l.uv.scale * (src?.aspect ?? 1) * (l.uv.stretch ?? 1) * (W / H)) / 2;
    const q = l.quad;
    return QUAD_BASE.map(([sx, sy], i) => {
      const lx = (sx + (q?.[i][0] ?? 0)) * hx, ly = (sy + (q?.[i][1] ?? 0)) * hy;
      return [ox + Math.cos(a) * lx - Math.sin(a) * ly, oy + Math.sin(a) * lx + Math.cos(a) * ly];
    });
  }

  /**
   * Un punct de pe ecran, în coordonatele dreptunghiului stratului `l` (jumătăți de lățime / înălțime, centrul = 0).
   * Pe haina 3D folosim planul stickerului (merge și când tragi colțul în afara hainei).
   */
  screenToLocal(l: Layer, sx: number, sy: number): [number, number] | null {
    const { r3, uv } = this.regions();
    if (l.placement === 'sticker' && r3) {
      const f = stickerFrame(new THREE.Vector3(...l.sticker.normal), l.sticker.rotation);
      const half = stickerHalf(l, this.compositor.sources.get(l, this.doc?.images ?? {}));
      const ndc = new THREE.Vector2(((sx - r3.x) / r3.w) * 2 - 1, -((sy - r3.y) / r3.h) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.camera);
      const P = new THREE.Vector3(...l.sticker.pos);
      const hit = this.raycaster.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(f.N, P), new THREE.Vector3());
      if (!hit) return null;
      const d = hit.sub(P);
      return [d.dot(f.T) / half.x, d.dot(f.B) / half.y];
    }
    if (l.placement === 'uv' && uv) {
      const q = this.uvPointAt(new THREE.Vector2(sx, sy));
      if (!q) return null;
      const src = this.compositor.sources.get(l, this.doc?.images ?? {});
      const hx = l.uv.scale / 2;
      const hy = (l.uv.scale * (src?.aspect ?? 1) * (l.uv.stretch ?? 1) * (this.compositor.width / this.compositor.height)) / 2;
      const a = THREE.MathUtils.degToRad(l.uv.rotation);
      const dx = q.u - l.uv.offset[0], dy = q.v - l.uv.offset[1];
      return [(Math.cos(a) * dx + Math.sin(a) * dy) / hx, (-Math.sin(a) * dx + Math.cos(a) * dy) / hy];
    }
    return null;
  }

  /** Mută centrul stratului cu (cx, cy) jumătăți din dreptunghiul lui `l` (pe haină se lipește din nou de suprafață). */
  shiftLocal(l: Layer, cx: number, cy: number): Partial<Layer> {
    const src = this.compositor.sources.get(l, this.doc?.images ?? {});
    if (l.placement === 'sticker') {
      const f = stickerFrame(new THREE.Vector3(...l.sticker.normal), l.sticker.rotation);
      const half = stickerHalf(l, src);
      const P = new THREE.Vector3(...l.sticker.pos).addScaledVector(f.T, cx * half.x).addScaledVector(f.B, cy * half.y);
      const hit = this.projectOnGarment(P.toArray() as Vec3, l.sticker.normal);
      return { sticker: { ...l.sticker, pos: hit ? hit.pos : (P.toArray() as Vec3) } };
    }
    const hx = l.uv.scale / 2;
    const hy = (l.uv.scale * (src?.aspect ?? 1) * (l.uv.stretch ?? 1) * (this.compositor.width / this.compositor.height)) / 2;
    const a = THREE.MathUtils.degToRad(l.uv.rotation);
    const lx = cx * hx, ly = cy * hy;
    return { uv: { ...l.uv, offset: [l.uv.offset[0] + Math.cos(a) * lx - Math.sin(a) * ly, l.uv.offset[1] + Math.sin(a) * lx + Math.cos(a) * ly] } };
  }

  /** Proporția imaginii stratului (înălțime / lățime) și a foii (lățime / înălțime). */
  layerAspect(l: Layer) { return this.compositor.sources.get(l, this.doc?.images ?? {})?.aspect ?? 1; }
  sheetRatio() { return this.compositor.width / this.compositor.height; }

  /**
   * Ctrl+T: dreptunghiul stratului pe ecran (pixeli față de colțul canvasului), pe haina 3D (sticker) sau pe foaia UV.
   * `layer` permite să întrebi „unde ar fi” cu alți parametri (de ex. ca să afli în ce sens se rotește pe ecran).
   */
  screenFrame(layer?: Layer | null): { region: 'r3' | 'uv'; corners: [number, number][]; facing: boolean } | null {
    const l = layer ?? this.selected;
    if (!l || l.kind === 'color' || l.kind === 'paint') return null;
    const { r3, uv } = this.regions();
    if (l.placement === 'sticker' && r3) {
      const { c, P, N } = this.stickerCorners(l);
      const corners = c.map((v) => {
        const n = v.clone().project(this.camera);
        return [r3.x + ((n.x + 1) / 2) * r3.w, r3.y + ((1 - n.y) / 2) * r3.h] as [number, number];
      });
      const facing = N.dot(this.camera.position.clone().sub(P)) > 0;
      return { region: 'r3', corners, facing };
    }
    if (l.placement === 'uv' && uv) {
      const aspectSheet = this.compositor.height / this.compositor.width;
      const { left, right, top, bottom } = this.uvCam;
      const corners = this.uvCorners(l).map(([u, v]) => {
        const y = (1 - v) * aspectSheet;
        return [uv.x + ((u - left) / (right - left)) * uv.w, uv.y + ((top - y) / (top - bottom)) * uv.h] as [number, number];
      });
      return { region: 'uv', corners, facing: true };
    }
    return null;
  }

  private updateHelpers() {
    const l = this.selected;
    // dreptunghiul stickerului în 3D
    if (l && l.kind !== 'color' && l.placement === 'sticker') {
      const { c, P, N } = this.stickerCorners(l);
      const tip = P.clone().addScaledVector(N, 0.06);
      const arr = this.frame.geometry.getAttribute('position') as THREE.BufferAttribute;
      const seq = [c[0], c[1], c[1], c[2], c[2], c[3], c[3], c[0], P, tip];
      seq.forEach((v, i) => arr.setXYZ(i, v.x, v.y, v.z));
      arr.needsUpdate = true;
      this.frame.geometry.setDrawRange(0, seq.length);
      this.frame.visible = true;
    } else this.frame.visible = false;

    // dreptunghiul imaginii pe foaia UV (aceleași formule ca în shader)
    if (l && l.kind !== 'color' && l.kind !== 'paint' && l.placement === 'uv') {
      const c = this.uvCorners(l).map(([u, v]) => new THREE.Vector3(u, 1 - v, 0.002));
      const arr = this.uvBox.geometry.getAttribute('position') as THREE.BufferAttribute;
      [c[0], c[1], c[1], c[2], c[2], c[3], c[3], c[0]].forEach((v, i) => arr.setXYZ(i, v.x, v.y, v.z));
      arr.needsUpdate = true;
      this.uvBox.visible = true;
    } else this.uvBox.visible = false;
  }

  /** Apelat după ce o imagine s-a încărcat, ca dreptunghiul să aibă proporțiile corecte. */
  refreshHelpers() { this.updateHelpers(); this.needsComposite = true; }

  // ---------- mouse ----------

  private local(e: PointerEvent | WheelEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(e.clientX - rect.left, e.clientY - rect.top);
  }

  private regionAt(p: THREE.Vector2): 'r3' | 'uv' | null {
    const { r3, uv } = this.regions();
    if (r3 && p.x >= r3.x && p.x < r3.x + r3.w) return 'r3';
    if (uv && p.x >= uv.x && p.x < uv.x + uv.w) return 'uv';
    return null;
  }

  private hitGarment(p: THREE.Vector2) {
    const { r3 } = this.regions();
    if (!r3) return null;
    const ndc = new THREE.Vector2(((p.x - r3.x) / r3.w) * 2 - 1, -((p.y - r3.y) / r3.h) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.garmentGroup.children, false)[0];
    if (!hit || !hit.face) return null;
    // altă haină din outfit e în față (de ex. vesta peste geacă): nu desenăm prin ea
    if (this.others.size) {
      const front = this.raycaster.intersectObjects(this.othersGroup.children.flatMap((g) => g.children), false)[0];
      if (front && front.distance < hit.distance - 0.002) return null;
    }
    // normala netezită din vârfurile triunghiului (fața poate fi văzută din spate: o întoarcem spre cameră)
    const n = hit.face.normal.clone();
    if (n.dot(this.raycaster.ray.direction) > 0) n.negate();
    return { point: hit.point, normal: n, uv: hit.uv ?? null };
  }

  private uvPointAt(p: THREE.Vector2) {
    const { uv } = this.regions();
    if (!uv) return null;
    const x = THREE.MathUtils.lerp(this.uvCam.left, this.uvCam.right, (p.x - uv.x) / uv.w);
    const y = THREE.MathUtils.lerp(this.uvCam.top, this.uvCam.bottom, (p.y - uv.y) / uv.h);
    const aspectSheet = this.compositor.height / this.compositor.width;
    return { u: x, v: 1 - y / aspectSheet };
  }

  private onPointerDown = (e: PointerEvent) => {
    const p = this.local(e);
    this.downAt = e.button === 0 ? p.clone() : null;
    const region = this.regionAt(p);
    const l = this.selected?.locked ? null : this.selected;
    this.controls.enabled = region === 'r3';
    // zona: parte / baghetă = click; pensulă = trăsătură; dreptunghi = tragi pe foaia UV
    if (this.tool === 'zone' && e.button === 0 && region) {
      const q = region === 'r3' ? this.hitGarment(p)?.uv : this.uvPointAt(p);
      const t = this.zoneTool;
      if (t.mode === 'rect' && region === 'uv') {
        const q2 = this.uvPointAt(p);
        if (q2) {
          e.preventDefault();
          this.drag = { kind: 'zrect', start: p, uv0: [q2.u, q2.v], ev: e } as never;
          return;
        }
      }
      if (q) {
        const uv = 'u' in q ? { u: q.u, v: q.v } : { u: q.x, v: q.y };
        e.preventDefault();
        this.controls.enabled = false;
        if (t.mode === 'face') {
          const op = e.altKey || t.op === 'sub' ? 'sub' : 'add';
          if (t.op === 'new' && !e.shiftKey && !e.altKey && !e.ctrlKey) this.zone.clear();
          this.faceSeen.clear();
          this.zoneFace(uv.u, uv.v, op);
          this.setZoneOn(true);
          this.drag = { kind: 'zface', start: p, op };
          return;
        }
        if (t.mode === 'brush') {
          const op = e.altKey || t.op === 'sub' ? 'sub' : 'add';
          if (t.op === 'new' && !e.shiftKey && !e.altKey && !this.zone.bounds()) this.zone.clear();
          this.zone.brush(uv.u, uv.v, t.size, op, 'start');
          this.brushMirror(region, p, op, 'start');
          this.setZoneOn(true);
          this.drag = { kind: 'zbrush', start: p, op } as never;
          return;
        }
        this.zoneAt(uv.u, uv.v, this.compositor.islandAt(uv.u, uv.v), e);
        return;
      }
    }
    // radiera: șterge din stratul selectat (pe haină în 3D sau pe foaia UV)
    if (this.tool === 'erase' && e.button === 0 && region) {
      const q = region === 'r3' ? this.hitGarment(p)?.uv : this.uvPointAt(p);
      if (q) {
        this.controls.enabled = false;
        e.preventDefault();
        if (!this.selected) { this.ev.eraserNeedsLayer(); return; }
        const uv = 'u' in q ? { u: q.u, v: q.v } : { u: q.x, v: q.y };
        this.drag = { kind: 'mask', id: this.selected.id, start: p };
        maskAt(this.selected, this.compositor.width, this.compositor.height, uv.u, uv.v, 'start', this.eraser);
        if (this.symmetry && region === 'r3') { const m = this.mirrorUv(p); if (m) maskAt(this.selected, this.compositor.width, this.compositor.height, m.u, m.v, 'start', this.eraser, 1); }
        this.needsComposite = true;
        return;
      }
    }
    // pipetă / umplere pe panou: un click pe haină (3D sau foaia UV)
    if (this.tool !== 'none' && this.tool !== 'erase' && this.tool !== 'zone' && e.button === 0 && region) {
      let q: { u: number; v: number } | null = null;
      if (region === 'r3') { const h = this.hitGarment(p); if (h?.uv) q = { u: h.uv.x, v: h.uv.y }; }
      else q = this.uvPointAt(p);
      if (q) {
        this.controls.enabled = false;
        if (this.tool === 'picker') this.ev.colorPicked(this.compositor.colorAt(q.u, q.v));
        else { const id = this.compositor.islandAt(q.u, q.v); if (id >= 0) this.ev.panelPicked(id); }
        e.preventDefault();
        return;
      }
    }
    if (l?.kind === 'paint' && e.button === 0 && region) {
      const q = region === 'r3' ? this.hitGarment(p)?.uv : this.uvPointAt(p);
      if (q) {
        const uv = 'u' in q ? { u: q.u, v: q.v } : { u: q.x, v: q.y };
        this.controls.enabled = false;
        this.drag = { kind: 'paint', id: l.id, start: p };
        paintAt(l, this.doc?.images ?? {}, this.compositor.width, this.compositor.height, uv.u, uv.v, 'start');
        if (this.symmetry && region === 'r3') { const m = this.mirrorUv(p); if (m) paintAt(l, this.doc?.images ?? {}, this.compositor.width, this.compositor.height, m.u, m.v, 'start', 1); }
        this.needsComposite = true;
        e.preventDefault();
        return;
      }
    }
    if (region === 'r3' && e.button === 0 && l && l.kind !== 'color' && l.placement === 'sticker') {
      const hit = this.hitGarment(p);
      if (hit) {
        this.controls.enabled = false;
        this.drag = { kind: 'sticker', id: l.id, start: p };
        this.ev.stickerMove(l.id, hit.point.toArray() as Vec3, hit.normal.toArray() as Vec3);
        e.preventDefault();
      }
    } else if (region === 'uv') {
      if (e.button === 0 && l && l.kind !== 'color' && l.placement === 'uv') {
        const q = this.uvPointAt(p);
        if (q) {
          this.drag = { kind: 'uv', id: l.id, start: p };
          this.ev.uvMove(l.id, [q.u, q.v]);
        }
      } else {
        this.drag = { kind: 'pan', start: p, startView: { cx: this.uvView.cx, cy: this.uvView.cy } };
      }
      e.preventDefault();
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const d = this.drag;
    if (!d) return;
    const p = this.local(e);
    if (d.kind === 'zbrush') {
      const region = this.regionAt(d.start);
      const q = region === 'r3' ? this.hitGarment(p)?.uv : this.uvPointAt(p);
      if (q) {
        const uv = 'u' in q ? { u: q.u, v: q.v } : { u: q.x, v: q.y };
        this.zone.brush(uv.u, uv.v, this.zoneTool.size, d.op ?? 'add', 'move');
        this.brushMirror(region, p, d.op ?? 'add', 'move');
      }
      return;
    }
    if (d.kind === 'zface') {
      const region = this.regionAt(d.start);
      const q = region === 'r3' ? this.hitGarment(p)?.uv : this.uvPointAt(p);
      if (q) { const uv = 'u' in q ? { u: q.u, v: q.v } : { u: q.x, v: q.y }; this.zoneFace(uv.u, uv.v, d.op ?? 'add'); }
      return;
    }
    if (d.kind === 'zrect' && d.uv0 && this.zoneRect) {
      const q = this.uvPointAt(p);
      if (q) {
        const [a, b] = d.uv0;
        const arr = this.zoneRect.geometry.getAttribute('position') as THREE.BufferAttribute;
        arr.set([a, 1 - b, 0.002, q.u, 1 - b, 0.002, q.u, 1 - q.v, 0.002, a, 1 - q.v, 0.002]);
        arr.needsUpdate = true;
        this.zoneRect.computeLineDistances();
        this.zoneRect.visible = true;
        d.startOffset = [q.u, q.v];
      }
      return;
    }
    if (d.kind === 'mask' && d.id && this.selected?.id === d.id) {
      const region = this.regionAt(d.start);
      const q = region === 'r3' ? this.hitGarment(p)?.uv : this.uvPointAt(p);
      if (q) {
        const uv = 'u' in q ? { u: q.u, v: q.v } : { u: q.x, v: q.y };
        maskAt(this.selected, this.compositor.width, this.compositor.height, uv.u, uv.v, 'move', this.eraser);
        if (this.symmetry && region === 'r3') { const m = this.mirrorUv(p); if (m) maskAt(this.selected, this.compositor.width, this.compositor.height, m.u, m.v, 'move', this.eraser, 1); }
        this.needsComposite = true;
      }
      return;
    }
    if (d.kind === 'paint' && d.id && this.selected?.kind === 'paint') {
      const region = this.regionAt(d.start);
      const q = region === 'r3' ? this.hitGarment(p)?.uv : this.uvPointAt(p);
      if (q) {
        const uv = 'u' in q ? { u: q.u, v: q.v } : { u: q.x, v: q.y };
        paintAt(this.selected, this.doc?.images ?? {}, this.compositor.width, this.compositor.height, uv.u, uv.v, 'move');
        if (this.symmetry && region === 'r3') { const m = this.mirrorUv(p); if (m) paintAt(this.selected, this.doc?.images ?? {}, this.compositor.width, this.compositor.height, m.u, m.v, 'move', 1); }
        this.needsComposite = true;
      }
      return;
    }
    if (d.kind === 'sticker' && d.id) {
      const hit = this.hitGarment(p);
      if (hit) {
        const snapped = this.snapCenter(hit.point, hit.normal);
        this.ev.stickerMove(d.id, snapped.pos, snapped.normal);
      }
    } else if (d.kind === 'uv' && d.id) {
      const q = this.uvPointAt(p);
      if (q) this.ev.uvMove(d.id, [q.u, q.v]);
    } else if (d.kind === 'pan' && d.startView) {
      const { uv } = this.regions();
      if (!uv) return;
      const scale = (this.uvCam.right - this.uvCam.left) / uv.w;
      const aspectSheet = this.compositor.height / this.compositor.width;
      this.uvView.cx = d.startView.cx - (p.x - d.start.x) * scale;
      this.uvView.cy = d.startView.cy + ((p.y - d.start.y) * scale) / aspectSheet;
    }
  };

  private onPointerUp = (e?: PointerEvent) => {
    // click scurt (fără tragere) pe altă haină din outfit: o selectăm pentru editare
    if (e && this.downAt && !this.drag && this.others.size) {
      const p = this.local(e);
      if (p.distanceTo(this.downAt) < 5 && this.regionAt(p) === 'r3') {
        const { r3 } = this.regions();
        if (r3) {
          const ndc = new THREE.Vector2(((p.x - r3.x) / r3.w) * 2 - 1, -((p.y - r3.y) / r3.h) * 2 + 1);
          this.raycaster.setFromCamera(ndc, this.camera);
          const hit = this.raycaster.intersectObjects([...this.garmentGroup.children, ...this.othersGroup.children.flatMap((g) => g.children)], false)[0];
          const id = hit?.object.userData.pieceId;
          if (id) this.ev.selectPiece(id);
        }
      }
    }
    this.downAt = null;
    if (this.drag?.kind === 'paint' && this.drag.id) {
      const url = endStroke(this.drag.id);
      if (url) this.ev.paintCommit(this.drag.id, url);
    }
    if (this.drag?.kind === 'mask' && this.drag.id) {
      const url = endMask(this.drag.id);
      if (url) this.ev.maskCommit(this.drag.id, url);
    }
    if (this.drag?.kind === 'zbrush') { this.zone.endBrush(); this.zoneChanged(); }
    if (this.drag?.kind === 'zface') { this.faceSeen.clear(); this.zoneChanged(); }
    if (this.drag?.kind === 'zrect' && this.drag.uv0) {
      const d = this.drag;
      if (this.zoneRect) this.zoneRect.visible = false;
      const end = d.startOffset;
      if (end && Math.abs(end[0] - d.uv0![0]) > 0.002 && Math.abs(end[1] - d.uv0![1]) > 0.002) {
        const t = this.zoneTool, ev0 = d.ev!;
        const op: 'add' | 'sub' = ev0.altKey || t.op === 'sub' ? 'sub' : 'add';
        if (!ev0.altKey && !ev0.shiftKey && !ev0.ctrlKey && t.op === 'new') this.zone.clear();
        this.zone.rect(d.uv0![0], d.uv0![1], end[0], end[1], op);
        this.zoneChanged();
      }
    }
    this.drag = null;
    this.guide.visible = false;
    this.controls.enabled = true;
  };

  private onWheel = (e: WheelEvent) => {
    const p = this.local(e);
    const region = this.regionAt(p);
    const l = this.selected;
    const factor = Math.exp(-e.deltaY * 0.0012);
    if (e.ctrlKey && l && l.kind !== 'color' && l.kind !== 'paint') {
      // Ctrl + rotiță = mărimea stratului selectat
      e.preventDefault();
      e.stopImmediatePropagation();
      if (l.placement === 'sticker') this.ev.stickerResize(l.id, THREE.MathUtils.clamp(l.sticker.size * factor, 2, 120));
      else if (l.placement === 'uv') this.ev.uvResize(l.id, THREE.MathUtils.clamp(l.uv.scale * factor, 0.02, 3));
      return;
    }
    if (region === 'uv') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.uvView.zoom = THREE.MathUtils.clamp(this.uvView.zoom * factor, 0.3, 12);
    }
  };

  /** Un punct pe haină (pentru stickerele noi): yFrac = 0 jos, 1 sus; side = față sau spate. */
  /** Raza aruncată pe haina editată: punctul și normala (întoarsă spre direcția din care venim). */
  private castOnGarment(origin: THREE.Vector3, dir: THREE.Vector3): { pos: Vec3; normal: Vec3 } | null {
    this.raycaster.set(origin, dir.clone().normalize());
    const hit = this.raycaster.intersectObjects(this.garmentGroup.children, false)[0];
    if (!hit?.face) return null;
    const n = hit.face.normal.clone();
    if (n.dot(dir) > 0) n.negate();
    return { pos: hit.point.toArray() as Vec3, normal: n.toArray() as Vec3 };
  }

  /** La tragere: aproape de mijlocul pieptului / spatelui, stickerul se lipește pe centru (cu ghidaj). */
  private snapCenter(point: THREE.Vector3, normal: THREE.Vector3): { pos: Vec3; normal: Vec3 } {
    const g = this.garment;
    const plain = { pos: point.toArray() as Vec3, normal: normal.toArray() as Vec3 };
    if (!g || Math.abs(normal.z) < 0.6) { this.guide.visible = false; return plain; }
    const tol = Math.max(0.006, (g.box.max.x - g.box.min.x) * 0.012);
    if (Math.abs(point.x - g.centerX) > tol) { this.guide.visible = false; return plain; }
    const dirZ = normal.z > 0 ? -1 : 1;
    const hit = this.castOnGarment(new THREE.Vector3(g.centerX, point.y, point.z - dirZ * 0.5), new THREE.Vector3(0, 0, dirZ));
    if (!hit) { this.guide.visible = false; return plain; }
    this.guide.position.set(g.centerX, g.box.min.y, hit.pos[2] - dirZ * 0.004);
    this.guide.scale.set(1, g.box.max.y - g.box.min.y, 1);
    this.guide.computeLineDistances();
    this.guide.visible = true;
    return hit;
  }

  /** Locuri gata făcute pentru un sticker: piept, inimă, spate, ceafă, mâneci. */
  presetPoint(preset: 'chest' | 'heart' | 'chestR' | 'back' | 'nape' | 'sleeveL' | 'sleeveR' | 'centerH', cur?: Vec3): { pos: Vec3; normal: Vec3 } | null {
    const g = this.garment;
    if (!g) return null;
    const b = g.box;
    const Y = (f: number) => THREE.MathUtils.lerp(b.min.y, b.max.y, f);
    const front = (x: number, y: number) => this.castOnGarment(new THREE.Vector3(x, y, b.max.z + 1), new THREE.Vector3(0, 0, -1));
    const back = (x: number, y: number) => this.castOnGarment(new THREE.Vector3(x, y, b.min.z - 1), new THREE.Vector3(0, 0, 1));
    const half = Math.min(0.11, (b.max.x - b.min.x) * 0.12);
    switch (preset) {
      case 'chest': return front(g.centerX, Y(0.74));
      case 'heart': return front(g.centerX + half, Y(0.78)); // stânga purtătorului = +x
      case 'chestR': return front(g.centerX - half, Y(0.78));
      case 'back': return back(g.centerX, Y(0.66));
      case 'nape': return back(g.centerX, Y(0.88));
      case 'sleeveL': return this.castOnGarment(new THREE.Vector3(b.max.x + 1, Y(0.8), (b.min.z + b.max.z) / 2), new THREE.Vector3(-1, 0, 0));
      case 'sleeveR': return this.castOnGarment(new THREE.Vector3(b.min.x - 1, Y(0.8), (b.min.z + b.max.z) / 2), new THREE.Vector3(1, 0, 0));
      case 'centerH': {
        if (!cur) return null;
        return cur[2] >= (b.min.z + b.max.z) / 2 ? front(g.centerX, cur[1]) : back(g.centerX, cur[1]);
      }
    }
  }

  /** Pune un punct înapoi pe suprafața hainei (după o mutare în spațiu). */
  projectOnGarment(pos: Vec3, normal: Vec3): { pos: Vec3; normal: Vec3 } | null {
    const N = new THREE.Vector3(...normal).normalize();
    return this.castOnGarment(new THREE.Vector3(...pos).addScaledVector(N, 0.15), N.clone().negate())
      ?? this.castOnGarment(new THREE.Vector3(...pos).addScaledVector(N, -0.15), N.clone());
  }

  /** Mutare fină cu săgețile: dx / dy în metri, pe suprafața hainei. */
  nudgeSticker(pos: Vec3, normal: Vec3, dx: number, dy: number): { pos: Vec3; normal: Vec3 } | null {
    const N = new THREE.Vector3(...normal).normalize();
    const { T, B } = stickerFrame(N, 0);
    const target = new THREE.Vector3(...pos).addScaledVector(T, dx).addScaledVector(B, dy);
    return this.castOnGarment(target.clone().addScaledVector(N, 0.15), N.clone().negate());
  }

  frontPoint(yFrac = 0.72, side: 'front' | 'back' = 'front', xFrac = 0.5): { pos: Vec3; normal: Vec3 } {
    const g = this.garment;
    const dirZ = side === 'front' ? -1 : 1;
    if (!g) return { pos: [0, 1.2, -0.15 * dirZ], normal: [0, 0, -dirZ] };
    const y = THREE.MathUtils.lerp(g.box.min.y, g.box.max.y, yFrac);
    const x = xFrac === 0.5 ? g.centerX : THREE.MathUtils.lerp(g.box.min.x, g.box.max.x, xFrac);
    const origin = new THREE.Vector3(x, y, side === 'front' ? g.box.max.z + 1 : g.box.min.z - 1);
    this.raycaster.set(origin, new THREE.Vector3(0, 0, dirZ));
    const hit = this.raycaster.intersectObjects(this.garmentGroup.children, false)[0];
    if (hit?.face) {
      const n = hit.face.normal.clone();
      if (n.z * dirZ > 0) n.negate();
      return { pos: hit.point.toArray() as Vec3, normal: n.toArray() as Vec3 };
    }
    return { pos: [g.centerX, y, side === 'front' ? g.box.max.z : g.box.min.z], normal: [0, 0, -dirZ] };
  }

  /** Captură PNG a vederii curente (pentru miniatura proiectului). */
  snapshot(): string {
    return this.renderer.domElement.toDataURL('image/png');
  }
}

/**
 * Textura compusă ține valori sRGB într-o țintă liniară (ca să le putem exporta exact).
 * Aici le decodăm în shader, ca iluminarea să lucreze corect.
 */
function srgbMap<M extends THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>(mat: M): M {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        vec3 c = sampledDiffuseColor.rgb;
        sampledDiffuseColor.rgb = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
        diffuseColor *= sampledDiffuseColor;
      #endif`,
    );
  };
  return mat;
}

function checker(): THREE.Mesh {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#0c1a1f'; ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#122a31'; ctx.fillRect(0, 0, 32, 32); ctx.fillRect(32, 32, 32, 32);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(16, 16);
  t.magFilter = THREE.NearestFilter;
  const g = new THREE.PlaneGeometry(1, 1);
  g.translate(0.5, 0.5, -0.01);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t }));
  m.scale.set(1, 1, 1);
  return m;
}
