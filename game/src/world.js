// World generation for the Lantern Archipelago.
// Six hand-placed island biomes are carved with seeded fractal noise, then towns,
// roads, bridges, docks, landmarks, decor and spawn tables are laid over the terrain.
// The same seed always yields the same world, so routes can be learned and raced.
import { mulberry32, fbm, hash2, clamp, pick } from './rng.js';

export const TILE = 32;
export const W = 168, H = 124;                 // tiles
export const WORLD_W = W * TILE, WORLD_H = H * TILE;

export const T = {
  DEEP: 0, WATER: 1, SAND: 2, GRASS: 3, FOREST: 4, WHEAT: 5, DESERT: 6,
  SNOW: 7, SWAMP: 8, ROCK: 9, LAVA: 10, PATH: 11, BRIDGE: 12, PLAZA: 13, DOCK: 14,
};
export const WALKABLE = new Set([T.SAND, T.GRASS, T.FOREST, T.WHEAT, T.DESERT, T.SNOW, T.SWAMP, T.ROCK, T.PATH, T.BRIDGE, T.PLAZA, T.DOCK]);
export const SAILABLE = new Set([T.DEEP, T.WATER]);

// Island definitions: centre/radii in tiles, biome paints the interior.
const ISLANDS = [
  { cx: 72, cy: 58, rx: 42, ry: 30, biome: 'plains', name: 'Heartland' },
  { cx: 33, cy: 26, rx: 22, ry: 16, biome: 'forest', name: 'Pinefall Isle' },
  { cx: 133, cy: 26, rx: 24, ry: 17, biome: 'snow', name: 'Frostcap Isle' },
  { cx: 131, cy: 96, rx: 25, ry: 19, biome: 'desert', name: 'Saffron Isle' },
  { cx: 30, cy: 98, rx: 22, ry: 16, biome: 'swamp', name: 'Mire Isle' },
  { cx: 76, cy: 109, rx: 17, ry: 11, biome: 'volcano', name: 'Ember Isle' },
];

export const TOWNS = [
  { id: 'port', name: 'Port Lantern', x: 40, y: 64, biome: 'harbor', color: '#e4572e', roof: '#b83a2a', desc: 'Harbor of the courier guild, where every road begins at the tide.' },
  { id: 'pine', name: 'Pinehollow', x: 34, y: 27, biome: 'forest', color: '#2e7d4f', roof: '#5d4037', desc: 'Woodcutters and lantern-keepers under the oldest pines.' },
  { id: 'gold', name: 'Goldwheat', x: 86, y: 48, biome: 'plains', color: '#d9a441', roof: '#a9712c', desc: 'Windmills, market stalls and the richest wheat in the isles.' },
  { id: 'frost', name: 'Frostcap', x: 132, y: 27, biome: 'snow', color: '#5b8fd6', roof: '#3d5a80', desc: 'A snowbound lookout above the frozen strait.' },
  { id: 'saffron', name: 'Saffron Oasis', x: 130, y: 95, biome: 'desert', color: '#e09f3e', roof: '#9c6644', desc: 'Palm shade, spice traders and a spring that never dries.' },
  { id: 'mire', name: 'Mirewatch', x: 31, y: 97, biome: 'swamp', color: '#6a994e', roof: '#386641', desc: 'Stilt houses and fireflies over black, still water.' },
  { id: 'ember', name: 'Ember Shore', x: 76, y: 106, biome: 'volcano', color: '#bc4749', roof: '#6a040f', desc: 'Glassblowers who work by the volcano\u2019s own fire.' },
];

export const LANDMARKS = [
  { id: 'lighthouse', name: 'The First Lighthouse', x: 24, y: 78, kind: 'lighthouse' },
  { id: 'windmill', name: 'Old Mother Windmill', x: 96, y: 40, kind: 'windmill' },
  { id: 'falls', name: 'Veilwater Falls', x: 58, y: 34, kind: 'falls' },
  { id: 'stones', name: 'Standing Stones of Aurel', x: 66, y: 80, kind: 'stones' },
  { id: 'wreck', name: 'Wreck of the Paper Moon', x: 112, y: 74, kind: 'wreck' },
  { id: 'shrine', name: 'Shrine of the Seventh Tide', x: 148, y: 58, kind: 'shrine' },
  { id: 'arch', name: 'Sun Arch', x: 116, y: 106, kind: 'arch' },
  { id: 'peak', name: 'Frostcap Summit', x: 140, y: 16, kind: 'peak' },
];

const NPC_NAMES = ['Mira', 'Tomas', 'Sella', 'Bram', 'Yuna', 'Caspian', 'Odette', 'Fen', 'Liora', 'Pell', 'Anouk', 'Rurik', 'Tamsin', 'Ivo', 'Noor', 'Garrick', 'Elowen', 'Silas', 'Petra', 'Hollis'];
const NPC_ROLES = ['lantern-keeper', 'ferry hand', 'baker', 'mapmaker', 'fisher', 'stablemaster', 'glassblower', 'herbalist', 'millwright', 'storyteller'];
const NPC_LINES = [
  'The drowned roads still remember every courier who crossed them.',
  'Light all seven Great Lanterns and the straits will sing again.',
  'Wolves hunt the pine roads at dusk. Keep your sword loose.',
  'Sky-shards fall after storms. They are worth good coin.',
  'A horse on the causeway beats a boat against the tide, most days.',
  'Rain makes the swamp paths treacherous, but the fireflies love it.',
  'Deliver before the bell and the guild pays a speed bonus.',
  'The lighthouse keeper swears the Paper Moon wreck glows at night.',
  'Buy a sail upgrade before you try the long crossing east.',
  'Every town keeps one Great Lantern. Ours has been dark for years.',
];
const PARCELS = ['a crate of saffron glass', 'sealed tide-charts', 'a wedding lantern', 'winter medicines', 'a clockwork songbird', 'fresh ink and vellum', 'a jar of fireflies', 'the miller\u2019s ledger', 'spiced honey cakes', 'a navigator\u2019s brass compass', 'seed grain for spring', 'a letter that must not get wet'];

export function generateWorld(seed = 20261224) {
  const rng = mulberry32(seed);
  const terrain = new Uint8Array(W * H);
  const elev = new Float32Array(W * H);
  const biomeAt = new Array(W * H).fill('sea');

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let best = -1, bestBiome = 'sea';
    for (const isl of ISLANDS) {
      const dx = (x - isl.cx) / isl.rx, dy = (y - isl.cy) / isl.ry;
      const d = Math.sqrt(dx * dx + dy * dy);
      const n = fbm(x * 0.045, y * 0.045, seed % 997) * 0.42;
      const e = 1 - d + n - 0.16;
      if (e > best) { best = e; bestBiome = isl.biome; }
    }
    const i = y * W + x;
    elev[i] = best; biomeAt[i] = bestBiome;
    if (best < -0.14) terrain[i] = T.DEEP;
    else if (best < 0.015) terrain[i] = T.WATER;
    else if (best < 0.075) terrain[i] = T.SAND;
    else terrain[i] = biomeTile(bestBiome, x, y, best, seed);
  }

  const world = {
    seed, terrain, elev, biomeAt,
    decor: [], buildings: [], npcs: [], animals: [], enemies: [],
    shards: [], lanterns: [], stalls: [], fences: [], docks: [],
    towns: TOWNS.map(t => ({ ...t, px: t.x * TILE, py: t.y * TILE })),
    landmarks: LANDMARKS.map(l => ({ ...l, px: l.x * TILE, py: l.y * TILE })),
  };

  carveRoads(world);
  buildTowns(world, rng);
  scatterDecor(world, rng);
  placeShards(world, rng);
  spawnLife(world, rng);
  // Great Lanterns: one per town, on its plaza edge.
  world.lanterns = world.towns.map((t, i) => ({
    id: i, town: t.id, name: `Great Lantern of ${t.name}`,
    x: t.px + 3.2 * TILE, y: t.py - 2.6 * TILE, lit: false, flicker: rng() * 9,
  }));
  return world;
}

function biomeTile(biome, x, y, e, seed) {
  const n = fbm(x * 0.09 + 40, y * 0.09, (seed % 499) + 3);
  switch (biome) {
    case 'forest': return n > 0.42 ? T.FOREST : T.GRASS;
    case 'snow': return e > 0.52 && n > 0.45 ? T.ROCK : T.SNOW;
    case 'desert': return n > 0.68 ? T.ROCK : T.DESERT;
    case 'swamp': return n < 0.38 ? T.WATER : T.SWAMP;      // black pools in the mire
    case 'volcano': return e > 0.55 ? (n > 0.55 ? T.LAVA : T.ROCK) : T.ROCK;
    default: return n > 0.62 ? T.WHEAT : (n < 0.3 ? T.FOREST : T.GRASS);
  }
}

export const tileAt = (world, tx, ty) =>
  (tx < 0 || ty < 0 || tx >= W || ty >= H) ? T.DEEP : world.terrain[ty * W + tx];
export const tileAtPx = (world, px, py) => tileAt(world, Math.floor(px / TILE), Math.floor(py / TILE));
export const isWalkablePx = (world, px, py) => WALKABLE.has(tileAtPx(world, px, py));
export const isSailablePx = (world, px, py) => SAILABLE.has(tileAtPx(world, px, py));

// Roads between towns; over water they become timber causeway bridges, so the whole
// archipelago can be crossed on foot/horseback OR sailed around by boat.
const ROUTES = [
  ['port', 'gold'], ['gold', 'pine'], ['port', 'pine'], ['gold', 'frost'],
  ['gold', 'saffron'], ['port', 'mire'], ['port', 'ember'], ['ember', 'saffron'],
  ['mire', 'ember'], ['frost', 'saffron'],
];
function carveRoads(world) {
  const byId = Object.fromEntries(TOWNS.map(t => [t.id, t]));
  for (const [a, b] of ROUTES) {
    const A = byId[a], B = byId[b];
    const steps = Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) * 3);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      // gentle S-curve so roads feel surveyed, not ruled
      const bend = Math.sin(t * Math.PI) * 3.2 * (hash2(A.x, B.y) > 0.5 ? 1 : -1);
      const x = A.x + (B.x - A.x) * t + bend * Math.sin(t * Math.PI * 2) * 0.4;
      const y = A.y + (B.y - A.y) * t + bend * 0.55;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (Math.abs(ox) + Math.abs(oy) > 1 && s % 2) continue;
        const tx = Math.round(x + ox * 0.7), ty = Math.round(y + oy * 0.7);
        if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= H - 1) continue;
        const i = ty * W + tx, cur = world.terrain[i];
        if (cur === T.LAVA) continue;
        world.terrain[i] = (cur === T.DEEP || cur === T.WATER) ? T.BRIDGE : T.PATH;
      }
    }
  }
  // Docks reaching into the water at every coastal town.
  for (const t of TOWNS) {
    for (let d = 0; d < 7; d++) {
      const tx = t.x - 6 - d, ty = t.y + 3;
      if (tx < 1) break;
      const i = ty * W + tx;
      if (world.terrain[i] === T.DEEP || world.terrain[i] === T.WATER || d < 2) {
        world.terrain[i] = T.DOCK;
        if (d === 6) world.docks.push({ town: t.id, x: tx * TILE, y: ty * TILE });
      }
    }
  }
}

function buildTowns(world, rng) {
  for (const town of world.towns) {
    // plaza
    for (let oy = -4; oy <= 4; oy++) for (let ox = -5; ox <= 5; ox++) {
      const tx = town.x + ox, ty = town.y + oy;
      if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= H - 1) continue;
      const i = ty * W + tx;
      if (world.terrain[i] !== T.DEEP && world.terrain[i] !== T.WATER && world.terrain[i] !== T.LAVA)
        world.terrain[i] = (Math.abs(ox) === 5 || Math.abs(oy) === 4) ? T.PATH : T.PLAZA;
    }
    // ring of houses with varied roofs, chimneys and lit windows
    const spots = [[-8, -5], [-3, -6], [3, -6], [8, -5], [-9, 1], [9, 1], [-7, 6], [0, 7], [7, 6], [-12, -2], [12, -2], [5, -9]];
    spots.forEach(([ox, oy], k) => {
      if (k > 7 && rng() < 0.35) return;
      const bx = (town.x + ox) * TILE, by = (town.y + oy) * TILE;
      if (!isWalkablePx(world, bx, by) && tileAtPx(world, bx, by) !== T.SAND) return;
      world.buildings.push({
        x: bx, y: by, w: TILE * (2.1 + rng() * 0.9), h: TILE * (1.7 + rng() * 0.6),
        roof: k % 3 === 0 ? town.color : town.roof, wall: pick(rng, ['#f3e5cf', '#e8d8b8', '#dcc7a0', '#f6ead2', '#e2cfae']),
        chimney: rng() < 0.7, seed: rng() * 100, town: town.id,
        kind: k === 1 ? 'inn' : k === 4 ? 'shop' : k === 7 ? 'stable' : 'house',
      });
    });
    // market stalls on the plaza
    for (let s = 0; s < 3; s++) {
      world.stalls.push({
        x: town.px + (s - 1) * TILE * 3.1, y: town.py + TILE * 2.4,
        color: pick(rng, ['#e4572e', '#2a9d8f', '#e9c46a', '#9b5de5', '#ef476f']), seed: rng() * 9,
      });
    }
    // lantern posts around the plaza + along the dock
    for (const [ox, oy] of [[-5, -4], [5, -4], [-5, 4], [5, 4], [0, -4], [0, 4]])
      world.decor.push({ kind: 'lamp', x: (town.x + ox) * TILE, y: (town.y + oy) * TILE, seed: rng() * 9 });
    // floating lanterns bobbing in the harbor water west of town
    for (let k = 0; k < 7; k++) {
      const fx = town.px - TILE * (9 + rng() * 7), fy = town.py + (rng() - 0.5) * TILE * 13;
      if (isSailablePx(world, fx, fy)) world.decor.push({ kind: 'floatlamp', x: fx, y: fy, seed: rng() * 9 });
    }
    // fences / hedges
    for (let f = 0; f < 10; f++) {
      const fx = town.px + (rng() - 0.5) * TILE * 22, fy = town.py + (rng() - 0.5) * TILE * 16;
      if (isWalkablePx(world, fx, fy)) world.fences.push({ x: fx, y: fy, horiz: rng() < 0.5, len: 2 + Math.floor(rng() * 3) });
    }
  }
}

function scatterDecor(world, rng) {
  for (let ty = 2; ty < H - 2; ty++) for (let tx = 2; tx < W - 2; tx++) {
    const t = world.terrain[ty * W + tx];
    const x = tx * TILE + (hash2(tx, ty, 11) - 0.5) * 18;
    const y = ty * TILE + (hash2(tx, ty, 13) - 0.5) * 18;
    const r = hash2(tx, ty, 17);
    const nearTown = TOWNS.some(tw => Math.hypot(tw.x - tx, tw.y - ty) < 8);
    if (nearTown && r < 0.75) continue;
    if (t === T.FOREST && r < 0.62) world.decor.push({ kind: 'pine', x, y, s: 0.85 + r, seed: r * 99 });
    else if (t === T.GRASS && r < 0.16) world.decor.push({ kind: 'oak', x, y, s: 0.8 + r * 1.6, seed: r * 99 });
    else if (t === T.GRASS && r < 0.30) world.decor.push({ kind: 'flowers', x, y, seed: r * 99 });
    else if (t === T.WHEAT && r < 0.5) world.decor.push({ kind: 'wheat', x, y, seed: r * 99 });
    else if (t === T.DESERT && r < 0.09) world.decor.push({ kind: 'cactus', x, y, s: 0.8 + r * 2, seed: r * 99 });
    else if (t === T.SAND && r < 0.10 && world.biomeAt[ty * W + tx] !== 'snow' && world.biomeAt[ty * W + tx] !== 'forest') world.decor.push({ kind: 'palm', x, y, s: 0.9 + r, seed: r * 99 });
    else if (t === T.SNOW && r < 0.34) world.decor.push({ kind: 'snowpine', x, y, s: 0.85 + r, seed: r * 99 });
    else if (t === T.SWAMP && r < 0.30) world.decor.push({ kind: 'willow', x, y, s: 0.9 + r, seed: r * 99 });
    else if ((t === T.ROCK || t === T.SNOW) && r < 0.16) world.decor.push({ kind: 'rock', x, y, s: 0.7 + r * 1.8, seed: r * 99 });
    else if (t === T.PATH && r < 0.045) world.decor.push({ kind: 'lamp', x, y, seed: r * 99 });
    else if (t === T.BRIDGE && (tx + ty) % 4 === 0) world.decor.push({ kind: 'lamp', x, y, seed: r * 99 });
  }
  // landmark props
  for (const lm of world.landmarks) {
    if (lm.kind === 'stones') for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      world.decor.push({ kind: 'menhir', x: lm.px + Math.cos(a) * 74, y: lm.py + Math.sin(a) * 54, s: 1 + (k % 3) * 0.25, seed: k * 7 });
    }
    if (lm.kind === 'arch') world.decor.push({ kind: 'arch', x: lm.px, y: lm.py, s: 1.6, seed: 3 });
  }
}

function placeShards(world, rng) {
  let placed = 0, guard = 0;
  while (placed < 42 && guard++ < 4000) {
    const tx = 3 + Math.floor(rng() * (W - 6)), ty = 3 + Math.floor(rng() * (H - 6));
    const t = world.terrain[ty * W + tx];
    if (!WALKABLE.has(t) || t === T.PLAZA) continue;
    world.shards.push({ x: tx * TILE + 16, y: ty * TILE + 16, taken: false, seed: rng() * 9 });
    placed++;
  }
}

function spawnLife(world, rng) {
  let ni = 0;
  for (const town of world.towns) {
    const count = town.id === 'port' ? 6 : 4;
    for (let k = 0; k < count; k++) {
      world.npcs.push({
        name: NPC_NAMES[ni % NPC_NAMES.length], role: NPC_ROLES[ni % NPC_ROLES.length],
        line: NPC_LINES[ni % NPC_LINES.length], town: town.id,
        x: town.px + (rng() - 0.5) * TILE * 9, y: town.py + (rng() - 0.5) * TILE * 7,
        tx: 0, ty: 0, dir: rng() * Math.PI * 2, speed: 22 + rng() * 18, wait: rng() * 3,
        hue: Math.floor(rng() * 360), phase: rng() * 9, giver: k === 0,
      });
      ni++;
    }
    // sheep / deer near towns, gulls over harbors
    for (let k = 0; k < 4; k++) world.animals.push({
      kind: town.biome === 'snow' || town.biome === 'forest' ? 'deer' : 'sheep',
      x: town.px + (rng() - 0.5) * TILE * 20, y: town.py + (rng() - 0.5) * TILE * 15,
      dir: rng() * 6.28, speed: 14 + rng() * 12, wait: rng() * 4, phase: rng() * 9,
    });
  }
  for (let k = 0; k < 26; k++) world.animals.push({
    kind: 'bird', x: rng() * WORLD_W, y: rng() * WORLD_H,
    dir: rng() * 6.28, speed: 55 + rng() * 45, wait: 0, phase: rng() * 9,
  });
  for (let k = 0; k < 30; k++) {
    const tx = 3 + Math.floor(rng() * (W - 6)), ty = 3 + Math.floor(rng() * (H - 6));
    if (SAILABLE.has(world.terrain[ty * W + tx]))
      world.animals.push({ kind: 'fish', x: tx * TILE, y: ty * TILE, dir: rng() * 6.28, speed: 20, wait: rng() * 5, phase: rng() * 9 });
  }
  // Wolves on forest/snow roads, ember slimes near the volcano, mire slimes in the swamp.
  const packs = [
    { kind: 'wolf', cx: 48, cy: 38, n: 5 }, { kind: 'wolf', cx: 112, cy: 36, n: 5 },
    { kind: 'wolf', cx: 66, cy: 70, n: 4 }, { kind: 'slime', cx: 76, cy: 100, n: 6 },
    { kind: 'slime', cx: 38, cy: 90, n: 5 }, { kind: 'slime', cx: 122, cy: 82, n: 4 },
  ];
  for (const p of packs) for (let k = 0; k < p.n; k++) {
    const x = (p.cx + (rng() - 0.5) * 14) * TILE, y = (p.cy + (rng() - 0.5) * 10) * TILE;
    if (!isWalkablePx(world, x, y)) continue;
    world.enemies.push({
      kind: p.kind, x, y, hx: x, hy: y, hp: p.kind === 'wolf' ? 34 : 24, maxHp: p.kind === 'wolf' ? 34 : 24,
      dir: rng() * 6.28, speed: p.kind === 'wolf' ? 92 : 46, phase: rng() * 9,
      state: 'idle', hurtT: 0, atkT: 0, dead: false, respawn: 0,
    });
  }
}

// A fresh courier delivery: giver in one town, recipient in another, parcel + flavour.
export function makeQuest(rng, fromTownId) {
  const from = TOWNS.find(t => t.id === fromTownId) || TOWNS[0];
  const others = TOWNS.filter(t => t.id !== from.id);
  const to = pick(rng, others);
  const distTiles = Math.hypot(to.x - from.x, to.y - from.y);
  return {
    id: Math.floor(rng() * 1e9), from: from.id, to: to.id,
    fromName: from.name, toName: to.name, parcel: pick(rng, PARCELS),
    reward: Math.round(18 + distTiles * 1.15), xp: Math.round(12 + distTiles * 0.7),
    timeLimit: Math.round(95 + distTiles * 2.6), timeLeft: 0, stage: 'offered',
  };
}
export { clamp };
