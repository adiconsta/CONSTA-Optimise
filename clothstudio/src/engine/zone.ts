// Zona: o mască pe foaia UV (alb = în zonă). O alegi pe părți (insule UV), cu bagheta (culoare asemănătoare),
// cu pensula sau cu un dreptunghi pe foaie. Straturile puse în zonă primesc o copie a măștii (clipId).
import * as THREE from 'three';
import type { Garment } from './garment';

export type ZoneOp = 'add' | 'sub';

/** Statistici pe fiecare parte (insulă), ca să găsim „părțile la fel” (de ex. toate cartușierele). */
interface IslandStat { id: number; uvArea: number; area3: number; dims: [number, number, number] }

export class ZoneMask {
  canvas = document.createElement('canvas');
  ctx: CanvasRenderingContext2D;
  tex: THREE.Texture;
  rev = 0;
  private stats: IslandStat[] | null = null;
  private statsFor: Garment | null = null;

  constructor() {
    this.canvas.width = this.canvas.height = 1024;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
    this.tex = new THREE.Texture(this.canvas);
    this.tex.colorSpace = THREE.NoColorSpace;
    this.tex.generateMipmaps = false;
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
  }

  get w() { return this.canvas.width; }
  get h() { return this.canvas.height; }

  /** Mărimea măștii urmează foaia (jumătate din rezoluție). Golește masca. */
  resize(sheetW: number, sheetH: number) {
    const w = Math.max(256, Math.round(sheetW / 2)), h = Math.max(256, Math.round(sheetH / 2));
    if (w !== this.w || h !== this.h) { this.canvas.width = w; this.canvas.height = h; }
    this.clear();
  }

  private touch() { this.tex.needsUpdate = true; this.rev++; }

  clear() { this.ctx.clearRect(0, 0, this.w, this.h); this.touch(); }

  invert() {
    const d = this.ctx.getImageData(0, 0, this.w, this.h);
    for (let i = 0; i < d.data.length; i += 4) { const a = 255 - d.data[i + 3]; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = a; }
    this.ctx.putImageData(d, 0, 0);
    this.touch();
  }

  private op(o: ZoneOp) { this.ctx.globalCompositeOperation = o === 'add' ? 'source-over' : 'destination-out'; }

  /** Desenează triunghiurile părților alese (cu o margine mică, ca să nu rămână fire la cusături). */
  private drawIslands(ctx: CanvasRenderingContext2D, g: Garment, ids: Set<number>, w: number, h: number) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    for (const geo of g.parts) {
      const uv = geo.getAttribute('uv'), il = geo.getAttribute('island');
      if (!uv || !il) continue;
      const idx = geo.getIndex();
      const n = idx ? idx.count : uv.count;
      ctx.beginPath();
      for (let i = 0; i + 2 < n; i += 3) {
        const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
        if (!ids.has(Math.round(il.getX(a)))) continue;
        ctx.moveTo(uv.getX(a) * w, uv.getY(a) * h);
        ctx.lineTo(uv.getX(b) * w, uv.getY(b) * h);
        ctx.lineTo(uv.getX(c) * w, uv.getY(c) * h);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    }
  }

  islands(g: Garment, ids: number[], o: ZoneOp) {
    this.op(o);
    this.drawIslands(this.ctx, g, new Set(ids), this.w, this.h);
    this.ctx.globalCompositeOperation = 'source-over';
    this.touch();
  }

  /** Triunghiuri date direct în UV (pătratele / triunghiurile din plasa hainei). */
  tris(list: [number, number][][], o: ZoneOp) {
    this.op(o);
    const ctx = this.ctx;
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const t of list) {
      ctx.moveTo(t[0][0] * this.w, t[0][1] * this.h);
      for (let i = 1; i < t.length; i++) ctx.lineTo(t[i][0] * this.w, t[i][1] * this.h);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    this.touch();
  }

  /** Dreptunghi pe foaie (coordonate UV 0..1). */
  rect(u0: number, v0: number, u1: number, v1: number, o: ZoneOp) {
    this.op(o);
    this.ctx.fillStyle = '#fff';
    this.ctx.fillRect(Math.min(u0, u1) * this.w, Math.min(v0, v1) * this.h, Math.abs(u1 - u0) * this.w, Math.abs(v1 - v0) * this.h);
    this.ctx.globalCompositeOperation = 'source-over';
    this.touch();
  }

  private lasts: ({ x: number; y: number } | null)[] = [null, null];
  /** Pensula de zonă; size = diametrul în % din lățimea foii; k = 1 pentru trăsătura în oglindă. */
  brush(u: number, v: number, size: number, o: ZoneOp, phase: 'start' | 'move', k = 0) {
    const last = this.lasts[k];
    this.op(o);
    const x = u * this.w, y = v * this.h, r = Math.max(1, (size / 100) * this.w / 2);
    this.ctx.fillStyle = '#fff';
    const dab = (px: number, py: number) => { this.ctx.beginPath(); this.ctx.arc(px, py, r, 0, Math.PI * 2); this.ctx.fill(); };
    if (phase === 'start' || !last) dab(x, y);
    else {
      const d = Math.hypot(x - last.x, y - last.y);
      if (d < this.w * 0.15) for (let t = r * 0.3; t <= d; t += Math.max(1, r * 0.3)) dab(last.x + ((x - last.x) * t) / d, last.y + ((y - last.y) * t) / d);
      dab(x, y);
    }
    this.lasts[k] = { x, y };
    this.ctx.globalCompositeOperation = 'source-over';
    this.touch();
  }
  endBrush() { this.lasts = [null, null]; }

  /**
   * Bagheta: pornește din punctul apăsat și ia vecinii cu culoare asemănătoare (în ce se vede acum pe haină).
   * onlyIslands: dacă e dată, nu iese din partea (părțile) respectivă.
   */
  wand(pixels: { width: number; height: number; data: Uint8Array }, u: number, v: number, tolerance: number, o: ZoneOp, limit?: { g: Garment; ids: number[] }) {
    const w = this.w, h = this.h;
    // culoarea fiecărui pixel al măștii, din imaginea mare (eșantionare simplă)
    const sx = pixels.width / w, sy = pixels.height / h;
    const col = (x: number, y: number) => {
      const px = Math.min(pixels.width - 1, Math.floor((x + 0.5) * sx)), py = Math.min(pixels.height - 1, Math.floor((y + 0.5) * sy));
      return (py * pixels.width + px) * 4;
    };
    let allowed: Uint8ClampedArray | null = null;
    if (limit) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const cx = c.getContext('2d', { willReadFrequently: true })!;
      this.drawIslands(cx, limit.g, new Set(limit.ids), w, h);
      allowed = cx.getImageData(0, 0, w, h).data;
    }
    const x0 = Math.min(w - 1, Math.max(0, Math.floor(u * w))), y0 = Math.min(h - 1, Math.max(0, Math.floor(v * h)));
    const s = col(x0, y0);
    const R = pixels.data[s], G = pixels.data[s + 1], B = pixels.data[s + 2];
    const tol = 8 + tolerance * 1.8;
    const seen = new Uint8Array(w * h);
    const q = new Int32Array(w * h);
    let qh = 0, qt = 0;
    const out = this.ctx.getImageData(0, 0, w, h);
    const ok = (p: number) => {
      if (seen[p]) return false;
      seen[p] = 1;
      if (allowed && allowed[p * 4 + 3] < 128) return false;
      const i = col(p % w, (p / w) | 0);
      return Math.hypot(pixels.data[i] - R, pixels.data[i + 1] - G, pixels.data[i + 2] - B) <= tol;
    };
    const p0 = y0 * w + x0;
    if (ok(p0)) q[qt++] = p0;
    while (qh < qt) {
      const p = q[qh++];
      const k = p * 4;
      out.data[k] = out.data[k + 1] = out.data[k + 2] = 255;
      out.data[k + 3] = o === 'add' ? 255 : 0;
      const x = p % w, y = (p / w) | 0;
      if (x > 0 && ok(p - 1)) q[qt++] = p - 1;
      if (x < w - 1 && ok(p + 1)) q[qt++] = p + 1;
      if (y > 0 && ok(p - w)) q[qt++] = p - w;
      if (y < h - 1 && ok(p + w)) q[qt++] = p + w;
    }
    this.ctx.putImageData(out, 0, 0);
    // o margine de 1 pixel, ca zona să acopere și antialiasing-ul de la margine
    if (o === 'add' && qt) {
      this.ctx.globalCompositeOperation = 'source-over';
      this.ctx.filter = 'blur(0.6px)';
      this.ctx.drawImage(this.canvas, 0, 0);
      this.ctx.filter = 'none';
    }
    this.touch();
    return qt;
  }

  /** Dreptunghiul ocupat pe foaie (UV) sau null dacă zona e goală. */
  bounds(): { u0: number; v0: number; u1: number; v1: number } | null {
    const d = this.ctx.getImageData(0, 0, this.w, this.h).data;
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (let y = 0; y < this.h; y++) {
      const row = y * this.w;
      for (let x = 0; x < this.w; x++) {
        if (d[(row + x) * 4 + 3] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
    }
    if (x1 < 0) return null;
    return { u0: x0 / this.w, v0: y0 / this.h, u1: (x1 + 1) / this.w, v1: (y1 + 1) / this.h };
  }

  /** Cât din fiecare vârf al hainei e în zonă (pentru punctul 3D și camera pe zonă). */
  inside(u: number, v: number, data?: Uint8ClampedArray) {
    const d = data ?? this.ctx.getImageData(0, 0, this.w, this.h).data;
    const x = Math.min(this.w - 1, Math.max(0, Math.floor(u * this.w))), y = Math.min(this.h - 1, Math.max(0, Math.floor(v * this.h)));
    return d[(y * this.w + x) * 4 + 3] > 127;
  }
  data() { return this.ctx.getImageData(0, 0, this.w, this.h).data; }

  toDataUrl() { return this.canvas.toDataURL('image/png'); }

  async load(src: string) {
    const img = new Image();
    img.src = src;
    await img.decode();
    this.ctx.clearRect(0, 0, this.w, this.h);
    this.ctx.drawImage(img, 0, 0, this.w, this.h);
    this.touch();
  }

  /** Părțile care seamănă cu cele date (aceeași formă și mărime): toate cartușierele, ambele mâneci… */
  similarIslands(g: Garment, ids: number[]): number[] {
    if (this.statsFor !== g || !this.stats) { this.stats = islandStats(g); this.statsFor = g; }
    const st = this.stats;
    const byId = new Map(st.map((s) => [s.id, s]));
    const out = new Set(ids);
    const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol * Math.max(a, b, 1e-9);
    for (const id of ids) {
      const a = byId.get(id);
      if (!a) continue;
      for (const b of st) {
        if (out.has(b.id)) continue;
        if (near(a.area3, b.area3, 0.12) && near(a.uvArea, b.uvArea, 0.15) && a.dims.every((d, i) => near(d, b.dims[i], 0.18))) out.add(b.id);
      }
    }
    return [...out];
  }
}

function islandStats(g: Garment): IslandStat[] {
  const map = new Map<number, { uvArea: number; area3: number; min: THREE.Vector3; max: THREE.Vector3 }>();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (const geo of g.parts) {
    const uv = geo.getAttribute('uv'), il = geo.getAttribute('island'), ps = geo.getAttribute('position');
    if (!uv || !il) continue;
    const idx = geo.getIndex();
    const n = idx ? idx.count : uv.count;
    for (let i = 0; i + 2 < n; i += 3) {
      const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
      const id = Math.round(il.getX(a));
      let s = map.get(id);
      if (!s) { s = { uvArea: 0, area3: 0, min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity) }; map.set(id, s); }
      const ua = Math.abs((uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) - (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a))) / 2;
      s.uvArea += ua;
      A.fromBufferAttribute(ps, a); B.fromBufferAttribute(ps, b); C.fromBufferAttribute(ps, c);
      s.area3 += B.clone().sub(A).cross(C.clone().sub(A)).length() / 2;
      s.min.min(A).min(B).min(C); s.max.max(A).max(B).max(C);
    }
  }
  return [...map.entries()].map(([id, s]) => {
    const d = s.max.clone().sub(s.min);
    const dims = [d.x, d.y, d.z].sort((x, y) => y - x) as [number, number, number];
    return { id, uvArea: s.uvArea, area3: s.area3, dims };
  });
}

/* ---------- Fețele plasei: găsim triunghiul de sub cursor și „pătratul” din care face parte ---------- */

interface FaceIndex {
  geos: { uv: THREE.BufferAttribute; idx: (i: number) => number; tris: number; nb: Map<string, number[]> }[];
  grid: Map<number, [number, number][]>; // celulă -> [geo, triunghi]
}
const GRID = 96;
const faceCache = new WeakMap<Garment, FaceIndex>();

function faceIndex(g: Garment): FaceIndex {
  let fi = faceCache.get(g);
  if (fi) return fi;
  const geos: FaceIndex['geos'] = [];
  const grid = new Map<number, [number, number][]>();
  g.parts.forEach((geo, gi) => {
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const index = geo.getIndex();
    const idx = (i: number) => (index ? index.getX(i) : i);
    const n = Math.floor((index ? index.count : uv.count) / 3);
    const nb = new Map<string, number[]>();
    for (let t = 0; t < n; t++) {
      const v = [idx(t * 3), idx(t * 3 + 1), idx(t * 3 + 2)];
      for (let e = 0; e < 3; e++) {
        const a = v[e], b = v[(e + 1) % 3];
        const k = a < b ? `${a}-${b}` : `${b}-${a}`;
        const arr = nb.get(k); if (arr) arr.push(t); else nb.set(k, [t]);
      }
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const k of v) { const x = uv.getX(k), y = uv.getY(k); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const cx0 = Math.max(0, Math.floor(x0 * GRID)), cx1 = Math.min(GRID - 1, Math.floor(x1 * GRID));
      const cy0 = Math.max(0, Math.floor(y0 * GRID)), cy1 = Math.min(GRID - 1, Math.floor(y1 * GRID));
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        const c = cy * GRID + cx;
        const arr = grid.get(c); if (arr) arr.push([gi, t]); else grid.set(c, [[gi, t]]);
      }
    }
    geos.push({ uv, idx, tris: n, nb });
  });
  fi = { geos, grid };
  faceCache.set(g, fi);
  return fi;
}

function triUv(fi: FaceIndex, gi: number, t: number): [number, number][] {
  const G = fi.geos[gi];
  return [0, 1, 2].map((k) => { const v = G.idx(t * 3 + k); return [G.uv.getX(v), G.uv.getY(v)] as [number, number]; });
}

/** Triunghiul de pe foaie care conține punctul (u, v). */
export function faceAtUv(g: Garment, u: number, v: number): { gi: number; t: number } | null {
  const fi = faceIndex(g);
  const c = Math.min(GRID - 1, Math.max(0, Math.floor(v * GRID))) * GRID + Math.min(GRID - 1, Math.max(0, Math.floor(u * GRID)));
  for (const [gi, t] of fi.grid.get(c) ?? []) {
    const [a, b, d] = triUv(fi, gi, t);
    const den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]);
    if (Math.abs(den) < 1e-12) continue;
    const l1 = ((b[1] - d[1]) * (u - d[0]) + (d[0] - b[0]) * (v - d[1])) / den;
    const l2 = ((d[1] - a[1]) * (u - d[0]) + (a[0] - d[0]) * (v - d[1])) / den;
    if (l1 >= -1e-4 && l2 >= -1e-4 && l1 + l2 <= 1 + 1e-4) return { gi, t };
  }
  return null;
}

/**
 * Fața aleasă ca „pătrat”: triunghiul + vecinul de peste latura lui cea mai lungă (diagonala),
 * dacă și pentru vecin e tot latura cea mai lungă. Altfel doar triunghiul.
 */
export function quadOf(g: Garment, gi: number, t: number, quad = true): [number, number][][] {
  const fi = faceIndex(g);
  const G = fi.geos[gi];
  const tri = triUv(fi, gi, t);
  if (!quad) return [tri];
  const longest = (tt: number) => {
    const p = triUv(fi, gi, tt);
    let best = -1, e = 0;
    for (let k = 0; k < 3; k++) { const a = p[k], b = p[(k + 1) % 3]; const l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l > best) { best = l; e = k; } }
    const a = G.idx(tt * 3 + e), b = G.idx(tt * 3 + ((e + 1) % 3));
    return a < b ? `${a}-${b}` : `${b}-${a}`;
  };
  const key = longest(t);
  const other = (G.nb.get(key) ?? []).find((x) => x !== t);
  if (other === undefined || longest(other) !== key) return [tri];
  return [tri, triUv(fi, gi, other)];
}
