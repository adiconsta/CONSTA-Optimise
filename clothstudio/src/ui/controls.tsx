import { useStudio } from '../state/store';
import { useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icons';

export function Slider({ label, value, min, max, step = 1, unit = '', onChange, format }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string;
  onChange(v: number): void; format?(v: number): string;
}) {
  return (
    <label className="slider">
      <span className="slider-label">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ['--p' as string]: `${((value - min) / (max - min)) * 100}%` }} />
      <span className="slider-value">{format ? format(value) : `${Math.round(value * 100) / 100}${unit}`}</span>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size }: {
  value: T; options: { value: T; label: string; icon?: IconName }[]; onChange(v: T): void; size?: 'big';
}) {
  return (
    <div className={`segmented ${size === 'big' ? 'big' : ''}`}>
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.icon && <Icon name={o.icon} size={size === 'big' ? 18 : 14} />}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Toggle({ label, value, onChange, icon }: { label: string; value: boolean; onChange(v: boolean): void; icon?: IconName }) {
  return (
    <button className={`toggle ${value ? 'on' : ''}`} onClick={() => onChange(!value)}>
      {icon && <Icon name={icon} size={14} />}
      <span>{label}</span>
      <i />
    </button>
  );
}

export function Section({ icon, title, subtitle, children, defaultOpen = false, accent, open: openProp, onToggle }: {
  icon: IconName; title: string; subtitle?: string; children: ReactNode; defaultOpen?: boolean; accent?: boolean;
  /** controlat din afară (panoul „smart”); fără el secțiunea își ține singură starea */
  open?: boolean; onToggle?(): void;
}) {
  const [openState, setOpenState] = useState(defaultOpen);
  const open = openProp ?? openState;
  const setOpen = (v: boolean) => (onToggle ? onToggle() : setOpenState(v));
  return (
    <div className={`section ${open ? 'open' : ''} ${accent ? 'accent' : ''}`}>
      <button className="section-head" onClick={() => setOpen(!open)}>
        <span className="section-icon"><Icon name={icon} size={18} /></span>
        <span className="section-titles">
          <b>{title}</b>
          {subtitle && <small>{subtitle}</small>}
        </span>
        <Icon name="chevron" className="chev" />
      </button>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}

export function ColorField({ value, onChange }: { value: string; onChange(v: string): void }) {
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);
  return (
    <div className="color-field">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <input
        className="hex"
        value={focused ? text : value.toUpperCase()}
        onFocus={() => { setText(value.toUpperCase()); setFocused(true); }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setText(e.target.value);
          const v = e.target.value.trim();
          if (/^#?[0-9a-fA-F]{6}$/.test(v)) onChange(v.startsWith('#') ? v : '#' + v);
        }}
      />
    </div>
  );
}

export const SWATCHES = ['#1b1e24', '#f2f2f2', '#2b2f36', '#6b6f75', '#8a1c1c', '#c0392b', '#1f3a5f', '#2d6cdf', '#1e5631', '#4c7a34', '#c9a227', '#e8c341', '#5b3a29', '#8e6a4f', '#6a2c70', '#ff7aa2'];

export function Swatches({ value, onChange }: { value: string; onChange(v: string): void }) {
  const palette = useStudio((s) => s.palette);
  const save = useStudio((s) => s.savePaletteColor);
  const removeC = useStudio((s) => s.removePaletteColor);
  return (
    <>
      <div className="swatches">
        {SWATCHES.map((c) => (
          <button key={c} className={c.toLowerCase() === value.toLowerCase() ? 'on' : ''} style={{ background: c }} onClick={() => onChange(c)} title={c} />
        ))}
      </div>
      <div className="swatches saved" title="Paleta ta (culorile gang-ului). Click dreapta pe o culoare = o scoți.">
        {palette.map((c) => (
          <button key={c} className={c === value.toLowerCase() ? 'on' : ''} style={{ background: c }} onClick={() => onChange(c)}
            onContextMenu={(e) => { e.preventDefault(); removeC(c); }} title={`${c} · click dreapta = scoate`} />
        ))}
        <button className="add" onClick={() => save(value)} title="Salvează culoarea curentă în paletă">+</button>
      </div>
    </>
  );
}
