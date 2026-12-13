import { useState } from 'react';
import { useStudio } from '../state/store';
import { gtaTextureName } from '../engine/project';
import { Icon } from './Icons';
import { Segmented } from './controls';
import { exportTexture, exportFivem, saveProject, exportPoster, exportTurntable } from './actions';
import { isDesktop } from '../platform';
import type { DdsFormat } from '../engine/dds';

export function ExportPanel() {
  const doc = useStudio((s) => s.doc);
  const edit = useStudio((s) => s.edit);
  const [format, setFormat] = useState<DdsFormat | 'auto'>('auto');
  const [busy, setBusy] = useState(false);
  const visible = doc.layers.some((l) => l.visible);

  const run = async () => {
    setBusy(true);
    try { await exportTexture(format); } finally { setBusy(false); }
  };
  const runFivem = async () => {
    setBusy(true);
    try { await exportFivem(format); } finally { setBusy(false); }
  };
  const pieces = 1 + (doc.others?.length ?? 0);
  const showBody = useStudio((s) => s.showBody);
  const [pTitle, setPTitle] = useState('BLACK SEA ELITE');
  const [pSub, setPSub] = useState(doc.name === 'Design nou' ? '' : doc.name);
  const [theme, setTheme] = useState<'navy' | 'black' | 'light'>('navy');
  const [secs, setSecs] = useState('8');
  const [prog, setProg] = useState<number | null>(null);
  const opts = () => ({ title: pTitle, subtitle: pSub, withBody: showBody, theme });
  const poster = async () => { setBusy(true); try { await exportPoster(opts()); } finally { setBusy(false); } };
  const video = async () => { setBusy(true); setProg(0); try { await exportTurntable(opts(), Number(secs), setProg); } finally { setBusy(false); setProg(null); } };

  return (
    <>
    <div className="panel-scroll">
      <div className="step-title"><small>3 / 3</small><h2>Export</h2></div>

      <div className="field-label">Numele designului</div>
      <input className="text-input" value={doc.name} onChange={(e) => edit((d) => ({ ...d, name: e.target.value }), 'docname')} />

      <div className="field-label">Rezoluția texturii</div>
      <Segmented
        value={String(doc.textureSize) as '512' | '1024' | '2048'}
        options={[{ value: '512', label: '512' }, { value: '1024', label: '1024' }, { value: '2048', label: '2048' }]}
        onChange={(v) => edit((d) => ({ ...d, textureSize: Number(v) }))}
      />
      <p className="help">1024 e echilibrul bun pentru FiveM. 2048 arată mai bine de aproape, dar pachetul crește de 4 ori.</p>

      <div className="field-label">Compresie DDS</div>
      <Segmented<DdsFormat | 'auto'>
        value={format}
        options={[{ value: 'auto', label: 'BC7 (cel mai bun)' }, { value: 'dxt1', label: 'DXT1' }, { value: 'dxt5', label: 'DXT5' }, { value: 'rgba', label: 'Fără' }]}
        onChange={setFormat}
      />
      <p className="help">BC7: 16 nuanțe pe fiecare bloc de 4×4 pixeli (DXT are 4), așa că auriul, degradeurile și logo-urile fine ies curate în joc; fișierul are aceeași mărime ca DXT5. DXT1 / DXT5 rămân pentru compatibilitate; „Fără” e calitate maximă, dar de 4 ori mai mare.</p>

      <div className="present">
        <div className="field-label">Prezentare (afiș și video 360°)</div>
        <input className="text-input" value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="Titlu" />
        <input className="text-input" value={pSub} onChange={(e) => setPSub(e.target.value)} placeholder="Subtitlu (opțional)" />
        <Segmented<'navy' | 'black' | 'light'> value={theme} options={[{ value: 'navy', label: 'Bleumarin' }, { value: 'black', label: 'Negru' }, { value: 'light', label: 'Deschis' }]} onChange={setTheme} />
        <p className="help">Apar toate hainele puse pe ped{showBody ? ', cu pedul' : ' (pedul e ascuns: bifează „Arată pedul” ca să apară)'}.</p>
        <div className="row gap">
          <button className="btn ghost" style={{ flex: 1 }} disabled={busy} onClick={poster}><Icon name="image" size={15} /> Afiș 4 laturi</button>
          <button className="btn ghost" style={{ flex: 1 }} disabled={busy} onClick={video}><Icon name="cube" size={15} /> {prog !== null ? `Video… ${Math.round(prog * 100)}%` : 'Video 360°'}</button>
        </div>
        <Segmented value={secs} options={[{ value: '6', label: '6 s' }, { value: '8', label: '8 s' }, { value: '12', label: '12 s' }]} onChange={setSecs} />
      </div>

      <div className="export-summary">
        <div><span>Textura</span><b>{gtaTextureName(doc)}.dds</b></div>
        <div><span>Haina</span><b>{doc.garment.name}</b></div>
        <div><span>Straturi</span><b>{doc.layers.length}</b></div>
      </div>

      <div className="note muted">
        <Icon name="info" size={14} />
        <p>„Pachet FiveM” face resursa gata de server pentru tot outfit-ul ({pieces} {pieces === 1 ? 'haină' : 'haine'}): .ytd-uri noi + fxmanifest.lua. Hainele din mod-uri se copiază cu pachetul lor, deci bandanele cu fizică flutură la fel în joc.</p>
      </div>

    </div>
    <div className="panel-dock col">
        <button className="btn ghost wide" onClick={saveProject}><Icon name="save" size={16} /> Salvează proiectul</button>
        {isDesktop && (
          <button className="btn primary wide" disabled={busy} onClick={runFivem}>
            <Icon name="download" size={16} /> {busy ? 'Se exportă…' : 'Pachet FiveM (tot outfit-ul)'}
          </button>
        )}
        <button className={`btn ${isDesktop ? 'ghost' : 'primary'} wide`} disabled={!visible || busy} onClick={run}>
          <Icon name="image" size={16} /> Doar textura (.dds + .png)
        </button>
        {!visible && <small className="muted center">Adaugă cel puțin un strat vizibil.</small>}
    </div>
    </>
  );
}
