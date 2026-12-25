/**
 * Those who walk with you. Anyone who thinks well enough of you will leave their work and come along: one at a
 * time, each good at something different, and all of them able to die out there.
 */
import { type GameMap, landAt } from './gen';
import { makeItem } from './items';
import { emit, feel, kill, note, playerKey, remember } from './life';
import { aidNeeded, praise, rankOf } from './paths';
import { nextRandom, pick, range } from './rng';
import { forgeTier, give, GRACE, taleOf } from './rpg';
import { ROAD, ROAD_BOSS, ROAD_JOB, ROAD_LANDS, ROAD_OUTLAW, type RoadTalk } from './road';
import { count, damageOf, speedOf } from './stats';
import { type Actor, type Affix, Btn, clamp, DAY, dist, isBoss, type Job, type Player, type Point, TICK, type World } from './types';
import { hostileToPlayer, hurtActor, move, walk } from './world';

/** How well someone has to think of you before they will come. About one favour. */
export const FRIENDLY = 20;
/** Seconds you have to reach someone who has gone down, and how long it takes to get them up. */
export const DOWN_TIME = 12, LIFT_TIME = 2;
/** Of a blow that would land on you, how much lands on them. They know when to duck. */
export const TOUGH = 0.42;
/** How near you have to be to get somebody up: as near as you would stand to talk to them. */
export const LIFT = 3.2;

export interface Gift { /** Shown when you ask them along. */ does: string; /** Their share of your health, and of your blows. */ hp: number; hits: number }
/** What each trade is good for on the road. */
export const GIFTS: Record<Job, Gift> = {
  guard: { does: 'draws blows away from you', hp: 1.4, hits: 0.6 },
  healer: { does: 'mends you when you are hurt', hp: 0.85, hits: 0.35 },
  smith: { does: 'cracks armour, so everything hits harder', hp: 1.05, hits: 0.6 },
  woodcutter: { does: 'swings wide and heavy', hp: 0.95, hits: 0.8 },
  farmer: { does: 'helps you heal faster between fights', hp: 0.95, hits: 0.5 },
  trader: { does: 'finds more coin on everything', hp: 0.8, hits: 0.4 },
};

const ownerOf = (w: World, a: Actor) => w.players.find((p) => playerKey(p) === a.with);
/** The one who walks with this player. */
export const companionOf = (w: World, p: Player) => { const key = playerKey(p); return w.actors.find((a) => a.with === key && !a.aid && !a.dead && a.part !== 'ward'); };
/** Everyone who is walking with someone just now, for the day or for a fight. */
export const walkers = (w: World) => w.actors.filter((a) => a.with !== undefined && !a.dead);
export const bondOf = (a: Actor, p: Player) => { const n = a.rel[playerKey(p)] ?? 0; return n >= 80 ? 3 : n >= 50 ? 2 : 1; };
const strengthOf = (a: Actor, p: Player) => [1, 1, 1.25, 1.5][bondOf(a, p)] * (!a.outlaw && rankOf(p, 'trust') >= 3 ? 1.25 : 1);
const has = (w: World, p: Player, job: Job) => { const a = companionOf(w, p); return !!a && a.job === job && !a.downT ? strengthOf(a, p) : 0; };
/** What a trader at your side makes of the coin you find, and a farmer of the time it takes you to mend. */
export const coinWith = (w: World, p: Player) => 1 + 0.25 * has(w, p, 'trader');
export const mendWith = (w: World, p: Player) => 1 + 3 * has(w, p, 'farmer');
/** Whether the one who walks with you could get you back on your feet right now. */
export function rescuer(w: World, p: Player) {
  const a = companionOf(w, p);
  return a && !a.downT && (a.saved === undefined || w.time - a.saved >= GRACE / DAY) ? a : undefined;
}

const voice = (a: Actor): RoadTalk => a.outlaw ? ROAD_OUTLAW : (a.story !== undefined && taleOf(a)?.land === undefined && ROAD[a.story]) || ROAD_JOB[a.job ?? 'farmer'];
export const speak = (a: Actor, text: string, t = 6) => { a.say = text; a.sayT = t; a.hushT = 50; };

/** Why someone will not come, or nothing if they will. */
export function notComing(w: World, p: Player, a: Actor): string {
  if (a.dead || a.kind !== 'villager' || a.state === 'held' || a.provoked || a.part) return 'Not now';
  if (a.land !== undefined) return 'Keeps the waystation';
  if (a.with && a.with !== playerKey(p)) return `Walks with ${a.with.slice(2)}`;
  // Outlaws follow whoever they are a little afraid of.
  if (a.outlaw) return rankOf(p, 'dread') >= 3 ? '' : 'Follows a captain, not a guest';
  return (a.rel[playerKey(p)] ?? 0) < FRIENDLY ? 'Do them a favour first' : '';
}
export function setOut(w: World, p: Player, a: Actor) {
  if (a.with || notComing(w, p, a)) return false;
  const before = companionOf(w, p);
  if (before) goHome(w, before);
  a.with = playerKey(p); a.base = a.max; a.hushT = 40; a.state = 'idle'; delete a.downT;
  suit(a, p); a.hp = a.max;
  speak(a, voice(a).join, 7); remember(a, `I set out with ${p.name}.`);
  note(w, `${a.name} the ${a.job} set out with ${p.name}.`);
  emit(w, 'toast', p, { slot: p.slot, text: `${a.name} walks with you: ${GIFTS[a.job!].does}.` });
  return true;
}
/** Back to their own door and their own work. */
export function goHome(w: World, a: Actor) {
  if (!a.with) return;
  // Somebody being seen down a road just stops where they are.
  if (a.part === 'ward') { delete a.with; delete a.downT; a.hp = Math.max(1, a.hp); a.state = 'idle'; return; }
  const share = clamp(a.hp / a.max, 0.2, 1);
  a.max = a.base ?? a.max; a.hp = Math.max(1, Math.round(a.max * share));
  delete a.with; delete a.aid; delete a.base; delete a.downT; delete a.reviveT; delete a.felled; delete a.hushT;
  a.state = 'idle'; a.act = undefined;
  // From far off they take the stones home. It is a long way to walk alone.
  if (dist(a, a.post) > 40) { a.x = a.post.x; a.z = a.post.z; }
  a.tx = a.x; a.tz = a.z; w.rev++;
}
/** They come through with you, or with whoever carried you both out. */
export function bring(w: World, p: Player, hurt = false) {
  const a = companionOf(w, p); if (!a) return;
  a.x = a.tx = p.x - Math.sin(p.facing) * 1.6; a.z = a.tz = p.z - Math.cos(p.facing) * 1.6; a.state = 'idle'; a.act = undefined;
  if (hurt) { delete a.downT; delete a.reviveT; a.hp = Math.max(a.hp, Math.round(a.max * 0.5)); }
}

/** They are always a share of what you are, so nobody you like is ever left behind by it. */
export function suit(a: Actor, p: Player) {
  const max = Math.round(p.max * GIFTS[a.job!].hp * strengthOf(a, p));
  if (max === a.max) return;
  a.hp = Math.min(max, (a.hp * max) / a.max); a.max = max;
}

/** Down, but not gone. Somebody has to get to them. */
export function goDown(w: World, a: Actor, by: string) {
  if (a.aid) { const slot = ownerOf(w, a)?.slot; a.hp = 1; goHome(w, a); emit(w, 'toast', a, { slot, text: `${a.name} is hurt, and heads home.` }); return; }
  a.hp = 0; a.downT = DOWN_TIME; a.reviveT = 0; a.felled = by; a.state = 'idle'; a.act = undefined; a.say = 'Help!'; a.sayT = DOWN_TIME;
  emit(w, 'down', a, { id: a.id, text: `${a.name} is down! Get to them and hold Use.` });
  w.rev++;
  // Nobody is left to come for you, either.
  const p = ownerOf(w, a);
  if (p && p.downT > 0 && w.players.length === 1) p.downT = Math.min(p.downT, 1.6);
}
function getUp(w: World, a: Actor, helper: Player) {
  delete a.downT; delete a.reviveT; delete a.felled;
  a.hp = Math.round(a.max * 0.5); feel(a, playerKey(helper), 12); remember(a, `${helper.name} came back for me when I was down.`);
  if (!a.outlaw) praise(w, helper, 3);
  speak(a, voice(a).saved, 7); emit(w, 'revive', a, { text: `${helper.name} got ${a.name} back up.` }); w.rev++;
}

const KEEPSAKES: Record<Job, Affix[]> = { guard: ['life', 'might'], healer: ['life', 'leech'], smith: ['might', 'life'], woodcutter: ['crit', 'might'], farmer: ['life', 'swift'], trader: ['luck', 'focus'] };
/** Too late. What they carried comes to you, and it has their name on it. */
function lose(w: World, a: Actor, p: Player) {
  const job = a.job!, by = a.felled ?? '', name = a.name;
  a.max = a.base ?? a.max; delete a.with; delete a.base; delete a.downT; delete a.reviveT; delete a.felled;
  kill(w, a, by);
  const charm = makeItem(w, w.nextId++, { slot: 'charm', tier: forgeTier(w), rarity: 3 }), spare = charm.affix.map(([k]) => k).filter((k) => !KEEPSAKES[job].includes(k));
  // Two of its bonuses are always about who they were.
  charm.affix = [...KEEPSAKES[job].map((k): [Affix, number] => charm.affix.find(([x]) => x === k) ?? [k, k === 'life' ? 30 + charm.tier * 22 : k === 'leech' ? 2 + Math.round(charm.tier * 0.5) : Math.round(7 + charm.tier * 1.5)]), ...charm.affix.filter(([k]) => k === spare[0])];
  charm.of = name;
  give(w, p, charm, a);
  note(w, `${p.name} brought back what ${name} was carrying.`);
  emit(w, 'fail', a, { text: `${name} is gone. You keep what they carried.` });
}

/* ───────────── what they do out there ───────────── */

/** Something that is already in the fight. They never go and wake up more trouble by themselves. */
const roused = (f: Actor, p: Point) => !!f.angry || !!f.raid || !!f.deep || f.state === 'windup' || f.state === 'charge' || f.state === 'recover' || dist(f, p) < (isBoss(f.kind) ? 14 : 6);

/** Nobody from the village will raise a hand to a neighbour for you. Outlaws have no such trouble. */
const kin = (a: Actor, f: Actor) => !a.outlaw && f.kind === 'villager' && f.side === 'village';
function foeFor(w: World, a: Actor, p: Player) {
  let best: Actor | undefined, bd = 1e9;
  for (const f of w.actors) {
    if (!hostileToPlayer(f, p) || dist(f, p) > 15 || !roused(f, p) || kin(a, f)) continue;
    // Whatever you are on comes first. It is safer behind you.
    const d = dist(f, a) - (isBoss(f.kind) ? 1.5 : 0) - (f.id === p.focus ? 5 : 0);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}
const REACH = 2.3;
const size = (f: Actor) => (isBoss(f.kind) ? 0.9 : 0);

function hit(w: World, a: Actor, p: Player, f: Actor) {
  const gift = GIFTS[a.job!], scale = damageOf(p, w) * gift.hits * strengthOf(a, p) * (a.outlaw ? 1.35 : 1) * (count(p, 'beloved') ? 1.5 : 1) * (count(p, 'pack') ? 2 : 1);
  const struck = a.job === 'woodcutter' ? w.actors.filter((o) => hostileToPlayer(o, p) && !kin(a, o) && dist(o, a) < REACH + 0.9 + size(o)) : [f];
  for (const o of struck) {
    if (a.job === 'smith') o.crackT = 5;
    hurtActor(w, o, Math.max(1, Math.round(scale * range(w, 0.9, 1.1))), a.id);
  }
}

/** Red ground, and which way is off it. */
function outOf(w: World, a: Actor): Point | null {
  const z = w.zones.find((q) => q.damage > 0 && (q.side !== 'village' || q.by === 'land') && q.t > 0.3 && dist(q, a) < q.r + 0.4);
  if (!z) return null;
  const dx = a.x - z.x, dz = a.z - z.z, d = Math.hypot(dx, dz) || 1;
  return { x: z.x + ((d > 0.1 ? dx : 1) / d) * (z.r + 2), z: z.z + (dz / d) * (z.r + 2) };
}

function talkOnTheRoad(w: World, m: GameMap, a: Actor, p: Player, foe: Actor | undefined) {
  a.hushT = (a.hushT ?? 40) - TICK;
  if (a.sayT > 0) return;
  const land = landAt(m, a.x, a.z)?.land.id, told = `road:${land}:${a.id}`;
  if (land !== undefined && !foe && Math.hypot(a.x, a.z) > 110 && w.opened[told] === undefined) { w.opened[told] = 1e9; speak(a, ROAD_LANDS[land], 7); w.rev++; return; }
  if (a.hushT > 0) return;
  if (foe) { if (isBoss(foe.kind)) speak(a, pick(w, ROAD_BOSS)); else a.hushT = 6; return; }
  const lines = voice(a).road;
  a.told = (a.told ?? -1) + 1;
  speak(a, lines[a.told % lines.length], 7); a.hushT = range(w, 55, 110);
  // Miles count for something.
  if (nextRandom(w) < 0.5) feel(a, playerKey(p), 1);
}

/** On the ground, with somebody's hand under their arm or nobody's. */
export function lying(w: World, a: Actor, p: Player) {
  const helper = w.players.find((o) => o.downT <= 0 && o.prev & Btn.Use && dist(o, a) < LIFT);
  if (helper) { a.reviveT = (a.reviveT ?? 0) + TICK; if (a.reviveT >= LIFT_TIME) getUp(w, a, helper); return; }
  a.reviveT = 0;
  if ((a.downT! -= TICK) <= 0) lose(w, a, p);
}

/** One step of someone who walks with a player: on the ground, on their way to you, in the fight, or at your heel. */
export function updateWalker(w: World, m: GameMap, a: Actor) {
  const p = ownerOf(w, a);
  if (!p) { goHome(w, a); return; }
  if (a.downT) { lying(w, a, p); return; }
  suit(a, p);
  // Those who came for one fight go home when it is over.
  if (a.aid && !aidNeeded(w, p)) { feel(a, playerKey(p), 4); goHome(w, a); return; }
  if (dist(a, p) > 42 && !a.aid) bring(w, p);
  const speed = Math.max(6, speedOf(p)) * (dist(a, p) > 6 ? 1.2 : 1.02);

  // You first. Everything else can wait.
  if (p.downT > 0 && rescuer(w, p) === a) {
    if (dist(a, p) > 1.7) walk(m, a, p, 8.5); else a.state = 'idle';
    return;
  }
  if (a.state === 'windup') {
    if ((a.t -= TICK) > 0) return;
    const f = w.actors.find((o) => o.id === a.aim && hostileToPlayer(o, p)); delete a.aim;
    if (f && dist(f, a) < REACH + 1 + size(f)) hit(w, a, p, f);
    a.state = 'recover'; a.t = 0.72;
    return;
  }
  const flee = outOf(w, a);
  if (flee) { walk(m, a, flee, 5.6); return; }
  if (a.state === 'recover') { if ((a.t -= TICK) <= 0) a.state = 'idle'; return; }

  const foe = p.riding ? undefined : foeFor(w, a, p);
  talkOnTheRoad(w, m, a, p, foe);
  if (a.job === 'healer' && (a.cd ?? 0) <= 0) {
    const hurt = w.players.filter((o) => o.downT <= 0 && o.hp < o.max * 0.7 && dist(o, a) < 11);
    if (hurt.length) {
      a.cd = 9;
      for (const o of hurt) { const n = Math.round(o.max * 0.1 * strengthOf(a, p)); o.hp = Math.min(o.max, o.hp + n); emit(w, 'mend', o, { slot: o.slot, n }); }
    }
  }
  if (foe) {
    if (dist(foe, a) < REACH + size(foe)) { a.state = 'windup'; a.t = 0.4; a.aim = foe.id; a.facing = Math.atan2(foe.x - a.x, foe.z - a.z); }
    else walk(m, a, foe, Math.min(speed, 7));
    return;
  }
  if (a.hp < a.max) a.hp = Math.min(a.max, a.hp + a.max * (Math.hypot(a.x, a.z) < 12 ? 0.12 : 0.035) * TICK);
  // At your heel, and a little to one side.
  const side = p.facing + 2.5, heel = { x: p.x + Math.sin(side) * 1.9, z: p.z + Math.cos(side) * 1.9 }, d = dist(a, heel);
  if (d > 2.4 || (a.state === 'walk' && d > 0.5)) walk(m, a, heel, speed * (d < 1.5 ? 0.6 : 1));
  else { a.state = 'idle'; if (p.moving) a.facing = p.facing; }
}

/** What a shared fight does for the two of you. */
export function bondOver(w: World, p: Player, kind: 'boss' | 'elite' | 'bounty') {
  const a = companionOf(w, p); if (!a || a.downT) return;
  feel(a, playerKey(p), { boss: 9, elite: 2, bounty: 4 }[kind]);
  if (kind === 'boss') remember(a, `I stood with ${p.name} when it fell.`);
}
/** They have you back on your feet. */
export function liftedBy(w: World, a: Actor, p: Player) {
  a.saved = w.time; feel(a, playerKey(p), 3); speak(a, voice(a).saves, 7); remember(a, `I got ${p.name} back up when nobody else could.`); w.rev++;
}
/** The mark on the spot where a blow meant for you goes instead: guards stand closer than they are. */
export const pull = (a: Actor) => (a.part === 'ward' ? 0.5 : a.job === 'guard' ? -4 : 1.5);

/** Out in the open they are knocked aside rather than trampled over and over. */
export function knock(m: GameMap, a: Actor, from: Point) { const dx = a.x - from.x, dz = a.z - from.z, d = Math.hypot(dx, dz) || 1; move(m, a, (dx / d) * 2.6, (dz / d) * 2.6); }
