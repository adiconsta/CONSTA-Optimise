// Acțiunile folosite din mai multe locuri (bara de jos, panouri, scurtături).
import type { Viewport } from '../engine/viewport';
import { useStudio, makeLayer, newId, emptyDocument } from '../state/store';
import { openFile, saveFile, exportFiles, autosaveClear, callHost, saves } from '../platform';
import { parse, serialize, safeName, buildExport, PROJECT_EXT, bytesToBase64 } from '../engine/project';
import { loadImage } from '../engine/sources';
import type { ShapeType, GarmentRef, ComponentKey, Gender, PatternType, Layer, Piece, StudioDocument, Variant } from '../state/types';
import { patternInfo } from '../engine/patterns';
import { isDesktop } from '../platform';
import { GANG_KITS, type GangKit } from '../engine/kits';
import { encodeDdsAsync, type DdsFormat } from '../engine/dds';
import { variantsOf, pieceVariants } from '../state/store';

let vp: Viewport | null = null;
export const currentViewport = () => vp;
export const setViewport = (v: Viewport | null) => { vp = v; (window as unknown as { __vp?: unknown }).__vp = v; };
export const getViewport = () => vp;

const st = () => useStudio.getState();

function stickerDefaults(yFrac = 0.74, side: 'front' | 'back' = 'front', xFrac = 0.5) {
  const p = vp?.frontPoint(yFrac, side, xFrac);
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

export async function addGraphic(src: string, label: string, color = '#e8c341', full = false, tile = false) {
  const { tintGraphic } = await import('./graphics');
  const dataUrl = full
    ? await fetch(src).then((r) => r.blob()).then((b) => new Promise<string>((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result as string); fr.readAsDataURL(b); }))
    : await tintGraphic(src, color);
  const id = newId('img');
  const l = makeLayer('image', { name: label, imageId: id, ...(full ? { shading: 0.25 } : { graphic: { src, color } }) });
  l.sticker = { ...l.sticker, ...stickerDefaults(full ? 0.66 : 0.74, full ? 'back' : 'front'), size: full ? 30 : 20 };
  if (tile) { l.placement = 'whole'; l.whole = { mode: 'repeat', tile: 30, rotation: 0, flip: false }; l.shading = 0.5; }
  st().addLayer(l, { id, dataUrl });
}

/** Recolorează o grafică din bibliotecă (imagine nouă, pas de undo). */
export async function recolorGraphic(layerId: string, color: string) {
  const l = st().doc.layers.find((x) => x.id === layerId);
  if (!l?.graphic) return;
  const { tintGraphic } = await import('./graphics');
  const dataUrl = await tintGraphic(l.graphic.src, color);
  const id = newId('img');
  st().edit((d) => ({
    ...d,
    images: { ...d.images, [id]: dataUrl },
    layers: d.layers.map((x) => (x.id === layerId ? { ...x, imageId: id, graphic: { ...x.graphic!, color } } : x)),
  }), 'graphic-' + layerId);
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

/** Scoate fundalul imaginii stratului (pas de undo). */
export async function removeLayerBackground(layerId: string, holes = false, tolerance = 30) {
  const l = st().doc.layers.find((x) => x.id === layerId);
  // pornim mereu de la imaginea originală (dacă ai mai scos fundalul o dată), ca setările să se poată schimba
  const origId = l?.srcImageId && st().doc.images[l.srcImageId] ? l.srcImageId : l?.imageId;
  const src = origId ? st().doc.images[origId] : undefined;
  if (!l || !src) return;
  st().showToast('Scot fundalul…');
  const { removeBackground } = await import('../engine/bgremove');
  const r = await removeBackground(src, tolerance, holes);
  if (r.already) { st().showToast('Imaginea nu are fundal de scos (marginile sunt deja transparente).'); return; }
  const id = newId('img');
  st().edit((d) => ({
    ...d,
    images: { ...d.images, [id]: r.dataUrl },
    layers: d.layers.map((x) => (x.id === layerId ? { ...x, imageId: id, srcImageId: origId, graphic: undefined } : x)),
  }));
  st().showToast(holes ? 'Fundal scos, inclusiv golurile dinăuntru.' : 'Fundal scos. Dacă au rămas pete în interior (litere, inele), apasă „și golurile dinăuntru”.');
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

/** Hărțile UV 4K ale tuturor hainelor din outfit: șablon cu linii (transparent) + textura originală cu linii. */
export async function exportUvMaps() {
  if (!vp) return;
  const d = st().doc;
  const maps = vp.uvMaps(4096);
  if (!maps.length) { st().showToast('Nu e nicio haină încărcată'); return; }
  const names = new Map<string, string>([[d.pieceId ?? 'p0', d.garment.name], ...(d.others ?? []).map((p) => [p.id, p.garment.name] as [string, string])]);
  const used = new Set<string>();
  const clean = (s: string) => s.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'Haina';
  const png = (c: HTMLCanvasElement) => new Promise<Uint8Array>((res, rej) => c.toBlob((b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a))) : rej(new Error('PNG'))), 'image/png'));
  const files: { path: string; data: Uint8Array }[] = [];
  st().showToast(`Fac hărțile UV 4K pentru ${maps.length} ${maps.length === 1 ? 'haină' : 'haine'}…`);
  for (const m of maps) {
    let base = clean(names.get(m.id) ?? 'Haina');
    for (let k = 2; used.has(base); k++) base = `${clean(names.get(m.id) ?? 'Haina')} ${k}`;
    used.add(base);
    files.push({ path: `Harti UV/${base} - UV 4K.png`, data: await png(m.wire) });
    if (m.withTex) files.push({ path: `Harti UV/${base} - UV 4K cu textura.png`, data: await png(m.withTex) });
  }
  try {
    const where = await exportFiles(files);
    if (where) st().showToast(`Hărți UV salvate (${files.length} imagini 4096 × 4096)`);
  } catch (e) { st().showToast('Nu s-au putut salva: ' + (e as Error).message); }
}

/** Cele 24 de imagini care se rotesc, cu pedul real din GTA (îl așteaptă câteva secunde dacă încă se încarcă). */
async function previewFrames(): Promise<{ frames: string[]; ped: 'gta' | 'simplu' }> {
  if (!vp) return { frames: [], ped: 'simplu' };
  const gta = isDesktop ? await vp.waitBody(10000) : false;
  const frames: string[] = [];
  for (let i = 0; i < 24; i++) frames.push(vp.capture((i / 24) * 360, 360, 450, true).toDataURL('image/webp', 0.82));
  return { frames, ped: gta ? 'gta' : 'simplu' };
}

/** Salvările vechi, făcute cu manechinul: la deschidere le refacem pozele cu pedul real (fără versiune nouă). */
async function refreshOldPreview(id: string) {
  try {
    const pv = await saves.preview(id);
    if (!pv || pv.ped === 'gta' || !vp || !isDesktop) return;
    const d = st().doc;
    await vp.waitOutfit((d.others ?? []).filter((p) => !p.hidden).length);
    if (!(await vp.waitBody(20000)) || st().doc.saveId !== id) return;
    await new Promise((r) => setTimeout(r, 1500)); // texturile compuse să apuce să se deseneze
    const { frames, ped } = await previewFrames();
    if (st().doc.saveId !== id) return;
    await saves.writePreview(id, { ...pv, frames, ped });
  } catch { /* rămân pozele vechi */ }
}

/** Salvează designul (tot outfit-ul) în „Salvări”, cu 24 de imagini pentru previzualizarea 3D care se rotește. */
export async function saveToSaves(name?: string, asNew = false) {
  if (!vp) return;
  const s0 = st();
  const docName = (name ?? s0.doc.name).trim() || 'Design';
  const saveId = (!asNew && s0.doc.saveId) || `${safeName(docName).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'design'}-${Date.now().toString(36)}`;
  useStudio.setState({ doc: { ...s0.doc, name: docName, saveId, updatedAt: Date.now() } });
  const d = st().doc;
  const { frames, ped } = await previewFrames();
  const pieces = [d.garment.name, ...(d.others ?? []).filter((p) => !p.hidden).map((p) => p.garment.name)];
  try {
    await saves.write(saveId, serialize(d), { name: docName, pieces, frames, savedAt: Date.now(), ped });
    st().markSaved();
    st().showToast(`Salvat în Salvări: ${docName}`);
    return true;
  } catch (e) {
    st().showToast('Nu s-a putut salva: ' + (e as Error).message);
    return false;
  }
}

/** Deschide o versiune mai veche a unei salvări (salvarea ei următoare o face din nou versiunea curentă). */
export async function openSaveVersion(id: string, ver: string) {
  try {
    const doc = parse(await saves.readVersion(id, ver));
    st().loadDocument({ ...doc, saveId: id });
    st().showToast('Ai deschis o versiune mai veche. Dacă o salvezi, devine cea curentă (cea de acum rămâne în istoric).');
    return true;
  } catch (e) {
    st().showToast((e as Error).message);
    return false;
  }
}

/** Deschide o salvare din „Salvări”. */
export async function openSave(id: string) {
  try {
    const doc = parse(await saves.read(id));
    st().loadDocument({ ...doc, saveId: id });
    st().showToast('Deschis: ' + doc.name);
    void refreshOldPreview(id);
    return true;
  } catch (e) {
    st().showToast((e as Error).message);
    return false;
  }
}

/** Toate hainele unui design (cea editată + restul outfit-ului), ca listă. */
function piecesOf(d: StudioDocument): Piece[] {
  const active: Piece = {
    id: d.pieceId ?? 'p0', label: d.pieceLabel, zones: d.pieceZones, variants: d.pieceVariants, variantId: d.pieceVariantId,
    garment: d.garment, layers: d.layers, textureSize: d.textureSize, modelFile: d.modelFile, baseTexture: d.baseTexture,
  };
  return [active, ...(d.others ?? [])];
}

/**
 * Pune hainele din `src` (altă salvare) în `target`, lângă cele existente.
 * Imaginile / grupurile / id-urile care s-ar bate cap în cap primesc id-uri noi.
 * Pe ped stă o haină pe categorie: dacă locul e ocupat (sau e alt gen), haina adusă intră ascunsă în „Hainele tale”.
 */
function mergeDesign(target: StudioDocument, src: StudioDocument, srcName: string): { doc: StudioDocument; added: number; hidden: string[] } {
  const images = { ...target.images };
  const imgMap = new Map<string, string>();
  for (const [k, v] of Object.entries(src.images ?? {})) {
    let id = k;
    if (images[k] !== undefined && images[k] !== v) id = newId('img');
    images[id] = v;
    imgMap.set(k, id);
  }
  const im = (k?: string) => (k ? imgMap.get(k) ?? k : k);
  const groups = { ...(target.groups ?? {}) };
  const grpMap = new Map<string, string>();
  for (const [k, g] of Object.entries(src.groups ?? {})) {
    const id = groups[k] ? newId('g') : k;
    groups[id] = g;
    grpMap.set(k, id);
  }
  const usedLayer = new Set(piecesOf(target).flatMap((p) => [...p.layers, ...(p.variants ?? []).flatMap((v) => v.layers)]).map((l) => l.id));
  const layerMap = new Map<string, string>();
  const fixLayer = (l: Layer): Layer => {
    let id = layerMap.get(l.id);
    if (!id) { id = usedLayer.has(l.id) ? newId('l') : l.id; layerMap.set(l.id, id); }
    return { ...l, id, imageId: im(l.imageId), maskId: im(l.maskId), srcImageId: im(l.srcImageId), clipId: im(l.clipId), group: l.group ? grpMap.get(l.group) ?? l.group : l.group };
  };
  const fixVariant = (v: Variant): Variant => ({ ...v, layers: v.layers.map(fixLayer) });

  const gender = target.garment.gender;
  const shown = piecesOf(target).filter((p, i) => i === 0 || !p.hidden);
  const taken = new Set(shown.filter((p) => p.garment.gender === gender).map((p) => p.garment.component));
  const hidden: string[] = [];
  const incoming: Piece[] = [];
  for (const p of piecesOf(src)) {
    if (src.others?.some((o) => o.id === p.id) && p.hidden) continue; // hainele ascunse din salvare nu le aducem
    if (!p.layers.length && !(p.variants ?? []).length && p.garment.id.startsWith('demo:')) continue; // haina goală de pornire
    const hide = p.garment.gender !== gender || taken.has(p.garment.component);
    if (!hide) taken.add(p.garment.component);
    const label = p.label ?? `${p.garment.name} (${srcName})`;
    if (hide) hidden.push(label);
    incoming.push({
      ...p, id: newId('p'), label, hidden: hide,
      layers: p.layers.map(fixLayer),
      variants: p.variants?.map(fixVariant),
      zones: p.zones?.map((z) => ({ ...z, maskId: im(z.maskId) ?? z.maskId })),
    });
  }
  return { doc: { ...target, images, groups, others: [...(target.others ?? []), ...incoming] }, added: incoming.length, hidden };
}

function mergeToast(added: number, hidden: string[]) {
  if (!added) return 'Salvarea nu are nicio haină cu design de adăugat.';
  if (!hidden.length) return added === 1 ? 'Haina a fost pusă pe ped, lângă celelalte.' : `${added} haine au fost puse pe ped, lângă celelalte.`;
  return `${hidden.join(', ')}: e aceeași categorie (sau alt gen) cu o haină deja pe ped, așa că am pus-o ascunsă în „Hainele tale”. Apasă pe ochi ca s-o vezi în locul celeilalte.`;
}

/** Adaugă hainele dintr-o salvare în designul deschis acum (se poate da Undo). */
export async function addSaveToCurrent(id: string) {
  try {
    const src = parse(await saves.read(id));
    let res: ReturnType<typeof mergeDesign> | null = null;
    st().edit((d) => { res = mergeDesign(d, src, src.name); return res.doc; });
    const r = res as ReturnType<typeof mergeDesign> | null;
    if (r) st().showToast(mergeToast(r.added, r.hidden));
    return true;
  } catch (e) {
    st().showToast((e as Error).message);
    return false;
  }
}

/** Deschide mai multe salvări împreună, ca un design nou (salvările rămân neschimbate). */
export async function openSavesTogether(ids: string[]) {
  try {
    const docs = await Promise.all(ids.map(async (id) => parse(await saves.read(id))));
    let doc: StudioDocument = { ...docs[0], saveId: undefined };
    let added = 0;
    const hidden: string[] = [];
    for (const d of docs.slice(1)) {
      const r = mergeDesign(doc, d, d.name);
      doc = r.doc; added += r.added; hidden.push(...r.hidden);
    }
    doc = { ...doc, name: docs.map((d) => d.name).join(' + ').slice(0, 60), updatedAt: Date.now() };
    st().loadDocument(doc);
    useStudio.setState({ dirty: true });
    st().showToast(hidden.length ? mergeToast(added, hidden)
      : 'Toate hainele sunt pe același ped. E un design nou: salvează-l dacă vrei să-l păstrezi (salvările de la care ai pornit rămân neschimbate).');
    return true;
  } catch (e) {
    st().showToast((e as Error).message);
    return false;
  }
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

export async function exportTexture(format: DdsFormat | 'auto', allVariants = true) {
  if (!vp) return;
  const s = st();
  if (!s.doc.layers.some((l) => l.visible)) { s.showToast('Adaugă cel puțin un strat vizibil.'); return; }
  let files: Awaited<ReturnType<typeof buildExport>> = [];
  if (allVariants && s.doc.pieceVariants?.length) {
    const vars = variantsOf(s.doc);
    for (let k = 0; k < vars.length; k++) {
      await vp.warmLayers(vars[k].layers, s.doc.images);
      vp.compositor.render({ ...s.doc, layers: vars[k].layers });
      const pxv = vp.compositor.readPixels();
      const garment = { ...s.doc.garment, variant: variantLetter(s.doc.garment.variant, k) };
      files = files.concat(await buildExport({ ...s.doc, garment, name: `${s.doc.name} - ${vars[k].name}`, layers: vars[k].layers }, pxv, { format }));
    }
    vp.compositor.render(s.doc);
    const where = await exportFiles(files);
    if (where) s.showToast(`Exportate ${vars.length} variante în ` + where);
    return;
  }
  vp.compositor.render(s.doc);
  const px = vp.compositor.readPixels();
  files = await buildExport(s.doc, px, { format });
  const where = await exportFiles(files);
  if (where) s.showToast('Exportat în ' + where);
}

export async function importModel(component: ComponentKey, gender: Gender) {
  const f = await openFile([{ name: 'Model 3D', extensions: ['glb', 'gltf', 'obj'] }]);
  if (!f) return;
  const s = st();
  const ref: GarmentRef = { id: 'file:' + f.name, name: f.name.replace(/\.[^.]+$/, ''), component, gender };
  s.wearGarment(ref, { name: f.name, base64: bytesToBase64(f.data) });
}

/** Haine descărcate (mod-uri FiveM): aplicația citește folderul și le pune în catalog la „Importat”. */
export async function importClothesFolder(): Promise<number | null> {
  try {
    const r = await callHost<{ added: number; folder: string }>('importFolder');
    if (!r) return null;
    st().showToast(r.added ? `Am adăugat ${r.added} haine din ${r.folder.split(/[\\/]/).pop()}` : 'Nu am găsit haine noi (.ydd) în folderul ăsta.');
    return r.added;
  } catch (e) {
    st().showToast((e as Error).message);
    return null;
  }
}

export async function importBaseTexture() {
  const r = await pickImageDataUrl();
  if (!r) return;
  st().edit((d) => ({ ...d, baseTexture: r.dataUrl }));
}

export function addSticker(type: ShapeType, color = '#e8c341') {
  const l = makeLayer('shape', { name: 'Sticker', shape: { type, color, color2: '#1b1e24' } });
  l.sticker = { ...l.sticker, ...stickerDefaults(), size: 14 };
  st().addLayer(l);
}

export function addPatternLayer(type: PatternType = 'camo') {
  const info = patternInfo(type);
  const l = makeLayer('pattern', { name: info.label, pattern: { type, colors: [...info.colors], detail: 0.5, seed: Math.floor(Math.random() * 1000), text: type === 'monogram' ? 'CS' : undefined } });
  if (!info.tile) l.whole = { ...l.whole, mode: 'stretch' };
  if (info.premium) { l.whole = { ...l.whole, tile: 45 }; l.shading = 0.6; }
  st().addLayer(l);
}

export function addPaintLayer() {
  st().addLayer(makeLayer('paint'));
}

function backText(text: string, font: string, color: string, outline: string, curve: number, yFrac: number, size: number): Layer {
  const l = makeLayer('text', {
    name: curve > 0 ? 'Rocker sus' : curve < 0 ? 'Rocker jos' : 'Text spate',
    text: { text, font, color, bold: true, italic: false, outline, outlineWidth: 6, gradient: null, shadow: 4, shadowColor: '#000000', curve, spacing: 6 },
  });
  l.sticker = { ...l.sticker, ...stickerDefaults(yFrac, 'back'), size };
  return l;
}

function gangPatch(top: string, bottom: string, font: string, color: string, outline: string, emblemType: ShapeType, emblemColor: string): Layer[] {
  const t = backText(top, font, color, outline, 55, 0.86, 34);
  const emblem = makeLayer('shape', { name: 'Emblemă', shape: { type: emblemType, color: emblemColor, color2: '#111111' } });
  emblem.sticker = { ...emblem.sticker, ...stickerDefaults(0.7, 'back'), size: 20 };
  const b = backText(bottom, font, color, outline, -45, 0.52, 28);
  return [t, emblem, b];
}

/** Blazon de mafie: cunună de lauri cu emblema în mijloc, numele arcuit deasupra, orașul dedesubt, monogramă pe piept. */
function mafiaCrest(k: GangKit): Layer[] {
  const laurel = makeLayer('shape', { name: 'Cunună de lauri', shape: { type: 'laurel', color: k.accent, color2: '#111111' }, effect: { type: 'foil', strength: 0.6, color: k.accent } });
  laurel.sticker = { ...laurel.sticker, ...stickerDefaults(0.66, 'back'), size: 30 };
  const emblem = makeLayer('shape', { name: 'Emblemă', shape: { type: k.emblem, color: k.accent, color2: '#111111' }, effect: { type: 'embroidery', strength: 0.6, color: '#ffffff' } });
  emblem.sticker = { ...emblem.sticker, ...stickerDefaults(0.68, 'back'), size: 15 };
  const top = backText(k.top, k.font, k.accent, '#000000', 38, 0.88, 34);
  top.text = { ...top.text!, outlineWidth: 0, shadow: 3, spacing: 10 };
  top.effect = { type: 'embroidery', strength: 0.6, color: '#ffffff' };
  const bottom = backText(k.bottom, '"Cinzel"', k.accent2, '#000000', 0, 0.46, 16);
  bottom.text = { ...bottom.text!, outlineWidth: 0, shadow: 2, spacing: 14 };
  bottom.name = 'Oraș';
  const mono = makeLayer('text', { name: 'Monogramă piept', text: { text: k.mono ?? k.top.slice(0, 1), font: k.font, color: k.accent, bold: true, italic: false, outline: '#000000', outlineWidth: 0, gradient: null, shadow: 2, shadowColor: '#000000', curve: 0, spacing: 6 }, effect: { type: 'embroidery', strength: 0.6, color: '#ffffff' } });
  mono.sticker = { ...mono.sticker, ...stickerDefaults(0.8, 'front', 0.66), size: 9 };
  return [laurel, emblem, top, bottom, mono];
}

/**
 * Vestă / haină în stilul celor de pe serverele mari: model pe toată haina în relief, chenar cusut pe fiecare panou,
 * petec brodat mare pe spate (fundal, emblemă, nume arcuit, rând jos), nume mare pe față jos și monogramă pe piept.
 */
function vestDesign(k: GangKit): Layer[] {
  const border = makeLayer('color', { name: 'Chenar pe panouri', color: k.accent2, effect: { type: 'border', strength: 0.35, color: k.accent2 }, shading: 0.5 });
  const patchBg = makeLayer('shape', { name: 'Petec spate', shape: { type: 'shield', color: '#0a0a0a', color2: '#000000' }, effect: { type: 'patch', strength: 0.7, color: k.accent2 } });
  patchBg.sticker = { ...patchBg.sticker, ...stickerDefaults(0.6, 'back'), size: 34 };
  const emblem = makeLayer('shape', { name: 'Emblemă', shape: { type: k.emblem, color: k.accent, color2: '#111111' }, effect: { type: 'embroidery', strength: 0.7, color: '#ffffff' } });
  emblem.sticker = { ...emblem.sticker, ...stickerDefaults(0.6, 'back'), size: 17 };
  const top = backText(k.top, k.font, k.accent, '#000000', 30, 0.78, 26);
  top.text = { ...top.text!, outlineWidth: 0, shadow: 3, spacing: 6 };
  top.effect = { type: 'embroidery', strength: 0.7, color: '#ffffff' };
  const bottom = backText(k.bottom, k.font, k.accent, '#000000', -25, 0.42, 20);
  bottom.text = { ...bottom.text!, outlineWidth: 0, shadow: 3, spacing: 6 };
  bottom.effect = { type: 'embroidery', strength: 0.7, color: '#ffffff' };
  const front = makeLayer('text', { name: 'Nume față', text: { text: k.top, font: k.font, color: k.accent, bold: true, italic: false, outline: '#000000', outlineWidth: 4, gradient: null, shadow: 3, shadowColor: '#000000', curve: 0, spacing: 4 }, effect: { type: 'embroidery', strength: 0.7, color: '#ffffff' } });
  front.sticker = { ...front.sticker, ...stickerDefaults(0.25, 'front'), size: 30 };
  const mono = makeLayer('text', { name: 'Monogramă piept', text: { text: k.mono ?? k.top.slice(0, 1), font: k.font, color: k.accent, bold: true, italic: false, outline: '#000000', outlineWidth: 0, gradient: null, shadow: 2, shadowColor: '#000000', curve: 0, spacing: 4 }, effect: { type: 'patch', strength: 0.5, color: k.accent2 } });
  mono.sticker = { ...mono.sticker, ...stickerDefaults(0.78, 'front', 0.66), size: 9 };
  return [border, patchBg, emblem, top, bottom, front, mono];
}

/** Culoarea și modelul unui kit, fără embleme (pentru restul pieselor din outfit). */
function kitBase(k: GangKit): Layer[] {
  const layers: Layer[] = [makeLayer('color', { name: 'Culoare de bază', color: k.base })];
  if (k.pattern) layers.push(makeLayer('pattern', {
    name: patternInfo(k.pattern.type).label, opacity: k.pattern.opacity, pattern: { type: k.pattern.type, colors: k.pattern.colors, detail: 0.5, seed: 11 },
    ...(patternInfo(k.pattern.type).premium ? { whole: { mode: 'repeat', tile: k.group === 'vest' ? 32 : 45, rotation: 0, flip: false }, shading: 0.6 } : {}),
    ...(k.group === 'vest' ? { effect: { type: 'emboss', strength: 0.7, color: '#ffffff' } } : {}),
  }));
  return layers;
}

/**
 * Kit: un design nou de pornire (Ctrl+Z aduce înapoi ce era).
 * Cu „pe tot outfit-ul”, celelalte haine de pe ped primesc aceeași culoare și același model.
 */
export function applyGangKit(id: string, wholeOutfit = false) {
  const kit = GANG_KITS.find((k) => k.id === id);
  if (!kit) return;
  const s = st();
  const hadLayers = s.doc.layers.length > 0;
  const front = kit.group === 'vest' ? vestDesign(kit) : kit.group === 'mafia' ? mafiaCrest(kit) : gangPatch(kit.top, kit.bottom, kit.font, kit.accent, kit.accent2, kit.emblem, kit.accent);
  // doar hainele de sus primesc blazonul; pantalonii, masca etc. doar culorile
  const top = ['jbib', 'uppr', 'accs', 'task', 'decl'].includes(s.doc.garment.component) || s.doc.garment.id.startsWith('file:');
  const layers = [...kitBase(kit), ...(top ? front : [])];
  s.edit((d) => ({
    ...d,
    layers,
    others: wholeOutfit ? (d.others ?? []).map((p) => ({ ...p, layers: kitBase(kit) })) : d.others,
  }));
  if (top) s.select(front[front.length > 2 ? 2 : 0].id);
  s.setStep('design');
  s.showToast(`Kitul „${kit.name}” e aplicat${wholeOutfit ? ' pe tot outfit-ul' : ''}${hadLayers ? ' (Ctrl+Z ca să revii)' : ''}. Schimbă textul și culorile din straturi.`);
}

/**
 * Pachetul FiveM pentru tot outfit-ul: aplicația face .ytd-urile (din textura originală a fiecărei haine,
 * cu desenul tău în loc) și resursa gata de pus în folderul resources al serverului.
 * Hainele importate din mod-uri se copiază cu tot pachetul lor (inclusiv fizica .yld și .ymt).
 */
/** Litera texturii pentru varianta k a hainei (varianta 1 = litera hainei, apoi următoarele). */
export const variantLetter = (base: string | undefined, k: number) => String.fromCharCode(((base ?? 'a').charCodeAt(0) - 97 + k) % 26 + 97);

export async function exportFivem(format: DdsFormat | 'auto', allVariants = true, test = false) {
  if (!vp) return;
  const s = st();
  const d = s.doc;
  const all = [
    { id: d.pieceId ?? 'p0', garment: d.garment, active: true, current: d.pieceVariantId, variants: d.pieceVariants?.length ? variantsOf(d) : [{ id: '', name: '', layers: d.layers }] },
    ...(d.others ?? []).map((p) => ({ id: p.id, garment: p.garment, active: false, current: p.variantId, variants: p.variants?.length ? pieceVariants(p) : [{ id: '', name: '', layers: p.layers }] })),
  ];
  const skipped = all.filter((p) => !p.garment.id.startsWith('gta:'));
  const pieces: { id: string; variant: string; dds: string; name: string }[] = [];
  for (const p of all) {
    if (!p.garment.id.startsWith('gta:')) continue;
    const vars = allVariants ? p.variants : [p.variants.find((v) => v.id === p.current) ?? p.variants[0]];
    for (let k = 0; k < vars.length; k++) {
      const v = vars[k];
      if (!v.layers.some((l) => l.visible)) continue;
      let px;
      if (p.active) {
        await vp.warmLayers(v.layers, d.images);
        vp.compositor.render({ ...d, layers: v.layers });
        px = vp.compositor.readPixels();
      } else px = vp.readPiece(p.id, v.layers);
      if (!px) continue;
      const fmt: DdsFormat = format === 'auto' ? 'bc7' : format;
      const label = p.garment.name + (v.name ? ` · ${v.name}` : '');
      if (fmt === 'bc7') s.showToast(`Comprim ${label} în BC7…`);
      const dds = await encodeDdsAsync(px.width, px.height, px.data, fmt);
      pieces.push({ id: p.garment.id.slice(4), variant: variantLetter(p.garment.variant, allVariants ? k : 0), dds: bytesToBase64(dds), name: label });
    }
  }
  if (vp) vp.compositor.render(d);
  if (!pieces.length) { s.showToast('Nicio haină din joc sau din mod-uri cu design de exportat.'); return; }
  const name = safeName(d.name).toLowerCase().replace(/[^a-z0-9_]+/g, '_') || 'consta_outfit';
  const readme = [
    `${d.name} — exportat din CONSTA Cloth Studio`,
    '',
    'Pune folderul în resources/ pe server și adaugă în server.cfg:',
    `  ensure ${name}`,
    '',
    'Texturile din stream/ înlocuiesc varianta aleasă a hainelor originale:',
    ...pieces.map((p) => `  - ${p.name} (varianta ${p.variant.toUpperCase()})`),
    '',
    'Hainele din mod-uri sunt în folderele lor (cu fizica păstrată) — pune-le și pe ele în resources/ și fă ensure.',
  ].join('\r\n');
  try {
    const r = await callHost<{ folder: string; files: number; restarted?: boolean; resources?: string[] }>('exportFivem', { name, pieces, readme, test });
    if (r && test) {
      s.showToast(r.restarted
        ? `Pachetul e pe serverul de test (${r.files} texturi). În joc: /csoff ca să vezi pachetul în locul probei live; dacă haina nu se schimbă, ieși din joc și apasă din nou „Intră în joc”.`
        : `Pachetul e pus pe serverul de test (${r.files} texturi). Pornește serverul ca să-l încarce.`);
      return;
    }
    if (r) s.showToast(`Pachet FiveM: ${r.files} texturi în ${r.folder}` + (skipped.length ? ` · ${skipped.length} modele importate (.glb) sărite: trebuie legate de ped în Blender` : ''));
  } catch (e) {
    s.showToast((e as Error).message);
  }
}

/** Pipeta: culoarea luată de pe haină merge în stratul selectat și în paleta salvată. */
export function applyPickedColor(hex: string) {
  const s = st();
  s.savePaletteColor(hex);
  s.setTool('none');
  const l = s.doc.layers.find((x) => x.id === s.selectedId);
  if (!l) { s.showToast(`Culoare salvată în paletă: ${hex}`); return; }
  if (l.graphic) { recolorGraphic(l.id, hex); return; }
  if (l.kind === 'color') s.updateLayer(l.id, { color: hex }, 'color');
  else if (l.kind === 'text' && l.text) s.updateLayer(l.id, { text: { ...l.text, color: hex } }, 'tcolor');
  else if (l.kind === 'shape' && l.shape) s.updateLayer(l.id, { shape: { ...l.shape, color: hex } }, 'scolor');
  else if (l.kind === 'paint' && l.paint) s.updateLayer(l.id, { paint: { ...l.paint, color: hex } }, 'pcolor');
  else if (l.kind === 'pattern' && l.pattern) s.updateLayer(l.id, { pattern: { ...l.pattern, colors: [hex, ...l.pattern.colors.slice(1)] } }, 'patcolor');
  s.showToast(`Culoare aplicată: ${hex}`);
}

/**
 * Umplere pe panou: click pe un panou (mânecă, spate, guler…).
 * Dacă stratul selectat e deja o umplere pe panouri, panoul se adaugă / se scoate din el; altfel apare un strat nou.
 */
export function pickPanel(island: number) {
  const s = st();
  const l = s.doc.layers.find((x) => x.id === s.selectedId);
  if (l && l.islands) {
    const has = l.islands.includes(island);
    s.updateLayer(l.id, { islands: has ? l.islands.filter((i) => i !== island) : [...l.islands, island] });
    return;
  }
  const color = s.palette[0] ?? '#c8102e';
  s.addLayer(makeLayer('color', { name: 'Panou', color, islands: [island], shading: 0.85 }));
}

/** Chenar cusut pe marginea fiecărui panou (ca la vestele de gang). */
export function addPanelBorder(color = '#e8e2d4') {
  st().addLayer(makeLayer('color', { name: 'Chenar pe panouri', color, effect: { type: 'border', strength: 0.35, color }, shading: 0.5 }));
}

/** Transformă imaginea selectată în broderie în două culori (umbrele dispar, rămâne firul). */
export function imageToEmbroidery(layerId: string, light = '#e8c341') {
  st().updateLayer(layerId, (l) => ({
    adjust: { ...(l.adjust ?? { brightness: 0, contrast: 0, hue: 0, saturation: 0, gray: false, invert: false }), duo: { on: true, dark: '#000000', light, threshold: 0.35, knock: true } },
    effect: { type: 'embroidery', strength: 0.7, color: '#ffffff' },
  }));
}

/** Afiș de prezentare (față, spate, stânga, dreapta) ca PNG 4K. */
export async function exportPoster(o: import('../engine/presentation').PresentOptions) {
  if (!vp) return;
  const { makePoster } = await import('../engine/presentation');
  const blob = await makePoster(vp, o);
  const path = await saveFile(`${safeName(o.title) || 'prezentare'}-afis.png`, new Uint8Array(await blob.arrayBuffer()), [{ name: 'Imagine PNG', extensions: ['png'] }]);
  if (path) st().showToast('Afiș salvat');
}

/** Video 360° cu haina care se rotește. */
export async function exportTurntable(o: import('../engine/presentation').PresentOptions, seconds: number, onProgress: (p: number) => void) {
  if (!vp) return;
  const { makeTurntable } = await import('../engine/presentation');
  const { blob, ext } = await makeTurntable(vp, o, seconds, onProgress);
  const path = await saveFile(`${safeName(o.title) || 'prezentare'}-360.${ext}`, new Uint8Array(await blob.arrayBuffer()), [{ name: 'Video', extensions: [ext] }]);
  if (path) st().showToast('Video salvat');
}

let repairing = false;
/**
 * Straturi a căror imagine lipsește (pierdută de un bug vechi la ștergerea straturilor):
 * le refacem din biblioteca de grafici, după sursă sau după nume.
 */
export async function repairMissingImages() {
  if (repairing) return;
  const d = st().doc;
  const all = [...d.layers, ...(d.others ?? []).flatMap((p) => p.layers)];
  const missing = all.filter((l) => l.kind === 'image' && l.imageId && !d.images[l.imageId]);
  if (!missing.length) return;
  repairing = true;
  try {
    const { GRAPHICS, tintGraphic } = await import('./graphics');
    const found: Record<string, string> = {};
    let lost = 0;
    for (const l of missing) {
      const info = GRAPHICS.find((g) => g.src === l.graphic?.src) ?? GRAPHICS.find((g) => g.label === l.name);
      const src = l.graphic?.src ?? info?.src;
      if (!src) { lost++; continue; }
      try {
        found[l.imageId!] = l.graphic?.color
          ? await tintGraphic(src, l.graphic.color)
          : await fetch(src).then((r) => r.blob()).then((b) => new Promise<string>((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result as string); fr.readAsDataURL(b); }));
      } catch { lost++; }
    }
    if (Object.keys(found).length) {
      const cur = useStudio.getState().doc;
      useStudio.setState({ doc: { ...cur, images: { ...cur.images, ...found } } });
      st().showToast(`Am refăcut ${Object.keys(found).length} imagini pierdute din straturi` + (lost ? ` (${lost} nu au putut fi refăcute: pune-le din nou)` : ''));
    } else if (lost) st().showToast(`${lost} straturi au imaginea pierdută: pune-le din nou`);
  } finally { repairing = false; }
}

/**
 * Întinde imaginea stratului pe toată haina: o pune pe foaia UV peste tot dreptunghiul hainei,
 * așa că acoperă haina complet (bandane, eșarfe, steaguri), indiferent cum e împăturită pe ped.
 */
export async function stretchOnGarment(layerId: string) {
  const l = st().doc.layers.find((x) => x.id === layerId);
  const b = vp?.uvBounds();
  if (!l?.imageId || !b) return;
  const src = st().doc.images[l.imageId];
  if (!src) return;
  const img = await loadImage(src);
  const aspect = img.height / img.width; // înălțime / lățime
  const bw = b.u1 - b.u0, bh = b.v1 - b.v0;
  // lățimea pe foaie astfel încât imaginea să acopere tot dreptunghiul (și pe lățime, și pe înălțime)
  const scale = Math.max(bw, bh / (aspect * b.sheetAspect)) * 1.04;
  st().updateLayer(layerId, {
    placement: 'uv',
    uv: { ...l.uv, offset: [(b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2], scale, rotation: 0, repeat: false, stretch: undefined },
  }, 'stretch-' + layerId);
  st().showToast('Imaginea acoperă acum toată haina (Foaie UV). Poți ajusta mărimea și rotația.');
}

/* ---------- grupuri, aliniere și mutare fină ---------- */

/** Membrii care se mișcă împreună cu stratul (dacă e într-un grup legat). */
function linkedMembers(id: string, force = false): Layer[] {
  const d = st().doc;
  const l = d.layers.find((x) => x.id === id);
  const g = l?.group ? d.groups?.[l.group] : undefined;
  if (!l || !g || (g.linked === false && !force)) return [];
  return d.layers.filter((x) => x.group === l.group && x.id !== id);
}

/** Stickerul (și restul grupului lui) ajunge în pos / normal. */
export function moveStickerTo(id: string, pos: [number, number, number], normal: [number, number, number], mergeKey = 'drag', force = false) {
  const d = st().doc;
  const l = d.layers.find((x) => x.id === id);
  if (!l) return;
  const others = linkedMembers(id, force);
  if (!others.length || !vp) { st().updateLayer(id, (x) => ({ sticker: { ...x.sticker, pos, normal } }), mergeKey); return; }
  const delta = [pos[0] - l.sticker.pos[0], pos[1] - l.sticker.pos[1], pos[2] - l.sticker.pos[2]];
  const moved = new Map<string, Partial<Layer>>();
  moved.set(id, { sticker: { ...l.sticker, pos, normal } });
  for (const m of others) {
    if (m.placement === 'sticker') {
      const p = vp.projectOnGarment([m.sticker.pos[0] + delta[0], m.sticker.pos[1] + delta[1], m.sticker.pos[2] + delta[2]], m.sticker.normal);
      if (p) moved.set(m.id, { sticker: { ...m.sticker, pos: p.pos, normal: p.normal } });
    }
  }
  st().edit((doc) => ({ ...doc, layers: doc.layers.map((x) => (moved.has(x.id) ? { ...x, ...moved.get(x.id) } : x)) }), `${id}:${mergeKey}`);
}

/** Mărimea stickerului; grupul se mărește tot, păstrând distanțele (față de stratul tras). */
export function resizeStickerTo(id: string, size: number, force = false) {
  const d = st().doc;
  const l = d.layers.find((x) => x.id === id);
  if (!l) return;
  const others = linkedMembers(id, force);
  if (!others.length || !vp) { st().updateLayer(id, (x) => ({ sticker: { ...x.sticker, size } }), 'size'); return; }
  const f = size / Math.max(0.01, l.sticker.size);
  const a = l.sticker.pos;
  const out = new Map<string, Partial<Layer>>();
  out.set(id, { sticker: { ...l.sticker, size } });
  for (const m of others) {
    if (m.placement === 'sticker') {
      const p = vp.projectOnGarment([a[0] + (m.sticker.pos[0] - a[0]) * f, a[1] + (m.sticker.pos[1] - a[1]) * f, a[2] + (m.sticker.pos[2] - a[2]) * f], m.sticker.normal);
      out.set(m.id, { sticker: { ...m.sticker, size: Math.max(1, m.sticker.size * f), ...(p ? { pos: p.pos, normal: p.normal } : {}) } });
    } else if (m.placement === 'uv') out.set(m.id, { uv: { ...m.uv, scale: m.uv.scale * f } });
  }
  st().edit((doc) => ({ ...doc, layers: doc.layers.map((x) => (out.has(x.id) ? { ...x, ...out.get(x.id) } : x)) }), `${id}:size`);
}

/** Pe foaia UV: mutarea se aplică și membrilor grupului puși pe foaie. */
export function moveUvTo(id: string, offset: [number, number]) {
  const l = st().doc.layers.find((x) => x.id === id);
  if (!l) return;
  const dx = offset[0] - l.uv.offset[0], dy = offset[1] - l.uv.offset[1];
  const others = linkedMembers(id).filter((m) => m.placement === 'uv');
  const ids = new Set([id, ...others.map((m) => m.id)]);
  st().edit((doc) => ({
    ...doc,
    layers: doc.layers.map((x) => (ids.has(x.id) ? { ...x, uv: { ...x.uv, offset: x.id === id ? offset : [x.uv.offset[0] + dx, x.uv.offset[1] + dy] as [number, number] } } : x)),
  }), `${id}:uvdrag`);
}

export type AlignPreset = 'chest' | 'heart' | 'chestR' | 'back' | 'nape' | 'sleeveL' | 'sleeveR' | 'centerH';

/** Locurile gata făcute: stratul (cu grupul lui) sare acolo. */
export function alignSticker(id: string, preset: AlignPreset, force = false) {
  const l = st().doc.layers.find((x) => x.id === id);
  if (!l || !vp) return;
  const p = vp.presetPoint(preset, l.sticker.pos);
  if (!p) { st().showToast('Nu am găsit locul ăsta pe haina asta.'); return; }
  if (l.placement !== 'sticker') st().updateLayer(id, { placement: 'sticker' });
  moveStickerTo(id, p.pos, p.normal, 'align', force);
}

/** Săgețile: mutare fină (Shift = pas mare). */
export function nudgeSelected(dx: number, dy: number, big: boolean) {
  const s = st();
  const ids = s.selectedGroup
    ? s.doc.layers.filter((l) => l.group === s.selectedGroup).map((l) => l.id)
    : s.selectedId ? [s.selectedId] : [];
  const anchor = s.doc.layers.find((l) => l.id === ids[0]);
  if (!anchor || anchor.locked) return false;
  if (anchor.placement === 'sticker' && vp) {
    const step = big ? 0.02 : 0.004;
    const p = vp.nudgeSticker(anchor.sticker.pos, anchor.sticker.normal, dx * step, dy * step);
    if (p) moveStickerTo(anchor.id, p.pos, p.normal, 'nudge', !!s.selectedGroup);
    return true;
  }
  if (anchor.placement === 'uv') {
    const step = big ? 0.01 : 0.002;
    moveUvTo(anchor.id, [anchor.uv.offset[0] + dx * step, anchor.uv.offset[1] - dy * step]); // pe foaie, sus = v mai mic
    return true;
  }
  return false;
}

/** Copiază grupul pe celelalte haine din outfit. */
export function copyGroupToOutfit(gid: string) {
  const members = st().doc.layers.filter((l) => l.group === gid);
  if (!members.length) return;
  st().edit((d) => {
    const groups = { ...(d.groups ?? {}) };
    const others = (d.others ?? []).map((p) => {
      const ng = newId('g');
      groups[ng] = { ...(d.groups?.[gid] ?? { name: 'Grup' }) };
      return { ...p, layers: [...p.layers, ...members.map((m) => ({ ...structuredClone(m), id: newId(), group: ng }))] };
    });
    return { ...d, groups, others };
  });
  st().showToast(`Grupul a fost copiat pe ${(st().doc.others ?? []).length} haine`);
}

/* ---------- Zona: lucrezi doar pe o parte a hainei ---------- */

/** Viewport-ul a schimbat masca zonei: actualizăm ce știe editorul despre ea. */
export function zoneChanged(frame = false) {
  if (!vp) return;
  const info = vp.zoneInfo();
  if (!info) { st().setZone(null); return; }
  const wasEmpty = !st().zone;
  st().setZone({ parts: vp.zoneIslands().length, info, clip: { id: newId('zone'), url: vp.zone.toDataUrl() } });
  // încadrarea automată doar la Parte / Baghetă; la pătrate, pensulă și dreptunghi foaia stă pe loc cât alegi
  const mode = st().zoneTool.mode;
  if (frame || (wasEmpty && (mode === 'part' || mode === 'wand'))) vp.frameUv(info);
}

export function setZoneTool(t: Parameters<NonNullable<typeof vp>['setZoneTool']>[0]) { vp?.setZoneTool(t); }
export function setSymmetry(on: boolean) { vp?.setSymmetry(on); }
export function setZoneIsolate(on: boolean) { vp?.setZoneIsolate(on); }

export function clearZone() {
  vp?.zone.clear();
  vp?.setZoneOn(false);
  vp?.setZoneIsolate(false);
  vp?.frameUv(null);
  st().setZone(null);
  if (st().tool === 'zone') st().setTool('none');
}

export function invertZone() {
  if (!vp) return;
  vp.zone.invert();
  vp.setZoneOn(true);
  zoneChanged();
}

/** Adaugă la zonă părțile care seamănă cu cele alese (toate cartușierele, ambele mâneci…). */
export function zoneSimilarParts() {
  const g = vp?.currentGarment();
  if (!vp || !g) return;
  const ids = vp.zoneIslands();
  if (!ids.length) { st().showToast('Alege întâi o parte întreagă (unealta „Parte”).'); return; }
  const all = vp.zone.similarIslands(g, ids);
  const extra = all.filter((x) => !ids.includes(x));
  if (!extra.length) { st().showToast('N-am găsit alte părți la fel pe haina asta.'); return; }
  vp.zone.islands(g, extra, 'add');
  vp.setZoneOn(true);
  zoneChanged(true);
  st().showToast(`Am adăugat ${extra.length} ${extra.length === 1 ? 'parte la fel' : 'părți la fel'}.`);
}

export function frameZone() {
  const z = st().zone;
  if (!vp || !z) return;
  vp.frameUv(z.info);
  vp.focusOn(z.info.pos, z.info.normal, z.info.sizeCm);
}

/** Stratul selectat rămâne doar pe zonă. */
export function layerToZone(layerId: string) {
  const z = st().zone;
  if (!z) return;
  st().edit((d) => ({
    ...d,
    images: d.images[z.clip.id] ? d.images : { ...d.images, [z.clip.id]: z.clip.url },
    layers: d.layers.map((l) => (l.id === layerId ? { ...l, clipId: z.clip.id } : l)),
  }));
}

export function layerFreeOfZone(layerId: string) {
  st().updateLayer(layerId, { clipId: undefined });
}

/** Imaginea stratului acoperă exact zona (pe foaia UV): steaguri, petece, etichete. */
export async function stretchOnZone(layerId: string) {
  const s = st();
  const l = s.doc.layers.find((x) => x.id === layerId);
  const z = s.zone;
  if (!l || !z || !vp) return;
  const src = l.imageId ? s.doc.images[l.imageId] : undefined;
  let aspect = 1;
  if (src) { const img = await loadImage(src); aspect = img.height / img.width; }
  const sheetAspect = vp.uvBounds()?.sheetAspect ?? 1;
  const zi = z.info;
  const bw = zi.u1 - zi.u0, bh = zi.v1 - zi.v0;
  // partea zonei e culcată pe foaie (mai înaltă decât lată, iar imaginea e lată): o întoarcem cu 90°
  const tall = bh / sheetAspect > bw * 1.25 && aspect < 0.85;
  const fitW = tall ? bh : bw, fitH = tall ? bw : bh;
  const scale = Math.max(fitW, fitH / (aspect * sheetAspect)) * 1.02;
  st().edit((d) => ({
    ...d,
    images: d.images[z.clip.id] ? d.images : { ...d.images, [z.clip.id]: z.clip.url },
    layers: d.layers.map((x) => (x.id === layerId ? {
      ...x, placement: 'uv' as const, clipId: z.clip.id,
      uv: { ...x.uv, offset: [(zi.u0 + zi.u1) / 2, (zi.v0 + zi.v1) / 2] as [number, number], scale, rotation: tall ? 90 : 0, repeat: false, stretch: undefined },
    } : x)),
  }));
  st().showToast('Imaginea acoperă acum zona. Dacă e întoarsă greșit, pune Rotația 90 / -90 / 180.');
}

/** Salvează zona pe haina asta, cu un nume (o alegi apoi dintr-un click). */
export function saveZone(name: string) {
  const z = st().zone;
  if (!z) return;
  const id = newId('zs');
  st().edit((d) => ({
    ...d,
    images: { ...d.images, [z.clip.id]: z.clip.url },
    pieceZones: [...(d.pieceZones ?? []), { id, name: name.trim() || `Zona ${(d.pieceZones?.length ?? 0) + 1}`, maskId: z.clip.id }],
  }));
  st().showToast('Zona e salvată pe haina asta.');
}

export async function loadSavedZone(maskId: string) {
  const src = st().doc.images[maskId];
  if (!vp || !src) return;
  await vp.zone.load(src);
  vp.setZoneOn(true);
  zoneChanged(true);
}

/** Umple zona cu o culoare (un strat nou, deasupra, care stă doar pe zonă). */
export function fillZone(color?: string) {
  const s = st();
  const z = s.zone;
  if (!z) return;
  const c = color ?? s.palette[0] ?? '#c8a15a';
  const layer = makeLayer('color', { name: 'Umplere zonă', color: c, shading: 0.85, clipId: z.clip.id });
  st().edit((d) => ({
    ...d,
    images: d.images[z.clip.id] ? d.images : { ...d.images, [z.clip.id]: z.clip.url },
    layers: [...d.layers, layer],
  }));
  st().select(layer.id);
}

export function removeSavedZone(id: string) {
  st().edit((d) => ({ ...d, pieceZones: (d.pieceZones ?? []).filter((z) => z.id !== id) }));
}

// ---------- Ctrl+T: transformarea liberă ----------

/** Pornește transformarea liberă pe stratul selectat (sau o oprește, dacă e deja pornită). */
export function toggleTransform() {
  const s = st();
  if (s.transform) { applyTransform(); return; }
  const l = s.doc.layers.find((x) => x.id === s.selectedId)
    ?? (s.selectedGroup ? s.doc.layers.find((x) => x.group === s.selectedGroup && x.placement === 'sticker') : undefined);
  if (!l) { s.showToast('Alege întâi stratul pe care vrei să-l transformi (imagine, grafică, text, formă).'); return; }
  if (l.kind === 'color' || l.kind === 'paint') { s.showToast('Stratul ăsta nu are o cutie de transformat: alege o imagine, o grafică, un text sau o formă.'); return; }
  if (l.locked) { s.showToast('Stratul e blocat: deblochează-l (lacătul din listă) ca să-l transformi.'); return; }
  if (l.placement === 'whole') { s.showToast('Stratul e întins pe toată haina. Pune-l ca sticker sau pe foaia UV ca să-l poți transforma.'); return; }
  if (s.selectedId !== l.id) s.select(l.id);
  if (s.tool !== 'none') s.setTool('none');
  if (l.placement === 'sticker' && s.view === 'uv') s.setView('both');
  if (l.placement === 'uv' && s.view === '3d') s.setView('both');
  st().setTransform({ id: l.id, before: structuredClone(l), at: st().past.length });
}

export function applyTransform() { st().setTransform(null); }

/** Revine la cum era stratul la Ctrl+T. */
export function cancelTransform() {
  const t = st().transform;
  if (!t) return;
  const l = st().doc.layers.find((x) => x.id === t.id);
  if (l && (JSON.stringify(l.sticker) !== JSON.stringify(t.before.sticker) || JSON.stringify(l.uv) !== JSON.stringify(t.before.uv) || JSON.stringify(l.quad) !== JSON.stringify(t.before.quad))) {
    st().updateLayer(t.id, { sticker: t.before.sticker, uv: t.before.uv, quad: t.before.quad });
  }
  st().setTransform(null);
}

/** Lățimea și înălțimea stratului: în cm pe haină, sau în % din foaia UV. */
export function transformDims(l: Layer) {
  const a = vp?.layerAspect(l) ?? 1;
  if (l.placement === 'sticker') return { w: l.sticker.size, h: l.sticker.size * a * (l.sticker.stretch ?? 1), unit: 'cm' as const };
  const k = vp?.sheetRatio() ?? 1;
  return { w: l.uv.scale * 100, h: l.uv.scale * a * (l.uv.stretch ?? 1) * k * 100, unit: '%' as const };
}

/** Scrii lățimea sau înălțimea; cu lanțul pus, cealaltă se schimbă în aceeași proporție. */
export function setTransformDims(id: string, which: 'w' | 'h', value: number, keep: boolean) {
  const l = st().doc.layers.find((x) => x.id === id);
  if (!l || value <= 0) return;
  const d = transformDims(l);
  if (which === 'w') {
    const f = value / Math.max(1e-6, d.w);
    if (l.placement === 'sticker') st().updateLayer(id, (x) => ({ sticker: { ...x.sticker, size: Math.min(150, value), stretch: keep ? x.sticker.stretch : (x.sticker.stretch ?? 1) / f } }));
    else st().updateLayer(id, (x) => ({ uv: { ...x.uv, scale: Math.min(4, value / 100), stretch: keep ? x.uv.stretch : (x.uv.stretch ?? 1) / f } }));
  } else {
    const f = value / Math.max(1e-6, d.h);
    if (keep) {
      if (l.placement === 'sticker') st().updateLayer(id, (x) => ({ sticker: { ...x.sticker, size: Math.min(150, x.sticker.size * f) } }));
      else st().updateLayer(id, (x) => ({ uv: { ...x.uv, scale: Math.min(4, x.uv.scale * f) } }));
    } else if (l.placement === 'sticker') st().updateLayer(id, (x) => ({ sticker: { ...x.sticker, stretch: (x.sticker.stretch ?? 1) * f } }));
    else st().updateLayer(id, (x) => ({ uv: { ...x.uv, stretch: (x.uv.stretch ?? 1) * f } }));
  }
}

/** Colțuri libere pornite / oprite (în Ctrl+T). */
export function toggleDistort() {
  const t = st().transform;
  if (t) st().setTransform({ ...t, distort: !t.distort });
}

/** Colțurile trase înapoi în dreptunghi. */
export function resetQuad(id: string) { st().updateLayer(id, { quad: undefined }); }

/** Readuce proporțiile imaginii (fără lățire / lungire). */
export function resetStretch(id: string) {
  st().updateLayer(id, (x) => (x.placement === 'sticker' ? { sticker: { ...x.sticker, stretch: undefined } } : { uv: { ...x.uv, stretch: undefined } }));
}
