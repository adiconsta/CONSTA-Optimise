import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { useStudio } from './state/store';
(window as unknown as { __cstudio: unknown }).__cstudio = useStudio;

// #modele: pagină de verificare a modelelor generate (doar pentru dezvoltare)
if (location.hash === '#modele') {
  import('./engine/patterns').then(({ PATTERNS, patternCanvas }) => {
    document.body.style.cssText = 'margin:0;background:#111;display:flex;flex-wrap:wrap;gap:8px;padding:8px';
    for (const p of PATTERNS.filter((x) => x.premium)) {
      let cv: HTMLCanvasElement;
      try { cv = patternCanvas({ type: p.type, colors: p.colors, detail: 0.5, seed: 7, text: 'CS' }); }
      catch (e) { console.error(p.type, (e as Error).message, (e as Error).stack); continue; }
      cv.style.width = '300px'; cv.style.height = '300px'; cv.title = p.label;
      document.body.appendChild(cv);
    }
  });
} else createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
