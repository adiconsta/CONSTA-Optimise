// Modelul de date al unui design. Tot ce e aici se salvează în fișierul de proiect (.cstudio).

export type Vec3 = [number, number, number];

/** Componentele freemode din GTA V (numele folosite în fișierele .ydd/.ytd). */
export type ComponentKey = 'jbib' | 'uppr' | 'lowr' | 'feet' | 'accs' | 'task' | 'decl' | 'berd' | 'hand' | 'teef' | 'hair' | 'head' | 'p_head';

export interface ComponentInfo { key: ComponentKey; id: number; label: string; prop?: boolean }

export const COMPONENTS: ComponentInfo[] = [
  { key: 'jbib', id: 11, label: 'Geci / Sacouri' },
  { key: 'accs', id: 8, label: 'Tricouri' },
  { key: 'uppr', id: 3, label: 'Brațe' },
  { key: 'lowr', id: 4, label: 'Pantaloni' },
  { key: 'feet', id: 6, label: 'Pantofi' },
  { key: 'task', id: 9, label: 'Veste' },
  { key: 'hand', id: 5, label: 'Genți' },
  { key: 'teef', id: 7, label: 'Accesorii' },
  { key: 'berd', id: 1, label: 'Măști' },
  { key: 'decl', id: 10, label: 'Decaluri' },
  { key: 'p_head', id: 0, label: 'Căciuli', prop: true },
];

export type Gender = 'male' | 'female';

export type LayerKind = 'color' | 'image' | 'text' | 'shape';
export type Placement = 'sticker' | 'whole' | 'uv';
export type ShapeType = 'rect' | 'rounded' | 'circle' | 'star' | 'stripes' | 'chevron' | 'diamond';

export interface StickerParams {
  /** punctul de pe haină (coordonate locale ale modelului) */
  pos: Vec3;
  /** normala suprafeței în acel punct */
  normal: Vec3;
  /** lățimea în centimetri */
  size: number;
  /** rotație în grade */
  rotation: number;
  /** pune o copie în oglindă pe partea cealaltă (stânga/dreapta) */
  bothSides: boolean;
  flip: boolean;
}

export interface WholeParams { mode: 'stretch' | 'repeat'; tile: number; rotation: number; flip: boolean }

export interface UvParams { offset: [number, number]; scale: number; rotation: number; repeat: boolean; flip: boolean }

export interface TextParams {
  text: string;
  font: string;
  color: string;
  bold: boolean;
  italic: boolean;
  outline: string;
  outlineWidth: number;
}

export interface ShapeParams { type: ShapeType; color: string; color2: string }

export interface Layer {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  opacity: number; // 0..1
  /** null = peste tot; altfel indicii părților (mâneci, guler…) pe care apare */
  parts: number[] | null;
  // culoare
  color: string;
  /** cât din umbrele / textura materialului originalului se păstrează (0..1) */
  shading: number;
  // pentru imagine / text / formă
  placement: Placement;
  sticker: StickerParams;
  whole: WholeParams;
  uv: UvParams;
  imageId?: string; // cheie în Document.images
  text?: TextParams;
  shape?: ShapeParams;
}

export interface GarmentRef {
  /** 'demo:coat' pentru haina demo, 'file:<nume>' pentru un model importat, 'gta:...' în faza 2 */
  id: string;
  name: string;
  component: ComponentKey;
  gender: Gender;
  /** pentru hainele din GTA V: varianta de textură (a, b, c…) pe care se lucrează */
  variant?: string;
  /** numărul hainei în pachetul ei (pentru numele fișierelor la export) */
  index?: number;
}

export interface StudioDocument {
  version: 1;
  name: string;
  garment: GarmentRef;
  textureSize: number;
  layers: Layer[];
  /** imagini folosite de straturi: id -> data URL */
  images: Record<string, string>;
  /** modelul importat, dacă haina vine dintr-un fișier (base64), ca proiectul să se deschidă singur */
  modelFile?: { name: string; base64: string };
  /** textura originală a modelului importat (PNG/JPG ca data URL), dacă a fost adăugată separat */
  baseTexture?: string;
  updatedAt: number;
}
