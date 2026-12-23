/** The moment-to-moment game: walking, fighting, and what everyone is doing right now. */
import { across, along, freshName, type GameMap, hashSeed, isWater, makeMap, makeVillager } from './gen';
import { addQuest, completeQuest, emit, feel, kill, newDay, nightfall, note, openQuests, playerKey, remember, scriptedIdea, spawnBandit, spawnWolf } from './life';
import { nextRandom, pick, range } from './rng';
import {
  type Actor, Btn, byId, DAY, dist, hour, type Input, isNight, type Job, NO_INPUT, type Player, type Point, RADIUS, TICK, type World,
} from './types';

export function createWorld(seed: string): World {
  const m = makeMap(seed), s = { rng: hashSeed(seed + ':people') };
  const w: World = {
    v: 1, seed, rng: hashSeed(seed + ':history'), time: 0.04, nextId: 1, actors: [], players: [], absent: [],
    village: { food: 60, safety: 55, morale: 60 }, quests: [], chronicle: [], plans: {}, ideas: [], burnt: [], rev: 1, over: false, wolfT: 30, raidDay: -1, duskDay: -1, events: [],
  };
  const jobs: Job[] = ['farmer', 'farmer', 'farmer', 'farmer', 'woodcutter', 'woodcutter', 'guard', 'guard', 'guard', 'trader', 'healer', 'smith'];
  const spare = jobs.map((_, i) => i), ai = new Set<number>();
  while (ai.size < 4) ai.add(spare.splice(Math.floor(nextRandom(s) * spare.length), 1)[0]);
  const taken = new Set<string>();
  jobs.forEach((job, i) => {
    const name = freshName(s, taken); taken.add(name);
    w.actors.push(makeVillager(s, m, 'v' + w.nextId++, name, job, ai.has(i), i));
  });
  const folk = [...w.actors];
  for (const a of folk) for (const b of folk) if (a !== b) a.rel[b.id] = Math.round(range(s, -12, 20));
  // A few old friendships and grudges, so there is something going on from the first morning.
  for (let i = 0; i < 6; i++) {
    const a = pick(s, folk), b = pick(s, folk.filter((x) => x !== a)), good = i % 2 === 0;
    a.rel[b.id] = b.rel[a.id] = good ? 60 : -55;
    remember(a, good ? `${b.name} has stood by me for years.` : `I have not forgiven ${b.name}.`);
    remember(b, good ? `${a.name} has stood by me for years.` : `I have not forgiven ${a.name}.`);
  }
  for (let i = 0; i < 3; i++) spawnBandit(w);
  spawnBandit(w, true);
  for (let i = 0; i < 3; i++) spawnWolf(w);
  for (const a of w.actors) if (a.side === 'village') { a.x = a.tx = a.post.x; a.z = a.tz = a.post.z; }
  note(w, `A new chapter begins in the valley of ${seed}.`);
  while (openQuests(w).length < 2) { const idea = scriptedIdea(w); if (!idea) break; addQuest(w, idea, false); }
  w.events = [];
  return w;
}

export function addPlayer(w: World, slot: number, name: string): Player {
  const old = w.players.find((p) => p.slot === slot);
  if (old) return old;
  const p: Player = {
    slot, name, x: (slot - 1.5) * 1.6, z: 2.5, facing: 0, hp: 100, max: 100, atkT: 0, atkCd: 0, chain: 0, chainT: 0, struck: false,
    dodgeT: 0, dodgeCd: 0, dx: 0, dz: 1, hurtT: 0, invuln: 1, weakT: 0, downT: 0, reviveT: 0, coin: 10, blade: 0, vigour: 0, item: 0, pack: null, prev: 0, moving: false,
  };
  const before = w.absent.find((q) => q.name === name);
  if (before) { p.coin = before.coin; p.blade = before.blade; p.vigour = before.vigour; p.max = p.hp = before.max; p.pack = before.pack; w.absent.splice(w.absent.indexOf(before), 1); }
  w.players.push(p); w.rev++;
  note(w, before ? `${name} came back to Emberwick.` : `${name} arrived at the hearth.`);
  return p;
}
export function removePlayer(w: World, slot: number) {
  const p = w.players.find((q) => q.slot === slot);
  if (!p) return;
  w.absent = [...w.absent.filter((q) => q.name !== p.name), p].slice(-12);
  w.players = w.players.filter((q) => q !== p); w.rev++;
}

/* ───────────── walking ───────────── */

/** Move a body, sliding along whatever is in the way. */
export function move(m: GameMap, b: Point, dx: number, dz: number, r = 0.45) {
  let x = b.x + dx, z = b.z + dz;
  if (isWater(m, x, z)) {
    if (!isWater(m, x, b.z)) z = b.z; else if (!isWater(m, b.x, z)) x = b.x; else return;
  }
  for (const q of m.buildings) {
    const hw = q.w / 2 + r, hd = q.d / 2 + r, ox = x - q.x, oz = z - q.z;
    if (Math.abs(ox) < hw && Math.abs(oz) < hd) { if (hw - Math.abs(ox) < hd - Math.abs(oz)) x = q.x + Math.sign(ox || 1) * hw; else z = q.z + Math.sign(oz || 1) * hd; }
  }
  for (const list of [m.trees, m.rocks]) for (const t of list) {
    const ox = x - t.x, oz = z - t.z, min = t.r + r;
    if (ox > min || ox < -min || oz > min || oz < -min) continue;
    const d = Math.hypot(ox, oz);
    if (d < min && d > 1e-4) { x = t.x + (ox / d) * min - (oz / d) * 0.03; z = t.z + (oz / d) * min + (ox / d) * 0.03; }
  }
  // The hearth fire.
  const h = Math.hypot(x, z); if (h < 1.3 && h > 1e-4) { x *= 1.3 / h; z *= 1.3 / h; }
  const d = Math.hypot(x, z); if (d > RADIUS) { x *= RADIUS / d; z *= RADIUS / d; }
  b.x = x; b.z = z;
}

/** Where to head next to reach a goal: straight there, or by the bridge if the river is between. */
function route(m: GameMap, from: Point, to: Point): Point {
  const mid = (m.river.lo + m.river.hi) / 2, near = along(m, from.x, from.z) < mid;
  if (near === along(m, to.x, to.z) < mid) return to;
  const a = along(m, from.x, from.z), lined = Math.abs(across(m, from.x, from.z)) < m.river.half - 0.8 && a > m.river.lo - 5 && a < m.river.hi + 5;
  const here = near ? m.river.near : m.river.far, there = near ? m.river.far : m.river.near;
  return lined ? there : here;
}

function walk(m: GameMap, a: Actor, goal: Point, speed: number) {
  const g = route(m, a, goal), dx = g.x - a.x, dz = g.z - a.z, d = Math.hypot(dx, dz);
  if (d < 0.2) { a.state = 'idle'; return; }
  const k = Math.min(d, speed * TICK) / d;
  a.facing = Math.atan2(dx, dz); a.state = 'walk';
  move(m, a, dx * k, dz * k, a.kind === 'chief' ? 0.7 : 0.45);
}

/* ───────────── fighting ───────────── */

export const FOES = {
  wolf: { speed: 5.4, reach: 1.7, damage: 7, windup: 0.45, sight: 11 },
  bandit: { speed: 4.3, reach: 1.9, damage: 9, windup: 0.5, sight: 10 },
  chief: { speed: 3.6, reach: 2.6, damage: 19, windup: 0.75, sight: 11 },
  villager: { speed: 4, reach: 1.9, damage: 11, windup: 0.4, sight: 13 },
};

/** Whether a player's blade should touch this one. Friends are safe unless someone picked a fight. */
export const hostileToPlayer = (a: Actor) => !a.dead && a.state !== 'held' && (a.side !== 'village' || !!a.provoked);
const fights = (a: Actor) => a.side !== 'village' || a.job === 'guard';
const enemies = (a: Actor, b: Actor) => !b.dead && b.state !== 'held' && a.side !== b.side && (a.side === 'village' || b.side === 'village');

function hurtPlayer(w: World, p: Player, damage: number) {
  if (p.invuln > 0 || p.downT > 0) return;
  p.hp -= damage; p.hurtT = 0.35; p.invuln = 0.3;
  emit(w, 'hurt', p, { slot: p.slot });
  if (p.hp <= 0) { p.hp = 0; p.downT = w.players.length > 1 ? 10 : 1.6; p.reviveT = 0; emit(w, 'down', p, { slot: p.slot, text: `${p.name} is down!` }); }
}

export function hurtActor(w: World, a: Actor, damage: number, by: string) {
  if (a.dead) return;
  a.hp -= damage; a.hurtT = 0.25;
  emit(w, 'hit', a, { id: a.id });
  if (a.hp > 0) return;
  const wasChief = a.kind, raider = !!a.raid;
  kill(w, a, by);
  const player = w.players.find((p) => playerKey(p) === by);
  if (player) {
    const loot = wasChief === 'chief' ? 30 : wasChief === 'bandit' ? 5 : wasChief === 'wolf' ? 2 : 0;
    if (loot) { player.coin += loot; emit(w, 'coin', a, { slot: player.slot }); }
  }
  for (const q of openQuests(w)) {
    if (q.kind === 'defend' && raider && player) q.have++;
    if (q.kind === 'hunt' && a.kind === 'wolf' && player && ++q.have >= q.need) completeQuest(w, q, player);
    if (q.kind === 'bounty' && q.target === a.id) completeQuest(w, q, player);
    if (q.kind === 'defend' && a.side === 'bandit' && !w.actors.some((x) => x.raid && !x.dead)) completeQuest(w, q, player);
    if (q.kind === 'rescue' && q.target === a.id) { q.state = 'failed'; w.rev++; }
  }
}

/** The nearest thing a player would want to hit. */
function foeNear(w: World, p: Point, r: number) {
  let best: Actor | undefined, bd = r;
  for (const a of w.actors) { if (!hostileToPlayer(a)) continue; const d = dist(a, p); if (d < bd) { bd = d; best = a; } }
  return best;
}

/* ───────────── the Use button ───────────── */

export type Use = { kind: 'revive' | 'free' | 'take' | 'give' | 'pack' | 'home' | 'talk'; label: string; id: string };

export function useTarget(w: World, p: Player): Use | null {
  if (p.downT > 0) return null;
  const friend = w.players.find((o) => o !== p && o.downT > 0 && dist(o, p) < 2.6);
  if (friend) return { kind: 'revive', label: `Hold to revive ${friend.name}`, id: String(friend.slot) };
  for (const q of openQuests(w)) {
    if (q.kind === 'rescue') { const t = byId(w, q.target); if (t && !t.dead && t.state === 'held' && dist(t, p) < 3) return { kind: 'free', label: `Free ${t.name}`, id: String(q.id) }; }
    if (q.kind === 'retrieve') {
      if (p.item === q.id) { const g = byId(w, q.giver); if (g && !g.dead && dist(g, p) < 3.2) return { kind: 'give', label: `Give it to ${g.name}`, id: String(q.id) }; }
      else if (!w.players.some((o) => o.item === q.id) && dist(q.spot, p) < 2.4) return { kind: 'take', label: 'Pick it up', id: String(q.id) };
    }
  }
  if (p.pack && dist(p.pack, p) < 2.4) return { kind: 'pack', label: 'Take back your pack', id: '' };
  let best: Actor | undefined, bd = 3.2;
  for (const a of w.actors) {
    if (a.dead || a.state === 'held' || a.kind !== 'villager') continue;
    if (a.side !== 'village' && (a.rel[playerKey(p)] ?? 0) < 25) continue;
    const d = dist(a, p); if (d < bd) { bd = d; best = a; }
  }
  if (!best) return null;
  if (best.side !== 'village') return { kind: 'home', label: `Ask ${best.name} to come home`, id: best.id };
  return best.provoked ? null : { kind: 'talk', label: `Talk to ${best.name}`, id: best.id };
}

function use(w: World, p: Player, u: Use) {
  const q = w.quests.find((x) => String(x.id) === u.id);
  if (u.kind === 'free' && q) {
    const t = byId(w, q.target)!; t.state = 'idle'; t.say = 'Thank you!'; t.sayT = 8; t.tx = t.home.x; t.tz = t.home.z;
    completeQuest(w, q, p);
  } else if (u.kind === 'take' && q) { p.item = q.id; emit(w, 'coin', p, { slot: p.slot }); emit(w, 'toast', p, { slot: p.slot, text: 'Found it. Take it back.' }); w.rev++; }
  else if (u.kind === 'give' && q) { p.item = 0; completeQuest(w, q, p); }
  else if (u.kind === 'pack' && p.pack) { p.coin += p.pack.coin; p.pack = null; emit(w, 'coin', p, { slot: p.slot }); w.rev++; }
  else if (u.kind === 'home') {
    const a = byId(w, u.id); if (!a) return;
    a.side = 'village'; a.raid = false; a.x = a.tx = p.x; a.z = a.tz = p.z; a.home = { x: p.x * 0.1, z: -5 }; a.post = { x: 3, z: -4 }; a.virtue = Math.min(100, a.virtue + 20);
    feel(a, playerKey(p), 20); remember(a, `${p.name} talked me into coming home.`);
    note(w, `${p.name} brought ${a.name} home from the bandits.`, 'good');
  }
}

/* ───────────── players ───────────── */

/** The part of a player's movement a guest can work out for itself, without waiting for the host. */
export function steer(m: GameMap, p: Player, i: Input, dt: number) {
  const len = Math.hypot(i.mx, i.mz), k = len > 1 ? 1 / len : 1;
  if (p.downT > 0) { p.moving = false; return; }
  if (p.dodgeT > 0) { move(m, p, p.dx * 14 * dt, p.dz * 14 * dt); p.moving = true; return; }
  const speed = (p.weakT > 0 ? 5.2 : 6.6) * (p.atkT > 0 ? 0.35 : 1);
  p.moving = len > 0.12;
  if (p.moving) { move(m, p, i.mx * k * speed * dt, i.mz * k * speed * dt); if (p.atkT <= 0) p.facing = Math.atan2(i.mx, i.mz); }
}

function penalty(w: World, p: Player) {
  const lost = p.coin;
  if (lost > 0) p.pack = { x: p.x, z: p.z, coin: lost + (p.pack?.coin ?? 0) };
  p.coin = 0; p.item = 0;
  p.x = (p.slot - 1.5) * 1.6; p.z = 3; p.hp = p.max; p.weakT = 60; p.invuln = 3; p.downT = 0;
  note(w, `${p.name} fell, and woke by the hearth.`, 'bad');
  emit(w, 'toast', p, { slot: p.slot, text: 'You wake by the hearth, weakened. Your coin lies where you fell.' });
  // Alone, the world does not wait. With friends, their day is not skipped for your sake.
  if (w.players.length === 1) advanceTime(w, 0.5);
}

function updatePlayer(w: World, m: GameMap, p: Player, i: Input) {
  const pressed = i.buttons & ~p.prev; p.prev = i.buttons;
  p.atkCd -= TICK; p.dodgeCd -= TICK; p.hurtT -= TICK; p.invuln -= TICK; p.weakT -= TICK; p.chainT -= TICK; p.dodgeT -= TICK;
  if (p.downT > 0) {
    const helper = w.players.find((o) => o !== p && o.downT <= 0 && o.prev & Btn.Use && dist(o, p) < 2.6);
    if (helper) { p.reviveT += TICK; if (p.reviveT >= 2) { p.downT = 0; p.hp = Math.round(p.max * 0.4); p.invuln = 2; emit(w, 'revive', p, { slot: p.slot, text: `${helper.name} got ${p.name} back up.` }); } return; }
    p.reviveT = 0;
    if ((p.downT -= TICK) <= 0) penalty(w, p);
    return;
  }
  if (pressed & Btn.Dodge && p.dodgeCd <= 0) {
    const l = Math.hypot(i.mx, i.mz);
    p.dx = l > 0.2 ? i.mx / l : Math.sin(p.facing); p.dz = l > 0.2 ? i.mz / l : Math.cos(p.facing);
    p.dodgeT = 0.28; p.dodgeCd = 0.75; p.invuln = Math.max(p.invuln, 0.36); p.atkT = 0;
    emit(w, 'dodge', p, { slot: p.slot });
  }
  // Holding the button keeps swinging, which is kinder to thumbs.
  if (i.buttons & Btn.Attack && p.atkCd <= 0 && p.dodgeT <= 0) {
    p.chain = p.chainT > 0 ? (p.chain + 1) % 3 : 0; p.chainT = 0.85;
    p.atkT = 0.3; p.atkCd = p.chain === 2 ? 0.62 : 0.4; p.struck = false;
    const f = foeNear(w, p, 4.5); if (f) p.facing = Math.atan2(f.x - p.x, f.z - p.z);
    emit(w, 'swing', p, { slot: p.slot });
  }
  steer(m, p, i, TICK);
  if (p.atkT > 0) {
    p.atkT -= TICK;
    const lunge = foeNear(w, p, 4);
    if (lunge && dist(lunge, p) > 1.8 && p.atkT > 0.18) move(m, p, Math.sin(p.facing) * 8 * TICK, Math.cos(p.facing) * 8 * TICK);
    if (!p.struck && p.atkT < 0.18) {
      p.struck = true;
      const damage = Math.round((14 + p.blade * 5) * (p.chain === 2 ? 1.7 : 1) * (p.weakT > 0 ? 0.6 : 1));
      for (const a of w.actors) {
        if (!hostileToPlayer(a)) continue;
        const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz), turn = Math.atan2(dx, dz) - p.facing;
        if (d > 2.9 || (d > 0.9 && Math.cos(turn) < 0.3)) continue;
        if (p.chain === 2) move(m, a, (dx / (d || 1)) * 1.4, (dz / (d || 1)) * 1.4);
        if (a.kind !== 'chief') { a.state = 'recover'; a.t = 0.3; }
        hurtActor(w, a, damage, playerKey(p));
      }
    }
  }
  if (p.hp < p.max && !foeNear(w, p, 18)) p.hp = Math.min(p.max, p.hp + (Math.hypot(p.x, p.z) < 8 ? 10 : 2) * TICK);
  const u = useTarget(w, p);
  if (pressed & Btn.Use && u && u.kind !== 'talk' && u.kind !== 'revive') use(w, p, u);
}

/* ───────────── everyone else ───────────── */

function wander(w: World, m: GameMap, a: Actor, centre: Point, r: number, speed: number) {
  if (Math.hypot(a.tx - centre.x, a.tz - centre.z) > r + 0.5) { a.tx = centre.x + range(w, -r, r); a.tz = centre.z + range(w, -r, r); }
  if (Math.hypot(a.tx - a.x, a.tz - a.z) < 1) { a.state = 'idle'; if (nextRandom(w) < 0.008) { a.tx = centre.x + range(w, -r, r); a.tz = centre.z + range(w, -r, r); } return; }
  walk(m, a, { x: a.tx, z: a.tz }, speed);
  // Something solid in the way: try somewhere else.
  if (nextRandom(w) < 0.004) { a.tx = centre.x + range(w, -r, r); a.tz = centre.z + range(w, -r, r); }
}

function updateActor(w: World, m: GameMap, a: Actor) {
  if (a.dead) { a.deadT += TICK; return; }
  a.hurtT -= TICK; a.sayT -= TICK;
  if (a.sayT <= 0) a.say = '';
  if (a.state === 'held') return;
  const foe = FOES[a.kind];
  if (a.state === 'windup') {
    if ((a.t -= TICK) > 0) return;
    const reach = foe.reach + 0.5, damage = foe.damage;
    let hit = false;
    for (const p of w.players) if (!hit && (a.side !== 'village' || a.provoked) && p.downT <= 0 && dist(p, a) < reach) { hurtPlayer(w, p, damage); hit = true; }
    if (!hit) { const t = w.actors.find((o) => enemies(a, o) && dist(o, a) < reach); if (t) hurtActor(w, t, damage, a.id); }
    a.state = 'recover'; a.t = a.kind === 'chief' ? 1 : 0.75;
    return;
  }
  if (a.state === 'recover') { if ((a.t -= TICK) <= 0) a.state = 'idle'; return; }

  if (fights(a)) {
    let target: Point | undefined, td = a.raid ? 8 : foe.sight;
    if (a.side !== 'village' || a.provoked) for (const p of w.players) { if (p.downT > 0 || p.invuln > 1.5) continue; const d = dist(p, a); if (d < td) { td = d; target = p; } }
    // Guards only chase so far from where they stand.
    for (const o of w.actors) { if (!enemies(a, o) || (a.side === 'village' && dist(o, a.post) > 24)) continue; const d = dist(o, a); if (d < td) { td = d; target = o; } }
    if (target) {
      if (td < foe.reach) { a.state = 'windup'; a.t = foe.windup; a.facing = Math.atan2(target.x - a.x, target.z - a.z); }
      else walk(m, a, target, foe.speed);
      return;
    }
  } else {
    // Ordinary folk run from trouble.
    let threat: Point | undefined, td = 8;
    for (const o of w.actors) { if (!enemies(a, o)) continue; const d = dist(o, a); if (d < td) { td = d; threat = o; } }
    if (a.provoked) for (const p of w.players) { const d = dist(p, a); if (d < td) { td = d; threat = p; } }
    if (threat) { const dx = a.x - threat.x, dz = a.z - threat.z, d = Math.hypot(dx, dz) || 1; walk(m, a, { x: a.x + (dx / d) * 6 + (a.home.x - a.x) * 0.2, z: a.z + (dz / d) * 6 + (a.home.z - a.z) * 0.2 }, 4.2); return; }
  }

  if (a.raid) {
    const farm = m.places.farm;
    if (dist(a, farm) < 9) { wander(w, m, a, farm, 6, 1.8); w.village.food = Math.max(0, w.village.food - 0.08 * TICK); } else walk(m, a, farm, 3.6);
  } else if (a.side === 'village') {
    const h = hour(w);
    if (a.job === 'guard') wander(w, m, a, isNight(w) ? { x: m.places.farm.x * 0.6 + a.post.x * 0.4, z: m.places.farm.z * 0.6 + a.post.z * 0.4 } : a.post, 5, 2.4);
    else if (h < 0.5) wander(w, m, a, a.post, 4, 2.2);
    else if (h < 0.68) wander(w, m, a, { x: a.home.x * 0.2, z: a.home.z * 0.2 }, 3.5, 2);
    else wander(w, m, a, a.home, 1.2, 2.4);
  } else wander(w, m, a, a.kind === 'wolf' ? (isNight(w) ? { x: m.places.forest.x * 0.8, z: m.places.forest.z * 0.8 } : m.places.forest) : m.places.camp, a.kind === 'wolf' ? 16 : 7, a.kind === 'wolf' ? 2.6 : 1.6);
}

/** Keep people from standing inside one another. */
function spread(w: World, m: GameMap) {
  const a = w.actors;
  for (let i = 0; i < a.length; i++) {
    const p = a[i]; if (p.dead || p.state === 'held') continue;
    for (let j = i + 1; j < a.length; j++) {
      const q = a[j]; if (q.dead || q.state === 'held') continue;
      const dx = q.x - p.x, dz = q.z - p.z;
      if (dx > 0.9 || dx < -0.9 || dz > 0.9 || dz < -0.9) continue;
      const d = Math.hypot(dx, dz); if (d > 0.9 || d < 1e-4) continue;
      const k = (0.9 - d) * 0.25 / d;
      move(m, p, -dx * k, -dz * k); move(m, q, dx * k, dz * k);
    }
  }
}

/** Move the clock on, with whatever nightfall or dawn that brings. */
export function advanceTime(w: World, days: number) {
  const before = w.time, after = before + days;
  for (let d = Math.floor(before); d <= Math.floor(after); d++) {
    const dusk = d + 0.68;
    if (dusk > before && dusk <= after && w.duskDay !== d) { w.time = dusk; w.duskDay = d; nightfall(w); }
    if (d + 1 > before && d + 1 <= after) { w.time = d + 1; newDay(w); }
    if (w.over) return;
  }
  w.time = after;
}

export function step(w: World, inputs: Record<number, Input>) {
  w.events = [];
  if (w.over) return;
  const m = makeMap(w.seed);
  advanceTime(w, TICK / DAY);
  for (const p of w.players) updatePlayer(w, m, p, inputs[p.slot] ?? NO_INPUT);
  for (const a of w.actors) updateActor(w, m, a);
  spread(w, m);
  if ((w.wolfT -= TICK) <= 0) {
    w.wolfT = 45;
    if (w.actors.filter((a) => a.kind === 'wolf' && !a.dead).length < (isNight(w) ? 5 : 3)) spawnWolf(w);
  }
  // Fallen beasts fade away. The named dead stay where they are.
  if (w.actors.some((a) => a.dead && a.deadT > 4 && !a.persona && a.kind !== 'chief')) w.actors = w.actors.filter((a) => !(a.dead && a.deadT > 4 && !a.persona && a.kind !== 'chief'));
}
