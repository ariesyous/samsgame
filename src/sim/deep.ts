/**
 * The stairs under the ruins. Every depth is three waves out of the door, each harder than the depth
 * before it, and there is no last one. It is there whenever nothing else is asking for you.
 */
import { FOES, grownTo, tierAt, xpAt } from './foes';
import { hashSeed, makeMap } from './gen';
import { LANDS } from './lands';
import { emit, note, spawn } from './life';
import { nextRandom, pick, range } from './rng';
import { currentStep, forgeTier, gainXp, loot, rarityRoll, treasure } from './rpg';
import { luckOf } from './stats';
import { type Actor, BOSSES, dist, type Kind, type Player, type Point, TICK, type Twist, TWISTS, type World } from './types';

export const noDeep = (): World['deep'] => ({ best: 0, now: 0, wave: 0, waveT: 0, twist: 'none' });
/** The chapter by which the Hollow King is out of the doorway. */
export const DEEP_FROM = 4;
export const WAVES = 3;
/** Stay this close to the door, or it shuts. */
export const DEEP_RING = 34;
/** Depths with something at the bottom worth a name. */
export const PRIZES: Record<number, string> = { 10: 'deep10', 20: 'deep20', 30: 'deep30' };

export const TWIST_TEXT: Record<Twist, string> = {
  none: 'Nothing out of the ordinary, for what that is worth.',
  swift: 'Swift: everything down there has learned to run.',
  crowded: 'Crowded: there are more of them than there ought to be.',
  broken: 'Broken ground: the floor gives way where you stand.',
  champions: 'Champions: every wave has a leader.',
};

export const doorSpot = (w: World): Point => makeMap(w.seed).places.ruins;
/** How strong what comes up from a depth is. */
export const depthLevel = (depth: number) => Math.round(11 + depth * 2.2);
/** The deepest you may start: one past the deepest cleared, or as deep as suits the strongest of you. */
export function deepest(w: World) {
  const top = w.players.reduce((n, p) => Math.max(n, p.level), 1);
  return Math.max(w.deep.best + 1, Math.floor((top - 16) / 2.2), 1);
}
/** A depth is always odd in the same way in the same world, so you can go and get ready for it. */
export const twistOf = (w: World, depth: number): Twist => (depth < 2 ? 'none' : TWISTS[(hashSeed(`${w.seed}:deep:${depth}`) >>> 3) % TWISTS.length]);
/** What a depth pays each of you. */
export const depthPay = (w: World, depth: number) => {
  const level = depthLevel(depth);
  return { coin: 60 + level * 14, xp: xpAt(level) * 7, tier: Math.min(tierAt(level), forgeTier(w)) };
};

/** Make one of these stand at a level that is not its own. */
export function grow(a: Actor, level: number, sturdier = 1) {
  const g = grownTo(a.kind, level);
  a.lvl = level; a.might = g.might; a.max = a.hp = Math.round(a.max * g.hp * sturdier);
  return a;
}

export function startDeep(w: World, p: Player, depth: number) {
  if (w.chapter < DEEP_FROM || w.deep.now || w.wave || !Number.isInteger(depth) || depth < 1 || depth > deepest(w) || dist(p, doorSpot(w)) > 9) return false;
  Object.assign(w.deep, { now: depth, wave: 0, waveT: 2.5, twist: twistOf(w, depth) });
  // Whatever was wandering about the doorway goes back in ahead of you.
  w.actors = w.actors.filter((a) => a.kind !== 'hollow' || a.raid || dist(a, doorSpot(w)) > DEEP_RING);
  emit(w, 'deep', doorSpot(w), { text: `Depth ${depth}. ${TWIST_TEXT[w.deep.twist].split(':')[0]}` });
  w.rev++;
  return true;
}

function shut(w: World) {
  Object.assign(w.deep, { now: 0, wave: 0, waveT: 0, twist: 'none' });
  w.actors = w.actors.filter((a) => !a.deep || a.dead); w.rev++;
}

function sendUp(w: World) {
  const { now: depth, wave, twist } = w.deep, door = doorSpot(w), level = depthLevel(depth), last = wave === WAVES;
  const friends = Math.max(0, w.players.length - 1);
  // Each depth draws on two places, so no two feel quite the same.
  const from = [0, 1].map((k) => LANDS[(hashSeed(`${w.seed}:from:${depth}:${k}`) >>> 2) % LANDS.length].mobs);
  const up = (kind: Kind, sturdier = 1) => { const a = grow(spawn(w, kind, door, 3.5), level, sturdier); a.deep = true; a.angry = 60; a.pack = -1; return a; };
  const lead = (a: Actor) => { a.elite = true; a.max = a.hp = a.max * 2; a.name = `Grim ${a.name.toLowerCase()}`; };
  if (last && depth % 5 === 0) {
    // Something with a name stands on every fifth landing.
    const boss = BOSSES[3 + ((hashSeed(`${w.seed}:who:${depth}`) >>> 2) % (BOSSES.length - 3))], a = up(boss, 0.5 * (1 + 0.6 * friends));
    a.name = `Shadow of ${a.name.replace(/,.*/, '')}`;
    return;
  }
  const n = 3 + Math.min(3, Math.floor(depth / 7)) + friends * 2 + (twist === 'crowded' ? 3 : 0) - (last ? 1 : 0);
  // The heavy ones are worth two.
  for (let room = n; room > 0;) {
    const kind = pick(w, pick(w, from)), heavy = !!FOES[kind].slams;
    up(kind, heavy ? 0.75 : 0.85); room -= heavy ? 2 : 1;
  }
  if (last || twist === 'champions') lead(up(pick(w, from[wave % 2]), last ? 1.5 : 0.9));
}

function clear(w: World) {
  const depth = w.deep.now, door = doorSpot(w), pay = depthPay(w, depth), first = depth > w.deep.best;
  for (const p of w.players) {
    if (dist(p, door) > DEEP_RING * 2) continue;
    p.coin += Math.round(pay.coin * luckOf(p)); gainXp(w, p, pay.xp);
    for (let i = 0; i < (depth % 5 ? 1 : 2); i++) loot(w, p, { slot: pick(w, ['weapon', 'helm', 'armour', 'charm'] as const), tier: pay.tier, rarity: Math.max(2, rarityRoll(w, 0.5 + Math.min(0.6, depth * 0.012))) }, door);
    const prize = PRIZES[depth];
    if (prize && ![...p.bag, ...Object.values(p.gear)].some((i) => i?.unique === prize)) treasure(w, p, prize, door);
  }
  if (first) {
    w.deep.best = depth;
    note(w, `${w.players.map((p) => p.name).join(' and ')} cleared depth ${depth} below the ruins.`, 'good');
  }
  const s = currentStep(w); if (s?.k === 'deep') w.tally++;
  emit(w, 'goal', door, { text: `Depth ${depth} cleared${first && depth % 5 === 0 ? '. The forge can temper one step further' : ''}` });
  shut(w);
}

export function updateDeep(w: World) {
  if (!w.deep.now) return;
  const door = doorSpot(w), here = w.players.filter((p) => p.downT <= 0 && dist(p, door) < DEEP_RING);
  if (!here.length && !w.players.some((p) => p.downT > 0 && dist(p, door) < DEEP_RING)) { emit(w, 'deep', door, { text: 'The door swings shut.' }); shut(w); return; }
  if (w.deep.twist === 'broken' && here.length && nextRandom(w) < TICK / 1.3) {
    const p = pick(w, here);
    w.zones.push({ x: p.x + range(w, -2, 2), z: p.z + range(w, -2, 2), r: 2.4, t: 0, dur: 1.2, damage: 1, kind: 'land', fx: 0, fz: 0, side: 'wild', by: 'land' });
  }
  if (w.actors.some((a) => a.deep && !a.dead)) return;
  if ((w.deep.waveT -= TICK) > 0) return;
  if (w.deep.wave >= WAVES) { clear(w); return; }
  w.deep.waveT = 1.6; w.deep.wave++; w.rev++;
  sendUp(w);
}
