import { protectedIds } from '../engine/gta';
import { useEffect, useRef, useState } from 'react';
import { Viewport } from '../engine/viewport';
import { demoCoat, loadGarmentFile, textureFromImage, fitGarment, guessRotation, type Garment } from '../engine/garment';
import type { GarmentRef, StudioDocument } from '../state/types';
import { DEFAULT_FIT } from '../state/types';
import { base64ToBytes } from '../engine/project';
import { loadImage } from '../engine/sources';
import { useStudio, viewportLayer, newId } from '../state/store';
import { markCommitted } from '../engine/paint';
import { markMaskCommitted } from '../engine/mask';
import { setViewport, applyPickedColor, pickPanel, moveStickerTo, resizeStickerTo, moveUvTo, zoneChanged } from './actions';
import { gtaStatus, loadGtaBody, loadGtaGarment } from '../engine/gta';
import { isDesktop } from '../platform';
import { FreeTransform } from './FreeTransform';

/** Același obiect pentru aceeași piesă neschimbată: viewport-ul recompune textura doar când se schimbă. */
const pieceDocs = new WeakMap<object, StudioDocument>();
function pieceDocCache(p: object, d: StudioDocument) {
  const c = pieceDocs.get(p);
  if (c && c.images === d.images) return c;
  pieceDocs.set(p, d);
  return d;
}

/** Modelele încărcate, păstrate ca să nu le citim din nou la fiecare schimbare de piesă. */
const rawCache = new Map<string, Promise<Garment>>();

function rawKey(g: GarmentRef, modelFile?: StudioDocument['modelFile']) {
  return `${g.id}|${g.variant ?? ''}|${modelFile?.base64.length ?? 0}`;
}

/** Cheia unei piese: se schimbă doar când trebuie reîncărcat / reașezat modelul. */
export function pieceKey(g: GarmentRef, modelFile: StudioDocument['modelFile'] | undefined, baseTexture: string | undefined, size: number) {
  return `${rawKey(g, modelFile)}|${baseTexture?.length ?? 0}|${size}|${JSON.stringify(g.fit ?? null)}`;
}

/** Încarcă haina unei piese, cu textura originală și așezarea pe ped (pentru modelele importate). */
async function loadPiece(g: GarmentRef, modelFile?: StudioDocument['modelFile'], baseTexture?: string): Promise<Garment> {
  const k = rawKey(g, modelFile);
  let p = rawCache.get(k);
  if (!p) {
    p = g.id.startsWith('gta:') ? loadGtaGarment(g.id.slice(4), g.variant ?? 'a')
      : modelFile && g.id.startsWith('file:') ? loadGarmentFile(modelFile.name, base64ToBytes(modelFile.base64))
        : Promise.resolve(demoCoat());
    p.catch(() => rawCache.delete(k));
    rawCache.set(k, p);
    if (rawCache.size > 24) rawCache.delete(rawCache.keys().next().value!);
  }
  let out = await p;
  if (g.id.startsWith('file:')) {
    out = fitGarment(out, g.component, g.fit ?? DEFAULT_FIT);
  }
  if (baseTexture) out = { ...out, baseMap: textureFromImage(await loadImage(baseTexture)) };
  return out;
}

export function ViewportPane() {
  const host = useRef<HTMLDivElement>(null);
  const vpRef = useRef<Viewport | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const doc = useStudio((s) => s.doc);
  const sel = useStudio(viewportLayer);
  const view = useStudio((s) => s.view);
  const showBody = useStudio((s) => s.showBody);
  const showWire = useStudio((s) => s.showWire);
  const light = useStudio((s) => s.light);
  const camera = useStudio((s) => s.camera);

  useEffect(() => {
    const s = () => useStudio.getState();
    const vp = new Viewport(host.current!, {
      selectPiece: (id) => s().switchPiece(id),
      colorPicked: (hex) => applyPickedColor(hex),
      panelPicked: (id) => pickPanel(id),
      stickerMove: (id, pos, normal) => moveStickerTo(id, pos, normal),
      stickerResize: (id, size) => resizeStickerTo(id, size),
      uvMove: (id, offset) => moveUvTo(id, offset),
      uvResize: (id, scale) => s().updateLayer(id, (l) => ({ uv: { ...l.uv, scale } }), 'uvsize'),
      maskCommit: (id, dataUrl) => {
        const maskId = newId('msk');
        markMaskCommitted(id, maskId);
        s().edit((d) => ({ ...d, images: { ...d.images, [maskId]: dataUrl }, layers: d.layers.map((l) => (l.id === id ? { ...l, maskId } : l)) }));
      },
      zoneChanged: () => zoneChanged(),
      eraserNeedsLayer: () => s().showToast('Alege întâi stratul din care vrei să radiezi (din „Straturile tale”)'),
      paintCommit: (id, dataUrl) => {
        // fiecare trăsătură e un pas de undo; imaginile vechi nefolosite se curăță la ștergerea stratului
        const imgId = newId('pnt');
        markCommitted(id, imgId);
        s().edit((d) => {
          const old = d.layers.find((l) => l.id === id)?.imageId;
          const images = { ...d.images, [imgId]: dataUrl };
          const usedElsewhere = old && d.layers.some((l) => l.id !== id && l.imageId === old);
          if (old && !usedElsewhere && !s().past.some((h) => h.layers.some((l) => l.imageId === old))) delete images[old];
          return { ...d, images, layers: d.layers.map((l) => (l.id === id ? { ...l, imageId: imgId } : l)) };
        });
      },
    });
    vpRef.current = vp;
    setViewport(vp);
    return () => { setViewport(null); vp.dispose(); vpRef.current = null; };
  }, []);

  // încărcarea hainei când se schimbă modelul, textura de bază sau rezoluția
  const garmentKey = pieceKey(doc.garment, doc.modelFile, doc.baseTexture, doc.textureSize);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const vp = vpRef.current;
      if (!vp) return;
      setLoading('Se încarcă haina…');
      try {
        // model importat, încă neașezat: ghicim rotirea o singură dată și o ținem în proiect
        if (doc.garment.id.startsWith('file:') && !doc.garment.fit && doc.modelFile) {
          const raw = await loadPiece({ ...doc.garment, fit: { ...DEFAULT_FIT } }, doc.modelFile);
          const rot = guessRotation(raw);
          if (cancelled) return;
          useStudio.setState((st) => ({ doc: { ...st.doc, garment: { ...st.doc.garment, fit: { ...DEFAULT_FIT, rot } } } }));
          return;
        }
        const g = await loadPiece(doc.garment, doc.modelFile, doc.baseTexture);
        if (cancelled) return;
        vp.setGarment(g, doc.textureSize);
        useStudio.getState().setParts(g.partNames);
        useStudio.getState().setGarmentHasTex(!!g.baseMap);
        if (!isDesktop || !doc.garment.id.startsWith('demo:') || doc.layers.length) useStudio.getState().setBooted();
        setLoading(null);
      } catch (e) {
        setLoading(null);
        useStudio.getState().setBooted(); // nu rămânem blocați pe ecranul de pornire
        useStudio.getState().showToast((e as Error).message);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garmentKey]);

  // corpul real al pedului, când jocul a fost citit (bărbat / femeie după haină)
  const gender = doc.garment.gender;
  useEffect(() => {
    if (!isDesktop) return;
    let alive = true;
    (async () => {
      for (let i = 0; i < 600 && alive; i++) {
        const st = await gtaStatus();
        if (st.state === 'ready') break;
        if (st.state === 'missing' || st.state === 'error') return;
        await new Promise((r) => setTimeout(r, 1000));
      }
      if (!alive) return;
      try {
        const parts = await loadGtaBody(gender);
        if (alive) vpRef.current?.setGtaBody(parts.length ? parts : null);
      } catch { /* rămâne manechinul */ }
    })();
    return () => { alive = false; };
  }, [gender]);

  useEffect(() => { vpRef.current?.setDoc(doc, sel); }, [doc, sel]);

  // restul outfit-ului: fiecare piesă cu modelul și designul ei
  const others = doc.others;
  const activeId = doc.pieceId;
  useEffect(() => {
    let cancelled = false;
    const list = (others ?? []).filter((p) => !p.hidden);
    (async () => {
      // întâi haina la care lucrezi, apoi restul outfit-ului (nu se mai calcă pe picioare la pornire)
      for (let i = 0; i < 120 && !cancelled && !useStudio.getState().booted; i++) await new Promise((r) => setTimeout(r, 500));
      if (cancelled) return;
      const loaded = await Promise.all(list.map(async (p) => {
        try {
          const g = await loadPiece(p.garment, p.modelFile, p.baseTexture);
          // documentul piesei: aceleași imagini ca designul (stickerele importate stau în doc.images)
          const pd: StudioDocument = { ...useStudio.getState().doc, garment: p.garment, layers: p.layers, textureSize: p.textureSize, modelFile: p.modelFile, baseTexture: p.baseTexture, others: undefined };
          return { id: p.id, garment: g, garmentKey: pieceKey(p.garment, p.modelFile, p.baseTexture, p.textureSize), doc: pieceDocCache(p, pd) };
        } catch { return null; }
      }));
      if (cancelled || !vpRef.current) return;
      vpRef.current.setOthers(loaded.filter((x): x is NonNullable<typeof x> => !!x));
      // corpul de sub haine: ascundem componentele de bază înlocuite (pantaloni, pantofi, palme…)
      const worn = [doc.garment, ...list.map((p) => p.garment)].filter((g) => g.id.startsWith('gta:')).map((g) => g.component);
      vpRef.current.setHiddenBodyComponents(worn);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [others, activeId, doc.garment, doc.images]);
  useEffect(() => { vpRef.current?.setMode(view); }, [view]);
  useEffect(() => { vpRef.current?.setBody(showBody); }, [showBody]);
  useEffect(() => { vpRef.current?.setWire(showWire); }, [showWire]);
  const tool = useStudio((s) => s.tool);
  useEffect(() => { vpRef.current?.setTool(tool); }, [tool]);
  const zoneTool = useStudio((s) => s.zoneTool);
  useEffect(() => { vpRef.current?.setZoneTool(zoneTool); }, [zoneTool]);
  const symmetry = useStudio((s) => s.symmetry);
  useEffect(() => { vpRef.current?.setSymmetry(symmetry); }, [symmetry]);
  const zoneIsolate = useStudio((s) => s.zoneIsolate);
  useEffect(() => { vpRef.current?.setZoneIsolate(zoneIsolate); }, [zoneIsolate]);
  const relief = useStudio((s) => s.relief);
  useEffect(() => { vpRef.current?.setNormalStrength(relief); }, [relief]);
  const eraser = useStudio((s) => s.eraser);
  useEffect(() => { vpRef.current?.setEraser(eraser); }, [eraser]);
  useEffect(() => { vpRef.current?.setLight(light); }, [light]);
  useEffect(() => { if (camera.nonce) vpRef.current?.setCamera(camera.view); }, [camera]);

  const hint = tool === 'picker' ? 'Pipetă: click pe haină ca să iei culoarea · Esc = renunță'
    : tool === 'fill' ? 'Umplere pe panou: click pe mânecă, spate, guler… · click din nou = scoate panoul · Esc = gata'
    : sel?.kind === 'paint' ? 'Pictează cu click stânga pe haină sau pe foaia UV · trage pe lângă haină ca s-o rotești'
    : sel && sel.kind !== 'color'
    ? sel.placement === 'sticker' ? 'Trage pe haină ca să muți stratul · Ctrl + rotiță = mărime'
      : sel.placement === 'uv' ? 'Trage pe foaia UV ca să muți imaginea · Ctrl + rotiță = mărime'
        : null
    : null;

  return (
    <div className="viewport-wrap">
      <div className="viewport" ref={host} />
      {view === 'both' && <div className="split-line" />}
      <FreeTransform />
      {loading && <div className="vp-loading">{loading}</div>}
      {hint && <div className="vp-hint">{hint}</div>}
      {protectedIds.has(doc.garment.id.replace(/^gta:/, '')) && (
        <div className="vp-protected" title="Modelul e criptat de Cfx (Asset Escrow) și se poate citi doar de FiveM, pe serverele care au cumpărat mod-ul">
          Mod protejat de Cfx: aici vezi textura pe o planșă. Forma reală o vezi în joc cu „Live în joc”.
        </div>
      )}
    </div>
  );
}
