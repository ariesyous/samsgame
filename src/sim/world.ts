/** The moment-to-moment game: walking, fighting, and what everyone is doing right now. */
import { across, along, freshName, type GameMap, hashSeed, isWater, makeMap, makeVillager } from './gen';
import { completeQuest, emit, feel, FOES, kill, newDay, nightfall, note, openQuests, playerKey, remember, spawn } from './life';
import { nextRandom, pick, range } from './rng';
import {
  bossSpot, COIN, count, countKill, currentStep, damageOf, drink, gainXp, isBoss, makeNodes, maxHp, nextStep, nodeOpen, progress, regrow, speedOf, strikeNode, taleOf, towerSpot, wardenOf, XP,
} from './rpg';
import { TALES } from './stories';
import {
  type Actor, Btn, byId, DAY, day, dist, hour, type Input, isNight, type Job, type Kind, living, NO_INPUT, noMats, type Player, type Point, RADIUS, RES, type Res, TICK, type World,
} from './types';

export { FOES };

export function createWorld(seed: string): World {
  const m = makeMap(seed), s = { rng: hashSeed(seed + ':people') };
  const w: World = {
    v: 2, seed, rng: hashSeed(seed + ':history'), time: 0.04, nextId: 1, actors: [], players: [], absent: [],
    village: { food: 60, safety: 55, morale: 60 }, quests: [], chronicle: [], plans: {}, ideas: [], burnt: [],
    chapter: 1, step: 0, nodes: [], zones: [], built: [], stories: {}, wave: 0, waveT: 0,
    rev: 1, over: false, spawnT: 7, towerT: 0, raidDay: -1, duskDay: -1, events: [],
  };
  const jobs: Job[] = ['farmer', 'farmer', 'farmer', 'farmer', 'woodcutter', 'woodcutter', 'guard', 'guard', 'guard', 'trader', 'healer', 'smith'];
  const spare = jobs.map((_, i) => i), ai = new Set<number>();
  while (ai.size < 4) ai.add(spare.splice(Math.floor(nextRandom(s) * spare.length), 1)[0]);
  // The same twelve stories are always here. The seed decides who lives where and what they are called.
  const tales = TALES.map((t, i) => ({ t, i }));
  const taken = new Set<string>();
  jobs.forEach((job, i) => {
    const mine = tales.filter((x) => x.t.job === job), chosen = mine[Math.floor(nextRandom(s) * mine.length)];
    tales.splice(tales.indexOf(chosen), 1);
    const name = freshName(s, taken, chosen.t.g); taken.add(name);
    w.actors.push(makeVillager(s, m, 'v' + w.nextId++, name, job, ai.has(i), i, chosen.i));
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
  for (let i = 0; i < 3; i++) spawn(w, 'bandit', m.places.camp, 6);
  for (let i = 0; i < 5; i++) spawn(w, 'wolf', m.places.forest, 12);
  for (const a of w.actors) if (a.side === 'village') { a.x = a.tx = a.post.x; a.z = a.tz = a.post.z; }
  makeNodes(w);
  note(w, `A new chapter begins in the valley of ${seed}.`);
  w.events = [];
  return w;
}

export function addPlayer(w: World, slot: number, name: string): Player {
  const old = w.players.find((p) => p.slot === slot);
  if (old) return old;
  const p: Player = {
    slot, name, x: (slot - 1.5) * 1.6, z: 3.5, facing: 0, hp: 100, max: 100, atkT: 0, atkCd: 0, chain: 0, chainT: 0, struck: false,
    dodgeT: 0, dodgeCd: 0, dx: 0, dz: 1, hurtT: 0, invuln: 1, weakT: 0, potionT: 0, downT: 0, reviveT: 0,
    coin: 10, weapon: 0, armour: 0, potions: 2, mats: noMats(), xp: 0, level: 1, perks: [], offer: [], pending: 0, pack: null, prev: 0, moving: false,
  };
  const before = w.absent.find((q) => q.name === name);
  if (before) {
    const { coin, weapon, armour, potions, mats, xp, level, perks, offer, pending, pack } = before;
    Object.assign(p, { coin, weapon, armour, potions, mats, xp, level, perks, offer, pending, pack });
    p.max = p.hp = maxHp(p);
    w.absent.splice(w.absent.indexOf(before), 1);
  }
  w.players.push(p); w.rev++;
  note(w, before ? `${name} came back to Emberwick.` : `${name} arrived at the hearth.`);
  return p;
}
/** Whatever they were carrying goes back where it was found. */
function dropCarried(w: World, p: Player) {
  for (const st of Object.values(w.stories)) if (st.carrier === p.slot) delete st.carrier;
  for (const q of w.quests) if (q.carrier === p.slot) delete q.carrier;
}
export function removePlayer(w: World, slot: number) {
  const p = w.players.find((q) => q.slot === slot);
  if (!p) return;
  dropCarried(w, p);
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
export function route(m: GameMap, from: Point, to: Point): Point {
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
  move(m, a, dx * k, dz * k, isBoss(a.kind) ? 0.8 : 0.45);
}

/* ───────────── fighting ───────────── */

/** Whether a player's blade should touch this one. Friends are safe unless someone picked a fight. */
export const hostileToPlayer = (a: Actor) => !a.dead && a.state !== 'held' && (a.side !== 'village' || !!a.provoked);
const fights = (a: Actor) => a.side !== 'village' || a.job === 'guard';
const enemies = (a: Actor, b: Actor) => !b.dead && b.state !== 'held' && a.side !== b.side && (a.side === 'village' || b.side === 'village');

function hurtPlayer(w: World, p: Player, damage: number) {
  if (p.invuln > 0 || p.downT > 0) return;
  p.hp -= Math.round(damage * (1 - 0.1 * count(p, 'stone'))); p.hurtT = 0.35; p.invuln = 0.45;
  emit(w, 'hurt', p, { slot: p.slot });
  if (p.hp <= 0) { p.hp = 0; p.downT = w.players.length > 1 ? 10 : 1.6; p.reviveT = 0; emit(w, 'down', p, { slot: p.slot, text: `${p.name} is down!` }); }
}

export function hurtActor(w: World, a: Actor, damage: number, by: string) {
  if (a.dead) return;
  a.hp -= damage; a.hurtT = 0.25;
  emit(w, 'hit', a, { id: a.id, n: Math.round(damage) });
  if (a.hp > 0) return;
  const kind = a.kind, raider = !!a.raid;
  kill(w, a, by);
  const player = w.players.find((p) => playerKey(p) === by);
  if (player) reward(w, player, a, kind);
  for (const q of openQuests(w)) {
    if (q.kind === 'defend' && raider && player) q.have++;
    if (q.kind === 'hunt' && (kind === 'wolf' || kind === 'dire') && player && ++q.have >= q.need) completeQuest(w, q, player);
    if (q.kind === 'bounty' && q.target === a.id) completeQuest(w, q, player);
    if (q.kind === 'defend' && raider && !w.actors.some((x) => x.raid && !x.dead)) completeQuest(w, q, player);
    if (q.kind === 'rescue' && q.target === a.id) { q.state = 'failed'; w.rev++; }
  }
  if (isBoss(kind)) progress(w);
}

/** What the fallen leave behind. It goes straight into your bag: nothing to stoop for on a small screen. */
function reward(w: World, p: Player, a: Actor, kind: Kind) {
  if (kind === 'villager') return;
  const give = (o: Player, res: Res, n: number) => { o.mats[res] += n; emit(w, 'gather', a, { slot: o.slot, n, text: `+${n} ${res}` }); };
  const coin = COIN[kind] ?? 0;
  countKill(w, kind);
  if (isBoss(kind)) {
    for (const o of w.players) { o.coin += coin; give(o, kind === 'greyjaw' ? 'pelt' : kind === 'chief' ? 'iron' : 'shard', 8); gainXp(w, o, XP[kind] ?? 0); }
  } else {
    p.coin += coin;
    if (kind === 'wolf') give(p, 'pelt', 1);
    else if (kind === 'dire') give(p, 'pelt', 2);
    else if (kind === 'hollow') give(p, 'shard', 1);
    else if (w.chapter >= 2 && nextRandom(w) < 0.45) give(p, 'iron', 1);
    // Friends learn from each other's fights.
    for (const o of w.players) if (o === p || dist(o, a) < 45) gainXp(w, o, XP[kind] ?? 0);
    const leech = count(p, 'leech');
    if (leech && p.downT <= 0) p.hp = Math.min(p.max, p.hp + 6 * leech);
  }
  if (coin) emit(w, 'coin', a, { slot: p.slot });
  w.rev++;
}

/** The nearest thing a player would want to hit. */
function foeNear(w: World, p: Point, r: number) {
  let best: Actor | undefined, bd = r;
  for (const a of w.actors) { if (!hostileToPlayer(a)) continue; const d = dist(a, p); if (d < bd) { bd = d; best = a; } }
  return best;
}

/** One stroke of the blade, on whatever is in front of it. */
function strike(w: World, m: GameMap, p: Player) {
  const third = p.chain === 2, cleave = count(p, 'cleave'), spin = third && count(p, 'spin') > 0, reach = 2.9 + 0.45 * cleave;
  const damage = Math.round(damageOf(p) * (third ? 1.7 : 1) * (p.weakT > 0 ? 0.6 : 1));
  const within = (t: Point, extra = 0) => {
    const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), turn = Math.atan2(dx, dz) - p.facing;
    return d <= reach + extra && (spin || d <= 0.9 + extra || Math.cos(turn) >= 0.3 - 0.2 * cleave);
  };
  for (const a of w.actors) {
    if (!hostileToPlayer(a) || !within(a, isBoss(a.kind) ? 0.9 : 0)) continue;
    // Bosses are too heavy to shove or stagger.
    if (!isBoss(a.kind)) {
      const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (third) move(m, a, (dx / d) * 1.4, (dz / d) * 1.4);
      a.state = 'recover'; a.t = 0.3;
    }
    hurtActor(w, a, damage, playerKey(p));
  }
  const node = w.nodes.find((n) => nodeOpen(w, n) && within(n));
  if (node) strikeNode(w, p, node);
  const burn = third ? count(p, 'burn') : 0;
  if (burn) {
    emit(w, 'slam', p, { slot: p.slot, n: 3.6 });
    for (const a of w.actors) if (hostileToPlayer(a) && dist(a, p) < 3.6) hurtActor(w, a, 16 * burn, playerKey(p));
  }
}

/* ───────────── the Use button ───────────── */

export type Use = { kind: 'revive' | 'free' | 'take' | 'give' | 'pack' | 'home' | 'talk' | 'item' | 'forge' | 'hearth'; label: string; id: string };

export function useTarget(w: World, p: Player): Use | null {
  if (p.downT > 0) return null;
  const m = makeMap(w.seed);
  const friend = w.players.find((o) => o !== p && o.downT > 0 && dist(o, p) < 2.6);
  if (friend) return { kind: 'revive', label: `Hold to revive ${friend.name}`, id: String(friend.slot) };
  for (const q of openQuests(w)) {
    if (q.kind === 'rescue') { const t = byId(w, q.target); if (t && !t.dead && t.state === 'held' && dist(t, p) < 3) return { kind: 'free', label: `Free ${t.name}`, id: String(q.id) }; }
    if (q.kind === 'retrieve') {
      if (q.carrier === p.slot) { const g = byId(w, q.giver); if (g && !g.dead && dist(g, p) < 3.2) return { kind: 'give', label: `Give it to ${g.name}`, id: String(q.id) }; }
      else if (q.carrier === undefined && dist(q.spot, p) < 2.4) return { kind: 'take', label: 'Pick it up', id: String(q.id) };
    }
  }
  if (p.pack && dist(p.pack, p) < 2.4) return { kind: 'pack', label: 'Take back your pack', id: '' };
  for (const [id, st] of Object.entries(w.stories)) {
    if (st.stage % 2 === 0 || !st.at || st.carrier !== undefined || dist(st.at, p) > 2.4) continue;
    const a = byId(w, id), task = a && !a.dead && a.side === 'village' ? taleOf(a)?.parts[st.stage >> 1]?.task : undefined;
    if (task?.k === 'fetch') return { kind: 'item', label: `Pick up ${task.item}`, id };
  }
  let best: Actor | undefined, bd = 3.2;
  for (const a of w.actors) {
    if (a.dead || a.state === 'held' || a.kind !== 'villager') continue;
    if (a.side !== 'village' && (a.rel[playerKey(p)] ?? 0) < 25) continue;
    const d = dist(a, p); if (d < bd) { bd = d; best = a; }
  }
  // Stand by the anvil or the fire and that is what you get, unless someone is right in front of you.
  if (!best || bd > 1.8) {
    if (dist(m.places.smithy, p) < 3) return { kind: 'forge', label: 'Use the forge', id: '' };
    if (Math.hypot(p.x, p.z) < 2.8) return { kind: 'hearth', label: 'Village works', id: '' };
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
  } else if (u.kind === 'take' && q) { q.carrier = p.slot; emit(w, 'coin', p, { slot: p.slot }); emit(w, 'toast', p, { slot: p.slot, text: 'Found it. Take it back.' }); w.rev++; }
  else if (u.kind === 'give' && q) { delete q.carrier; completeQuest(w, q, p); }
  else if (u.kind === 'item') { w.stories[u.id].carrier = p.slot; emit(w, 'coin', p, { slot: p.slot }); emit(w, 'toast', p, { slot: p.slot, text: `Found it. Take it to ${byId(w, u.id)?.name}.` }); w.rev++; }
  else if (u.kind === 'pack' && p.pack) {
    p.coin += p.pack.coin; for (const r of RES) p.mats[r] += p.pack.mats[r];
    p.pack = null; emit(w, 'coin', p, { slot: p.slot }); w.rev++;
  } else if (u.kind === 'home') {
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
  const speed = speedOf(p) * (p.atkT > 0 ? 0.35 : 1);
  p.moving = len > 0.12;
  if (p.moving) { move(m, p, i.mx * k * speed * dt, i.mz * k * speed * dt); if (p.atkT <= 0) p.facing = Math.atan2(i.mx, i.mz); }
}

function penalty(w: World, p: Player) {
  if (p.coin > 0 || RES.some((r) => p.mats[r] > 0)) {
    const mats = noMats();
    for (const r of RES) mats[r] = p.mats[r] + (p.pack?.mats[r] ?? 0);
    p.pack = { x: p.x, z: p.z, coin: p.coin + (p.pack?.coin ?? 0), mats };
  }
  p.coin = 0; p.mats = noMats(); dropCarried(w, p);
  p.x = (p.slot - 1.5) * 1.6; p.z = 3.5; p.hp = p.max; p.weakT = 45; p.invuln = 3; p.downT = 0;
  note(w, `${p.name} fell, and woke by the hearth.`, 'bad');
  emit(w, 'toast', p, { slot: p.slot, text: 'You wake by the hearth, weakened. Your pack lies where you fell.' });
  // Alone, the world does not wait. With friends, their day is not skipped for your sake.
  if (w.players.length === 1) advanceTime(w, 0.5);
}

function updatePlayer(w: World, m: GameMap, p: Player, i: Input) {
  const pressed = i.buttons & ~p.prev; p.prev = i.buttons;
  p.atkCd -= TICK; p.dodgeCd -= TICK; p.hurtT -= TICK; p.invuln -= TICK; p.weakT -= TICK; p.chainT -= TICK; p.dodgeT -= TICK; p.potionT -= TICK;
  if (p.downT > 0) {
    const helper = w.players.find((o) => o !== p && o.downT <= 0 && o.prev & Btn.Use && dist(o, p) < 2.6);
    if (helper) { p.reviveT += TICK; if (p.reviveT >= 2) { p.downT = 0; p.hp = Math.round(p.max * 0.4); p.invuln = 2; emit(w, 'revive', p, { slot: p.slot, text: `${helper.name} got ${p.name} back up.` }); } return; }
    p.reviveT = 0;
    if ((p.downT -= TICK) <= 0) penalty(w, p);
    return;
  }
  if (pressed & Btn.Potion) drink(w, p);
  if (pressed & Btn.Dodge && p.dodgeCd <= 0) {
    const l = Math.hypot(i.mx, i.mz);
    p.dx = l > 0.2 ? i.mx / l : Math.sin(p.facing); p.dz = l > 0.2 ? i.mz / l : Math.cos(p.facing);
    p.dodgeT = 0.28; p.dodgeCd = 0.75 * (1 - 0.25 * count(p, 'nimble')); p.invuln = Math.max(p.invuln, 0.36); p.atkT = 0;
    emit(w, 'dodge', p, { slot: p.slot });
  }
  // Holding the button keeps swinging, which is kinder to thumbs.
  if (i.buttons & Btn.Attack && p.atkCd <= 0 && p.dodgeT <= 0) {
    p.chain = p.chainT > 0 ? (p.chain + 1) % 3 : 0; p.chainT = 0.85;
    p.atkT = 0.3; p.atkCd = (p.chain === 2 ? 0.62 : 0.4) * (1 - 0.11 * count(p, 'frenzy')); p.struck = false;
    const f = foeNear(w, p, 4.5) ?? w.nodes.find((n) => nodeOpen(w, n) && dist(n, p) < 3);
    if (f) p.facing = Math.atan2(f.x - p.x, f.z - p.z);
    emit(w, 'swing', p, { slot: p.slot });
  }
  steer(m, p, i, TICK);
  if (p.atkT > 0) {
    p.atkT -= TICK;
    const lunge = foeNear(w, p, 4);
    if (lunge && dist(lunge, p) > 1.8 && p.atkT > 0.18) move(m, p, Math.sin(p.facing) * 8 * TICK, Math.cos(p.facing) * 8 * TICK);
    if (!p.struck && p.atkT < 0.18) { p.struck = true; strike(w, m, p); }
  }
  if (p.hp < p.max && !foeNear(w, p, 18)) p.hp = Math.min(p.max, p.hp + (Math.hypot(p.x, p.z) < 8 ? 14 : 1.5) * TICK);
  const u = useTarget(w, p);
  if (pressed & Btn.Use && u && u.kind !== 'talk' && u.kind !== 'revive' && u.kind !== 'forge' && u.kind !== 'hearth') use(w, p, u);
}

/* ───────────── everyone else ───────────── */

function wander(w: World, m: GameMap, a: Actor, centre: Point, r: number, speed: number) {
  if (Math.hypot(a.tx - centre.x, a.tz - centre.z) > r + 0.5) { a.tx = centre.x + range(w, -r, r); a.tz = centre.z + range(w, -r, r); }
  if (Math.hypot(a.tx - a.x, a.tz - a.z) < 1) { a.state = 'idle'; if (nextRandom(w) < 0.008) { a.tx = centre.x + range(w, -r, r); a.tz = centre.z + range(w, -r, r); } return; }
  walk(m, a, { x: a.tx, z: a.tz }, speed);
  // Something solid in the way: try somewhere else.
  if (nextRandom(w) < 0.004) { a.tx = centre.x + range(w, -r, r); a.tz = centre.z + range(w, -r, r); }
}

const zone = (w: World, at: Point, r: number, dur: number, damage: number, a: Actor, kind: 'slam' | 'arrow' = 'slam') =>
  w.zones.push({ x: at.x, z: at.z, r, t: 0, dur, damage, kind, fx: a.x, fz: a.z, side: a.side, by: a.id });

const PLURAL: Partial<Record<Kind, string>> = { greyjaw: 'Greyjaw howls for the pack!', chief: 'The chief bellows for help!', king: 'The dead rise at his word!' };

/** Bosses keep to their ground, warn you of the big blows, and call for help when hurt. */
function updateBoss(w: World, m: GameMap, a: Actor) {
  const foe = FOES[a.kind];
  let target: Player | undefined, td = foe.sight;
  for (const p of w.players) { if (p.downT > 0 || dist(p, a.home) > 30) continue; const d = dist(p, a); if (d < td) { td = d; target = p; } }
  if (!target) {
    // Run and it goes back to its ground and licks its wounds.
    if (dist(a, a.home) > 2) walk(m, a, a.home, foe.speed); else a.state = 'idle';
    a.hp = Math.min(a.max, a.hp + a.max * 0.04 * TICK); if (a.hp >= a.max) a.called = 0;
    return;
  }
  const want = a.hp < a.max * 0.33 ? 2 : a.hp < a.max * 0.66 ? 1 : 0;
  if (want > (a.called ?? 0)) {
    a.called = want;
    const help: Kind[] = a.kind === 'greyjaw' ? ['wolf', 'wolf'] : a.kind === 'chief' ? ['bandit', 'archer'] : ['hollow', 'hollow'];
    for (const k of help) spawn(w, k, a, 5);
    emit(w, 'boss', a, { text: PLURAL[a.kind] });
  }
  if (td < foe.reach && a.kind === 'greyjaw') { a.state = 'windup'; a.act = 'swing'; a.t = foe.windup; a.facing = Math.atan2(target.x - a.x, target.z - a.z); return; }
  if ((a.cd ?? 0) <= 0) {
    a.facing = Math.atan2(target.x - a.x, target.z - a.z);
    if (a.kind !== 'king' && td > 4 && td < 15) {
      // Charge: it marks where it is going, then goes there.
      a.act = 'charge'; a.state = 'windup'; a.t = 0.8; a.cd = 4.5;
      a.tx = a.x + (target.x - a.x) * 1.3; a.tz = a.z + (target.z - a.z) * 1.3;
      zone(w, target, 1.8, 1, 0, a);
      return;
    }
    if (a.kind !== 'greyjaw' && td < 6) {
      const r = a.kind === 'king' ? 5.4 : 4.4;
      a.act = 'slam'; a.state = 'windup'; a.t = 1.1; a.cd = 4.5;
      zone(w, a, r, 1.1, a.kind === 'king' ? 58 : 46, a);
      return;
    }
    if (a.kind === 'king') {
      a.act = 'volley'; a.state = 'windup'; a.t = 1; a.cd = 4;
      for (const p of w.players) if (p.downT <= 0 && dist(p, a) < 20) { zone(w, p, 2.3, 1.2, 38, a); for (let i = 0; i < 3; i++) zone(w, { x: p.x + range(w, -7, 7), z: p.z + range(w, -7, 7) }, 2.3, 1.2 + i * 0.15, 38, a); }
      return;
    }
  }
  if (td < foe.reach) { a.state = 'windup'; a.act = 'swing'; a.t = foe.windup; a.facing = Math.atan2(target.x - a.x, target.z - a.z); }
  else walk(m, a, target, foe.speed);
}

function updateActor(w: World, m: GameMap, a: Actor) {
  if (a.dead) { a.deadT += TICK; return; }
  a.hurtT -= TICK; a.sayT -= TICK; a.cd = (a.cd ?? 0) - TICK;
  if (a.sayT <= 0) a.say = '';
  if (a.state === 'held') return;
  const foe = FOES[a.kind];
  if (a.raid) {
    // The works the players have raised wear raiders down.
    const burn = (w.built.includes('palisade') && Math.hypot(a.x, a.z) < 44 ? 1.5 : 0) + (w.built.includes('brazier') && Math.hypot(a.x, a.z) < 34 ? 5 : 0);
    if (burn) { a.hp -= burn * TICK; if (a.hp <= 0) { a.hp = 0.01; hurtActor(w, a, 1, ''); return; } }
  }
  if (a.state === 'charge') {
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    if (d > 0.3) move(m, a, (dx / d) * 16 * TICK, (dz / d) * 16 * TICK, 0.8);
    for (const p of w.players) if (dist(p, a) < 2) hurtPlayer(w, p, foe.damage * 1.3);
    if ((a.t -= TICK) <= 0 || d <= 0.3) { a.state = 'recover'; a.t = 1.2; }
    return;
  }
  if (a.state === 'windup') {
    if ((a.t -= TICK) > 0) return;
    const act = a.act; a.act = undefined;
    if (act === 'charge') { a.state = 'charge'; a.t = 0.7; return; }
    if (act === 'slam' || act === 'volley') { a.state = 'recover'; a.t = 1; return; }
    if (a.kind !== 'archer') {
      const reach = foe.reach + 0.5;
      const damage = foe.damage * (a.job === 'guard' ? wardenOf(w) * (w.built.includes('yard') ? 1.4 : 1) : 1);
      let hit = false;
      for (const p of w.players) if (!hit && (a.side !== 'village' || a.provoked) && p.downT <= 0 && dist(p, a) < reach) { hurtPlayer(w, p, damage); hit = true; }
      if (!hit) { const t = w.actors.find((o) => enemies(a, o) && dist(o, a) < reach); if (t) hurtActor(w, t, damage, a.id); }
    }
    a.state = 'recover'; a.t = a.kind === 'archer' ? 1.5 : isBoss(a.kind) ? 0.9 : 0.75;
    return;
  }
  if (a.state === 'recover') { if ((a.t -= TICK) <= 0) a.state = 'idle'; return; }
  if (isBoss(a.kind)) { updateBoss(w, m, a); return; }

  const goal = w.wave ? m.places.hearth : m.places.farm;
  const slowed = a.raid && w.built.includes('palisade') && dist(a, goal) < 20 ? 0.6 : 1;
  if (fights(a)) {
    let target: Point | undefined, td = a.raid ? 8 : foe.sight;
    if (a.side !== 'village' || a.provoked) for (const p of w.players) { if (p.downT > 0 || p.invuln > 1.5) continue; const d = dist(p, a); if (d < td) { td = d; target = p; } }
    // Guards only chase so far from where they stand.
    for (const o of w.actors) { if (!enemies(a, o) || (a.side === 'village' && dist(o, a.post) > 24)) continue; const d = dist(o, a); if (d < td) { td = d; target = o; } }
    if (target) {
      if (td < foe.reach) {
        a.state = 'windup'; a.act = 'swing'; a.t = foe.windup; a.facing = Math.atan2(target.x - a.x, target.z - a.z);
        // An arrow is aimed where you are standing now.
        if (a.kind === 'archer') zone(w, target, 1.1, 0.95, foe.damage, a, 'arrow');
      } else walk(m, a, target, foe.speed * slowed);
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
    if (dist(a, goal) < 9) { wander(w, m, a, goal, 6, 1.8); w.village.food = Math.max(0, w.village.food - 0.08 * TICK); } else walk(m, a, goal, 3.6 * slowed);
  } else if (a.side === 'village') {
    const h = hour(w);
    if (a.job === 'guard') wander(w, m, a, isNight(w) ? { x: m.places.farm.x * 0.6 + a.post.x * 0.4, z: m.places.farm.z * 0.6 + a.post.z * 0.4 } : a.post, 5, 2.4);
    else if (h < 0.5) wander(w, m, a, a.post, a.job === 'smith' || a.job === 'healer' ? 1.5 : 4, 2.2);
    else if (h < 0.68) wander(w, m, a, { x: a.home.x * 0.2, z: a.home.z * 0.2 }, 3.5, 2);
    else wander(w, m, a, a.home, 1.2, 2.4);
  } else {
    const wild = a.kind === 'wolf' || a.kind === 'dire';
    wander(w, m, a, wild && !isNight(w) ? a.home : wild ? { x: a.home.x * 0.85, z: a.home.z * 0.85 } : a.home, wild ? 9 : 6, wild ? 2.6 : 1.6);
  }
}

/* ───────────── the valley fills back up ───────────── */

/** Keep each hunting ground stocked, but never pop anything in under someone's nose. */
function restock(w: World, m: GameMap) {
  const deep = { x: m.places.forest.x * 1.22, z: m.places.forest.z * 1.22 };
  const rows: [Kind, Point, number, number][] = [
    ['wolf', m.places.forest, isNight(w) ? 7 : 5, 11], ['bandit', m.places.camp, 4, 6],
    ['dire', deep, w.chapter >= 2 ? 3 : 0, 8], ['archer', m.places.quarry, w.chapter >= 2 ? 3 : 0, 9],
    ['hollow', m.places.ruins, w.chapter >= 3 ? 6 : 0, 10],
  ];
  for (const [kind, at, want, jitter] of rows) {
    if (w.actors.filter((a) => a.kind === kind && !a.dead && !a.persona && !a.raid).length >= want) continue;
    // Somewhere in the hunting ground that is out of sight, even if you are standing in the middle of it.
    for (let tries = 0; tries < 8; tries++) {
      const spot = { x: at.x + range(w, -jitter, jitter) * 2, z: at.z + range(w, -jitter, jitter) * 2 };
      if (isWater(m, spot.x, spot.z) || Math.hypot(spot.x, spot.z) > RADIUS - 2 || Math.hypot(spot.x, spot.z) < 34 || w.players.some((p) => dist(p, spot) < 17)) continue;
      spawn(w, kind, spot); break;
    }
  }
}

function bossWatch(w: World) {
  const s = currentStep(w);
  if (s?.k !== 'boss' || w.actors.some((a) => a.kind === s.boss)) return;
  const a = spawn(w, s.boss, bossSpot(w, s.boss));
  if (s.boss === 'chief') a.name = `Chief ${freshName(w, new Set(w.actors.map((x) => x.name)), 'm')}`;
  // More swords, more beast.
  a.max = a.hp = Math.round(a.max * (1 + 0.6 * Math.max(0, w.players.length - 1)));
}

/* ───────────── the long night ───────────── */

export const WAVES: Kind[][] = [['hollow', 'hollow', 'hollow', 'dire'], ['hollow', 'hollow', 'archer', 'archer', 'hollow'], ['hollow', 'hollow', 'hollow', 'hollow', 'dire', 'dire']];

function sendWave(w: World) {
  const r = makeMap(w.seed).places.ruins, l = Math.hypot(r.x, r.z), from = { x: (r.x / l) * 40, z: (r.z / l) * 40 };
  const kinds = [...WAVES[w.wave - 1]];
  for (let i = 1; i < w.players.length; i++) kinds.push('hollow', 'hollow');
  for (const k of kinds) spawn(w, k, from, 6).raid = true;
  emit(w, 'raid', from, { text: `The long night: wave ${w.wave} of ${WAVES.length}` });
}

export function ringBell(w: World) {
  if (currentStep(w)?.k !== 'bell' || w.wave) return false;
  // Night falls at once.
  if (hour(w) < 0.72) { w.time = day(w) + 0.72; w.duskDay = day(w); }
  w.wave = 1; w.waveT = 4;
  note(w, 'The bell rang, and the long night began.');
  sendWave(w);
  return true;
}

function longNight(w: World) {
  if (!w.wave || w.actors.some((a) => a.raid && !a.dead)) return;
  if ((w.waveT -= TICK) > 0) return;
  w.waveT = 4;
  if (w.wave < WAVES.length) { w.wave++; sendWave(w); return; }
  w.wave = 0;
  note(w, 'Emberwick saw the dawn.', 'good');
  if (currentStep(w)?.k === 'bell') nextStep(w);
}

/** Arrows landing and the ground giving way. */
function updateZones(w: World) {
  for (const z of w.zones) {
    z.t += TICK;
    if (z.t < z.dur || !z.damage) continue;
    emit(w, z.kind === 'arrow' ? 'arrow' : 'slam', z, { n: z.r, fx: z.fx, fz: z.fz });
    if (z.side !== 'village') for (const p of w.players) if (dist(p, z) < z.r + 0.3) hurtPlayer(w, p, z.damage);
    for (const a of w.actors) if (!a.dead && a.state !== 'held' && (z.side === 'village' ? a.side !== 'village' : a.side === 'village') && dist(a, z) < z.r) hurtActor(w, a, z.damage, z.by);
  }
  w.zones = w.zones.filter((z) => z.t < z.dur);
}

function tower(w: World) {
  if (!w.built.includes('tower') || (w.towerT -= TICK) > 0) return;
  w.towerT = 1.5;
  const at = towerSpot(w);
  const a = w.actors.find((o) => !o.dead && o.raid && dist(o, at) < 30);
  if (a) w.zones.push({ x: a.x, z: a.z, r: 1.3, t: 0, dur: 0.4, damage: 18 * wardenOf(w), kind: 'arrow', fx: at.x, fz: at.z, side: 'village', by: 'tower' });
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

/** Bosses are too big to stand inside: you are shouldered aside, not swallowed. */
function shoulder(w: World, m: GameMap) {
  for (const a of w.actors) {
    if (a.dead || !isBoss(a.kind)) continue;
    const room = a.kind === 'greyjaw' ? 2.3 : a.kind === 'king' ? 1.8 : 1.5;
    for (const p of w.players) {
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz);
      if (p.downT <= 0 && d < room) move(m, p, (dx / (d || 1)) * (room - d), (d ? dz / d : 1) * (room - d));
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

/** Events pile up in `w.events` for whoever is showing the game to read and clear. */
export function step(w: World, inputs: Record<number, Input>) {
  if (w.events.length > 200) w.events.splice(0, w.events.length - 200);
  if (w.over) return;
  const m = makeMap(w.seed);
  advanceTime(w, TICK / DAY);
  // While the bell's night lasts, dawn waits.
  if (w.wave && hour(w) > 0.97) w.time = day(w) + 0.97;
  for (const p of w.players) updatePlayer(w, m, p, inputs[p.slot] ?? NO_INPUT);
  for (const a of w.actors) updateActor(w, m, a);
  updateZones(w);
  spread(w, m);
  shoulder(w, m);
  tower(w);
  longNight(w);
  regrow(w);
  progress(w);
  bossWatch(w);
  if ((w.spawnT -= TICK) <= 0) { w.spawnT = 7; restock(w, m); }
  if (!w.over && living(w).length < 3) { w.over = true; note(w, 'Emberwick has fallen. Its hearth is cold.', 'bad'); emit(w, 'over', { x: 0, z: 0 }); }
  // Fallen beasts fade away. The named dead stay where they are.
  if (w.actors.some((a) => a.dead && a.deadT > 4 && !a.persona)) w.actors = w.actors.filter((a) => !(a.dead && a.deadT > 4 && !a.persona));
}
