// Ecranul de pornire: stă până se citesc hainele din GTA V și se încarcă prima haină.
import { useEffect, useState } from 'react';
import { useStudio } from '../state/store';
import { gtaStatus } from '../engine/gta';
import { isDesktop } from '../platform';

export function BootScreen() {
  const booted = useStudio((s) => s.booted);
  const setBooted = useStudio((s) => s.setBooted);
  const [msg, setMsg] = useState('Pornesc atelierul…');
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!isDesktop) { setBooted(); return; }
    let alive = true;
    const t0 = Date.now();
    (async () => {
      while (alive && !useStudio.getState().booted) {
        const st = await gtaStatus();
        if (!alive) return;
        if (st.state === 'ready') setMsg('Încarc haina și pedul…');
        else if (st.state === 'missing' || st.state === 'error') { setBooted(); return; }
        else setMsg(st.message || 'Citesc hainele din GTA V…');
        if (Date.now() - t0 > 120000) { setBooted(); return; }
        await new Promise((r) => setTimeout(r, 600));
      }
    })();
    return () => { alive = false; };
  }, [setBooted]);

  // dispare lin după pornire
  useEffect(() => { if (booted) { const t = setTimeout(() => setGone(true), 450); return () => clearTimeout(t); } }, [booted]);
  if (gone) return null;
  return (
    <div className={`boot ${booted ? 'out' : ''}`}>
      <div className="boot-mark" />
      <h1>CONSTA <span>Cloth Studio</span></h1>
      <div className="boot-bar"><i /></div>
      <p>{msg}</p>
    </div>
  );
}
