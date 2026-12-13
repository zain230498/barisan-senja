// Board geometry: terrain lookup, Dijkstra movement ranges with paths,
// attack-range rings, and small helpers shared by the player and the AI.

import { COLS, ROWS, TERRAIN } from './config.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(stage, x, y) {
  return TERRAIN[stage.map[y][x]] || TERRAIN['.'];
}

export function terrainKeyAt(stage, x, y) {
  return stage.map[y][x];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Every tile a unit can end its move on, with the cheapest path to each.
// Friendly units may be passed through but not stopped on; enemy units
// block the way entirely. Returns a Map key -> {x, y, cost, path:[{x,y}]}.
export function movementRange(stage, units, unit) {
  const start = { x: unit.x, y: unit.y };
  const best = new Map();
  const queue = [{ ...start, cost: 0, path: [start] }];
  best.set(key(start.x, start.y), queue[0]);
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = terrainAt(stage, nx, ny).cost;
      if (step >= 99) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const prev = best.get(key(nx, ny));
      if (prev && prev.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(key(nx, ny), node);
      queue.push(node);
    }
  }
  // Cannot stop on a tile another living unit already holds.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(units, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// All tiles a unit could attack from a given position (its own tile by
// default), respecting its minimum and maximum range.
export function attackTiles(unit, from = unit) {
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d >= unit.minRange && d <= unit.maxRange) tiles.push({ x, y });
    }
  }
  return tiles;
}

// Enemies this unit could strike if it stood on `from`.
export function targetsFrom(units, unit, from = unit) {
  return units.filter((u) =>
    u.hp > 0 && u.team !== unit.team && !unit.healer &&
    manhattan(from, u) >= unit.minRange && manhattan(from, u) <= unit.maxRange);
}

// Wounded allies a healer could mend from `from` (never itself, never full).
export function healTargetsFrom(units, unit, from = unit) {
  if (!unit.healer) return [];
  return units.filter((u) =>
    u.hp > 0 && u.team === unit.team && u !== unit && u.hp < u.maxHp &&
    manhattan(from, u) >= unit.minRange && manhattan(from, u) <= unit.maxRange);
}

// Tiles threatened by a whole team next phase: every tile any living unit
// could reach and then attack. The AI uses this to avoid suicidal tiles;
// the player can toggle the same overlay with the T key.
export function dangerTiles(stage, units, team) {
  const danger = new Set();
  for (const unit of units) {
    if (unit.hp <= 0 || unit.team !== team || unit.healer) continue;
    for (const node of movementRange(stage, units, unit).values()) {
      for (const t of attackTiles(unit, node)) danger.add(key(t.x, t.y));
    }
  }
  return danger;
}

// How many of `unit`'s allies stand beside `target` — the flanking bonus.
// The attacker itself is excluded, so a lone attacker gets no bonus.
export function flankers(units, unit, target) {
  return units.filter((u) =>
    u.hp > 0 && u.team === unit.team && u !== unit &&
    manhattan(u, target) === 1).length;
}

export function fortTile(stage) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (stage.map[y][x] === 'F') return { x, y };
    }
  }
  return null;
}
