// Combat maths: forecasts the player reads before committing, then the
// actual strike resolution — hit chance, counter triangle, terrain,
// flanking, height, criticals, splash damage, and counterattacks.

import { CLASSES } from './config.js';
import { flankers, manhattan, terrainAt, terrainKeyAt } from './board.js';

export function counterBonus(attacker, defender) {
  if (CLASSES[attacker.cls].beats === defender.cls) return 3;
  if (CLASSES[defender.cls].beats === attacker.cls) return -3;
  return 0;
}

// A forecast is pure information: damage, hit chance, crit chance, and
// whether the defender can answer. The same numbers drive resolution, so
// what the panel promises is what the dice are rolled against.
export function forecast(stage, units, attacker, defender, from = attacker) {
  const ground = terrainAt(stage, defender.x, defender.y);
  const counter = counterBonus(attacker, defender);
  const flank = Math.min(2, flankers(units, attacker, defender));
  const height = terrainKeyAt(stage, from.x, from.y) === 'h' &&
    terrainKeyAt(stage, defender.x, defender.y) !== 'h' ? 1 : 0;
  const damage = Math.max(1,
    attacker.atk + counter + flank + height - defender.def - ground.def);
  const hit = clamp(
    88 + (attacker.skl - defender.spd) * 2 + flank * 5 + height * 5 -
    ground.avoid + (counter > 0 ? 10 : counter < 0 ? -10 : 0), 35, 100);
  const crit = clamp(6 + Math.max(0, attacker.skl - defender.spd), 0, 30);
  const dist = manhattan(from, defender);
  const canCounter = !defender.healer &&
    dist >= defender.minRange && dist <= defender.maxRange;
  let counterDamage = 0;
  let counterHit = 0;
  if (canCounter) {
    const back = forecastShallow(stage, defender, attacker, from);
    counterDamage = back.damage;
    counterHit = back.hit;
  }
  return {
    damage, hit, crit, counter, flank, height,
    terrainDef: ground.def, terrainAvoid: ground.avoid,
    canCounter, counterDamage, counterHit,
    kills: damage >= defender.hp,
    diesToCounter: canCounter && counterDamage >= attacker.hp,
  };
}

// One-sided numbers without recursing into another counter-forecast.
function forecastShallow(stage, attacker, defender, defenderPos) {
  const ground = terrainAt(stage, defenderPos.x, defenderPos.y);
  const counter = counterBonus(attacker, defender);
  const damage = Math.max(1, attacker.atk + counter - defender.def - ground.def);
  const hit = clamp(
    88 + (attacker.skl - defender.spd) * 2 - ground.avoid +
    (counter > 0 ? 10 : counter < 0 ? -10 : 0), 35, 100);
  return { damage, hit };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Resolve one strike. `rng` is injectable so play-tests can force hits.
// Returns an event describing exactly what happened for animation/log.
export function strike(stage, units, attacker, defender, rng, from = attacker) {
  const f = forecast(stage, units, attacker, defender, from);
  const hitRoll = rng() * 100;
  if (hitRoll >= f.hit) {
    return { type: 'miss', attacker, defender, forecast: f };
  }
  const crit = rng() * 100 < f.crit;
  const damage = crit ? f.damage * 2 : f.damage;
  defender.hp = Math.max(0, defender.hp - damage);
  const event = {
    type: crit ? 'crit' : 'hit', attacker, defender, damage, forecast: f,
    killed: defender.hp <= 0, splash: [],
  };
  // Cannon shells burst: neighbours of the target take half damage,
  // friend or foe, so firing into a melee is a real decision.
  if (attacker.splash) {
    for (const other of units) {
      if (other === defender || other === attacker || other.hp <= 0) continue;
      if (manhattan(other, defender) !== 1) continue;
      const splashDamage = Math.max(1, Math.floor(damage / 2));
      other.hp = Math.max(0, other.hp - splashDamage);
      event.splash.push({ unit: other, damage: splashDamage, killed: other.hp <= 0 });
    }
  }
  return event;
}

// A full exchange: attacker strikes, then the defender counterattacks if
// it survived and the range allows. Events come back in animation order.
export function exchange(stage, units, attacker, defender, rng, from = attacker) {
  const events = [strike(stage, units, attacker, defender, rng, from)];
  const f = events[0].forecast;
  if (defender.hp > 0 && f.canCounter) {
    // The counter uses the defender's own forecast numbers; temporarily
    // treat the attacker's tile as `from` for terrain purposes.
    const saved = { x: attacker.x, y: attacker.y };
    attacker.x = from.x; attacker.y = from.y;
    events.push(strike(stage, units, defender, attacker, rng, defender));
    attacker.x = saved.x; attacker.y = saved.y;
  }
  return events;
}

export function healAmount(healer, target) {
  return Math.min(healer.healPower, target.maxHp - target.hp);
}

export function describeForecast(attacker, defender, f) {
  const lines = [
    `${attacker.name} → ${defender.name}`,
    `Damage ${f.damage}   Hit ${f.hit}%   Crit ${f.crit}%`,
  ];
  if (f.counter > 0) lines.push('Unggul senjata +3');
  if (f.counter < 0) lines.push('Kalah senjata −3');
  if (f.flank > 0) lines.push(`Kepungan kawan +${f.flank}`);
  if (f.height > 0) lines.push('Dari bukit +1');
  if (f.terrainDef > 0) lines.push(`Medan lawan: +${f.terrainDef} def, ${f.terrainAvoid}% hindar`);
  lines.push(f.canCounter
    ? `Balasan: ${f.counterDamage} damage, ${f.counterHit}% hit`
    : 'Lawan tidak bisa membalas');
  if (f.kills) lines.push('Serangan ini bisa membunuh!');
  if (f.diesToCounter) lines.push('Hati-hati: balasan bisa membunuhmu!');
  return lines;
}
