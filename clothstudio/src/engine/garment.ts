// Modelele: haina demo, manechinul și importul de modele (.glb / .gltf / .obj).
// Convenția UV: v = 0 e SUS (ca în DirectX / GTA / glTF). Toată aplicația lucrează așa.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

export interface Garment {
  /** părțile modelului (mâneci, corp…), fiecare cu geometria în coordonate locale */
  parts: THREE.BufferGeometry[];
  partNames: string[];
  /** textura originală (diffuse); null dacă modelul nu are */
  baseMap: THREE.Texture | null;
  /** normal map-ul original (cutele, cusăturile din joc); doar la hainele din GTA */
  normalMap?: THREE.Texture | null;
  box: THREE.Box3;
  /** centrul pe X, folosit pentru oglindirea stânga/dreapta */
  centerX: number;
}

// ---------- haina demo ----------

interface GridOpts {
  rings: number;
  segs: number;
  /** poziția unui punct: t = 0..1 de-a lungul, a = 0..1 în jur */
  at(t: number, a: number): THREE.Vector3;
  uvRect: [number, number, number, number]; // u0, v0, u1, v1 (v0 sus)
}

function grid({ rings, segs, at, uvRect }: GridOpts) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const [u0, v0, u1, v1] = uvRect;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let s = 0; s <= segs; s++) {
      const a = s / segs;
      const p = at(t, a);
      pos.push(p.x, p.y, p.z);
      uv.push(u0 + (u1 - u0) * a, v0 + (v1 - v0) * t);
    }
  }
  const row = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * row + s, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { pos, uv, idx };
}

function geometryFrom(grids: ReturnType<typeof grid>[]) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const g of grids) {
    const off = pos.length / 3;
    pos.push(...g.pos);
    uv.push(...g.uv);
    idx.push(...g.idx.map((i) => i + off));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // fețele trebuie să fie spre exterior; verificăm și întoarcem dacă e nevoie
  return geo;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function profile(points: [number, number][], y: number) {
  // interpolare liniară pe un profil [y, valoare], y descrescător
  for (let i = 0; i < points.length - 1; i++) {
    const [ya, va] = points[i], [yb, vb] = points[i + 1];
    if (y <= ya && y >= yb) return lerp(va, vb, (ya - y) / (ya - yb));
  }
  return points[points.length - 1][1];
}

/** Un palton lung, cu corp, două mâneci și guler, pe un manechin de 1,8 m. */
export function demoCoat(): Garment {
  const yTop = 1.53, yBot = 0.52;
  const widthProfile: [number, number][] = [[1.53, 0.085], [1.49, 0.16], [1.44, 0.205], [1.3, 0.2], [1.1, 0.188], [0.95, 0.2], [0.52, 0.225]];
  const torsoAt = (thetaStart: number, thetaEnd: number) => (t: number, a: number) => {
    const y = lerp(yTop, yBot, t);
    const rx = profile(widthProfile, y);
    const rz = rx * (y > 1.45 ? 0.78 : 0.64) + 0.01;
    const th = lerp(thetaStart, thetaEnd, a);
    return new THREE.Vector3(Math.sin(th) * rx, y, Math.cos(th) * rz);
  };
  const front = grid({ rings: 40, segs: 40, at: torsoAt(-Math.PI / 2, Math.PI / 2), uvRect: [0.03, 0.03, 0.47, 0.62] });
  const back = grid({ rings: 40, segs: 40, at: torsoAt(Math.PI / 2, (3 * Math.PI) / 2), uvRect: [0.53, 0.03, 0.97, 0.62] });

  const sleeve = (side: 1 | -1, rect: [number, number, number, number]) => {
    const start = new THREE.Vector3(side * 0.17, 1.42, 0);
    const dir = new THREE.Vector3(side * Math.sin(0.78), -Math.cos(0.78), 0).normalize();
    const n1 = new THREE.Vector3(0, 0, 1);
    const n2 = new THREE.Vector3().crossVectors(dir, n1).normalize();
    return grid({
      rings: 24, segs: 28, uvRect: rect,
      at: (t, a) => {
        const r = lerp(0.085, 0.058, t) * (t > 0.96 ? 1.08 : 1);
        const th = a * Math.PI * 2 * side;
        const c = start.clone().addScaledVector(dir, t * 0.64);
        return c.addScaledVector(n1, Math.cos(th) * r).addScaledVector(n2, Math.sin(th) * r * 0.9);
      },
    });
  };
  const collar = grid({
    rings: 6, segs: 48, uvRect: [0.03, 0.9, 0.97, 0.97],
    at: (t, a) => {
      const y = lerp(1.6, 1.5, t);
      const r = lerp(0.075, 0.105, t);
      const th = a * Math.PI * 2 - Math.PI;
      return new THREE.Vector3(Math.sin(th) * r, y, Math.cos(th) * r * 0.85);
    },
  });

  const body = geometryFrom([front, back]);
  const sR = geometryFrom([sleeve(-1, [0.03, 0.66, 0.47, 0.86])]);
  const sL = geometryFrom([sleeve(1, [0.53, 0.66, 0.97, 0.86])]);
  const col = geometryFrom([collar]);
  const parts = [body, sR, sL, col];
  for (const g of parts) fixOutward(g);
  const box = new THREE.Box3();
  parts.forEach((g) => { g.computeBoundingBox(); box.union(g.boundingBox!); });
  return { parts, partNames: ['Corp', 'Mâneca dreaptă', 'Mâneca stângă', 'Guler'], baseMap: woolTexture(), box, centerX: 0 };
}

/** Întoarce triunghiurile dacă normalele ies spre interior (față de axa centrală a piesei). */
function fixOutward(geo: THREE.BufferGeometry) {
  geo.computeBoundingBox();
  const c = geo.boundingBox!.getCenter(new THREE.Vector3());
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
  let score = 0;
  const v = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 7) {
    v.fromBufferAttribute(p, i).sub(c);
    nn.fromBufferAttribute(n, i);
    score += Math.sign(v.dot(nn));
  }
  if (score < 0) {
    const idx = geo.getIndex()!;
    const arr = idx.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) { const t = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = t; }
    idx.needsUpdate = true;
    geo.computeVertexNormals();
  }
}

/** Țesătură de lână gri, generată (pentru haina demo). */
function woolTexture(): THREE.Texture {
  const size = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const noise = new Float32Array(size * size).map(() => rnd());
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      // zgomot fin + fibre diagonale
      const n = noise[i] * 0.5 + noise[(y * size + ((x + 1) % size))] * 0.25 + noise[(((y + 1) % size) * size + x)] * 0.25;
      const twill = Math.sin((x + y) * 0.9) * 0.04;
      const v = 0.42 + (n - 0.5) * 0.16 + twill;
      const c = Math.max(0, Math.min(255, v * 255));
      img.data[i * 4] = c; img.data[i * 4 + 1] = c; img.data[i * 4 + 2] = c * 1.01; img.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

// ---------- manechinul ----------

export function mannequin(): THREE.Group {
  const g = new THREE.Group();
  // culoare de piele (nu albastru-gri), ca până se încarcă pedul real să arate tot a om
  const mat = new THREE.MeshStandardMaterial({ color: 0xc99a7a, roughness: 0.62, metalness: 0 });
  const add = (geo: THREE.BufferGeometry, p: [number, number, number], s: [number, number, number] = [1, 1, 1], rotZ = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p); m.scale.set(...s); m.rotation.z = rotZ;
    g.add(m);
  };
  add(new THREE.CapsuleGeometry(0.15, 0.42, 8, 24), [0, 1.18, 0], [1.15, 1, 0.68]);
  add(new THREE.CapsuleGeometry(0.13, 0.14, 8, 24), [0, 0.92, 0], [1.2, 1, 0.75]);
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.12, 16), [0, 1.56, 0]);
  add(new THREE.SphereGeometry(0.105, 32, 24), [0, 1.69, 0.01], [0.9, 1.1, 1]);
  for (const side of [-1, 1] as const) {
    const ang = 0.78;
    const dir = new THREE.Vector3(side * Math.sin(ang), -Math.cos(ang), 0);
    const start = new THREE.Vector3(side * 0.17, 1.42, 0);
    const mid = start.clone().addScaledVector(dir, 0.34);
    add(new THREE.CapsuleGeometry(0.05, 0.6, 6, 16), [mid.x, mid.y, mid.z], [1, 1, 1], side * ang);
    const hand = start.clone().addScaledVector(dir, 0.72);
    add(new THREE.SphereGeometry(0.045, 16, 12), [hand.x, hand.y, hand.z], [0.8, 1.3, 0.6], side * ang);
    add(new THREE.CapsuleGeometry(0.07, 0.78, 6, 16), [side * 0.09, 0.45, 0]);
    add(new THREE.BoxGeometry(0.09, 0.06, 0.22), [side * 0.09, 0.03, 0.05]);
  }
  return g;
}

// ---------- import ----------

/** Încarcă un model exportat (de ex. din Blender + Sollumz) ca .glb / .gltf / .obj. */
export async function loadGarmentFile(name: string, data: Uint8Array): Promise<Garment> {
  const ext = name.split('.').pop()!.toLowerCase();
  let root: THREE.Object3D;
  if (ext === 'glb' || ext === 'gltf') {
    const loader = new GLTFLoader();
    const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    const gltf = await loader.parseAsync(ext === 'gltf' ? new TextDecoder().decode(data) : buf, '');
    root = gltf.scene;
  } else if (ext === 'obj') {
    root = new OBJLoader().parse(new TextDecoder().decode(data));
  } else {
    throw new Error('Format nesuportat: .' + ext + ' (folosește .glb, .gltf sau .obj)');
  }
  root.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  const partNames: string[] = [];
  let baseMap: THREE.Texture | null = null;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry.clone();
    geo.applyMatrix4(m.matrixWorld);
    if (!geo.getAttribute('uv')) return; // fără UV nu se poate picta
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    // păstrăm doar ce ne trebuie
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    parts.push(geo);
    partNames.push(m.name || `Partea ${parts.length}`);
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    if (!baseMap && mat?.map) baseMap = mat.map;
  });
  if (!parts.length) throw new Error('Modelul nu are nicio piesă cu coordonate UV.');

  const box = new THREE.Box3();
  parts.forEach((g) => { g.computeBoundingBox(); box.union(g.boundingBox!); });
  const size = box.getSize(new THREE.Vector3());
  // modelele exportate în alte unități: aducem la scara unui om de 1,8 m
  const tall = Math.max(size.x, size.y, size.z);
  if (tall > 4 || tall < 0.05) {
    const s = 1.0 / tall;
    parts.forEach((g) => g.scale(s, s, s));
    box.min.multiplyScalar(s); box.max.multiplyScalar(s);
  }
  // hainele GTA au originea în bazin (~1 m de la sol); le ridicăm pe manechin
  if (box.max.y < 1.0) {
    parts.forEach((g) => g.translate(0, 1.0, 0));
    box.min.y += 1.0; box.max.y += 1.0;
  }
  if (baseMap) {
    const t = baseMap as THREE.Texture;
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
  }
  return { parts, partNames, baseMap, box, centerX: (box.min.x + box.max.x) / 2 };
}

/** Încarcă o textură diffuse separată (PNG/JPG) pentru modelul curent. */
export function textureFromImage(img: HTMLImageElement | HTMLCanvasElement): THREE.Texture {
  const t = new THREE.Texture(img);
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// ---------- așezarea pe ped a modelelor importate ----------

/**
 * Zona corpului (pedul freemode, podeaua la y = 0, fața spre +z) în care se așază fiecare categorie.
 * Modelele luate de pe net (Sketchfab etc.) au altă scară și altă origine; le aducem aici.
 */
const FIT_ZONES: Record<string, [number, number, number, number, number, number]> = {
  // minX, minY, minZ, maxX, maxY, maxZ
  head: [-0.11, 1.56, -0.12, 0.11, 1.82, 0.13],
  berd: [-0.12, 1.50, -0.13, 0.12, 1.80, 0.15],
  hair: [-0.12, 1.62, -0.14, 0.12, 1.86, 0.12],
  teef: [-0.14, 1.38, -0.12, 0.14, 1.56, 0.14],
  uppr: [-0.32, 0.98, -0.16, 0.32, 1.58, 0.17],
  jbib: [-0.34, 0.96, -0.17, 0.34, 1.60, 0.19],
  accs: [-0.23, 1.06, -0.16, 0.23, 1.54, 0.19],
  task: [-0.23, 1.04, -0.17, 0.23, 1.55, 0.20],
  decl: [-0.25, 1.05, -0.15, 0.25, 1.55, 0.18],
  hand: [-0.20, 1.00, -0.34, 0.20, 1.52, -0.08],
  lowr: [-0.21, 0.06, -0.15, 0.21, 1.08, 0.15],
  feet: [-0.18, 0.00, -0.12, 0.18, 0.16, 0.20],
};

/** Copie a hainei așezată pe ped: rotire, potrivire în zona categoriei, apoi ajustările manuale. */
export function fitGarment(g: Garment, component: string, fit: { auto: boolean; rot: number; scale: number; offset: [number, number, number] }): Garment {
  const parts = g.parts.map((p) => p.clone());
  const m = new THREE.Matrix4();
  if (fit.rot) {
    const r = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(fit.rot));
    parts.forEach((p) => p.applyMatrix4(r));
  }
  const box = new THREE.Box3();
  parts.forEach((p) => { p.computeBoundingBox(); box.union(p.boundingBox!); });
  const zone = FIT_ZONES[component] ?? FIT_ZONES.jbib;
  const zb = new THREE.Box3(new THREE.Vector3(zone[0], zone[1], zone[2]), new THREE.Vector3(zone[3], zone[4], zone[5]));
  const size = box.getSize(new THREE.Vector3());
  const zs = zb.getSize(new THREE.Vector3());
  let s = fit.scale;
  const c = box.getCenter(new THREE.Vector3());
  const zc = zb.getCenter(new THREE.Vector3());
  if (fit.auto) {
    // scara care încape în zonă pe lățime și înălțime (adâncimea o lăsăm liberă: veste groase, buzunare)
    s *= Math.min(zs.x / Math.max(size.x, 1e-4), zs.y / Math.max(size.y, 1e-4));
    m.makeTranslation(zc.x + fit.offset[0], zc.y + fit.offset[1], zc.z + fit.offset[2]);
    m.multiply(new THREE.Matrix4().makeScale(s, s, s));
    m.multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  } else {
    m.makeTranslation(fit.offset[0], fit.offset[1], fit.offset[2]);
    m.multiply(new THREE.Matrix4().makeScale(s, s, s));
  }
  parts.forEach((p) => { p.applyMatrix4(m); p.computeBoundingBox(); });
  const out = new THREE.Box3();
  parts.forEach((p) => out.union(p.boundingBox!));
  return { ...g, parts, box: out, centerX: (out.min.x + out.max.x) / 2 };
}

/** Modelele importate stau de obicei culcate pe o parte sau cu spatele: dacă e mai adânc decât lat, îl întoarcem. */
export function guessRotation(g: Garment): number {
  const s = g.box.getSize(new THREE.Vector3());
  return s.z > s.x * 1.2 ? 90 : 0;
}
