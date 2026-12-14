// Modelul de date al unui design. Tot ce e aici se salvează în fișierul de proiect (.cstudio).

export type Vec3 = [number, number, number];

/** Componentele freemode din GTA V (numele folosite în fișierele .ydd/.ytd). */
export type ComponentKey = 'jbib' | 'uppr' | 'lowr' | 'feet' | 'accs' | 'task' | 'decl' | 'berd' | 'hand' | 'teef' | 'hair' | 'head' | 'p_head';

export interface ComponentInfo { key: ComponentKey; id: number; label: string; prop?: boolean }

export const COMPONENTS: ComponentInfo[] = [
  { key: 'jbib', id: 11, label: 'Geci / Hanorace' },
  { key: 'task', id: 9, label: 'Veste (kevlar)' },
  { key: 'berd', id: 1, label: 'Măști / Bandane' },
  { key: 'hand', id: 5, label: 'Parașute / Genți' },
  { key: 'lowr', id: 4, label: 'Pantaloni' },
  { key: 'accs', id: 8, label: 'Tricouri / accesorii' },
  { key: 'feet', id: 6, label: 'Pantofi' },
  { key: 'teef', id: 7, label: 'Lanțuri / Accesorii' },
  { key: 'uppr', id: 3, label: 'Brațe / Mănuși' },
  { key: 'decl', id: 10, label: 'Decaluri' },
  { key: 'p_head', id: 0, label: 'Căciuli', prop: true },
];

export type Gender = 'male' | 'female';

export type LayerKind = 'color' | 'image' | 'text' | 'shape' | 'pattern' | 'paint';
export type Placement = 'sticker' | 'whole' | 'uv';
export type ShapeType = 'rect' | 'rounded' | 'circle' | 'star' | 'stripes' | 'chevron' | 'diamond'
  | 'crown' | 'skull' | 'flame' | 'bolt' | 'dollar' | 'spade' | 'heart' | 'cross' | 'crosshair' | 'wings'
  | 'anchor' | 'waves' | 'compass' | 'wheel' | 'laurel' | 'dagger' | 'rose' | 'lighthouse' | 'wolf' | 'shield';

export type PatternType = 'camo' | 'digital' | 'tiger' | 'bandana' | 'flames' | 'tiedye' | 'checker' | 'gradient' | 'carbon' | 'leopard'
  | 'royal' | 'marble' | 'regalstripes' | 'damask' | 'monogram' | 'snake' | 'croc'
  | 'leather' | 'denim' | 'velvet' | 'tartan' | 'houndstooth' | 'argyle' | 'baroque' | 'multicam'
  | 'seawaves' | 'pinstripe' | 'anchors'
  | 'meander' | 'mosaic' | 'folk' | 'herringbone' | 'paisley' | 'satin'
  | 'filigree' | 'roses' | 'skulls' | 'clouds' | 'mafiamix';

export interface PatternParams {
  type: PatternType;
  colors: string[];
  detail: number; // 0..1
  seed: number;
  /** pentru monogram: inițialele repetate */
  text?: string;
}

export interface PaintParams { size: number; hardness: number; color: string; erase: boolean }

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
  /** înălțimea față de proporțiile imaginii (1 = neschimbată), din Ctrl+T trăgând de margini */
  stretch?: number;
}

export interface WholeParams { mode: 'stretch' | 'repeat'; tile: number; rotation: number; flip: boolean }

export interface UvParams { offset: [number, number]; scale: number; rotation: number; repeat: boolean; flip: boolean; stretch?: number }

export interface TextParams {
  text: string;
  font: string;
  color: string;
  bold: boolean;
  italic: boolean;
  outline: string;
  outlineWidth: number;
  /** a doua culoare a gradientului (sus → jos); null = culoare plină */
  gradient?: string | null;
  /** umbra (0 = fără) */
  shadow?: number;
  shadowColor?: string;
  /** curbura textului: >0 arc în sus (rocker de sus), <0 arc în jos (rocker de jos) */
  curve?: number;
  /** spațiul dintre litere, în px */
  spacing?: number;
}

export interface ShapeParams { type: ShapeType; color: string; color2: string }

/** Obiectul 3D al stratului: grosimea în mm, rotunjirea marginii (0..1 din grosime), luciul (0..1). */
export interface SolidParams { on: boolean; thickness: number; bevel: number; gloss: number }

export interface Layer {
  id: string;
  name: string;
  kind: LayerKind;
  /** cum se amestecă peste ce e dedesubt */
  blend?: BlendMode;
  /** ajustări de imagine */
  adjust?: Adjust;
  /** efect de material: broderie, petec cusut, folie, puff… */
  effect?: Effect;
  /** umplere pe panou: doar insulele UV (panourile) alese */
  islands?: number[] | null;
  /** doar pe o jumătate din haină (sus / jos / stânga / dreapta), cu tăietură reglabilă */
  half?: { side: 'top' | 'bottom' | 'left' | 'right'; at: number; soft: number } | null;
  /** strat blocat: nu se mai mută din greșeală */
  locked?: boolean;
  /** colțuri libere (Ctrl+T → deformare): deplasarea fiecărui colț, în jumătăți de lățime / înălțime,
   *  în ordinea stânga-sus, dreapta-sus, dreapta-jos, stânga-jos (ale dreptunghiului stratului) */
  quad?: [number, number][];
  /** obiect 3D din imagine (nasture, emblemă): grosime și margine rotunjită, lipit pe haină */
  solid?: SolidParams;
  /** grafică din bibliotecă (formă albă cu transparență), recolorabilă */
  graphic?: { src: string; color: string };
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
  /** radiera: masca stratului (alb = șters), cheie în Document.images */
  maskId?: string;
  /** zona stratului: se vede doar unde masca (cheie în Document.images) e albă */
  clipId?: string;
  /** imaginea originală, de dinainte de „Scoate fundalul” (ca să poți reface cu alte setări) */
  srcImageId?: string;
  /** grupul din care face parte (Document.groups) */
  group?: string;
  text?: TextParams;
  shape?: ShapeParams;
  pattern?: PatternParams;
  /** stratul de pensulă: setările pensulei (desenul e în images[imageId]) */
  paint?: PaintParams;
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
  /** modelele importate (.glb/.obj): cum se așază pe ped */
  fit?: GarmentFit;
}

export interface GarmentFit {
  /** potrivire automată pe zona corpului (piept, cap, picioare…) */
  auto: boolean;
  /** rotire în jurul verticalei, în grade (0, 90, 180, 270) */
  rot: number;
  /** mărire peste potrivirea automată (1 = exact) */
  scale: number;
  /** deplasare în metri (stânga/dreapta, sus/jos, față/spate) */
  offset: [number, number, number];
}

export const DEFAULT_FIT: GarmentFit = { auto: true, rot: 0, scale: 1, offset: [0, 0, 0] };

/** O haină purtată în outfit, alta decât cea pe care o editezi acum (aceea stă direct în document). */
/** O variantă a hainei (ex. Capo / Soldat / Boss): aceeași haină, alte straturi / culori. */
export interface Variant { id: string; name: string; layers: Layer[] }

/** O zonă salvată (de ex. „Steag”, „Cartușiere”), ca s-o alegi din nou dintr-un click. */
export interface SavedZone { id: string; name: string; maskId: string }

export interface LayerGroup { name: string; linked?: boolean; collapsed?: boolean }

export interface Piece {
  id: string;
  /** numele dat de tine (click dreapta → Redenumește) */
  label?: string;
  /** zonele salvate pe haina asta */
  zones?: SavedZone[];
  /** variantele hainei (straturile variantei active sunt în `layers`) */
  variants?: Variant[];
  variantId?: string;
  /** ascunsă de pe ped (rămâne în lista „Hainele tale”) */
  hidden?: boolean;
  garment: GarmentRef;
  layers: Layer[];
  textureSize: number;
  modelFile?: { name: string; base64: string };
  baseTexture?: string;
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
  /** id-ul piesei editate acum */
  pieceId?: string;
  /** numele dat de tine piesei editate acum */
  pieceLabel?: string;
  /** zonele salvate pe piesa editată acum */
  pieceZones?: SavedZone[];
  /** variantele piesei editate acum (straturile celei active sunt în `layers`) */
  pieceVariants?: Variant[];
  pieceVariantId?: string;
  /** restul hainelor purtate pe ped (outfit) */
  others?: Piece[];
  /** grupurile de straturi: id -> nume, dacă se mută împreună, dacă e strâns în listă */
  groups?: Record<string, LayerGroup>;
  /** id-ul din „Salvări” (salvarea de pe PC), ca „Salvează” să actualizeze aceeași salvare */
  saveId?: string;
  updatedAt: number;
}

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'softlight' | 'color';
export const BLEND_MODES: { value: BlendMode; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'softlight', label: 'Soft light' },
  { value: 'color', label: 'Doar culoare' },
];

export interface Adjust {
  brightness: number; // -1..1
  contrast: number;   // -1..1
  hue: number;        // -180..180
  saturation: number; // -1..1
  gray: boolean;
  invert: boolean;
  /** două culori, ca broderia: umbre / lumini; knock = umbrele devin transparente */
  duo?: { on: boolean; dark: string; light: string; threshold: number; knock: boolean };
}
export const DEFAULT_ADJUST: Adjust = { brightness: 0, contrast: 0, hue: 0, saturation: 0, gray: false, invert: false };

export type EffectType = 'none' | 'embroidery' | 'patch' | 'foil' | 'puff' | 'glitter' | 'distressed' | 'stitch' | 'border' | 'emboss';
export interface Effect {
  type: EffectType;
  /** cât de puternic (0..1) */
  strength: number;
  /** pentru petec: culoarea marginii cusute; pentru folie: auriu / argintiu */
  color: string;
  /** adâncimea 3D (0..1): cât de lată și de înaltă e marginea în relief */
  depth?: number;
  /** umbra aruncată pe haină (0..1), ca și cum elementul ar sta deasupra materialului */
  shadow?: number;
  /** de unde vine lumina, în grade (0 = dreapta, 90 = sus, 135 = stânga-sus) */
  angle?: number;
}
export const EFFECTS: { value: EffectType; label: string; hint: string }[] = [
  { value: 'none', label: 'Fără', hint: 'Print simplu' },
  { value: 'embroidery', label: 'Broderie', hint: 'Fir cusut, cu relief și luciu' },
  { value: 'patch', label: 'Petec cusut', hint: 'Petec cu margine overlock, pentru kutte' },
  { value: 'foil', label: 'Folie metalică', hint: 'Auriu sau argintiu lucios' },
  { value: 'puff', label: 'Puff / cauciuc', hint: 'Print umflat, cu margini rotunjite' },
  { value: 'glitter', label: 'Glitter', hint: 'Paiete care sclipesc' },
  { value: 'distressed', label: 'Uzat / vintage', hint: 'Print crăpat și decolorat' },
  { value: 'stitch', label: 'Cusătură pe contur', hint: 'Linie cusută pe marginea elementului' },
  { value: 'emboss', label: 'Relief (embosat)', hint: 'Modelul iese în relief, ca țesut în material' },
  { value: 'border', label: 'Chenar pe panouri', hint: 'Bordură cusută pe marginea fiecărui panou (ca la veste)' },
];
