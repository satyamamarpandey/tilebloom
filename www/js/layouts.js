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

export const LAYOUTS = [
  ...RAW.map((d) => ({ id: d.id, name: d.name, tiles: fromMaps(d) })),
  { id: 'turtle', name: 'Turtle', tiles: turtle() },
].sort((a, b) => a.tiles.length - b.tiles.length);

export function layoutById(id) {
  return LAYOUTS.find((l) => l.id === id) || LAYOUTS[0];
}
