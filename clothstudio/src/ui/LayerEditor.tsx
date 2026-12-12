import { useEffect, useState } from 'react';
import { useStudio } from '../state/store';
import type { Layer, Placement, ShapeType } from '../state/types';
import { Icon } from './Icons';
import { Slider, Segmented, Toggle, ColorField, Swatches } from './controls';
import { replaceLayerImage } from './actions';
import { loadImage, imageHasAlpha } from '../engine/sources';

const FONTS = [
  { label: 'Impact', value: 'Impact, Arial Black, sans-serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Courier', value: '"Courier New", monospace' },
  { label: 'Trebuchet', value: '"Trebuchet MS", sans-serif' },
  { label: 'Times', value: '"Times New Roman", serif' },
  { label: 'Segoe UI', value: '"Segoe UI", Tahoma, sans-serif' },
];

const SHAPES: { value: ShapeType; label: string }[] = [
  { value: 'star', label: 'Stea' }, { value: 'circle', label: 'Cerc' }, { value: 'rect', label: 'Pătrat' },
  { value: 'rounded', label: 'Rotunjit' }, { value: 'diamond', label: 'Romb' }, { value: 'chevron', label: 'Chevron' },
  { value: 'stripes', label: 'Dungi' },
];

export function LayerEditor({ layer: l }: { layer: Layer }) {
  const update = useStudio((s) => s.updateLayer);
  const remove = useStudio((s) => s.removeLayer);
  const duplicate = useStudio((s) => s.duplicateLayer);
  const parts = useStudio((s) => s.parts);
  const image = useStudio((s) => (l.imageId ? s.doc.images[l.imageId] : undefined));
  const [noAlpha, setNoAlpha] = useState(false);

  useEffect(() => {
    if (!image) { setNoAlpha(false); return; }
    let alive = true;
    loadImage(image).then((img) => alive && setNoAlpha(!imageHasAlpha(img)));
    return () => { alive = false; };
  }, [image]);

  const set = (patch: Partial<Layer>, key?: string) => update(l.id, patch, key);
  const setSticker = (p: Partial<Layer['sticker']>, key?: string) => update(l.id, (x) => ({ sticker: { ...x.sticker, ...p } }), key);
  const setWhole = (p: Partial<Layer['whole']>, key?: string) => update(l.id, (x) => ({ whole: { ...x.whole, ...p } }), key);
  const setUv = (p: Partial<Layer['uv']>, key?: string) => update(l.id, (x) => ({ uv: { ...x.uv, ...p } }), key);
  const setText = (p: Partial<NonNullable<Layer['text']>>, key?: string) => update(l.id, (x) => ({ text: { ...x.text!, ...p } }), key);
  const setShape = (p: Partial<NonNullable<Layer['shape']>>, key?: string) => update(l.id, (x) => ({ shape: { ...x.shape!, ...p } }), key);

  return (
    <div className="section open accent layer-editor">
      <div className="section-head static">
        <span className="section-icon"><Icon name={l.kind === 'image' ? 'image' : l.kind === 'text' ? 'text' : l.kind === 'shape' ? 'shape' : 'palette'} size={18} /></span>
        <span className="section-titles">
          <input className="name-input" value={l.name} onChange={(e) => set({ name: e.target.value }, 'name')} />
          <small>Stratul selectat</small>
        </span>
        <button className="icon-btn" title="Duplică" onClick={() => duplicate(l.id)}><Icon name="copy" size={15} /></button>
        <button className="icon-btn danger" title="Șterge (Delete)" onClick={() => remove(l.id)}><Icon name="trash" size={15} /></button>
      </div>

      <div className="section-body">
        <div className="field-label">Unde apare</div>
        <Segmented
          value={l.parts ? 'some' : 'all'}
          options={[{ value: 'all', label: 'Peste tot', icon: 'hanger' }, { value: 'some', label: 'Doar pe unele părți', icon: 'grid' }]}
          onChange={(v) => set({ parts: v === 'all' ? null : parts.map((_, i) => i) })}
        />
        {l.parts && (
          <div className="chips small">
            {parts.map((name, i) => (
              <button key={i} className={l.parts!.includes(i) ? 'on' : ''}
                onClick={() => set({ parts: l.parts!.includes(i) ? l.parts!.filter((p) => p !== i) : [...l.parts!, i] })}>{name}</button>
            ))}
          </div>
        )}

        {l.kind === 'color' && (
          <>
            <div className="field-label">Culoare</div>
            <ColorField value={l.color} onChange={(color) => set({ color }, 'color')} />
            <Swatches value={l.color} onChange={(color) => set({ color })} />
          </>
        )}

        {l.kind === 'text' && l.text && (
          <>
            <div className="field-label">Text</div>
            <textarea rows={2} value={l.text.text} onChange={(e) => setText({ text: e.target.value }, 'text')} />
            <div className="row gap">
              <select value={l.text.font} onChange={(e) => setText({ font: e.target.value })}>
                {FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
              <button className={`chip-btn ${l.text.bold ? 'on' : ''}`} onClick={() => setText({ bold: !l.text!.bold })}><b>B</b></button>
              <button className={`chip-btn ${l.text.italic ? 'on' : ''}`} onClick={() => setText({ italic: !l.text!.italic })}><i>I</i></button>
            </div>
            <ColorField value={l.text.color} onChange={(color) => setText({ color }, 'tcolor')} />
            <Slider label="Contur" min={0} max={20} value={l.text.outlineWidth} unit=" px" onChange={(v) => setText({ outlineWidth: v }, 'outline')} />
            {l.text.outlineWidth > 0 && <ColorField value={l.text.outline} onChange={(outline) => setText({ outline }, 'ocolor')} />}
          </>
        )}

        {l.kind === 'shape' && l.shape && (
          <>
            <div className="field-label">Formă</div>
            <div className="chips small">
              {SHAPES.map((s) => <button key={s.value} className={l.shape!.type === s.value ? 'on' : ''} onClick={() => setShape({ type: s.value })}>{s.label}</button>)}
            </div>
            <ColorField value={l.shape.color} onChange={(color) => setShape({ color }, 'scolor')} />
            {l.shape.type === 'stripes' && <ColorField value={l.shape.color2} onChange={(color2) => setShape({ color2 }, 'scolor2')} />}
          </>
        )}

        {l.kind !== 'color' && (
          <>
            <div className="field-label">Plasare</div>
            <Segmented<Placement>
              size="big"
              value={l.placement}
              options={[
                { value: 'sticker', label: 'Sticker', icon: 'image' },
                { value: 'whole', label: 'Toată haina', icon: 'hanger' },
                { value: 'uv', label: 'Foaie UV', icon: 'grid' },
              ]}
              onChange={(placement) => set({ placement })}
            />

            {l.placement === 'sticker' && (
              <>
                <p className="help">Pus pe haină din punctul în care dai click, ca un abțibild. Trage-l pe model ca să-l muți.</p>
                <Slider label="Mărime" min={2} max={120} step={0.5} value={l.sticker.size} unit=" cm" onChange={(size) => setSticker({ size }, 'size')} />
                <Slider label="Rotație" min={-180} max={180} value={l.sticker.rotation} unit="°" onChange={(rotation) => setSticker({ rotation }, 'rot')} />
                <div className="row gap">
                  <Toggle icon="mirror" label="Ambele părți" value={l.sticker.bothSides} onChange={(bothSides) => setSticker({ bothSides })} />
                  <Toggle icon="flip" label="Oglindește" value={l.sticker.flip} onChange={(flip) => setSticker({ flip })} />
                </div>
              </>
            )}

            {l.placement === 'whole' && (
              <>
                <Segmented
                  value={l.whole.mode}
                  options={[{ value: 'stretch', label: 'Întinde' }, { value: 'repeat', label: 'Repetă' }]}
                  onChange={(mode) => setWhole({ mode })}
                />
                <p className="help">
                  Proiectată pe haină din toate părțile: față, spate, laterale și umeri.
                  {l.whole.mode === 'stretch' ? ' Întinde pune câte o copie pe fiecare parte.' : ' Repetă o așază ca model pe toată haina; mărimea e a unei plăci.'}
                </p>
                {l.whole.mode === 'repeat' && (
                  <Slider label="Mărime placă" min={3} max={100} value={l.whole.tile} unit=" cm" onChange={(tile) => setWhole({ tile }, 'tile')} />
                )}
                <Slider label="Rotație" min={-180} max={180} value={l.whole.rotation} unit="°" onChange={(rotation) => setWhole({ rotation }, 'wrot')} />
                <Toggle icon="flip" label="Oglindește" value={l.whole.flip} onChange={(flip) => setWhole({ flip })} />
              </>
            )}

            {l.placement === 'uv' && (
              <>
                <p className="help">Așezată direct pe foaia de textură. Util pentru modele care trebuie să urmeze exact cusăturile.</p>
                <Slider label="Mărime" min={0.02} max={3} step={0.01} value={l.uv.scale} format={(v) => `${Math.round(v * 100)}%`} onChange={(scale) => setUv({ scale }, 'scale')} />
                <Slider label="Rotație" min={-180} max={180} value={l.uv.rotation} unit="°" onChange={(rotation) => setUv({ rotation }, 'urot')} />
                <Slider label="Poziție X" min={0} max={1} step={0.001} value={l.uv.offset[0]} format={(v) => `${Math.round(v * 100)}%`} onChange={(x) => setUv({ offset: [x, l.uv.offset[1]] }, 'ox')} />
                <Slider label="Poziție Y" min={0} max={1} step={0.001} value={l.uv.offset[1]} format={(v) => `${Math.round(v * 100)}%`} onChange={(y) => setUv({ offset: [l.uv.offset[0], y] }, 'oy')} />
                <div className="row gap">
                  <Toggle label="Repetă" value={l.uv.repeat} onChange={(repeat) => setUv({ repeat })} />
                  <Toggle icon="flip" label="Oglindește" value={l.uv.flip} onChange={(flip) => setUv({ flip })} />
                </div>
              </>
            )}

            {l.kind === 'image' && (
              <>
                <button className="btn ghost small" onClick={() => replaceLayerImage(l.id)}><Icon name="image" size={14} /> Schimbă imaginea</button>
                {noAlpha && l.placement === 'sticker' && (
                  <p className="warn"><Icon name="warn" size={14} /> Imaginea nu are transparență, așa că apare ca un dreptunghi plin. Folosește un PNG cu fundal transparent.</p>
                )}
              </>
            )}
          </>
        )}

        <Slider label="Opacitate" min={0} max={1} step={0.01} value={l.opacity} format={(v) => `${Math.round(v * 100)}%`} onChange={(opacity) => set({ opacity }, 'opacity')} />
        <Slider label="Umbre material" min={0} max={1} step={0.01} value={l.shading} format={(v) => `${Math.round(v * 100)}%`} onChange={(shading) => set({ shading }, 'shading')} />
      </div>
    </div>
  );
}
