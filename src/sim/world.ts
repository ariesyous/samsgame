/** The moment-to-moment game: walking, fighting, and what everyone is doing right now. */
import { bondOver, bring, coinWith, goDown, goHome, companionOf, knock, liftedBy, mendWith, pull, rescuer, TOUGH, updateWalker, walkers, LIFT } from './company';
import { deepest, DEEP_FROM, doorSpot, grow, noDeep, updateDeep } from './deep';
import { FOES, steep, tierAt } from './foes';
import { across, along, confine, dryOut, freshName, type GameMap, hashSeed, isWater, POOL_RIM, makeMap, makeStationFolk, makeVillager, WARD } from './gen';
import { LAND_HARM, LAND_HARM_BEASTS, marks, type Pattern, weather } from './hazards';
import { completeQuest, emit, feel, kill, newDay, nightfall, note, openQuests, playerKey, remember, resettle, spawn, raidArrives, sturdy } from './life';
import { art, ART_FULL, fill, slipped, slipping } from './arts';
import { plainItem } from './items';
import { alarm, atPeace, campOpen, earn, giveIn, openCamp, rankOf, spoils, tendPaths } from './paths';
import { LANDS, RING } from './lands';
import { minding, playPart, stage } from './scenes';
import { nextRandom, pick, range } from './rng';
import { bossSpot, bountyKill, chestShut, countKill, countSlain, currentStep, drink, fillBoard, forgeTier, gainXp, GRACE, lightLamp, loot, makeNodes, nextStep, nodeOpen, offer, openChest, PASSES, passesOpen, progress, rarityRoll, refit, regrow, RES_NAMES, strikeNode, taleOf, towerSpot, treasure, uniqueFor, wardenOf, CAMP_CLEAR, CAMP_REST, campReady, hunted } from './rpg';
import { count, critOf, damageOf, leechOf, luckOf, SKILLS, skillHaste, speedOf, swingTime, wardOf, WARD_TIME, weaponOf } from './stats';
import { TALES } from './stories';
import {
  type Actor, type BossKind, Btn, byId, DAY, day, dist, FAR, hour, type Input, isBoss, isNight, type Job, type Kind, type MobKind, NO_INPUT, noMats, type Player, type Point, RES, TICK, type World, type Zone,
} from './types';

export { FOES };

export function createWorld(seed: string): World {
  const m = makeMap(seed), s = { rng: hashSeed(seed + ':people') };
  const w: World = {
    v: 4, seed, rng: hashSeed(seed + ':history'), time: 0.04, nextId: 1, actors: [], players: [], absent: [],
    village: { food: 60, safety: 55, morale: 60 }, quests: [], chronicle: [], plans: {}, ideas: [], burnt: [],
    chapter: 1, step: 0, tally: 0, nodes: [], zones: [], built: [], stories: {}, wave: 0, waveT: 0,
    ways: ['hearth'], bounties: [], lit: [], deep: noDeep(), skyT: 12, opened: {}, slain: {}, camps: {}, deeds: {}, echoes: [], toll: 0,
    rev: 1, spawnT: 0.2, towerT: 0, raidDay: -1, duskDay: -1, events: [],
  };
  const jobs: Job[] = ['farmer', 'farmer', 'farmer', 'farmer', 'woodcutter', 'woodcutter', 'guard', 'guard', 'guard', 'trader', 'healer', 'smith'];
  const spare = jobs.map((_, i) => i), ai = new Set<number>();
  while (ai.size < 4) ai.add(spare.splice(Math.floor(nextRandom(s) * spare.length), 1)[0]);
  // The same twelve stories are always here. The seed decides who lives where and what they are called.
  const tales = TALES.map((t, i) => ({ t, i })).filter((x) => x.t.land === undefined);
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
  w.actors.push(...makeStationFolk(seed, taken), ...makeStationFolk(seed, taken, true));
  makeNodes(w);
  fillBoard(w);
  note(w, `A new chapter begins in the valley of ${seed}.`);
  w.events = [];
  return w;
}

export function addPlayer(w: World, slot: number, name: string): Player {
  const old = w.players.find((p) => p.slot === slot);
  if (old) return old;
  const p: Player = {
    slot, name, x: (slot - 1.5) * 1.6, z: 3.5, facing: 0, hp: 100, max: 100, atkT: 0, atkCd: 0, chain: 0, chainT: 0, struck: false,
    dodgeT: 0, dodgeCd: 0, dx: 0, dz: 1, hurtT: 0, invuln: 1, weakT: 0, potionT: 0, shield: 0, shieldT: 0, riding: false, graceAt: 0, downT: 0, reviveT: 0,
    coin: 10, potions: 2, mats: noMats(), gear: { weapon: plainItem(w.nextId++, 'weapon', 0), helm: null, armour: null, charm: null }, bag: [],
    xp: 0, level: 1, perks: [], offer: [], pending: 0, cds: SKILLS.map(() => 0), leapT: 0, focus: '', edge: 0, riposteT: 0, trust: 0, dread: 0, claimed: [], wanted: 0, pack: null, prev: 0, moving: false,
  };
  const before = w.absent.find((q) => q.name === name);
  if (before) {
    const { coin, gear, bag, potions, mats, xp, level, perks, offer, pending, pack, trust, dread, claimed, wanted } = before;
    Object.assign(p, { coin, gear, bag, potions, mats, xp, level, perks, offer, pending, pack, trust, dread, claimed, wanted });
    w.absent.splice(w.absent.indexOf(before), 1);
  }
  w.players.push(p); refit(w, p); p.hp = p.max; w.rev++;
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
  for (const a of walkers(w)) if (a.with === playerKey(p)) goHome(w, a);
  w.absent = [...w.absent.filter((q) => q.name !== p.name), p].slice(-12);
  w.players = w.players.filter((q) => q !== p); w.rev++;
}

/* ───────────── walking ───────────── */

/** Move a body, sliding along whatever is in the way. */
export function move(m: GameMap, b: Point, dx: number, dz: number, r = 0.45) {
  // Anyone left standing in it, from a knock or an older save, steps out.
  if (isWater(m, b.x, b.z)) { dryOut(m.river, b, 0.05); return; }
  let x = b.x + dx, z = b.z + dz;
  // Slide round the pools, as round a tree.
  for (const q of m.river.pools) {
    const ox = x - q.x, oz = z - q.z, d = Math.hypot(ox, oz), min = m.river.pool + POOL_RIM + 0.01;
    if (d < min && d > 1e-4) { x = q.x + (ox / d) * min - (oz / d) * 0.03; z = q.z + (oz / d) * min + (ox / d) * 0.03; }
  }
  if (isWater(m, x, z)) {
    if (!isWater(m, x, b.z)) z = b.z; else if (!isWater(m, b.x, z)) x = b.x; else return;
  }
  for (const q of m.buildings) {
    const ox = x - q.x, oz = z - q.z;
    if (ox > 6 || ox < -6 || oz > 6 || oz < -6) continue;
    const hw = q.w / 2 + r, hd = q.d / 2 + r;
    if (Math.abs(ox) < hw && Math.abs(oz) < hd) { if (hw - Math.abs(ox) < hd - Math.abs(oz)) x = q.x + Math.sign(ox || 1) * hw; else z = q.z + Math.sign(oz || 1) * hd; }
  }
  for (const t of m.near(x, z)) {
    const ox = x - t.x, oz = z - t.z, min = t.r + r;
    if (ox > min || ox < -min || oz > min || oz < -min) continue;
    const d = Math.hypot(ox, oz);
    if (d < min && d > 1e-4) { x = t.x + (ox / d) * min - (oz / d) * 0.03; z = t.z + (oz / d) * min + (ox / d) * 0.03; }
  }
  // The hearth fire.
  const h = Math.hypot(x, z); if (h < 1.3 && h > 1e-4) { x *= 1.3 / h; z *= 1.3 / h; }
  b.x = x; b.z = z;
  confine(m, b);
}

/** Until the Regent is unmade the passes stay shut, and you stay this side of them. */
export function atGate(w: World, p: Point) {
  if (passesOpen(w)) return false;
  const d = Math.hypot(p.x, p.z);
  if (d <= FAR.gate - 1) return false;
  p.x *= (FAR.gate - 1) / d; p.z *= (FAR.gate - 1) / d;
  return true;
}

/** Where to head next to reach a goal: straight there, or if the river is between, by the bridge or round the end of it, whichever is shorter. */
export function route(m: GameMap, from: Point, to: Point): Point {
  const { lo, hi, half, end, pool, dx, dz } = m.river, mid = (lo + hi) / 2, a = along(m, from.x, from.z), b = along(m, to.x, to.z), near = a < mid;
  if (near === b < mid) return to;
  // Where the straight way there would cross.
  const c = across(m, from.x, from.z), over = c + ((across(m, to.x, to.z) - c) * (mid - a)) / (b - a), tip = end + pool + POOL_RIM;
  if (Math.abs(over) > tip) return to;
  const here = near ? m.river.near : m.river.far, there = near ? m.river.far : m.river.near;
  if (Math.abs(c) < half - 0.8 && a > lo - 5 && a < hi + 5) return there;
  const ends = [tip + 1.5, -tip - 1.5].map((side): Point => ({ x: dx * mid + dz * side, z: dz * mid - dx * side }));
  let best = here, least = dist(from, here) + dist(here, there) + dist(there, to);
  for (const e of ends) { const long = dist(from, e) + dist(e, to); if (long < least) { least = long; best = e; } }
  return best;
}

export function walk(m: GameMap, a: Actor, goal: Point, speed: number) {
  const g = route(m, a, goal), dx = g.x - a.x, dz = g.z - a.z, d = Math.hypot(dx, dz);
  if (d < 0.2) { a.state = 'idle'; return; }
  const k = Math.min(d, speed * TICK) / d;
  a.facing = Math.atan2(dx, dz); a.state = 'walk';
  move(m, a, dx * k, dz * k, isBoss(a.kind) ? 0.8 : 0.45);
}

/* ───────────── fighting ───────────── */

/** How much harder this one hits than others of its kind. */
const mightOf = (a: Actor) => (a.might ?? 1) * (a.elite ? 1.4 : 1);
/** Whether this player's blade should touch this one. Friends are safe unless someone picked a fight, and so are bandits who know better, until you mark one. */
export const hostileToPlayer = (a: Actor, p: Player) =>
  !a.dead && a.state !== 'held' && a.land === undefined && !a.with && (a.side === 'village' ? !!a.provoked : p.focus === a.id || !atPeace(a, p));
const fights = (a: Actor) => a.side !== 'village' || a.job === 'guard' || a.kind === 'hunter' || !!a.stand;
function enemies(w: World, a: Actor, b: Actor) {
  if (b.dead || b.state === 'held' || b.downT || a.land !== undefined || b.land !== undefined || a.part === 'pins' || b.part === 'pins' || a.part === 'caller' || b.part === 'caller') return false;
  // Whoever walks with you shares your quarrels, and only yours.
  const walker = a.with ? a : b.with ? b : null;
  if (walker) { const p = w.players.find((o) => playerKey(o) === walker.with), other = walker === a ? b : a; return !!p && hostileToPlayer(other, p); }
  return a.side !== b.side && !a.deep && !b.deep && (a.side === 'village' || b.side === 'village');
}

/** `spares` is for harm that never takes the last of your health. */
function hurtPlayer(w: World, p: Player, damage: number, spares = false) {
  if (p.downT > 0 || p.leapT > 0) return;
  if (slipping(p)) { slipped(w, p); return; }
  if (p.invuln > 0) return;
  const mate = count(p, 'pack') ? companionOf(w, p) : undefined;
  if (mate && !mate.downT) damage *= 0.85;
  let hurt = Math.round(damage * (1 - 0.08 * count(p, 'stone')));
  p.hurtT = 0.35; p.invuln = 0.45; p.riding = false;
  if (p.shield > 0) {
    const kept = Math.min(p.shield, hurt);
    p.shield -= kept; hurt -= kept;
    if (!hurt) { emit(w, 'hurt', p, { slot: p.slot, n: 0, text: 'warded' }); return; }
  }
  if (spares) hurt = Math.max(0, Math.min(hurt, Math.ceil(p.hp) - 1));
  p.hp -= hurt;
  emit(w, 'hurt', p, { slot: p.slot, n: hurt });
  if (p.hp <= 0 && w.built.includes('starwell') && w.time >= p.graceAt) {
    p.hp = Math.round(p.max * 0.35); p.graceAt = w.time + GRACE / DAY; p.invuln = 2;
    emit(w, 'ward', p, { slot: p.slot, n: 4 }); emit(w, 'toast', p, { slot: p.slot, text: 'The stars caught you.' });
  }
  if (p.hp <= 0) { p.hp = 0; p.downT = w.players.length > 1 || rescuer(w, p) ? 10 : 1.6; p.reviveT = 0; emit(w, 'down', p, { slot: p.slot, text: `${p.name} is down!` }); }
}

export function hurtActor(w: World, a: Actor, damage: number, by: string, crit = false) {
  if (a.dead || a.land !== undefined || a.downT) return;
  // Raiders are after the harvest. They knock people down on the way to it, and most of them get up again.
  const raided = a.kind === 'villager' && a.side === 'village' && !a.with && !!byId(w, by)?.raid;
  if (raided) damage = Math.min(damage, a.max * (a.job === 'guard' ? 0.16 : 0.34));
  if (a.with) damage *= a.part ? TOUGH * 0.6 : TOUGH; else if ((a.crackT ?? 0) > 0) damage = Math.round(damage * 1.2);
  a.hp -= damage; a.hurtT = 0.25; a.angry = 8;
  // What those who walk with you bring down is yours.
  const helper = by[0] === 'p' ? undefined : byId(w, by)?.with, player = w.players.find((p) => playerKey(p) === (helper ?? by));
  emit(w, 'hit', a, { id: a.id, n: Math.round(damage), crit, slot: helper ? undefined : player?.slot });
  if (player && a.side !== 'wild' && a.kind !== 'hunter') {
    // Lay a hand on one of the village and the guards come. Strike a bandit who was letting you by, and the whole crew has changed its mind.
    if (a.side === 'village') { if (!a.stand) alarm(w, a); } else if (rankOf(player, 'dread') >= 2) for (const o of w.actors) if (o.side === 'bandit' && !o.with && !o.dead && dist(o, a) < 14) { o.provoked = true; o.angry = 8; }
  }
  if (a.stand && a.hp < a.max * 0.3) { giveIn(w, a, player); return; }
  // Its packmates come running.
  if (a.pack !== undefined) for (const o of w.actors) if (o.pack === a.pack && !o.dead && dist(o, a) < 14) o.angry = 8;
  if (a.hp > 0) return;
  if (a.with) { goDown(w, a, by); return; }
  if (raided) { if (w.toll >= (w.wave ? 3 : 1)) { a.hp = 1; return; } w.toll++; }
  const kind = a.kind, raider = !!a.raid;
  kill(w, a, by);
  if (player) reward(w, player, a, kind);
  for (const q of openQuests(w)) {
    if (q.kind === 'defend' && raider && player) q.have++;
    if (q.kind === 'hunt' && (kind === 'wolf' || kind === 'dire') && player && ++q.have >= q.need) completeQuest(w, q, player);
    if (q.kind === 'bounty' && q.target === a.id) completeQuest(w, q, player);
    if (q.kind === 'defend' && raider && !w.actors.some((x) => x.raid && !x.dead)) completeQuest(w, q, player);
    if (q.kind === 'rescue' && q.target === a.id) { q.state = 'failed'; w.rev++; }
  }
  if (isBoss(kind) && !a.deep) { w.slain[kind] = w.time; progress(w); }
}

/** Worth of a thing that has outgrown its kind, as a multiple: experience follows its strength, coin less so. */
const grownWorth = (a: Actor, kind: Kind) => { const k = (a.lvl ?? FOES[kind].level) / FOES[kind].level; return { xp: k * k, coin: Math.max(1, k ** 1.1) }; };
/** What the fallen leave behind. Materials and coin go straight into your bag: nothing to stoop for. */
function reward(w: World, p: Player, a: Actor, kind: Kind) {
  if (kind === 'villager') { spoils(w, p, a); w.rev++; return; }
  const base = FOES[kind], worth = grownWorth(a, kind);
  const foe = a.lvl ? { ...base, xp: Math.round(base.xp * worth.xp * (a.deep ? 0.6 : 1)), coin: Math.round(base.coin * worth.coin), tier: a.deep ? Math.min(tierAt(a.lvl), forgeTier(w)) : Math.min(Math.max(tierAt(a.lvl), base.tier), Math.max(base.tier, forgeTier(w))) } : base;
  const grant = (o: Player, n: number) => { if (!foe.drop) return; o.mats[foe.drop] += n; emit(w, 'gather', a, { slot: o.slot, n, text: `+${n} ${RES_NAMES[foe.drop]}` }); };
  countKill(w, kind);
  countSlain(w, a);
  if (isBoss(kind)) {
    const echo = a.name.startsWith('Echo') || !!a.deep;
    for (const o of w.players) {
      o.coin += Math.round(foe.coin * luckOf(o) * coinWith(w, o)); grant(o, 8); bondOver(w, o, 'boss'); if (kind === 'chief' && !a.deep && rankOf(o, 'dread') >= 2 && !w.seat) { openCamp(w, o, true); earn(w, o, 'dread', 6); } gainXp(w, o, Math.round(foe.xp * (echo ? 0.6 : 1)));
      // The first time gives its treasure. After that it is luck.
      const key = uniqueFor(kind), has = [...o.bag, ...Object.values(o.gear)].some((i) => i?.unique === kind);
      // A shadow only carries what the real one has already lost.
      if (key && !has && (!echo || nextRandom(w) < 0.5) && (!a.deep || w.slain[kind] !== undefined)) treasure(w, o, key, a);
      else loot(w, o, { slot: pick(w, ['weapon', 'helm', 'armour', 'charm'] as const), tier: foe.tier, rarity: 2 + (nextRandom(w) < 0.4 ? 1 : 0) }, a);
    }
  } else {
    const elite = !!a.elite;
    p.coin += Math.round(foe.coin * (elite ? 4 : 1) * luckOf(p) * coinWith(w, p));
    if (elite) bondOver(w, p, 'elite');
    if (kind === 'hunter') { if (a.purse) { p.coin += a.purse; emit(w, 'toast', p, { slot: p.slot, text: a.hunts ? `The price on your head was ${a.purse} coin. It is yours now.` : `${a.name} had ${a.purse} coin put by for this.` }); } if (a.hunts || a.bounty !== undefined) earn(w, p, 'dread', a.purse ? 5 : 1); }
    if (kind === 'wolf' || kind === 'boar' || kind === 'frostwolf') grant(p, 1);
    else if (kind === 'dire') grant(p, 2);
    else if (kind === 'bandit' || kind === 'archer') { if (w.chapter >= 2 && nextRandom(w) < 0.45) { p.mats.iron += 1; emit(w, 'gather', a, { slot: p.slot, n: 1, text: '+1 iron' }); } }
    else if (kind === 'hollow') grant(p, 1);
    else if (nextRandom(w) < 0.65) grant(p, elite ? 4 : 1);
    // Friends learn from each other's fights.
    for (const o of w.players) if (o === p || dist(o, a) < 45) gainXp(w, o, foe.xp * (elite ? 4 : 1));
    const leech = count(p, 'leech');
    if (leech && p.downT <= 0) p.hp = Math.min(p.max, p.hp + p.max * 0.02 * leech);
    if (count(p, 'harvest')) { p.shield = Math.min(p.max * 0.4, Math.max(0, p.shield) + p.max * 0.08); p.shieldT = WARD_TIME; }
    if (count(p, 'pyre')) w.zones.push({ x: a.x, z: a.z, r: 3.2, t: 0, dur: 0.25, damage: 0.45, kind: 'bolt', fx: a.x, fz: a.z, side: 'village', by: playerKey(p) });
    // Now and then they were carrying something.
    if (elite || nextRandom(w) < 0.06 * luckOf(p)) loot(w, p, { slot: pick(w, ['weapon', 'weapon', 'helm', 'armour', 'charm'] as const), tier: foe.tier, rarity: elite ? Math.max(2, rarityRoll(w, 0.6)) : rarityRoll(w) }, a);
  }
  // What came out of the door has nothing to do with the notices on the board.
  if (!a.deep) bountyKill(w, a, kind, p);
  emit(w, 'coin', a, { slot: p.slot });
  w.rev++;
}

/** The nearest thing a player would want to hit. */
function foeNear(w: World, p: Player, r: number) {
  let best: Actor | undefined, bd = r;
  for (const a of w.actors) { if (!hostileToPlayer(a, p)) continue; const d = dist(a, p) - (isBoss(a.kind) ? 0.9 : 0); if (d < bd) { bd = d; best = a; } }
  return best;
}
/** Who a swing or a skill is for: the one you picked out if it is near enough, else the nearest. */
export function targetOf(w: World, p: Player, r: number): Actor | undefined {
  if (p.focus) {
    const a = byId(w, p.focus);
    if (a && hostileToPlayer(a, p) && dist(a, p) < r + (isBoss(a.kind) ? 0.9 : 0)) return a;
  }
  return foeNear(w, p, r);
}

/** Who to mark on screen: the one you picked, even before it is in reach, unless another is on top of you. */
export function markOf(w: World, p: Player): Actor | undefined {
  const near = targetOf(w, p, 11), picked = p.focus ? byId(w, p.focus) : undefined;
  if (!picked || !hostileToPlayer(picked, p) || dist(picked, p) > 30) return near;
  return near && near !== picked && dist(near, p) < 3.5 && dist(picked, p) > 11 ? near : picked;
}

/** One blow from a hero, with the chance of a telling one. */
export function blow(w: World, p: Player, a: Actor, scale: number, sure = false) {
  const crit = nextRandom(w) < critOf(p) || sure;
  const fit = (1 + (isBoss(a.kind) || a.elite ? 0.1 * count(p, 'hunter') : 0)) * (1 + (a.hp < a.max * 0.3 ? 0.25 * count(p, 'finisher') : 0))
    * (count(p, 'reaper') ? 1 + 0.6 * (1 - p.hp / p.max) : 1) * (count(p, 'renown') ? 1 + 0.04 * (rankOf(p, 'trust') + rankOf(p, 'dread')) : 1);
  let damage = Math.max(1, Math.round(damageOf(p, w) * scale * fit * (crit ? 1.8 : 1) * (p.weakT > 0 ? 0.6 : 1) * range(w, 0.92, 1.08)));
  if (count(p, 'feared') && !isBoss(a.kind) && !a.elite && a.hp - damage < a.max * 0.2) damage = Math.max(damage, Math.ceil(a.hp));
  const dealt = Math.min(damage, Math.max(0, a.hp)), leech = leechOf(p);
  if (leech && p.downT <= 0) p.hp = Math.min(p.max, p.hp + dealt * leech);
  if (crit && count(p, 'wildfire')) { a.fireT = 3; a.fireD = Math.max(a.fireD ?? 0, damage * 0.15); a.fireBy = playerKey(p); }
  hurtActor(w, a, damage, playerKey(p), crit);
}

/** One stroke of the weapon, on whatever is in front of it. */
function strike(w: World, m: GameMap, p: Player) {
  const third = p.chain === 2;
  if (third && p.edge >= ART_FULL && foeNear(w, p, 10)) { art(w, m, p); return; }
  // The blow after a perfect dodge always tells.
  const answer = p.riposteT > 0, bold = answer && count(p, 'answer') > 0;
  const hand = weaponOf(p), cleave = count(p, 'cleave'), spin = bold || (third && count(p, 'spin') > 0), reach = hand.reach + 0.45 * cleave;
  const within = (t: Point, extra = 0) => {
    const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), turn = Math.atan2(dx, dz) - p.facing;
    return d <= reach + extra && (spin || d <= 0.9 + extra || Math.cos(turn) >= hand.arc - 0.2 * cleave);
  };
  let struck = 0;
  for (const a of w.actors) {
    if (!hostileToPlayer(a, p) || !within(a, isBoss(a.kind) ? 0.9 : 0)) continue;
    struck++;
    // Bosses and the very heavy are too solid to shove or stagger.
    if (!isBoss(a.kind) && !(FOES[a.kind].slams && p.gear.weapon?.type !== 'hammer')) {
      const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (third) move(m, a, (dx / d) * hand.shove, (dz / d) * hand.shove);
      if (a.state !== 'charge') { a.state = 'recover'; a.t = p.gear.weapon?.type === 'hammer' ? 0.6 : 0.3; a.act = undefined; }
    }
    blow(w, p, a, (third ? 1.7 : 1) * (bold ? 2 : 1), answer);
  }
  if (struck) {
    p.riposteT = 0; fill(p, 4 * weaponOf(p).time + 2 * Math.min(3, struck));
    if (count(p, 'tempo')) p.cds = p.cds.map((t) => Math.max(0, t - 0.3));
  }
  const node = w.nodes.find((n) => nodeOpen(w, n) && within(n));
  if (node) strikeNode(w, p, node);
  const burn = third ? count(p, 'burn') : 0;
  if (burn) {
    emit(w, 'slam', p, { slot: p.slot, n: 3.6 });
    for (const a of w.actors) if (hostileToPlayer(a, p) && dist(a, p) < 3.6) blow(w, p, a, 0.3 * burn);
  }
}

/* ───────────── skills ───────────── */

/** How much harder skills hit for those who have worked at it. */
const channelOf = (p: Player) => 1 + 0.15 * count(p, 'channel');
function useSkill(w: World, p: Player, i: number) {
  const skill = SKILLS[i];
  if (!skill || p.level < skill.level || p.cds[i] > 0 || p.downT > 0) return;
  if (skill.id === 'bolt') {
    const t = targetOf(w, p, 18);
    if (!t) return;
    p.facing = Math.atan2(t.x - p.x, t.z - p.z);
    // It flies, then bursts where it was aimed.
    w.zones.push({ x: t.x, z: t.z, r: 2.6, t: 0, dur: Math.min(0.45, dist(p, t) / 36 + 0.08), damage: 1, kind: 'bolt', fx: p.x, fz: p.z, side: 'village', by: playerKey(p) });
  } else if (skill.id === 'leap') {
    const t = targetOf(w, p, 14);
    if (t) p.facing = Math.atan2(t.x - p.x, t.z - p.z);
    p.leapT = 0.3; p.atkT = 0; p.dodgeT = 0;
    const far = t ? Math.min(9, Math.max(0, dist(p, t) - 1.6)) : 8;
    p.dx = Math.sin(p.facing) * (far / 0.3); p.dz = Math.cos(p.facing) * (far / 0.3);
  } else if (skill.id === 'whirl') {
    emit(w, 'slam', p, { slot: p.slot, n: 4.6 });
    for (const a of w.actors) if (hostileToPlayer(a, p) && dist(a, p) < 4.6 + (isBoss(a.kind) ? 0.9 : 0)) { blow(w, p, a, 1.3 * channelOf(p)); blow(w, p, a, 1.3 * channelOf(p)); }
    p.hp = Math.min(p.max, p.hp + p.max * 0.15);
  } else if (skill.id === 'ward') {
    for (const o of w.players) if (o.downT <= 0 && dist(o, p) < 8) { o.shield = Math.max(o.shield, Math.round(o.max * wardOf(p))); o.shieldT = WARD_TIME; }
    emit(w, 'ward', p, { slot: p.slot, n: 3 });
  } else {
    const t = targetOf(w, p, 18);
    if (!t) return;
    p.facing = Math.atan2(t.x - p.x, t.z - p.z);
    w.zones.push({ x: t.x, z: t.z, r: 5.5, t: 0, dur: 0.8, damage: 1, kind: 'dawn', fx: p.x, fz: p.z, side: 'village', by: playerKey(p) });
  }
  p.cds[i] = count(p, 'encore') && nextRandom(w) < 1 / 3 ? 0.4 : skill.cd * skillHaste(p) * (w.built.includes('rods') ? 0.9 : 1);
  emit(w, 'skill', p, { slot: p.slot, id: skill.id });
}
/** The leap comes down. */
function land(w: World, p: Player) {
  emit(w, 'slam', p, { slot: p.slot, n: 3.8 });
  for (const a of w.actors) if (hostileToPlayer(a, p) && dist(a, p) < 3.8 + (isBoss(a.kind) ? 0.9 : 0)) {
    if (!isBoss(a.kind)) { a.state = 'recover'; a.t = 0.8; a.act = undefined; }
    blow(w, p, a, 1.9 * channelOf(p));
  }
}

/* ───────────── the Use button ───────────── */

export type Use = { kind: 'revive' | 'free' | 'take' | 'give' | 'pack' | 'home' | 'talk' | 'item' | 'forge' | 'hearth' | 'board' | 'chest' | 'lamp' | 'door'; label: string; id: string };

export function useTarget(w: World, p: Player): Use | null {
  if (p.downT > 0) return null;
  const m = makeMap(w.seed);
  const friend = w.players.find((o) => o !== p && o.downT > 0 && dist(o, p) < 2.6);
  if (friend) return { kind: 'revive', label: `Hold to revive ${friend.name}`, id: String(friend.slot) };
  const fallen = w.actors.find((a) => a.downT && !a.dead && dist(a, p) < LIFT);
  if (fallen) return { kind: 'revive', label: `Hold to help ${fallen.name} up`, id: fallen.id };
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
  const chest = m.chests.findIndex((c, i) => dist(c, p) < 2.4 && chestShut(w, i));
  if (chest >= 0) return { kind: 'chest', label: 'Open the chest', id: String(chest) };
  const lamp = m.lamps.findIndex((l, i) => dist(l, p) < 2.6 && !w.lit.includes(i));
  if (lamp >= 0) return { kind: 'lamp', label: 'Light the old lamp', id: String(lamp) };
  let best: Actor | undefined, bd = 3.2;
  for (const a of w.actors) {
    if (a.dead || a.downT || (a.with && a.part !== 'ward') || a.state === 'held' || a.kind !== 'villager') continue;
    if (a.side !== 'village' && !atPeace(a, p) && (a.rel[playerKey(p)] ?? 0) < 25) continue;
    const d = dist(a, p); if (d < bd) { bd = d; best = a; }
  }
  // Stand by the anvil or the fire and that is what you get, unless someone is right in front of you.
  if (!best || bd > 1.8) {
    if (dist(m.places.smithy, p) < 3) return { kind: 'forge', label: 'Use the forge', id: '' };
    if (Math.hypot(p.x, p.z) < 2.8) return { kind: 'hearth', label: 'Village works and bounties', id: '' };
    const post = m.stations.find((s) => dist(s.at, p) < 2.8);
    if (w.chapter >= DEEP_FROM && !w.deep.now && dist(doorSpot(w), p) < 3.4) return { kind: 'door', label: 'Go below', id: String(deepest(w)) };
    if (campOpen(w) && dist(m.places.camp, p) < 3 && rankOf(p, 'dread') >= 2) return { kind: 'board', label: 'Jobs at the camp', id: 'camp' };
    if (post) return { kind: 'board', label: `Bounty board of ${post.land.station}`, id: post.land.key };
  }
  if (!best) {
    // Whoever walks with you is always at your elbow, so everything else comes first.
    const mate = companionOf(w, p);
    return mate && !mate.downT && dist(mate, p) < 3.2 ? { kind: 'talk', label: `Talk to ${mate.name}`, id: mate.id } : null;
  }
  if (best.side !== 'village' && !best.outlaw && (best.rel[playerKey(p)] ?? 0) >= 25) return { kind: 'home', label: `Ask ${best.name} to come home`, id: best.id };
  return best.provoked ? null : { kind: 'talk', label: `Talk to ${best.name} the ${best.job}`, id: best.id };
}

function use(w: World, p: Player, u: Use) {
  const q = w.quests.find((x) => String(x.id) === u.id);
  if (u.kind === 'free' && q) {
    const t = byId(w, q.target)!; t.state = 'idle'; t.say = 'Thank you!'; t.sayT = 8; t.tx = t.home.x; t.tz = t.home.z;
    completeQuest(w, q, p);
  } else if (u.kind === 'take' && q) { q.carrier = p.slot; emit(w, 'coin', p, { slot: p.slot }); emit(w, 'toast', p, { slot: p.slot, text: 'Found it. Take it back.' }); w.rev++; }
  else if (u.kind === 'give' && q) { delete q.carrier; completeQuest(w, q, p); }
  else if (u.kind === 'item') { w.stories[u.id].carrier = p.slot; emit(w, 'coin', p, { slot: p.slot }); emit(w, 'toast', p, { slot: p.slot, text: `Found it. Take it to ${byId(w, u.id)?.name}.` }); w.rev++; }
  else if (u.kind === 'chest') openChest(w, p, Number(u.id));
  else if (u.kind === 'lamp') lightLamp(w, p, Number(u.id));
  else if (u.kind === 'pack' && p.pack) {
    p.coin += p.pack.coin; for (const r of RES) p.mats[r] += p.pack.mats[r];
    p.pack = null; emit(w, 'coin', p, { slot: p.slot }); w.rev++;
  } else if (u.kind === 'home') {
    const a = byId(w, u.id); if (!a) return;
    a.side = 'village'; a.raid = false; earn(w, p, 'trust', 4); a.x = a.tx = p.x; a.z = a.tz = p.z; a.home = { x: p.x * 0.1, z: -5 }; a.post = { x: 3, z: -4 }; a.virtue = Math.min(100, a.virtue + 20);
    feel(a, playerKey(p), 20); remember(a, `${p.name} talked me into coming home.`);
    note(w, `${p.name} brought ${a.name} home from the bandits.`, 'good');
  }
}

/* ───────────── waystones ───────────── */

export function waystones(m: GameMap) {
  return [{ key: 'hearth', name: 'Emberwick', x: 0, z: 3.5 }, ...m.stations.map((s) => ({ key: s.land.key, name: s.land.station, x: s.at.x, z: s.at.z }))];
}
/** Whether a waystone will take you: not while something is after you. */
export const canTravel = (w: World, p: Player) => p.downT <= 0 && !minding(w, p) && !w.actors.some((a) => hostileToPlayer(a, p) && (!a.provoked || a.kind === 'hunter') && dist(a, p) < 14);
export function travel(w: World, p: Player, key: string) {
  const m = makeMap(w.seed), to = waystones(m).find((s) => s.key === key);
  if (!to || !w.ways.includes(key) || !canTravel(w, p)) return false;
  // Just beside the stone, toward home.
  const l = Math.hypot(to.x, to.z) || 1, back = key === 'hearth' ? 0 : 3;
  p.x = to.x - (to.x / l) * back + (p.slot - 1.5) * 0.8; p.z = to.z - (to.z / l) * back;
  p.invuln = 2; p.focus = ''; bring(w, p);
  emit(w, 'travel', p, { slot: p.slot, text: to.name });
  w.spawnT = 0; w.rev++;
  return true;
}
function wake(w: World, m: GameMap, p: Player) {
  for (const s of waystones(m)) {
    if (w.ways.includes(s.key) || dist(s, p) > 14) continue;
    w.ways.push(s.key); w.rev++;
    note(w, `${p.name} woke the waystone at ${s.name}.`, 'good');
    emit(w, 'way', p, { text: `Waystone woken: ${s.name}` });
    for (const q of w.players) gainXp(w, q, 60);
    fillBoard(w, true);
  }
}

/* ───────────── players ───────────── */

/** The part of a player's movement a guest can work out for itself, without waiting for the host. */
export function steer(w: World, p: Player, i: Input, dt: number) {
  const m = makeMap(w.seed);
  walkOn(m, p, i, dt);
  return atGate(w, p);
}
function walkOn(m: GameMap, p: Player, i: Input, dt: number) {
  const len = Math.hypot(i.mx, i.mz), k = len > 1 ? 1 / len : 1;
  if (p.downT > 0) { p.moving = false; return; }
  if (p.leapT > 0) { move(m, p, p.dx * dt, p.dz * dt); p.moving = true; return; }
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
  // You wake at the nearest stone you have woken.
  const at = waystones(makeMap(w.seed)).filter((s) => w.ways.includes(s.key)).sort((a, b) => dist(a, p) - dist(b, p))[0];
  p.x = at.x + (p.slot - 1.5) * 1.6; p.z = at.z; p.hp = p.max; p.weakT = 45; p.invuln = 3; p.downT = 0; p.focus = ''; bring(w, p, true);
  note(w, `${p.name} fell, and woke by the stone at ${at.name}.`, 'bad');
  emit(w, 'toast', p, { slot: p.slot, text: `You wake at ${at.name}, weakened. Your pack lies where you fell.` });
  // Alone, the world does not wait. With friends, their day is not skipped for your sake.
  if (w.players.length === 1) advanceTime(w, 0.5);
}

/** On the open road, with nothing about, you ride. Anything that needs your hands or your wits puts you back on your feet. */
function ride(w: World, m: GameMap, p: Player, i: Input) {
  if (!w.built.includes('stables')) return;
  const busy = p.atkT > 0 || p.dodgeT > 0 || p.leapT > 0 || p.hurtT > 0 || !!(i.buttons & (Btn.Attack | Btn.Dodge)) || !p.moving;
  const indoors = Math.hypot(p.x, p.z) < 30 || m.stations.some((s) => dist(s.at, p) < 13);
  p.riding = !busy && !indoors && !foeNear(w, p, p.riding ? 11 : 19);
}

function updatePlayer(w: World, m: GameMap, p: Player, i: Input) {
  const pressed = i.buttons & ~p.prev; p.prev = i.buttons;
  p.atkCd -= TICK; p.dodgeCd -= TICK; p.hurtT -= TICK; p.invuln -= TICK; p.weakT -= TICK; p.riposteT -= TICK; p.chainT -= TICK; p.dodgeT -= TICK; p.potionT -= TICK;
  if (p.shield > 0 && (p.shieldT -= TICK) <= 0) p.shield = 0;
  for (let k = 0; k < SKILLS.length; k++) p.cds[k] = Math.max(0, (p.cds[k] ?? 0) - TICK);
  if (p.downT > 0) {
    p.leapT = 0;
    const helper = w.players.find((o) => o !== p && o.downT <= 0 && o.prev & Btn.Use && dist(o, p) < 2.6);
    if (helper) { p.reviveT += TICK; if (p.reviveT >= 2) { p.downT = 0; p.hp = Math.round(p.max * 0.4); p.invuln = 2; emit(w, 'revive', p, { slot: p.slot, text: `${helper.name} got ${p.name} back up.` }); } return; }
    const mate = rescuer(w, p);
    if (mate && dist(mate, p) < 2.2) { p.reviveT += TICK; if (p.reviveT >= 2) { p.downT = 0; p.hp = Math.round(p.max * 0.4); p.invuln = 2; liftedBy(w, mate, p); emit(w, 'revive', p, { slot: p.slot, text: `${mate.name} got ${p.name} back up.` }); } return; }
    p.reviveT = 0;
    if ((p.downT -= TICK) <= 0) penalty(w, p);
    return;
  }
  if (pressed & Btn.Potion) drink(w, p);
  [Btn.Skill1, Btn.Skill2, Btn.Skill3, Btn.Skill4, Btn.Skill5].forEach((b, k) => { if (pressed & b) useSkill(w, p, k); });
  if (pressed & Btn.Dodge && p.dodgeCd <= 0 && p.leapT <= 0) {
    const l = Math.hypot(i.mx, i.mz);
    p.dx = l > 0.2 ? i.mx / l : Math.sin(p.facing); p.dz = l > 0.2 ? i.mz / l : Math.cos(p.facing);
    p.dodgeT = 0.28; p.dodgeCd = 0.75 * (1 - 0.25 * count(p, 'nimble')); p.invuln = Math.max(p.invuln, 0.36); p.atkT = 0;
    emit(w, 'dodge', p, { slot: p.slot });
    if (count(p, 'embers')) w.zones.push({ x: p.x, z: p.z, r: 3, t: 0, dur: 0.2, damage: 0.4, kind: 'bolt', fx: p.x, fz: p.z, side: 'village', by: playerKey(p) });
  }
  // Holding the button keeps swinging, which is kinder to thumbs.
  if (i.buttons & Btn.Attack && p.atkCd <= 0 && p.dodgeT <= 0 && p.leapT <= 0) {
    p.chain = p.chainT > 0 ? (p.chain + 1) % 3 : 0; p.chainT = 0.85 * Math.max(1, weaponOf(p).time);
    p.atkT = 0.3; p.atkCd = (p.chain === 2 ? 0.62 : 0.4) * swingTime(p); p.struck = false;
    // Face a foe if one is close, else the nearest thing this weapon can actually reach.
    let f: Point | undefined = targetOf(w, p, weaponOf(p).reach + 1.6), nd = weaponOf(p).reach;
    if (!f) for (const n of w.nodes) { const d = dist(n, p); if (d < nd && nodeOpen(w, n)) { nd = d; f = n; } }
    if (f) p.facing = Math.atan2(f.x - p.x, f.z - p.z);
    emit(w, 'swing', p, { slot: p.slot });
  }
  if (steer(w, p, i, TICK) && (w.opened['gate:' + p.name] ?? 0) <= w.time) {
    w.opened['gate:' + p.name] = w.time + 30 / DAY;
    emit(w, 'toast', p, { slot: p.slot, text: `The mountains will not let you by. The Pale Regent holds them shut, for now. (Chapter ${PASSES})` });
  }
  ride(w, m, p, i);
  if (p.leapT > 0) { if ((p.leapT -= TICK) <= 0) land(w, p); }
  if (p.atkT > 0) {
    p.atkT -= TICK;
    const lunge = targetOf(w, p, 4.6);
    if (lunge && dist(lunge, p) > weaponOf(p).reach - 1 && p.atkT > 0.18) move(m, p, Math.sin(p.facing) * 8 * TICK, Math.cos(p.facing) * 8 * TICK);
    if (!p.struck && p.atkT < 0.18) { p.struck = true; strike(w, m, p); }
  }
  // Out of danger you mend: slowly in the wild, quickly by a fire.
  if (p.hp < p.max && !foeNear(w, p, 18)) p.hp = Math.min(p.max, p.hp + p.max * (Math.hypot(p.x, p.z) < 8 || m.stations.some((s) => dist(s.at, p) < 9) ? 0.14 : 0.015 * mendWith(w, p)) * TICK);
  wake(w, m, p);
  const u = useTarget(w, p);
  if (pressed & Btn.Use && u && u.kind !== 'talk' && u.kind !== 'revive' && u.kind !== 'forge' && u.kind !== 'hearth' && u.kind !== 'board' && u.kind !== 'door') use(w, p, u);
}

/* ───────────── everyone else ───────────── */

function wander(w: World, m: GameMap, a: Actor, centre: Point, r: number, speed: number) {
  if (Math.hypot(a.tx - centre.x, a.tz - centre.z) > r + 0.5) { a.tx = centre.x + range(w, -r, r); a.tz = centre.z + range(w, -r, r); }
  if (Math.hypot(a.tx - a.x, a.tz - a.z) < 1) { a.state = 'idle'; if (nextRandom(w) < 0.008) { a.tx = centre.x + range(w, -r, r); a.tz = centre.z + range(w, -r, r); } return; }
  walk(m, a, { x: a.tx, z: a.tz }, speed);
  // Something solid in the way: try somewhere else.
  if (nextRandom(w) < 0.004) { a.tx = centre.x + range(w, -r, r); a.tz = centre.z + range(w, -r, r); }
}

const zone = (w: World, at: Point, r: number, dur: number, damage: number, a: Actor, kind: Zone['kind'] = 'slam') =>
  w.zones.push({ x: at.x, z: at.z, r, t: 0, dur, damage, kind, fx: a.x, fz: a.z, side: a.provoked && a.side === 'village' ? 'wild' : a.side, by: a.id });

/** `shape` is how its volleys fall, if not scattered, and `sky` that they fall from above. `fierce` ones quicken as they are hurt. */
interface Ways { help: MobKind[]; cry: string; slam?: number; charge?: boolean; volley?: number; shape?: Pattern; sky?: boolean; fierce?: boolean }
/** How each of the old things fights. */
const BOSS_WAYS: Record<BossKind, Ways> = {
  greyjaw: { help: ['wolf', 'wolf'], cry: 'Greyjaw howls for the pack!', charge: true },
  chief: { help: ['bandit', 'archer'], cry: 'The chief bellows for help!', charge: true, slam: 4.4 },
  king: { help: ['hollow', 'hollow'], cry: 'The dead rise at his word!', slam: 5.4, volley: 3 },
  broodmother: { help: ['spider', 'spider', 'spider'], cry: 'The nest empties!', charge: true, slam: 5, volley: 3 },
  miremother: { help: ['bogling', 'spitter'], cry: 'She calls her children out of the water!', slam: 6, volley: 4 },
  giant: { help: ['frostwolf', 'frostwolf'], cry: 'The Hoarfather whistles for his hounds!', charge: true, slam: 7, volley: 2 },
  drake: { help: ['imp', 'imp'], cry: 'Embers crawl out of the ground!', charge: true, slam: 6.5, volley: 5 },
  regent: { help: ['revenant', 'shade'], cry: 'The Regent calls his court!', charge: true, slam: 6.5, volley: 6 },
  hart: { help: ['stag', 'stag'], cry: 'The Hart King stamps, and the herd answers!', charge: true, slam: 6.5, volley: 9, shape: 'line', fierce: true },
  wreckback: { help: ['drowned', 'drowned', 'siren'], cry: 'The crews climb down off his back!', slam: 8, volley: 10, shape: 'ring', fierce: true },
  roc: { help: ['harpy', 'harpy', 'harpy'], cry: 'Skarnhild screams for her brood!', charge: true, slam: 6.5, volley: 7, sky: true, fierce: true },
  colossus: { help: ['sentry', 'wasp', 'wasp'], cry: 'The Foreman sounds the shift whistle!', slam: 8, volley: 13, shape: 'cross', fierce: true },
  unlit: { help: ['voidling', 'voidling', 'seer'], cry: 'The dark comes apart, and every piece has teeth!', charge: true, slam: 7.5, volley: 8, sky: true, fierce: true },
};

/** Bosses keep to their ground, warn you of the big blows, and call for help when hurt. */
function updateBoss(w: World, m: GameMap, a: Actor, company: Actor[]) {
  const foe = FOES[a.kind], ways = BOSS_WAYS[a.kind as BossKind];
  const hard = a.might ?? (a.max > foe.hp * 1.2 ? Math.sqrt(a.max / foe.hp) : 1);
  // The worse it is going for one of the far ones, the less it waits between.
  const pause = (ways.fierce ? 1 - 0.18 * (a.called ?? 0) : 1) * (1 - 0.35 * steep(a.lvl ?? foe.level));
  let target: Point | undefined, td = foe.sight;
  for (const p of w.players) { if (p.downT > 0 || dist(p, a.home) > 30) continue; const d = dist(p, a); if (d < td) { td = d; target = p; } }
  // With a guard beside you, it is the guard it looks at.
  if (target) for (const o of company) { const d = dist(o, a); if (enemies(w, a, o) && d < foe.sight && d + pull(o) < td) { td = d; target = o; } }
  if (!target) for (const o of company) { const d = dist(o, a); if (enemies(w, a, o) && dist(o, a.home) < 30 && d < td) { td = d; target = o; } }
  if (!target) {
    // Run and it goes back to its ground and licks its wounds.
    if (dist(a, a.home) > 2) walk(m, a, a.home, foe.speed); else a.state = 'idle';
    a.hp = Math.min(a.max, a.hp + a.max * 0.04 * TICK); if (a.hp >= a.max) a.called = 0;
    return;
  }
  const want = a.hp < a.max * 0.33 ? 2 : a.hp < a.max * 0.66 ? 1 : 0;
  if (want > (a.called ?? 0)) {
    a.called = want;
    for (const k of ways.help) {
      const o = spawn(w, k, a, 5); o.angry = 30;
      if (a.lvl) grow(o, a.lvl, 0.6);
      if (a.deep) o.deep = true;
    }
    emit(w, 'boss', a, { text: ways.cry });
  }
  const swing = () => { a.state = 'windup'; a.act = 'swing'; a.t = foe.windup; a.facing = Math.atan2(target!.x - a.x, target!.z - a.z); };
  if (td < foe.reach && a.kind === 'greyjaw') return swing();
  if ((a.cd ?? 0) <= 0) {
    a.facing = Math.atan2(target.x - a.x, target.z - a.z);
    const volley = () => {
      a.act = 'volley'; a.state = 'windup'; a.t = 1; a.cd = 4 * pause;
      for (const p of w.players) if (p.downT <= 0 && dist(p, a) < 22) {
        const from = Math.atan2(p.x - a.x, p.z - a.z);
        for (const q of marks(w, ways.shape ?? 'scatter', p, ways.volley! + (ways.shape ? 0 : 1), from)) zone(w, q, 2.3, 1.2 + q.wait, foe.damage * 0.95 * hard, a, ways.sky ? 'sky' : 'slam');
      }
    };
    // Charge: it marks where it is going, then goes there.
    if (ways.charge && td > 5 && td < 16 && (!ways.volley || nextRandom(w) < 0.55)) {
      a.act = 'charge'; a.state = 'windup'; a.t = 0.8; a.cd = 4.5 * pause;
      a.tx = a.x + (target.x - a.x) * 1.3; a.tz = a.z + (target.z - a.z) * 1.3;
      zone(w, target, 1.8, 1, 0, a);
      return;
    }
    if (ways.slam && td < ways.slam + 0.6 && (!ways.volley || nextRandom(w) < 0.7)) {
      a.act = 'slam'; a.state = 'windup'; a.t = 1.1; a.cd = 4.5 * pause;
      zone(w, a, ways.slam, 1.1, foe.damage * 1.45 * hard, a);
      return;
    }
    if (ways.volley) return volley();
  }
  if (td < foe.reach) swing();
  else walk(m, a, target, foe.speed);
}

function updateActor(w: World, m: GameMap, a: Actor, company: Actor[]) {
  if (a.dead) { a.deadT += TICK; return; }
  a.hurtT -= TICK; a.sayT -= TICK; a.cd = (a.cd ?? 0) - TICK; if (a.crackT) a.crackT = Math.max(0, a.crackT - TICK); if (a.angry) a.angry = Math.max(0, a.angry - TICK);
  if (a.sayT <= 0) a.say = '';
  if (a.state === 'held') return;
  if (a.part && playPart(w, m, a)) return;
  if (a.with) { updateWalker(w, m, a); return; }
  const foe = FOES[a.kind];
  if (a.land !== undefined) { wander(w, m, a, a.home, 1.2, 1.4); return; }
  if (a.raid) {
    // The works the players have raised wear raiders down.
    const burn = (w.built.includes('palisade') && Math.hypot(a.x, a.z) < 44 ? 1.5 : 0) + (w.built.includes('brazier') && Math.hypot(a.x, a.z) < 34 ? 5 : 0);
    if (burn) { a.hp -= burn * sturdy(w) * TICK; if (a.hp <= 0) { a.hp = 0.01; hurtActor(w, a, 1, ''); return; } }
  }
  if (a.fireT) {
    const was = a.fireT; a.fireT = Math.max(0, was - TICK);
    if (Math.floor(was * 2) !== Math.floor(a.fireT * 2)) { hurtActor(w, a, Math.max(1, Math.round(a.fireD! / 2)), a.fireBy!); if (a.dead) return; }
    if (!a.fireT) a.fireD = 0;
  }
  const power = mightOf(a), speed = foe.speed * (a.deep && w.deep.twist === 'swift' ? 1.3 : 1);
  if (a.state === 'charge') {
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    if (d > 0.3) move(m, a, (dx / d) * 16 * TICK, (dz / d) * 16 * TICK, 0.8);
    for (const p of w.players) if (dist(p, a) < 2) hurtPlayer(w, p, foe.damage * 1.3 * power);
    for (const o of company) if (dist(o, a) < 2 && enemies(w, a, o)) { hurtActor(w, o, foe.damage * 1.3 * power, a.id); knock(m, o, a); }
    if ((a.t -= TICK) <= 0 || d <= 0.3) { a.state = 'recover'; a.t = 1.2; }
    return;
  }
  if (a.state === 'windup') {
    if ((a.t -= TICK) > 0) return;
    const act = a.act; a.act = undefined;
    if (act === 'charge') { a.state = 'charge'; a.t = 0.7; return; }
    if (act === 'slam' || act === 'volley') { a.state = 'recover'; a.t = 1 - 0.4 * steep(a.lvl ?? foe.level); return; }
    if (!foe.ranged) {
      const reach = foe.reach + 0.5;
      const damage = foe.damage * power * (a.job === 'guard' ? wardenOf(w) * (w.built.includes('yard') ? 1.4 : 1) : 1);
      // They know how to hurt a wolf. Hurting a neighbour, even you, they do by halves.
      const cuff = (p: Player) => (a.kind === 'villager' ? p.max * (a.job === 'guard' ? 0.12 : 0.09) : damage);
      let hit = false;
      // A guard steps in front of you.
      const shield = company.find((o) => pull(o) < 0 && dist(o, a) < reach && enemies(w, a, o));
      if (shield) { hurtActor(w, shield, damage, a.id); hit = true; }
      for (const p of w.players) if (!hit && (a.side !== 'village' || a.provoked) && p.downT <= 0 && dist(p, a) < reach) { hurtPlayer(w, p, cuff(p)); hit = true; }
      // Just out of the way still counts as out of the way.
      for (const p of w.players) if (!hit && slipping(p) && hostileToPlayer(a, p) && dist(p, a) < reach + 1.8) slipped(w, p);
      if (!hit) { const t = w.actors.find((o) => dist(o, a) < reach && enemies(w, a, o)); if (t) hurtActor(w, t, damage, a.id); }
    }
    a.state = 'recover'; a.t = foe.ranged ? 1.5 : isBoss(a.kind) ? 0.9 : 0.75;
    return;
  }
  if (a.state === 'recover') { if ((a.t -= TICK) <= 0) a.state = 'idle'; return; }
  if (isBoss(a.kind)) { updateBoss(w, m, a, company); return; }

  const goal = w.wave ? m.places.hearth : m.places.farm;
  const slowed = a.raid && w.built.includes('palisade') && dist(a, goal) < 20 ? 0.6 : 1;
  if (fights(a)) {
    let target: Point | undefined, td = a.deep ? 60 : a.raid ? 8 : a.angry ? Math.max(foe.sight, 24) : foe.sight;
    let person = false;
    if (a.side !== 'village' || a.provoked) for (const p of w.players) { if (p.downT > 0 || p.invuln > 1.5 || !hostileToPlayer(a, p)) continue; const d = dist(p, a); if (d < td) { td = d; target = p; person = true; } }
    // Guards only chase so far from where they stand. Far monsters have no villagers to look for.
    if (!a.deep && (a.side === 'village' || a.raid || Math.hypot(a.x, a.z) < 110)) for (const o of w.actors) { if (o.with || !enemies(w, a, o) || (a.kind === 'villager' && dist(o, a.post) > 24)) continue; const d = dist(o, a); if (d < td) { td = d; target = o; person = false; } }
    let near = td;
    for (const o of company) { const d = dist(o, a); if (d + pull(o) < near && d < Math.max(foe.sight, a.angry ? 24 : 0) && enemies(w, a, o)) { near = d + pull(o); td = d; target = o; person = true; } }
    // A waystone turns monsters away.
    if (target && person && !a.raid && a.part !== 'siege' && m.stations.some((s) => dist(s.at, target!) < WARD)) target = undefined;
    if (target) {
      const chargeable = foe.charges && (a.cd ?? 0) <= 0 && td > 5 && td < 11;
      if (chargeable) {
        a.act = 'charge'; a.state = 'windup'; a.t = 0.7; a.cd = 6; a.facing = Math.atan2(target.x - a.x, target.z - a.z);
        a.tx = a.x + (target.x - a.x) * 1.25; a.tz = a.z + (target.z - a.z) * 1.25;
        zone(w, target, 1.2, 0.85, 0, a);
      } else if (td < foe.reach) {
        a.state = 'windup'; a.act = 'swing'; a.t = foe.windup; a.facing = Math.atan2(target.x - a.x, target.z - a.z);
        // Something thrown is aimed where you are standing now.
        if (foe.ranged) zone(w, target, a.kind === 'archer' ? 1.1 : 1.6, 0.95, foe.damage * power, a, 'arrow');
        else if (foe.slams && (a.cd ?? 0) <= 0) { a.act = 'slam'; a.t = 1; a.cd = 5; zone(w, a, foe.reach + 0.6, 1, foe.damage * 1.4 * power, a); }
      } else walk(m, a, target, speed * slowed);
      return;
    }
  } else {
    // Ordinary folk run from trouble.
    let threat: Point | undefined, td = 8;
    for (const o of w.actors) { if (o.side === a.side || !enemies(w, a, o)) continue; const d = dist(o, a); if (d < td) { td = d; threat = o; } }
    if (a.provoked) for (const p of w.players) { const d = dist(p, a); if (d < td) { td = d; threat = p; } }
    if (threat) { const dx = a.x - threat.x, dz = a.z - threat.z, d = Math.hypot(dx, dz) || 1; walk(m, a, { x: a.x + (dx / d) * 6 + (a.home.x - a.x) * 0.2, z: a.z + (dz / d) * 6 + (a.home.z - a.z) * 0.2 }, 4.2); return; }
  }

  if (a.hunts) {
    // They were paid to find one person, and they can count.
    const prey = w.players.find((p) => playerKey(p) === a.hunts);
    if (prey && dist(prey, a) < 70) walk(m, a, prey, speed * 0.8); else wander(w, m, a, a.home, 5, 2);
    return;
  }
  if (a.raid) {
    if (dist(a, goal) < 9) { wander(w, m, a, goal, 6, 1.8); w.village.food = Math.max(0, w.village.food - 0.08 * TICK); } else walk(m, a, goal, 3.6 * slowed);
  } else if (a.side === 'village' && a.kind === 'villager') {
    const h = hour(w);
    if (a.job === 'guard') wander(w, m, a, isNight(w) ? { x: m.places.farm.x * 0.6 + a.post.x * 0.4, z: m.places.farm.z * 0.6 + a.post.z * 0.4 } : a.post, 5, 2.4);
    else if (h < 0.5) wander(w, m, a, a.post, a.job === 'smith' || a.job === 'healer' ? 1.5 : 4, 2.2);
    else if (h < 0.68) wander(w, m, a, { x: a.home.x * 0.2, z: a.home.z * 0.2 }, 3.5, 2);
    else wander(w, m, a, a.home, 1.2, 2.4);
  } else if (a.kind !== 'villager' && a.pack !== undefined) {
    wander(w, m, a, a.home, 4, 1.8);
  } else {
    const wild = a.kind === 'wolf' || a.kind === 'dire';
    wander(w, m, a, wild && !isNight(w) ? a.home : wild ? { x: a.home.x * 0.85, z: a.home.z * 0.85 } : a.home, wild ? 9 : a.crew ? 1.5 : 6, wild ? 2.6 : 1.6);
    // At the camp they know who you are.
    if (a.kind === 'bandit' && !a.say && nextRandom(w) < 0.003 && w.players.some((p) => dist(p, a) < 7 && atPeace(a, p))) { a.say = pick(w, ['Boss.', 'Evening, boss.', 'Did not see you. Never saw you.', 'We kept your chair warm.', 'All quiet. Suspiciously quiet.']); a.sayT = 4; }
  }
}

/* ───────────── the world fills back up ───────────── */

const nearAnyone = (w: World, at: Point, r: number) => w.players.some((p) => dist(p, at) < r);

/** Keep each hunting ground stocked, but never pop anything in under someone's nose. */
function restock(w: World, m: GameMap) {
  const deep = { x: m.places.forest.x * 1.22, z: m.places.forest.z * 1.22 };
  const rows: [Kind, Point, number, number][] = [
    ['wolf', m.places.forest, isNight(w) ? 7 : 5, 11], ['bandit', m.places.camp, 4, 6],
    ['dire', deep, w.chapter >= 2 ? 3 : 0, 8], ['archer', m.places.quarry, w.chapter >= 2 ? 3 : 0, 9],
    ['hollow', m.places.ruins, w.chapter >= 3 && !w.deep.now ? 6 : 0, 10],
  ];
  for (const [kind, at, want, jitter] of rows) {
    if (w.actors.filter((a) => a.kind === kind && !a.dead && !a.persona && !a.raid && a.pack === undefined).length >= want) continue;
    // Somewhere in the hunting ground that is out of sight, even if you are standing in the middle of it.
    for (let tries = 0; tries < 8; tries++) {
      const spot = { x: at.x + range(w, -jitter, jitter) * 2, z: at.z + range(w, -jitter, jitter) * 2 };
      if (isWater(m, spot.x, spot.z) || Math.hypot(spot.x, spot.z) > 90 || Math.hypot(spot.x, spot.z) < 34 || nearAnyone(w, spot, 17)) continue;
      spawn(w, kind, spot); break;
    }
  }
}
/** The bands out in the lands: there when someone is coming, gone when nobody is near. */
function stockCamps(w: World, m: GameMap) {
  const bands = new Map<number, Actor[]>();
  for (const a of w.actors) if (a.pack !== undefined && a.pack >= 0 && !a.dead && !a.deep) bands.set(a.pack, [...(bands.get(a.pack) ?? []), a]);
  // Put away the ones far from everyone, a whole band at a time.
  const gone = [...bands.values()].filter((band) => !band.some((a) => nearAnyone(w, a, 100) || nearAnyone(w, a.home, 100))).flat();
  if (gone.length) {
    w.actors = w.actors.filter((a) => !gone.includes(a)); w.rev++;
    // A band that was only walked past was never cleared, so its camp has nothing to rest from.
    for (const a of gone) delete w.camps[a.pack!];
  }
  const sought = hunted(w);
  for (const camp of m.camps) {
    if (!campReady(w, camp, sought) || !nearAnyone(w, camp, 72) || nearAnyone(w, camp, CAMP_CLEAR)) continue;
    // A rested camp makes up its numbers, whoever of the last band is still about.
    const left = w.actors.filter((a) => a.pack === camp.id && !a.dead).map((a) => a.kind);
    const gap = camp.kinds.filter((k) => { const i = left.indexOf(k); if (i >= 0) left.splice(i, 1); return i < 0; });
    if (!gap.length) continue;
    const lead = nextRandom(w) < 0.14;
    gap.forEach((kind, i) => {
      const a = spawn(w, kind, camp, 4.5);
      a.pack = camp.id;
      if (lead && i === 0) { a.elite = true; a.max = a.hp = a.max * 3; a.name = `Grim ${a.name.toLowerCase()}`; }
    });
    // It stays empty a while once cleared.
    w.camps[camp.id] = w.time + CAMP_REST;
  }
  // Caravans roll when somebody means to rob them.
  for (const b of w.bounties) {
    if (!b.taken || b.kind !== 'raid' || !nearAnyone(w, b.spot!, 58) || w.actors.some((a) => a.bounty === b.id && !a.dead)) continue;
    const level = w.players.reduce((n, p) => Math.max(n, p.level), 3);
    for (let i = b.have; i < b.need; i++) {
      const a = grow(spawn(w, 'hunter', b.spot!, 3.5), level, 0.75);
      a.bounty = b.id; a.provoked = true; a.name = b.name!; a.pack = 1000 + b.id;
    }
  }
  // Named beasts wait where the board said they would.
  for (const b of w.bounties) {
    if (!b.taken || b.kind !== 'elite' || !nearAnyone(w, b.spot!, 60) || w.actors.some((a) => a.bounty === b.id)) continue;
    const a = spawn(w, b.foe!, b.spot!);
    a.bounty = b.id; a.elite = true; a.name = b.name!; a.max = a.hp = a.max * 5; a.pack = 1000 + b.id;
  }
}

function raise(w: World, boss: BossKind, echo: boolean) {
  const a = spawn(w, boss, bossSpot(w, boss));
  if (boss === 'chief') a.name = `Chief ${freshName(w, new Set(w.actors.map((x) => x.name)), 'm')}`;
  // What comes back comes back a match for whoever is waiting for it.
  if (echo) grow(a, Math.max(FOES[boss].level + 2, ...w.players.map((p) => p.level)), 1.3);
  // More swords, more beast.
  a.max = a.hp = Math.round(a.max * (1 + 0.6 * Math.max(0, w.players.length - 1)));
  if (echo) a.name = `Echo of ${a.name}`;
}
function bossWatch(w: World) {
  const s = currentStep(w);
  if (s?.k === 'boss' && !w.actors.some((a) => a.kind === s.boss && !a.deep)) raise(w, s.boss, false);
  // Old things do not stay down. Two days on, an echo stands where each one fell, for those who want another go.
  for (const [boss, when] of Object.entries(w.slain) as [BossKind, number][]) {
    if (w.time - when < 2 || (s?.k === 'boss' && s.boss === boss) || w.actors.some((a) => a.kind === boss && !a.deep) || (boss === 'king' && w.deep.now)) continue;
    // It lets you by the first time you go looking for the pass behind it.
    if (s?.k === 'reach' && LANDS[s.land].far && LANDS[s.land - RING.length].boss === boss) continue;
    if (nearAnyone(w, bossSpot(w, boss), 60) && !nearAnyone(w, bossSpot(w, boss), 22)) raise(w, boss, true);
  }
}

/* ───────────── the long night ───────────── */

export const NIGHTS: Kind[][][] = [
  [['hollow', 'hollow', 'hollow', 'dire'], ['hollow', 'hollow', 'archer', 'archer', 'hollow'], ['hollow', 'hollow', 'hollow', 'hollow', 'dire', 'dire']],
  [['revenant', 'hollow', 'hollow', 'hollow', 'hollow'], ['revenant', 'revenant', 'shade', 'hollow', 'hollow'], ['revenant', 'revenant', 'revenant', 'shade', 'shade', 'hollow', 'hollow']],
  [['voidling', 'voidling', 'shade', 'revenant'], ['voidling', 'voidling', 'voidling', 'seer', 'seer'], ['titan', 'voidling', 'voidling', 'seer', 'revenant', 'revenant']],
];
export const WAVES = NIGHTS[0];
const nightOf = (w: World) => { const s = currentStep(w); return s?.k === 'bell' ? NIGHTS[s.night] : NIGHTS[0]; };

function sendWave(w: World) {
  const r = makeMap(w.seed).places.ruins, l = Math.hypot(r.x, r.z), from = { x: (r.x / l) * 40, z: (r.z / l) * 40 };
  const night = nightOf(w), kinds = [...night[w.wave - 1]];
  for (let i = 1; i < w.players.length; i++) kinds.push('hollow', 'hollow');
  for (const k of kinds) spawn(w, k, from, 6).raid = true;
  emit(w, 'raid', from, { text: `The long night: wave ${w.wave} of ${night.length}` });
}

export function ringBell(w: World) {
  if (currentStep(w)?.k !== 'bell' || w.wave) return false;
  // Night falls at once.
  if (hour(w) < 0.72) { w.time = day(w) + 0.72; w.duskDay = day(w); }
  w.wave = 1; w.waveT = 4; w.toll = 0;
  // Anyone already on the road joins in.
  raidArrives(w);
  note(w, 'The bell rang, and the long night began.');
  sendWave(w);
  return true;
}

function longNight(w: World) {
  if (!w.wave || w.actors.some((a) => a.raid && !a.dead)) return;
  if ((w.waveT -= TICK) > 0) return;
  w.waveT = 4;
  if (w.wave < nightOf(w).length) { w.wave++; sendWave(w); return; }
  w.wave = 0;
  note(w, 'Emberwick saw the dawn.', 'good');
  if (currentStep(w)?.k === 'bell') nextStep(w);
}

/** Arrows landing, fire bursting and the ground giving way. */
function updateZones(w: World) {
  for (const z of w.zones) {
    z.t += TICK;
    if (z.t < z.dur || !z.damage) continue;
    emit(w, z.kind === 'arrow' ? 'arrow' : 'slam', z, { id: z.kind, n: z.r, fx: z.fx, fz: z.fz });
    if (z.kind === 'bolt' || z.kind === 'dawn') {
      const p = w.players.find((q) => playerKey(q) === z.by), hit = z.kind === 'dawn' ? 6 : 2.3;
      if (p) for (const a of w.actors) if (hostileToPlayer(a, p) && dist(a, z) < z.r + (isBoss(a.kind) ? 0.9 : 0)) blow(w, p, a, hit * z.damage * channelOf(p));
      // Morning is kind to those on the right side of it.
      if (z.kind === 'dawn') for (const o of w.players) if (o.downT <= 0 && dist(o, z) < z.r + 4) o.hp = Math.min(o.max, o.hp + o.max * 0.2);
      continue;
    }
    if (z.by === 'land') {
      // The land does not take sides.
      for (const p of w.players) if (dist(p, z) < z.r + 0.2) hurtPlayer(w, p, p.max * LAND_HARM, true);
      for (const a of w.actors) if (!a.dead && a.side !== 'village' && !isBoss(a.kind) && dist(a, z) < z.r) { a.hp = Math.max(1, a.hp - a.max * LAND_HARM_BEASTS); a.hurtT = 0.25; }
      continue;
    }
    if (z.side !== 'village') for (const p of w.players) if (dist(p, z) < z.r + (slipping(p) ? 1.2 : 0.3)) hurtPlayer(w, p, z.damage);
    for (const a of w.actors) if (!a.dead && a.state !== 'held' && a.land === undefined && (z.side === 'village' ? a.side !== 'village' && !a.with : a.side === 'village' || !!a.with) && dist(a, z) < z.r) hurtActor(w, a, z.damage, z.by);
  }
  w.zones = w.zones.filter((z) => z.t < z.dur);
}

function tower(w: World) {
  if (!w.built.includes('tower') || (w.towerT -= TICK) > 0) return;
  w.towerT = 1.5;
  const at = towerSpot(w);
  const a = w.actors.find((o) => !o.dead && o.raid && dist(o, at) < 30);
  if (a) w.zones.push({ x: a.x, z: a.z, r: 1.3, t: 0, dur: 0.4, damage: 18 * wardenOf(w) * sturdy(w), kind: 'arrow', fx: at.x, fz: at.z, side: 'village', by: 'tower' });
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
    const room = ['wreckback', 'roc', 'hart', 'colossus'].includes(a.kind) ? 2.7 : a.kind === 'greyjaw' || a.kind === 'broodmother' || a.kind === 'drake' ? 2.3 : a.kind === 'unlit' || a.kind === 'king' || a.kind === 'regent' || a.kind === 'giant' || a.kind === 'miremother' ? 1.8 : 1.5;
    for (const p of w.players) {
      const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz);
      if (p.downT <= 0 && p.leapT <= 0 && d < room) move(m, p, (dx / (d || 1)) * (room - d), (d ? dz / d : 1) * (room - d));
    }
  }
}

/** Move the clock on, with whatever nightfall or dawn that brings. */
export function advanceTime(w: World, days: number) {
  const before = w.time, after = before + days;
  for (let d = Math.floor(before); d <= Math.floor(after); d++) {
    const dusk = d + 0.68;
    if (dusk > before && dusk <= after && w.duskDay !== d) { w.time = dusk; w.duskDay = d; nightfall(w); }
    if (w.coming && w.coming.at <= after) { w.time = Math.max(before, w.coming.at); raidArrives(w); }
    if (d + 1 > before && d + 1 <= after) { w.time = d + 1; newDay(w); }
  }
  w.time = after;
}

/** Events pile up in `w.events` for whoever is showing the game to read and clear. */
export function step(w: World, inputs: Record<number, Input>) {
  if (w.events.length > 200) w.events.splice(0, w.events.length - 200);
  const m = makeMap(w.seed);
  advanceTime(w, TICK / DAY);
  // While the bell's night lasts, dawn waits.
  if (w.wave && hour(w) > 0.97) w.time = day(w) + 0.97;
  for (const p of w.players) updatePlayer(w, m, p, inputs[p.slot] ?? NO_INPUT);
  const company = walkers(w);
  for (const a of w.actors) updateActor(w, m, a, company);
  weather(w, m);
  updateZones(w);
  updateDeep(w);
  spread(w, m);
  shoulder(w, m);
  tower(w);
  longNight(w);
  regrow(w);
  progress(w);
  stage(w, m);
  bossWatch(w);
  if ((w.spawnT -= TICK) <= 0) {
    w.spawnT = 2;
    if ((w.opened.restock ?? 0) <= w.time) { w.opened.restock = w.time + 7 / DAY; restock(w, m); }
    stockCamps(w, m);
    resettle(w);
    tendPaths(w, m);
    for (const p of w.players) offer(w, p);
  }
  // Fallen beasts fade away. The named dead stay where they are.
  if (w.actors.some((a) => a.dead && a.deadT > 4 && !a.persona)) w.actors = w.actors.filter((a) => !(a.dead && a.deadT > 4 && !a.persona));
}

