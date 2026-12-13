// Bara de jos din scenă, după ce faci:
// - lucrezi pe un strat → „Aplică” (termini cu stratul) sau „Anulează” (revii la cum era când l-ai ales);
// - ai radiera pornită → mărime, duritate, șterge / refă;
// - altfel → începe designul (Text, Imagine, Formă).
import { useEffect, useRef } from 'react';
import { useStudio, viewportLayer } from '../state/store';
import { addImageLayer, addShapeLayer, addTextLayer } from './actions';
import { Icon } from './Icons';
import { NumberBox } from './controls';
import { forgetMask } from '../engine/mask';
import { clearZone } from './actions';

export function StageBar() {
  const tool = useStudio((s) => s.tool);
  const setTool = useStudio((s) => s.setTool);
  const eraser = useStudio((s) => s.eraser);
  const setEraser = useStudio((s) => s.setEraser);
  const step = useStudio((s) => s.step);
  const sel = useStudio((s) => s.doc.layers.find((l) => l.id === s.selectedId) ?? null);
  const vl = useStudio(viewportLayer);
  const selectedId = useStudio((s) => s.selectedId);
  const selectedGroup = useStudio((s) => s.selectedGroup);
  const groupName = useStudio((s) => (s.selectedGroup ? s.doc.groups?.[s.selectedGroup]?.name : undefined));
  const focusKey = selectedId ?? (selectedGroup ? 'g:' + selectedGroup : null);
  const changed = useStudio((s) => s.past.length);
  const zone = useStudio((s) => s.zone);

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

  if (tool === 'zone') {
    return (
      <div className="stagebar zone">
        <span className="sb-label"><Icon name="target" size={15} />
          {zone.length ? <>Zonă: <b>{zone.length} {zone.length === 1 ? 'parte' : 'părți'}</b></> : <>Dă click pe o parte a hainei</>}
          <i className="sb-hint">Shift + click = încă una</i>
        </span>
        {zone.length > 0 && <button className="sb-link" onClick={() => clearZone()}>Ieși din zonă</button>}
        <button className="sb-done" onClick={() => setTool('none')} disabled={!zone.length}><Icon name="check" size={14} /> Lucrez aici</button>
      </div>
    );
  }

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
        {vl?.maskId && <button className="sb-link" onClick={() => { forgetMask(vl.id); useStudio.getState().updateLayer(vl.id, { maskId: undefined }); }}>Resetează</button>}
        <button className="sb-done" onClick={() => setTool('none')}><Icon name="check" size={14} /> Gata</button>
      </div>
    );
  }

  if ((sel || groupName) && step === 'design') {
    return (
      <div className="stagebar apply">
        <span className="sb-label">Editezi {sel ? <b>{sel.name}</b> : <>grupul <b>{groupName}</b></>}{dirty ? <i> · modificat</i> : null}</span>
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

/** Cât timp lucrezi pe o zonă: o etichetă sus în scenă, ca să știi că straturile noi merg doar acolo. */
export function ZoneChip() {
  const zone = useStudio((s) => s.zone);
  const tool = useStudio((s) => s.tool);
  const setTool = useStudio((s) => s.setTool);
  if (!zone.length || tool === 'zone') return null;
  return (
    <div className="zone-chip">
      <Icon name="target" size={14} />
      <span>Lucrezi doar pe <b>{zone.length} {zone.length === 1 ? 'parte' : 'părți'}</b> · straturile noi se pun doar aici</span>
      <button onClick={() => setTool('zone')}>Schimbă</button>
      <button onClick={() => clearZone()}>Ieși</button>
    </div>
  );
}
