// Lantern Archipelago — Courier of the Drowned Roads.
// Open-world courier RPG: seven towns across six island biomes, delivery contracts
// against the bell, horseback causeways, sailing, swordplay, day/night, weather,
// fog-of-war cartography and seven Great Lanterns to relight. Pure canvas, no assets.
import { generateWorld, makeQuest, TILE, W, H, WORLD_W, WORLD_H, tileAtPx, isWalkablePx, isSailablePx, T } from './world.js';
import {
  VIEW_W, VIEW_H, drawTerrain, drawDecor, drawBuilding, drawStall, drawFence,
  drawLandmark, drawGreatLantern, drawPerson, drawHorse, drawBoat, drawAnimal,
  drawEnemy, drawShard, drawCloudShadows, drawLighting, drawRain,
} from './render.js';
import {
  drawHUD, drawFullMap, drawDialogue, drawShop, drawQuestLog, drawHelp,
  drawTitle, drawEnding, toast, TITLE_BUTTONS, SHOP_ITEMS,
} from './ui.js';
import { SoundBank } from './audio.js';
import { mulberry32, clamp, dist } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const world = generateWorld(20261224);
const rng = mulberry32((Date.now() % 2147483647) || 12345);
const sound = new SoundBank();

const port = world.towns[0];
const state = {
  screen: 'title',            // title | play | dead | won
  time: 0, timeOfDay: 9.4,    // hours
  weather: 'clear', weatherT: 70,
  player: {
    x: port.px - TILE * 2, y: port.py + TILE * 1.2, dir: 0.4, phase: 0,
    hp: 100, maxHp: 100, stam: 100, maxStam: 100,
    coins: 40, level: 1, xp: 0, xpNext: 60,
    mode: 'foot', moving: false, swordT: 0, hurtT: 0, speedMul: 1,
  },
  quest: null, objective: null,
  dialogue: null, shopOpen: false, shopSel: 0,
  mapOpen: false, logOpen: false, helpOpen: false, paused: false,
  toasts: [], particles: [], rainDrops: [], floaters: [],
  discovered: new Set(['town:port']),
  explored: new Uint8Array(W * H),
  litCount: 0, shardsGot: 0, deliveries: 0,
  upgrades: { sail: false, boots: false, heart: false },
  prompt: '', mouse: { x: -99, y: -99, down: false },
  keys: new Set(), cam: { x: 0, y: 0 }, shake: 0, hasSave: false,
  nearestTown: 'port', saveT: 0, titleCam: 0,
};
for (let i = 0; i < 150; i++) state.rainDrops.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, v: 620 + Math.random() * 320 });

// ---------- persistence ----------
const SAVE_KEY = 'lantern-archipelago-save-v1';
function save() {
  if (SHOT) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      p: { x: state.player.x, y: state.player.y, hp: state.player.hp, maxHp: state.player.maxHp, coins: state.player.coins, level: state.player.level, xp: state.player.xp, xpNext: state.player.xpNext },
      lit: world.lanterns.map(l => l.lit), shards: world.shards.map(s => s.taken),
      discovered: [...state.discovered], deliveries: state.deliveries, shardsGot: state.shardsGot,
      upgrades: state.upgrades, timeOfDay: state.timeOfDay,
    }));
  } catch (e) { /* private mode: play on without saving */ }
}
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    Object.assign(state.player, s.p);
    s.lit.forEach((v, i) => { world.lanterns[i].lit = v; });
    s.shards.forEach((v, i) => { if (world.shards[i]) world.shards[i].taken = v; });
    state.discovered = new Set(s.discovered);
    state.deliveries = s.deliveries; state.shardsGot = s.shardsGot;
    state.upgrades = s.upgrades; state.timeOfDay = s.timeOfDay ?? 9.4;
    state.litCount = world.lanterns.filter(l => l.lit).length;
    state.hasSave = true;
  } catch (e) { /* corrupted save: start fresh */ }
}
if (!SHOT) load();
revealAround(state.player.x, state.player.y, 13);

function revealAround(px, py, radiusTiles) {
  const cx = Math.floor(px / TILE), cy = Math.floor(py / TILE);
  for (let ty = cy - radiusTiles; ty <= cy + radiusTiles; ty++)
    for (let tx = cx - radiusTiles; tx <= cx + radiusTiles; tx++) {
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
      if (Math.hypot(tx - cx, ty - cy) <= radiusTiles) state.explored[ty * W + tx] = 1;
    }
}

// ---------- helpers ----------
const townById = id => world.towns.find(t => t.id === id);
function setObjective(x, y, label) { state.objective = { x, y, label }; }
function refreshObjective() {
  if (state.quest) {
    const t = townById(state.quest.to);
    setObjective(t.px, t.py, state.quest.toName);
  } else {
    const dark = world.lanterns.find(l => !l.lit);
    if (dark) setObjective(dark.x, dark.y, dark.name);
    else state.objective = null;
  }
}
refreshObjective();

function burst(x, y, color, n = 16, speed = 130, life = 0.8, size = 3.4, gravity = 160) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      t: 0, life: life * (0.6 + Math.random() * 0.8), color, size: size * (0.6 + Math.random()), gravity,
    });
  }
}
function floater(x, y, text, color = '#ffd166') {
  state.floaters.push({ x, y, text, color, t: 0 });
}
function gainXp(amount) {
  const p = state.player;
  p.xp += amount;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext; p.level++; p.xpNext = Math.round(p.xpNext * 1.45);
    p.maxHp += 8; p.hp = p.maxHp;
    toast(state, `⭐ Level ${p.level}!`, 'Health restored. The guild takes notice.');
    burst(p.x, p.y - 30, '#ffd166', 30, 170, 1.1, 4);
    sound.level();
  }
}

// ---------- quests ----------
function offerQuest(npc) {
  const q = makeQuest(rng, npc.town);
  state.dialogue = {
    name: npc.name, role: `${npc.role} · guild giver`,
    text: `Courier! Carry ${q.parcel} to ${q.toName}. The guild pays 🪙${q.reward} and ${q.xp} XP — more if you beat the bell (${q.timeLimit}s). Causeway, horse or sail, your choice.`,
    hint: 'E accept contract · Esc decline', action: () => {
      q.stage = 'carrying'; q.timeLeft = q.timeLimit;
      state.quest = q; refreshObjective();
      toast(state, '📦 Contract accepted', `Deliver to ${q.toName} — follow the ◆ marker`);
      sound.quest();
    },
  };
}
function completeQuest() {
  const q = state.quest;
  const bonus = q.timeLeft > 0 ? Math.round(q.reward * 0.5 * (q.timeLeft / q.timeLimit)) : 0;
  const total = q.reward + bonus;
  state.player.coins += total;
  state.deliveries++;
  gainXp(q.xp);
  toast(state, `📦 Delivered to ${q.toName}!`, `🪙 +${total}${bonus ? ` (speed bonus +${bonus})` : ''} · ${q.xp} XP`);
  burst(state.player.x, state.player.y - 34, '#ffd166', 26, 150, 1, 3.6);
  floater(state.player.x, state.player.y - 64, `+${total} 🪙`);
  sound.coin(); sound.quest();
  state.quest = null; refreshObjective(); save();
}

// ---------- interaction ----------
function nearestInteractable() {
  const p = state.player;
  if (p.mode !== 'foot') return null;
  for (const l of world.lanterns)
    if (dist(p.x, p.y, l.x, l.y) < 74)
      return { kind: 'lantern', lantern: l, prompt: l.lit ? `🏮 ${l.name} burns bright` : `E — Light the ${l.name}` };
  for (const b of world.buildings)
    if (b.kind === 'shop' && dist(p.x, p.y, b.x, b.y) < 86)
      return { kind: 'shop', prompt: 'E — Guild Outfitter (shop)' };
  for (const b of world.buildings)
    if (b.kind === 'inn' && dist(p.x, p.y, b.x, b.y) < 86)
      return { kind: 'inn', prompt: 'E — Rest at the inn (🪙8, full health)' };
  let best = null, bestD = 72;
  for (const npc of world.npcs) {
    const d = dist(p.x, p.y, npc.x, npc.y);
    if (d < bestD) { bestD = d; best = npc; }
  }
  if (best) {
    const isRecipient = state.quest && best.giver && best.town === state.quest.to;
    return {
      kind: 'npc', npc: best,
      prompt: isRecipient ? `E — Deliver the parcel to ${best.name}` : best.giver && !state.quest ? `E — Ask ${best.name} for a contract` : `E — Talk to ${best.name}`,
    };
  }
  return null;
}

function interact() {
  const p = state.player;
  if (state.dialogue) {
    const action = state.dialogue.action;
    state.dialogue = null;
    if (action) action();
    return;
  }
  const it = nearestInteractable();
  if (!it) return;
  if (it.kind === 'lantern') {
    const l = it.lantern;
    if (l.lit) { toast(state, '🏮 Already lit', `${l.name} guides sailors home.`); return; }
    l.lit = true; state.litCount++;
    state.player.coins += 60; gainXp(45);
    burst(l.x, l.y - 96, '#ffc65c', 60, 230, 1.6, 4.4, 60);
    burst(l.x, l.y - 96, '#fff3c4', 34, 150, 1.3, 3.2, 40);
    sound.fanfare();
    toast(state, `🏮 ${l.name} lit! (${state.litCount}/7)`, 'Guild bounty 🪙+60 · 45 XP');
    state.discovered.add('town:' + l.town);
    refreshObjective(); save();
    if (state.litCount >= 7) setTimeout(() => { state.screen = 'won'; }, 1400);
  } else if (it.kind === 'shop') {
    state.shopOpen = true; state.shopSel = 0; sound.talk();
  } else if (it.kind === 'inn') {
    if (p.coins >= 8) {
      p.coins -= 8; p.hp = p.maxHp; p.stam = p.maxStam;
      toast(state, '🛏 Rested at the inn', 'Health and stamina restored.');
      sound.eat(); save();
    } else toast(state, 'Not enough coin', 'A bed costs 🪙8. Deliver something first!');
  } else if (it.kind === 'npc') {
    const npc = it.npc;
    sound.talk();
    if (state.quest && npc.giver && npc.town === state.quest.to) {
      state.dialogue = {
        name: npc.name, role: `${npc.role} · ${townById(npc.town).name}`,
        text: `The parcel from ${state.quest.fromName}! And not a drop of seawater on it. The guild will hear of this, courier.`,
        hint: 'E — Hand it over', action: completeQuest,
      };
    } else if (npc.giver && !state.quest) offerQuest(npc);
    else if (npc.giver && state.quest) {
      state.dialogue = {
        name: npc.name, role: `${npc.role} · guild giver`,
        text: `One parcel at a time, courier — guild rules. ${state.quest.toName} is waiting on you.`,
        hint: 'E — On my way',
      };
    } else {
      state.dialogue = { name: npc.name, role: `${npc.role} · ${townById(npc.town).name}`, text: npc.line, hint: 'E — Farewell' };
    }
  }
}

function toggleMount() {
  const p = state.player;
  if (p.mode === 'horse') { p.mode = 'foot'; toast(state, '🐴 Dismounted', 'Your horse grazes nearby. F to ride again.'); return; }
  if (p.mode === 'boat') {
    // beach: step onto nearest walkable tile in facing/back direction
    for (let r = 1; r <= 4; r++) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const nx = p.x + Math.cos(a) * TILE * r, ny = p.y + Math.sin(a) * TILE * r;
      if (isWalkablePx(world, nx, ny)) {
        p.x = nx; p.y = ny; p.mode = 'foot';
        toast(state, '⛵ Beached the boat', 'F beside water to launch again.');
        sound.splash(); return;
      }
    }
    toast(state, 'Too far from shore', 'Sail closer to land to beach the boat.');
    return;
  }
  // on foot: boat if beside water, else horse
  let nearWater = false;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    if (isSailablePx(world, p.x + Math.cos(a) * TILE * 1.6, p.y + Math.sin(a) * TILE * 1.6)) nearWater = true;
  }
  if (nearWater) {
    for (let r = 1; r <= 3; r++) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const nx = p.x + Math.cos(a) * TILE * r, ny = p.y + Math.sin(a) * TILE * r;
      if (isSailablePx(world, nx, ny)) {
        p.x = nx; p.y = ny; p.mode = 'boat';
        toast(state, '⛵ Under sail!', 'WASD to sail · F to beach at a shore.');
        sound.splash(); burst(nx, ny, '#bfe9ff', 18, 110, 0.7, 3, 220);
        return;
      }
    }
  }
  p.mode = 'horse';
  toast(state, '🐴 Mounted up', 'Causeways are fast on horseback. F to dismount.');
}

function buyItem(i) {
  const item = SHOP_ITEMS[i], p = state.player;
  const owned = (item.id === 'sail' && state.upgrades.sail) || (item.id === 'boots' && state.upgrades.boots) || (item.id === 'heart' && state.upgrades.heart);
  if (owned) { toast(state, 'Already owned', item.name); return; }
  if (p.coins < item.price) { toast(state, 'Not enough coin', `${item.name} costs 🪙${item.price}.`); return; }
  p.coins -= item.price;
  if (item.id === 'meal') { p.hp = clamp(p.hp + 60, 0, p.maxHp); sound.eat(); }
  if (item.id === 'tonic') { p.stam = p.maxStam; p.maxStam += 15; sound.eat(); }
  if (item.id === 'sail') state.upgrades.sail = true;
  if (item.id === 'boots') state.upgrades.boots = true;
  if (item.id === 'heart') { state.upgrades.heart = true; p.maxHp += 25; p.hp += 25; }
  toast(state, `Bought: ${item.name}`, item.desc);
  sound.coin(); save();
}

function attack() {
  const p = state.player;
  if (p.mode !== 'foot' || p.swordT > 0) return;
  p.swordT = 0.34;
  sound.swing();
  for (const e of world.enemies) {
    if (e.dead) continue;
    const d = dist(p.x, p.y, e.x, e.y);
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    let diff = Math.abs(ang - p.dir);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (d < 78 && diff < 1.25) {
      const dmg = 14 + Math.floor(Math.random() * 9) + p.level * 2;
      e.hp -= dmg; e.hurtT = 0.3; e.state = 'chase';
      e.x += Math.cos(ang) * 26; e.y += Math.sin(ang) * 26;
      floater(e.x, e.y - 58, `-${dmg}`, '#ff8fa3');
      burst(e.x, e.y - 22, e.kind === 'wolf' ? '#9aa1ad' : '#7bf1a8', 12, 130, 0.55, 3);
      sound.hit();
      if (e.hp <= 0) {
        e.dead = true; e.respawn = 55;
        const loot = e.kind === 'wolf' ? 9 + Math.floor(Math.random() * 8) : 6 + Math.floor(Math.random() * 7);
        p.coins += loot; gainXp(e.kind === 'wolf' ? 16 : 11);
        floater(e.x, e.y - 80, `+${loot} 🪙`);
        burst(e.x, e.y - 20, '#ffd166', 22, 160, 0.9, 3.6);
        toast(state, e.kind === 'wolf' ? '🐺 Wolf driven off!' : '🟢 Slime popped!', `Loot 🪙+${loot}`);
        sound.coin();
      }
    }
  }
}

// ---------- input ----------
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};
addEventListener('keydown', ev => {
  sound.ensure();
  if (KEYMAP[ev.code]) { state.keys.add(KEYMAP[ev.code]); ev.preventDefault(); }
  if (ev.repeat) return;
  handleKey(ev.code);
});
addEventListener('keyup', ev => { if (KEYMAP[ev.code]) state.keys.delete(KEYMAP[ev.code]); });

function handleKey(code) {
  if (state.screen === 'title') {
    if (code === 'Enter' || code === 'Space') startGame();
    if (code === 'KeyH') state.helpOpen = !state.helpOpen;
    if (code === 'Escape') state.helpOpen = false;
    return;
  }
  if (state.screen === 'dead') { if (code === 'KeyE' || code === 'Enter') respawn(); return; }
  if (state.screen === 'won') {
    if (code === 'KeyR') { localStorage.removeItem(SAVE_KEY); location.reload(); }
    if (code === 'KeyE' || code === 'Enter' || code === 'Escape') state.screen = 'play';
    return;
  }
  if (state.shopOpen) {
    if (code === 'Escape' || code === 'KeyE') state.shopOpen = false;
    else if (code.startsWith('Digit')) buyItem(Number(code.slice(5)) - 1);
    else if (code === 'ArrowDown' || code === 'KeyS') state.shopSel = (state.shopSel + 1) % SHOP_ITEMS.length;
    else if (code === 'ArrowUp' || code === 'KeyW') state.shopSel = (state.shopSel + SHOP_ITEMS.length - 1) % SHOP_ITEMS.length;
    else if (code === 'Enter') buyItem(state.shopSel);
    return;
  }
  switch (code) {
    case 'KeyE': interact(); break;
    case 'KeyF': if (!state.dialogue) toggleMount(); break;
    case 'Space': case 'KeyJ': attack(); break;
    case 'KeyM': state.mapOpen = !state.mapOpen; break;
    case 'KeyQ': state.logOpen = !state.logOpen; break;
    case 'KeyH': state.helpOpen = !state.helpOpen; break;
    case 'KeyP': state.paused = !state.paused; break;
    case 'KeyN': sound.muted = !sound.muted; toast(state, sound.muted ? '🔇 Sound off' : '🔊 Sound on'); break;
    case 'Escape':
      if (state.dialogue) state.dialogue = null;
      else if (state.mapOpen) state.mapOpen = false;
      else if (state.logOpen) state.logOpen = false;
      else if (state.helpOpen) state.helpOpen = false;
      else state.paused = !state.paused;
      break;
  }
}

function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * VIEW_W / r.width, y: (ev.clientY - r.top) * VIEW_H / r.height };
}
canvas.addEventListener('pointermove', ev => { state.mouse = { ...canvasPos(ev), down: state.mouse.down }; });
canvas.addEventListener('pointerdown', ev => {
  sound.ensure();
  const pos = canvasPos(ev);
  state.mouse = { ...pos, down: true };
  if (state.screen === 'title') {
    for (const b of TITLE_BUTTONS)
      if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
        if (b.id === 'play') startGame(); else state.helpOpen = !state.helpOpen;
      }
    return;
  }
  if (state.shopOpen) {
    const wdt = 620, x = VIEW_W / 2 - wdt / 2, y = 96;
    SHOP_ITEMS.forEach((item, i) => {
      const iy = y + 100 + i * 72;
      if (pos.x >= x + 26 && pos.x <= x + wdt - 26 && pos.y >= iy && pos.y <= iy + 60) buyItem(i);
    });
    return;
  }
  if (state.dialogue) { interact(); return; }
  if (state.screen === 'play' && !state.mapOpen && !state.logOpen && !state.helpOpen) {
    // click: face the click; a quick click swings, holding steers (handled in update)
    const wx = pos.x + state.cam.x, wy = pos.y + state.cam.y;
    state.player.dir = Math.atan2(wy - state.player.y, wx - state.player.x);
    attack();
  }
});
addEventListener('pointerup', () => { state.mouse.down = false; });

function startGame() {
  state.screen = 'play'; state.helpOpen = false;
  toast(state, '🏮 Welcome, courier', 'Find the guild giver ( ! ) on the plaza — press E');
  statusEl.textContent = 'Lantern Archipelago started. Deliver parcels and light the seven Great Lanterns.';
}
function respawn() {
  const t = townById(state.nearestTown);
  const p = state.player;
  p.x = t.px; p.y = t.py + TILE; p.hp = p.maxHp; p.stam = p.maxStam; p.mode = 'foot';
  p.coins = Math.max(0, p.coins - 15);
  state.screen = 'play';
  toast(state, `Washed up in ${t.name}`, 'The guild charged 🪙15 for the rescue. Parcel intact.');
  save();
}

// ---------- simulation ----------
function nightAmount() {
  const t = state.timeOfDay;
  if (t < 5.5 || t > 19.8) return 1;
  if (t < 7.2) return 1 - (t - 5.5) / 1.7;
  if (t > 17.8) return (t - 17.8) / 2;
  return 0;
}
function goldenAmount() {
  const t = state.timeOfDay;
  const dawn = Math.max(0, 1 - Math.abs(t - 6.8) / 1.5);
  const dusk = Math.max(0, 1 - Math.abs(t - 18.2) / 1.5);
  return Math.max(dawn, dusk);
}

function tryMove(nx, ny) {
  const p = state.player;
  const ok = (x, y) => p.mode === 'boat' ? isSailablePx(world, x, y) : isWalkablePx(world, x, y);
  const r = p.mode === 'boat' ? 13 : 10;
  const free = (x, y) => ok(x - r, y - 4) && ok(x + r, y - 4) && ok(x - r, y + 6) && ok(x + r, y + 6);
  if (free(nx, ny)) { p.x = nx; p.y = ny; return true; }
  if (free(nx, p.y)) { p.x = nx; return true; }
  if (free(p.x, ny)) { p.y = ny; return true; }
  return false;
}

function update(dt) {
  state.time += dt;
  for (const t of state.toasts) t.t += dt;
  state.toasts = state.toasts.filter(t => t.t < t.life);
  updateParticles(dt);
  if (state.screen === 'title') { state.titleCam += dt; updateAmbient(dt); return; }
  if (state.screen !== 'play') return;
  const frozen = state.paused || state.mapOpen || state.logOpen || state.helpOpen || state.shopOpen || state.dialogue;
  updateAmbient(dt);
  if (frozen) return;

  const p = state.player;
  // clock & weather
  state.timeOfDay = (state.timeOfDay + dt / 75) % 24;   // a full day ≈ 30 minutes
  state.weatherT -= dt;
  if (state.weatherT <= 0) {
    state.weatherT = 55 + Math.random() * 80;
    const roll = Math.random();
    state.weather = roll < 0.22 ? 'rain' : roll < 0.36 ? 'mist' : 'clear';
    if (state.weather === 'rain') toast(state, '🌧 Rain over the straits', 'The roads turn slick; lanterns glow brighter.');
  }
  if (state.quest && state.quest.timeLeft > 0) state.quest.timeLeft -= dt;

  // movement
  let mx = 0, my = 0;
  if (state.keys.has('left')) mx -= 1;
  if (state.keys.has('right')) mx += 1;
  if (state.keys.has('up')) my -= 1;
  if (state.keys.has('down')) my += 1;
  if (mx === 0 && my === 0 && state.mouse.down) {
    const wx = state.mouse.x + state.cam.x, wy = state.mouse.y + state.cam.y;
    if (dist(p.x, p.y, wx, wy) > 46) { mx = wx - p.x; my = wy - p.y; }
  }
  const len = Math.hypot(mx, my);
  p.moving = len > 0;
  const sprinting = state.keys.has('sprint') && p.mode === 'foot' && p.stam > 1;
  let speed = p.mode === 'boat' ? (state.upgrades.sail ? 252 : 176)
    : p.mode === 'horse' ? 292
    : (state.upgrades.boots ? 196 : 166) * (sprinting ? 1.55 : 1);
  if (tileAtPx(world, p.x, p.y) === T.SWAMP && p.mode === 'foot') speed *= 0.68;
  if (state.weather === 'rain' && p.mode !== 'boat') speed *= 0.94;
  if (p.moving) {
    mx /= len; my /= len;
    const targetDir = Math.atan2(my, mx);
    let diff = targetDir - p.dir;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.dir += diff * Math.min(1, dt * (p.mode === 'boat' ? 3.2 : 14));
    tryMove(p.x + mx * speed * dt, p.y + my * speed * dt);
    p.phase += dt * (p.mode === 'horse' ? 1.5 : 1);
    if (sprinting) p.stam = Math.max(0, p.stam - dt * 17);
    if (p.mode === 'boat' && Math.random() < 0.5)
      state.particles.push({ x: p.x - Math.cos(p.dir) * 34, y: p.y - Math.sin(p.dir) * 34 + 8, vx: -Math.cos(p.dir) * 26, vy: 8, t: 0, life: 0.8, color: 'rgba(230,248,255,0.9)', size: 3, gravity: 0 });
    if (p.mode === 'horse' && Math.random() < 0.3)
      state.particles.push({ x: p.x + (Math.random() - 0.5) * 26, y: p.y + 4, vx: -mx * 30, vy: -18, t: 0, life: 0.55, color: 'rgba(210,190,150,0.8)', size: 3.4, gravity: 60 });
  }
  if (!sprinting) p.stam = clamp(p.stam + dt * 13, 0, p.maxStam);
  p.swordT = Math.max(0, p.swordT - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);

  // discovery: towns, landmarks, fog reveal
  revealAround(p.x, p.y, 13);
  let nearestD = 1e9;
  for (const t of world.towns) {
    const d = dist(p.x, p.y, t.px, t.py);
    if (d < nearestD) { nearestD = d; state.nearestTown = t.id; }
    if (d < TILE * 9 && !state.discovered.has('town:' + t.id)) {
      state.discovered.add('town:' + t.id);
      toast(state, `🧭 Discovered ${t.name}`, t.desc);
      gainXp(10); sound.shard();
    }
  }
  for (const lm of world.landmarks)
    if (dist(p.x, p.y, lm.px, lm.py) < TILE * 5.5 && !state.discovered.has(lm.id)) {
      state.discovered.add(lm.id);
      toast(state, `✦ Landmark: ${lm.name}`, '+18 XP · marked on your map');
      gainXp(18); burst(lm.px, lm.py - 40, '#c77dff', 24, 140, 1, 3.4); sound.shard();
    }
  // sky-shards
  for (const sh of world.shards) {
    if (!sh.taken && dist(p.x, p.y, sh.x, sh.y) < 40) {
      sh.taken = true; state.shardsGot++;
      p.coins += 14; gainXp(8);
      floater(sh.x, sh.y - 44, '+14 🪙 sky-shard', '#a8ecff');
      burst(sh.x, sh.y - 16, '#a8ecff', 20, 140, 0.9, 3.2, 60);
      sound.shard();
      if (state.shardsGot % 10 === 0) toast(state, `💎 ${state.shardsGot} sky-shards gathered`, 'The guild pays a finder\u2019s bonus: 🪙+50'), p.coins += 50;
    }
  }
  updateEnemies(dt);
  const it = nearestInteractable();
  state.prompt = it ? it.prompt : '';
  state.saveT += dt;
  if (state.saveT > 12) { state.saveT = 0; save(); }
  sound.updateMusic(nightAmount() > 0.5);
}

function updateAmbient(dt) {
  // NPCs stroll their plazas; animals graze and wander; birds cross the whole map.
  for (const npc of world.npcs) {
    if (npc.staged) { npc.phase += dt; continue; }
    npc.phase += dt;
    npc.wait -= dt;
    const town = townById(npc.town);
    if (npc.wait <= 0) {
      npc.tx = town.px + (Math.random() - 0.5) * TILE * 10;
      npc.ty = town.py + (Math.random() - 0.5) * TILE * 8;
      npc.wait = 2.5 + Math.random() * 4;
    }
    const d = dist(npc.x, npc.y, npc.tx, npc.ty);
    if (d > 8) {
      npc.dir = Math.atan2(npc.ty - npc.y, npc.tx - npc.x);
      npc.x += Math.cos(npc.dir) * npc.speed * dt;
      npc.y += Math.sin(npc.dir) * npc.speed * dt;
      npc.moving = true;
    } else npc.moving = false;
  }
  for (const a of world.animals) {
    a.wait -= dt;
    if (a.kind === 'bird') {
      a.x += Math.cos(a.dir) * a.speed * dt;
      a.y += Math.sin(a.dir) * a.speed * dt;
      if (a.x < -80) a.x = WORLD_W + 80; if (a.x > WORLD_W + 80) a.x = -80;
      if (a.y < -80) a.y = WORLD_H + 80; if (a.y > WORLD_H + 80) a.y = -80;
    } else if (a.wait <= 0) {
      a.dir += (Math.random() - 0.5) * 2.2;
      a.wait = 1.6 + Math.random() * 3.4;
      a.moving = Math.random() < 0.7;
    } else if (a.moving) {
      const nx = a.x + Math.cos(a.dir) * a.speed * dt;
      const ny = a.y + Math.sin(a.dir) * a.speed * dt;
      const ok = a.kind === 'fish' ? isSailablePx(world, nx, ny) : isWalkablePx(world, nx, ny);
      if (ok) { a.x = nx; a.y = ny; } else a.dir += Math.PI;
    }
  }
  if (state.weather === 'rain') {
    for (const d of state.rainDrops) {
      d.y += d.v * dt; d.x -= d.v * 0.22 * dt;
      if (d.y > VIEW_H + 20) { d.y = -20; d.x = Math.random() * (VIEW_W + 200); }
    }
  }
  // fireflies in the mire and around lit lanterns at night
  if (nightAmount() > 0.45 && Math.random() < 0.35) {
    const p = state.player;
    state.particles.push({
      x: p.x + (Math.random() - 0.5) * VIEW_W, y: p.y + (Math.random() - 0.5) * VIEW_H,
      vx: (Math.random() - 0.5) * 22, vy: (Math.random() - 0.5) * 16,
      t: 0, life: 2.6, color: 'rgba(255,240,150,0.95)', size: 2.4, gravity: -4,
    });
  }
}

function updateEnemies(dt) {
  const p = state.player;
  for (const e of world.enemies) {
    if (e.staged) continue;
    e.hurtT = Math.max(0, e.hurtT - dt);
    e.atkT = Math.max(0, e.atkT - dt);
    if (e.dead) {
      e.respawn -= dt;
      if (e.respawn <= 0) { e.dead = false; e.hp = e.maxHp; e.x = e.hx; e.y = e.hy; }
      continue;
    }
    const d = dist(p.x, p.y, e.x, e.y);
    e.state = (d < 270 && p.mode === 'foot') ? 'chase' : 'idle';
    if (e.state === 'chase') {
      e.dir = Math.atan2(p.y - e.y, p.x - e.x);
      if (d > 44) {
        const nx = e.x + Math.cos(e.dir) * e.speed * dt;
        const ny = e.y + Math.sin(e.dir) * e.speed * dt;
        if (isWalkablePx(world, nx, ny)) { e.x = nx; e.y = ny; }
      } else if (e.atkT <= 0 && p.hurtT <= 0) {
        e.atkT = 0.95; p.hurtT = 0.55;
        const dmg = e.kind === 'wolf' ? 9 : 7;
        p.hp -= dmg; state.shake = 7;
        floater(p.x, p.y - 66, `-${dmg} ♥`, '#ff8fa3');
        burst(p.x, p.y - 26, '#ef476f', 12, 130, 0.55, 3);
        sound.hurt();
        if (p.hp <= 0) { p.hp = 0; state.screen = 'dead'; sound.fanfare(); }
      }
    } else {
      // amble around home
      if (Math.random() < dt * 0.4) e.dir = Math.random() * Math.PI * 2;
      const nx = e.x + Math.cos(e.dir) * e.speed * 0.32 * dt;
      const ny = e.y + Math.sin(e.dir) * e.speed * 0.32 * dt;
      if (isWalkablePx(world, nx, ny) && dist(nx, ny, e.hx, e.hy) < TILE * 7) { e.x = nx; e.y = ny; }
      else e.dir += Math.PI * 0.7;
    }
  }
}

function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.t += dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vy += (pt.gravity || 0) * dt;
    pt.vx *= (1 - dt * 1.4);
  }
  state.particles = state.particles.filter(pt => pt.t < pt.life);
  for (const f of state.floaters) { f.t += dt; f.y -= dt * 42; }
  state.floaters = state.floaters.filter(f => f.t < 1.5);
}

// ---------- rendering ----------
function cameraFor() {
  if (state.screen === 'title') {
    // slow drift over Port Lantern harbor for the title backdrop
    const cx = port.px - 120 + Math.sin(state.titleCam * 0.07) * 190;
    const cy = port.py - 40 + Math.cos(state.titleCam * 0.05) * 90;
    return { x: clamp(cx - VIEW_W / 2, 0, WORLD_W - VIEW_W), y: clamp(cy - VIEW_H / 2, 0, WORLD_H - VIEW_H) };
  }
  const p = state.player;
  const lead = 46;
  return {
    x: clamp(p.x + Math.cos(p.dir) * lead - VIEW_W / 2, 0, Math.max(0, WORLD_W - VIEW_W)),
    y: clamp(p.y + Math.sin(p.dir) * lead - VIEW_H / 2, 0, Math.max(0, WORLD_H - VIEW_H)),
  };
}

function render() {
  const cam = cameraFor();
  state.cam = cam;
  const night = nightAmount(), golden = goldenAmount();
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    state.shake = Math.max(0, state.shake - 0.7);
  }
  drawTerrain(ctx, world, cam, state.time);
  drawRouteMarker(cam);
  for (const sh of world.shards) drawShard(ctx, sh, cam, state.time);
  for (const f of world.fences) drawFence(ctx, f, cam);

  // y-sorted world objects so the courier walks behind roofs and tree canopies
  const drawables = [];
  for (const d of world.decor) if (inView(d.x, d.y, cam, 120)) drawables.push({ y: d.y, fn: () => drawDecor(ctx, d, cam, state.time, night) });
  for (const b of world.buildings) if (inView(b.x, b.y, cam, 190)) drawables.push({ y: b.y + b.h / 2, fn: () => drawBuilding(ctx, b, cam, state.time, night) });
  for (const st of world.stalls) if (inView(st.x, st.y, cam, 110)) drawables.push({ y: st.y + 18, fn: () => drawStall(ctx, st, cam, state.time) });
  for (const lm of world.landmarks) if (inView(lm.px, lm.py, cam, 300)) drawables.push({ y: lm.py + 30, fn: () => drawLandmark(ctx, lm, cam, state.time, night) });
  for (const l of world.lanterns) if (inView(l.x, l.y, cam, 220)) drawables.push({ y: l.y + 6, fn: () => drawGreatLantern(ctx, l, cam, state.time, night) });
  for (const a of world.animals) if (a.kind !== 'bird' && inView(a.x, a.y, cam, 90)) drawables.push({ y: a.y, fn: () => drawAnimal(ctx, a, cam, state.time) });
  for (const npc of world.npcs) if (inView(npc.x, npc.y, cam, 110)) drawables.push({
    y: npc.y, fn: () => drawPerson(ctx, npc.x - cam.x, npc.y - cam.y, {
      dir: npc.dir, phase: npc.phase, moving: npc.moving,
      coat: `hsl(${npc.hue} 52% 42%)`, hat: `hsl(${(npc.hue + 140) % 360} 60% 55%)`,
      name: npc.name,
      questMark: npc.giver ? (state.quest && npc.town === state.quest.to ? '?' : !state.quest ? '!' : null) : null,
    }),
  });
  for (const e of world.enemies) if (!e.dead && inView(e.x, e.y, cam, 100)) drawables.push({ y: e.y, fn: () => drawEnemy(ctx, e, cam, state.time) });
  if (state.screen !== 'title') drawables.push({ y: state.player.y + 2, fn: () => drawPlayer(cam, night) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  for (const a of world.animals) if (a.kind === 'bird') drawAnimal(ctx, a, cam, state.time);
  drawParticles(cam);
  drawCloudShadows(ctx, cam, state.time);
  if (state.weather === 'mist') { ctx.fillStyle = 'rgba(220,232,240,0.20)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
  drawLighting(ctx, night, golden);
  if (night > 0.12) drawNightGlows(cam, night);
  if (state.weather === 'rain') drawRain(ctx, state.rainDrops, state.time);
  ctx.restore();

  // screen-space UI
  if (state.screen === 'title') {
    drawTitle(ctx, state, state.time);
    if (state.helpOpen) drawHelp(ctx, state);
    return;
  }
  if (!state.mapOpen) { drawObjectiveArrow(); drawHUD(ctx, state, world); }
  drawFloaters(cam);
  if (state.dialogue) drawDialogue(ctx, state);
  if (state.shopOpen) drawShop(ctx, state);
  if (state.mapOpen) drawFullMap(ctx, state, world);
  if (state.logOpen) drawQuestLog(ctx, state, world);
  if (state.helpOpen) drawHelp(ctx, state);
  if (state.paused && !state.mapOpen && !state.logOpen && !state.helpOpen && !state.shopOpen) {
    ctx.fillStyle = 'rgba(12,16,26,0.55)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffd166'; ctx.font = 'bold 44px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('⏸ Paused', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.fillStyle = '#fff3d6'; ctx.font = '18px Georgia, serif';
    ctx.fillText('P / Esc to resume · H help · M map · Q journal', VIEW_W / 2, VIEW_H / 2 + 30);
  }
  if (state.screen === 'dead') drawEnding(ctx, state, false);
  if (state.screen === 'won') drawEnding(ctx, state, true);
}
const inView = (x, y, cam, m) => x > cam.x - m && x < cam.x + VIEW_W + m && y > cam.y - m && y < cam.y + VIEW_H + m;

function drawPlayer(cam, night) {
  const p = state.player;
  const x = p.x - cam.x, y = p.y - cam.y;
  if (night > 0.15) {
    const g = ctx.createRadialGradient(x, y - 26, 4, x, y - 26, 150);
    g.addColorStop(0, `rgba(255,205,110,${0.36 * night})`); g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 26, 150, 0, 6.29); ctx.fill();
  }
  const rider = {
    dir: p.dir, phase: p.phase, moving: p.moving,
    coat: '#c1440e', hat: '#e9c46a', sword: p.swordT > 0 ? 1 - p.swordT / 0.34 : 0,
  };
  if (p.hurtT > 0.25 && Math.floor(state.time * 18) % 2 === 0) ctx.globalAlpha = 0.45;
  if (p.mode === 'horse') drawHorse(ctx, x, y, p.dir, p.phase, p.moving, rider);
  else if (p.mode === 'boat') drawBoat(ctx, x, y, p.dir, state.time, p.moving, rider, state.upgrades.sail);
  else drawPerson(ctx, x, y, { ...rider, scale: 1.08 });
  ctx.globalAlpha = 1;
  // carried parcel indicator
  if (state.quest) {
    ctx.font = '19px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('📦', x + 20, y - 58 + Math.sin(state.time * 3.4) * 2.4);
  }
}

function drawRouteMarker(cam) {
  if (!state.objective || state.screen !== 'play') return;
  const p = state.player, o = state.objective;
  // dotted trail of lantern-light toward the objective, fading with distance
  const d = dist(p.x, p.y, o.x, o.y);
  const steps = Math.min(26, Math.floor(d / 92));
  for (let i = 1; i <= steps; i++) {
    const t = i / (steps + 1);
    const x = p.x + (o.x - p.x) * t - cam.x;
    const y = p.y + (o.y - p.y) * t - cam.y + Math.sin(state.time * 3 - i * 0.9) * 5;
    if (x < -20 || y < -20 || x > VIEW_W + 20 || y > VIEW_H + 20) continue;
    ctx.fillStyle = `rgba(255,209,102,${0.75 - t * 0.45})`;
    ctx.beginPath(); ctx.arc(x, y, 4.6 - t * 1.8, 0, 6.29); ctx.fill();
  }
  const ox = o.x - cam.x, oy = o.y - cam.y;
  if (ox > -40 && oy > -80 && ox < VIEW_W + 40 && oy < VIEW_H + 40) {
    const bob = Math.sin(state.time * 4) * 6;
    ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ox, oy - 74 + bob); ctx.lineTo(ox + 13, oy - 52 + bob); ctx.lineTo(ox, oy - 30 + bob); ctx.lineTo(ox - 13, oy - 52 + bob); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
function drawObjectiveArrow() {
  if (!state.objective || state.screen !== 'play') return;
  const p = state.player, o = state.objective;
  const sx = o.x - state.cam.x, sy = o.y - state.cam.y;
  if (sx > 60 && sx < VIEW_W - 60 && sy > 90 && sy < VIEW_H - 60) return;
  const ang = Math.atan2(o.y - p.y, o.x - p.x);
  const cx = VIEW_W / 2 + Math.cos(ang) * 285, cy = VIEW_H / 2 + Math.sin(ang) * 185;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
  ctx.fillStyle = 'rgba(255,209,102,0.95)'; ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-12, -13); ctx.lineTo(-5, 0); ctx.lineTo(-12, 13); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#fff3d6'; ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(40,24,6,0.85)'; ctx.lineWidth = 4;
  const label = `${Math.round(dist(p.x, p.y, o.x, o.y) / TILE)} paces`;
  ctx.strokeText(label, cx, cy + 36); ctx.fillText(label, cx, cy + 36);
}
function drawNightGlows(cam, night) {
  const glow = (x, y, r, a) => {
    const g = ctx.createRadialGradient(x, y, 3, x, y, r);
    g.addColorStop(0, `rgba(255,210,120,${a * night})`); g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  };
  for (const l of world.lanterns) if (l.lit && inView(l.x, l.y, cam, 240)) glow(l.x - cam.x, l.y - 96 - cam.y, 205, 0.30);
  for (const d of world.decor) {
    if (!inView(d.x, d.y, cam, 90)) continue;
    if (d.kind === 'lamp') glow(d.x - cam.x, d.y - 27 - cam.y, 74, 0.30);
    else if (d.kind === 'floatlamp') glow(d.x - cam.x, d.y - 8 - cam.y, 56, 0.34);
  }
  for (const b of world.buildings) if (inView(b.x, b.y, cam, 160)) glow(b.x - cam.x, b.y - cam.y, 86, 0.16);
  if (state.screen !== 'title') glow(state.player.x - cam.x, state.player.y - 26 - cam.y, 155, 0.30);
}
function drawParticles(cam) {
  for (const pt of state.particles) {
    const a = clamp(1 - pt.t / pt.life, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.size * (0.6 + a * 0.6), 0, 6.29); ctx.fill();
    ctx.restore();
  }
}
function drawFloaters(cam) {
  ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.save(); ctx.globalAlpha = clamp(1.5 - f.t, 0, 1);
    ctx.strokeStyle = 'rgba(40,24,6,0.9)'; ctx.lineWidth = 4;
    ctx.strokeText(f.text, f.x - cam.x, f.y - cam.y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    ctx.restore();
  }
}

// ---------- deterministic screenshot scenes (?shot=...) ----------
// Each scene stages real game state — position, hour, weather, contract, UI —
// so screenshots are honest renders of the same code players run.
function setupShot(name) {
  state.screen = 'play';
  const p = state.player;
  p.level = 4; p.xp = 84; p.xpNext = 130; p.coins = 186; p.hp = 92; p.maxHp = 116;
  state.deliveries = 5; state.shardsGot = 11;
  for (const t of world.towns) state.discovered.add('town:' + t.id);
  for (const lm of world.landmarks) state.discovered.add(lm.id);
  const giveQuest = (from, to, left) => {
    const q = makeQuest(mulberry32(777), from);
    q.to = to; q.toName = townById(to).name; q.fromName = townById(from).name;
    q.stage = 'carrying'; q.timeLeft = left; state.quest = q; refreshObjective();
  };
  if (name === 'cover') {
    // Golden hour in Port Lantern harbor: boat at the dock, market, contract active.
    state.timeOfDay = 17.9; state.weather = 'clear';
    p.mode = 'boat'; p.x = port.px - TILE * 10.2; p.y = port.py + TILE * 4.8; p.dir = -0.32; p.moving = true;
    world.lanterns[0].lit = true; state.litCount = 1;
    giveQuest('port', 'gold', 168);
    revealAround(p.x, p.y, 20);
  } else if (name === 'map') {
    state.timeOfDay = 10.2; state.weather = 'clear';
    p.mode = 'horse';
    const gold = townById('gold');
    p.x = gold.px - TILE * 4; p.y = gold.py + TILE * 3; p.dir = 0.7;
    world.lanterns[0].lit = true; world.lanterns[2].lit = true; state.litCount = 2;
    giveQuest('gold', 'saffron', 214);
    state.explored.fill(1);               // a well-travelled courier's chart
    state.mapOpen = true;
  } else if (name === 'night') {
    // Lantern festival night in Goldwheat: Great Lantern just lit, dialogue open.
    state.timeOfDay = 21.4; state.weather = 'clear';
    const gold = townById('gold');
    const lantern = world.lanterns[2];
    lantern.lit = true; world.lanterns[0].lit = true; state.litCount = 2;
    p.mode = 'foot'; p.x = lantern.x - TILE * 4.1; p.y = lantern.y + TILE * 2.1; p.dir = -0.45;
    giveQuest('gold', 'frost', 196);
    revealAround(p.x, p.y, 20);
    const giver = world.npcs.find(n => n.town === 'gold' && n.giver);
    if (giver) { giver.x = lantern.x + TILE * 2.1; giver.y = lantern.y + TILE * 2.2; giver.dir = Math.PI + 0.4; giver.staged = true; giver.moving = false; }
    state.dialogue = {
      name: giver ? giver.name : 'Mira', role: 'lantern-keeper · guild giver',
      text: 'You lit our Great Lantern, courier! Goldwheat glows again. Take this parcel north to Frostcap — and mind the wolves on the snow road.',
      hint: 'E accept contract · Esc decline',
    };
    burst(lantern.x, lantern.y - 96, '#ffc65c', 46, 200, 2.4, 4, 40);
  } else if (name === 'wilds') {
    // Snow road to Frostcap in rain: horseback, wolves closing in, shard nearby.
    state.timeOfDay = 15.6; state.weather = 'rain';
    const frost = townById('frost');
    p.mode = 'horse'; p.x = frost.px - TILE * 13.5; p.y = frost.py + TILE * 9.5; p.dir = -0.55; p.moving = true;
    world.lanterns[0].lit = true; world.lanterns[2].lit = true; state.litCount = 2;
    giveQuest('gold', 'frost', 88);
    revealAround(p.x, p.y, 20);
    let placed = 0;
    for (const e of world.enemies) {
      if (e.kind === 'wolf' && placed < 3) {
        const spots = [[185, -52], [268, 66], [-238, 118]];
        e.x = p.x + spots[placed][0]; e.y = p.y + spots[placed][1];
        e.hx = e.x; e.hy = e.y; e.state = 'chase'; e.staged = true;
        e.dir = Math.atan2(p.y - e.y, p.x - e.x); placed++;
      }
    }
    toast(state, '🧭 Discovered Frostcap', 'A snowbound lookout above the frozen strait.');
  } else if (name === 'title') {
    state.screen = 'title'; state.timeOfDay = 17.9;
  }
  // settle NPCs/animals into natural poses
  for (let i = 0; i < 40; i++) updateAmbient(0.12);
  state.time = 3.2;
}
if (SHOT) setupShot(SHOT);

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
statusEl.textContent = 'Lantern Archipelago loaded. Press Enter or click Begin the Delivery.';
