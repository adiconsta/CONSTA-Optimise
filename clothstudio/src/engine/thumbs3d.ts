// Miniaturi 3D pentru catalog: fiecare haină e randată din jocul utilizatorului, cu textura ei,
// o singură dată; aplicația o păstrează pe disc (thumbs3d), deci data viitoare apare instant.
import * as THREE from 'three';
import { loadGtaGarment, type GtaGarment } from './gta';
import { callHost } from '../platform';

const SIZE = 224;
let renderer: THREE.WebGLRenderer | null = null;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 20);
const queue: { g: GtaGarment; resolve(url: string | null): void }[] = [];
let busy = false;
const done = new Map<string, Promise<string | null>>();

function setup() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x1b2a30, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(1.5, 2.5, 3);
  const rim = new THREE.DirectionalLight(0x7fe6ff, 1.0);
  rim.position.set(-2.5, 1.5, -2);
  scene.add(key, rim);
  return renderer;
}

async function renderOne(g: GtaGarment): Promise<string | null> {
  const r = setup();
  const garment = await loadGtaGarment(g.id, g.variants[0] ?? 'a', 512);
  const map = garment.baseMap ? garment.baseMap.clone() : null;
  if (map) { map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; }
  const mat = new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0x8a8f94, roughness: 0.8, side: THREE.DoubleSide });
  const group = new THREE.Group();
  garment.parts.forEach((geo) => group.add(new THREE.Mesh(geo, mat)));
  scene.add(group);
  // încadrare: privire din față, puțin din lateral și de sus
  const box = garment.box;
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) * 0.6 + 0.02;
  const dist = radius / Math.tan(THREE.MathUtils.degToRad(13));
  camera.position.set(c.x + dist * 0.35, c.y + dist * 0.12, c.z + dist * 0.93);
  camera.lookAt(c);
  r.render(scene, camera);
  const url = r.domElement.toDataURL('image/webp', 0.85);
  scene.remove(group);
  garment.parts.forEach((p) => p.dispose());
  mat.dispose(); map?.dispose(); garment.baseMap?.dispose();
  return url;
}

async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const job = queue.pop()!; // cele cerute ultimele = cele vizibile acum
    try {
      const url = await renderOne(job.g);
      if (url) callHost('saveThumb3d', { id: job.g.id, data: url }).catch(() => {});
      job.resolve(url);
    } catch (e) {
      callHost('log', { text: `miniatura ${job.g.id}: ${(e as Error).message}` }).catch(() => {});
      job.resolve(null);
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  busy = false;
}

/** Randează miniatura (o singură dată pe sesiune; pe disc o păstrează aplicația). */
export function render3dThumb(g: GtaGarment): Promise<string | null> {
  let p = done.get(g.id);
  if (!p) {
    p = new Promise((resolve) => { queue.push({ g, resolve }); pump(); });
    done.set(g.id, p);
  }
  return p;
}
