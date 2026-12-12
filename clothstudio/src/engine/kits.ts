// Kituri: mafie (blazon pe spate, monogramă pe piept) și gang-uri de stradă, aplicate dintr-un click. Totul se poate edita după aceea.
import type { PatternType, ShapeType } from '../state/types';

export interface GangKit {
  id: string;
  name: string;
  /** culoarea de bază a hainei */
  base: string;
  /** culorile pentru text / embleme */
  accent: string;
  accent2: string;
  /** model peste haină (opțional) */
  pattern?: { type: PatternType; colors: string[]; opacity: number };
  emblem: ShapeType;
  font: string;
  top: string;     // numele de sus (arcuit)
  bottom: string;  // rândul de jos
  /** mafie = blazon elegant pe spate + monogramă pe piept; gang = petec cu rockere */
  group: 'mafia' | 'gang' | 'vest';
  /** inițialele de pe piept (mafie) */
  mono?: string;
}

export const GANG_KITS: GangKit[] = [
  // ---- veste / haine cu model în relief, chenare cusute și petec brodat pe spate ----
  { id: 'v-bse', group: 'vest', name: 'Black Sea Elite', base: '#0a1320', accent: '#c9a45c', accent2: '#e8e2d4', pattern: { type: 'seawaves', colors: ['#0a1320', '#c9a45c', '#05090f', '#16304d'], opacity: 1 }, emblem: 'anchor', font: '"Cinzel"', top: 'BLACK SEA', bottom: 'ELITE', mono: 'BSE' },
  { id: 'v-familia', group: 'vest', name: 'Familia (filigran)', base: '#0b0b0c', accent: '#e6e1d4', accent2: '#e6e1d4', pattern: { type: 'filigree', colors: ['#0b0b0c', '#d9d4c7', '#020202', '#8a8478'], opacity: 1 }, emblem: 'crown', font: '"UnifrakturCook"', top: 'Familia', bottom: 'CONSTANTA', mono: 'F' },
  { id: 'v-aur', group: 'vest', name: 'Cranii aurii', base: '#070707', accent: '#e3b400', accent2: '#e3b400', pattern: { type: 'skulls', colors: ['#070707', '#d9a800', '#000000', '#6a5400'], opacity: 1 }, emblem: 'skull', font: '"Rye"', top: 'AURUL', bottom: 'NEGRU', mono: 'A' },
  { id: 'v-trandafiri', group: 'vest', name: 'Trandafiri negri', base: '#0b0a0e', accent: '#d8d2e6', accent2: '#ffffff', pattern: { type: 'roses', colors: ['#0b0a0e', '#7d7590', '#030305', '#3a3348'], opacity: 1 }, emblem: 'rose', font: '"Cinzel"', top: 'LA ROSA', bottom: 'NERA', mono: 'R' },
  { id: 'v-nori', group: 'vest', name: 'Nori (yakuza)', base: '#0e0f11', accent: '#ffffff', accent2: '#c8102e', pattern: { type: 'clouds', colors: ['#0e0f11', '#d6d3cc', '#040405', '#55555b'], opacity: 1 }, emblem: 'dagger', font: '"Bebas Neue"', top: 'CLANUL', bottom: 'DE LA MARE', mono: 'C' },
  { id: 'v-mafia', group: 'vest', name: 'Colaj mafia', base: '#0c0c0d', accent: '#c9a45c', accent2: '#c9a45c', pattern: { type: 'mafiamix', colors: ['#0c0c0d', '#a88a4a', '#020202', '#4a3f2a'], opacity: 1 }, emblem: 'laurel', font: '"Playfair Display"', top: 'COSA', bottom: 'NOSTRA', mono: 'CN' },
  // ---- mafie (tema Marea Neagră) ----
  { id: 'bse', group: 'mafia', name: 'Black Sea Elite', base: '#0b1626', accent: '#c9a45c', accent2: '#2a8fa3', pattern: { type: 'seawaves', colors: ['#0b1626', '#c9a45c', '#06101d', '#123352'], opacity: 0.45 }, emblem: 'anchor', font: '"Cinzel"', top: 'BLACK SEA', bottom: 'ELITE', mono: 'BSE' },
  { id: 'familia', group: 'mafia', name: 'Familia (costum)', base: '#17181c', accent: '#d4af37', accent2: '#c8c3b6', pattern: { type: 'pinstripe', colors: ['#17181c', '#d4af37', '#0d0d10', '#bfb8a8'], opacity: 1 }, emblem: 'crown', font: '"Playfair Display"', top: 'FAMILIA', bottom: 'CONSTANȚA', mono: 'F' },
  { id: 'don', group: 'mafia', name: 'Don (catifea)', base: '#3a0a12', accent: '#d4af37', accent2: '#111111', pattern: { type: 'velvet', colors: ['#3a0a12', '#d4af37', '#14030a', '#6a1a28'], opacity: 0.9 }, emblem: 'rose', font: '"Great Vibes"', top: 'Don', bottom: 'MAMAIA', mono: 'D' },
  { id: 'port', group: 'mafia', name: 'Portul', base: '#0e2238', accent: '#e8e2d4', accent2: '#b01e23', pattern: { type: 'anchors', colors: ['#0e2238', '#c9a45c', '#06111e', '#1d3550'], opacity: 0.55 }, emblem: 'wheel', font: '"Cinzel"', top: 'PORTUL', bottom: 'CONSTANȚA', mono: 'P' },
  { id: 'lupii', group: 'mafia', name: 'Lupii (piele)', base: '#121212', accent: '#c9ccd2', accent2: '#7a0d12', pattern: { type: 'leather', colors: ['#141414', '#5a5a5a', '#050505', '#3a3a3a'], opacity: 1 }, emblem: 'wolf', font: '"Cinzel"', top: 'LUPII', bottom: 'DE LA MARE', mono: 'L' },
  { id: 'farul', group: 'mafia', name: 'Farul (marmură)', base: '#0a0c12', accent: '#c9a45c', accent2: '#f5e6b3', pattern: { type: 'marble', colors: ['#0b1220', '#c9a45c', '#070b14', '#2b3a5c'], opacity: 0.8 }, emblem: 'lighthouse', font: '"Playfair Display"', top: 'FARUL', bottom: 'TOMIS', mono: 'T' },
  // ---- gang-uri de stradă ----
  { id: 'purple', group: 'gang', name: 'Violet & aur', base: '#3b1458', accent: '#e8c341', accent2: '#ffffff', emblem: 'crown', font: '"UnifrakturCook"', top: 'BALLAS', bottom: 'GROVE ST. SOUTH' },
  { id: 'green', group: 'gang', name: 'Verde Grove', base: '#1f5e2a', accent: '#ffffff', accent2: '#0e2f15', pattern: { type: 'bandana', colors: ['#1f5e2a', '#ffffff', '#0e2f15', '#ffffff'], opacity: 0.25 }, emblem: 'star', font: '"Pirata One"', top: 'FAMILIES', bottom: 'GROVE STREET' },
  { id: 'yellow', group: 'gang', name: 'Galben Vagos', base: '#d9a400', accent: '#111111', accent2: '#ffffff', emblem: 'skull', font: '"UnifrakturCook"', top: 'VAGOS', bottom: 'LOS SANTOS' },
  { id: 'red', group: 'gang', name: 'Roșu bandana', base: '#8e1414', accent: '#ffffff', accent2: '#111111', pattern: { type: 'bandana', colors: ['#8e1414', '#ffffff', '#111111', '#ffffff'], opacity: 0.35 }, emblem: 'spade', font: '"Sedgwick Ave Display"', top: 'EAST SIDE', bottom: 'RED SET' },
  { id: 'blue', group: 'gang', name: 'Albastru bandana', base: '#123c84', accent: '#ffffff', accent2: '#0a1d40', pattern: { type: 'bandana', colors: ['#123c84', '#ffffff', '#0a1d40', '#ffffff'], opacity: 0.35 }, emblem: 'star', font: '"Sedgwick Ave Display"', top: 'WEST SIDE', bottom: 'BLUE SET' },
  { id: 'cartel', group: 'gang', name: 'Cartel (camo deșert)', base: '#8a7a55', accent: '#1b1b1b', accent2: '#e8d9b0', pattern: { type: 'camo', colors: ['#a39468', '#8a7a55', '#5e5236', '#d1c39a'], opacity: 1 }, emblem: 'skull', font: '"Rye"', top: 'EL CARTEL', bottom: 'SAN ANDREAS' },
  { id: 'triads', group: 'gang', name: 'Triade (roșu & aur)', base: '#7a0d12', accent: '#e8c341', accent2: '#111111', pattern: { type: 'tiger', colors: ['#7a0d12', '#4a080b', '#7a0d12', '#4a080b'], opacity: 0.4 }, emblem: 'flame', font: '"Pirata One"', top: 'TRIADS', bottom: 'CHINATOWN' },
  { id: 'military', group: 'gang', name: 'Militar (camo pădure)', base: '#3d4a2c', accent: '#e8e2c8', accent2: '#111111', pattern: { type: 'camo', colors: ['#3d4a2c', '#6b6b3a', '#2a2219', '#a39468'], opacity: 1 }, emblem: 'crosshair', font: '"Black Ops One"', top: 'TASK FORCE', bottom: 'ALPHA' },
];
