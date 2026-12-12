// Acțiunile folosite din mai multe locuri (bara de jos, panouri, scurtături).
import type { Viewport } from '../engine/viewport';
import { useStudio, makeLayer, newId, emptyDocument } from '../state/store';
import { openFile, saveFile, exportFiles, autosaveClear } from '../platform';
import { parse, serialize, safeName, buildExport, PROJECT_EXT, bytesToBase64 } from '../engine/project';
import { loadImage } from '../engine/sources';
import type { ShapeType, GarmentRef, ComponentKey, Gender } from '../state/types';
import type { DdsFormat } from '../engine/dds';

let vp: Viewport | null = null;
export const setViewport = (v: Viewport | null) => { vp = v; };
export const getViewport = () => vp;

const st = () => useStudio.getState();

function stickerDefaults() {
  const p = vp?.frontPoint(0.74);
  return p ? { pos: p.pos, normal: p.normal } : {};
}

const IMG_FILTERS = [{ name: 'Imagini', extensions: ['png', 'jpg', 'jpeg', 'webp'] }];

function mimeOf(name: string) {
  const e = name.split('.').pop()!.toLowerCase();
  return e === 'jpg' || e === 'jpeg' ? 'image/jpeg' : e === 'webp' ? 'image/webp' : 'image/png';
}

async function pickImageDataUrl() {
  const f = await openFile(IMG_FILTERS);
  if (!f) return null;
  const dataUrl = `data:${mimeOf(f.name)};base64,${bytesToBase64(f.data)}`;
  const img = await loadImage(dataUrl);
  return { dataUrl, name: f.name.replace(/\.[^.]+$/, ''), img };
}

export async function addImageLayer() {
  try {
    const r = await pickImageDataUrl();
    if (!r) return;
    const id = newId('img');
    const l = makeLayer('image', { name: r.name, imageId: id });
    l.sticker = { ...l.sticker, ...stickerDefaults() };
    st().addLayer(l, { id, dataUrl: r.dataUrl });
  } catch (e) {
    st().showToast((e as Error).message);
  }
}

export async function replaceLayerImage(layerId: string) {
  const r = await pickImageDataUrl();
  if (!r) return;
  const id = newId('img');
  st().edit((d) => ({
    ...d,
    images: { ...d.images, [id]: r.dataUrl },
    layers: d.layers.map((l) => (l.id === layerId ? { ...l, imageId: id, name: r.name } : l)),
  }));
}

export function addTextLayer() {
  const l = makeLayer('text');
  l.sticker = { ...l.sticker, ...stickerDefaults(), size: 22 };
  st().addLayer(l);
}

export function addShapeLayer(type: ShapeType = 'star') {
  const l = makeLayer('shape', { shape: { type, color: '#e8c341', color2: '#1b1e24' } });
  l.sticker = { ...l.sticker, ...stickerDefaults(), size: 12 };
  if (type === 'stripes') { l.placement = 'whole'; l.whole = { ...l.whole, mode: 'repeat', tile: 18 }; }
  st().addLayer(l);
}

/** Culoarea de bază a hainei: stratul de culoare de jos (îl creează dacă nu există). */
export function setBaseColor(color: string) {
  const s = st();
  const base = s.doc.layers[0];
  if (base && base.kind === 'color' && base.parts === null) s.updateLayer(base.id, { color }, 'color');
  else s.addLayer(makeLayer('color', { color, name: 'Culoare de bază' }));
}

export async function saveProject() {
  const s = st();
  const name = safeName(s.doc.name);
  const data = new TextEncoder().encode(serialize(s.doc));
  const path = await saveFile(`${name}.${PROJECT_EXT}`, data, [{ name: 'Proiect CONSTA Cloth Studio', extensions: [PROJECT_EXT] }]);
  if (path) { s.markSaved(); s.showToast('Proiect salvat'); }
}

export async function openProject() {
  const f = await openFile([{ name: 'Proiect CONSTA Cloth Studio', extensions: [PROJECT_EXT] }]);
  if (!f) return;
  try {
    st().loadDocument(parse(new TextDecoder().decode(f.data)));
    st().showToast('Proiect deschis: ' + f.name);
  } catch (e) {
    st().showToast((e as Error).message);
  }
}

export function newProject(garment?: GarmentRef) {
  st().loadDocument(emptyDocument(garment));
  st().setStep('garment');
  autosaveClear();
}

export async function exportTexture(format: DdsFormat | 'auto') {
  if (!vp) return;
  const s = st();
  if (!s.doc.layers.some((l) => l.visible)) { s.showToast('Adaugă cel puțin un strat vizibil.'); return; }
  vp.compositor.render(s.doc);
  const px = vp.compositor.readPixels();
  const files = await buildExport(s.doc, px, { format });
  const where = await exportFiles(files);
  if (where) s.showToast('Exportat în ' + where);
}

export async function importModel(component: ComponentKey, gender: Gender) {
  const f = await openFile([{ name: 'Model 3D', extensions: ['glb', 'gltf', 'obj'] }]);
  if (!f) return;
  const s = st();
  const ref: GarmentRef = { id: 'file:' + f.name, name: f.name.replace(/\.[^.]+$/, ''), component, gender };
  s.setGarment(ref, { name: f.name, base64: bytesToBase64(f.data) });
}

export async function importBaseTexture() {
  const r = await pickImageDataUrl();
  if (!r) return;
  st().edit((d) => ({ ...d, baseTexture: r.dataUrl }));
}
