// HUD and screens: bars, compass, minimap, quest tracker, full map with fog of war,
// dialogue, shop, quest log, help, title / ending screens and toasts.
import { TILE, W, H, T } from './world.js';
import { VIEW_W, VIEW_H, roundRect } from './render.js';
import { clamp } from './rng.js';

export const TITLE_BUTTONS = [
  { id: 'play', x: VIEW_W / 2 - 150, y: 452, w: 300, h: 56, label: '▶  Begin the Delivery' },
  { id: 'how', x: VIEW_W / 2 - 150, y: 522, w: 300, h: 48, label: 'How to Play' },
];
export const SHOP_ITEMS = [
  { id: 'meal', name: 'Hot harbor meal', desc: 'Restore 60 health now', price: 12 },
  { id: 'tonic', name: 'Stamina tonic', desc: 'Full stamina + sprint longer', price: 18 },
  { id: 'sail', name: 'Scarlet sail upgrade', desc: 'Boat sails 45% faster, forever', price: 90 },
  { id: 'boots', name: 'Causeway boots', desc: 'Run 18% faster on foot, forever', price: 70 },
  { id: 'heart', name: 'Lantern-heart charm', desc: '+25 max health, forever', price: 110 },
];

const PANEL = 'rgba(26,22,16,0.78)';
const PARCH = '#fff3d6';
const GOLD = '#ffd166';

export function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = PANEL; roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
}
function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color; roundRect(ctx, x + 1.5, y + 1.5, Math.max(0, (w - 3) * clamp(frac, 0, 1)), h - 3, (h - 3) / 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x + 8, y + h - 3.5);
}

export function drawHUD(ctx, state, world) {
  const p = state.player;
  // vitals panel
  panel(ctx, 16, 14, 268, 104);
  ctx.fillStyle = GOLD; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(`Courier Lv ${p.level}`, 30, 40);
  ctx.fillStyle = PARCH; ctx.font = '14px Georgia, serif';
  ctx.fillText(`🪙 ${p.coins}`, 196, 40);
  bar(ctx, 30, 50, 240, 16, p.hp / p.maxHp, '#ef476f', `♥ ${Math.ceil(p.hp)} / ${p.maxHp}`);
  bar(ctx, 30, 72, 240, 13, p.stam / p.maxStam, '#2a9d8f', 'stamina');
  bar(ctx, 30, 90, 240, 10, p.xp / p.xpNext, '#9b5de5', '');
  ctx.fillStyle = 'rgba(255,243,214,0.85)'; ctx.font = '11px Georgia, serif';
  ctx.fillText(`XP ${p.xp}/${p.xpNext}`, 232, 99);

  drawCompass(ctx, state);
  drawMinimap(ctx, state, world);
  drawQuestTracker(ctx, state);
  drawClock(ctx, state);

  // lantern progress, bottom-left
  panel(ctx, 16, VIEW_H - 58, 252, 44);
  ctx.font = '17px Georgia, serif'; ctx.textAlign = 'left';
  let icons = '';
  for (let i = 0; i < 7; i++) icons += world.lanterns[i].lit ? '🏮' : '·';
  ctx.fillStyle = PARCH;
  ctx.fillText(`Great Lanterns ${state.litCount}/7  ${icons}`, 28, VIEW_H - 31);

  if (state.prompt) {
    ctx.font = 'bold 16px Georgia, serif';
    const wdt = ctx.measureText(state.prompt).width + 36;
    panel(ctx, VIEW_W / 2 - wdt / 2, VIEW_H - 96, wdt, 40, 20);
    ctx.fillStyle = PARCH; ctx.textAlign = 'center';
    ctx.fillText(state.prompt, VIEW_W / 2, VIEW_H - 70);
  }
  drawToasts(ctx, state);
}

function drawCompass(ctx, state) {
  const cx = VIEW_W / 2, wdt = 380;
  panel(ctx, cx - wdt / 2, 14, wdt, 36, 18);
  const heading = state.player.dir; // radians, 0=east
  const dirs = [['E', 0], ['SE', Math.PI / 4], ['S', Math.PI / 2], ['SW', 3 * Math.PI / 4], ['W', Math.PI], ['NW', -3 * Math.PI / 4], ['N', -Math.PI / 2], ['NE', -Math.PI / 4]];
  ctx.textAlign = 'center';
  for (const [label, ang] of dirs) {
    let d = ang - heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) > 1.25) continue;
    const x = cx + (d / 1.25) * (wdt / 2 - 26);
    ctx.fillStyle = label === 'N' ? '#ef476f' : PARCH;
    ctx.font = label.length === 1 ? 'bold 16px Georgia, serif' : '12px Georgia, serif';
    ctx.fillText(label, x, 38);
  }
  // objective diamond on the compass
  if (state.objective) {
    const ang = Math.atan2(state.objective.y - state.player.y, state.objective.x - state.player.x);
    let d = ang - heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const x = cx + clamp(d / 1.25, -1, 1) * (wdt / 2 - 26);
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(x, 18); ctx.lineTo(x + 6, 26); ctx.lineTo(x, 34); ctx.lineTo(x - 6, 26); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#fff'; ctx.beginPath();
  ctx.moveTo(cx - 6, 14); ctx.lineTo(cx + 6, 14); ctx.lineTo(cx, 22); ctx.closePath(); ctx.fill();
}

const MAP_TILE_COLORS = {
  [T.DEEP]: '#174a73', [T.WATER]: '#2a7fa8', [T.SAND]: '#ecd9a0', [T.GRASS]: '#69a84f',
  [T.FOREST]: '#3f7d3c', [T.WHEAT]: '#dcb95e', [T.DESERT]: '#eac98c', [T.SNOW]: '#eef4f8',
  [T.SWAMP]: '#5d7a4a', [T.ROCK]: '#8a7f74', [T.LAVA]: '#c1440e', [T.PATH]: '#c9a876',
  [T.BRIDGE]: '#9a7448', [T.PLAZA]: '#cfc4ae', [T.DOCK]: '#8a6844',
};

export function drawMinimap(ctx, state, world) {
  const mw = 214, mh = 158, x = VIEW_W - mw - 16, y = 14;
  panel(ctx, x - 6, y - 6, mw + 12, mh + 30);
  ctx.save();
  roundRect(ctx, x, y, mw, mh, 8); ctx.clip();
  const sx = mw / W, sy = mh / H;
  for (let ty = 0; ty < H; ty += 2) for (let tx = 0; tx < W; tx += 2) {
    ctx.fillStyle = MAP_TILE_COLORS[world.terrain[ty * W + tx]];
    ctx.fillRect(x + tx * sx, y + ty * sy, sx * 2 + 1, sy * 2 + 1);
  }
  // towns + objective + player
  for (const t of world.towns) {
    ctx.fillStyle = '#fff3d6'; ctx.strokeStyle = 'rgba(60,35,0,0.8)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x + t.x * sx, y + t.y * sy, 3.4, 0, 6.29); ctx.fill(); ctx.stroke();
  }
  if (state.objective) {
    const ox = x + (state.objective.x / TILE) * sx, oy = y + (state.objective.y / TILE) * sy;
    const pulse = 5 + Math.sin(state.time * 5) * 1.6;
    ctx.fillStyle = GOLD; ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(ox, oy - pulse); ctx.lineTo(ox + pulse * 0.75, oy); ctx.lineTo(ox, oy + pulse); ctx.lineTo(ox - pulse * 0.75, oy); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  const px = x + (state.player.x / TILE) * sx, py = y + (state.player.y / TILE) * sy;
  ctx.fillStyle = '#ef476f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, 4.6, 0, 6.29); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = PARCH; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('LANTERN ARCHIPELAGO  ·  M = map', x + mw / 2, y + mh + 19);
}

function drawQuestTracker(ctx, state) {
  const q = state.quest;
  const x = VIEW_W - 342, y = 196, wdt = 326;
  panel(ctx, x, y, wdt, q ? 96 : 62);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD; ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText(q ? '📦 COURIER CONTRACT' : '📦 COURIER GUILD', x + 16, y + 26);
  ctx.fillStyle = PARCH; ctx.font = '15px Georgia, serif';
  if (!q) {
    ctx.fillText('Find a guild giver ( ! ) in any town.', x + 16, y + 50);
    return;
  }
  wrapText(ctx, `Deliver ${q.parcel} to ${q.toName}`, x + 16, y + 50, wdt - 32, 19, 2);
  const d = state.objective ? Math.round(Math.hypot(state.objective.x - state.player.x, state.objective.y - state.player.y) / TILE) : 0;
  const urgent = q.timeLeft < 30;
  ctx.fillStyle = urgent ? '#ff8fa3' : '#7bf1a8'; ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText(`◆ ${d} paces   ⏳ ${Math.max(0, Math.ceil(q.timeLeft))}s   🪙 ${q.reward}`, x + 16, y + 86);
}

function drawClock(ctx, state) {
  const x = VIEW_W - 226, y = VIEW_H - 58;
  panel(ctx, x, y, 210, 44);
  const hh = Math.floor(state.timeOfDay), mm = Math.floor((state.timeOfDay % 1) * 60);
  const icon = state.timeOfDay > 6 && state.timeOfDay < 18.5 ? '☀' : '☾';
  const weather = state.weather === 'rain' ? '🌧 rain' : state.weather === 'mist' ? '🌫 mist' : 'clear';
  const mode = state.player.mode === 'boat' ? '⛵ sailing' : state.player.mode === 'horse' ? '🐴 riding' : '🚶 on foot';
  ctx.fillStyle = PARCH; ctx.font = '15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(`${icon} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${weather} · ${mode}`, x + 105, y + 28);
}

export function toast(state, title, body = '') {
  state.toasts.push({ title, body, t: 0, life: 4.6 });
  if (state.toasts.length > 3) state.toasts.shift();
}
function drawToasts(ctx, state) {
  let y = 128;
  for (const t of state.toasts) {
    const a = clamp(Math.min(t.t * 4, (t.life - t.t) * 2), 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    const wdt = 380, x = VIEW_W / 2 - wdt / 2;
    panel(ctx, x, y, wdt, t.body ? 64 : 44);
    ctx.fillStyle = GOLD; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(t.title, VIEW_W / 2, y + 27);
    if (t.body) { ctx.fillStyle = PARCH; ctx.font = '14px Georgia, serif'; ctx.fillText(t.body, VIEW_W / 2, y + 50); }
    ctx.restore();
    y += (t.body ? 64 : 44) + 10;
  }
}

export function wrapText(ctx, text, x, y, maxW, lineH, maxLines = 6) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y); y += lineH; lines++;
      if (lines >= maxLines) return y;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y); y += lineH; }
  return y;
}

// ---- full map ----
export function drawFullMap(ctx, state, world) {
  ctx.fillStyle = 'rgba(12,16,26,0.72)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const mw = 840, mh = 620, x = 36, y = 50;
  panel(ctx, x - 14, y - 38, mw + 28, mh + 66, 18);
  ctx.fillStyle = GOLD; ctx.font = 'bold 26px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('🗺  Map of the Lantern Archipelago', x, y - 10);
  ctx.fillStyle = PARCH; ctx.font = '14px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText('M / Esc to close', x + mw, y - 10);
  ctx.save(); roundRect(ctx, x, y, mw, mh, 10); ctx.clip();
  ctx.fillStyle = '#174a73'; ctx.fillRect(x, y, mw, mh);
  const sx = mw / W, sy = mh / H;
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    if (!state.explored[ty * W + tx]) continue;
    ctx.fillStyle = MAP_TILE_COLORS[world.terrain[ty * W + tx]];
    ctx.fillRect(x + tx * sx, y + ty * sy, sx + 0.7, sy + 0.7);
  }
  // route to objective
  if (state.objective) {
    ctx.strokeStyle = 'rgba(90,50,0,0.85)'; ctx.lineWidth = 7; ctx.setLineDash([11, 8]);
    ctx.lineDashOffset = -state.time * 26;
    ctx.beginPath();
    ctx.moveTo(x + (state.player.x / TILE) * sx, y + (state.player.y / TILE) * sy);
    const mx = x + ((state.player.x + state.objective.x) / 2 / TILE) * sx;
    const my = y + ((state.player.y + state.objective.y) / 2 / TILE) * sy - 26;
    ctx.quadraticCurveTo(mx, my, x + (state.objective.x / TILE) * sx, y + (state.objective.y / TILE) * sy);
    ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.6; ctx.stroke(); ctx.setLineDash([]);
  }
  for (const lm of world.landmarks) {
    if (!state.discovered.has(lm.id)) continue;
    ctx.fillStyle = '#c77dff';
    ctx.beginPath(); ctx.arc(x + lm.x * sx, y + lm.y * sy, 4, 0, 6.29); ctx.fill();
  }
  for (const t of world.towns) {
    const txp = x + t.x * sx, typ = y + t.y * sy;
    const known = state.discovered.has('town:' + t.id);
    ctx.fillStyle = known ? '#fff3d6' : 'rgba(255,243,214,0.35)';
    ctx.strokeStyle = 'rgba(60,35,0,0.9)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(txp, typ, 6, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(20,16,8,0.85)'; ctx.lineWidth = 4;
    const label = known ? t.name : '???';
    ctx.strokeText(label, txp, typ - 12);
    ctx.fillStyle = known ? '#fff3d6' : 'rgba(255,243,214,0.6)';
    ctx.fillText(label, txp, typ - 12);
    const lantern = world.lanterns.find(l => l.town === t.id);
    ctx.font = '15px Georgia, serif';
    ctx.fillText(lantern && lantern.lit ? '🏮' : '·', txp + 16, typ + 5);
  }
  if (state.objective) {
    const ox = x + (state.objective.x / TILE) * sx, oy = y + (state.objective.y / TILE) * sy;
    ctx.fillStyle = GOLD; ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ox, oy - 13); ctx.lineTo(ox + 10, oy); ctx.lineTo(ox, oy + 13); ctx.lineTo(ox - 10, oy); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  const px = x + (state.player.x / TILE) * sx, py = y + (state.player.y / TILE) * sy;
  ctx.fillStyle = '#ef476f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(px, py, 7, 0, 6.29); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(state.player.dir) * 16, py + Math.sin(state.player.dir) * 16); ctx.stroke();
  ctx.restore();

  // side ledger
  const lx = x + mw + 34, lw = VIEW_W - lx - 24;
  panel(ctx, lx, y - 38, lw, mh + 66, 18);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD; ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('Courier Ledger', lx + 18, y - 4);
  ctx.fillStyle = PARCH; ctx.font = '15px Georgia, serif';
  let ly = y + 28;
  const rows = [
    `Level ${state.player.level} · 🪙 ${state.player.coins}`,
    `Deliveries: ${state.deliveries}`,
    `Sky-shards: ${state.shardsGot} / 42`,
    `Landmarks: ${[...state.discovered].filter(d => !d.startsWith('town:')).length} / 8`,
    `Great Lanterns: ${state.litCount} / 7`,
  ];
  for (const r of rows) { ctx.fillText(r, lx + 18, ly); ly += 26; }
  ly += 8;
  ctx.fillStyle = GOLD; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('The Seven Towns', lx + 18, ly); ly += 26;
  ctx.font = '14.5px Georgia, serif';
  for (const t of world.towns) {
    const lantern = world.lanterns.find(l => l.town === t.id);
    ctx.fillStyle = state.discovered.has('town:' + t.id) ? PARCH : 'rgba(255,243,214,0.45)';
    ctx.fillText(`${lantern && lantern.lit ? '🏮' : '○'} ${state.discovered.has('town:' + t.id) ? t.name : 'Undiscovered'}`, lx + 18, ly);
    ly += 24;
  }
  ly += 10;
  ctx.fillStyle = GOLD; ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('Current contract', lx + 18, ly); ly += 26;
  ctx.fillStyle = PARCH; ctx.font = '14.5px Georgia, serif';
  if (state.quest) ly = wrapText(ctx, `Deliver ${state.quest.parcel} from ${state.quest.fromName} to ${state.quest.toName}. Reward 🪙${state.quest.reward}.`, lx + 18, ly, lw - 36, 21, 5);
  else ly = wrapText(ctx, 'No contract. Speak to a guild giver marked ! in any town.', lx + 18, ly, lw - 36, 21, 4);
  ly += 12;
  ctx.fillStyle = 'rgba(255,243,214,0.75)'; ctx.font = '13px Georgia, serif';
  wrapText(ctx, 'Cross by causeway bridges on horseback, or sail the straits. Light every Great Lantern to win.', lx + 18, ly, lw - 36, 19, 4);
}

// ---- dialogue / shop / log / help ----
export function drawDialogue(ctx, state) {
  const d = state.dialogue; if (!d) return;
  const wdt = 760, x = VIEW_W / 2 - wdt / 2, y = VIEW_H - 208;
  panel(ctx, x, y, wdt, 168, 18);
  ctx.fillStyle = GOLD; ctx.font = 'bold 20px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(d.name, x + 28, y + 40);
  ctx.fillStyle = 'rgba(255,243,214,0.7)'; ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText(d.role, x + 28 + ctx.measureText(d.name).width + 34, y + 40);
  ctx.fillStyle = PARCH; ctx.font = '18px Georgia, serif';
  wrapText(ctx, d.text, x + 28, y + 76, wdt - 56, 26, 3);
  ctx.fillStyle = '#7bf1a8'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText(d.hint || 'E / click to continue', x + wdt - 28, y + 146);
}

export function drawShop(ctx, state) {
  ctx.fillStyle = 'rgba(12,16,26,0.6)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const wdt = 620, x = VIEW_W / 2 - wdt / 2, y = 96;
  panel(ctx, x, y, wdt, 500, 18);
  ctx.fillStyle = GOLD; ctx.font = 'bold 27px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('🏪  Guild Outfitter', VIEW_W / 2, y + 46);
  ctx.fillStyle = PARCH; ctx.font = '16px Georgia, serif';
  ctx.fillText(`Your purse: 🪙 ${state.player.coins}      (number keys or click · Esc to leave)`, VIEW_W / 2, y + 76);
  SHOP_ITEMS.forEach((item, i) => {
    const iy = y + 100 + i * 72;
    const owned = (item.id === 'sail' && state.upgrades.sail) || (item.id === 'boots' && state.upgrades.boots) || (item.id === 'heart' && state.upgrades.heart);
    ctx.fillStyle = state.shopSel === i ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, x + 26, iy, wdt - 52, 60, 12); ctx.fill();
    ctx.strokeStyle = state.shopSel === i ? GOLD : 'rgba(255,243,214,0.25)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = PARCH; ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(`${i + 1}. ${item.name}`, x + 46, iy + 27);
    ctx.fillStyle = 'rgba(255,243,214,0.75)'; ctx.font = '14px Georgia, serif';
    ctx.fillText(item.desc, x + 46, iy + 49);
    ctx.textAlign = 'right'; ctx.font = 'bold 18px Georgia, serif';
    ctx.fillStyle = owned ? '#7bf1a8' : state.player.coins >= item.price ? GOLD : '#ff8fa3';
    ctx.fillText(owned ? 'OWNED' : `🪙 ${item.price}`, x + wdt - 46, iy + 38);
  });
}

export function drawQuestLog(ctx, state, world) {
  ctx.fillStyle = 'rgba(12,16,26,0.6)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const wdt = 660, x = VIEW_W / 2 - wdt / 2, y = 84;
  panel(ctx, x, y, wdt, 540, 18);
  ctx.fillStyle = GOLD; ctx.font = 'bold 27px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('📜  Courier Journal', VIEW_W / 2, y + 48);
  ctx.textAlign = 'left'; ctx.fillStyle = PARCH; ctx.font = '17px Georgia, serif';
  let ly = y + 96;
  if (state.quest) {
    ly = wrapText(ctx, `Active contract: deliver ${state.quest.parcel} to ${state.quest.toName} (from ${state.quest.fromName}). Reward 🪙${state.quest.reward}, ${state.quest.xp} XP. Time left ${Math.ceil(state.quest.timeLeft)}s — the bonus fades when the bell rings, the parcel does not.`, x + 36, ly, wdt - 72, 25, 4);
  } else ly = wrapText(ctx, 'No active contract. Guild givers marked ! in every town always have parcels waiting.', x + 36, ly, wdt - 72, 25, 3);
  ly += 16;
  ctx.fillStyle = GOLD; ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText('The Long Task', x + 36, ly); ly += 30;
  ctx.fillStyle = PARCH; ctx.font = '16px Georgia, serif';
  ly = wrapText(ctx, `Light the seven Great Lanterns (${state.litCount}/7). Each town keeps one; stand before it and press E. Lit lanterns calm the straits, pay a guild bounty, and mark the town forever on your map.`, x + 36, ly, wdt - 72, 24, 4);
  ly += 14;
  ctx.fillStyle = GOLD; ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText('Field notes', x + 36, ly); ly += 30;
  ctx.fillStyle = PARCH; ctx.font = '16px Georgia, serif';
  const notes = [
    `Deliveries completed: ${state.deliveries} · Sky-shards gathered: ${state.shardsGot}/42`,
    `Towns discovered: ${world.towns.filter(t => state.discovered.has('town:' + t.id)).length}/7 · Landmarks: ${[...state.discovered].filter(d => !d.startsWith('town:')).length}/8`,
    'Wolves guard the pine and snow roads; slimes haunt the mire and ember shore.',
    'Press F beside water to launch your boat, F on land to call your horse.',
  ];
  for (const n of notes) ly = wrapText(ctx, '•  ' + n, x + 36, ly, wdt - 72, 24, 2) + 4;
  ctx.fillStyle = '#7bf1a8'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('Q / Esc to close', VIEW_W / 2, y + 512);
}

export function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(12,16,26,0.62)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const wdt = 720, x = VIEW_W / 2 - wdt / 2, y = 64;
  panel(ctx, x, y, wdt, 592, 18);
  ctx.fillStyle = GOLD; ctx.font = 'bold 28px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('How to Play', VIEW_W / 2, y + 50);
  ctx.textAlign = 'left'; ctx.fillStyle = PARCH; ctx.font = '16.5px Georgia, serif';
  let ly = y + 92;
  ly = wrapText(ctx, 'You are the new courier of the Lantern Archipelago. Take delivery contracts from guild givers, cross six island biomes by causeway, horseback and sail, and relight the seven Great Lanterns to win.', x + 40, ly, wdt - 80, 24, 4);
  ly += 14;
  const rows = [
    ['W A S D / arrows', 'Walk, ride or sail (mouse click also steers)'],
    ['Shift', 'Sprint (drains stamina)'],
    ['E', 'Talk · accept / deliver · light a Great Lantern · shop'],
    ['F', 'Mount horse on land · launch / beach the boat by water'],
    ['Space / J / click', 'Sword swing'],
    ['M', 'Full map with route + fog of war'],
    ['Q', 'Courier journal (quest log)'],
    ['P / Esc', 'Pause'], ['H', 'This help'], ['N', 'Mute music & sound'],
  ];
  for (const [k, v] of rows) {
    ctx.fillStyle = GOLD; ctx.font = 'bold 15.5px Georgia, serif';
    ctx.fillText(k, x + 40, ly);
    ctx.fillStyle = PARCH; ctx.font = '15.5px Georgia, serif';
    ctx.fillText(v, x + 250, ly);
    ly += 28;
  }
  ly += 8;
  ctx.fillStyle = 'rgba(255,243,214,0.85)'; ctx.font = '15px Georgia, serif';
  wrapText(ctx, 'Progress saves automatically in your browser. Falling in battle wakes you at the nearest town, purse lighter but parcel intact.', x + 40, ly, wdt - 80, 22, 3);
  ctx.fillStyle = '#7bf1a8'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('H / Esc to close', VIEW_W / 2, y + 564);
}

export function drawTitle(ctx, state, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, 'rgba(16,24,52,0.28)');
  g.addColorStop(0.55, 'rgba(16,24,52,0.08)');
  g.addColorStop(1, 'rgba(10,14,30,0.62)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '54px Georgia, serif';
  ctx.fillText('🏮', VIEW_W / 2, 128 + Math.sin(time * 1.6) * 5);
  ctx.font = 'bold 74px Georgia, serif';
  ctx.strokeStyle = 'rgba(50,28,4,0.9)'; ctx.lineWidth = 9;
  ctx.strokeText('LANTERN ARCHIPELAGO', VIEW_W / 2, 210);
  const tg = ctx.createLinearGradient(0, 150, 0, 215);
  tg.addColorStop(0, '#fff3c4'); tg.addColorStop(0.6, '#ffd166'); tg.addColorStop(1, '#f4a261');
  ctx.fillStyle = tg; ctx.fillText('LANTERN ARCHIPELAGO', VIEW_W / 2, 210);
  ctx.font = 'italic 27px Georgia, serif'; ctx.fillStyle = '#fff3d6';
  ctx.strokeStyle = 'rgba(40,24,6,0.85)'; ctx.lineWidth = 5;
  ctx.strokeText('Courier of the Drowned Roads', VIEW_W / 2, 254);
  ctx.fillText('Courier of the Drowned Roads', VIEW_W / 2, 254);
  ctx.font = '18px Georgia, serif';
  const lines = [
    'Seven towns. Six wild biomes. One satchel.',
    'Deliver parcels by causeway, horseback and sail —',
    'and relight the seven Great Lanterns.',
  ];
  lines.forEach((l, i) => {
    ctx.strokeText(l, VIEW_W / 2, 306 + i * 28);
    ctx.fillText(l, VIEW_W / 2, 306 + i * 28);
  });
  for (const b of TITLE_BUTTONS) {
    const hover = state.mouse.x >= b.x && state.mouse.x <= b.x + b.w && state.mouse.y >= b.y && state.mouse.y <= b.y + b.h;
    ctx.fillStyle = hover ? 'rgba(228,87,46,0.95)' : 'rgba(26,22,16,0.82)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 16); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = '#fff3d6'; ctx.font = 'bold 21px Georgia, serif';
    ctx.fillText(b.label, VIEW_W / 2, b.y + b.h / 2 + 7);
  }
  ctx.font = '14.5px Georgia, serif'; ctx.fillStyle = 'rgba(255,243,214,0.9)';
  ctx.fillText('WASD move · E talk · F horse/boat · Space sword · M map · Q journal', VIEW_W / 2, 616);
  if (state.hasSave) ctx.fillText('A saved journey will continue where you left it.', VIEW_W / 2, 642);
}

export function drawEnding(ctx, state, won) {
  ctx.fillStyle = won ? 'rgba(20,16,40,0.66)' : 'rgba(30,8,8,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '64px Georgia, serif';
  ctx.fillText(won ? '🏮✨🏮' : '🌊', VIEW_W / 2, 190);
  ctx.font = 'bold 56px Georgia, serif'; ctx.fillStyle = GOLD;
  ctx.fillText(won ? 'THE STRAITS SING AGAIN' : 'THE TIDE TAKES YOU', VIEW_W / 2, 272);
  ctx.fillStyle = PARCH; ctx.font = '20px Georgia, serif';
  const lines = won ? [
    'All seven Great Lanterns burn over the archipelago.',
    `Deliveries: ${state.deliveries} · Sky-shards: ${state.shardsGot}/42 · Level ${state.player.level}`,
    'The guild names you Courier of the Drowned Roads, first of your line.',
    'Keep exploring — or press R for a fresh journey.',
  ] : [
    'You wake on the harbor stones, satchel still buckled.',
    'The guild fishes couriers out of trouble. It is in the charter.',
    'Press E to get up and keep delivering.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, 330 + i * 36));
}
