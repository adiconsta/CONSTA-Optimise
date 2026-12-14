// Obiecte 3D din imagini (nasturi, embleme, petece): conturul imaginii devine o formă cu grosime și margine rotunjită,
// lipită pe haină (spatele urmează suprafața hainei).
import * as THREE from 'three';
import type { Layer, SolidParams } from '../state/types';
import type { SourceTex } from './sources';
import { stickerFrame, stickerHalf } from './compositor';

export type { SolidParams };
export const DEFAULT_SOLID: SolidParams = { on: true, thickness: 3, bevel: 0.6, gloss: 0.35 };

type Pt = [number, number];

// ---------------- conturul imaginii ----------------

/** Transparența imaginii pe o grilă mică (latura mare = n). */
function alphaGrid(src: SourceTex, n: number): { a: Float32Array; w: number; h: number } | null {
  const img = src.tex.image as CanvasImageSource & { width: number; height: number };
  if (!img || !img.width || !img.height) return null;
  const k = n / Math.max(img.width, img.height);
  const w = Math.max(4, Math.round(img.width * k)), h = Math.max(4, Math.round(img.height * k));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = src.hasAlpha ? d[i * 4 + 3] / 255 : 1;
  return { a, w, h };
}

/** Marching squares: liniile de contur (închise) la pragul t, în pixeli. */
function contours(a: Float32Array, w: number, h: number, t = 0.5): Pt[][] {
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y * w + x]);
  const pts = new Map<string, Pt>();
  const adj = new Map<string, string[]>();
  const edge = (kind: 'h' | 'v', x: number, y: number): string => {
    const key = `${kind}${x},${y}`;
    if (!pts.has(key)) {
      if (kind === 'h') { const va = get(x, y), vb = get(x + 1, y); pts.set(key, [x + (t - va) / ((vb - va) || 1e-6), y]); }
      else { const va = get(x, y), vb = get(x, y + 1); pts.set(key, [x, y + (t - va) / ((vb - va) || 1e-6)]); }
    }
    return key;
  };
  const link = (p: string, q: string) => {
    if (!adj.has(p)) adj.set(p, []);
    if (!adj.has(q)) adj.set(q, []);
    adj.get(p)!.push(q); adj.get(q)!.push(p);
  };
  for (let cy = -1; cy < h; cy++) {
    for (let cx = -1; cx < w; cx++) {
      const tl = get(cx, cy) > t, tr = get(cx + 1, cy) > t, br = get(cx + 1, cy + 1) > t, bl = get(cx, cy + 1) > t;
      const c = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
      if (c === 0 || c === 15) continue;
      const T = () => edge('h', cx, cy), B = () => edge('h', cx, cy + 1), L = () => edge('v', cx, cy), R = () => edge('v', cx + 1, cy);
      const centre = (get(cx, cy) + get(cx + 1, cy) + get(cx + 1, cy + 1) + get(cx, cy + 1)) / 4 > t;
      switch (c) {
        case 1: link(L(), B()); break;
        case 2: link(B(), R()); break;
        case 3: link(L(), R()); break;
        case 4: link(T(), R()); break;
        case 5: if (centre) { link(L(), T()); link(R(), B()); } else { link(T(), R()); link(B(), L()); } break;
        case 6: link(T(), B()); break;
        case 7: link(T(), L()); break;
        case 8: link(T(), L()); break;
        case 9: link(T(), B()); break;
        case 10: if (centre) { link(T(), R()); link(B(), L()); } else { link(L(), T()); link(R(), B()); } break;
        case 11: link(T(), R()); break;
        case 12: link(L(), R()); break;
        case 13: link(R(), B()); break;
        case 14: link(L(), B()); break;
      }
    }
  }
  const seen = new Set<string>();
  const loops: Pt[][] = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop: Pt[] = [];
    let prev = '', cur = start;
    for (let guard = 0; guard < 200000; guard++) {
      seen.add(cur);
      loop.push(pts.get(cur)!);
      const nb = adj.get(cur) ?? [];
      const next = nb.find((k) => k !== prev && !seen.has(k)) ?? (nb.includes(start) && cur !== start && loop.length > 2 ? start : undefined);
      if (!next || next === start) break;
      prev = cur; cur = next;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

function area(p: Pt[]) { let s = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; s += x1 * y2 - x2 * y1; } return s / 2; }
function inside(pt: Pt, poly: Pt[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Simplificare Douglas–Peucker (linie deschisă). */
function dp(p: Pt[], eps: number): Pt[] {
  if (p.length < 3) return p;
  const [ax, ay] = p[0], [bx, by] = p[p.length - 1];
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
  let best = -1, bi = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = Math.abs(dy * p[i][0] - dx * p[i][1] + bx * ay - by * ax) / L;
    if (d > best) { best = d; bi = i; }
  }
  if (best <= eps) return [p[0], p[p.length - 1]];
  return [...dp(p.slice(0, bi + 1), eps).slice(0, -1), ...dp(p.slice(bi), eps)];
}
function simplifyLoop(p: Pt[], eps: number): Pt[] {
  // îl tăiem în două la punctul cel mai îndepărtat de primul, ca să-l simplificăm ca două linii
  let far = 0, fd = -1;
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (d > fd) { fd = d; far = i; } }
  const a = dp(p.slice(0, far + 1), eps), b = dp([...p.slice(far), p[0]], eps);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

const shapeCache = new WeakMap<THREE.Texture, { loops: { outer: Pt[]; holes: Pt[][] }[]; w: number; h: number }>();

/** Formele (contur + găuri) ale imaginii, în coordonate 0..1 (x spre dreapta, y în jos). Păstrate per textură. */
export function imageOutline(src: SourceTex) {
  const hit = shapeCache.get(src.tex);
  if (hit) return hit;
  const g = alphaGrid(src, 220);
  if (!g) return null;
  const raw = contours(g.a, g.w, g.h).map((l) => simplifyLoop(l, 0.6)).filter((l) => l.length >= 3 && Math.abs(area(l)) > 6);
  // adâncimea (în câte alte contururi e): par = margine exterioară, impar = gaură
  const depth = raw.map((l, i) => raw.reduce((n, o, j) => (j !== i && Math.abs(area(o)) > Math.abs(area(l)) && inside(l[0], o) ? n + 1 : n), 0));
  const loops: { outer: Pt[]; holes: Pt[][] }[] = [];
  raw.forEach((l, i) => { if (depth[i] % 2 === 0) loops.push({ outer: l, holes: [] }); });
  raw.forEach((l, i) => {
    if (depth[i] % 2 === 0) return;
    // gaura merge în cel mai mic contur exterior care o conține
    let best: { outer: Pt[]; holes: Pt[][] } | null = null, ba = Infinity;
    for (const o of loops) { const A = Math.abs(area(o.outer)); if (A < ba && inside(l[0], o.outer)) { best = o; ba = A; } }
    best?.holes.push(l);
  });
  const out = { loops, w: g.w, h: g.h };
  shapeCache.set(src.tex, out);
  return out;
}

// ---------------- obiectul 3D ----------------

/**
 * Geometria obiectului în coordonatele stickerului: x spre T, y spre B, z spre N (spatele la z = 0).
 * W, H = lățimea și înălțimea în metri; grosimea și rotunjirea în milimetri.
 */
export function solidGeometry(src: SourceTex, W: number, H: number, p: SolidParams, flip: boolean): THREE.BufferGeometry | null {
  const o = imageOutline(src);
  if (!o || !o.loops.length) return null;
  const toXY = ([px, py]: Pt) => new THREE.Vector2(((px + 0.5) / o.w - 0.5) * W * (flip ? -1 : 1), (0.5 - (py + 0.5) / o.h) * H);
  const shapes = o.loops.map((l) => {
    const s = new THREE.Shape(l.outer.map(toXY));
    s.holes = l.holes.map((hh) => new THREE.Path(hh.map(toXY)));
    return s;
  });
  const t = Math.max(0.2, p.thickness) / 1000;
  const bev = Math.min(t * 0.49, (p.bevel * t) / 2);
  const size = Math.min(bev, Math.min(W, H) * 0.08);
  const uv = (x: number, y: number) => new THREE.Vector2((flip ? -x : x) / W + 0.5, y / H + 0.5);
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth: Math.max(0.0001, t - 2 * bev), steps: 1, curveSegments: 1,
    bevelEnabled: bev > 0.00005, bevelThickness: bev, bevelSize: size, bevelOffset: -size, bevelSegments: bev > 0.00005 ? 4 : 0,
    UVGenerator: {
      generateTopUV: (_g, v, a, b, c) => [a, b, c].map((i) => uv(v[i * 3], v[i * 3 + 1])),
      // marginile iau culoarea pixelilor de la margine
      generateSideWallUV: (_g, v, a, b, c, d) => [a, b, c, d].map((i) => uv(v[i * 3], v[i * 3 + 1])),
    },
  });
  geo.translate(0, 0, bev); // spatele la z = 0
  geo.computeVertexNormals();
  return geo;
}

/**
 * Așezarea pe haină: fiecare vârf merge în punctul stickerului (P + T·x + B·y), apoi coboară pe suprafața hainei
 * (raza pe −N) și urcă înapoi cu înălțimea lui (z). Suprafața se măsoară pe o grilă și se interpolează.
 */
export function placeOnGarment(geo: THREE.BufferGeometry, l: Layer, src: SourceTex | null, targets: THREE.Object3D[]): void {
  const f = stickerFrame(new THREE.Vector3(...l.sticker.normal), l.sticker.rotation);
  const P = new THREE.Vector3(...l.sticker.pos);
  const half = stickerHalf(l, src);
  const N = 14;
  const ray = new THREE.Raycaster();
  const grid = new Float32Array((N + 1) * (N + 1)).fill(NaN);
  const probe = new THREE.Vector3();
  const dirDown = f.N.clone().negate();
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const x = (i / N - 0.5) * 2 * half.x * 1.05, y = (j / N - 0.5) * 2 * half.y * 1.05;
      probe.copy(P).addScaledVector(f.T, x).addScaledVector(f.B, y).addScaledVector(f.N, 0.12);
      ray.set(probe, dirDown);
      ray.far = 0.3;
      const hit = ray.intersectObjects(targets, false)[0];
      if (hit) grid[j * (N + 1) + i] = 0.12 - hit.distance; // cât e suprafața deasupra (+) sau sub (−) planului stickerului
    }
  }
  // găurile din grilă (în afara hainei): valoarea medie a vecinilor
  let filled = true;
  for (let pass = 0; pass < 6 && filled; pass++) {
    filled = false;
    for (let k = 0; k < grid.length; k++) {
      if (!Number.isNaN(grid[k])) continue;
      const i = k % (N + 1), j = Math.floor(k / (N + 1));
      let s = 0, n = 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii > N || jj > N) continue;
        const v = grid[jj * (N + 1) + ii];
        if (!Number.isNaN(v)) { s += v; n++; }
      }
      if (n) grid[k] = s / n; else filled = true;
    }
  }
  for (let k = 0; k < grid.length; k++) if (Number.isNaN(grid[k])) grid[k] = 0;
  const surf = (x: number, y: number) => {
    const fx = THREE.MathUtils.clamp((x / (2 * half.x * 1.05) + 0.5) * N, 0, N), fy = THREE.MathUtils.clamp((y / (2 * half.y * 1.05) + 0.5) * N, 0, N);
    const i = Math.min(N - 1, Math.floor(fx)), j = Math.min(N - 1, Math.floor(fy));
    const tx = fx - i, ty = fy - j;
    const g = (a: number, b: number) => grid[b * (N + 1) + a];
    return (g(i, j) * (1 - tx) + g(i + 1, j) * tx) * (1 - ty) + (g(i, j + 1) * (1 - tx) + g(i + 1, j + 1) * tx) * ty;
  };
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const out = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
    out.copy(P).addScaledVector(f.T, x).addScaledVector(f.B, y).addScaledVector(f.N, surf(x, y) + z + 0.0006);
    pos.setXYZ(k, out.x, out.y, out.z);
  }
  pos.needsUpdate = true;
  // axele stickerului pot fi „pe dos” (T × B = −N): atunci întoarcem fețele, ca fața obiectului să privească în afară
  if (f.T.clone().cross(f.B).dot(f.N) < 0) flipWinding(geo);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

/** Inversează ordinea vârfurilor în fiecare triunghi (geometrie fără index, ca ExtrudeGeometry). */
function flipWinding(geo: THREE.BufferGeometry) {
  const idx = geo.getIndex();
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, a); }
    idx.needsUpdate = true;
    return;
  }
  for (const name of Object.keys(geo.attributes)) {
    const at = geo.getAttribute(name) as THREE.BufferAttribute;
    const n = at.itemSize, arr = at.array as Float32Array;
    for (let i = 0; i + 2 < at.count; i += 3) {
      for (let k = 0; k < n; k++) { const t = arr[(i + 1) * n + k]; arr[(i + 1) * n + k] = arr[(i + 2) * n + k]; arr[(i + 2) * n + k] = t; }
    }
    at.needsUpdate = true;
  }
}

// ---------------- obiectele unei haine ----------------

type SourceLookup = { get(l: Layer, images: Record<string, string>): SourceTex | null };

/** Obiectele 3D ale unei piese: refăcute doar când se schimbă stratul lor (poziție, mărime, setări, imagine). */
export class SolidSet {
  readonly group = new THREE.Group();
  private items = new Map<string, { key: string; meshes: THREE.Mesh[]; tex: THREE.Texture }>();

  update(layers: Layer[], images: Record<string, string>, sources: SourceLookup, targets: THREE.Object3D[], centerX: number, garmentKey: string) {
    const live = new Set<string>();
    for (const l of layers) {
      if (!l.visible || !l.solid?.on || l.placement !== 'sticker' || !['image', 'text', 'shape'].includes(l.kind)) continue;
      const src = sources.get(l, images);
      if (!src) continue;
      live.add(l.id);
      const key = JSON.stringify([garmentKey, l.sticker, l.solid, l.graphic?.color, l.opacity, src.tex.uuid]);
      const old = this.items.get(l.id);
      if (old?.key === key) continue;
      if (old) this.drop(l.id);
      const half = stickerHalf(l, src);
      const geo = solidGeometry(src, 2 * half.x, 2 * half.y, l.solid, l.sticker.flip);
      if (!geo) continue;
      placeOnGarment(geo, l, src, targets);
      const tex = src.tex.clone();
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      const g = THREE.MathUtils.clamp(l.solid.gloss, 0, 1);
      const mat = new THREE.MeshStandardMaterial({
        map: tex, color: l.graphic ? new THREE.Color(l.graphic.color) : 0xffffff,
        roughness: 0.92 - 0.72 * g, metalness: g > 0.7 ? (g - 0.7) * 2 : 0,
        transparent: l.opacity < 1, opacity: l.opacity, side: THREE.FrontSide,
      });
      const meshes = [new THREE.Mesh(geo, mat)];
      // „Ambele părți”: copia în oglindă pe cealaltă parte a hainei
      if (l.sticker.bothSides) {
        // aceeași geometrie, oglindită față de mijlocul hainei (three întoarce singur fețele la scară negativă)
        const m2 = new THREE.Mesh(geo, mat);
        m2.scale.x = -1;
        m2.position.x = 2 * centerX;
        meshes.push(m2);
      }
      for (const m of meshes) { m.castShadow = true; m.raycast = () => {}; this.group.add(m); }
      this.items.set(l.id, { key, meshes, tex });
    }
    for (const id of [...this.items.keys()]) if (!live.has(id)) this.drop(id);
  }

  private drop(id: string) {
    const it = this.items.get(id);
    if (!it) return;
    for (const m of it.meshes) this.group.remove(m);
    it.meshes[0].geometry.dispose();
    (it.meshes[0].material as THREE.Material).dispose();
    it.tex.dispose();
    this.items.delete(id);
  }

  clear() { for (const id of [...this.items.keys()]) this.drop(id); }
  get count() { return this.items.size; }
}
