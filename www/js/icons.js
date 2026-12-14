// Inline SVG icons: 24×24, 2px round strokes, currentColor. DESIGN-v3 §1.4. Owner: WP1.
// Strings only; fillIcons(root) is the one helper that touches a DOM it is handed.
const svg = (body) => `<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  spin: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/><path d="M19 4v4h-4"/>'),
  glow: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="3" y="14" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  sum: svg('<path d="M5 8h6M8 5v6"/><path d="M14 8h5"/><path d="M5 16h6"/><path d="M14 14l5 5M19 14l-5 5"/>'),
  ink: svg('<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>'),
  odd: svg('<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><rect x="15.5" y="15.5" width="5" height="5" rx="1" fill="currentColor"/>'),
  nextup: svg('<path d="M3 17l4-4 3 3 5-6"/><path d="M17 6h4v4"/><path d="M21 6l-6 6"/>'),
  // 3.3 games (DESIGN-v3.3 §5.2): letters on water, stepping stones, a turned twin; 4.0 Letter Lock: a lock with a letter
  vine: svg('<rect x="4" y="10" width="16" height="11.5" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M9.4 19l2.6-6 2.6 6M10.3 17h3.4"/>'),
  drift: svg('<path d="M2.5 19c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 7 0"/><path d="M4.5 14.5l3-9 3 9M5.6 11.5h3.8"/><path d="M14 5.5v9M14 10.5a2.5 2.5 0 1 1 0 .1"/>'),
  stones: svg('<circle cx="6" cy="18" r="3"/><circle cx="12.5" cy="11" r="2.5"/><circle cx="18.5" cy="5" r="2.5" fill="currentColor"/><path d="M8.4 15.6l2-2.2M14.6 9l1.9-2" stroke-dasharray="1.5 2"/>'),
  twin: svg('<path d="M3 3h4.5v8H12v4.5H3z"/><path d="M21 21h-4.5v-8H12V8.5h9z" fill="currentColor" fill-opacity=".3"/>'),
  // 5.0 (DESIGN-v5 §6): a 2×2-box grid with a number
  sudoku: svg('<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M12 3v18M3 12h18"/><path d="M6.5 6.2h2.2v4"/><path d="M15.5 14.5h2.2a1 1 0 0 1 0 2h-1.4 1.4a1 1 0 0 1 0 2h-2.2"/>'),
  piece: svg('<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" fill="currentColor" fill-opacity=".3"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" fill="currentColor" fill-opacity=".3"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" stroke-dasharray="2.2 2"/>'),
  chain: svg('<rect x="2.5" y="6" width="8" height="12" rx="2"/><rect x="13.5" y="6" width="8" height="12" rx="2" fill="currentColor" fill-opacity=".3"/><path d="M5 12h3M6.5 10.5v3M16 12h3"/>'),
  forge: svg('<rect x="3" y="13" width="7" height="8" rx="1.5"/><rect x="14" y="13" width="7" height="8" rx="1.5"/><path d="M8 8h8M12 4v8" stroke-width="2.4"/>'),
  path: svg('<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M7.5 7.5h9v4.5h-9v4.5h9" stroke-width="2.6"/><circle cx="7.5" cy="7.5" r="1.6" fill="currentColor"/>'),
  eye: svg('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  grid: svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'),
  bolt: svg('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
  swap: svg('<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>'),
  nodes: svg('<circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><path d="M7 6h10M6 8l5 8M18 8l-5 8"/>'),
  flame: svg('<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8a7 7 0 0 0 7 7z"/>'),
  snow: svg('<path d="M12 2v20M4 7l16 10M20 7L4 17"/>'),
  heart: svg('<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" fill="currentColor"/>'),
  pause: svg('<path d="M9 5v14M15 5v14"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  star: svg('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="currentColor"/>'),
  check: svg('<path d="M5 12l5 5 9-10"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  map: svg('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>'),
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  bloom: svg('<circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M12 9.4C10 6 10.6 3 12 3s2 3 0 6.4zM14.5 11.2c2.2-3.2 5-4 5.5-2.7s-2 3.3-5.5 2.7zM13.6 14.3c3.7 1 5.2 3.6 4 4.4s-3.4-1-4-4.4zM10.4 14.3c-.6 3.4-2.8 5.2-4 4.4s.3-3.4 4-4.4zM9.5 11.2C6 11.8 3.5 9.8 4 8.5s3.3-.5 5.5 2.7z" fill="currentColor"/>'),
  drop: svg('<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z" fill="currentColor"/>'),
  text: svg('<path d="M4 18L9 6l5 12M6 14h6"/><path d="M15 18v-5a3 3 0 0 1 6 0v5M21 15h-6"/>'),
  turn: svg('<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>'),
  // v3 (DESIGN-v3 §1.4)
  home: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>'),
  path: svg('<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>'),
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8 20h8M9.5 17h5"/>'),
  share: svg('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
  shuffle: svg('<path d="M3 7h3.5c4.5 0 6.5 10 11 10H21"/><path d="M3 17h3.5c1.6 0 2.8-1.3 3.8-3M13.7 10c1-1.7 2.2-3 3.8-3H21"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.8.6 1.1 1.3 1.1 2.2h5c0-.9.3-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  zoomIn: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M11 8v6M8 11h6"/>'),
  zoomOut: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M8 11h6"/>'),
  pan: svg('<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
  restart: svg('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  chevronR: svg('<path d="M9 5l7 7-7 7"/>'),
  chevronD: svg('<path d="M5 9l7 7 7-7"/>'),
  crown: svg('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>'),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'),
  download: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>'),
  upload: svg('<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 17v3h16v-3"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'),
  sparkle: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  target: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  flag: svg('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
  infinity: svg('<path d="M12 12c-2-2.7-3.8-4-5.5-4a4 4 0 0 0 0 8c1.7 0 3.5-1.3 5.5-4zm0 0c2 2.7 3.8 4 5.5 4a4 4 0 0 0 0-8c-1.7 0-3.5 1.3-5.5 4z"/>'),
  textSize: svg('<path d="M3 19l5-13 5 13M4.8 14.5h6.4"/><path d="M14 19l3.5-8 3.5 8M15.2 16.5h4.6"/>'),
  contrast: svg('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>'),
  starOutline: svg('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
  // settings rows
  volume: svg('<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  vibrate: svg('<rect x="8" y="3" width="8" height="18" rx="2"/><path d="M4 8v8M20 8v8"/>'),
  palette: svg('<path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-1-.8-1.4-.8-2.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.5-4-8.2-9-8.2z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor"/><circle cx="15.5" cy="7.5" r="1.2" fill="currentColor"/>'),
  motion: svg('<path d="M3 8h10a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h6"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  shield: svg('<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  hash: svg('<path d="M9 4L7 20M17 4l-2 16M4 9h16M3 15h16"/>'),
  dim: svg('<rect x="3" y="5" width="8" height="12" rx="2"/><rect x="13" y="7" width="8" height="12" rx="2" fill="currentColor" opacity=".35"/>'),
  play: svg('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  medal: svg('<circle cx="12" cy="15" r="6"/><path d="M8.5 10L6 3h4l2 5M15.5 10L18 3h-4l-2 5"/>'),
};

// Fill every empty `.ic-slot[data-icon]` under root with its SVG.
export function fillIcons(root) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('.ic-slot[data-icon]').forEach((el) => {
    if (!el.firstElementChild) el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}
