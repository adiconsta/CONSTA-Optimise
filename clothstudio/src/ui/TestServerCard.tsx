// „Probează în joc”: serverul FiveM de test pe PC-ul tău (gratis) + proba live a designului.
import { useEffect, useState } from 'react';
import { callHost } from '../platform';
import { useStudio } from '../state/store';
import { Icon } from './Icons';
import { startLive, stopLive, setLiveSize, liveSize } from './live';
import { exportFivem } from './actions';

interface Status {
  installed: boolean; hasKey: boolean; running: boolean; busy: boolean; progress: string; error: string;
  folder: string; build: string; vmenu: boolean; vmenuError?: string; live: boolean; liveSeen: boolean; packs: string[]; look?: string; report?: string[]; newMods?: string[];
}

const PORTAL = 'https://portal.cfx.re/servers/registration-keys';

export function TestServerCard() {
  const [s, setS] = useState<Status | null>(null);
  const [key, setKey] = useState('');
  const [editKey, setEditKey] = useState(false);
  const [sending, setSending] = useState(false);
  const [size, setSize] = useState<number>(() => liveSize());
  const live = useStudio((x) => x.live);
  const toast = useStudio((x) => x.showToast);
  const full = useStudio((x) => x.exportFull);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try { const r = await callHost<Status>('testServerStatus'); if (alive && r) setS(r); } catch { /* aplicația veche */ }
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);

  const call = async (method: string, args: Record<string, unknown> = {}) => {
    try { const r = await callHost<Status>(method, args); if (r && typeof r === 'object' && 'installed' in r) setS(r); return true; }
    catch (e) { toast((e as Error).message); return false; }
  };

  if (!s) return null;

  const keyBox = (
    <div className="ts-key">
      <input className="text-input" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Cheia de server (cfxk_…)" spellCheck={false} />
      <a className="btn link" href={PORTAL} target="_blank" rel="noreferrer">Fă-ți cheia gratuită</a>
    </div>
  );

  return (
    <div className="ts-card">
      <div className="ts-head">
        <Icon name="play" size={16} />
        <b>Probează în joc</b>
        {s.installed && <span className={`ts-dot ${s.running ? 'on' : ''}`}>{s.running ? 'serverul merge' : 'serverul e oprit'}</span>}
      </div>
      {!full && <button className="btn link ts-help" onClick={() => useStudio.setState({ exportFull: true, step: 'play' })}>Deschide pe toată pagina, cu ghidul</button>}

      {s.busy ? (
        <div className="ts-progress"><span className="spinner" /> {s.progress || 'Se instalează…'}</div>
      ) : !s.installed ? (
        <>
          <p className="help">Un server FiveM doar al tău, pe PC (gratis, nu apare în lista de servere). Aplicația îl descarcă și îl configurează singură; de la tine trebuie doar cheia de server, din contul Cfx.re.</p>
          {keyBox}
          <button className="btn primary wide" onClick={() => call('testServerInstall', { key })}><Icon name="download" size={15} /> Instalează serverul de test</button>
          {s.error && <p className="ts-error"><Icon name="warn" size={13} /> {s.error}</p>}
        </>
      ) : !s.hasKey || editKey ? (
        <>
          <p className="help">Pune cheia de server de pe portal.cfx.re (Registration Keys → Generate Key).</p>
          {keyBox}
          <div className="row gap">
            <button className="btn primary" style={{ flex: 1 }} onClick={async () => { if (await call('testServerSetKey', { key })) { setEditKey(false); setKey(''); } }}>Salvează cheia</button>
            {editKey && <button className="btn ghost" onClick={() => setEditKey(false)}>Renunță</button>}
          </div>
        </>
      ) : (
        <>
          <div className="row gap">
            {s.running
              ? <button className="btn ghost" style={{ flex: 1 }} onClick={() => call('testServerStop')}><Icon name="power" size={14} /> Oprește</button>
              : <button className="btn primary" style={{ flex: 1 }} onClick={() => call('testServerStart')}><Icon name="play" size={14} /> Pornește</button>}
            <button className="btn ghost" style={{ flex: 1 }} disabled={!s.running} onClick={() => call('testServerConnect')} title="Deschide FiveM direct pe serverul de test">
              <Icon name="open" size={14} /> Intră în joc
            </button>
          </div>

          <label className={`ts-live ${live ? 'on' : ''}`}>
            <input type="checkbox" checked={live} onChange={(e) => (e.target.checked ? startLive() : stopLive())} />
            <span>
              <b>Probă live</b>
              <small>{live
                ? (s.liveSeen ? 'Jocul citește designul: ce schimbi aici apare pe tine în 1–2 secunde.' : 'Pornită. Intră pe server: haina ți se pune singură.')
                : 'Designul apare pe tine în joc și se schimbă odată cu editorul, fără export și fără restart.'}</small>
            </span>
          </label>

          {!!s.newMods?.length && (
            <div className="ts-warn">
              <span><Icon name="warn" size={13} /> Am pus pe server {s.newMods.length === 1 ? 'mod-ul' : 'mod-urile'} {s.newMods.join(', ')}. Ieși din joc și intră din nou ca FiveM să {s.newMods.length === 1 ? 'îl' : 'le'} descarce.</span>
            </div>
          )}
          {!!s.report?.length && (
            <details className="ts-report">
              <summary>Ce vede jocul</summary>
              {s.report.map((r, i) => <div key={i} className={r.startsWith('✗') ? 'bad' : r.startsWith('✓') ? 'ok' : ''}>{r}</div>)}
            </details>
          )}

          <div className="ts-look" title="În joc, pagina cu designul n-are mipmap-uri: la „Clară” texturile foarte fine (blug, țesături) sclipesc de la distanță, la „Netedă” nu. Pachetul trimis pe server arată ca în studio.">
            <span>Calitatea probei live</span>
            <div className="sb-seg">
              {([[2048, 'Clară (2048)'], [1024, 'Netedă, fără sclipiri (1024)']] as const).map(([v, label]) => (
                <button key={v} className={size === v ? 'on' : ''} onClick={async () => { setSize(v); await setLiveSize(v); }}>{label}</button>
              ))}
            </div>
          </div>

          <div className="ts-look">
            <span>Pedul în joc</span>
            <div className="sb-seg">
              {([['mafiot', 'Dat pe spate + barbă'], ['scurt', 'Tuns scurt'], ['chel', 'Chel + barbă'], ['simplu', 'De bază']] as const).map(([v, label]) => (
                <button key={v} className={(s.look ?? 'mafiot') === v ? 'on' : ''} onClick={() => call('previewLook', { look: v })}>{label}</button>
              ))}
            </div>
          </div>

          <button className="btn ghost wide" disabled={sending} onClick={async () => { setSending(true); try { await exportFivem('auto', true, true); } finally { setSending(false); } }}
            title="Pachetul final (BC7, toate variantele), exact ca la export, pus direct pe serverul de test">
            <Icon name="download" size={15} /> {sending ? 'Se trimite…' : 'Trimite pachetul pe server'}
          </button>

          {!s.vmenu && (
            <div className="ts-warn">
              <span><Icon name="warn" size={13} /> vMenu (meniul de haine, noclip, vreme) nu e instalat{s.vmenuError ? `: ${s.vmenuError}` : '.'}</span>
              <button className="btn link" onClick={() => call('testServerVmenu')}>Instalează vMenu</button>
            </div>
          )}
          <div className="ts-tips">
            <span><code>F5</code> meniul Studio: cameră 360°, arme, lumină, locuri</span>
            <span><code>/cs</code> pune designul din nou</span>
            <span><code>/csoff</code> îl scoate (vezi pachetul trimis)</span>
            {s.vmenu && <span><code>M</code> vMenu: haine, noclip, vreme</span>}
            <span>Sau din FiveM: <code>F8</code> → <code>connect 127.0.0.1:30120</code></span>
          </div>
          <div className="ts-links">
            <button className="btn link" onClick={() => call('testServerFolder')}>Deschide folderul</button>
            <button className="btn link" onClick={() => setEditKey(true)}>Schimbă cheia</button>
            <span className="muted">GTA build {s.build}{s.packs.length ? ` · ${s.packs.length} ${s.packs.length === 1 ? 'pachet' : 'pachete'} pe server` : ''}</span>
          </div>
        </>
      )}
    </div>
  );
}
