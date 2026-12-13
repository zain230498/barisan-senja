// Barisan Senja — game state, input, turn flow, and animation.
// Rules live in board.js / combat.js / ai.js; drawing lives in render.js.
// This file wires them together: select → move → act → enemy phase.

import { BOARD_X, BOARD_Y, CLASSES, COLS, DIFFICULTY, ROWS, STAGES, TILE } from './config.js';
import { dangerTiles, fortTile, healTargetsFrom, key, movementRange, targetsFrom, terrainAt, terrainKeyAt, unitAt } from './board.js';
import { exchange, forecast, healAmount } from './combat.js';
import { planPhase, planUnit } from './ai.js';
import { draw, BTN, STAGE_CARDS, DIFF_BTNS, AGAIN_BTN, CONFIRM_YES, CONFIRM_NO } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const FAST = params.has('fast') || params.has('autotest');

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry(Number(params.get('seed') || 7));

const state = {
  screen: 'title', stageIndex: 0, stage: STAGES[0], difficulty: 'normal',
  units: [], turn: 1, phase: 'player', selected: null, reach: null,
  movedTo: null, origin: null, hover: null, hoverUnit: null, hoverPath: null,
  forecastData: null, floaters: [], log: [], banner: null, help: false,
  dangerOn: false, dangerSet: null, confirmEnd: false, captured: new Set(),
  score: 0, won: false, endReason: '', shake: 0, projectile: null,
  busy: false, muted: false, completed: loadCompleted(),
};
let nextId = 1;

function loadCompleted() {
  try { return JSON.parse(localStorage.getItem('barisan-senja-done') || '[]'); }
  catch { return []; }
}
function saveCompleted() {
  try { localStorage.setItem('barisan-senja-done', JSON.stringify(state.completed)); }
  catch { /* private mode: progress simply does not persist */ }
}

function makeUnit(team, [cls, x, y, name]) {
  const base = CLASSES[cls];
  const diff = team === 'enemy' ? DIFFICULTY[state.difficulty] : { enemyHp: 0, enemyAtk: 0 };
  return {
    id: nextId++, team, cls, name, x, y, px: x, py: y,
    maxHp: base.hp + diff.enemyHp, hp: base.hp + diff.enemyHp,
    atk: base.atk + (base.atk ? diff.enemyAtk : 0), def: base.def,
    spd: base.spd, skl: base.skl, mov: base.mov,
    minRange: base.minRange, maxRange: base.maxRange,
    healer: !!base.healer, healPower: base.healPower || 0,
    splash: !!base.splash, acted: false, dying: 0, lungeX: 0, lungeY: 0,
  };
}

function startStage(index) {
  state.stageIndex = index;
  state.stage = STAGES[index];
  rng = mulberry(Number(params.get('seed') || 7) + index * 101);
  nextId = 1;
  state.units = [
    ...state.stage.player.map((r) => makeUnit('player', r)),
    ...state.stage.enemy.map((r) => makeUnit('enemy', r)),
  ];
  state.turn = 1;
  state.phase = 'player';
  state.selected = null;
  state.reach = null;
  state.movedTo = null;
  state.forecastData = null;
  state.floaters = [];
  state.captured = new Set();
  state.score = 0;
  state.confirmEnd = false;
  state.dangerOn = false;
  state.screen = 'game';
  state.log = [state.stage.briefing];
  showBanner('Giliranmu!', '#5fe3ef');
  sfx.phase();
}

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
}
function showBanner(text, color) {
  state.banner = { text, color, age: 0 };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, FAST ? Math.min(ms, 30) : ms));

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (const step of path.slice(1)) {
    const x0 = unit.px, y0 = unit.py;
    const steps = FAST ? 2 : 9;
    for (let i = 1; i <= steps; i++) {
      unit.px = x0 + (step.x - x0) * (i / steps);
      unit.py = y0 + (step.y - y0) * (i / steps);
      await sleep(24);
    }
    unit.px = step.x; unit.py = step.y;
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
}

function addFloater(x, y, text, color, big = false) {
  state.floaters.push({ x, y, text, color, big, age: 0 });
}

async function animateExchange(attacker, defender) {
  const dist = Math.abs(attacker.x - defender.x) + Math.abs(attacker.y - defender.y);
  const events = exchange(state.stage, state.units, attacker, defender, rng);
  for (const ev of events) {
    const a = ev.attacker;
    const d = ev.defender;
    const ranged = Math.abs(a.x - d.x) + Math.abs(a.y - d.y) > 1;
    if (a.cls === 'meriam') sfx.cannon();
    else if (a.cls === 'pemanah') sfx.bow();
    else sfx.sword();
    if (ranged) {
      state.projectile = {
        kind: a.cls === 'meriam' ? 'cannon' : 'arrow', t: 0,
        x0: BOARD_X + a.px * TILE + TILE / 2, y0: BOARD_Y + a.py * TILE + 26,
        x1: BOARD_X + d.px * TILE + TILE / 2, y1: BOARD_Y + d.py * TILE + 30,
      };
      for (let i = 0; i <= 10; i++) { state.projectile.t = i / 10; await sleep(34); }
      state.projectile = null;
    } else {
      const dx = Math.sign(d.x - a.x) * 16;
      const dy = Math.sign(d.y - a.y) * 12;
      a.lungeX = dx; a.lungeY = dy;
      await sleep(150);
      a.lungeX = 0; a.lungeY = 0;
    }
    if (ev.type === 'miss') {
      sfx.miss();
      addFloater(d.x, d.y, 'Meleset!', '#cfd8dc');
      log(`${a.name} menyerang ${d.name} — meleset.`);
    } else {
      if (ev.type === 'crit') { sfx.crit(); state.shake = 1; }
      else sfx.hit();
      if (a.cls === 'meriam') state.shake = Math.max(state.shake, 0.8);
      addFloater(d.x, d.y, `-${ev.damage}`, ev.type === 'crit' ? '#ffd23c' : '#ff6b57', ev.type === 'crit');
      log(`${a.name} menghantam ${d.name}: ${ev.damage} damage${ev.type === 'crit' ? ' (KRITIS!)' : ''}.`);
      for (const sp of ev.splash || []) {
        addFloater(sp.unit.x, sp.unit.y, `-${sp.damage}`, '#ffb26b');
        if (sp.killed) onDeath(sp.unit, a);
      }
      if (ev.killed) onDeath(d, a);
    }
    await sleep(330);
  }
  return events;
}

function onDeath(unit, killer) {
  unit.dying = 1;
  sfx.death();
  addFloater(unit.x, unit.y, 'Tumbang!', '#ffffff', true);
  log(`${unit.name} tumbang.`);
  if (killer && killer.team === 'player' && unit.team === 'enemy') state.score += 100;
}

function checkEnd() {
  const players = state.units.filter((u) => u.team === 'player' && u.hp > 0);
  const enemies = state.units.filter((u) => u.team === 'enemy' && u.hp > 0);
  if (enemies.length === 0) return endGame(true, 'Semua pasukan Bara dikalahkan. Teluk aman lagi.');
  if (players.length === 0) return endGame(false, 'Barisan Senja habis di medan ini. Coba lagi, Panglima.');
  return false;
}

function endGame(won, reason) {
  if (state.screen === 'end') return true;
  state.won = won;
  state.endReason = reason;
  state.screen = 'end';
  if (won) {
    state.score += Math.max(0, 600 - state.turn * 40);
    if (!state.completed.includes(state.stageIndex)) {
      state.completed.push(state.stageIndex);
      saveCompleted();
    }
    sfx.victory();
  } else sfx.defeat();
  return true;
}

function selectUnit(unit) {
  state.selected = unit;
  state.origin = { x: unit.x, y: unit.y };
  state.movedTo = null;
  state.forecastData = null;
  state.reach = movementRange(state.stage, state.units, unit);
  sfx.select();
}

function deselect() {
  state.selected = null;
  state.reach = null;
  state.movedTo = null;
  state.forecastData = null;
  state.hoverPath = null;
}

async function undoMove() {
  const unit = state.selected;
  if (!unit || !state.movedTo) return;
  unit.x = state.origin.x; unit.y = state.origin.y;
  unit.px = unit.x; unit.py = unit.y;
  state.movedTo = null;
  state.forecastData = null;
  state.reach = movementRange(state.stage, state.units, unit);
  sfx.cancel();
}

async function finishUnit(unit) {
  // Seizing and capturing happen when a unit ends its action on the tile.
  const k = terrainKeyAt(state.stage, unit.x, unit.y);
  if (unit.team === 'player' && k === 'v' && !state.captured.has(key(unit.x, unit.y))) {
    state.captured.add(key(unit.x, unit.y));
    state.score += 150;
    sfx.capture();
    addFloater(unit.x, unit.y, 'Desa direbut! +150', '#7fe8b0', true);
    log(`${unit.name} merebut desa. Desa ini menyembuhkan pasukanmu.`);
  }
  unit.acted = true;
  if (state.selected === unit) deselect();
  if (unit.team === 'player' && k === 'F') {
    state.score += 300;
    return endGame(true, `${unit.name} merebut Benteng! Bendera Senja berkibar di teluk.`);
  }
  return checkEnd();
}

async function playerAttack(target) {
  const unit = state.selected;
  state.busy = true;
  state.forecastData = null;
  await animateExchange(unit, target);
  state.busy = false;
  await finishUnit(unit);
}

async function playerHeal(target) {
  const unit = state.selected;
  state.busy = true;
  const amount = healAmount(unit, target);
  target.hp += amount;
  sfx.heal();
  addFloater(target.x, target.y, `+${amount}`, '#52e08a', true);
  log(`${unit.name} menyembuhkan ${target.name} (+${amount} HP).`);
  await sleep(420);
  state.busy = false;
  await finishUnit(unit);
}

async function enemyPhase() {
  state.phase = 'enemy';
  deselect();
  showBanner('Giliran Bara!', '#ff9a86');
  sfx.phase();
  await sleep(650);
  state.busy = true;
  for (const unit of planPhase(state.stage, state.units, 'enemy')) {
    if (unit.hp <= 0 || state.screen === 'end') continue;
    const plan = planUnit(state.stage, state.units, unit);
    if (!plan) continue;
    if (plan.to && (plan.to.x !== unit.x || plan.to.y !== unit.y)) {
      await animateMove(unit, plan.to.path);
    }
    if (plan.kind === 'attack' && plan.target.hp > 0) {
      await animateExchange(unit, plan.target);
    } else if (plan.kind === 'heal' && plan.target.hp > 0) {
      const amount = healAmount(unit, plan.target);
      plan.target.hp += amount;
      sfx.heal();
      addFloater(plan.target.x, plan.target.y, `+${amount}`, '#52e08a', true);
      log(`${unit.name} menyembuhkan ${plan.target.name} (+${amount} HP).`);
      await sleep(420);
    }
    unit.acted = true;
    if (checkEnd()) { state.busy = false; return; }
    await sleep(140);
  }
  state.busy = false;
  startPlayerPhase();
}

function startPlayerPhase() {
  state.turn++;
  state.phase = 'player';
  for (const u of state.units) {
    u.acted = false;
    if (u.hp <= 0) continue;
    const terr = terrainAt(state.stage, u.x, u.y);
    const k = terrainKeyAt(state.stage, u.x, u.y);
    const healsHere = terr.heal > 0 &&
      (k !== 'v' || (u.team === 'player' && state.captured.has(key(u.x, u.y))) ||
       (u.team === 'enemy' && !state.captured.has(key(u.x, u.y))));
    if (healsHere && u.hp < u.maxHp) {
      const amount = Math.min(terr.heal, u.maxHp - u.hp);
      u.hp += amount;
      addFloater(u.x, u.y, `+${amount}`, '#52e08a');
    }
  }
  showBanner(`Putaran ${state.turn} — Giliranmu!`, '#5fe3ef');
  sfx.phase();
  log(`— Putaran ${state.turn} —`);
}

function requestEndTurn() {
  if (state.phase !== 'player' || state.busy) return;
  const left = state.units.filter((u) => u.team === 'player' && u.hp > 0 && !u.acted);
  if (left.length > 0 && !FAST) { state.confirmEnd = true; return; }
  enemyPhase();
}

function tileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const mx = (ev.clientX - rect.left) * (1280 / rect.width);
  const my = (ev.clientY - rect.top) * (720 / rect.height);
  const x = Math.floor((mx - BOARD_X) / TILE);
  const y = Math.floor((my - BOARD_Y) / TILE);
  return { mx, my, tile: x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null };
}
const inRect = (mx, my, r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;

canvas.addEventListener('mousemove', (ev) => {
  const { tile } = tileFromEvent(ev);
  state.hover = tile;
  state.hoverUnit = tile ? unitAt(state.units, tile.x, tile.y) : null;
  state.hoverPath = null;
  if (tile && state.selected && !state.movedTo && state.reach) {
    const node = state.reach.get(key(tile.x, tile.y));
    if (node) state.hoverPath = node.path;
  }
});

canvas.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  if (state.forecastData) { state.forecastData = null; sfx.cancel(); }
  else if (state.movedTo) undoMove();
  else deselect();
});

canvas.addEventListener('click', async (ev) => {
  const { mx, my, tile } = tileFromEvent(ev);
  if (state.help) { state.help = false; return; }
  if (state.screen === 'title') {
    for (const b of DIFF_BTNS) {
      if (inRect(mx, my, b)) { state.difficulty = b.value; sfx.select(); return; }
    }
    for (const card of STAGE_CARDS) {
      if (inRect(mx, my, card)) { startStage(card.stage); return; }
    }
    return;
  }
  if (state.screen === 'end') {
    if (inRect(mx, my, AGAIN_BTN)) {
      if (state.won && state.stageIndex < 2) startStage(state.stageIndex + 1);
      else startStage(state.stageIndex);
    }
    return;
  }
  if (inRect(mx, my, BTN.help)) { state.help = true; return; }
  if (inRect(mx, my, BTN.mute)) {
    state.muted = !state.muted;
    setMuted(state.muted);
    return;
  }
  if (state.confirmEnd) {
    if (inRect(mx, my, CONFIRM_YES)) { state.confirmEnd = false; enemyPhase(); }
    else if (inRect(mx, my, CONFIRM_NO)) state.confirmEnd = false;
    return;
  }
  if (state.busy || state.phase !== 'player') return;
  if (inRect(mx, my, BTN.endTurn)) { requestEndTurn(); return; }
  if (inRect(mx, my, BTN.danger)) { toggleDanger(); return; }
  if (inRect(mx, my, BTN.wait) && state.selected && state.movedTo) {
    await finishUnit(state.selected);
    return;
  }
  if (inRect(mx, my, BTN.undo) && state.selected && state.movedTo) {
    await undoMove();
    return;
  }
  if (!tile) return;
  const clicked = unitAt(state.units, tile.x, tile.y);
  const sel = state.selected;

  // Confirming an attack: second click on the forecast target.
  if (sel && state.forecastData && clicked === state.forecastData.defender) {
    await playerAttack(clicked);
    return;
  }
  if (sel && !sel.acted) {
    const from = state.movedTo || sel;
    if (clicked && clicked.team === 'enemy' &&
        targetsFrom(state.units, sel, from).includes(clicked)) {
      state.forecastData = {
        attacker: sel, defender: clicked,
        f: forecast(state.stage, state.units, sel, clicked, from),
      };
      sfx.select();
      return;
    }
    if (clicked && sel.healer &&
        healTargetsFrom(state.units, sel, from).includes(clicked)) {
      await playerHeal(clicked);
      return;
    }
    if (!state.movedTo && state.reach && state.reach.has(key(tile.x, tile.y)) &&
        (!clicked || clicked === sel)) {
      const node = state.reach.get(key(tile.x, tile.y));
      state.busy = true;
      await animateMove(sel, node.path);
      state.busy = false;
      state.movedTo = node;
      state.forecastData = null;
      const k = terrainKeyAt(state.stage, sel.x, sel.y);
      if (k === 'F') log('Di benteng! Klik Tunggu / Selesai untuk merebutnya.');
      if (k === 'v') log('Di desa. Klik Tunggu / Selesai untuk merebutnya.');
      return;
    }
  }
  if (clicked && clicked.team === 'player' && !clicked.acted) {
    if (state.movedTo && clicked !== sel) await undoMove();
    selectUnit(clicked);
    return;
  }
  if (clicked && clicked.team === 'player' && clicked.acted) {
    state.selected = clicked; // inspect only
    state.reach = null;
    return;
  }
  if (!clicked && sel && !state.movedTo) deselect();
});

function toggleDanger() {
  state.dangerOn = !state.dangerOn;
  state.dangerSet = state.dangerOn
    ? dangerTiles(state.stage, state.units, 'enemy') : null;
  sfx.select();
}

window.addEventListener('keydown', async (ev) => {
  if (ev.key === 'h' || ev.key === 'H') state.help = !state.help;
  if (ev.key === 'm' || ev.key === 'M') {
    state.muted = !state.muted;
    setMuted(state.muted);
  }
  if (state.screen !== 'game') return;
  if (ev.key === 'Enter') requestEndTurn();
  if (ev.key === 't' || ev.key === 'T') toggleDanger();
  if (ev.key === 'Escape') {
    if (state.forecastData) state.forecastData = null;
    else if (state.movedTo) undoMove();
    else deselect();
  }
  if (ev.key === ' ') {
    ev.preventDefault();
    const next = state.units.find((u) =>
      u.team === 'player' && u.hp > 0 && !u.acted && u !== state.selected);
    if (next && !state.busy) selectUnit(next);
  }
});

// --- Screenshot scenes: real game states, staged for the camera. ---------
function setupShot(kind) {
  startStage(kind === 'win' ? 0 : kind === 'combat' ? 1 : 2);
  state.banner = null;
  const byName = (n) => state.units.find((u) => u.name === n);
  // A believable mid-battle: both lines advanced, some wounds taken.
  const moves = kind === 'combat' ? {
    Rara: [4, 4], Bimo: [4, 3], Sinta: [5, 6], Tio: [3, 3],
    Jaka: [3, 5], Nia: [4, 5], Wulan: [5, 5],
    'Bara-1': [7, 4], 'Bara-2': [7, 3], 'Bara-3': [8, 6], 'Bara-4': [8, 3],
    'Bara-5': [9, 5], 'Bara-6': [9, 4], 'Bara-7': [7, 5], 'Bara-8': [8, 2],
  } : {
    Rara: [6, 4], Bimo: [5, 3], Sinta: [6, 6], Tio: [2, 3],
    Jaka: [2, 5], Nia: [6, 5], Wulan: [5, 4], Damar: [2, 6],
    'Bara-1': [7, 4], 'Bara-2': [8, 4], 'Bara-3': [8, 2], 'Bara-4': [7, 1],
    'Bara-5': [9, 3], 'Bara-6': [7, 5], 'Bara-7': [8, 6], 'Bara-8': [7, 6],
    Penjaga: [10, 1],
  };
  for (const [name, [x, y]] of Object.entries(moves)) {
    const u = byName(name);
    if (u) { u.x = x; u.y = y; u.px = x; u.py = y; }
  }
  if (byName('Bara-1')) byName('Bara-1').hp = 14;
  if (byName('Rara')) byName('Rara').hp = 21;
  if (byName('Bimo')) byName('Bimo').hp = 18;
  state.turn = 4;
  state.captured.add(kind === 'combat' ? key(5, 1) : key(1, 4));
  state.score = 350;
  state.log = ['Sinta menghantam Bara-1: 9 damage.', 'Nia menyembuhkan Bimo (+14 HP).', '— Putaran 4 —'];
  if (kind === 'select') {
    const nia = byName('Nia');
    selectUnit(nia);
    state.dangerOn = true;
    state.dangerSet = dangerTiles(state.stage, state.units, 'enemy');
    state.hover = { x: 6, y: 4 };
    for (const f of state.floaters) f.age = -0.6;
  }
  if (kind === 'cover') {
    selectUnit(byName('Rara'));
    state.hover = { x: 7, y: 3 };
    const node = state.reach.get(key(7, 3));
    if (node) state.hoverPath = node.path;
    addFloater(7, 4, '-9', '#ff6b57', true);
    addFloater(5, 3, '+14', '#52e08a');
    for (const f of state.floaters) f.age = -0.6;
  }
  if (kind === 'combat') {
    const rara = byName('Rara');
    const target = byName('Bara-7');
    target.hp = 14;
    rara.x = 6; rara.y = 5; rara.px = 6; rara.py = 5;
    selectUnit(rara);
    state.movedTo = { x: 6, y: 5 };
    state.forecastData = {
      attacker: rara, defender: target,
      f: forecast(state.stage, state.units, rara, target, rara),
    };
    addFloater(7, 5, '-11', '#ffd23c', true);
    for (const f of state.floaters) f.age = -0.6;
  }
  if (kind === 'win') {
    const rara = byName('Rara');
    if (rara) { rara.x = 10; rara.y = 0; rara.px = 10; rara.py = 0; }
    state.turn = 7;
    state.score = 950;
    endGame(true, 'Rara merebut Benteng! Bendera Senja berkibar di teluk.');
  }
  state.banner = null;
}

// --- Scripted play-test (?autotest=1): drives the real rules end to end. -
async function autotest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  try {
    startStage(0);
    state.banner = null;
    const rara = state.units.find((u) => u.name === 'Rara');
    selectUnit(rara);
    check('select shows movement range', state.reach.size > 8);
    const node = [...state.reach.values()].sort((a, b) => b.x - a.x)[0];
    await animateMove(rara, node.path);
    state.movedTo = node;
    check('unit moved', rara.x === node.x && rara.y === node.y);
    await undoMove();
    check('undo returns unit', rara.x === 1 && rara.y === 4);
    // Teleport beside an enemy and strike with a forced-hit rng.
    const foe = state.units.find((u) => u.team === 'enemy' && !u.healer);
    rara.x = foe.x - 1; rara.y = foe.y; rara.px = rara.x; rara.py = rara.y;
    const hpBefore = foe.hp;
    const f = forecast(state.stage, state.units, rara, foe, rara);
    check('forecast computed', f.damage > 0 && f.hit >= 35);
    rng = () => 0.01;
    await animateExchange(rara, foe);
    check('attack dealt damage', foe.hp < hpBefore);
    await finishUnit(rara);
    check('unit acted', rara.acted === true);
    // Healer mends a wounded ally.
    const nia = state.units.find((u) => u.name === 'Nia');
    const bimo = state.units.find((u) => u.name === 'Bimo');
    bimo.hp = 10; nia.x = bimo.x; nia.y = bimo.y + 1; nia.px = nia.x; nia.py = nia.y;
    selectUnit(nia);
    state.movedTo = { x: nia.x, y: nia.y };
    await playerHeal(bimo);
    check('healer restored HP', bimo.hp > 10);
    // Enemy phase: AI must move or attack with at least one unit.
    const enemyBefore = state.units.filter((u) => u.team === 'enemy')
      .map((u) => `${u.x},${u.y},${u.hp}`).join('|');
    const playerHpBefore = state.units.filter((u) => u.team === 'player')
      .reduce((a, u) => a + u.hp, 0);
    rng = mulberry(42);
    await enemyPhase();
    const enemyAfter = state.units.filter((u) => u.team === 'enemy')
      .map((u) => `${u.x},${u.y},${u.hp}`).join('|');
    const playerHpAfter = state.units.filter((u) => u.team === 'player')
      .reduce((a, u) => a + u.hp, 0);
    check('enemy AI acted', enemyBefore !== enemyAfter || playerHpAfter < playerHpBefore);
    check('back to player phase, turn advanced', state.phase === 'player' && state.turn === 2);
    // Seize the fort to win, then restart.
    const fort = fortTile(state.stage);
    const sinta = state.units.find((u) => u.name === 'Sinta');
    sinta.x = fort.x; sinta.y = fort.y; sinta.px = fort.x; sinta.py = fort.y;
    sinta.acted = false;
    await finishUnit(sinta);
    check('seizing fort wins', state.screen === 'end' && state.won === true);
    startStage(1);
    check('restart into stage 2', state.screen === 'game' && state.units.length === 15);
    check('three stages defined', STAGES.length === 3);
    const classes = new Set(state.units.map((u) => u.cls));
    check('at least 5 unit classes on field', classes.size >= 5);
  } catch (err) {
    results.push('FAIL exception: ' + (err && err.stack || err));
  }
  const summary = results.join('\n');
  window.__testResult = summary;
  document.title = results.every((r) => r.startsWith('PASS')) ? 'AUTOTEST PASS' : 'AUTOTEST FAIL';
  const pre = document.createElement('pre');
  pre.id = 'test-result';
  pre.textContent = summary;
  document.body.appendChild(pre);
  console.log(summary);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const f of state.floaters) f.age += dt * 0.85;
  state.floaters = state.floaters.filter((f) => f.age < 1.15);
  for (const u of state.units) if (u.dying > 0) u.dying -= dt * 0.9;
  if (state.banner) {
    state.banner.age += dt;
    if (state.banner.age > 1.6) state.banner = null;
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
  draw(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (SHOT) setupShot(SHOT);
if (params.has('autotest')) autotest();
window.__game = state;
