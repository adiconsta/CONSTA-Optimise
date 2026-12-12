import { useEffect, useRef, useState } from 'react';
import { Viewport } from '../engine/viewport';
import { demoCoat, loadGarmentFile, textureFromImage, type Garment } from '../engine/garment';
import { base64ToBytes } from '../engine/project';
import { loadImage } from '../engine/sources';
import { useStudio, selectedLayer, newId } from '../state/store';
import { markCommitted } from '../engine/paint';
import { setViewport } from './actions';
import { gtaStatus, loadGtaBody, loadGtaGarment } from '../engine/gta';
import { isDesktop } from '../platform';

export function ViewportPane() {
  const host = useRef<HTMLDivElement>(null);
  const vpRef = useRef<Viewport | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const doc = useStudio((s) => s.doc);
  const sel = useStudio(selectedLayer);
  const view = useStudio((s) => s.view);
  const showBody = useStudio((s) => s.showBody);
  const showWire = useStudio((s) => s.showWire);
  const light = useStudio((s) => s.light);
  const camera = useStudio((s) => s.camera);

  useEffect(() => {
    const s = () => useStudio.getState();
    const vp = new Viewport(host.current!, {
      stickerMove: (id, pos, normal) => s().updateLayer(id, (l) => ({ sticker: { ...l.sticker, pos, normal } }), 'drag'),
      stickerResize: (id, size) => s().updateLayer(id, (l) => ({ sticker: { ...l.sticker, size } }), 'size'),
      uvMove: (id, offset) => s().updateLayer(id, (l) => ({ uv: { ...l.uv, offset } }), 'uvdrag'),
      uvResize: (id, scale) => s().updateLayer(id, (l) => ({ uv: { ...l.uv, scale } }), 'uvsize'),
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
  const garmentKey = `${doc.garment.id}|${doc.garment.variant ?? ''}|${doc.modelFile?.base64.length ?? 0}|${doc.baseTexture?.length ?? 0}|${doc.textureSize}`;
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const vp = vpRef.current;
      if (!vp) return;
      setLoading('Se încarcă haina…');
      try {
        let g: Garment;
        if (doc.garment.id.startsWith('gta:')) g = await loadGtaGarment(doc.garment.id.slice(4), doc.garment.variant ?? 'a');
        else if (doc.modelFile && doc.garment.id.startsWith('file:')) g = await loadGarmentFile(doc.modelFile.name, base64ToBytes(doc.modelFile.base64));
        else g = demoCoat();
        if (doc.baseTexture) g.baseMap = textureFromImage(await loadImage(doc.baseTexture));
        if (cancelled) return;
        vp.setGarment(g, doc.textureSize);
        vp.setHiddenBodyComponent(doc.garment.id.startsWith('gta:') ? doc.garment.component : null);
        useStudio.getState().setParts(g.partNames);
        setLoading(null);
      } catch (e) {
        setLoading(null);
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
  useEffect(() => { vpRef.current?.setMode(view); }, [view]);
  useEffect(() => { vpRef.current?.setBody(showBody); }, [showBody]);
  useEffect(() => { vpRef.current?.setWire(showWire); }, [showWire]);
  useEffect(() => { vpRef.current?.setLight(light); }, [light]);
  useEffect(() => { if (camera.nonce) vpRef.current?.setCamera(camera.view); }, [camera]);

  const hint = sel?.kind === 'paint' ? 'Pictează cu click stânga pe haină sau pe foaia UV · trage pe lângă haină ca s-o rotești'
    : sel && sel.kind !== 'color'
    ? sel.placement === 'sticker' ? 'Trage pe haină ca să muți stratul · Ctrl + rotiță = mărime'
      : sel.placement === 'uv' ? 'Trage pe foaia UV ca să muți imaginea · Ctrl + rotiță = mărime'
        : null
    : null;

  return (
    <div className="viewport-wrap">
      <div className="viewport" ref={host} />
      {view === 'both' && <div className="split-line" />}
      {loading && <div className="vp-loading">{loading}</div>}
      {hint && <div className="vp-hint">{hint}</div>}
    </div>
  );
}
