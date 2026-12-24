// Canvas renderer: textured terrain, animated water, layered trees and rooftops,
// characters with walk cycles, mounts, particles, day/night light and weather.
// Everything is drawn with paths and gradients — no image assets at all.
import { TILE, W, H, T, tileAt } from './world.js';
import { hash2, clamp } from './rng.js';

export const VIEW_W = 1280, VIEW_H = 720;

const TILE_COLORS = {
  [T.DEEP]: ['#14507e', '#175a8c', '#124a76'],
  [T.WATER]: ['#2a7fa8', '#2f8ab4', '#25759c'],
  [T.SAND]: ['#ecd9a0', '#f2e2ac', '#e6d194'],
  [T.GRASS]: ['#69a84f', '#72b356', '#619e48'],
  [T.FOREST]: ['#4d8a44', '#548f49', '#477f3f'],
  [T.WHEAT]: ['#dcb95e', '#e4c46a', '#d4af52'],
  [T.DESERT]: ['#eac98c', '#f0d296', '#e2bd7c'],
  [T.SNOW]: ['#eef4f8', '#f6fafc', '#e4edf4'],
  [T.SWAMP]: ['#5d7a4a', '#647f50', '#556f44'],
  [T.ROCK]: ['#8a7f74', '#94887c', '#7e7368'],
  [T.LAVA]: ['#c1440e', '#d35400', '#a83a0c'],
  [T.PATH]: ['#c9a876', '#d2b282', '#c09e6a'],
  [T.BRIDGE]: ['#9a7448', '#a37d4e', '#8f6a40'],
  [T.PLAZA]: ['#cfc4ae', '#d8cdb8', '#c6bba4'],
  [T.DOCK]: ['#8a6844', '#93714c', '#7f603c'],
};

export function drawTerrain(ctx, world, cam, time) {
  const x0 = Math.max(0, Math.floor(cam.x / TILE)), x1 = Math.min(W - 1, Math.ceil((cam.x + VIEW_W) / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE)), y1 = Math.min(H - 1, Math.ceil((cam.y + VIEW_H) / TILE));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const t = world.terrain[ty * W + tx];
    const sx = tx * TILE - cam.x, sy = ty * TILE - cam.y;
    const v = hash2(tx, ty, 23);
    ctx.fillStyle = TILE_COLORS[t][v < 0.4 ? 0 : v < 0.75 ? 1 : 2];
    ctx.fillRect(sx, sy, TILE + 1, TILE + 1);
    if (t === T.WATER || t === T.DEEP) drawWaterTile(ctx, sx, sy, tx, ty, time, t);
    else if (t === T.BRIDGE || t === T.DOCK) drawPlanks(ctx, sx, sy, tx, ty);
    else if (t === T.PLAZA) drawCobbles(ctx, sx, sy, tx, ty);
    else if (t === T.LAVA) drawLava(ctx, sx, sy, tx, ty, time);
    else if (t === T.GRASS || t === T.FOREST || t === T.SWAMP) drawGrassTufts(ctx, sx, sy, tx, ty, t);
    else if (t === T.DESERT || t === T.SAND) drawSandRipples(ctx, sx, sy, tx, ty);
    else if (t === T.SNOW) drawSnowSparkle(ctx, sx, sy, tx, ty, time);
    // foam where land meets water
    if (t === T.SAND || t === T.PATH) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      const wob = Math.sin(time * 2 + tx * 1.3 + ty) * 1.5;
      if (tileAt(world, tx, ty - 1) <= T.WATER) ctx.fillRect(sx, sy + wob, TILE, 3);
      if (tileAt(world, tx, ty + 1) <= T.WATER) ctx.fillRect(sx, sy + TILE - 3 + wob, TILE, 3);
      if (tileAt(world, tx - 1, ty) <= T.WATER) ctx.fillRect(sx + wob, sy, 3, TILE);
      if (tileAt(world, tx + 1, ty) <= T.WATER) ctx.fillRect(sx + TILE - 3 + wob, sy, 3, TILE);
    }
  }
}
function drawWaterTile(ctx, sx, sy, tx, ty, time, t) {
  ctx.strokeStyle = t === T.DEEP ? 'rgba(140,200,235,0.20)' : 'rgba(220,245,255,0.35)';
  ctx.lineWidth = 1.6;
  const ph = hash2(tx, ty, 5) * 6.28;
  for (let k = 0; k < 2; k++) {
    const yy = sy + 9 + k * 15 + Math.sin(time * 1.6 + ph + k * 2) * 2;
    ctx.beginPath();
    ctx.moveTo(sx + 4, yy);
    ctx.quadraticCurveTo(sx + 11, yy - 3, sx + 18, yy);
    ctx.quadraticCurveTo(sx + 24, yy + 3, sx + 29, yy);
    ctx.stroke();
  }
}
function drawPlanks(ctx, sx, sy, tx, ty) {
  ctx.strokeStyle = 'rgba(70,45,20,0.45)'; ctx.lineWidth = 1.4;
  for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(sx, sy + k * 8); ctx.lineTo(sx + TILE, sy + k * 8); ctx.stroke(); }
  ctx.fillStyle = 'rgba(60,38,16,0.6)';
  if (hash2(tx, ty, 3) > 0.5) { ctx.beginPath(); ctx.arc(sx + 6, sy + 6, 1.6, 0, 6.29); ctx.arc(sx + 26, sy + 26, 1.6, 0, 6.29); ctx.fill(); }
}
function drawCobbles(ctx, sx, sy, tx, ty) {
  ctx.strokeStyle = 'rgba(120,105,80,0.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(sx + 10 + hash2(tx, ty, 8) * 8, sy + 10, 6, 0, 6.29);
  ctx.arc(sx + 22, sy + 23 + hash2(tx, ty, 9) * 5, 5, 0, 6.29);
  ctx.stroke();
}
function drawLava(ctx, sx, sy, tx, ty, time) {
  const g = 0.5 + 0.5 * Math.sin(time * 2.4 + hash2(tx, ty, 4) * 9);
  ctx.fillStyle = `rgba(255,${150 + Math.floor(g * 70)},40,${0.35 + g * 0.4})`;
  ctx.beginPath(); ctx.ellipse(sx + 16, sy + 16, 11, 6, hash2(tx, ty, 6) * 3, 0, 6.29); ctx.fill();
}
function drawGrassTufts(ctx, sx, sy, tx, ty, t) {
  ctx.strokeStyle = t === T.SWAMP ? 'rgba(40,70,35,0.5)' : 'rgba(46,110,40,0.45)';
  ctx.lineWidth = 1.4;
  for (let k = 0; k < 3; k++) {
    const gx = sx + 6 + hash2(tx * 3 + k, ty, 21) * 20, gy = sy + 10 + hash2(tx, ty * 3 + k, 22) * 18;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4, gy - 7); ctx.stroke();
  }
}
function drawSandRipples(ctx, sx, sy, tx, ty) {
  ctx.strokeStyle = 'rgba(190,150,80,0.35)'; ctx.lineWidth = 1.3;
  ctx.beginPath();
  const yy = sy + 8 + hash2(tx, ty, 31) * 16;
  ctx.moveTo(sx + 3, yy); ctx.quadraticCurveTo(sx + 16, yy - 4, sx + 29, yy); ctx.stroke();
}
function drawSnowSparkle(ctx, sx, sy, tx, ty, time) {
  if (hash2(tx, ty, 41) < 0.55) return;
  const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 2 + hash2(tx, ty, 42) * 9));
  ctx.fillStyle = `rgba(255,255,255,${tw})`;
  const gx = sx + 6 + hash2(tx, ty, 43) * 20, gy = sy + 6 + hash2(tx, ty, 44) * 20;
  ctx.fillRect(gx - 1, gy - 3, 2, 6); ctx.fillRect(gx - 3, gy - 1, 6, 2);
}

export function shadow(ctx, x, y, rx, ry, a = 0.22) {
  ctx.fillStyle = `rgba(20,30,20,${a})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.29); ctx.fill();
}

// ---- decor & buildings (drawn in y-sorted order with entities) ----
export function drawDecor(ctx, d, cam, time, night) {
  const x = d.x - cam.x, y = d.y - cam.y;
  if (x < -90 || y < -110 || x > VIEW_W + 90 || y > VIEW_H + 90) return;
  const s = d.s || 1;
  switch (d.kind) {
    case 'pine': case 'snowpine': {
      shadow(ctx, x + 4, y + 4, 15 * s, 6 * s);
      ctx.fillStyle = '#6d4c2f'; ctx.fillRect(x - 2.5 * s, y - 8 * s, 5 * s, 10 * s);
      const greens = d.kind === 'snowpine' ? ['#2f5d50', '#38695a', '#42755f'] : ['#27663a', '#2f7a44', '#388a4d'];
      for (let k = 0; k < 3; k++) {
        const wdt = (30 - k * 7) * s, top = y - (46 - k * 13) * s, bot = y - (12 + k * 11) * s;
        ctx.fillStyle = greens[k];
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - wdt / 2, bot); ctx.lineTo(x + wdt / 2, bot); ctx.closePath(); ctx.fill();
        if (d.kind === 'snowpine') {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - wdt / 5, top + 9 * s); ctx.lineTo(x + wdt / 5, top + 9 * s); ctx.closePath(); ctx.fill();
        }
      }
      break;
    }
    case 'oak': case 'willow': {
      shadow(ctx, x + 6, y + 5, 20 * s, 8 * s);
      ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = 6 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 3 * s, y - 14 * s, x - 2 * s, y - 24 * s); ctx.stroke();
      const cols = d.kind === 'willow' ? ['#7fae56', '#8fbc62', '#6d9c4a'] : ['#3f9142', '#4da34d', '#35803a'];
      const sway = Math.sin(time * 1.1 + d.seed) * 1.6;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.28 + d.seed;
        const cx = x + Math.cos(a) * 13 * s + sway, cy = y - 34 * s + Math.sin(a) * 8 * s;
        ctx.fillStyle = cols[k % 3];
        ctx.beginPath(); ctx.arc(cx, cy, (14 - (k % 2) * 3) * s, 0, 6.29); ctx.fill();
      }
      ctx.fillStyle = cols[1];
      ctx.beginPath(); ctx.arc(x + sway, y - 40 * s, 15 * s, 0, 6.29); ctx.fill();
      if (d.kind === 'willow') {
        ctx.strokeStyle = 'rgba(110,160,80,0.7)'; ctx.lineWidth = 2;
        for (let k = -2; k <= 2; k++) {
          ctx.beginPath(); ctx.moveTo(x + k * 9 * s, y - 34 * s);
          ctx.quadraticCurveTo(x + k * 11 * s + sway, y - 14 * s, x + k * 10 * s, y - 2 * s); ctx.stroke();
        }
      }
      break;
    }
    case 'palm': {
      shadow(ctx, x + 8, y + 4, 16 * s, 6 * s);
      ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 6 * s, y - 22 * s, x + 13 * s, y - 38 * s); ctx.stroke();
      ctx.strokeStyle = '#3d9970'; ctx.lineWidth = 3.4 * s;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * 6.28 + Math.sin(time + d.seed) * 0.05;
        ctx.beginPath(); ctx.moveTo(x + 13 * s, y - 38 * s);
        ctx.quadraticCurveTo(x + 13 * s + Math.cos(a) * 17 * s, y - 46 * s + Math.sin(a) * 6 * s,
          x + 13 * s + Math.cos(a) * 26 * s, y - 34 * s + Math.sin(a) * 12 * s);
        ctx.stroke();
      }
      break;
    }
    case 'cactus': {
      shadow(ctx, x + 3, y + 3, 10 * s, 4 * s);
      ctx.fillStyle = '#4a7c59';
      roundRect(ctx, x - 5 * s, y - 34 * s, 10 * s, 36 * s, 5 * s); ctx.fill();
      roundRect(ctx, x - 14 * s, y - 26 * s, 6 * s, 14 * s, 3 * s); ctx.fill();
      roundRect(ctx, x + 8 * s, y - 30 * s, 6 * s, 17 * s, 3 * s); ctx.fill();
      ctx.fillStyle = '#ef476f'; ctx.beginPath(); ctx.arc(x, y - 36 * s, 3.4 * s, 0, 6.29); ctx.fill();
      break;
    }
    case 'rock': case 'menhir': {
      shadow(ctx, x + 3, y + 3, 13 * s, 5 * s);
      ctx.fillStyle = d.kind === 'menhir' ? '#9b948a' : '#8d857b';
      ctx.beginPath();
      if (d.kind === 'menhir') { ctx.moveTo(x - 8 * s, y); ctx.lineTo(x - 6 * s, y - 42 * s); ctx.lineTo(x + 5 * s, y - 46 * s); ctx.lineTo(x + 8 * s, y); }
      else { ctx.moveTo(x - 13 * s, y); ctx.lineTo(x - 7 * s, y - 14 * s); ctx.lineTo(x + 4 * s, y - 18 * s); ctx.lineTo(x + 13 * s, y - 6 * s); ctx.lineTo(x + 12 * s, y); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.moveTo(x - 6 * s, y - 4 * s); ctx.lineTo(x - 2 * s, y - (d.kind === 'menhir' ? 38 : 14) * s); ctx.lineTo(x + 3 * s, y - 4 * s); ctx.closePath(); ctx.fill();
      break;
    }
    case 'arch': {
      shadow(ctx, x, y + 4, 52 * s, 10 * s);
      ctx.strokeStyle = '#c98f4e'; ctx.lineWidth = 15 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y, 42 * s, Math.PI, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,160,0.6)'; ctx.lineWidth = 4 * s;
      ctx.beginPath(); ctx.arc(x, y, 48 * s, Math.PI * 1.05, Math.PI * 1.7); ctx.stroke();
      break;
    }
    case 'flowers': {
      const cols = ['#ef476f', '#ffd166', '#ffffff', '#c77dff'];
      for (let k = 0; k < 6; k++) {
        const fx = x + (hash2(k, d.seed, 51) - 0.5) * 26, fy = y + (hash2(d.seed, k, 52) - 0.5) * 16;
        ctx.fillStyle = cols[k % 4];
        for (let p = 0; p < 4; p++) { ctx.beginPath(); ctx.arc(fx + Math.cos(p * 1.57) * 2.6, fy + Math.sin(p * 1.57) * 2.6, 2.2, 0, 6.29); ctx.fill(); }
        ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.arc(fx, fy, 1.7, 0, 6.29); ctx.fill();
      }
      break;
    }
    case 'wheat': {
      ctx.strokeStyle = 'rgba(170,125,35,0.8)'; ctx.lineWidth = 1.6;
      const sway = Math.sin(time * 1.8 + d.seed + x * 0.02) * 2;
      for (let k = 0; k < 5; k++) {
        const gx = x - 10 + k * 5;
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.quadraticCurveTo(gx + sway, y - 10, gx + sway * 1.6, y - 17); ctx.stroke();
        ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.ellipse(gx + sway * 1.6, y - 18, 2.4, 4.4, sway * 0.08, 0, 6.29); ctx.fill();
      }
      break;
    }
    case 'floatlamp': {
      const bob = Math.sin(time * 1.8 + d.seed) * 2.4;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(x, y + 5 + bob * 0.4, 15, 4.6, 0, 0, 6.29); ctx.stroke();
      const g = ctx.createRadialGradient(x, y - 8 + bob, 2, x, y - 8 + bob, 44);
      g.addColorStop(0, `rgba(255,205,110,${0.30 + night * 0.4})`); g.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 8 + bob, 44, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffc65c';
      ctx.beginPath(); ctx.ellipse(x, y - 8 + bob, 9, 11, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#b83a2a'; ctx.fillRect(x - 6, y - 21 + bob, 12, 4); ctx.fillRect(x - 6, y + 1 + bob, 12, 4);
      break;
    }
    case 'lamp': {
      ctx.fillStyle = '#4a3728'; ctx.fillRect(x - 1.8, y - 30, 3.6, 30);
      ctx.fillRect(x - 6, y - 36, 12, 3);
      const glow = night > 0.25 || true;
      ctx.fillStyle = '#ffd98a';
      roundRect(ctx, x - 5, y - 33, 10, 12, 3); ctx.fill();
      ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.moveTo(x - 7, y - 33); ctx.lineTo(x, y - 40); ctx.lineTo(x + 7, y - 33); ctx.closePath(); ctx.fill();
      if (glow && night > 0.12) {
        const g = ctx.createRadialGradient(x, y - 27, 2, x, y - 27, 62);
        g.addColorStop(0, `rgba(255,190,90,${0.34 * night})`); g.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 27, 62, 0, 6.29); ctx.fill();
      }
      break;
    }
  }
}

export function drawBuilding(ctx, b, cam, time, night) {
  const x = b.x - cam.x, y = b.y - cam.y;
  if (x < -160 || y < -180 || x > VIEW_W + 160 || y > VIEW_H + 160) return;
  const w = b.w, h = b.h;
  shadow(ctx, x + 8, y + h * 0.52, w * 0.56, 13, 0.26);
  // walls
  ctx.fillStyle = b.wall; roundRect(ctx, x - w / 2, y - h / 2, w, h, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(110,80,50,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  // timber beams
  ctx.strokeStyle = 'rgba(120,85,50,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + 3, y - h / 2); ctx.lineTo(x - w / 2 + 3, y + h / 2);
  ctx.moveTo(x + w / 2 - 3, y - h / 2); ctx.lineTo(x + w / 2 - 3, y + h / 2);
  ctx.moveTo(x - w / 2, y + h / 2 - 3); ctx.lineTo(x + w / 2, y + h / 2 - 3);
  ctx.stroke();
  // door + windows (warm at night)
  ctx.fillStyle = '#6d4c2f'; roundRect(ctx, x - 9, y + h / 2 - 30, 18, 30, 7); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x + 5, y + h / 2 - 15, 2, 0, 6.29); ctx.fill();
  for (const sgn of [-1, 1]) {
    ctx.fillStyle = night > 0.3 ? '#ffca6a' : '#bfe3f2';
    roundRect(ctx, x + sgn * w * 0.3 - 8, y - 6, 16, 15, 2); ctx.fill();
    ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + sgn * w * 0.3, y - 6); ctx.lineTo(x + sgn * w * 0.3, y + 9); ctx.stroke();
  }
  // roof: two slabs with ridge + shingle lines
  const rh = h * 0.72;
  ctx.fillStyle = shade(b.roof, -18);
  ctx.beginPath(); ctx.moveTo(x - w / 2 - 9, y - h / 2 + 4); ctx.lineTo(x, y - h / 2 - rh); ctx.lineTo(x + w / 2 + 9, y - h / 2 + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = b.roof;
  ctx.beginPath(); ctx.moveTo(x - w / 2 - 9, y - h / 2 + 4); ctx.lineTo(x, y - h / 2 - rh); ctx.lineTo(x, y - h / 2 + 4); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1.4;
  for (let k = 1; k < 4; k++) {
    const t = k / 4, yy = y - h / 2 + 4 - rh * t, half = (w / 2 + 9) * (1 - t);
    ctx.beginPath(); ctx.moveTo(x - half, yy); ctx.lineTo(x + half, yy); ctx.stroke();
  }
  if (b.chimney) {
    ctx.fillStyle = '#9b7b63'; ctx.fillRect(x + w * 0.26, y - h / 2 - rh * 0.78, 11, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let k = 0; k < 3; k++) {
      const ph = ((time * 0.35 + b.seed + k / 3) % 1);
      ctx.beginPath(); ctx.arc(x + w * 0.26 + 5 + ph * 14, y - h / 2 - rh * 0.78 - ph * 30, 3 + ph * 6, 0, 6.29); ctx.fill();
    }
  }
  if (b.kind !== 'house') {
    ctx.fillStyle = '#4a3728'; roundRect(ctx, x - 26, y - h / 2 - rh - 24, 52, 17, 4); ctx.fill();
    ctx.fillStyle = '#ffe9b8'; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(b.kind === 'inn' ? 'INN' : b.kind === 'shop' ? 'SHOP' : 'STABLE', x, y - h / 2 - rh - 12);
  }
}

export function drawStall(ctx, st, cam, time) {
  const x = st.x - cam.x, y = st.y - cam.y;
  if (x < -90 || y < -90 || x > VIEW_W + 90 || y > VIEW_H + 90) return;
  shadow(ctx, x + 4, y + 16, 34, 8);
  ctx.fillStyle = '#8a6844'; ctx.fillRect(x - 30, y - 2, 60, 18);
  const goods = ['#e4572e', '#f4a261', '#2a9d8f', '#e9c46a', '#9b5de5'];
  for (let k = 0; k < 6; k++) { ctx.fillStyle = goods[(k + Math.floor(st.seed)) % 5]; ctx.beginPath(); ctx.arc(x - 22 + k * 9, y + 3, 4.6, 0, 6.29); ctx.fill(); }
  ctx.fillStyle = '#6d4c2f'; ctx.fillRect(x - 31, y - 30, 4, 30); ctx.fillRect(x + 27, y - 30, 4, 30);
  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = k % 2 ? '#fff6e5' : st.color;
    ctx.beginPath();
    ctx.moveTo(x - 36 + k * 12, y - 30); ctx.lineTo(x - 24 + k * 12, y - 30);
    ctx.lineTo(x - 20 + k * 12, y - 44); ctx.lineTo(x - 32 + k * 12, y - 44); ctx.closePath(); ctx.fill();
  }
}

export function drawFence(ctx, f, cam) {
  const x = f.x - cam.x, y = f.y - cam.y;
  if (x < -120 || y < -60 || x > VIEW_W + 120 || y > VIEW_H + 60) return;
  ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const dx = f.horiz ? 22 : 0, dy = f.horiz ? 0 : 14;
  for (let k = 0; k < f.len; k++) {
    ctx.beginPath(); ctx.moveTo(x + dx * k, y + dy * k); ctx.lineTo(x + dx * k, y + dy * k - 13); ctx.stroke();
  }
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + dx * (f.len - 1), y + dy * (f.len - 1) - 9); ctx.stroke();
}

export function drawLandmark(ctx, lm, cam, time, night) {
  const x = lm.px - cam.x, y = lm.py - cam.y;
  if (x < -220 || y < -280 || x > VIEW_W + 220 || y > VIEW_H + 220) return;
  if (lm.kind === 'lighthouse') {
    shadow(ctx, x + 8, y + 6, 30, 10);
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = k % 2 ? '#e4572e' : '#fff6e5';
      const wBot = 34 - k * 3.4, wTop = 34 - (k + 1) * 3.4;
      ctx.beginPath();
      ctx.moveTo(x - wBot / 2, y - k * 26); ctx.lineTo(x - wTop / 2, y - (k + 1) * 26);
      ctx.lineTo(x + wTop / 2, y - (k + 1) * 26); ctx.lineTo(x + wBot / 2, y - k * 26);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#333'; ctx.fillRect(x - 13, y - 146, 26, 7);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 9, y - 162, 18, 17);
    ctx.fillStyle = '#b83a2a'; ctx.beginPath(); ctx.moveTo(x - 14, y - 162); ctx.lineTo(x, y - 180); ctx.lineTo(x + 14, y - 162); ctx.closePath(); ctx.fill();
    if (night > 0.1) {
      const a = time * 0.55;
      const g = ctx.createRadialGradient(x, y - 153, 4, x, y - 153, 260);
      g.addColorStop(0, `rgba(255,215,130,${0.4 * night})`); g.addColorStop(1, 'rgba(255,215,130,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x, y - 153);
      ctx.arc(x, y - 153, 260, a - 0.16, a + 0.16); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, y - 153);
      ctx.arc(x, y - 153, 260, a + Math.PI - 0.16, a + Math.PI + 0.16); ctx.closePath(); ctx.fill();
    }
  } else if (lm.kind === 'windmill') {
    shadow(ctx, x + 8, y + 6, 34, 10);
    ctx.fillStyle = '#e8d8b8';
    ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.lineTo(x - 15, y - 96); ctx.lineTo(x + 15, y - 96); ctx.lineTo(x + 26, y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,85,50,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#a9712c'; ctx.beginPath(); ctx.moveTo(x - 20, y - 96); ctx.lineTo(x, y - 122); ctx.lineTo(x + 20, y - 96); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6d4c2f'; roundRect(ctx, x - 8, y - 28, 16, 28, 6); ctx.fill();
    const a = time * 0.7;
    ctx.save(); ctx.translate(x, y - 104); ctx.rotate(a);
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#fff6e5'; ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, -14); ctx.lineTo(11, -58); ctx.lineTo(0, -62); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#6d4c2f'; ctx.beginPath(); ctx.arc(x, y - 104, 6, 0, 6.29); ctx.fill();
  } else if (lm.kind === 'falls') {
    ctx.fillStyle = '#7e7368';
    ctx.beginPath(); ctx.moveTo(x - 46, y + 30); ctx.lineTo(x - 30, y - 66); ctx.lineTo(x + 30, y - 66); ctx.lineTo(x + 46, y + 30); ctx.closePath(); ctx.fill();
    const grad = ctx.createLinearGradient(0, y - 66, 0, y + 34);
    grad.addColorStop(0, 'rgba(200,240,255,0.95)'); grad.addColorStop(1, 'rgba(120,200,240,0.75)');
    ctx.fillStyle = grad; ctx.fillRect(x - 13, y - 66, 26, 98);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      const off = ((time * 90 + k * 26) % 96);
      ctx.beginPath(); ctx.moveTo(x - 9 + k * 6, y - 66 + off); ctx.lineTo(x - 9 + k * 6, y - 52 + off); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x - 16 + k * 8, y + 34 + Math.sin(time * 3 + k) * 2, 6, 0, 6.29); ctx.fill(); }
  } else if (lm.kind === 'wreck') {
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.32);
    shadow(ctx, 0, 14, 62, 12, 0.18);
    ctx.fillStyle = '#7a5a38';
    ctx.beginPath(); ctx.moveTo(-58, 0); ctx.quadraticCurveTo(0, 30, 58, -4); ctx.lineTo(46, -18); ctx.lineTo(-44, -14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(4, -14); ctx.lineTo(-6, -78); ctx.stroke();
    ctx.fillStyle = 'rgba(255,246,229,0.85)';
    ctx.beginPath(); ctx.moveTo(-6, -78); ctx.lineTo(30, -30); ctx.lineTo(-2, -26); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (lm.kind === 'shrine') {
    shadow(ctx, x, y + 8, 44, 11);
    ctx.fillStyle = '#cfc4ae'; ctx.fillRect(x - 40, y - 6, 80, 12);
    for (const sgn of [-1, 1]) { ctx.fillStyle = '#b83a2a'; ctx.fillRect(x + sgn * 30 - 5, y - 64, 10, 60); }
    ctx.fillStyle = '#8f2d22';
    ctx.beginPath(); ctx.moveTo(x - 48, y - 62); ctx.quadraticCurveTo(x, y - 84, x + 48, y - 62); ctx.lineTo(x + 38, y - 52); ctx.quadraticCurveTo(x, y - 70, x - 38, y - 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 30, 9 + Math.sin(time * 2.4) * 1.2, 0, 6.29); ctx.fill();
  } else if (lm.kind === 'peak') {
    ctx.fillStyle = '#aebfd0';
    ctx.beginPath(); ctx.moveTo(x - 70, y + 26); ctx.lineTo(x, y - 96); ctx.lineTo(x + 70, y + 26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(x - 26, y - 52); ctx.lineTo(x, y - 96); ctx.lineTo(x + 26, y - 52); ctx.lineTo(x + 10, y - 44); ctx.lineTo(x, y - 56); ctx.lineTo(x - 12, y - 42); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y - 96); ctx.lineTo(x, y - 122); ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.moveTo(x, y - 122); ctx.lineTo(x + 24 + Math.sin(time * 5) * 3, y - 115); ctx.lineTo(x, y - 107); ctx.closePath(); ctx.fill();
  }
}

export function drawGreatLantern(ctx, l, cam, time, night) {
  const x = l.x - cam.x, y = l.y - cam.y;
  if (x < -160 || y < -220 || x > VIEW_W + 160 || y > VIEW_H + 160) return;
  shadow(ctx, x + 6, y + 6, 30, 9);
  ctx.fillStyle = '#8d857b'; ctx.beginPath(); ctx.ellipse(x, y + 2, 27, 9, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#5d4326'; ctx.fillRect(x - 5, y - 74, 10, 76);
  ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x - 24, y - 46); ctx.lineTo(x + 24, y - 46); ctx.stroke();
  const lit = l.lit;
  const flick = 0.85 + Math.sin(time * 7 + l.flicker) * 0.15;
  if (lit) {
    const g = ctx.createRadialGradient(x, y - 96, 4, x, y - 96, 190);
    g.addColorStop(0, `rgba(255,205,110,${(0.34 + night * 0.3) * flick})`);
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 96, 190, 0, 6.29); ctx.fill();
  }
  // paper lantern body
  const grad = ctx.createRadialGradient(x - 6, y - 104, 4, x, y - 96, 34);
  if (lit) { grad.addColorStop(0, '#fff3c4'); grad.addColorStop(0.6, '#ffc65c'); grad.addColorStop(1, '#e4572e'); }
  else { grad.addColorStop(0, '#cfc8ba'); grad.addColorStop(1, '#8d857b'); }
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.ellipse(x, y - 96, 27, 33, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(120,60,20,0.55)'; ctx.lineWidth = 1.6;
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath(); ctx.ellipse(x, y - 96, Math.abs(k) * 10 + 4, 33, 0, 0, 6.29); ctx.stroke();
  }
  ctx.fillStyle = '#b83a2a'; ctx.fillRect(x - 13, y - 133, 26, 8); ctx.fillRect(x - 13, y - 67, 26, 8);
  ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y - 59); ctx.lineTo(x, y - 42); ctx.stroke();
  ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.arc(x, y - 40, 3.4, 0, 6.29); ctx.fill();
  if (!lit) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('?', x, y - 90);
  }
}

// ---- people, animals, mounts, enemies ----
export function drawPerson(ctx, x, y, opts) {
  const { dir = 0, phase = 0, moving = false, coat = '#2a9d8f', skin = '#f2c49b', hat = '#e9c46a', scale = 1, sword = 0, name = null, questMark = null } = opts;
  const s = scale;
  shadow(ctx, x + 3, y + 3, 13 * s, 5 * s);
  const bob = moving ? Math.abs(Math.sin(phase * 9)) * 3 : Math.sin(phase * 2) * 0.8;
  const legSwing = moving ? Math.sin(phase * 9) * 7 : 0;
  const fx = Math.cos(dir), fy = Math.sin(dir);
  // legs
  ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 4 * s, y - 12 * s - bob); ctx.lineTo(x - 4 * s + legSwing * s, y - 1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 4 * s, y - 12 * s - bob); ctx.lineTo(x + 4 * s - legSwing * s, y - 1); ctx.stroke();
  // coat body
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, y - 12 * s - bob);
  ctx.quadraticCurveTo(x - 11 * s, y - 30 * s - bob, x - 6 * s, y - 34 * s - bob);
  ctx.lineTo(x + 6 * s, y - 34 * s - bob);
  ctx.quadraticCurveTo(x + 11 * s, y - 30 * s - bob, x + 9 * s, y - 12 * s - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(x - 8 * s, y - 20 * s - bob, 16 * s, 3.4 * s); // belt/sash
  // satchel (courier!)
  ctx.fillStyle = '#8a6844'; roundRect(ctx, x + 6 * s, y - 24 * s - bob, 10 * s, 9 * s, 2); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.fillRect(x + 6 * s, y - 24 * s - bob, 10 * s, 3 * s);
  // arms
  ctx.strokeStyle = coat; ctx.lineWidth = 5 * s;
  const armSwing = moving ? Math.sin(phase * 9) * 6 : 0;
  ctx.beginPath(); ctx.moveTo(x - 8 * s, y - 30 * s - bob); ctx.lineTo(x - 12 * s - armSwing * 0.4, y - 16 * s - bob); ctx.stroke();
  if (sword > 0) {
    const a = dir + (sword - 0.5) * 2.4;
    const hx = x + 10 * s + Math.cos(a) * 8, hy = y - 24 * s - bob + Math.sin(a) * 8;
    ctx.beginPath(); ctx.moveTo(x + 8 * s, y - 30 * s - bob); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(a) * 26 * s, hy + Math.sin(a) * 26 * s); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 9 * s;
    ctx.beginPath(); ctx.arc(x, y - 22 * s, 34 * s, a - 0.7, a + 0.15); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(x + 8 * s, y - 30 * s - bob); ctx.lineTo(x + 12 * s + armSwing * 0.4, y - 16 * s - bob); ctx.stroke();
  }
  // head + hat
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x + fx * 2, y - 41 * s - bob, 8.4 * s, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3a2c20';
  if (fy > -0.4) { ctx.beginPath(); ctx.arc(x + fx * 4 - 3 * s, y - 41 * s - bob, 1.3 * s, 0, 6.29); ctx.arc(x + fx * 4 + 3 * s, y - 41 * s - bob, 1.3 * s, 0, 6.29); ctx.fill(); }
  ctx.fillStyle = hat;
  ctx.beginPath(); ctx.ellipse(x, y - 47 * s - bob, 12.5 * s, 4 * s, 0, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - 48 * s - bob, 7.4 * s, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#e4572e'; ctx.fillRect(x - 7.4 * s, y - 50 * s - bob, 14.8 * s, 3 * s);
  if (name) {
    ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
    const wdt = ctx.measureText(name).width + 12;
    ctx.fillStyle = 'rgba(24,20,14,0.55)'; roundRect(ctx, x - wdt / 2, y - 74 * s - bob, wdt, 17, 8); ctx.fill();
    ctx.fillStyle = '#fff3d6'; ctx.fillText(name, x, y - 62 * s - bob);
  }
  if (questMark) {
    const bounce = Math.sin(phase * 4) * 3;
    ctx.font = 'bold 26px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = questMark === '!' ? '#ffd166' : '#7bf1a8';
    ctx.strokeStyle = 'rgba(60,35,0,0.8)'; ctx.lineWidth = 4;
    ctx.strokeText(questMark, x, y - 80 * s + bounce);
    ctx.fillText(questMark, x, y - 80 * s + bounce);
  }
}

export function drawHorse(ctx, x, y, dir, phase, moving, rider) {
  shadow(ctx, x + 5, y + 6, 30, 10);
  ctx.save(); ctx.translate(x, y);
  const flip = Math.cos(dir) < 0 ? -1 : 1;
  ctx.scale(flip, 1);
  const gallop = moving ? Math.sin(phase * 11) : 0;
  ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
  for (const [lx, ph] of [[-18, 0], [-11, 0.5], [15, 0.5], [21, 0]]) {
    const sw = moving ? Math.sin(phase * 11 + ph * 6.28) * 11 : 0;
    ctx.beginPath(); ctx.moveTo(lx, -18); ctx.lineTo(lx + sw, 0); ctx.stroke();
  }
  // tail
  ctx.strokeStyle = '#4a3421'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-27, -34); ctx.quadraticCurveTo(-40, -22 + gallop * 3, -36, -4); ctx.stroke();
  // body
  ctx.fillStyle = '#96613a';
  ctx.beginPath(); ctx.ellipse(0, -30, 30, 15, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#a8703f';
  ctx.beginPath(); ctx.ellipse(-2, -34, 26, 11, 0, 0, 6.29); ctx.fill();
  // neck + head
  ctx.fillStyle = '#96613a';
  ctx.beginPath(); ctx.moveTo(18, -40); ctx.lineTo(36, -58); ctx.lineTo(48, -52); ctx.lineTo(52, -42); ctx.lineTo(38, -36); ctx.lineTo(26, -26); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4a3421';
  ctx.beginPath(); ctx.moveTo(20, -44); ctx.lineTo(34, -62); ctx.lineTo(38, -56); ctx.lineTo(26, -38); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2b1d12'; ctx.beginPath(); ctx.arc(41, -51, 2.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a4e2c'; ctx.beginPath(); ctx.moveTo(33, -60); ctx.lineTo(36, -68); ctx.lineTo(39, -59); ctx.closePath(); ctx.fill();
  // saddle + courier bags + lantern
  ctx.fillStyle = '#b83a2a'; roundRect(ctx, -13, -48, 27, 12, 4); ctx.fill();
  ctx.fillStyle = '#8a6844'; roundRect(ctx, -24, -40, 13, 12, 3); ctx.fill(); roundRect(ctx, 12, -40, 13, 12, 3); ctx.fill();
  ctx.fillStyle = '#ffd98a'; roundRect(ctx, 27, -34, 9, 11, 3); ctx.fill();
  ctx.restore();
  if (rider) drawPerson(ctx, x, y - 34, { ...rider, moving: false });
}

export function drawBoat(ctx, x, y, dir, phase, moving, rider, upgraded) {
  shadow(ctx, x, y + 10, 40, 12, 0.18);
  ctx.save(); ctx.translate(x, y + Math.sin(phase * 2.2) * 2);
  const flip = Math.cos(dir) < 0 ? -1 : 1;
  ctx.scale(flip * 1.22, 1.22);
  // wake
  if (moving) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2.4;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(-34 - k * 14, 8 + k * 3);
      ctx.quadraticCurveTo(-52 - k * 16, 12 + k * 4, -70 - k * 18, 6 + k * 5);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#8a5a34';
  ctx.beginPath(); ctx.moveTo(-42, -6); ctx.quadraticCurveTo(0, 20, 46, -8); ctx.lineTo(38, -18); ctx.lineTo(-34, -16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9712c';
  ctx.beginPath(); ctx.moveTo(-34, -16); ctx.lineTo(38, -18); ctx.lineTo(32, -10); ctx.lineTo(-28, -9); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(2, -14); ctx.lineTo(2, -78); ctx.stroke();
  const billow = Math.sin(phase * 1.7) * 5 + (moving ? 8 : 2);
  ctx.fillStyle = upgraded ? '#e4572e' : '#fff6e5';
  ctx.beginPath(); ctx.moveTo(4, -76); ctx.quadraticCurveTo(34 + billow, -52, 6, -22); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,100,60,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = upgraded ? '#fff6e5' : '#e4572e';
  ctx.beginPath(); ctx.arc(17 + billow * 0.4, -50, 8, 0, 6.29); ctx.fill();   // lantern emblem
  ctx.fillStyle = '#ffd98a'; roundRect(ctx, -40, -30, 10, 12, 3); ctx.fill(); // stern lantern
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.moveTo(2, -78); ctx.lineTo(22 + Math.sin(phase * 6) * 2, -73); ctx.lineTo(2, -67); ctx.closePath(); ctx.fill();
  ctx.restore();
  if (rider) drawPerson(ctx, x - 12, y - 8, { ...rider, moving: false, scale: 0.92 });
}

export function drawAnimal(ctx, a, cam, time) {
  const x = a.x - cam.x, y = a.y - cam.y;
  if (x < -60 || y < -80 || x > VIEW_W + 60 || y > VIEW_H + 60) return;
  if (a.kind === 'bird') {
    const flap = Math.sin(time * 9 + a.phase) * 7;
    ctx.strokeStyle = 'rgba(40,50,70,0.85)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 11, y - flap); ctx.quadraticCurveTo(x - 4, y + 2, x, y);
    ctx.quadraticCurveTo(x + 4, y + 2, x + 11, y - flap);
    ctx.stroke();
    shadow(ctx, x + 16, y + 44, 9, 3, 0.14);
    return;
  }
  if (a.kind === 'fish') {
    if (Math.sin(time * 0.9 + a.phase) < 0.55) return;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(x, y, 12 + Math.sin(time * 3 + a.phase) * 4, 5, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = 'rgba(190,225,245,0.9)';
    ctx.beginPath(); ctx.ellipse(x, y - 3, 7, 3, 0.4, 0, 6.29); ctx.fill();
    return;
  }
  const flip = Math.cos(a.dir) < 0 ? -1 : 1;
  const hop = a.wait > 0 ? 0 : Math.abs(Math.sin(time * 6 + a.phase)) * 2.4;
  shadow(ctx, x + 3, y + 3, 15, 5, 0.18);
  ctx.save(); ctx.translate(x, y - hop); ctx.scale(flip, 1);
  if (a.kind === 'sheep') {
    ctx.fillStyle = '#f6f1e7';
    for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(-12 + k * 5, -13 + (k % 2) * -4, 8, 0, 6.29); ctx.fill(); }
    ctx.fillStyle = '#4a4238'; ctx.beginPath(); ctx.ellipse(17, -14, 6, 5, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-9, -7); ctx.lineTo(-9, 0); ctx.moveTo(9, -7); ctx.lineTo(9, 0); ctx.stroke();
  } else { // deer
    ctx.fillStyle = '#b07a4a';
    ctx.beginPath(); ctx.ellipse(0, -18, 18, 10, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(-9 + k * 6, -21 + (k % 2) * 5, 2.2, 0, 6.29); ctx.fill(); }
    ctx.strokeStyle = '#96613a'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(14, -24); ctx.lineTo(22, -36); ctx.stroke();
    ctx.fillStyle = '#b07a4a'; ctx.beginPath(); ctx.ellipse(25, -38, 7, 5, 0.4, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(21, -42); ctx.lineTo(17, -54); ctx.moveTo(19, -48); ctx.lineTo(13, -52);
    ctx.moveTo(25, -43); ctx.lineTo(24, -56); ctx.moveTo(24, -50); ctx.lineTo(29, -55); ctx.stroke();
    ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-12, -10); ctx.lineTo(-12, 0); ctx.moveTo(11, -10); ctx.lineTo(11, 0); ctx.stroke();
  }
  ctx.restore();
}

export function drawEnemy(ctx, e, cam, time) {
  const x = e.x - cam.x, y = e.y - cam.y;
  if (x < -70 || y < -90 || x > VIEW_W + 70 || y > VIEW_H + 70) return;
  const hurt = e.hurtT > 0;
  shadow(ctx, x + 3, y + 4, 18, 6);
  if (e.kind === 'wolf') {
    const flip = Math.cos(e.dir) < 0 ? -1 : 1;
    const run = e.state === 'chase' ? Math.sin(time * 13 + e.phase) : Math.sin(time * 4 + e.phase) * 0.4;
    ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1);
    ctx.strokeStyle = hurt ? '#e4572e' : '#5a5f6a'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    for (const [lx, ph] of [[-13, 0], [-7, 3.1], [11, 3.1], [16, 0]]) {
      ctx.beginPath(); ctx.moveTo(lx, -14); ctx.lineTo(lx + Math.sin(time * 13 + e.phase + ph) * (e.state === 'chase' ? 8 : 2), 0); ctx.stroke();
    }
    ctx.fillStyle = hurt ? '#d64541' : '#6b707c';
    ctx.beginPath(); ctx.ellipse(0, -22, 23, 12, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = hurt ? '#e4572e' : '#7d828e';
    ctx.beginPath(); ctx.ellipse(-2, -26, 19, 9, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = hurt ? '#d64541' : '#5a5f6a'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-21, -28); ctx.quadraticCurveTo(-34, -22 + run * 3, -32, -8); ctx.stroke();
    ctx.fillStyle = hurt ? '#d64541' : '#6b707c';
    ctx.beginPath(); ctx.moveTo(14, -32); ctx.lineTo(30, -34); ctx.lineTo(38, -27); ctx.lineTo(30, -20); ctx.lineTo(16, -20); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(17, -33); ctx.lineTo(19, -43); ctx.lineTo(24, -34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.arc(27, -29, 2.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(34, -24); ctx.lineTo(36, -19); ctx.lineTo(38, -24); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else {
    const squash = 1 + Math.sin(time * 6 + e.phase) * 0.14;
    const ember = e.hy > 90 * TILE;
    ctx.fillStyle = hurt ? '#ff8c66' : ember ? 'rgba(228,87,46,0.92)' : 'rgba(88,168,84,0.92)';
    ctx.beginPath(); ctx.ellipse(x, y - 13 * squash, 19 / squash, 16 * squash, 0, Math.PI, 0);
    ctx.quadraticCurveTo(x + 19 / squash, y, x, y);
    ctx.quadraticCurveTo(x - 19 / squash, y, x - 19 / squash, y - 13 * squash);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.ellipse(x - 6, y - 22 * squash, 6, 4, -0.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#20301c';
    ctx.beginPath(); ctx.arc(x - 6, y - 15 * squash, 2.6, 0, 6.29); ctx.arc(x + 6, y - 15 * squash, 2.6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#20301c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y - 8 * squash, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
  if (e.hp < e.maxHp) {
    ctx.fillStyle = 'rgba(20,16,10,0.6)'; roundRect(ctx, x - 20, y - 52, 40, 7, 3); ctx.fill();
    ctx.fillStyle = '#ef476f'; roundRect(ctx, x - 18.5, y - 50.5, 37 * clamp(e.hp / e.maxHp, 0, 1), 4, 2); ctx.fill();
  }
}

export function drawShard(ctx, sh, cam, time) {
  if (sh.taken) return;
  const x = sh.x - cam.x, y = sh.y - cam.y + Math.sin(time * 2.6 + sh.seed) * 4;
  if (x < -40 || y < -60 || x > VIEW_W + 40 || y > VIEW_H + 40) return;
  const g = ctx.createRadialGradient(x, y - 14, 2, x, y - 14, 34);
  g.addColorStop(0, 'rgba(150,230,255,0.5)'); g.addColorStop(1, 'rgba(150,230,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 14, 34, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#a8ecff'; ctx.strokeStyle = '#3d9bc4'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x, y - 30); ctx.lineTo(x + 9, y - 14); ctx.lineTo(x, y); ctx.lineTo(x - 9, y - 14); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.moveTo(x, y - 30); ctx.lineTo(x + 4, y - 14); ctx.lineTo(x, y - 14); ctx.closePath(); ctx.fill();
}

// ---- atmosphere ----
export function drawCloudShadows(ctx, cam, time) {
  ctx.fillStyle = 'rgba(30,50,70,0.10)';
  for (let k = 0; k < 5; k++) {
    const cx = ((k * 431 + time * 14) % (VIEW_W + 520)) - 260;
    const cy = ((k * 197) % (VIEW_H + 200)) - 80 + Math.sin(time * 0.2 + k) * 18;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 150, 46, 0, 0, 6.29);
    ctx.ellipse(cx + 90, cy + 16, 110, 38, 0, 0, 6.29);
    ctx.ellipse(cx - 95, cy + 12, 100, 34, 0, 0, 6.29);
    ctx.fill();
  }
}

export function drawLighting(ctx, night, golden) {
  if (golden > 0.02) {
    ctx.fillStyle = `rgba(255,150,60,${golden * 0.22})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const g = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
    g.addColorStop(0, `rgba(255,190,90,${golden * 0.14})`);
    g.addColorStop(0.6, 'rgba(255,150,80,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (night > 0.02) {
    ctx.fillStyle = `rgba(12,20,52,${night * 0.62})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // vignette
  const v = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.52, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.98);
  v.addColorStop(0, 'rgba(20,14,6,0)'); v.addColorStop(1, 'rgba(20,14,6,0.30)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

export function drawRain(ctx, drops, time) {
  ctx.fillStyle = 'rgba(70,95,130,0.20)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = 'rgba(200,225,250,0.55)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const d of drops) {
    ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 4, d.y + 15);
  }
  ctx.stroke();
}

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}
