// Canvas rendering for Barisan Senja: painted dusk terrain, unit figures
// with class silhouettes, range highlights, HUD panels, forecast card,
// title and end screens. The renderer only reads state; main.js owns
// every rule and input, so a frame can be redrawn at any moment safely.

import { BOARD_X, BOARD_Y, CLASSES, COLS, ROWS, STAGES, TEAM, TILE } from './config.js';
import { key, terrainAt, terrainKeyAt } from './board.js';
import { describeForecast } from './combat.js';

export const HUD_X = 898;
export const BTN = {
  endTurn: { x: HUD_X + 14, y: 632, w: 210, h: 52, label: 'Akhiri Giliran ⏎' },
  danger:  { x: HUD_X + 236, y: 632, w: 114, h: 52, label: 'Bahaya (T)' },
  help:    { x: 1106, y: 6, w: 94, h: 34, label: '? Bantuan' },
  mute:    { x: 1208, y: 6, w: 58, h: 34, label: 'Suara' },
  undo:    { x: HUD_X + 236, y: 566, w: 114, h: 44, label: 'Urungkan' },
  wait:    { x: HUD_X + 14, y: 566, w: 210, h: 44, label: 'Tunggu / Selesai' },
};
export const STAGE_CARDS = STAGES.map((s, i) => ({
  x: 90 + i * 380, y: 392, w: 340, h: 190, stage: i,
}));
export const DIFF_BTNS = [
  { x: 440, y: 612, w: 180, h: 48, value: 'normal', label: 'Normal' },
  { x: 640, y: 612, w: 180, h: 48, value: 'sulit', label: 'Sulit' },
];
export const AGAIN_BTN = { x: 490, y: 500, w: 300, h: 58 };

const tilePx = (x, y) => ({ px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE });
const seeded = (x, y, n) => {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, fill = 'rgba(24,32,38,0.92)') {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
function text(ctx, str, x, y, size = 16, color = '#f5ecd7', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function draw(ctx, s, t) {
  ctx.clearRect(0, 0, 1280, 720);
  if (s.screen === 'title') { drawTitle(ctx, s, t); return; }
  drawBackdrop(ctx, t);
  ctx.save();
  if (s.shake > 0) {
    const m = s.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  drawBoard(ctx, s, t);
  drawHighlights(ctx, s, t);
  drawUnits(ctx, s, t);
  drawFloaters(ctx, s);
  ctx.restore();
  drawTopBar(ctx, s);
  drawHud(ctx, s, t);
  if (s.forecastData) drawForecast(ctx, s);
  if (s.banner) drawBanner(ctx, s, t);
  if (s.help) drawHelp(ctx);
  if (s.confirmEnd) drawConfirmEnd(ctx, s);
  if (s.screen === 'end') drawEnd(ctx, s, t);
}

function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#2b3a4a');
  g.addColorStop(0.55, '#3d4a3a');
  g.addColorStop(1, '#24301f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 720);
}

function drawBoard(ctx, s, t) {
  // Board frame with a carved-wood feel.
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14);
  ctx.fillStyle = '#4a3421';
  ctx.fill();
  ctx.strokeStyle = '#2e1f12';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, s, x, y, t);
  }
  ctx.strokeStyle = 'rgba(30,40,25,0.28)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(BOARD_X + x * TILE, BOARD_Y);
    ctx.lineTo(BOARD_X + x * TILE, BOARD_Y + ROWS * TILE);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(BOARD_X, BOARD_Y + y * TILE);
    ctx.lineTo(BOARD_X + COLS * TILE, BOARD_Y + y * TILE);
    ctx.stroke();
  }
}

function drawTile(ctx, s, x, y, t) {
  const { px, py } = tilePx(x, y);
  const k = terrainKeyAt(s.stage, x, y);
  const terr = terrainAt(s.stage, x, y);
  const checker = (x + y) % 2 === 0;
  ctx.fillStyle = checker ? terr.color : terr.dark;
  ctx.fillRect(px, py, TILE, TILE);
  // Painted texture: soft blotches that never move between frames.
  for (let i = 0; i < 5; i++) {
    const bx = px + 8 + seeded(x, y, i) * 56;
    const by = py + 8 + seeded(x, y, i + 9) * 56;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,230,0.07)' : 'rgba(20,40,15,0.10)';
    ctx.beginPath();
    ctx.ellipse(bx, by, 9 + seeded(x, y, i + 3) * 10, 5, seeded(x, y, i) * 3, 0, 7);
    ctx.fill();
  }
  if (k === 'w') drawWater(ctx, px, py, t, x, y);
  if (k === 'b') drawBridge(ctx, px, py);
  if (k === 'r') drawRoad(ctx, px, py, x, y);
  if (k === 'f') drawForest(ctx, px, py, x, y);
  if (k === 'h') drawHill(ctx, px, py, x, y);
  if (k === 'v') drawVillage(ctx, s, px, py, x, y);
  if (k === 'F') drawFort(ctx, px, py, t);
  if (k === 'W') drawWall(ctx, px, py);
  if (k === '.' || k === 'r') drawGrass(ctx, px, py, x, y);
}

function drawWater(ctx, px, py, t, x, y) {
  const g = ctx.createLinearGradient(px, py, px, py + TILE);
  g.addColorStop(0, '#4a90b8');
  g.addColorStop(1, '#2c5f82');
  ctx.fillStyle = g;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(220,245,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const wy = py + 14 + i * 22 + Math.sin(t / 480 + x + i) * 2.5;
    ctx.beginPath();
    for (let wx = 0; wx <= TILE; wx += 8) {
      const yy = wy + Math.sin((wx + t / 6) / 14 + y) * 2;
      wx === 0 ? ctx.moveTo(px + wx, yy) : ctx.lineTo(px + wx, yy);
    }
    ctx.stroke();
  }
}

function drawBridge(ctx, px, py) {
  ctx.fillStyle = '#3e7ea6';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = '#a97a4c';
  ctx.fillRect(px, py + 16, TILE, 40);
  ctx.strokeStyle = 'rgba(70,45,20,0.7)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(px + i * 18, py + 16);
    ctx.lineTo(px + i * 18, py + 56);
    ctx.stroke();
  }
  ctx.fillStyle = '#7d5533';
  ctx.fillRect(px, py + 12, TILE, 5);
  ctx.fillRect(px, py + 55, TILE, 5);
}

function drawRoad(ctx, px, py, x, y) {
  ctx.fillStyle = 'rgba(232,214,170,0.75)';
  ctx.fillRect(px, py + 24, TILE, 24);
  ctx.fillStyle = 'rgba(150,125,80,0.8)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(px + 10 + seeded(x, y, i) * 52, py + 30 + seeded(x, y, i + 4) * 12, 4, 2.4, 0, 0, 7);
    ctx.fill();
  }
}

function drawForest(ctx, px, py, x, y) {
  const trees = [[18, 50, 1.35], [50, 44, 1.5], [34, 62, 1.2], [58, 62, 1.05], [13, 28, 1]];
  for (const [tx, ty, sc] of trees) {
    const sway = Math.sin((x * 7 + y * 3 + tx) * 1.7) * 1.2;
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(px + tx - 2, py + ty - 8 * sc, 4, 10 * sc);
    for (let layer = 0; layer < 3; layer++) {
      const w = (22 - layer * 5) * sc;
      const top = py + ty - 14 * sc - layer * 11 * sc;
      ctx.fillStyle = ['#2e5d2e', '#3a7338', '#4c8a44'][layer];
      ctx.beginPath();
      ctx.moveTo(px + tx - w / 2 + sway * layer * 0.4, top + 14 * sc);
      ctx.lineTo(px + tx + sway, top);
      ctx.lineTo(px + tx + w / 2 + sway * layer * 0.4, top + 14 * sc);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawHill(ctx, px, py, x, y) {
  ctx.fillStyle = '#b59d68';
  ctx.beginPath();
  ctx.moveTo(px + 4, py + 62);
  ctx.quadraticCurveTo(px + 36, py + 6, px + 68, py + 62);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,240,200,0.5)';
  ctx.beginPath();
  ctx.moveTo(px + 26, py + 30);
  ctx.quadraticCurveTo(px + 36, py + 12, px + 46, py + 30);
  ctx.quadraticCurveTo(px + 36, py + 24, px + 26, py + 30);
  ctx.fill();
  ctx.fillStyle = 'rgba(130,105,60,0.55)';
  ctx.beginPath();
  ctx.moveTo(px + 36, py + 12);
  ctx.quadraticCurveTo(px + 52, py + 34, px + 68, py + 62);
  ctx.lineTo(px + 36, py + 62);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,90,50,0.5)';
  ctx.lineWidth = 1.6;
  for (const [x1,y1,x2,y2] of [[20,50,30,38],[48,48,42,36]]) {
    ctx.beginPath(); ctx.moveTo(px+x1,py+y1); ctx.lineTo(px+x2,py+y2); ctx.stroke();
  }
}

function drawVillage(ctx, s, px, py, x, y) {
  const owned = s.captured.has(key(x, y));
  for (const [hx, hy, sc] of [[14, 30, 1], [42, 42, 0.85]]) {
    ctx.fillStyle = '#e8dcc0';
    ctx.fillRect(px + hx, py + hy, 24 * sc, 17 * sc);
    ctx.fillStyle = '#a34a32';
    ctx.beginPath();
    ctx.moveTo(px + hx - 3, py + hy);
    ctx.lineTo(px + hx + 12 * sc, py + hy - 12 * sc);
    ctx.lineTo(px + hx + 27 * sc, py + hy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(px + hx + 9 * sc, py + hy + 7 * sc, 6 * sc, 10 * sc);
  }
  // Flag shows who the village feeds: teal once captured, neutral before.
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px + 58, py + 12); ctx.lineTo(px + 58, py + 34); ctx.stroke();
  ctx.fillStyle = owned ? TEAM.player.color : '#d8cfae';
  ctx.beginPath();
  ctx.moveTo(px + 58, py + 12); ctx.lineTo(px + 70, py + 16); ctx.lineTo(px + 58, py + 21);
  ctx.closePath(); ctx.fill();
}

function drawFort(ctx, px, py, t) {
  ctx.fillStyle = '#8d8676';
  ctx.fillRect(px + 8, py + 22, 56, 42);
  ctx.fillStyle = '#7a7362';
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 15, py + 13, 10, 12);
  ctx.fillStyle = '#5d574b';
  ctx.fillRect(px + 28, py + 40, 16, 24);
  ctx.beginPath(); ctx.arc(px + 36, py + 40, 8, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = 'rgba(50,45,35,0.5)';
  ctx.lineWidth = 1.5;
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 34 + r * 11);
    ctx.lineTo(px + 64, py + 34 + r * 11);
    ctx.stroke();
  }
  const wave = Math.sin(t / 300) * 2;
  ctx.strokeStyle = '#3c362c';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(px + 36, py + 14); ctx.lineTo(px + 36, py - 2); ctx.stroke();
  ctx.fillStyle = TEAM.enemy.color;
  ctx.beginPath();
  ctx.moveTo(px + 36, py - 2);
  ctx.quadraticCurveTo(px + 48, py + wave, px + 58, py + 3);
  ctx.quadraticCurveTo(px + 47, py + 7 + wave, px + 36, py + 9);
  ctx.closePath(); ctx.fill();
}

function drawWall(ctx, px, py) {
  ctx.fillStyle = '#7b7466';
  ctx.fillRect(px + 2, py + 14, TILE - 4, 46);
  ctx.fillStyle = '#665f52';
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 17, py + 6, 12, 12);
  ctx.strokeStyle = 'rgba(40,36,28,0.55)';
  ctx.lineWidth = 1.5;
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    ctx.moveTo(px + 2, py + 28 + r * 12);
    ctx.lineTo(px + TILE - 2, py + 28 + r * 12);
    ctx.stroke();
  }
}

function drawGrass(ctx, px, py, x, y) {
  ctx.strokeStyle = 'rgba(60,100,40,0.55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const gx = px + 7 + seeded(x, y, i + 20) * 58;
    const gy = py + 12 + seeded(x, y, i + 30) * 52;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + 2, gy - 6, gx + 5, gy - 8);
    ctx.stroke();
  }
}

function drawHighlights(ctx, s, t) {
  if (s.dangerOn && s.dangerSet) {
    ctx.fillStyle = 'rgba(220,60,40,0.32)';
    for (const k of s.dangerSet) {
      const [x, y] = k.split(',').map(Number);
      const { px, py } = tilePx(x, y);
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    }
  }
  if (s.selected && s.phase === 'player' && !s.selected.acted) {
    const pulse = 0.42 + Math.sin(t / 260) * 0.08;
    if (s.reach) {
      for (const node of s.reach.values()) {
        const { px, py } = tilePx(node.x, node.y);
        ctx.fillStyle = `rgba(70,160,255,${pulse})`;
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = 'rgba(180,225,255,0.75)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      }
    }
    // Attack ring from where the unit stands (or will stand after moving).
    const from = s.movedTo || s.selected;
    for (const u of s.units) {
      if (u.hp <= 0 || u.team === 'player') continue;
      const d = Math.abs(u.x - from.x) + Math.abs(u.y - from.y);
      if (d >= s.selected.minRange && d <= s.selected.maxRange && !s.selected.healer) {
        const { px, py } = tilePx(u.x, u.y);
        ctx.strokeStyle = '#ff5340';
        ctx.lineWidth = 3.5;
        rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8);
        ctx.stroke();
        text(ctx, '⚔', px + TILE - 13, py + 13, 17, '#ffd9d2', 'center', 700);
      }
    }
    if (s.selected.healer) {
      for (const u of s.units) {
        if (u.hp <= 0 || u.team !== 'player' || u === s.selected || u.hp >= u.maxHp) continue;
        const d = Math.abs(u.x - from.x) + Math.abs(u.y - from.y);
        if (d >= 1 && d <= 2) {
          const { px, py } = tilePx(u.x, u.y);
          ctx.strokeStyle = '#52e08a';
          ctx.lineWidth = 3.5;
          rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8);
          ctx.stroke();
          text(ctx, '✚', px + TILE - 13, py + 13, 16, '#d2ffe2', 'center', 700);
        }
      }
    }
    if (s.hoverPath && s.hoverPath.length > 1) {
      s.hoverPath.forEach((p, i) => {
        if (i === 0) return;
        const cx = BOARD_X + p.x * TILE + TILE / 2;
        const cy = BOARD_Y + p.y * TILE + TILE / 2;
        ctx.fillStyle = 'rgba(255,240,180,0.95)';
        ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(120,85,20,0.8)';
        ctx.lineWidth = 2; ctx.stroke();
      });
    }
  }
  if (s.hover && s.screen === 'game') {
    const { px, py } = tilePx(s.hover.x, s.hover.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
  }
}

function drawUnits(ctx, s, t) {
  const sorted = [...s.units].filter((u) => u.hp > 0 || u.dying > 0)
    .sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnit(ctx, s, u, t);
  if (s.projectile) {
    const p = s.projectile;
    const x = p.x0 + (p.x1 - p.x0) * p.t;
    const y = p.y0 + (p.y1 - p.y0) * p.t - Math.sin(p.t * Math.PI) * 46;
    ctx.fillStyle = p.kind === 'cannon' ? '#2b2b2b' : '#e8dcc0';
    ctx.beginPath();
    ctx.arc(x, y, p.kind === 'cannon' ? 6 : 3.5, 0, 7);
    ctx.fill();
    if (p.kind === 'cannon') {
      ctx.fillStyle = 'rgba(255,160,60,0.7)';
      ctx.beginPath(); ctx.arc(x - 7, y + 4, 4, 0, 7); ctx.fill();
    }
  }
}

function drawUnit(ctx, s, u, t) {
  const bob = u.acted ? 0 : Math.sin(t / 420 + u.id * 1.7) * 1.6;
  const cx = BOARD_X + u.px * TILE + TILE / 2 + (u.lungeX || 0);
  const cy = BOARD_Y + u.py * TILE + TILE / 2 + bob + (u.lungeY || 0);
  const team = TEAM[u.team];
  ctx.save();
  if (u.dying > 0) ctx.globalAlpha = Math.max(0, u.dying);
  if (u.acted && u.team === 'player' && s.phase === 'player') ctx.globalAlpha *= 0.62;

  // Shadow and team ring.
  ctx.fillStyle = 'rgba(15,25,15,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 25, 21, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = team.color;
  ctx.lineWidth = s.selected === u ? 4 : 2.6;
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 23, 8.5, 0, 0, 7); ctx.stroke();
  if (s.selected === u) {
    ctx.strokeStyle = `rgba(255,230,150,${0.65 + Math.sin(t / 200) * 0.3})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, 28, 11, 0, 0, 7); ctx.stroke();
  }

  const flip = u.team === 'enemy' ? -1 : 1;
  if (u.cls === 'kuda') drawHorse(ctx, cx, cy, team, flip);
  if (u.cls === 'meriam') drawCannon(ctx, cx, cy, flip);

  // Body: tunic in team colours with a darker belt and sash.
  const bodyY = u.cls === 'kuda' ? cy - 16 : cy;
  ctx.fillStyle = team.color;
  rr(ctx, cx - 11, bodyY - 4, 22, 27, 7); ctx.fill();
  ctx.fillStyle = team.light;
  rr(ctx, cx - 11, bodyY - 4, 22, 9, 7); ctx.fill();
  ctx.fillStyle = 'rgba(40,26,14,0.85)';
  ctx.fillRect(cx - 11, bodyY + 12, 22, 4);
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 10 * flip, bodyY);
  ctx.lineTo(cx + 10 * flip, bodyY + 13);
  ctx.stroke();

  // Head and headgear per class.
  ctx.fillStyle = '#e9b98a';
  ctx.beginPath(); ctx.arc(cx, bodyY - 14, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a2a1a';
  ctx.beginPath(); ctx.arc(cx - 3.2, bodyY - 14, 1.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3.2, bodyY - 14, 1.5, 0, 7); ctx.fill();
  drawHeadgear(ctx, u, cx, bodyY - 14, team, flip);
  drawWeapon(ctx, u, cx, bodyY, flip, t);

  // Name plate for the selected / hovered unit only, to keep the field clean.
  if (s.selected === u || s.hoverUnit === u) {
    text(ctx, u.name, cx, cy - 46, 14, '#ffffff', 'center', 700);
  }
  ctx.restore();

  // Health bar always visible: tactics readability beats minimalism.
  const bw = 44;
  const bx = BOARD_X + u.px * TILE + TILE / 2 - bw / 2;
  const by = BOARD_Y + u.py * TILE + 3;
  ctx.fillStyle = 'rgba(10,16,12,0.78)';
  rr(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 4); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.55 ? '#57c84e' : frac > 0.28 ? '#e8b93c' : '#e04a38';
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 6, 3); ctx.fill(); }
  text(ctx, String(Math.ceil(u.hp)), bx + bw + 9, by + 3, 12, '#ffffff', 'left', 700);
}

function drawHorse(ctx, cx, cy, team, flip) {
  ctx.fillStyle = '#7a5230';
  ctx.beginPath(); ctx.ellipse(cx, cy + 8, 24, 11, 0, 0, 7); ctx.fill();
  ctx.save();
  ctx.translate(cx + 20 * flip, cy - 2);
  ctx.rotate(0.5 * flip);
  ctx.fillStyle = '#8a5f38';
  rr(ctx, -6, -16, 12, 24, 6); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#7a5230';
  ctx.beginPath(); ctx.ellipse(cx + 27 * flip, cy - 12, 9, 6, 0.5 * flip, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a3421';
  for (const lx of [-16, -7, 10, 18]) ctx.fillRect(cx + lx - 2, cy + 14, 4.5, 13);
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 23 * flip, cy + 2);
  ctx.quadraticCurveTo(cx - 31 * flip, cy + 12, cx - 28 * flip, cy + 24);
  ctx.stroke();
  ctx.fillStyle = team.color;
  rr(ctx, cx - 13, cy - 4, 26, 10, 4); ctx.fill();
}

function drawCannon(ctx, cx, cy, flip) {
  ctx.fillStyle = '#5a4630';
  ctx.beginPath(); ctx.arc(cx - 12, cy + 20, 9, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 13, cy + 20, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = '#33241a';
  ctx.lineWidth = 3;
  for (const wx of [-12, 13]) {
    ctx.beginPath(); ctx.arc(cx + wx, cy + 20, 5, 0, 7); ctx.stroke();
  }
  ctx.save();
  ctx.translate(cx, cy + 10);
  ctx.rotate(-0.32 * flip);
  const g = ctx.createLinearGradient(0, -7, 0, 7);
  g.addColorStop(0, '#6b6f66'); g.addColorStop(0.5, '#3f443e'); g.addColorStop(1, '#23271f');
  ctx.fillStyle = g;
  rr(ctx, flip > 0 ? -8 : -34, -7, 42, 14, 6); ctx.fill();
  ctx.fillStyle = '#171a15';
  ctx.beginPath(); ctx.arc(flip > 0 ? 34 : -34, 0, 6.5, 0, 7); ctx.fill();
  ctx.restore();
}

function drawHeadgear(ctx, u, cx, hy, team, flip) {
  if (u.cls === 'pedang' || u.cls === 'tombak') {
    ctx.fillStyle = '#9aa3a8';
    ctx.beginPath(); ctx.arc(cx, hy - 1, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 11, hy - 2, 22, 3.5);
    ctx.fillStyle = team.light;
    ctx.fillRect(cx - 2, hy - 15, 4, 7);
  } else if (u.cls === 'kuda') {
    ctx.fillStyle = team.dark;
    ctx.beginPath(); ctx.arc(cx, hy - 2, 10, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = team.light;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, hy - 12);
    ctx.quadraticCurveTo(cx - 10 * flip, hy - 8, cx - 13 * flip, hy + 2);
    ctx.stroke();
  } else if (u.cls === 'pemanah') {
    ctx.fillStyle = '#3f6b35';
    ctx.beginPath(); ctx.arc(cx, hy - 2, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#d8cfae';
    ctx.beginPath();
    ctx.ellipse(cx + 8 * flip, hy - 13, 3, 7, 0.5 * flip, 0, 7);
    ctx.fill();
  } else if (u.cls === 'tabib') {
    ctx.fillStyle = '#f2ead2';
    ctx.beginPath(); ctx.arc(cx, hy - 2, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#3f9e5f';
    ctx.fillRect(cx - 1.8, hy - 12, 3.6, 9);
    ctx.fillRect(cx - 4.5, hy - 9.3, 9, 3.6);
  } else {
    ctx.fillStyle = '#6b4a2c';
    ctx.beginPath(); ctx.ellipse(cx, hy - 6, 13, 4.5, 0, 0, 7); ctx.fill();
    rr(ctx, cx - 8, hy - 14, 16, 9, 4); ctx.fill();
  }
}

function drawWeapon(ctx, u, cx, bodyY, flip, t) {
  const hx = cx + 13 * flip;
  const hy = bodyY + 6;
  ctx.lineCap = 'round';
  if (u.cls === 'pedang') {
    ctx.strokeStyle = '#d7dde2'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 15 * flip, hy - 17); ctx.stroke();
    ctx.strokeStyle = '#8a6b35'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx - 3 * flip, hy + 3); ctx.lineTo(hx + 4 * flip, hy - 4); ctx.stroke();
    // Shield on the other arm.
    ctx.fillStyle = '#8a5a34';
    ctx.beginPath(); ctx.ellipse(cx - 15 * flip, bodyY + 8, 7, 11, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5f3d20'; ctx.lineWidth = 2; ctx.stroke();
  } else if (u.cls === 'tombak') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(hx - 4 * flip, hy + 18); ctx.lineTo(hx + 9 * flip, hy - 26); ctx.stroke();
    ctx.fillStyle = '#cfd6db';
    ctx.beginPath();
    ctx.moveTo(hx + 9 * flip, hy - 34);
    ctx.lineTo(hx + 14 * flip, hy - 22);
    ctx.lineTo(hx + 5 * flip, hy - 21);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aeb8be';
    rr(ctx, cx - 17 * flip - 6, bodyY - 2, 12, 24, 5); ctx.fill();
  } else if (u.cls === 'pemanah') {
    ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(hx + 2 * flip, hy - 4, 16, flip > 0 ? -1.25 : Math.PI - 1.9, flip > 0 ? 1.25 : Math.PI + 1.9, flip < 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,220,0.85)'; ctx.lineWidth = 1.4;
    const a1 = -1.25, a2 = 1.25;
    ctx.beginPath();
    ctx.moveTo(hx + 2 * flip + Math.cos(flip > 0 ? a1 : Math.PI - a1) * 16, hy - 4 + Math.sin(a1) * 16);
    ctx.lineTo(hx + 2 * flip + Math.cos(flip > 0 ? a2 : Math.PI - a2) * 16, hy - 4 + Math.sin(a2) * 16);
    ctx.stroke();
  } else if (u.cls === 'tabib') {
    ctx.strokeStyle = '#8a6b45'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(hx, hy + 18); ctx.lineTo(hx + 3 * flip, hy - 24); ctx.stroke();
    ctx.fillStyle = '#52e08a';
    ctx.beginPath(); ctx.arc(hx + 3 * flip, hy - 27, 5 + Math.sin(t / 300) * 0.8, 0, 7); ctx.fill();
  } else if (u.cls === 'kuda') {
    ctx.strokeStyle = '#d7dde2'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(hx, hy - 8); ctx.lineTo(hx + 16 * flip, hy - 20); ctx.stroke();
  }
}

function drawFloaters(ctx, s) {
  for (const f of s.floaters) {
    const x = BOARD_X + f.x * TILE + TILE / 2;
    const y = BOARD_Y + f.y * TILE - 16 - Math.max(0, f.age) * 44;
    ctx.globalAlpha = Math.max(0, 1 - f.age);
    text(ctx, f.text, x + 1.5, y + 1.5, f.big ? 30 : 23, 'rgba(20,10,5,0.85)', 'center', 800);
    text(ctx, f.text, x, y, f.big ? 30 : 23, f.color, 'center', 800);
    ctx.globalAlpha = 1;
  }
}

function drawTopBar(ctx, s) {
  panel(ctx, 10, 4, 1260, 42, 'rgba(20,28,34,0.94)');
  text(ctx, 'BARISAN SENJA', 26, 25, 21, '#ffd98f', 'left', 800);
  text(ctx, s.stage.name, 250, 25, 16, '#e9dfc4');
  const phaseText = s.phase === 'player' ? '▶ GILIRANMU' : '▶ GILIRAN BARA';
  const phaseColor = s.phase === 'player' ? '#5fe3ef' : '#ff9a86';
  rr(ctx, 640, 9, 190, 32, 9);
  ctx.fillStyle = s.phase === 'player' ? 'rgba(14,124,134,0.55)' : 'rgba(160,50,35,0.55)';
  ctx.fill();
  text(ctx, phaseText, 735, 25, 17, phaseColor, 'center', 800);
  text(ctx, `Putaran ${s.turn}`, 862, 25, 17, '#f5ecd7', 'left', 700);
  drawButton(ctx, BTN.help, false);
  drawButton(ctx, { ...BTN.mute, label: s.muted ? 'Bisu' : 'Suara' }, s.muted);
}

function drawButton(ctx, b, active, disabled = false) {
  rr(ctx, b.x, b.y, b.w, b.h, 10);
  ctx.fillStyle = disabled ? 'rgba(90,95,95,0.55)'
    : active ? 'rgba(201,144,44,0.92)' : 'rgba(52,74,84,0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,143,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, 15,
    disabled ? '#a9b0ae' : '#fff6e0', 'center', 700);
}

function drawHud(ctx, s, t) {
  panel(ctx, HUD_X, 54, 364, 652);
  const alive = (team) => s.units.filter((u) => u.team === team && u.hp > 0);
  const p = alive('player');
  const e = alive('enemy');
  text(ctx, 'Tujuan', HUD_X + 16, 76, 15, '#ffd98f', 'left', 800);
  wrapText(ctx, s.stage.objective, HUD_X + 16, 96, 332, 15, '#e9dfc4', 19);
  // Force counters with mini health totals.
  const hpSum = (list) => list.reduce((a, u) => a + Math.max(0, u.hp), 0);
  forceBar(ctx, HUD_X + 16, 140, TEAM.player, p.length, hpSum(p));
  forceBar(ctx, HUD_X + 16, 168, TEAM.enemy, e.length, hpSum(e));
  text(ctx, `Skor ${s.score}   •   Desa direbut ${s.captured.size}`, HUD_X + 16, 202, 14, '#cfe3d8');

  const focus = s.selected || s.hoverUnit;
  if (focus) drawUnitCard(ctx, s, focus);
  else {
    text(ctx, 'Pilih pasukanmu', HUD_X + 16, 246, 19, '#ffffff', 'left', 800);
    wrapText(ctx,
      'Klik unit teal untuk melihat jarak gerak (biru) dan serangan. ' +
      'Gerak dulu, lalu serang, sembuhkan, rebut desa, atau tunggu. ' +
      'Segitiga senjata: Pedang > Tombak > Kuda > Pedang.',
      HUD_X + 16, 276, 332, 15, '#d8e2d2', 21);
    drawLegend(ctx, HUD_X + 16, 356);
  }
  if (s.hover) {
    const terr = terrainAt(s.stage, s.hover.x, s.hover.y);
    const bits = [`Medan: ${terr.name}`];
    if (terr.cost >= 99) bits.push('tidak bisa dilewati');
    else bits.push(`biaya gerak ${terr.cost}`);
    if (terr.def) bits.push(`+${terr.def} pertahanan`);
    if (terr.avoid) bits.push(`${terr.avoid}% hindar`);
    if (terr.heal) bits.push(`sembuh ${terr.heal}/putaran`);
    text(ctx, bits.join(' • '), HUD_X + 16, 532, 12, '#bcd6c9');
  }
  // Battle log, newest last.
  panel(ctx, HUD_X + 12, 452, 340, 68, 'rgba(14,20,24,0.85)');
  s.log.slice(-3).forEach((line, i) => {
    text(ctx, line, HUD_X + 22, 468 + i * 19, 13, i === 2 ? '#f5ecd7' : '#aebfae');
  });
  const canAct = s.phase === 'player' && s.selected && !s.selected.acted && s.movedTo;
  drawButton(ctx, BTN.wait, false, !canAct);
  drawButton(ctx, BTN.undo, false, !canAct);
  drawButton(ctx, BTN.endTurn, false, s.phase !== 'player');
  drawButton(ctx, BTN.danger, s.dangerOn, false);
  if (s.phase === 'player') {
    const left = p.filter((u) => !u.acted).length;
    text(ctx, left ? `${left} unit belum bergerak` : 'Semua sudah bergerak',
      HUD_X + 119, 620, 13, '#ffd98f', 'center', 700);
  }
}

function forceBar(ctx, x, y, team, count, hp) {
  ctx.fillStyle = team.color;
  ctx.beginPath(); ctx.arc(x + 8, y, 7, 0, 7); ctx.fill();
  text(ctx, `${team.name}: ${count} unit • ${Math.ceil(hp)} HP`, x + 24, y, 14.5, '#f5ecd7');
}

function drawUnitCard(ctx, s, u) {
  const cls = CLASSES[u.cls];
  panel(ctx, HUD_X + 12, 220, 340, 218, 'rgba(14,20,24,0.88)');
  text(ctx, u.name, HUD_X + 26, 242, 22, '#ffffff', 'left', 800);
  text(ctx, cls.name, HUD_X + 26, 266, 15, TEAM[u.team].light);
  text(ctx, `HP ${Math.ceil(u.hp)}/${u.maxHp}`, HUD_X + 336, 242, 17, '#ffffff', 'right', 800);
  const frac = Math.max(0, u.hp / u.maxHp);
  rr(ctx, HUD_X + 26, 282, 312, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  rr(ctx, HUD_X + 26, 282, 312 * frac, 12, 6);
  ctx.fillStyle = frac > 0.55 ? '#57c84e' : frac > 0.28 ? '#e8b93c' : '#e04a38';
  ctx.fill();
  const stats = [
    ['Serang', u.atk], ['Bertahan', u.def], ['Gerak', u.mov],
    ['Jarak', u.minRange === u.maxRange ? u.minRange : `${u.minRange}–${u.maxRange}`],
    ['Cepat', u.spd], ['Akurasi', u.skl],
  ];
  stats.forEach(([label, value], i) => {
    const x = HUD_X + 26 + (i % 3) * 108;
    const y = 318 + Math.floor(i / 3) * 34;
    text(ctx, label, x, y, 12.5, '#9fb8a8');
    text(ctx, String(value), x + 62, y, 17, '#ffffff', 'left', 800);
  });
  wrapText(ctx, cls.desc, HUD_X + 26, 392, 312, 14, '#d8e2d2', 19);
  const terr = terrainAt(s.stage, u.x, u.y);
  text(ctx, `Berdiri di: ${terr.name}` +
    (terr.def ? ` (+${terr.def} def, ${terr.avoid}% hindar)` : ''),
    HUD_X + 26, 424, 13.5, '#bcd6c9');
}

function drawLegend(ctx, x, y) {
  const rows = [
    ['#4e7d3a', 'Hutan  +2 def, 20% hindar, gerak 2'],
    ['#a98f5f', 'Bukit  +1 def, 15% hindar, bonus serang'],
    ['#3e7ea6', 'Sungai  tidak bisa dilewati'],
    ['#8fb45e', 'Desa  sembuh 6, rebut dengan mendudukinya'],
    ['#9b9484', 'Benteng  +3 def, sembuh 8, rebut untuk menang'],
  ];
  rows.forEach(([color, label], i) => {
    ctx.fillStyle = color;
    rr(ctx, x, y + i * 24 - 8, 18, 16, 4); ctx.fill();
    text(ctx, label, x + 28, y + i * 24, 13.5, '#d8e2d2');
  });
}

function wrapText(ctx, str, x, y, maxW, size, color, lineH) {
  ctx.font = `600 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, cy, size, color);
      line = word;
      cy += lineH;
    } else line = test;
  }
  if (line) text(ctx, line, x, cy, size, color);
  return cy;
}

function drawForecast(ctx, s) {
  const { attacker, defender, f } = s.forecastData;
  const x = 250, y = 486, w = 470, h = 196;
  panel(ctx, x, y, w, h, 'rgba(16,22,28,0.96)');
  text(ctx, 'RAMALAN TEMPUR', x + 20, y + 26, 15, '#ffd98f', 'left', 800);
  text(ctx, 'Klik target lagi untuk menyerang • klik kanan batal',
    x + w - 20, y + 26, 12.5, '#9fb8a8', 'right');
  // Versus portraits: coloured discs with class initials.
  for (const [u, cx] of [[attacker, x + 62], [defender, x + w - 62]]) {
    ctx.fillStyle = TEAM[u.team].color;
    ctx.beginPath(); ctx.arc(cx, y + 82, 34, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffd98f'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, CLASSES[u.cls].short.slice(0, 2).toUpperCase(), cx, y + 76, 20, '#ffffff', 'center', 800);
    text(ctx, u.name, cx, y + 96, 13, '#ffffff', 'center', 700);
    text(ctx, `HP ${Math.ceil(u.hp)}`, cx, y + 130, 14, '#ffe9b0', 'center', 800);
  }
  text(ctx, '⚔', x + w / 2, y + 82, 30, '#ffd98f', 'center', 800);
  const lines = describeForecast(attacker, defender, f).slice(1);
  lines.forEach((line, i) => {
    const warn = line.startsWith('Hati-hati');
    text(ctx, line, x + w / 2, y + 122 + i * 17, 14,
      warn ? '#ff9a86' : '#e9dfc4', 'center', warn ? 800 : 600);
  });
}

function drawBanner(ctx, s, t) {
  const a = Math.min(1, s.banner.age * 4, (1.6 - s.banner.age) * 2);
  ctx.globalAlpha = Math.max(0, a);
  panel(ctx, 240, 300, 560, 92, 'rgba(16,22,28,0.92)');
  text(ctx, s.banner.text, 520, 346, 36, s.banner.color || '#ffd98f', 'center', 800);
  ctx.globalAlpha = 1;
}

function drawConfirmEnd(ctx, s) {
  ctx.fillStyle = 'rgba(8,12,14,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 390, 280, 500, 170, 'rgba(16,22,28,0.97)');
  const left = s.units.filter((u) => u.team === 'player' && u.hp > 0 && !u.acted).length;
  text(ctx, 'Akhiri giliran?', 640, 322, 28, '#ffffff', 'center', 800);
  text(ctx, `${left} unit belum bergerak. Pasukan Bara akan menyerang.`,
    640, 360, 16, '#d8e2d2', 'center');
  drawButton(ctx, { x: 440, y: 388, w: 180, h: 46, label: 'Ya, akhiri' }, true);
  drawButton(ctx, { x: 660, y: 388, w: 180, h: 46, label: 'Batal' }, false);
}
export const CONFIRM_YES = { x: 440, y: 388, w: 180, h: 46 };
export const CONFIRM_NO = { x: 660, y: 388, w: 180, h: 46 };

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(8,12,14,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 290, 92, 700, 540, 'rgba(16,22,28,0.97)');
  text(ctx, 'Cara Bermain', 640, 132, 32, '#ffd98f', 'center', 800);
  const lines = [
    'Klik unit teal: petak biru = jarak gerak, bingkai merah = bisa diserang.',
    'Gerak dulu, lalu pilih aksi: serang, sembuhkan (Tabib), rebut, atau tunggu.',
    'Sebelum menyerang, ramalan tempur menunjukkan damage, hit %, dan balasan.',
    'Segitiga senjata: Pedang > Tombak > Kuda > Pedang (+3 / −3 damage).',
    'Hutan dan bukit melindungi; menyerang dari bukit memberi bonus.',
    'Kawan di samping target memberi bonus kepungan. Meriam meledak ke tetangga.',
    'Desa dan benteng menyembuhkan di awal giliran; duduki desa untuk merebutnya.',
    'Menang: kalahkan semua Bara atau rebut Benteng. Kalah: pasukanmu habis.',
    '',
    'Pintasan: Enter = akhiri giliran • T = zona bahaya • Esc = batal',
    'Spasi = unit berikutnya • M = bisu • H = bantuan ini',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 182 + i * 34, 16.5, '#e9dfc4', 'center'));
  text(ctx, 'Klik di mana saja untuk menutup', 640, 596, 14, '#9fb8a8', 'center');
}

function drawTitle(ctx, s, t) {
  // Painted dusk over the bay: sky, sun, sea, island silhouettes.
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, '#26355e');
  sky.addColorStop(0.45, '#8a4a63');
  sky.addColorStop(0.68, '#e08a4e');
  sky.addColorStop(1, '#2c4a5e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#ffd98f';
  ctx.beginPath(); ctx.arc(640, 452, 74, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,217,143,0.35)';
  ctx.beginPath(); ctx.arc(640, 452, 104, 0, 7); ctx.fill();
  ctx.fillStyle = '#33475e';
  ctx.fillRect(0, 470, 1280, 250);
  ctx.strokeStyle = 'rgba(255,220,170,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = 486 + i * 9;
    const w = 40 + seeded(i, 3, 1) * 130;
    const x = 640 - w / 2 + Math.sin(t / 700 + i) * 16;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  }
  ctx.fillStyle = '#1d2b33';
  ctx.beginPath();
  ctx.moveTo(0, 470); ctx.quadraticCurveTo(220, 380, 460, 470); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1280, 470); ctx.quadraticCurveTo(1040, 366, 800, 470); ctx.closePath(); ctx.fill();
  // Fort silhouette on the right island with a waving banner.
  ctx.fillRect(1010, 392, 74, 52);
  for (let i = 0; i < 4; i++) ctx.fillRect(1010 + i * 20, 380, 13, 16);
  ctx.strokeStyle = '#141e24'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(1047, 392); ctx.lineTo(1047, 352); ctx.stroke();
  ctx.fillStyle = TEAM.player.color;
  ctx.beginPath();
  ctx.moveTo(1047, 352);
  ctx.quadraticCurveTo(1072, 356 + Math.sin(t / 280) * 3, 1092, 360);
  ctx.quadraticCurveTo(1070, 366, 1047, 368);
  ctx.closePath(); ctx.fill();

  text(ctx, 'BARISAN SENJA', 642, 118, 76, 'rgba(20,14,20,0.55)', 'center', 800);
  text(ctx, 'BARISAN SENJA', 640, 114, 76, '#ffe9b0', 'center', 800);
  text(ctx, 'Taklukkan Teluk — taktik bergiliran di kepulauan senja',
    640, 172, 22, '#f5ecd7', 'center', 600);
  text(ctx, 'Pimpin 6 kelas pasukan: pedang, tombak, kuda, pemanah, meriam, tabib.',
    640, 206, 17, '#e9dfc4', 'center');
  text(ctx, 'Pakai hutan, bukit, desa, dan kepungan. Baca ramalan tempur sebelum menyerang.',
    640, 234, 17, '#e9dfc4', 'center');
  text(ctx, 'Pilih babak untuk mulai:', 640, 352, 19, '#ffffff', 'center', 800);

  STAGE_CARDS.forEach((card, i) => {
    const stage = STAGES[i];
    const done = s.completed && s.completed.includes(i);
    panel(ctx, card.x, card.y, card.w, card.h,
      done ? 'rgba(18,64,58,0.94)' : 'rgba(16,24,32,0.92)');
    text(ctx, stage.name, card.x + 20, card.y + 30, 18, '#ffd98f', 'left', 800);
    wrapText(ctx, stage.objective, card.x + 20, card.y + 62, card.w - 40, 14.5, '#e9dfc4', 20);
    text(ctx, `${stage.player.length} pasukanmu  melawan  ${stage.enemy.length} Bara`,
      card.x + 20, card.y + 128, 14, '#bcd6c9');
    text(ctx, done ? '✓ Sudah ditaklukkan — main lagi' : '▶ Mulai babak ini',
      card.x + 20, card.y + 160, 16, done ? '#7fe8b0' : '#ffffff', 'left', 800);
  });
  panel(ctx, 420, 586, 440, 86, 'rgba(16,24,32,0.88)');
  text(ctx, 'Tingkat kesulitan:', 640, 598, 15, '#e9dfc4', 'center', 700);
  for (const b of DIFF_BTNS) drawButton(ctx, b, s.difficulty === b.value);
  text(ctx, 'Mouse untuk bermain • Enter akhiri giliran • T zona bahaya • H bantuan',
    640, 692, 14, 'rgba(245,236,215,0.85)', 'center');
}

function drawEnd(ctx, s, t) {
  ctx.fillStyle = s.won ? 'rgba(10,40,36,0.55)' : 'rgba(50,14,10,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 340, 190, 600, 380, 'rgba(16,22,28,0.96)');
  text(ctx, s.won ? '🏆 KEMENANGAN!' : 'Pasukanmu Tumbang', 640, 262, 44,
    s.won ? '#ffd98f' : '#ff9a86', 'center', 800);
  text(ctx, s.endReason, 640, 312, 18, '#e9dfc4', 'center');
  const survivors = s.units.filter((u) => u.team === 'player' && u.hp > 0).length;
  const lines = [
    `Babak selesai dalam ${s.turn} putaran`,
    `Pasukan selamat: ${survivors}   •   Desa direbut: ${s.captured.size}`,
    `Skor akhir: ${s.score}`,
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 362 + i * 34, 18, '#ffffff', 'center', 700));
  drawButton(ctx, { ...AGAIN_BTN, label: s.won && s.stageIndex < 2 ? 'Babak Berikutnya ▶' : 'Main Lagi' }, true);
}
