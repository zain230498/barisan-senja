// Enemy AI: every Bara unit scores every tile it can reach and every
// action it can take from there, then picks the best. It prefers kills,
// focus-fires wounded targets, respects the counter triangle, values
// defensive terrain, avoids standing where the whole Senja line can hit
// it, sends healers to the most wounded ally, and retreats to villages
// when badly hurt. The same scoring helpers are exported for testing.

import { healTargetsFrom, manhattan, movementRange, targetsFrom, terrainAt, terrainKeyAt, dangerTiles, key } from './board.js';
import { forecast, healAmount } from './combat.js';

export function planUnit(stage, units, unit) {
  const reach = movementRange(stage, units, unit);
  const danger = dangerTiles(stage, units, unit.team === 'enemy' ? 'player' : 'enemy');
  let best = null;
  const consider = (plan) => {
    if (!best || plan.score > best.score) best = plan;
  };

  for (const node of reach.values()) {
    const ground = terrainAt(stage, node.x, node.y);
    const terrainScore = ground.def * 2.2 + ground.avoid * 0.06 + ground.heal * 0.5;
    const exposure = danger.has(key(node.x, node.y)) ? 4 : 0;
    const stay = node.x === unit.x && node.y === unit.y;

    if (unit.healer) {
      for (const ally of healTargetsFrom(units, unit, node)) {
        const amount = healAmount(unit, ally);
        const urgency = (ally.maxHp - ally.hp) / ally.maxHp;
        consider({
          kind: 'heal', unit, to: node, target: ally,
          score: 30 + amount * 1.6 + urgency * 26 + terrainScore - exposure,
        });
      }
      // No one to mend: drift toward the most wounded ally, stay safe.
      const wounded = units
        .filter((u) => u.team === unit.team && u.hp > 0 && u !== unit)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      const near = wounded ? -manhattan(node, wounded) * 1.2 : 0;
      consider({ kind: 'move', unit, to: node, score: near + terrainScore - exposure * 1.6 });
      continue;
    }

    for (const target of targetsFrom(units, unit, node)) {
      const f = forecast(stage, units, unit, target, node);
      const expected = f.damage * (f.hit / 100) * (1 + f.crit / 100);
      let score = expected * 2.4;
      if (f.kills && f.hit >= 60) score += 46;              // finish them
      score += (1 - target.hp / target.maxHp) * 18;          // focus wounded
      if (target.healer) score += 16;                        // kill the medic
      if (target.maxRange > 1 && !target.healer) score += 8; // silence ranged
      if (f.counter > 0) score += 7;                         // good matchup
      if (f.counter < 0) score -= 7;
      if (f.canCounter) score -= f.counterDamage * (f.counterHit / 100) * 1.5;
      if (f.diesToCounter) score -= 34;                      // not suicidal
      score += terrainScore - exposure;
      if (stay) score += 1.5;                                // hold good ground
      consider({ kind: 'attack', unit, to: node, target, score, forecast: f });
    }

    // Advancing: close on the nearest foe, prefer cover, and badly hurt
    // units fall back to healing ground instead of feeding the line.
    const foes = units.filter((u) => u.hp > 0 && u.team !== unit.team);
    const nearest = Math.min(...foes.map((u) => manhattan(node, u)));
    const hurt = unit.hp <= unit.maxHp * 0.35;
    let score = -nearest * (hurt ? -0.4 : 2.1) + terrainScore - exposure;
    if (hurt && ground.heal > 0) score += 30;
    if (terrainKeyAt(stage, node.x, node.y) === 'F') score += 12; // hold fort
    consider({ kind: 'move', unit, to: node, score });
  }
  return best;
}

// Order matters: healers and ranged units act before the front line so
// heals land and softened targets get finished by melee.
export function planPhase(stage, units, team) {
  const order = { tabib: 0, meriam: 1, pemanah: 2, kuda: 3, pedang: 4, tombak: 5 };
  return units
    .filter((u) => u.hp > 0 && u.team === team)
    .sort((a, b) => order[a.cls] - order[b.cls]);
}
