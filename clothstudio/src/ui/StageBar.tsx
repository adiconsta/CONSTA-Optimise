// Bara de jos din scenă, după ce faci:
// - lucrezi pe un strat → „Aplică” (termini cu stratul) sau „Anulează” (revii la cum era când l-ai ales);
// - ai radiera pornită → mărime, duritate, șterge / refă;
// - altfel → începe designul (Text, Imagine, Formă).
import { useEffect, useRef, useState } from 'react';
import { useStudio, viewportLayer, type ZoneToolSettings } from '../state/store';
import { addImageLayer, addShapeLayer, addTextLayer, applyTransform, cancelTransform, resetStretch, resetQuad, toggleDistort, setTransformDims, toggleTransform, transformDims } from './actions';
import { Icon } from './Icons';
import { NumberBox } from './controls';
import { forgetMask } from '../engine/mask';
import { fillZone, clearZone, invertZone, zoneSimilarParts, frameZone, saveZone, loadSavedZone, removeSavedZone } from './actions';

export function StageBar() {
  const tool = useStudio((s) => s.tool);
  const setTool = useStudio((s) => s.setTool);
  const eraser = useStudio((s) => s.eraser);
  const setEraser = useStudio((s) => s.setEraser);
  const step = useStudio((s) => s.step);
  const sel = useStudio((s) => s.doc.layers.find((l) => l.id === s.selectedId) ?? null);
  const vl = useStudio(viewportLayer);
  const symmetry = useStudio((s) => s.symmetry);
  const setSymmetry = useStudio((s) => s.setSymmetry);
  const selectedId = useStudio((s) => s.selectedId);
  const selectedGroup = useStudio((s) => s.selectedGroup);
  const groupName = useStudio((s) => (s.selectedGroup ? s.doc.groups?.[s.selectedGroup]?.name : undefined));
  const focusKey = selectedId ?? (selectedGroup ? 'g:' + selectedGroup : null);
  const changed = useStudio((s) => s.past.length);
  const transform = useStudio((s) => s.transform);

  // de unde am început cu stratul ăsta: „Anulează” se întoarce aici
  const mark = useRef<{ id: string | null; at: number }>({ id: null, at: 0 });
  useEffect(() => { mark.current = { id: focusKey, at: useStudio.getState().past.length }; }, [focusKey]);
  const dirty = !!focusKey && changed > mark.current.at;

  const apply = () => { setTool('none'); useStudio.getState().select(null); useStudio.getState().selectGroup(null); };
  const cancel = () => {
    const s = useStudio.getState;
    while (s().past.length > mark.current.at) {
      const before = s().past.length;
      s().undo();
      if (s().past.length >= before) break;
    }
    setTool('none');
    s().select(null);
    s().selectGroup(null);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.key === 'Enter' && useStudio.getState().transform) { e.preventDefault(); applyTransform(); return; }
      if (e.key === 'Enter' && (useStudio.getState().selectedId || useStudio.getState().selectedGroup)) { e.preventDefault(); apply(); }
      if (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const s = useStudio.getState();
        s.setTool(s.tool === 'erase' ? 'none' : 'erase');
      }
      if (e.key.toLowerCase() === 'z' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const s = useStudio.getState();
        s.setTool(s.tool === 'zone' ? 'none' : 'zone');
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (tool === 'zone') return <ZoneBar />;
  if (transform) return <TransformBar />;

  if (tool === 'erase') {
    return (
      <div className="stagebar erase">
        <span className="sb-label"><Icon name="eraser" size={15} /> Radieră pe <b>{vl ? vl.name : '— alege un strat'}</b></span>
        <div className="sb-seg">
          <button className={!eraser.restore ? 'on' : ''} onClick={() => setEraser({ restore: false })} title="Ascunde stratul unde treci">Șterge</button>
          <button className={eraser.restore ? 'on' : ''} onClick={() => setEraser({ restore: true })} title="Readuce ce ai șters">Refă</button>
        </div>
        <label className="sb-slider">Mărime
          <input type="range" min={0.5} max={20} step={0.5} value={eraser.size} onChange={(e) => setEraser({ size: Number(e.target.value) })} style={{ ['--p' as string]: `${((eraser.size - 0.5) / 19.5) * 100}%` }} />
          <NumberBox value={eraser.size} min={0.5} max={20} step={0.5} onChange={(size) => setEraser({ size })} />
        </label>
        <label className="sb-slider">Duritate
          <input type="range" min={0} max={1} step={0.05} value={eraser.hardness} onChange={(e) => setEraser({ hardness: Number(e.target.value) })} style={{ ['--p' as string]: `${eraser.hardness * 100}%` }} />
          <NumberBox value={eraser.hardness} min={0} max={1} step={0.05} scale={100} suffix="%" onChange={(hardness) => setEraser({ hardness })} />
        </label>
        <label className="sb-check" title="Radiezi pe o parte și se radiază și pe cealaltă (pe haina 3D)"><input type="checkbox" checked={symmetry} onChange={(e) => setSymmetry(e.target.checked)} /> simetrie</label>
        {vl?.maskId && <button className="sb-link" onClick={() => { forgetMask(vl.id); useStudio.getState().updateLayer(vl.id, { maskId: undefined }); }}>Resetează</button>}
        <button className="sb-done" onClick={() => setTool('none')}><Icon name="check" size={14} /> Gata</button>
      </div>
    );
  }

  if ((sel || groupName) && step === 'design') {
    return (
      <div className="stagebar apply">
        <span className="sb-label">Editezi {sel ? <b>{sel.name}</b> : <>grupul <b>{groupName}</b></>}{dirty ? <i> · modificat</i> : null}</span>
        {sel && sel.kind !== 'color' && sel.kind !== 'paint' && sel.placement !== 'whole' && (
          <button className="sb-link" onClick={toggleTransform} title="Mânere pe colțuri: mărești, lățești, rotești (Ctrl+T)"><Icon name="transform" size={14} /> Transformă</button>
        )}
        <button className="sb-cancel" onClick={cancel} disabled={!dirty} title="Revii la cum era stratul când l-ai ales">Anulează</button>
        <button className="sb-done" onClick={apply} title="Termini cu stratul (Enter)"><Icon name="check" size={14} /> Aplică</button>
      </div>
    );
  }

  return (
    <div className="quickbar">
      <span>Începe designul:</span>
      <button onClick={addTextLayer}><Icon name="text" size={15} /> TEXT</button>
      <button onClick={addImageLayer}><Icon name="image" size={15} /> IMAGINE</button>
      <button onClick={() => addShapeLayer('star')}><Icon name="shape" size={15} /> FORMĂ</button>
    </div>
  );
}

const ZMODES: { v: ZoneToolSettings['mode']; label: string; icon: string; tip: string }[] = [
  { v: 'part', label: 'Parte', icon: 'hanger', tip: 'Click = o parte întreagă a hainei (panou, steag, cartușieră)' },
  { v: 'face', label: 'Pătrat', icon: 'grid', tip: 'Click = un pătrat din plasa hainei (ținut apăsat și tras = mai multe)' },
  { v: 'wand', label: 'Baghetă', icon: 'wand', tip: 'Click = tot ce are culoarea asemănătoare (în aceeași parte sau pe toată haina)' },
  { v: 'brush', label: 'Pensulă', icon: 'brush', tip: 'Pictezi zona cu mâna (Alt = scazi)' },
  { v: 'rect', label: 'Dreptunghi', icon: 'shape', tip: 'Tragi un dreptunghi pe foaia UV' },
];

/** Unealta Zonă: cum alegi (parte, baghetă, pensulă, dreptunghi), cum combini (nouă, adaugă, scade) și ce faci cu ea. */
function ZoneBar() {
  const zt = useStudio((s) => s.zoneTool);
  const set = useStudio((s) => s.setZoneTool);
  const zone = useStudio((s) => s.zone);
  const symmetry = useStudio((s) => s.symmetry);
  const setSymmetry = useStudio((s) => s.setSymmetry);
  const setTool = useStudio((s) => s.setTool);
  return (
    <div className="stagebar zone wide">
      <div className="sb-seg" title="Cum alegi zona">
        {ZMODES.map((m) => (
          <button key={m.v} className={zt.mode === m.v ? 'on' : ''} onClick={() => set({ mode: m.v })} title={m.tip}>
            <Icon name={m.icon} size={13} /> {m.label}
          </button>
        ))}
      </div>
      <div className="sb-seg small" title="Shift = adaugă, Alt = scade, oricare ar fi alegerea de aici">
        {(['new', 'add', 'sub'] as const).map((o) => (
          <button key={o} className={zt.op === o ? 'on' : ''} onClick={() => set({ op: o })}>{o === 'new' ? 'Nouă' : o === 'add' ? '+ Adaugă' : '− Scade'}</button>
        ))}
      </div>
      {zt.mode === 'wand' && (
        <>
          <label className="sb-slider">Toleranță
            <NumberBox value={zt.tolerance} min={0} max={100} step={1} onChange={(tolerance) => set({ tolerance })} />
          </label>
          <label className="sb-check"><input type="checkbox" checked={zt.whole} onChange={(e) => set({ whole: e.target.checked })} /> pe toată haina</label>
        </>
      )}
      {zt.mode === 'face' && (
        <label className="sb-check" title="Bifat: un pătrat întreg (2 triunghiuri). Nebifat: un singur triunghi"><input type="checkbox" checked={zt.quad} onChange={(e) => set({ quad: e.target.checked })} /> pătrat întreg</label>
      )}
      {zt.mode === 'brush' && (
        <>
          <label className="sb-slider">Mărime
            <NumberBox value={zt.size} min={0.3} max={20} step={0.1} onChange={(size) => set({ size })} />
          </label>
          <label className="sb-check" title="Pictezi pe o parte și se pune și pe cealaltă (doar pe haina 3D)"><input type="checkbox" checked={symmetry} onChange={(e) => setSymmetry(e.target.checked)} /> simetrie</label>
        </>
      )}
      <span className="sb-sep" />
      <span className="sb-label">{zone ? <>Zonă: <b>{zone.parts ? `${zone.parts} ${zone.parts === 1 ? 'parte' : 'părți'}` : 'aleasă'}</b></> : 'Alege pe haină'}</span>
      {zone && (
        <>
          <button className="sb-link" onClick={zoneSimilarParts} title="Adaugă părțile care seamănă cu cele alese (de ex. toate cartușierele)">+ la fel</button>
          <button className="sb-link" onClick={invertZone} title="Tot ce nu e în zonă devine zona">Inversează</button>
          <button className="sb-link" onClick={() => clearZone()}>Golește</button>
          <FillButton />
        </>
      )}
      <button className="sb-done" onClick={() => setTool('none')} disabled={!zone}><Icon name="check" size={14} /> Lucrez aici</button>
    </div>
  );
}

/** Cât timp lucrezi pe o zonă: o etichetă sus în scenă, ca să știi că straturile noi merg doar acolo. */
export function ZoneChip() {
  const zone = useStudio((s) => s.zone);
  const tool = useStudio((s) => s.tool);
  const setTool = useStudio((s) => s.setTool);
  const isolate = useStudio((s) => s.zoneIsolate);
  const setIsolate = useStudio((s) => s.setZoneIsolate);
  const saved = useStudio((s) => s.doc.pieceZones ?? []);
  const [naming, setNaming] = useState<string | null>(null);
  const [list, setList] = useState(false);
  if (tool === 'zone' || (!zone && !saved.length)) return null;
  if (!zone) {
    // fără zonă activă, dar cu zone salvate pe haina asta: le poți alege direct
    return (
      <div className="zone-chip quiet">
        <Icon name="target" size={14} />
        <span>Zone salvate:</span>
        {saved.slice(0, 5).map((z) => <button key={z.id} onClick={() => loadSavedZone(z.maskId)}>{z.name}</button>)}
      </div>
    );
  }
  return (
    <div className="zone-chip">
      <Icon name="target" size={14} />
      <span>Lucrezi pe zonă{zone.parts ? <> · <b>{zone.parts} {zone.parts === 1 ? 'parte' : 'părți'}</b></> : null}</span>
      <button onClick={frameZone} title="Camera și foaia UV se apropie de zonă">Apropie</button>
      <button className={isolate ? 'on' : ''} onClick={() => setIsolate(!isolate)} title="Restul hainei aproape dispare">Doar zona</button>
      {naming === null
        ? <button onClick={() => setNaming('')} title="Păstrezi zona pe haina asta, ca s-o alegi din nou dintr-un click">Salvează</button>
        : <input className="zc-name" autoFocus placeholder="Nume (ex. Steag)" value={naming} maxLength={30}
            onChange={(e) => setNaming(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { saveZone(naming); setNaming(null); } if (e.key === 'Escape') setNaming(null); }}
            onBlur={() => setNaming(null)} />}
      {saved.length > 0 && (
        <span className="zc-saved">
          <button onClick={() => setList(!list)}>Salvate ({saved.length}) ▾</button>
          {list && (
            <div className="zc-list" onMouseLeave={() => setList(false)}>
              {saved.map((z) => (
                <div key={z.id}>
                  <button onClick={() => { loadSavedZone(z.maskId); setList(false); }}>{z.name}</button>
                  <button className="x" title="Șterge zona salvată" onClick={() => removeSavedZone(z.id)}>×</button>
                </div>
              ))}
            </div>
          )}
        </span>
      )}
      <FillButton />
      <button onClick={() => setTool('zone')}>Schimbă</button>
      <button onClick={() => clearZone()}>Ieși</button>
    </div>
  );
}

/** „Umple”: culoarea aleasă intră ca strat nou, doar pe zonă. */
function FillButton() {
  const palette = useStudio((s) => s.palette);
  const [color, setColor] = useState(palette[0] ?? '#c8a15a');
  return (
    <span className="fill-btn" title="Umple zona cu culoarea aleasă (strat nou, doar pe zonă)">
      <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
      <button onClick={() => fillZone(color)}><Icon name="bucket" size={13} /> Umple</button>
    </span>
  );
}

/** Bara de sus de la Ctrl+T: lățime, înălțime, rotire scrise cu cifre; Aplică / Anulează. */
function TransformBar() {
  const t = useStudio((s) => s.transform)!;
  const l = useStudio((s) => s.doc.layers.find((x) => x.id === s.transform?.id) ?? null);
  const [keep, setKeep] = useState(true);
  if (!l) return null;
  const d = transformDims(l);
  const rot = l.placement === 'sticker' ? l.sticker.rotation : l.uv.rotation;
  const stretched = Math.abs((l.placement === 'sticker' ? l.sticker.stretch : l.uv.stretch) ?? 1) !== 1;
  const flip = l.placement === 'sticker' ? l.sticker.flip : l.uv.flip;
  const max = d.unit === 'cm' ? 150 : 400;
  const set = (patch: { rotation?: number; flip?: boolean }) => useStudio.getState().updateLayer(t.id, (x) => (x.placement === 'sticker' ? { sticker: { ...x.sticker, ...patch } } : { uv: { ...x.uv, ...patch } }));
  return (
    <div className="stagebar transform">
      <span className="sb-label"><Icon name="transform" size={15} /> Transformare liberă</span>
      <label className="sb-num">L <NumberBox value={d.w} min={d.unit === 'cm' ? 1 : 1} max={max} step={0.5} suffix={d.unit} onChange={(v) => setTransformDims(t.id, 'w', v, keep)} /></label>
      <button className={`sb-chain ${keep ? 'on' : ''}`} onClick={() => setKeep(!keep)} title={keep ? 'Proporții legate: schimbi una, se schimbă și cealaltă' : 'Proporții libere: lățimea și înălțimea separat'}>
        <Icon name={keep ? 'link' : 'unlink'} size={14} />
      </button>
      <label className="sb-num">Î <NumberBox value={d.h} min={1} max={max * 4} step={0.5} suffix={d.unit} onChange={(v) => setTransformDims(t.id, 'h', v, keep)} /></label>
      <label className="sb-num"><Icon name="rotate" size={13} /> <NumberBox value={rot} min={-180} max={180} step={1} suffix="°" onChange={(v) => set({ rotation: v })} /></label>
      <button className={`sb-link ${flip ? 'on' : ''}`} onClick={() => set({ flip: !flip })} title="Oglindește stânga ↔ dreapta">⇋ Oglindă</button>
      <button className={`sb-chip ${t.distort ? 'on' : ''}`} onClick={toggleDistort} title="Muți fiecare colț separat: imaginea se întinde după el, ca să umple un panou (sau ține Ctrl apăsat când tragi de un colț)">
        <Icon name="distort" size={14} /> Colțuri libere
      </button>
      {!!l.quad && <button className="sb-link" onClick={() => resetQuad(t.id)} title="Colțurile înapoi în dreptunghi">Îndreaptă colțurile</button>}
      {stretched && <button className="sb-link" onClick={() => resetStretch(t.id)} title="Readuce proporțiile imaginii">Proporții originale</button>}
      <span className="sb-tip">{t.distort
        ? 'Tragi un colț și doar el se mută; marginea mută cele două colțuri ale ei · lângă colț = rotești'
        : 'Colț / margine = întinzi spre acolo, partea opusă stă pe loc · Alt = din centru · Shift = liber · Ctrl + colț = doar colțul ăla · lângă colț = rotești'}</span>
      <button className="sb-cancel" onClick={cancelTransform} title="Revii la cum era la Ctrl+T (Esc)">Anulează</button>
      <button className="sb-done" onClick={applyTransform} title="Păstrezi transformarea (Enter)"><Icon name="check" size={14} /> Aplică</button>
    </div>
  );
}
