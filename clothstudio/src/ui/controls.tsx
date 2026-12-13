import { useStudio } from '../state/store';
import { useEffect, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icons';

/**
 * Cum se scrie valoarea în căsuță: din „format” ghicim scara (0.5 → 50%, 30 → 30°), ca să tastezi exact ce vezi.
 */
function displayOf(format: ((v: number) => string) | undefined, unit: string) {
  if (!format) return { scale: 1, suffix: unit.trim() };
  const one = format(1);
  if (one === '100%') return { scale: 100, suffix: '%' };
  if (one === '100') return { scale: 100, suffix: '' };
  if (one === '1°') return { scale: 1, suffix: '°' };
  if (one.endsWith(' cm') && one.startsWith('100')) return { scale: 100, suffix: 'cm' };
  return { scale: 1, suffix: unit.trim() };
}

const decimalsFor = (step: number) => {
  const t = String(+step.toFixed(6));
  return t.includes('.') ? t.split('.')[1].length : 0;
};

/** Căsuța în care scrii valoarea (Enter / clic în altă parte = aplică; săgeți sus / jos = un pas, cu Shift = 10 pași). */
export function NumberBox({ value, min, max, step = 1, scale = 1, suffix = '', onChange, wide }: {
  value: number; min: number; max: number; step?: number; scale?: number; suffix?: string; onChange(v: number): void; wide?: boolean;
}) {
  const dec = decimalsFor(step * scale);
  const shown = (value * scale).toFixed(dec).replace(/\.0+$/, '');
  const [text, setText] = useState(shown);
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setText(shown); }, [shown, editing]);
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const commit = (t: string) => {
    const n = parseFloat(t.replace(',', '.').replace(/[^0-9.+-]/g, ''));
    if (Number.isFinite(n)) onChange(clamp(n / scale));
    setEditing(false);
  };
  return (
    <span className={`numbox ${wide ? 'wide' : ''}`}>
      <input
        value={editing ? text : shown}
        inputMode="decimal"
        onFocus={(e) => { setEditing(true); setText(shown); requestAnimationFrame(() => e.target.select()); }}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); }
          else if (e.key === 'Escape') { setEditing(false); (e.target as HTMLInputElement).blur(); }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const k = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1);
            const v = clamp(+(value + k * step).toFixed(6));
            onChange(v);
            setText((v * scale).toFixed(dec).replace(/\.0+$/, ''));
          }
          e.stopPropagation();
        }}
      />
      {suffix && <i>{suffix}</i>}
    </span>
  );
}

export function Slider({ label, value, min, max, step = 1, unit = '', onChange, format }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string;
  onChange(v: number): void; format?(v: number): string;
}) {
  const { scale, suffix } = displayOf(format, unit);
  // textele speciale (de ex. „tăiat drept”, „arc sus 20”) rămân ca indiciu sub căsuță
  const hint = format ? format(value) : '';
  const special = format && !/^-?[0-9.]+\s*(%|°|cm)?$/.test(hint.trim());
  return (
    <label className="slider" title={special ? hint : undefined}>
      <span className="slider-label">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ['--p' as string]: `${((value - min) / (max - min)) * 100}%` }} />
      <NumberBox value={value} min={min} max={max} step={step} scale={scale} suffix={suffix} onChange={onChange} />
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
