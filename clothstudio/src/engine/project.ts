// Fișierul de proiect (.cstudio) și exportul.
import type { StudioDocument } from '../state/types';
import { COMPONENTS } from '../state/types';
import { encodeDdsAsync, encodePng, type DdsFormat } from './dds';

export const PROJECT_EXT = 'cstudio';

/** Păstrează doar imaginile folosite de straturi (recolorările vechi rămâneau în fișier și îl făceau de sute de MB). */
export function pruneImages(doc: StudioDocument): StudioDocument {
  const used = new Set<string>();
  for (const z of [...(doc.pieceZones ?? []), ...(doc.others ?? []).flatMap((p) => p.zones ?? [])]) used.add(z.maskId);
  const variantLayers = [...(doc.pieceVariants ?? []), ...(doc.others ?? []).flatMap((p) => p.variants ?? [])].flatMap((v) => v.layers);
  for (const l of [...doc.layers, ...(doc.others ?? []).flatMap((p) => p.layers), ...variantLayers]) {
    if (l.imageId) used.add(l.imageId);
    if (l.maskId) used.add(l.maskId);
    if (l.srcImageId) used.add(l.srcImageId);
    if (l.clipId) used.add(l.clipId);
  }
  const images: Record<string, string> = {};
  for (const k of Object.keys(doc.images ?? {})) if (used.has(k)) images[k] = doc.images[k];
  return { ...doc, images };
}

export function serialize(doc: StudioDocument): string {
  return JSON.stringify({ app: 'CONSTA Cloth Studio', ...pruneImages(doc) });
}

export function parse(text: string): StudioDocument {
  let d: any;
  try { d = JSON.parse(text); } catch { throw new Error('Fișierul nu e un proiect valid.'); }
  if (d?.version !== 1 || !Array.isArray(d.layers) || !d.garment) throw new Error('Fișierul nu e un proiect CONSTA Cloth Studio.');
  return pruneImages({
    version: 1,
    name: String(d.name ?? 'Design'),
    garment: d.garment,
    // calitate: proiectele vechi pe 512/1024 trec pe 2048
    textureSize: d.textureSize === 2048 ? 2048 : 2048,
    layers: d.layers,
    images: d.images ?? {},
    modelFile: d.modelFile,
    baseTexture: d.baseTexture,
    pieceId: d.pieceId,
    groups: d.groups && typeof d.groups === 'object' ? d.groups : undefined,
    pieceLabel: typeof d.pieceLabel === 'string' ? d.pieceLabel : undefined,
    pieceZones: Array.isArray(d.pieceZones) ? d.pieceZones : undefined,
    pieceVariants: Array.isArray(d.pieceVariants) ? d.pieceVariants : undefined,
    pieceVariantId: typeof d.pieceVariantId === 'string' ? d.pieceVariantId : undefined,
    saveId: typeof d.saveId === 'string' ? d.saveId : undefined,
    others: Array.isArray(d.others) ? d.others.map((p: { textureSize?: number }) => ({ ...p, textureSize: 2048 })) : undefined,
    updatedAt: Number(d.updatedAt) || Date.now(),
  });
}

export function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function base64ToBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** nume de fișier sigur: litere, cifre, spații, . _ - */
export function safeName(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ._-]/g, '').trim() || 'design';
}

/** Numele texturii după convenția GTA: jbib_diff_000_a_uni */
export function gtaTextureName(doc: StudioDocument, drawable = doc.garment.index ?? 0, variant?: number) {
  const comp = COMPONENTS.find((c) => c.key === doc.garment.component) ?? COMPONENTS[0];
  // litera texturii: cea a hainei (sau a variantei exportate), altfel „a”
  const letter = variant !== undefined ? String.fromCharCode(97 + variant) : (doc.garment.variant ?? 'a');
  const num = String(drawable).padStart(3, '0');
  return comp.prop ? `${comp.key}_diff_${num}_${letter}` : `${comp.key}_diff_${num}_${letter}_uni`;
}

export interface ExportOptions { format: DdsFormat | 'auto' }

export async function buildExport(doc: StudioDocument, px: { width: number; height: number; data: Uint8Array }, opts: ExportOptions) {
  const folder = safeName(doc.name);
  const tex = gtaTextureName(doc);
  const fmt: DdsFormat = opts.format === 'auto' ? 'bc7' : opts.format;
  const png = await encodePng(px.width, px.height, px.data);
  const dds = await encodeDdsAsync(px.width, px.height, px.data, fmt);
  const readme = [
    `${doc.name} — exportat din CONSTA Cloth Studio`,
    '',
    `Haina: ${doc.garment.name} (${doc.garment.component}, ${doc.garment.gender === 'male' ? 'bărbat' : 'femeie'})`,
    `Textura: ${px.width} x ${px.height}, ${fmt.toUpperCase()} cu ${Math.floor(Math.log2(Math.max(px.width, px.height))) + 1} mipmap-uri`,
    '',
    'textures/ conține textura diffuse ca .dds (pentru .ytd) și .png (de verificat).',
    `${folder}.${PROJECT_EXT} se deschide din nou în editor.`,
    '',
    'Pachetul complet pentru FiveM (stream/ cu .ydd + .ytd + .ymt, .meta și fxmanifest.lua)',
    'se construiește în faza 2, când editorul citește hainele direct din GTA V.',
  ].join('\r\n');
  return [
    { path: `${folder}/textures/${tex}.dds`, data: dds },
    { path: `${folder}/textures/${tex}.png`, data: png },
    { path: `${folder}/${folder}.${PROJECT_EXT}`, data: serialize(doc) },
    { path: `${folder}/CITESTE.txt`, data: readme },
  ];
}
