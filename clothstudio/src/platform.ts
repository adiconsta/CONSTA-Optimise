// Accesul la disc. În CONSTA Optimise editorul rulează într-un WebView2 și vorbește cu aplicația prin mesaje JSON;
// în browser (doar pentru teste) salvarea merge prin descărcări și localStorage.

export interface FileFilter { name: string; extensions: string[] }
export interface OpenedFile { path: string; name: string; data: Uint8Array }
export interface OutFile { path: string; data: Uint8Array | string }

interface WebViewBridge {
  postMessage(msg: unknown): void;
  addEventListener(type: 'message', fn: (e: { data: any }) => void): void;
}

declare global {
  interface Window { chrome?: { webview?: WebViewBridge } }
}

const webview = window.chrome?.webview;
/** true când rulăm în CONSTA Optimise */
export const isDesktop = !!webview;
/** API-ul local pentru hainele din GTA V (răspunde doar în aplicație) */
export const GTA_API = 'https://gta.consta';

// ---------- apeluri către aplicație ----------
let seq = 0;
const pending = new Map<number, { resolve(v: any): void; reject(e: Error): void }>();
webview?.addEventListener('message', (e) => {
  const m = e.data;
  const p = m && pending.get(m.id);
  if (!p) return;
  pending.delete(m.id);
  if (m.error) p.reject(new Error(m.error));
  else p.resolve(m.result);
});
/** Apel direct către aplicație (doar în CONSTA Optimise). */
export function callHost<T>(method: string, args: Record<string, unknown> = {}): Promise<T | null> {
  return webview ? call<T>(method, args) : Promise.resolve(null);
}

function call<T>(method: string, args: Record<string, unknown> = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    webview!.postMessage({ id, method, args });
  });
}

function toB64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64: string) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function download(name: string, data: Uint8Array | string) {
  const blob = new Blob([data as BlobPart], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function saveFile(defaultPath: string, data: Uint8Array, filters: FileFilter[]): Promise<string | null> {
  if (webview) return call('saveFile', { defaultPath, filters, data: toB64(data) });
  download(defaultPath, data);
  return defaultPath;
}

export async function openFile(filters: FileFilter[]): Promise<OpenedFile | null> {
  if (webview) {
    const r = await call<{ path: string; name: string; data: string } | null>('openFile', { filters });
    return r ? { path: r.path, name: r.name, data: fromB64(r.data) } : null;
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = filters.flatMap((f) => f.extensions.map((e) => '.' + e)).join(',');
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      resolve({ path: f.name, name: f.name, data: new Uint8Array(await f.arrayBuffer()) });
    };
    input.click();
  });
}

/** Exportă mai multe fișiere: în aplicație într-un folder ales, în browser ca descărcări separate. */
export async function exportFiles(files: OutFile[]): Promise<string | null> {
  if (webview) {
    return call('exportFiles', {
      files: files.map((f) => (typeof f.data === 'string' ? { path: f.path, text: f.data } : { path: f.path, data: toB64(f.data) })),
    });
  }
  for (const f of files) download(f.path.replace(/[\\/]/g, '_'), f.data);
  return 'descărcări';
}

const LS_KEY = 'cstudio-autosave';
export async function autosaveWrite(text: string) {
  if (webview) return call('autosaveWrite', { text });
  try { localStorage.setItem(LS_KEY, JSON.stringify({ text, mtime: Date.now() })); } catch { /* plin */ }
  return true;
}
export async function autosaveRead(): Promise<{ text: string; mtime: number } | null> {
  if (webview) return call('autosaveRead');
  try {
    const v = localStorage.getItem(LS_KEY);
    return v ? JSON.parse(v) : null;
  } catch { return null; }
}
export async function autosaveClear() {
  if (webview) return call('autosaveClear');
  localStorage.removeItem(LS_KEY);
  return true;
}

/* ---------- Salvări: proiectele salvate pe PC de CONSTA Optimise (Documente › CONSTA Cloth Studio › Salvări) ---------- */
export interface SaveEntry { id: string; size: number; mtime: number; meta?: { name?: string; pieces?: string[]; cover?: string } | null }
export interface SavePreview { name: string; pieces: string[]; frames: string[]; savedAt: number; /** cu ce corp s-au făcut imaginile: pedul real din GTA sau manechinul */ ped?: 'gta' | 'simplu' }

const SAVES_KEY = 'cstudio-saves';
type LocalSave = { id: string; text: string; preview: SavePreview; mtime: number; versions?: { ver: string; text: string; cover?: string; name?: string; mtime: number }[] };
export interface SaveVersion { ver: string; size: number; mtime: number; cover?: string | null; name?: string | null }
const localSaves = (): LocalSave[] => { try { return JSON.parse(localStorage.getItem(SAVES_KEY) ?? '[]'); } catch { return []; } };
const storeLocal = (l: LocalSave[]) => { try { localStorage.setItem(SAVES_KEY, JSON.stringify(l)); } catch { /* plin */ } };

export const saves = {
  async list(): Promise<SaveEntry[]> {
    if (webview) return (await call<SaveEntry[]>('savesList')) ?? [];
    return localSaves().sort((a, b) => b.mtime - a.mtime).map((x) => ({ id: x.id, size: x.text.length, mtime: x.mtime, meta: { name: x.preview.name, pieces: x.preview.pieces, cover: x.preview.frames[0] } }));
  },
  async write(id: string, text: string, preview: SavePreview): Promise<string> {
    if (webview) return (await call<{ id: string }>('savesWrite', { id, text, preview })).id;
    const all = localSaves();
    const old = all.find((x) => x.id === id);
    const versions = old ? [{ ver: String(old.mtime), text: old.text, cover: old.preview.frames[0], name: old.preview.name, mtime: old.mtime }, ...(old.versions ?? [])].slice(0, 30) : [];
    storeLocal([...all.filter((x) => x.id !== id), { id, text, preview, mtime: Date.now(), versions }]);
    return id;
  },
  /** Înlocuiește doar imaginile de previzualizare (fără o versiune nouă în istoric). */
  async writePreview(id: string, preview: SavePreview): Promise<void> {
    if (webview) { await call('savesPreviewWrite', { id, preview }); return; }
    storeLocal(localSaves().map((x) => (x.id === id ? { ...x, preview } : x)));
  },
  async read(id: string): Promise<string> {
    if (webview) return (await call<{ text: string }>('savesRead', { id })).text;
    const x = localSaves().find((s) => s.id === id);
    if (!x) throw new Error('Salvarea nu mai există');
    return x.text;
  },
  async preview(id: string): Promise<SavePreview | null> {
    if (webview) return call<SavePreview | null>('savesPreview', { id });
    return localSaves().find((s) => s.id === id)?.preview ?? null;
  },
  async versions(id: string): Promise<SaveVersion[]> {
    if (webview) return (await call<SaveVersion[]>('savesVersions', { id })) ?? [];
    return (localSaves().find((x) => x.id === id)?.versions ?? []).map((v) => ({ ver: v.ver, size: v.text.length, mtime: v.mtime, cover: v.cover, name: v.name }));
  },
  async readVersion(id: string, ver: string): Promise<string> {
    if (webview) return (await call<{ text: string }>('savesReadVersion', { id, ver })).text;
    const v = localSaves().find((x) => x.id === id)?.versions?.find((q) => q.ver === ver);
    if (!v) throw new Error('Versiunea nu mai există');
    return v.text;
  },
  async remove(id: string) {
    if (webview) { await call('savesDelete', { id }); return; }
    storeLocal(localSaves().filter((x) => x.id !== id));
  },
  async openFolder() { if (webview) await call('savesFolder'); },
  inApp: () => !!webview,
};
