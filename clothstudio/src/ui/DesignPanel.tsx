import { useStudio } from '../state/store';
import type { Layer } from '../state/types';
import { Icon, type IconName } from './Icons';
import { Section, ColorField, Swatches } from './controls';
import { addImageLayer, addShapeLayer, addTextLayer, setBaseColor } from './actions';
import { LayerEditor } from './LayerEditor';

const KIND_ICON: Record<Layer['kind'], IconName> = { color: 'palette', image: 'image', text: 'text', shape: 'shape' };

export function DesignPanel() {
  const layers = useStudio((s) => s.doc.layers);
  const selectedId = useStudio((s) => s.selectedId);
  const select = useStudio((s) => s.select);
  const updateLayer = useStudio((s) => s.updateLayer);
  const moveLayer = useStudio((s) => s.moveLayer);
  const removeLayer = useStudio((s) => s.removeLayer);
  const base = layers[0]?.kind === 'color' && layers[0].parts === null ? layers[0] : null;
  const selected = layers.find((l) => l.id === selectedId) ?? null;

  return (
    <div className="panel-scroll">
      <div className="step-title"><small>2 / 3</small><h2>Design</h2></div>

      <Section icon="palette" title="Culoare" subtitle={base ? base.color.toUpperCase() : 'Culoarea originală'} defaultOpen={!layers.length}>
        <ColorField value={base?.color ?? '#1b1e24'} onChange={setBaseColor} />
        <Swatches value={base?.color ?? ''} onChange={setBaseColor} />
        {base && <button className="link" onClick={() => removeLayer(base.id)}>Înapoi la culoarea originală</button>}
      </Section>

      <Section icon="plus" title="Adaugă deasupra" subtitle="Text · Imagine · Formă" defaultOpen>
        <div className="add-grid">
          <button onClick={addTextLayer}><Icon name="text" size={20} /><span>Text</span></button>
          <button onClick={addImageLayer}><Icon name="image" size={20} /><span>Imagine</span></button>
          <button onClick={() => addShapeLayer('star')}><Icon name="shape" size={20} /><span>Formă</span></button>
          <button onClick={() => addShapeLayer('stripes')}><Icon name="grid" size={20} /><span>Dungi</span></button>
        </div>
      </Section>

      <Section icon="layers" title="Straturile tale" subtitle={`${layers.length} ${layers.length === 1 ? 'strat' : 'straturi'}`} defaultOpen>
        {!layers.length && <p className="empty">Încă nu ai straturi. Alege o culoare sau adaugă text, o imagine ori o formă.</p>}
        <ul className="layer-list">
          {[...layers].reverse().map((l) => (
            <li key={l.id} className={l.id === selectedId ? 'on' : ''} onClick={() => select(l.id)}>
              <span className="layer-kind" style={l.kind === 'color' ? { background: l.color } : undefined}>
                {l.kind !== 'color' && <Icon name={KIND_ICON[l.kind]} size={14} />}
              </span>
              <span className="layer-name">{l.name}</span>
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
    </div>
  );
}
