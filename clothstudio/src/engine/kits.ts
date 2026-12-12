// Kituri de gang: culori, model și petec pe spate, aplicate dintr-un click. Totul se poate edita după aceea.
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
  top: string;     // rockerul de sus
  bottom: string;  // rockerul de jos
}

export const GANG_KITS: GangKit[] = [
  { id: 'purple', name: 'Violet & aur', base: '#3b1458', accent: '#e8c341', accent2: '#ffffff', emblem: 'crown', font: '"UnifrakturCook"', top: 'BALLAS', bottom: 'GROVE ST. SOUTH' },
  { id: 'green', name: 'Verde Grove', base: '#1f5e2a', accent: '#ffffff', accent2: '#0e2f15', pattern: { type: 'bandana', colors: ['#1f5e2a', '#ffffff', '#0e2f15', '#ffffff'], opacity: 0.25 }, emblem: 'star', font: '"Pirata One"', top: 'FAMILIES', bottom: 'GROVE STREET' },
  { id: 'yellow', name: 'Galben Vagos', base: '#d9a400', accent: '#111111', accent2: '#ffffff', emblem: 'skull', font: '"UnifrakturCook"', top: 'VAGOS', bottom: 'LOS SANTOS' },
  { id: 'red', name: 'Roșu bandana', base: '#8e1414', accent: '#ffffff', accent2: '#111111', pattern: { type: 'bandana', colors: ['#8e1414', '#ffffff', '#111111', '#ffffff'], opacity: 0.35 }, emblem: 'spade', font: '"Sedgwick Ave Display"', top: 'EAST SIDE', bottom: 'RED SET' },
  { id: 'blue', name: 'Albastru bandana', base: '#123c84', accent: '#ffffff', accent2: '#0a1d40', pattern: { type: 'bandana', colors: ['#123c84', '#ffffff', '#0a1d40', '#ffffff'], opacity: 0.35 }, emblem: 'star', font: '"Sedgwick Ave Display"', top: 'WEST SIDE', bottom: 'BLUE SET' },
  { id: 'mafia', name: 'Mafia (negru & aur)', base: '#111114', accent: '#d4af37', accent2: '#f5e6b3', emblem: 'crown', font: '"UnifrakturCook"', top: 'FAMIGLIA', bottom: 'LOS SANTOS' },
  { id: 'cartel', name: 'Cartel (camo deșert)', base: '#8a7a55', accent: '#1b1b1b', accent2: '#e8d9b0', pattern: { type: 'camo', colors: ['#a39468', '#8a7a55', '#5e5236', '#d1c39a'], opacity: 1 }, emblem: 'skull', font: '"Rye"', top: 'EL CARTEL', bottom: 'SAN ANDREAS' },
  { id: 'mc', name: 'Moto club', base: '#141414', accent: '#ffffff', accent2: '#b01e23', emblem: 'wings', font: '"Metal Mania"', top: 'IRON SAINTS', bottom: 'LOS SANTOS' },
  { id: 'triads', name: 'Triade (roșu & aur)', base: '#7a0d12', accent: '#e8c341', accent2: '#111111', pattern: { type: 'tiger', colors: ['#7a0d12', '#4a080b', '#7a0d12', '#4a080b'], opacity: 0.4 }, emblem: 'flame', font: '"Pirata One"', top: 'TRIADS', bottom: 'CHINATOWN' },
  { id: 'military', name: 'Militar (camo pădure)', base: '#3d4a2c', accent: '#e8e2c8', accent2: '#111111', pattern: { type: 'camo', colors: ['#3d4a2c', '#6b6b3a', '#2a2219', '#a39468'], opacity: 1 }, emblem: 'crosshair', font: '"Black Ops One"', top: 'TASK FORCE', bottom: 'ALPHA' },
];
