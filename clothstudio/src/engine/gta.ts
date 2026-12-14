// Hainele din GTA V, citite de CONSTA Optimise din jocul instalat (API local https://gta.consta).
import * as THREE from 'three';
import { GTA_API, isDesktop, callHost } from '../platform';
import type { Garment } from './garment';

export interface GtaStatus {
  state: 'idle' | 'loading' | 'ready' | 'error' | 'missing'; message: string; count: number; gamePath?: string;
  /** verificarea hainelor (care sunt haine reale) */
  checking?: boolean; checkDone?: number; checkTotal?: number; broken?: number;
}

export interface GtaGarment {
  id: string;           // m|dlc|jbib_024_u
  gender: 'male' | 'female';
  component: string;
  index: number;
  suffix: string;
  dlc: string;
  variants: string[];
  /** game = din GTA V, import = din fișiere descărcate */
  source?: 'game' | 'import';
  /** are fizică (.yld): flutură în joc */
  physics?: boolean;
  /** de ce nu e bună de purtat (model gol, placă plată, textură de umplutură…); lipsă = haină reală */
  problem?: string | null;
}

/** Pedul freemode are originea în bazin; în editor podeaua e la y = 0. */
const FLOOR_OFFSET = 1.0;

export async function gtaStatus(): Promise<GtaStatus> {
  if (!isDesktop) return { state: 'missing', message: 'Hainele din GTA V se văd doar în CONSTA Optimise.', count: 0 };
  try {
    const r = await fetch(`${GTA_API}/status`, { cache: 'no-store' });
    return await r.json();
  } catch {
    return { state: 'error', message: 'Aplicația nu răspunde.', count: 0 };
  }
}

let listCache: Promise<GtaGarment[]> | null = null;
export function gtaList(): Promise<GtaGarment[]> {
  if (!listCache) {
    listCache = fetch(`${GTA_API}/list`).then((r) => r.json()).catch((e) => { listCache = null; throw e; });
  }
  return listCache;
}
export const resetGtaList = () => { listCache = null; };

export const thumbUrl = (id: string) => `${GTA_API}/thumb?id=${encodeURIComponent(id)}`;
export const thumb3dUrl = (id: string) => `${GTA_API}/thumb3d?id=${encodeURIComponent(id)}`;
export const texUrl = (id: string, v: string, max = 2048) => `${GTA_API}/tex?id=${encodeURIComponent(id)}&v=${v}&max=${max}`;
export const nrmUrl = (id: string, max = 2048) => `${GTA_API}/nrm?id=${encodeURIComponent(id)}&max=${max}`;

/** Decodează formatul CSM1 trimis de aplicație: o geometrie pe piesă. */
/** ce am găsit în ultimul model citit (pentru jurnal) */
let meshInfo: string[] = [];

function decodeMesh(buf: ArrayBuffer): THREE.BufferGeometry[] {
  meshInfo = [];
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'CSM1') throw new Error('Model invalid');
  let o = 4;
  const count = dv.getInt32(o, true); o += 4;
  const out: THREE.BufferGeometry[] = [];
  for (let p = 0; p < count; p++) {
    const n = dv.getInt32(o, true); o += 4;
    const ni = dv.getInt32(o, true); o += 4;
    const pos = new Float32Array(buf.slice(o, o + n * 12)); o += n * 12;
    const nrm = new Float32Array(buf.slice(o, o + n * 12)); o += n * 12;
    const uv = new Float32Array(buf.slice(o, o + n * 8)); o += n * 8;
    const idx = new Uint32Array(buf.slice(o, o + ni * 4)); o += ni * 4;
    for (let i = 1; i < pos.length; i += 3) pos[i] += FLOOR_OFFSET;
    // UV-uri în afara foii (unele haine cu fizică le au deplasate cu o foaie întreagă): le aducem în 0..1
    let mu = Infinity, mv = Infinity, Mu = -Infinity, Mv = -Infinity;
    for (let i = 0; i < uv.length; i += 2) { mu = Math.min(mu, uv[i]); Mu = Math.max(Mu, uv[i]); mv = Math.min(mv, uv[i + 1]); Mv = Math.max(Mv, uv[i + 1]); }
    const su = Math.floor(mu + 1e-4), sv = Math.floor(mv + 1e-4);
    if ((su || sv) && Mu - su <= 1.0001 && Mv - sv <= 1.0001) for (let i = 0; i < uv.length; i += 2) { uv[i] -= su; uv[i + 1] -= sv; }
    // normale lipsă (materialul cu fizică vine fără ele): le calculăm din triunghiuri
    let nl = 0;
    for (let i = 0; i < Math.min(nrm.length, 300); i += 3) nl += Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]);
    const missingNormals = nl / Math.max(1, Math.min(nrm.length, 300) / 3) < 0.5;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (missingNormals) g.computeVertexNormals();
    g.computeBoundingBox();
    meshInfo.push(`piesa ${p}: ${n} vârfuri, uv ${mu.toFixed(2)}..${Mu.toFixed(2)} / ${mv.toFixed(2)}..${Mv.toFixed(2)}${su || sv ? ` (mutat ${su},${sv})` : ''}${missingNormals ? ', normale refăcute' : ''}`);
    out.push(g);
  }
  return out;
}

async function fetchMesh(id: string) {
  const r = await fetch(`${GTA_API}/mesh?id=${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'Modelul nu s-a putut citi');
  const geos = decodeMesh(await r.arrayBuffer());
  callHost('log', { text: `model ${id}: ${meshInfo.join('; ')}` }).catch(() => {});
  return geos;
}

function loadTexture(url: string, srgb: boolean): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(url, (t) => {
      t.flipY = false; // UV-urile GTA au v = 0 sus, ca imaginea
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      resolve(t);
    }, undefined, () => resolve(null));
  });
}

const PART_NAMES: Record<string, string> = { jbib: 'Geaca', accs: 'Tricoul', uppr: 'Brațele', lowr: 'Pantalonii', feet: 'Pantofii', task: 'Vesta', hand: 'Geanta', teef: 'Accesoriul', berd: 'Masca', decl: 'Decalul', head: 'Capul', hair: 'Părul' };

/** O haină din joc, gata pentru editor (modelul + textura variantei alese). */
export async function loadGtaGarment(id: string, variant: string, maxTex = 2048): Promise<Garment> {
  const comp = id.split('|')[2]?.split('_')[0] ?? '';
  const [parts, baseMap, normalMap] = await Promise.all([fetchMesh(id), loadTexture(texUrl(id, variant, maxTex), false), loadTexture(nrmUrl(id, maxTex), false)]);
  if (!parts.length) throw new Error('Haina nu are geometrie');
  const box = new THREE.Box3();
  parts.forEach((g) => box.union(g.boundingBox!));
  const label = PART_NAMES[comp] ?? 'Piesa';
  return {
    parts,
    partNames: parts.map((_, i) => (parts.length === 1 ? label : `${label} ${i + 1}`)),
    baseMap,
    normalMap,
    box,
    centerX: 0, // pedul e simetric față de x = 0
  };
}

export interface BodyPart { component: string; geos: THREE.BufferGeometry[]; map: THREE.Texture | null }

const BODY_COMPONENTS = ['head', 'uppr', 'lowr', 'feet', 'hand'];

/** Corpul pedului freemode: componentele de bază (numărul 0) din jocul de bază. */
export async function loadGtaBody(gender: 'male' | 'female'): Promise<BodyPart[]> {
  const list = await gtaList();
  const g = gender === 'male' ? 'm' : 'f';
  const picks = BODY_COMPONENTS
    .map((c) => list.find((x) => x.id.startsWith(`${g}|base|${c}_000_`)))
    .filter((x): x is GtaGarment => !!x);
  const parts = await Promise.all(picks.map(async (p) => {
    try {
      const [geos, map] = await Promise.all([fetchMesh(p.id), loadTexture(texUrl(p.id, p.variants[0] ?? 'a', 1024), true)]);
      return { component: p.component, geos, map };
    } catch { return null; }
  }));
  return parts.filter((x): x is BodyPart => !!x);
}

export const COMPONENT_LABEL: Record<string, string> = PART_NAMES;
