import { create } from 'zustand';
import type { Layer, LayerKind, StudioDocument, GarmentRef, Vec3 } from './types';

export type ViewMode = '3d' | 'both' | 'uv';
export type Step = 'garment' | 'design' | 'export';
export type CameraView = 'front' | 'back' | 'left' | 'right';

let idCounter = 0;
export const newId = (p = 'l') => `${p}${Date.now().toString(36)}${(idCounter++).toString(36)}`;

export const DEMO_GARMENT: GarmentRef = { id: 'demo:coat', name: 'Palton demo', component: 'jbib', gender: 'male' };

export function emptyDocument(garment: GarmentRef = DEMO_GARMENT): StudioDocument {
  return { version: 1, name: 'Design nou', garment, textureSize: 1024, layers: [], images: {}, updatedAt: Date.now() };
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

interface HistoryEntry { layers: Layer[]; images: Record<string, string> }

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
  setParts(p: string[]): void;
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
  undo(): void;
  redo(): void;
  markSaved(): void;
}

const snapshot = (d: StudioDocument): HistoryEntry => ({ layers: d.layers, images: d.images });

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
  setParts: (parts) => set({ parts }),
  select: (selectedId) => set({ selectedId }),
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

  addLayer: (layer, image) => {
    get().edit((d) => ({
      ...d,
      images: image ? { ...d.images, [image.id]: image.dataUrl } : d.images,
      // culoarea de bază merge jos, restul deasupra
      layers: layer.kind === 'color' ? [layer, ...d.layers] : [...d.layers, layer],
    }));
    set({ selectedId: layer.id, step: 'design' });
  },

  removeLayer: (id) => {
    get().edit((d) => {
      const layers = d.layers.filter((l) => l.id !== id);
      const used = new Set(layers.map((l) => l.imageId).filter(Boolean));
      const images = Object.fromEntries(Object.entries(d.images).filter(([k]) => used.has(k)));
      return { ...d, layers, images };
    });
    if (get().selectedId === id) set({ selectedId: null });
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

  loadDocument: (doc) => set({ doc, past: [], future: [], selectedId: null, dirty: false, step: doc.layers.length ? 'design' : 'garment' }),

  setGarment: (garment, modelFile) =>
    get().edit((d) => ({ ...d, garment, modelFile })),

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
