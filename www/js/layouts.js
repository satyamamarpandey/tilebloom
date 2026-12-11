// Board layouts. Each layer is an ASCII map where '#' is a tile.
// Coordinates are stored in half-tile units so layers can sit half a tile
// over the one below (dx/dy are offsets in half-tile units).
// The "Turtle" is the traditional public-domain mahjong solitaire layout;
// the rest are original designs made for portrait phone screens.

const RAW = [
  {
    id: 'sprout', name: 'Sprout',
    layers: [
      { map: ['######', '######', '######', '######'] },
      { dx: 2, dy: 2, map: ['####', '####'] },
    ],
  },
  {
    id: 'lantern', name: 'Lantern',
    layers: [
      { map: ['  ##  ', ' #### ', '######', '######', '######', '######', ' #### ', '  ##  '] },
      { dx: 2, dy: 4, map: ['####', '####', '####', '####'] },
      { dx: 4, dy: 6, map: ['##', '##'] },
    ],
  },
  {
    id: 'diamond', name: 'Diamond',
    layers: [
      { map: ['   ##   ', '  ####  ', ' ###### ', '########', '########', ' ###### ', '  ####  ', '   ##   '] },
      { map: ['        ', '   ##   ', '  ####  ', '  ####  ', '  ####  ', '  ####  ', '   ##   '] },
      { map: ['        ', '        ', '   ##   ', '   ##   ', '   ##   ', '   ##   '] },
      { dx: 1, map: ['        ', '        ', '        ', '   #    ', '   #    '] },
    ],
  },
  {
    id: 'butterfly', name: 'Butterfly',
    layers: [
      { map: ['##    ##', '###  ###', '########', ' ###### ', ' ###### ', '########', '###  ###', '##    ##'] },
      { map: ['        ', ' #    # ', ' ##  ## ', '  ####  ', '  ####  ', ' ##  ## ', ' #    # '] },
      { map: ['        ', '        ', '        ', '   ##   ', '   ##   '] },
    ],
  },
  {
    id: 'fortress', name: 'Fortress',
    layers: [
      { map: ['########', '##    ##', '# #### #', '# #### #', '# #### #', '# #### #', '##    ##', '########'] },
      { map: ['        ', '        ', '  ####  ', '  ####  ', '  ####  ', '  ####  '] },
      { dx: 2, map: ['      ', '      ', '  ##  ', '  ##  ', '  ##  ', '  ##  '] },
    ],
  },
  {
    id: 'tower', name: 'Tower',
    layers: [
      { map: Array(10).fill('######') },
      { dx: 2, dy: 2, map: Array(8).fill('####') },
      { dx: 4, dy: 4, map: Array(6).fill('##') },
      { dx: 5, dy: 5, map: Array(4).fill('#') },
    ],
  },
  {
    id: 'pyramid', name: 'Pyramid',
    layers: [
      { map: Array(7).fill('######') },
      { dx: 1, dy: 1, map: Array(6).fill('#####') },
      { dx: 2, dy: 2, map: Array(5).fill('####') },
      { dx: 3, dy: 3, map: Array(4).fill('###') },
      { dx: 4, dy: 4, map: Array(3).fill('##') },
      { dx: 5, dy: 5, map: Array(2).fill('#') },
    ],
  },
  { id: 'heart', name: 'Heart', layers: [{map:[' ##  ## ','########','########','########',' ###### ','  ####  ','   ##   ']},{map:['        ',' ##  ## ',' ###### ','  ####  ','   ##   ']},{map:['        ','        ','  ####  ','   ##   ']}] },
  { id: 'hourglass', name: 'Hourglass', layers: [{map:['########',' ###### ','  ####  ','   ##   ','   ##   ','  ####  ',' ###### ','########']},{map:[' ###### ','  ####  ','        ','        ','        ','        ','  ####  ',' ###### ']},{map:['  ####  ','        ','        ','        ','        ','        ','        ','  ####  ']}] },
  { id: 'cross', name: 'Cross', layers: [{map:['  ####  ','  ####  ','########','########','########','########','  ####  ','  ####  ']},{map:['   ##   ','   ##   ','   ##   ','########','########','   ##   ','   ##   ','   ##   ']},{map:['        ','        ','        ','   ##   ','   ##   ']}] },
  { id: 'bridge', name: 'Bridge', layers: [{map:['##        ##','############','############','##        ##']},{map:['            ',' ########## ',' ########## ']},{map:['            ','   ######   ','   ######   ']},{map:['            ','     ##     ','     ##     ']}] },
  { id: 'ziggurat', name: 'Ziggurat', layers: [{map:Array(8).fill('########')},{dx:2,dy:2,map:Array(6).fill('######')},{dx:4,dy:4,map:Array(4).fill('####')},{dx:6,dy:6,map:Array(2).fill('##')}] },
  { id: 'towers', name: 'Twin Towers', layers: [{map:[...Array(9).fill('###  ###'),'########']},{dx:1,map:[' ', ...Array(7).fill('##    ##')]},{dx:1,map:['  ','  ',...Array(5).fill(' #    # ')]}] },
  { id: 'snake', name: 'Snake', layers: [{map:['########','########','##      ','##      ','########','########','      ##','      ##','########','########']},{map:[' ###### ','        ','        ','        ',' ###### ','        ','        ','        ',' ###### ']},{map:['  ####  ','        ','        ','        ','  ####  ','        ','        ','        ','  ####  ']}] },
  { id: 'ring', name: 'Ring', layers: [{map:[' ###### ','########','##    ##','##    ##','##    ##','##    ##','########',' ###### ']},{map:['  ####  ',' ##  ## ',' #    # ',' #    # ',' #    # ',' #    # ',' ##  ## ','  ####  ']}] },
  { id: 'arrow', name: 'Arrow', layers: [{map:['   ##   ','  ####  ',' ###### ','########','   ##   ','   ##   ','   ##   ','   ##   ','  ####  ',' ###### ']},{map:['        ','   ##   ','   ##   ','   ##   ','   ##   ','   ##   ','   ##   ','   ##   ','        ','  ####  ']},{map:['        ','        ','   ##   ','   ##   ','   ##   ','   ##   ','   ##   ']}] },
  { id: 'crown', name: 'Crown', layers: [{map:['#  ##  #','## ## ##','########','########','########',' ###### ']},{map:['        ','   ##   ',' ###### ',' ###### ',' ###### ']},{map:['        ','        ','        ','  ####  ','  ####  ']}] },
  { id: 'cloud', name: 'Cloud', layers: [{map:['  ##  ##  ',' ######## ','##########','##########',' ######## ']},{dx:1,dy:1,map:['  ######  ',' ######## ','  ######  ']},{dx:2,dy:2,map:['   ##   ','  ####  ']}] },
  { id: 'fish', name: 'Koi', layers: [{map:['  ####   #','#######  #','##########','##########','#######  #','  ####   #']},{map:['          ',' #####    ',' ######   ',' ######   ',' #####    ']},{map:['          ','          ','  ###     ','  ###     ']}] },
  { id: 'castle', name: 'Castle', layers: [{map:['# # ## # #','##########','##########','##  ##  ##','##########','##########']},{map:['          ','##########','##      ##','##      ##','##      ##','##########']},{map:['          ','#        #','#        #','          ','#        #','#        #']}] },
  { id: 'flower', name: 'Lotus', layers: [{map:['   ##   ','  ####  ','## ## ##','########','########','## ## ##','  ####  ','   ##   ']},{map:['        ','   ##   ','  ####  ',' ###### ',' ###### ','  ####  ','   ##   ']},{map:['        ','        ','   ##   ','  ####  ','  ####  ','   ##   ']},{map:['        ','        ','        ','   ##   ','   ##   ']}] },
];

function fromMaps(def) {
  const tiles = [];
  def.layers.forEach((layer, z) => {
    const dx = layer.dx || 0, dy = layer.dy || 0;
    layer.map.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] === '#') tiles.push({ x: c * 2 + dx, y: r * 2 + dy, z });
      }
    });
  });
  return tiles;
}

// Classic 144-tile turtle, built from tile-unit rows.
function turtle() {
  const t = [];
  const row = (z, y, c0, c1) => { for (let c = c0; c <= c1; c++) t.push({ x: c * 2, y: y * 2, z }); };
  [[0, 1, 12], [1, 3, 10], [2, 2, 11], [3, 1, 12], [4, 1, 12], [5, 2, 11], [6, 3, 10], [7, 1, 12]]
    .forEach(([y, a, b]) => row(0, y, a, b));
  t.push({ x: 0, y: 7, z: 0 }, { x: 26, y: 7, z: 0 }, { x: 28, y: 7, z: 0 });
  for (let y = 1; y <= 6; y++) row(1, y, 4, 9);
  for (let y = 2; y <= 5; y++) row(2, y, 5, 8);
  for (let y = 3; y <= 4; y++) row(3, y, 6, 7);
  t.push({ x: 13, y: 7, z: 4 });
  return t;
}

// Procedural boards: a random left/right-symmetric footprint, with each upper
// layer resting on the one below. Seeded, so level N always gets the same board.
// With exact = true the board is generated a little larger and then trimmed to exactly targetTiles
// (an even number) by lifting uncovered tiles from the top, mirrored pairs first, so a level's tile
// count can follow its difficulty precisely.
export function proceduralLayout(seed, targetTiles, rand, { exact = false } = {}) {
  for (let attempt = 0; attempt < 40; attempt++) {
    // 6..8 columns (8..10 for the big exact-size boards of the late levels)
    const w = 6 + Math.floor(rand() * 3) + (exact && targetTiles > 96 ? 2 : 0);
    const h = Math.max(6, Math.min(10, Math.round(targetTiles / (w * (exact ? 1.5 : 1.9)))));
    const half = Math.ceil(w / 2);
    const grid = [];
    for (let r = 0; r < h; r++) {
      const row = [];
      for (let c = 0; c < half; c++) row.push(rand() < 0.82 ? 1 : 0);
      const full = w % 2 ? row.concat(row.slice(0, -1).reverse()) : row.concat(row.slice().reverse());
      grid.push(full);
    }
    const layers = [grid];
    // stack: a cell can hold a tile when the cell below exists; thin it out
    while (layers.length < 5) {
      const below = layers[layers.length - 1];
      const keep = 0.55 + rand() * 0.3;
      const next = below.map((row, r) => row.map((v, c) => {
        if (!v) return 0;
        const m = w - 1 - c; // mirror column decides for both sides
        const key = Math.min(c, m);
        const inner = r > 0 && r < h - 1 && key > 0;
        return inner && hashRand(seed, layers.length, r, key) < keep ? 1 : 0;
      }));
      if (next.flat().reduce((a, b) => a + b, 0) < 2) break;
      layers.push(next);
    }
    const tiles = [];
    layers.forEach((g, z) => g.forEach((row, r) => row.forEach((v, c) => { if (v) tiles.push({ x: c * 2, y: r * 2, z }); })));
    if (tiles.length % 2) {
      // drop the highest tile in the centre line to keep the count even
      let best = -1;
      tiles.forEach((t, i) => { if (best < 0 || t.z > tiles[best].z) best = i; });
      tiles.splice(best, 1);
    }
    if (exact) {
      if (tiles.length >= targetTiles && tiles.length <= targetTiles * 1.6) {
        return { id: `gen-${seed}`, name: 'Mystery', tiles: trimTo(tiles, targetTiles, (w - 1) * 2), generated: true };
      }
    } else if (tiles.length >= targetTiles * 0.7 && tiles.length <= targetTiles * 1.35) {
      return { id: `gen-${seed}`, name: 'Mystery', tiles, generated: true };
    }
  }
  return null;
}

// Remove uncovered tiles, highest layer first and outermost first, keeping left/right mirror pairs
// together, until `count` remain. Never removes a tile that another tile rests on.
function trimTo(tiles, count, mirrorX) {
  const out = tiles.slice();
  const key = (t) => `${t.x},${t.y},${t.z}`;
  while (out.length > count) {
    const at = new Set(out.map(key));
    const open = out.filter((t) => !at.has(`${t.x},${t.y},${t.z + 1}`));
    open.sort((a, b) => b.z - a.z || Math.abs(b.x - mirrorX / 2) - Math.abs(a.x - mirrorX / 2) || a.y - b.y || a.x - b.x);
    const t = open[0];
    const m = out.find((u) => u !== t && u.x === mirrorX - t.x && u.y === t.y && u.z === t.z);
    const drop = m && out.length - 2 >= count ? [t, m] : [t];
    for (const d of drop) out.splice(out.indexOf(d), 1);
  }
  return out;
}

function hashRand(seed, a, b, c) {
  let h = (seed ^ (a * 374761393) ^ (b * 668265263) ^ (c * 2147483647)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const LAYOUTS = [
  ...RAW.map((d) => ({ id: d.id, name: d.name, tiles: fromMaps(d) })),
  { id: 'turtle', name: 'Turtle', tiles: turtle() },
].sort((a, b) => a.tiles.length - b.tiles.length);

export function layoutById(id) {
  return LAYOUTS.find((l) => l.id === id) || LAYOUTS[0];
}
