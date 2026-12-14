// Prezentare: afișul cu 4 laturi și video-ul 360° al outfit-ului (pentru Discord, Instagram, clienți).
import { useState } from 'react';
import { useStudio } from '../state/store';
import { Icon } from './Icons';
import { Segmented } from './controls';
import { exportPoster, exportTurntable } from './actions';

export function PresentPanel() {
  const doc = useStudio((s) => s.doc);
  const showBody = useStudio((s) => s.showBody);
  const [pTitle, setPTitle] = useState('BLACK SEA ELITE');
  const [pSub, setPSub] = useState(doc.name === 'Design nou' ? '' : doc.name);
  const [theme, setTheme] = useState<'navy' | 'black' | 'light'>('navy');
  const [secs, setSecs] = useState('8');
  const [prog, setProg] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const opts = () => ({ title: pTitle, subtitle: pSub, withBody: showBody, theme });
  const poster = async () => { setBusy(true); try { await exportPoster(opts()); } finally { setBusy(false); } };
  const video = async () => { setBusy(true); setProg(0); try { await exportTurntable(opts(), Number(secs), setProg); } finally { setBusy(false); setProg(null); } };
  return (
    <>
      <div className="panel-scroll">
        <div className="step-title"><small>Afiș și video</small><h2>Prezentare</h2></div>
        <p className="help">Afișul arată outfit-ul din față, din spate și din lateral; video-ul îl rotește 360°. Apar toate hainele puse pe ped{showBody ? ', cu pedul' : ' (pedul e ascuns: bifează „Arată pedul” ca să apară)'}.</p>
        <div className="field-label">Titlu</div>
        <input className="text-input" value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="Titlu" />
        <div className="field-label">Subtitlu</div>
        <input className="text-input" value={pSub} onChange={(e) => setPSub(e.target.value)} placeholder="Subtitlu (opțional)" />
        <div className="field-label">Fundal</div>
        <Segmented<'navy' | 'black' | 'light'> value={theme} options={[{ value: 'navy', label: 'Bleumarin' }, { value: 'black', label: 'Negru' }, { value: 'light', label: 'Deschis' }]} onChange={setTheme} />
        <div className="field-label">Lungimea video-ului</div>
        <Segmented value={secs} options={[{ value: '6', label: '6 s' }, { value: '8', label: '8 s' }, { value: '12', label: '12 s' }]} onChange={setSecs} />
      </div>
      <div className="panel-dock col">
        <button className="btn primary wide" disabled={busy} onClick={poster}><Icon name="image" size={16} /> Afiș 4 laturi (4K)</button>
        <button className="btn ghost wide" disabled={busy} onClick={video}><Icon name="cube" size={16} /> {prog !== null ? `Video… ${Math.round(prog * 100)}%` : 'Video 360° (MP4)'}</button>
      </div>
    </>
  );
}
