// Inline SVG icons (DESIGN-v6 §8): one family, 24×24 grid, 1.75 px round strokes, currentColor, and at most
// one small solid part per icon (F). Strings only; fillIcons(root) is the one helper that touches a DOM.
const svg = (body) => `<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const F = 'fill="currentColor" stroke="none"';

export const ICONS = {
  // the fifteen games
  spin: svg(`<path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.7"/><path d="M17.2 3.2v3.4h-3.4"/><circle ${F} cx="12" cy="12" r="1.6"/>`),
  glow: svg(`<rect x="4" y="4" width="7" height="7" rx="2"/><rect ${F} x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>`),
  vine: svg('<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><path d="M10.2 17.3 12 13.2l1.8 4.1M10.9 16h2.2"/>'),
  sum: svg('<path d="M4.5 8.5h6M7.5 5.5v6"/><path d="M14 7h5.5M14 10h5.5"/><path d="M5.4 15.4l4.2 4.2M9.6 15.4l-4.2 4.2"/><path d="M14 17.5h5.5"/>'),
  sudoku: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9.33 4v16M14.67 4v16M4 9.33h16M4 14.67h16"/>'),
  drift: svg('<path d="M10.5 18 15 6l4.5 12M12.2 14h5.6"/><path d="M3.5 8.5h4M2.5 12.5h4.5M3.5 16.5h3"/>'),
  ink: svg('<path d="M12 3.5c3.2 3.9 5.5 6.7 5.5 10a5.5 5.5 0 0 1-11 0c0-3.3 2.3-6.1 5.5-10z"/><path d="M9.5 14a2.5 2.5 0 0 0 2.5 2.5"/>'),
  path: svg('<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h6.5a3 3 0 0 1 0 6h-5a3 3 0 0 0 0 6H16"/>'),
  forge: svg('<rect x="4" y="12" width="7" height="7" rx="2"/><rect x="13" y="12" width="7" height="7" rx="2"/><path d="M12 3.5v6M9 6.5h6"/>'),
  stones: svg('<ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="12" cy="12" rx="3" ry="2"/><ellipse cx="18" cy="6" rx="3" ry="2"/>'),
  piece: svg('<path d="M11 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5V13"/><rect x="14" y="4" width="6" height="6" rx="1.5" stroke-dasharray="2 2.2"/>'),
  odd: svg(`<circle cx="7.5" cy="7.5" r="3"/><circle cx="16.5" cy="7.5" r="3"/><circle cx="7.5" cy="16.5" r="3"/><rect ${F} x="13.7" y="13.7" width="5.6" height="5.6" rx="1.2" transform="rotate(45 16.5 16.5)"/>`),
  chain: svg('<rect x="3.5" y="8.5" width="10" height="7" rx="3.5"/><rect x="10.5" y="8.5" width="10" height="7" rx="3.5"/>'),
  twin: svg('<rect x="3.5" y="6" width="9" height="12" rx="2"/><rect x="11.5" y="6" width="9" height="12" rx="2"/>'),
  nextup: svg('<path d="M4 19v-4M9 19v-7M14 19V9"/><path d="M19 19V5M16.5 7.5 19 5l2.5 2.5"/>'),
  // the six skills (progress.js SKILLS); memory's is `grid`, below
  eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  bolt: svg('<path d="M13 3 5.5 13.5h6L11 21l7.5-10.5h-6z"/>'),
  swap: svg('<path d="M4.5 8.5h14M15.5 5.5l3 3-3 3"/><path d="M19.5 15.5h-14M8.5 12.5l-3 3 3 3"/>'),
  nodes: svg('<circle cx="6" cy="6.5" r="2.2"/><circle cx="18" cy="6.5" r="2.2"/><circle cx="12" cy="17.5" r="2.2"/><path d="M8.2 6.5h7.6M7.1 8.4l3.8 7.2M16.9 8.4l-3.8 7.2"/>'),
  text: svg('<path d="M3 18 7.5 7l4.5 11M4.7 14.5h5.6"/><path d="M13.5 18 17 9.5l3.5 8.5M14.8 15.3h4.4"/>'),
  // tabs and chrome
  today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  games: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>'),
  me: svg('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.6-3.4 3.4-5.5 7-5.5s6.4 2.1 7 5.5"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), // a bare tick, for cells and small discs
  done: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.8 2.8L16.2 9.5"/>'), // a tick in a circle ("Done")
  close: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  chevronR: svg('<path d="M9 5.5 15.5 12 9 18.5"/>'),
  chevronD: svg('<path d="M5.5 9 12 15.5 18.5 9"/>'),
  back: svg('<path d="M15 5.5 8.5 12 15 18.5"/>'),
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  redo: svg('<path d="M4.5 12a7.5 7.5 0 1 0 2.6-5.7"/><path d="M6.8 3.2v3.4h3.4"/>'),
  play: svg(`<path ${F} d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7z"/>`),
  pause: svg('<path d="M9 6v12M15 6v12" stroke-width="2.2"/>'),
  help: svg(`<circle cx="12" cy="12" r="9"/><path d="M9.7 9.5a2.4 2.4 0 1 1 3.5 2.1c-.8.5-1.2 1-1.2 1.9"/><circle ${F} cx="12" cy="16.7" r="1.1"/>`),
  info: svg(`<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle ${F} cx="12" cy="7.7" r="1.1"/>`),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  heart: svg('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" fill="currentColor"/>'),
  star: svg('<path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.5 1.2 6.4L12 17.1l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z" fill="currentColor"/>'),
  starOutline: svg('<path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.5 1.2 6.4L12 17.1l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z"/>'),
  lock: svg(`<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><circle ${F} cx="12" cy="15.2" r="1.3"/>`),
  share: svg('<circle cx="6" cy="12" r="2.5"/><circle cx="17.5" cy="6" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="M8.2 10.8l7-3.6M8.2 13.2l7 3.6"/>'),
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5.5H5v1.5a3 3 0 0 0 3 3M16 5.5h3v1.5a3 3 0 0 1-3 3M12 13v4M8.5 20h7M9.5 17h5"/>'),
  calendar: svg('<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'),
  flame: svg('<path d="M12 21a6 6 0 0 0 6-6c0-3.5-2.5-5.5-3.5-8.5-1.5 1-2.5 2.5-2.8 4-1-.6-1.7-1.8-1.7-3.5C7.5 9 6 11.5 6 15a6 6 0 0 0 6 6z"/>'),
  drop: svg('<path d="M12 3.5c3.2 3.9 5.5 6.7 5.5 10a5.5 5.5 0 0 1-11 0c0-3.3 2.3-6.1 5.5-10z" fill="currentColor"/>'),
  chart: svg('<path d="M4 20h16"/><path d="M7 20v-6M12 20V6M17 20v-9"/>'),
  settings: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  map: svg('<path d="M9 4.5 4 6.5v13l5-2 6 2 5-2v-13l-5 2z"/><path d="M9 4.5v13M15 6.5v13"/>'),
  flag: svg('<path d="M6 20.5V4"/><path d="M6 4.5h11.5l-2.5 4 2.5 4H6"/>'),
  medal: svg('<circle cx="12" cy="15" r="5.5"/><path d="M9 10.3 6.5 3.5h3.5l2 5M15 10.3l2.5-6.8H14l-2 5"/>'),
  turn: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.7"/><path d="M17.2 3.2v3.4h-3.4"/>'),
  shuffle: svg('<path d="M3.5 7h3c4.5 0 6.5 10 11 10h3"/><path d="M3.5 17h3c1.6 0 2.8-1.3 3.8-3M13.7 10c1-1.7 2.2-3 3.8-3h3"/><path d="M18 4.5l2.5 2.5-2.5 2.5M18 14.5l2.5 2.5-2.5 2.5"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.8.6 1.1 1.3 1.1 2.2h5c0-.9.3-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>'),
  target: svg(`<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle ${F} cx="12" cy="12" r="1.5"/>`),
  sparkle: svg('<path d="M11 4l1.9 5.1L18 11l-5.1 1.9L11 18l-1.9-5.1L4 11l5.1-1.9z"/><path d="M18.5 15.5v4M16.5 17.5h4"/>'),
  infinity: svg('<path d="M12 12c-2-2.7-3.8-4-5.5-4a4 4 0 0 0 0 8c1.7 0 3.5-1.3 5.5-4zm0 0c2 2.7 3.8 4 5.5 4a4 4 0 0 0 0-8c-1.7 0-3.5 1.3-5.5 4z"/>'),
  alert: svg(`<path d="M12 4 3 19.5h18z"/><path d="M12 10v4.5"/><circle ${F} cx="12" cy="17" r="1"/>`),
  // settings rows
  appearance: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2"/>'),
  palette: svg(`<circle cx="12" cy="12" r="9"/><circle ${F} cx="12" cy="12" r="3.5"/>`),
  sound: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'),
  vib: svg('<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 9v6M19.5 9v6"/>'),
  contrast: svg(`<circle cx="12" cy="12" r="9"/><path ${F} d="M12 3a9 9 0 0 1 0 18z"/>`),
  motion: svg('<path d="M3 8h10a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h6"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
  shield: svg('<path d="M12 3.5l7.5 2.8v5.5c0 4.2-3.1 7.5-7.5 8.7-4.4-1.2-7.5-4.5-7.5-8.7V6.3z"/><path d="M9 12l2.2 2.2L15.2 10"/>'),
  download: svg('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4.5 17v2.5h15V17"/>'),
  upload: svg('<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4.5 17v2.5h15V17"/>'),
  trash: svg('<path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l.9 13h9.2l.9-13"/>'),
};
// second names for the same drawing
for (const [name, of] of Object.entries({ grid: 'games', tick: 'check', gear: 'settings', volume: 'sound', vibrate: 'vib', textSize: 'text' })) ICONS[name] = ICONS[of];

// Fill every empty `.ic-slot[data-icon]` under root with its SVG.
export function fillIcons(root) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('.ic-slot[data-icon]').forEach((el) => {
    if (!el.firstElementChild) el.innerHTML = ICONS[el.dataset.icon] || '';
  });
}
