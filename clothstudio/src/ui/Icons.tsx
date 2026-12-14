// Iconițe simple, desenate cu linii (stil uniform, 24×24).
const P: Record<string, string> = {
  distort: 'M4 6l15-2-2 16L6 17z',
  transform: 'M5 5h4M5 5v4M19 5h-4M19 5v4M5 19h4M5 19v-4M19 19h-4M19 19v-4M9 9h6v6H9z',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  unlink: 'M15.5 14.5l3-3a4 4 0 0 0-5.66-5.66l-1 1M8.5 9.5l-3 3a4 4 0 0 0 5.66 5.66l1-1M4 4l16 16',
  rotate: 'M20 11a8 8 0 1 0-2.34 5.66M20 5v6h-6',
  columns: 'M4 5h7v14H4zM13 5h7v14h-7z',
  arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
  play: 'M7 4.5v15l12-7.5z',
  power: 'M12 3v8M7.1 6.6a7 7 0 1 0 9.8 0',
  wand: 'M4 20 15 9M14 4v2M18 6l-1.4 1.4M20 10h-2M18 14l-1.4-1.4M10 6 8.6 4.6M15 9l1-1',
  target: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  picker: 'M19 3a2 2 0 0 0-2.8 0l-2.7 2.7-1.4-1.4-1.4 1.4 1.4 1.4-7.4 7.4V18h3.5l7.4-7.4 1.4 1.4 1.4-1.4-1.4-1.4L21 5.8a2 2 0 0 0 0-2.8z',
  bucket: 'M5 11l6-6 8 8-6 6a2 2 0 0 1-2.8 0L5 13.8a2 2 0 0 1 0-2.8zM11 5l-2-2M20 17c0 1.1-.9 2-2 2s-2-.9-2-2c0-1.5 2-4 2-4s2 2.5 2 4z',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  unlock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2',
  hanger: 'M12 6a2 2 0 1 1 2 2c-1 .5-2 1.2-2 2.5M12 10.5 3 17h18l-9-6.5',
  brush: 'M14 4l6 6-8.5 8.5a3 3 0 0 1-4.2 0l-1.8-1.8a3 3 0 0 1 0-4.2L14 4zM4 20c1.5 0 3-.5 3-2',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z',
  undo: 'M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2',
  redo: 'M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h2',
  cube: 'M12 3 4 7.5v9L12 21l8-4.5v-9L12 3zM4 7.5 12 12l8-4.5M12 12v9',
  split: 'M4 5h16v14H4zM12 5v14',
  grid: 'M4 4h16v16H4zM4 12h16M12 4v16M8 4l-4 4M20 4 4 20M20 12l-8 8',
  body: 'M12 5a2 2 0 1 0 0-.01M8 9h8M12 9v6M9 21l3-6 3 6',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff: 'M3 3l18 18M10.6 6.1A9.9 9.9 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 4.4-1',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9.5a1.5 1.5 0 1 0 0-.01',
  shape: 'M12 3l2.6 5.6 6 .6-4.5 4 1.3 6L12 16l-5.4 3.2 1.3-6-4.5-4 6-.6L12 3z',
  palette: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5S14 15 15 15h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8zM7.5 11.5h.01M10 7.5h.01M15 7.5h.01',
  layers: 'M12 3 2 8l10 5 10-5-10-5zM2 13l10 5 10-5M2 17.5l10 5 10-5',
  plus: 'M12 5v14M5 12h14',
  chevron: 'M6 9l6 6 6-6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  save: 'M5 3h11l4 4v13H5zM8 3v6h8V3M8 21v-7h8v7',
  open: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H7l-4 9V7z',
  history: 'M4 12a8 8 0 1 0 2.3-5.6L4 9M4 4v5h5M12 8v4l3 2',
  male: 'M10 14a5 5 0 1 0 0-.01M14 10l6-6M15 4h5v5',
  female: 'M12 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 14v7M9 18h6',
  check: 'M5 12l5 5 9-10',
  warn: 'M12 4 2 20h20L12 4zM12 10v4M12 17h.01',
  flip: 'M12 3v18M8 7 3 12l5 5M16 7l5 5-5 5',
  mirror: 'M12 3v18M4 7l5 5-5 5V7zM20 7l-5 5 5 5V7z',
  crown: 'M3 18h18M4 16 3 7l5 4 4-6 4 6 5-4-1 9H4z',
  eraser: 'M8 20h12M4.5 15.5l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H7l-2.5-2.5z',
  dice: 'M5 4h14v16H5zM9 8h.01M15 8h.01M12 12h.01M9 16h.01M15 16h.01',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01',
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={P[name]} />
    </svg>
  );
}
