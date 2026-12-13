import { useEffect, useState } from 'react';
import { useStudio } from '../state/store';
import type { Layer } from '../state/types';
import { STICKERS } from './stickers';
import { Icon, type IconName } from './Icons';
import { Section, ColorField, Swatches } from './controls';
import { addPanelBorder, addGraphic, addImageLayer, addTextLayer, setBaseColor, addSticker, addPatternLayer, addPaintLayer } from './actions';
import { LayerEditor } from './LayerEditor';
import { LayerMenu } from './LayerMenu';
import { PATTERNS } from '../engine/patterns';
import { Thumb } from './Thumb';
import { GRAPHICS, GRAPHIC_GROUPS, type GraphicInfo } from './graphics';

const KIND_ICON: Record<Layer['kind'], IconName> = { color: 'palette', image: 'image', text: 'text', shape: 'shape', pattern: 'grid', paint: 'brush' };


/** Ce secțiuni din bibliotecă ai lăsat deschise (se ține minte între deschideri). */
const LIB_KEY = 'cstudio-lib-open';
type LibKey = 'premium' | 'color' | 'add';
const loadLib = (): Record<LibKey, boolean> => {
  try { return { premium: false, color: false, add: true, ...JSON.parse(localStorage.getItem(LIB_KEY) ?? '{}') }; } catch { return { premium: false, color: false, add: true }; }
};

/**
 * Panoul „smart”: când lucrezi pe un strat, setările lui sunt sus și biblioteca (țesături, culoare, grafice) se strânge.
 * Când nu ai niciun strat selectat, biblioteca revine cum ai lăsat-o.
 */
function useLibrary(selectedId: string | null) {
  const [saved, setSaved] = useState(loadLib);
  const [temp, setTemp] = useState<Partial<Record<LibKey, boolean>>>({});
  useEffect(() => { setTemp({}); }, [selectedId]);
  const isOpen = (k: LibKey) => (selectedId ? temp[k] ?? false : saved[k]);
  const toggle = (k: LibKey) => {
    if (selectedId) { setTemp((t) => ({ ...t, [k]: !isOpen(k) })); return; }
    const next = { ...saved, [k]: !saved[k] };
    setSaved(next);
    try { localStorage.setItem(LIB_KEY, JSON.stringify(next)); } catch { /* fără stocare */ }
  };
  return { isOpen, toggle };
}

export function DesignPanel() {
  const [gGroup, setGGroup] = useState<GraphicInfo['group']>('bse');
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const layers = useStudio((s) => s.doc.layers);
  const selectedId = useStudio((s) => s.selectedId);
  const select = useStudio((s) => s.select);
  const updateLayer = useStudio((s) => s.updateLayer);
  const moveLayer = useStudio((s) => s.moveLayer);
  const removeLayer = useStudio((s) => s.removeLayer);
  const base = layers[0]?.kind === 'color' && layers[0].parts === null ? layers[0] : null;
  const selected = layers.find((l) => l.id === selectedId) ?? null;
  const lib = useLibrary(selected?.id ?? null);

  return (
    <div className="panel-scroll">
      <div className="step-title"><small>2 / 3</small><h2>Design</h2></div>

      <Section icon="layers" title="Straturile tale" subtitle={`${layers.length} ${layers.length === 1 ? 'strat' : 'straturi'}`} defaultOpen>
        {!layers.length && <p className="empty">Încă nu ai straturi. Pornește de la un kit sau adaugă text, grafică ori un model. Click dreapta pe un strat pentru mai multe opțiuni.</p>}
        <ul className="layer-list">
          {[...layers].reverse().map((l) => (
            <li key={l.id} className={`${l.id === selectedId ? 'on' : ''} ${l.visible ? '' : 'hidden'}`} onClick={() => select(l.id)} onContextMenu={(e) => { e.preventDefault(); select(l.id); setMenu({ id: l.id, x: e.clientX, y: e.clientY }); }}>
              <span className="layer-kind" style={l.kind === 'color' ? { background: l.color } : undefined}>
                {l.kind !== 'color' && <Icon name={KIND_ICON[l.kind]} size={14} />}
              </span>
              <span className="layer-name">{l.locked && <Icon name="lock" size={11} />} {l.name}</span>
              <span className="layer-tools" onClick={(e) => e.stopPropagation()}>
                <button title="Mai sus" onClick={() => moveLayer(l.id, 1)}><Icon name="up" size={13} /></button>
                <button title="Mai jos" onClick={() => moveLayer(l.id, -1)}><Icon name="down" size={13} /></button>
                <button title={l.visible ? 'Ascunde' : 'Arată'} onClick={() => updateLayer(l.id, { visible: !l.visible })}>
                  <Icon name={l.visible ? 'eye' : 'eyeOff'} size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      {selected && <LayerEditor key={selected.id} layer={selected} />}
      {menu && <LayerMenu id={menu.id} x={menu.x} y={menu.y} onClose={() => setMenu(null)} />}

      {selected && <div className="lib-divider"><span>Bibliotecă</span><small>se deschide la nevoie, ca să nu te încurce cât lucrezi pe strat</small></div>}

      <Section icon="crown" title="Țesături premium" subtitle="Regal, marmură aurie, damasc, monogram, croco…" open={lib.isOpen('premium')} onToggle={() => lib.toggle('premium')}>
        <div className="premium-grid">
          {PATTERNS.filter((p) => p.premium).map((p) => (
            <button key={p.type} onClick={() => addPatternLayer(p.type)} title={p.label}>
              <Thumb kind="pattern" type={p.type} />
              <span>{p.label}</span>
            </button>
          ))}
        </div>
        <p className="help">Se pun pe toată haina și se repetă fără cusătură. Din stratul selectat schimbi culorile (de ex. auriu → argintiu), mărimea și varianta.</p>
      </Section>

      <Section icon="palette" title="Culoare" subtitle={base ? base.color.toUpperCase() : 'Culoarea originală'} open={lib.isOpen('color')} onToggle={() => lib.toggle('color')}>
        <ColorField value={base?.color ?? '#1b1e24'} onChange={setBaseColor} />
        <Swatches value={base?.color ?? ''} onChange={setBaseColor} />
        {base && <button className="link" onClick={() => removeLayer(base.id)}>Înapoi la culoarea originală</button>}
      </Section>

      <Section icon="plus" title="Adaugă deasupra" subtitle="Text · Imagine · Grafică BSE · Stickere · Modele" open={lib.isOpen('add')} onToggle={() => lib.toggle('add')}>
        <div className="add-grid">
          <button onClick={addTextLayer}><Icon name="text" size={20} /><span>Text</span></button>
          <button onClick={addImageLayer}><Icon name="image" size={20} /><span>Imagine</span></button>
          <button onClick={addPaintLayer}><Icon name="brush" size={20} /><span>Pensulă</span></button>
          <button onClick={() => addPatternLayer('camo')}><Icon name="grid" size={20} /><span>Model</span></button>
          <button onClick={() => addPanelBorder()} title="Bordură cusută pe marginea fiecărui panou"><Icon name="shape" size={20} /><span>Chenar</span></button>
        </div>
        <div className="field-label">Stickere</div>
        <div className="sticker-grid">
          {STICKERS.map((s) => (
            <button key={s.type} onClick={() => addSticker(s.type)} title={s.label}>
              <Thumb kind="shape" type={s.type} />
            </button>
          ))}
        </div>
        <div className="field-label">Grafică</div>
        <div className="chips small">
          {GRAPHIC_GROUPS.map((g) => <button key={g.key} className={gGroup === g.key ? 'on' : ''} onClick={() => setGGroup(g.key)}>{g.label}</button>)}
        </div>
        <div className={gGroup === 'bse' ? 'full-grid' : 'sticker-grid'}>
          {GRAPHICS.filter((g) => g.group === gGroup).map((g) => (
            <button key={g.src} onClick={() => addGraphic(g.src, g.label, undefined, g.full, g.tile)} title={g.label} className={`gfx ${g.full ? 'full' : ''}`}>
              <img src={g.src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
        {gGroup !== 'misc' && gGroup !== 'bse' && <small className="credit">Embleme: game-icons.net (CC BY 3.0)</small>}
        <div className="field-label">Modele pe toată haina</div>
        <div className="pattern-grid">
          {PATTERNS.filter((p) => !p.premium).map((p) => (
            <button key={p.type} onClick={() => addPatternLayer(p.type)} title={p.label}>
              <Thumb kind="pattern" type={p.type} />
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      </Section>


    </div>
  );
}
