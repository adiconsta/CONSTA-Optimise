// Fonturile incluse în editor (licențe OFL / Apache, merg fără internet).
import '@fontsource/pirata-one';
import '@fontsource/unifrakturcook/700.css';
import '@fontsource/bebas-neue';
import '@fontsource/anton';
import '@fontsource/permanent-marker';
import '@fontsource/black-ops-one';
import '@fontsource/graduate';
import '@fontsource/metal-mania';
import '@fontsource/rye';
import '@fontsource/sedgwick-ave-display';
import '@fontsource/bangers';
import '@fontsource/oswald/700.css';
import '@fontsource/teko/600.css';
import '@fontsource/russo-one';
import '@fontsource/cinzel/700.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/playfair-display/700-italic.css';
import '@fontsource/great-vibes';

export interface FontInfo { label: string; family: string; weight: number; style: string }

/** Ordinea contează: întâi cele elegante, pentru mafie. */
export const FONTS: FontInfo[] = [
  { label: 'Cinzel (roman, elegant)', family: '"Cinzel"', weight: 700, style: 'Mafie' },
  { label: 'Playfair (clasic)', family: '"Playfair Display"', weight: 700, style: 'Mafie' },
  { label: 'Semnătură', family: '"Great Vibes"', weight: 400, style: 'Mafie' },
  { label: 'Gotic (Old English)', family: '"UnifrakturCook"', weight: 700, style: 'Gang' },
  { label: 'Pirata (gotic modern)', family: '"Pirata One"', weight: 400, style: 'Gang' },
  { label: 'Metal', family: '"Metal Mania"', weight: 400, style: 'Rock' },
  { label: 'Graffiti', family: '"Sedgwick Ave Display"', weight: 400, style: 'Stradă' },
  { label: 'Marker', family: '"Permanent Marker"', weight: 400, style: 'Stradă' },
  { label: 'Varsity (colegiu)', family: '"Graduate"', weight: 400, style: 'Sport' },
  { label: 'Western', family: '"Rye"', weight: 400, style: 'Cartel' },
  { label: 'Stencil militar', family: '"Black Ops One"', weight: 400, style: 'Militar' },
  { label: 'Bebas (titluri)', family: '"Bebas Neue"', weight: 400, style: 'Modern' },
  { label: 'Anton (gros)', family: '"Anton"', weight: 400, style: 'Modern' },
  { label: 'Oswald', family: '"Oswald"', weight: 700, style: 'Modern' },
  { label: 'Teko', family: '"Teko"', weight: 600, style: 'Modern' },
  { label: 'Russo', family: '"Russo One"', weight: 400, style: 'Modern' },
  { label: 'Bangers (benzi desenate)', family: '"Bangers"', weight: 400, style: 'Fun' },
  { label: 'Impact', family: 'Impact, "Arial Black", sans-serif', weight: 400, style: 'Sistem' },
  { label: 'Arial', family: 'Arial, Helvetica, sans-serif', weight: 700, style: 'Sistem' },
];

export const fontInfo = (family: string) => FONTS.find((f) => f.family === family);

/** true dacă fontul e gata de desenat; altfel îl încarcă și cheamă onReady când e gata. */
export function ensureFont(family: string, onReady: () => void): boolean {
  const f = fontInfo(family);
  if (!f || !family.startsWith('"')) return true; // fonturile de sistem nu au nevoie de încărcare
  const spec = `${f.weight} 64px ${family}`;
  if (document.fonts.check(spec)) return true;
  document.fonts.load(spec).then(() => onReady()).catch(() => { /* rămâne fontul de rezervă */ });
  return false;
}
