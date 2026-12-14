import { create } from 'zustand';
import type { Variant, LayerGroup, Layer, LayerKind, StudioDocument, GarmentRef, Vec3, Piece } from './types';

export type ViewMode = '3d' | 'both' | 'uv';
export type Step = 'garment' | 'design' | 'present' | 'play' | 'export';
export interface ZoneToolSettings { mode: 'part' | 'face' | 'wand' | 'brush' | 'rect'; op: 'new' | 'add' | 'sub'; tolerance: number; size: number; whole: boolean; quad: boolean }
export interface ZoneState { parts: number; info: ZoneInfo; clip: { id: string; url: string } }
export interface ZoneInfo { u0: number; v0: number; u1: number; v1: number; pos: [number, number, number]; normal: [number, number, number]; sizeCm: number }
export type Tool = 'none' | 'picker' | 'fill' | 'erase' | 'zone';
export type CameraView = 'front' | 'back' | 'left' | 'right';

let idCounter = 0;
export const newId = (p = 'l') => `${p}${Date.now().toString(36)}${(idCounter++).toString(36)}`;

export const DEMO_GARMENT: GarmentRef = { id: 'demo:coat', name: 'Palton demo', component: 'jbib', gender: 'male' };

export function emptyDocument(garment: GarmentRef = DEMO_GARMENT): StudioDocument {
  return { version: 1, name: 'Design nou', garment, textureSize: 2048, layers: [], images: {}, updatedAt: Date.now() };
}

export function makeLayer(kind: LayerKind, extra: Partial<Layer> = {}): Layer {
  const names: Record<LayerKind, string> = { color: 'Culoare', image: 'Imagine', text: 'Text', shape: 'Formă', pattern: 'Model', paint: 'Pensulă' };
  return {
    id: newId(),
    name: names[kind],
    kind,
    visible: true,
    opacity: 1,
    parts: null,
    color: '#1b1e24',
    shading: kind === 'color' ? 0.85 : kind === 'pattern' ? 0.7 : 0.35,
    placement: kind === 'color' || kind === 'pattern' ? 'whole' : kind === 'paint' ? 'uv' : 'sticker',
    sticker: { pos: [0, 1.2, 0.14] as Vec3, normal: [0, 0, 1] as Vec3, size: 16, rotation: 0, bothSides: false, flip: false },
    whole: { mode: kind === 'pattern' ? 'repeat' : 'stretch', tile: kind === 'pattern' ? 35 : 25, rotation: 0, flip: false },
    uv: kind === 'paint'
      ? { offset: [0.5, 0.5], scale: 1, rotation: 0, repeat: false, flip: false }
      : { offset: [0.5, 0.5], scale: 0.3, rotation: 0, repeat: false, flip: false },
    text: kind === 'text'
      ? { text: 'CONSTA', font: '"Pirata One"', color: '#ffffff', bold: true, italic: false, outline: '#000000', outlineWidth: 0, gradient: null, shadow: 0, shadowColor: '#000000', curve: 0, spacing: 0 }
      : undefined,
    shape: kind === 'shape' ? { type: 'star', color: '#e8c341', color2: '#1b1e24' } : undefined,
    pattern: kind === 'pattern' ? { type: 'camo', colors: ['#3d4a2c', '#6b6b3a', '#2a2219', '#a39468'], detail: 0.5, seed: 7 } : undefined,
    paint: kind === 'paint' ? { size: 28, hardness: 0.6, color: '#ffffff', erase: false } : undefined,
    ...extra,
  };
}

type HistoryEntry = Pick<StudioDocument, 'layers' | 'images' | 'garment' | 'others' | 'textureSize' | 'modelFile' | 'baseTexture' | 'pieceId' | 'pieceLabel' | 'groups' | 'pieceZones' | 'pieceVariants' | 'pieceVariantId'>;

interface StudioState {
  doc: StudioDocument;
  selectedId: string | null;
  step: Step;
  view: ViewMode;
  camera: { view: CameraView; nonce: number };
  showBody: boolean;
  showWire: boolean;
  light: number;
  /** părțile modelului încărcat (nume), pentru „Doar pe unele părți” */
  parts: string[];
  dirty: boolean;
  past: HistoryEntry[];
  future: HistoryEntry[];
  lastMergeKey: string | null;
  lastMergeAt: number;
  toast: string | null;

  setStep(s: Step): void;
  setView(v: ViewMode): void;
  setCamera(v: CameraView): void;
  toggleBody(): void;
  toggleWire(): void;
  setLight(v: number): void;
  /** cât de tare se vede relieful original al hainei (normal map), 0..2 */
  relief: number;
  setRelief(v: number): void;
  setParts(p: string[]): void;
  /** haina încărcată are textura ei (din joc sau din .glb) */
  garmentHasTex: boolean;
  /** hainele favorite din catalog (id-urile din joc), păstrate pe PC */
  favorites: string[];
  toggleFavorite(id: string): void;
  /** editorul a pornit: hainele din joc și prima haină sunt încărcate */
  booted: boolean;
  setBooted(): void;
  /** unealta activă în viewport */
  tool: Tool;
  /** Ctrl+T: transformarea liberă a stratului (cu cum era înainte, pentru Anulează) */
  transform: { id: string; before: Layer; at: number; distort?: boolean } | null;
  /** proba live în joc pornită (designul se trimite serverului de test) */
  live: boolean;
  /** Exportul deschis pe toată pagina (cu Probează în joc și ghidul) */
  exportFull: boolean;
  setTransform(t: { id: string; before: Layer; at: number; distort?: boolean } | null): void;
  setTool(t: Tool): void;
  /** radiera: mărime (% din foaie), duritate, „refă” în loc de „șterge” */
  eraser: { size: number; hardness: number; restore: boolean };
  setEraser(p: Partial<{ size: number; hardness: number; restore: boolean }>): void;
  /** culorile salvate (paleta gang-ului), păstrate pe PC */
  palette: string[];
  savePaletteColor(c: string): void;
  removePaletteColor(c: string): void;
  setGarmentHasTex(v: boolean): void;
  select(id: string | null): void;
  showToast(msg: string): void;

  /** schimbare a documentului cu undo; mergeKey unește schimbările rapide (ex. un slider tras) într-un singur pas */
  edit(fn: (d: StudioDocument) => StudioDocument, mergeKey?: string): void;
  updateLayer(id: string, patch: Partial<Layer> | ((l: Layer) => Partial<Layer>), mergeKey?: string): void;
  addLayer(layer: Layer, image?: { id: string; dataUrl: string }): void;
  removeLayer(id: string): void;
  duplicateLayer(id: string): void;
  moveLayer(id: string, dir: -1 | 1): void;
  loadDocument(d: StudioDocument): void;
  setGarment(g: GarmentRef, modelFile?: StudioDocument['modelFile']): void;
  /** pune haina pe ped: în slotul categoriei ei (o piesă pe categorie), și o face piesa editată */
  wearGarment(g: GarmentRef, modelFile?: StudioDocument['modelFile']): void;
  switchPiece(id: string): void;
  removePiece(id: string): void;
  renamePiece(id: string, label: string): void;
  /** arată / ascunde o haină de pe ped (rămâne în listă) */
  togglePiece(id: string): void;
  /** haină nouă: cea de acum rămâne în „Hainele tale” */
  newPiece(): void;
  /** Zona: părțile hainei pe care lucrezi acum (insule UV); straturile noi se pun doar acolo */
  zone: ZoneState | null;
  setZone(z: ZoneState | null): void;
  zoneTool: ZoneToolSettings;
  setZoneTool(p: Partial<ZoneToolSettings>): void;
  /** simetrie stânga-dreapta la pensulă, radieră și pensula de zonă */
  symmetry: boolean;
  setSymmetry(v: boolean): void;
  /** „Vezi doar zona”: restul hainei aproape dispare */
  zoneIsolate: boolean;
  setZoneIsolate(v: boolean): void;
  /** straturi selectate cu Ctrl+click (pentru grupare) */
  multi: string[];
  toggleMulti(id: string): void;
  /** grupul selectat (click pe numele grupului) */
  selectedGroup: string | null;
  selectGroup(id: string | null): void;
  groupLayers(ids: string[], name?: string): void;
  ungroup(gid: string): void;
  updateGroup(gid: string, patch: Partial<LayerGroup>): void;
  removeGroup(gid: string): void;
  duplicateGroup(gid: string): void;
  /** variante: aceeași haină cu alte straturi (grade, culori) */
  addVariant(): void;
  switchVariant(id: string): void;
  renameVariant(id: string, name: string): void;
  removeVariant(id: string): void;
  undo(): void;
  redo(): void;
  markSaved(): void;
}

const snapshot = (d: StudioDocument): HistoryEntry => ({
  layers: d.layers, images: d.images, garment: d.garment, others: d.others, textureSize: d.textureSize, pieceLabel: d.pieceLabel, pieceZones: d.pieceZones, pieceVariants: d.pieceVariants, pieceVariantId: d.pieceVariantId,
  modelFile: d.modelFile, baseTexture: d.baseTexture, pieceId: d.pieceId, groups: d.groups,
});

/** piesa activă, ca obiect Piece (pentru a fi mutată în listă) */
const activePiece = (d: StudioDocument): Piece => ({
  id: d.pieceId ?? 'p0', label: d.pieceLabel, zones: d.pieceZones, variants: d.pieceVariants, variantId: d.pieceVariantId, garment: d.garment, layers: d.layers, textureSize: d.textureSize, modelFile: d.modelFile, baseTexture: d.baseTexture,
});
/** documentul cu altă piesă activă */
const withActive = (d: StudioDocument, p: Piece, others: Piece[]): StudioDocument => ({
  ...d, pieceId: p.id, pieceLabel: p.label, pieceZones: p.zones, pieceVariants: p.variants, pieceVariantId: p.variantId, garment: p.garment, layers: p.layers, textureSize: p.textureSize, modelFile: p.modelFile, baseTexture: p.baseTexture, others,
});

export const useStudio = create<StudioState>((set, get) => ({
  doc: emptyDocument(),
  selectedId: null,
  step: 'garment',
  view: 'both',
  camera: { view: 'front', nonce: 0 },
  showBody: (() => { try { return localStorage.getItem('cstudio-ped') !== '0'; } catch { return true; } })(),
  showWire: true,
  light: 0.85,
  parts: [],
  dirty: false,
  past: [],
  future: [],
  lastMergeKey: null,
  lastMergeAt: 0,
  toast: null,

  setStep: (step) => set({ step }),
  setView: (view) => set({ view }),
  setCamera: (view) => set((s) => ({ camera: { view, nonce: s.camera.nonce + 1 } })),
  toggleBody: () => set((s) => {
    try { localStorage.setItem('cstudio-ped', s.showBody ? '0' : '1'); } catch { /* fără stocare */ }
    return { showBody: !s.showBody };
  }),
  toggleWire: () => set((s) => ({ showWire: !s.showWire })),
  setLight: (light) => set({ light }),
  relief: (() => { try { const v = Number(localStorage.getItem('cstudio-relief')); return Number.isFinite(v) && localStorage.getItem('cstudio-relief') !== null ? v : 1; } catch { return 1; } })(),
  setRelief: (relief) => { try { localStorage.setItem('cstudio-relief', String(relief)); } catch { /* fără stocare */ } set({ relief }); },
  setParts: (parts) => set({ parts }),
  garmentHasTex: true,
  favorites: (() => { try { return JSON.parse(localStorage.getItem('cstudio-fav') ?? '[]'); } catch { return []; } })(),
  toggleFavorite: (id) => set((s) => {
    const favorites = s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [id, ...s.favorites];
    try { localStorage.setItem('cstudio-fav', JSON.stringify(favorites)); } catch { /* fără stocare */ }
    return { favorites };
  }),
  booted: false,
  setBooted: () => set({ booted: true }),
  tool: 'none',
  setTool: (tool) => set({ tool }),
  eraser: { size: 4, hardness: 0.6, restore: false },
  setEraser: (p) => set((st) => ({ eraser: { ...st.eraser, ...p } })),
  palette: (() => { try { return JSON.parse(localStorage.getItem('cstudio-palette') ?? '[]'); } catch { return []; } })(),
  savePaletteColor: (c) => set((s) => {
    const palette = [c.toLowerCase(), ...s.palette.filter((x) => x !== c.toLowerCase())].slice(0, 18);
    try { localStorage.setItem('cstudio-palette', JSON.stringify(palette)); } catch { /* fără stocare */ }
    return { palette };
  }),
  removePaletteColor: (c) => set((s) => {
    const palette = s.palette.filter((x) => x !== c);
    try { localStorage.setItem('cstudio-palette', JSON.stringify(palette)); } catch { /* fără stocare */ }
    return { palette };
  }),
  setGarmentHasTex: (garmentHasTex) => set({ garmentHasTex }),
  select: (selectedId) => set((s) => ({ selectedId, multi: [], selectedGroup: null, transform: s.transform?.id === selectedId ? s.transform : null })),
  addVariant: () => {
    const nid = newId('var');
    get().edit((d) => {
      const list = variantsOf(d);
      const base = list.length ? list : [{ id: newId('var'), name: 'Varianta 1', layers: d.layers }];
      const cur = base.find((v) => v.id === (d.pieceVariantId ?? base[0].id)) ?? base[0];
      const copy = { id: nid, name: `Varianta ${base.length + 1}`, layers: structuredClone(d.layers) };
      return { ...d, pieceVariants: [...base.map((v) => (v.id === cur.id ? { ...v, layers: d.layers } : v)), copy], pieceVariantId: nid, layers: copy.layers };
    });
    set({ selectedId: null, selectedGroup: null, multi: [] });
  },
  switchVariant: (id) => {
    const d0 = get().doc;
    if (!d0.pieceVariants?.length || id === d0.pieceVariantId) return;
    get().edit((d) => {
      const list = variantsOf(d);
      const target = list.find((v) => v.id === id);
      if (!target) return d;
      return { ...d, pieceVariants: list, pieceVariantId: id, layers: target.layers };
    });
    set({ selectedId: null, selectedGroup: null, multi: [] });
  },
  renameVariant: (id, name) => get().edit((d) => ({ ...d, pieceVariants: (d.pieceVariants ?? []).map((v) => (v.id === id ? { ...v, name: name.trim() || v.name } : v)) })),
  removeVariant: (id) => {
    get().edit((d) => {
      const list = variantsOf(d).filter((v) => v.id !== id);
      if (list.length <= 1) return { ...d, pieceVariants: undefined, pieceVariantId: undefined, layers: list[0]?.layers ?? d.layers };
      const active = d.pieceVariantId === id ? list[0] : list.find((v) => v.id === d.pieceVariantId) ?? list[0];
      return { ...d, pieceVariants: list, pieceVariantId: active.id, layers: active.layers };
    });
    set({ selectedId: null, selectedGroup: null, multi: [] });
  },

  zone: null,
  setZone: (zone) => set(zone ? { zone } : { zone, zoneIsolate: false }),
  zoneTool: { mode: 'part', op: 'new', tolerance: 30, size: 3, whole: false, quad: true },
  setZoneTool: (p) => set((st) => ({ zoneTool: { ...st.zoneTool, ...p } })),
  symmetry: false,
  setSymmetry: (symmetry) => set({ symmetry }),
  zoneIsolate: false,
  transform: null,
  live: false,
  exportFull: false,
  setTransform: (transform) => set({ transform }),
  setZoneIsolate: (zoneIsolate) => set({ zoneIsolate }),
  multi: [],
  toggleMulti: (id) => set((s) => {
    const base = s.multi.length ? s.multi : s.selectedId ? [s.selectedId] : [];
    const multi = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    return { multi, selectedId: multi.length === 1 ? multi[0] : null, selectedGroup: null };
  }),
  selectedGroup: null,
  selectGroup: (selectedGroup) => set({ selectedGroup, selectedId: null, multi: [] }),
  groupLayers: (ids, name) => {
    if (ids.length < 1) return;
    const gid = newId('g');
    get().edit((d) => {
      const n = Object.keys(d.groups ?? {}).length + 1;
      // membrii vin unul lângă altul în listă, unde era cel mai de sus
      const members = d.layers.filter((l) => ids.includes(l.id)).map((l) => ({ ...l, group: gid }));
      const top = Math.max(...d.layers.map((l, i) => (ids.includes(l.id) ? i : -1)));
      const before = d.layers.slice(0, top + 1).filter((l) => !ids.includes(l.id));
      const after = d.layers.slice(top + 1);
      return { ...d, layers: [...before, ...members, ...after], groups: { ...(d.groups ?? {}), [gid]: { name: name ?? `Grup ${n}`, linked: true } } };
    });
    set({ multi: [], selectedId: null, selectedGroup: gid });
  },
  ungroup: (gid) => {
    get().edit((d) => {
      const groups = { ...(d.groups ?? {}) };
      delete groups[gid];
      return { ...d, groups, layers: d.layers.map((l) => (l.group === gid ? { ...l, group: undefined } : l)) };
    });
    set({ selectedGroup: null });
  },
  updateGroup: (gid, patch) => get().edit((d) => ({ ...d, groups: { ...(d.groups ?? {}), [gid]: { ...(d.groups?.[gid] ?? { name: 'Grup' }), ...patch } } }), 'group-' + gid),
  removeGroup: (gid) => {
    get().edit((d) => {
      const groups = { ...(d.groups ?? {}) };
      delete groups[gid];
      return { ...d, groups, layers: d.layers.filter((l) => l.group !== gid) };
    });
    set({ selectedGroup: null, selectedId: null });
  },
  duplicateGroup: (gid) => {
    const ng = newId('g');
    get().edit((d) => {
      const members = d.layers.filter((l) => l.group === gid).map((l) => ({ ...structuredClone(l), id: newId(), group: ng }));
      const g = d.groups?.[gid];
      return { ...d, layers: [...d.layers, ...members], groups: { ...(d.groups ?? {}), [ng]: { ...(g ?? { name: 'Grup' }), name: (g?.name ?? 'Grup') + ' (copie)' } } };
    });
    set({ selectedGroup: ng, selectedId: null });
  },
  showToast: (toast) => {
    set({ toast });
    setTimeout(() => { if (get().toast === toast) set({ toast: null }); }, 3200);
  },

  edit: (fn, mergeKey) => {
    const s = get();
    const now = performance.now();
    const merge = !!mergeKey && mergeKey === s.lastMergeKey && now - s.lastMergeAt < 600;
    const next = { ...fn(s.doc), updatedAt: Date.now() };
    set({
      doc: next,
      past: merge ? s.past : [...s.past.slice(-99), snapshot(s.doc)],
      future: [],
      dirty: true,
      lastMergeKey: mergeKey ?? null,
      lastMergeAt: now,
    });
  },

  updateLayer: (id, patch, mergeKey) =>
    get().edit((d) => ({
      ...d,
      layers: d.layers.map((l) => (l.id === id ? { ...l, ...(typeof patch === 'function' ? patch(l) : patch) } : l)),
    }), mergeKey ? `${id}:${mergeKey}` : undefined),

  addLayer: (layerIn, image) => {
    // în modul Zonă, stratul nou stă doar pe zona aleasă (și stickerul pornește din mijlocul ei)
    const z = get().zone;
    let layer = layerIn;
    if (z && layer.kind !== 'color' && !layer.clipId) {
      layer = { ...layer, clipId: z.clip.id };
      if (layer.placement === 'sticker') layer = { ...layer, sticker: { ...layer.sticker, pos: z.info.pos, normal: z.info.normal, size: Math.min(layer.sticker.size, z.info.sizeCm) } };
    }
    get().edit((d) => ({
      ...d,
      images: {
        ...d.images,
        ...(image ? { [image.id]: image.dataUrl } : {}),
        // masca zonei intră în document împreună cu stratul
        ...(z && layer.clipId === z.clip.id && !d.images[z.clip.id] ? { [z.clip.id]: z.clip.url } : {}),
      },
      // culoarea de bază merge jos, restul deasupra
      layers: layer.kind === 'color' ? [layer, ...d.layers] : [...d.layers, layer],
    }));
    set({ selectedId: layer.id, step: 'design' });
  },

  removeLayer: (id) => {
    get().edit((d) => {
      // imaginile rămân (pot fi folosite de celelalte haine sau de undo); cele nefolosite se scot la salvare
      return { ...d, layers: d.layers.filter((l) => l.id !== id) };
    });
    if (get().selectedId === id) set({ selectedId: null, selectedGroup: null, multi: [] });
  },

  duplicateLayer: (id) => {
    const l = get().doc.layers.find((x) => x.id === id);
    if (!l) return;
    const copy: Layer = { ...structuredClone(l), id: newId(), name: l.name + ' (copie)' };
    get().edit((d) => {
      const i = d.layers.findIndex((x) => x.id === id);
      const layers = [...d.layers];
      layers.splice(i + 1, 0, copy);
      return { ...d, layers };
    });
    set({ selectedId: copy.id });
  },

  moveLayer: (id, dir) =>
    get().edit((d) => {
      const i = d.layers.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= d.layers.length) return d;
      const layers = [...d.layers];
      [layers[i], layers[j]] = [layers[j], layers[i]];
      return { ...d, layers };
    }),

  loadDocument: (doc) => set({ doc, past: [], future: [], selectedId: null, selectedGroup: null, multi: [], zone: null, dirty: false, step: doc.layers.length ? 'design' : 'garment' }),

  setGarment: (garment, modelFile) =>
    get().edit((d) => ({ ...d, garment, modelFile })),

  wearGarment: (garment, modelFile) => {
    const s = get();
    s.edit((d) => {
      let others = d.others ?? [];
      // alt gen: piesele celuilalt gen rămân în listă, dar ascunse
      if (garment.gender !== d.garment.gender && others.length) {
        others = others.map((p) => ({ ...p, hidden: true }));
      }
      // pe ped stă o singură haină pe categorie: celelalte din aceeași categorie se ascund
      const hideSlot = (list: Piece[]) => list.map((p) => (p.garment.component === garment.component && !p.hidden ? { ...p, hidden: true } : p));
      // aceeași haină (doar altă textură), haina goală de pornire sau haină fără design: o schimbăm pe loc
      if (d.garment.id === garment.id || d.garment.id === DEMO_GARMENT.id || (d.garment.component === garment.component && !d.layers.length)) {
        return { ...d, garment, modelFile, baseTexture: modelFile ? d.baseTexture : undefined, others: hideSlot(others) };
      }
      // haina de acum (cu design) rămâne în „Hainele tale”; dacă e din aceeași categorie, se ascunde de pe ped
      const keep = { ...activePiece(d), hidden: d.garment.component === garment.component };
      const next: Piece = { id: newId('p'), garment, layers: [], textureSize: d.textureSize, modelFile };
      return withActive(d, next, hideSlot([...others, keep]).map((p) => (p.id === keep.id ? keep : p)));
    });
    set({ selectedId: null, selectedGroup: null, multi: [], zone: null });
  },

  switchPiece: (id) => {
    const d = get().doc;
    if ((d.pieceId ?? 'p0') === id) return;
    const p = d.others?.find((x) => x.id === id);
    if (!p) return;
    get().edit((doc) => {
      const rest = [...(doc.others ?? []).filter((x) => x.id !== id), activePiece(doc)]
        .map((x) => (x.garment.component === p.garment.component && x.garment.gender === p.garment.gender ? { ...x, hidden: true } : x));
      return withActive(doc, { ...p, hidden: false }, rest);
    });
    set({ selectedId: null, selectedGroup: null, multi: [], zone: null });
  },

  togglePiece: (id) => {
    const d = get().doc;
    if ((d.pieceId ?? 'p0') === id) { get().showToast('Asta e haina pe care o editezi: alege alta ca s-o ascunzi.'); return; }
    const p = d.others?.find((x) => x.id === id);
    if (!p) return;
    if (p.hidden && p.garment.component === d.garment.component) { get().switchPiece(id); return; }
    get().edit((doc) => ({
      ...doc,
      others: (doc.others ?? []).map((x) => (x.id === id ? { ...x, hidden: !x.hidden }
        : !p.hidden ? x : x.garment.component === p.garment.component ? { ...x, hidden: true } : x)),
    }));
  },

  newPiece: () => {
    const d = get().doc;
    set({ step: 'garment', selectedId: null });
    if (d.garment.id === DEMO_GARMENT.id && !d.layers.length) return;
    if (!d.layers.length && !(d.others ?? []).length) return;
    // haina de acum rămâne în listă; pornim o haină goală
    get().edit((doc) => withActive(doc, { id: newId('p'), garment: { ...DEMO_GARMENT, gender: doc.garment.gender }, layers: [], textureSize: doc.textureSize }, [...(doc.others ?? []), activePiece(doc)]));
    get().showToast('Haina de dinainte e păstrată în „Hainele tale”. Alege haina nouă.');
  },

  renamePiece: (id, label) => {
    const clean = label.trim() || undefined;
    get().edit((d) => ((d.pieceId ?? 'p0') === id
      ? { ...d, pieceLabel: clean }
      : { ...d, others: (d.others ?? []).map((p) => (p.id === id ? { ...p, label: clean } : p)) }));
  },
  removePiece: (id) => {
    const d = get().doc;
    if ((d.pieceId ?? 'p0') !== id) {
      get().edit((doc) => ({ ...doc, others: (doc.others ?? []).filter((x) => x.id !== id) }));
      return;
    }
    const [first, ...rest] = d.others ?? [];
    if (!first) { get().showToast('E singura haină: alege alta în loc.'); return; }
    get().edit((doc) => withActive(doc, { ...first, hidden: false }, rest));
    set({ selectedId: null, selectedGroup: null, multi: [], zone: null });
  },

  undo: () => {
    const s = get();
    const prev = s.past[s.past.length - 1];
    if (!prev) return;
    set({
      doc: { ...s.doc, ...prev, updatedAt: Date.now() },
      past: s.past.slice(0, -1),
      future: [snapshot(s.doc), ...s.future],
      dirty: true,
      lastMergeKey: null,
    });
  },

  redo: () => {
    const s = get();
    const next = s.future[0];
    if (!next) return;
    set({
      doc: { ...s.doc, ...next, updatedAt: Date.now() },
      future: s.future.slice(1),
      past: [...s.past, snapshot(s.doc)],
      dirty: true,
      lastMergeKey: null,
    });
  },

  markSaved: () => set({ dirty: false }),
}));

export const selectedLayer = (s: StudioState) => s.doc.layers.find((l) => l.id === s.selectedId) ?? null;
/** Ce strat „ține” viewport-ul: cel selectat sau, la un grup selectat, primul sticker din grup (ca să tragi tot grupul). */
export const viewportLayer = (s: StudioState) => selectedLayer(s)
  ?? (s.selectedGroup ? s.doc.layers.find((l) => l.group === s.selectedGroup && l.placement === 'sticker') ?? s.doc.layers.find((l) => l.group === s.selectedGroup) ?? null : null);

/** Variantele piesei editate, cu straturile celei active luate din document (ele sunt cele adevărate). */
export function variantsOf(d: StudioDocument): Variant[] {
  const list = d.pieceVariants ?? [];
  return list.map((v) => (v.id === d.pieceVariantId ? { ...v, layers: d.layers } : v));
}
/** La fel, pentru o piesă din outfit. */
export function pieceVariants(p: Piece): Variant[] {
  const list = p.variants ?? [];
  return list.map((v) => (v.id === p.variantId ? { ...v, layers: p.layers } : v));
}
