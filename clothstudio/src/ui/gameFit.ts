// Cum se poartă o haină în joc (FiveM), ca să știi dinainte, înainte de a lucra pe ea.
export type FitLevel = 'ok' | 'skin' | 'mod' | 'editor' | 'broken';
export interface GameFit { level: FitLevel; label: string; tip: string }

const FITS: Record<FitLevel, Omit<GameFit, 'level'>> = {
  ok: {
    label: 'în joc',
    tip: 'Haină din GTA cu textură universală: designul apare la fel în joc, și la proba live, și în pachetul pentru server.',
  },
  skin: {
    label: 'pe piele',
    tip: 'Haină „pe piele” (textură pe tip de piele, _r): jocul îi amestecă textura cu pielea pedului. În pachetul pentru server merge normal; la proba live designul apare după ce jocul reface amestecul (1–2 secunde după fiecare schimbare).',
  },
  mod: {
    label: 'mod',
    tip: 'Haină dintr-un mod importat: pe serverul de test merge după ce ieși și intri din nou în joc (mod-ul se descarcă la intrare); în pachet vine cu mod-ul întreg, cu fizica.',
  },
  broken: {
    label: 'nu merge',
    tip: 'Nu e o haină reală din joc (model gol, placă plată sau textură de umplutură). Alege alta din catalog.',
  },
  editor: {
    label: 'doar editor',
    tip: 'Model 3D importat (.glb / .obj): nu există în GTA, deci nu ajunge în joc. E bun pentru poze și prezentări.',
  },
};

/** Din id-ul hainei: gta:m|<pachet>|<comp>_<nnn>_<u|r>. */
export function gameFit(garmentId: string, problem?: string | null): GameFit {
  if (problem) return { level: 'broken', label: FITS.broken.label, tip: `Nu merge în joc: ${problem}. ${FITS.broken.tip.split('. ').slice(1).join('. ')}` };
  const id = garmentId.startsWith('gta:') ? garmentId.slice(4) : garmentId;
  const parts = id.split('|');
  let level: FitLevel = 'editor';
  if (parts.length === 3) {
    if (parts[1].startsWith('imp_')) level = 'mod';
    else if (/_r$/i.test(parts[2])) level = 'skin';
    else level = 'ok';
  }
  return { level, ...FITS[level] };
}

export const FIT_LEVELS = FITS;
