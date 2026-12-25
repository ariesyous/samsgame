/**
 * What people make of you. Trust grows when you help, Dread when you take, and the two are kept apart: either will
 * carry you through the whole story, both can be had at once, and every rank of each one pays.
 */
import { FRIENDLY, speak, suit } from './company';
import { grow } from './deep';
import { xpAt } from './foes';
import { confine, dryOut, freshName, type GameMap, isWater, makeMap, makeVillager } from './gen';
import { makeUnique, TIER_RES } from './items';
import { emit, feel, note, playerKey, remember, spawn } from './life';
import { nextRandom, pick, range } from './rng';
import { forgeTier, gainXp, give, loot, maxPotions, payBounty, rarityRoll, refit, RES_NAMES } from './rpg';
import { luckOf } from './stats';
import { type Actor, dist, isBoss, type Job, living, type Player, type Point, type Slot, type World } from './types';

export type Path = 'trust' | 'dread';
export const PATHS: Path[] = ['trust', 'dread'];
/** What each rank asks. */
export const RANKS = [6, 18, 36, 60, 90];
export interface Rank { name: string; /** How the chronicle puts it. */ known: string; text: string }
export const LADDER: Record<Path, Rank[]> = {
  trust: [
    { name: 'Good neighbour', known: 'a good neighbour', text: 'Each dawn, somebody leaves a gift out for you.' },
    { name: 'Friend of the hearth', known: 'a friend of the hearth', text: 'Merchants pay you a quarter more, and ask a tenth less.' },
    { name: 'One of their own', known: 'one of the village’s own', text: 'Villagers who walk with you are a quarter stronger.' },
    { name: 'Pillar of Emberwick', known: 'a pillar of Emberwick', text: 'Neighbours come running when you face something with a name.' },
    { name: 'Heart of Emberwick', known: 'the heart of Emberwick', text: 'The Coat of Many Hands, and the perk Held Dear.' },
  ],
  dread: [
    { name: 'Trouble', known: 'trouble', text: 'Each dawn, the village leaves coin out so that you will not ask.' },
    { name: 'Feared', known: 'someone to fear', text: 'Merchants ask a third less, and bandits let you pass. Beat their chief and his seat is yours.' },
    { name: 'Captain of the camp', known: 'the captain of the camp', text: 'The bandit camp is open to you: a forge, a trader, jobs, and outlaws who will walk with you.' },
    { name: 'Warlord', known: 'a warlord', text: 'Your crew comes running when you face something with a name, and rides on raids with you.' },
    { name: 'The Long Shadow', known: 'the Long Shadow', text: 'The Hood of Long Shadows, and the perk No Last Words.' },
  ],
};
export const rankOf = (p: { trust?: number; dread?: number }, path: Path) => RANKS.filter((n) => (p[path] ?? 0) >= n).length;

/** Whether this bandit has decided that you are not worth the trouble. Marking one, or striking one, changes its mind. */
export const atPeace = (a: Actor, p: Point & { dread?: number }) =>
  a.side === 'bandit' && !a.provoked && !a.raid && a.bounty === undefined && !a.deep && !isBoss(a.kind) && rankOf(p, 'dread') >= 2;

export function earn(w: World, p: Player, path: Path, n: number) { p[path] = Math.round((p[path] + n) * 10) / 10; claim(w, p); w.rev++; }
/** Good done for all is felt for all, but most of all by whoever did it. */
export const praise = (w: World, by: Player | undefined, n: number) => { for (const p of w.players) earn(w, p, 'trust', p === by ? n : n / 2); };
/** Hand over whatever a player's ranks have earned them and they have not yet had. */
export function claim(w: World, p: Player) {
  for (const path of PATHS) {
    let newest = 0;
    for (let r = 1; r <= rankOf(p, path); r++) {
      if (p.claimed.includes(path + r)) continue;
      p.claimed.push(path + r); newest = r;
      if (path === 'dread' && r === 3) openCamp(w, p);
      if (r === 5) {
        give(w, p, { ...makeUnique(w.nextId++, path === 'trust' ? 'hands' : 'shadows'), tier: Math.max(8, forgeTier(w)) });
        p.perks.push(path === 'trust' ? 'beloved' : 'feared'); refit(w, p);
      }
    }
    if (!newest) continue;
    const { name, known, text } = LADDER[path][newest - 1];
    emit(w, 'rank', p, { slot: p.slot, id: path, n: newest, text: `${name}|${text}` });
    note(w, `People have started to call ${p.name} ${known}.`, path === 'trust' ? 'good' : 'bad');
  }
}

/** Something done that the story will take in place of a favour. Out in a land it counts there. */
export function deed(w: World, n: number, land?: number) { const k = land ?? 'home'; w.deeds[k] = (w.deeds[k] ?? 0) + n; w.rev++; }

/* ───────────── taking ───────────── */

/** What each trade has worth taking. */
const PURSE: Record<Job, number> = { trader: 3, smith: 2, healer: 1.5, guard: 1.4, woodcutter: 1, farmer: 1 };
const PAYS = ['Take it. Take it and go.', 'Here. That is all there is until the harvest.', 'Fine. Fine! Mind the good cup.', 'I was saving that. I suppose I was saving it for you.', 'You could have just asked. I know. You did.', 'There. Can we both pretend this did not happen?'];
const STANDS = ['No. Not today, and not to you.', 'You will have to take it off me.', 'I have buried better than you.', 'Try it.'];
const YIELDS = ['Enough! Enough. Take it.', 'All right! All right. You win.', 'Ow. Yes. Fine. Here.'];
const proud = (a: Actor) => a.land === undefined && (a.job === 'guard' || !!a.persona?.traits.some((t) => t === 'brave' || t === 'hot-headed'));

/** Why this one has nothing for you, or '' if they do. */
export function notPaying(w: World, a: Actor): string {
  if (a.dead || a.kind !== 'villager' || a.side !== 'village' || (a.with && a.part !== 'ward') || a.provoked || a.state === 'held') return 'Not now';
  return w.opened['paid:' + a.id] === undefined ? '' : 'Has nothing left for now';
}
export const tributeOf = (p: Player, a: Actor) => Math.round((8 + p.level * 4) * PURSE[a.job ?? 'farmer']);

function handOver(w: World, p: Player, a: Actor, share: number) {
  const coin = Math.round(tributeOf(p, a) * share * luckOf(p) * range(w, 0.85, 1.15)), first = !a.robbed;
  a.robbed = true; w.opened['paid:' + a.id] = w.time + 2;
  p.coin += coin; emit(w, 'coin', a, { slot: p.slot, text: `${a.name} hands over ${coin} coin.` });
  // The first time, they still have something worth hiding.
  if (first) gainXp(w, p, Math.round((30 * w.chapter * Math.min(8, w.chapter) + 40) * 0.5 * share));
  if (nextRandom(w) < (first ? 0.4 : 0.15) * share) plunder(w, p, a, 0.3);
  deed(w, a.land === undefined ? 0.5 * share : 1, a.land);
  for (const b of w.bounties) if (b.taken && b.kind === 'shake' && ++b.have >= b.need) { payBounty(w, b, p); break; }
  earn(w, p, 'dread', share > 1 ? 3 : 2); p.wanted += 0.5;
}
/** Ask someone for what they have. Most pay. The proud ones have to be shown, and pay double. */
export function demand(w: World, p: Player, a: Actor) {
  if (notPaying(w, a)) return false;
  feel(a, playerKey(p), -18); remember(a, `${p.name} made me pay to be left alone.`);
  // Nobody haggles with a wolf at each elbow, or halfway down a bad road.
  if (a.part) { delete a.with; speak(a, pick(w, PAYS)); handOver(w, p, a, 2); }
  else if (proud(a) && nextRandom(w) < 0.7 - 0.12 * rankOf(p, 'dread')) {
    a.provoked = true; a.stand = playerKey(p); a.angry = 20; a.max = Math.max(a.max, Math.round(40 + p.level * 14)); a.hp = a.max;
    speak(a, pick(w, STANDS)); emit(w, 'toast', p, { slot: p.slot, text: `${a.name} will not pay. Show them why they should.` });
  } else { speak(a, pick(w, PAYS)); handOver(w, p, a, 1); }
  w.rev++;
  return true;
}
/** They have had enough, and nobody has to die of it. */
export function giveIn(w: World, a: Actor, p: Player | undefined) {
  a.hp = Math.max(1, Math.round(a.max * 0.3)); a.provoked = false; a.angry = 0; a.state = 'idle'; a.act = undefined; delete a.stand;
  speak(a, pick(w, YIELDS));
  if (p) { handOver(w, p, a, 2); if (p.focus === a.id) p.focus = ''; }
}
/** Something a person of that trade would own, as good as you are. */
function plunder(w: World, p: Player, a: Actor, luck: number) {
  const tier = forgeTier(w), job = a.job ?? 'farmer';
  const kind: Partial<Record<Job, Slot[]>> = { smith: ['weapon'], guard: ['armour', 'helm'], trader: ['charm'] }, slots = kind[job];
  if (slots) { loot(w, p, { slot: pick(w, slots), tier, rarity: Math.max(1, rarityRoll(w, luck)) }, a); return; }
  if (job === 'healer') p.potions = Math.min(maxPotions(w), p.potions + 2);
  const res = job === 'healer' ? 'herb' : job === 'woodcutter' ? 'wood' : TIER_RES[tier], n = 6 + tier;
  p.mats[res] += n; emit(w, 'gather', a, { slot: p.slot, n, text: `+${n} ${RES_NAMES[res]}` });
}
/** What is left of someone you have killed. The village will not forget it, and neither will your purse. */
export function spoils(w: World, p: Player, a: Actor) {
  const level = Math.max(3, p.level), coin = Math.round(tributeOf(p, a) * 2.5 * luckOf(p));
  p.coin += coin; emit(w, 'toast', p, { slot: p.slot, text: `You take ${coin} coin from ${a.name}.` });
  gainXp(w, p, xpAt(level) * 4); plunder(w, p, a, 0.6);
  if (a.side !== 'village') return;
  if (!a.robbed) deed(w, 1);
  p.wanted += 1.5; earn(w, p, 'dread', 6);
}
/** Someone has drawn on the village, so the guards who can see it come running. */
export function alarm(w: World, a: Actor) {
  for (const g of w.actors) if (g.job === 'guard' && g !== a && g.side === 'village' && g.land === undefined && !g.dead && !g.with && !g.provoked && g.state !== 'held' && dist(g, a) < 28) { g.provoked = true; g.angry = 20; speak(g, pick(w, ['Drop it!', 'To me! To me!', 'You. Of all people.'])); }
}

/* ───────────── what each dawn brings ───────────── */

const GIFT = ['on your step', 'by the hearth, with your name on it', 'where you would trip over it'];
export function dawnDues(w: World) {
  const tier = forgeTier(w);
  for (const p of w.players) {
    const t = rankOf(p, 'trust'), d = rankOf(p, 'dread');
    if (t) {
      const folk = living(w).filter((a) => a.kind === 'villager').sort((a, b) => (b.rel[playerKey(p)] ?? 0) - (a.rel[playerKey(p)] ?? 0)).slice(0, 4), from = folk.length ? pick(w, folk).name : 'Somebody';
      const res = TIER_RES[tier], n = 3 + 2 * t;
      p.mats[res] += n; const drink = p.potions < maxPotions(w); if (drink) p.potions++;
      emit(w, 'toast', p, { slot: p.slot, id: 'dues', text: `${from} left ${n} ${RES_NAMES[res]}${drink ? ' and a draught' : ''} ${pick(w, GIFT)}.` });
      if (nextRandom(w) < 0.14 * t) loot(w, p, { slot: pick(w, ['weapon', 'helm', 'armour', 'charm'] as const), tier, rarity: Math.max(1, rarityRoll(w, 0.3 + 0.1 * t)) });
    }
    if (d) {
      const coin = Math.round((10 + p.level * 5) * (0.7 + 0.3 * d) * luckOf(p));
      p.coin += coin; emit(w, 'toast', p, { slot: p.slot, id: 'dues', text: `The village left ${coin} coin out for you. Nobody was asked to.` });
      if (nextRandom(w) < 0.1 * d) loot(w, p, { slot: pick(w, ['weapon', 'helm', 'armour', 'charm'] as const), tier, rarity: Math.max(1, rarityRoll(w, 0.3 + 0.1 * d)) });
    }
  }
}

/* ───────────── those who come looking for you ───────────── */

/** What someone would be paid for you. It goes to whoever wins. */
export const priceOn = (p: Player) => Math.round((20 + p.level * 9) * p.wanted);
export function sendHunters(w: World, m: GameMap, p: Player) {
  const level = Math.max(3, p.level), n = 2 + (rankOf(p, 'dread') >= 3 ? 1 : 0), price = priceOn(p);
  for (let tries = 0; tries < 12; tries++) {
    const angle = nextRandom(w) * Math.PI * 2, at = { x: p.x + Math.sin(angle) * 24, z: p.z + Math.cos(angle) * 24 };
    if (isWater(m, at.x, at.z) || m.buildings.some((b) => dist(b, at) < 6)) continue;
    confine(m, at);
    if (dist(at, p) < 16) continue;
    const pack = 2000 + w.nextId++;
    for (let i = 0; i < n; i++) {
      const a = grow(spawn(w, 'hunter', at, 2), level, i ? 0.8 : 1.6);
      a.provoked = true; a.hunts = playerKey(p); a.pack = pack; a.angry = 60;
      if (!i) { a.elite = true; a.name = `${freshName(w, new Set(w.actors.map((x) => x.name)))}, bounty hunter`; a.purse = price; speak(a, `${p.name}! There is ${price} coin on your head.`, 7); }
    }
    p.wanted = 0;
    emit(w, 'raid', at, { slot: p.slot, id: 'hunters', text: `Bounty hunters! ${price} coin on your head, to whoever wins.` });
    return true;
  }
  return false;
}

/* ───────────── the camp ───────────── */

const CREW: Job[] = ['smith', 'trader', 'healer', 'guard', 'woodcutter'];
export const campOpen = (w: World) => w.seat !== undefined;
/** The bandits have a new captain, or at least someone they would rather have inside. */
export function openCamp(w: World, p: Player, took = false) {
  if (campOpen(w)) return;
  w.seat = playerKey(p); staffCamp(w); w.rev++;
  note(w, took ? `${p.name} sat down in the chief’s chair, and nobody at the camp said a word.` : `The bandit camp let ${p.name} in, and gave up the good chair.`, 'bad');
  emit(w, 'goal', makeMap(w.seed).places.camp, { text: took ? 'The chief’s seat is yours. The camp is open to you.' : 'The bandit camp is open to you.' });
}
/** There is always someone to work the forge and count the money. */
export function staffCamp(w: World) {
  if (!campOpen(w)) return;
  const m = makeMap(w.seed), c = m.places.camp;
  CREW.forEach((job, i) => {
    if (w.actors.some((a) => a.outlaw && a.job === job && !a.dead && a.crew)) return;
    const a = outlaw(w, m, job), turn = (i / CREW.length) * Math.PI * 2 + 0.6;
    a.side = 'bandit'; a.crew = true;
    a.home = { x: c.x + Math.sin(turn) * 4.2, z: c.z + Math.cos(turn) * 4.2 }; dryOut(m.river, a.home, 1);
    a.post = { ...a.home }; a.x = a.tx = a.home.x; a.z = a.tz = a.home.z;
  });
}
function outlaw(w: World, m: GameMap, job: Job) {
  const a = makeVillager(w, m, 'v' + w.nextId++, freshName(w, new Set(w.actors.map((x) => x.name))), job, false, w.nextId);
  a.outlaw = true; a.max = a.hp = 90; w.actors.push(a);
  for (const p of w.players) if (rankOf(p, 'dread') >= 2) a.rel[playerKey(p)] = 40;
  return a;
}
/** Empty houses do not stay empty, and there are people who only ever wanted one. Returns whether anyone came. */
export function moveIn(w: World) {
  const boss = w.players.find((p) => rankOf(p, 'dread') >= 2);
  if (!boss) return false;
  const m = makeMap(w.seed), jobs: Job[] = ['smith', 'trader', 'healer', 'farmer', 'guard', 'farmer', 'guard', 'woodcutter'], here = living(w).map((a) => a.job);
  for (const job of jobs) { const i = here.indexOf(job); if (i >= 0) here.splice(i, 1); else outlaw(w, m, job); }
  note(w, `The houses stood empty for an hour. Then ${boss.name}’s people came over the bridge with their bedding.`, 'info');
  emit(w, 'toast', boss, { slot: boss.slot, text: 'Your own people have moved into the empty houses.' });
  return true;
}

/* ───────────── help when it counts ───────────── */

const HERE = ['We heard the noise. We came to make more of it.', 'You did not think you were doing this alone?', 'Late, as usual. Which one is it? Oh. That one.'];
const CREW_HERE = ['Boss. Point.', 'We get a share of this one, yes?', 'I was told there would be looting.'];
/** At the fourth rank, people turn up when you face something with a name. They go home rather than die for it. */
export function callAid(w: World, p: Player) {
  const t = rankOf(p, 'trust') >= 4, d = rankOf(p, 'dread') >= 4;
  if (!t && !d) return;
  const boss = w.actors.find((a) => !a.dead && isBoss(a.kind) && !a.deep && dist(a, p) < 24);
  const raid = d && !boss ? w.actors.find((a) => !a.dead && a.kind === 'hunter' && a.bounty !== undefined && dist(a, p) < 24) : undefined;
  const what = boss ? `aid:${boss.id}:${p.slot}` : raid ? `aid:b${raid.bounty}:${p.slot}` : '';
  if (!what || w.opened[what] !== undefined) return;
  w.opened[what] = w.time + 1;
  const key = playerKey(p), free = (a: Actor) => a.kind === 'villager' && !a.dead && !a.with && !a.part && a.land === undefined && !a.provoked && a.state !== 'held';
  const kin = t && boss ? living(w).filter((a) => free(a) && !a.outlaw && (a.rel[key] ?? 0) >= FRIENDLY).sort((a, b) => Number(b.job === 'guard') - Number(a.job === 'guard') || b.rel[key] - a.rel[key]).slice(0, 2) : [];
  const crew = d ? w.actors.filter((a) => free(a) && a.outlaw).sort((a, b) => Number(b.job === 'guard' || b.job === 'woodcutter') - Number(a.job === 'guard' || a.job === 'woodcutter')).slice(0, 2) : [];
  const come = [...kin, ...crew]; if (!come.length) return;
  come.forEach((a, i) => {
    a.with = key; a.aid = true; a.base = a.max; a.state = 'idle'; a.act = undefined;
    a.x = a.tx = p.x - Math.sin(p.facing + (i - 1) * 0.7) * 3; a.z = a.tz = p.z - Math.cos(p.facing + (i - 1) * 0.7) * 3;
    suit(a, p); a.hp = a.max; if (i === 0) speak(a, pick(w, a.outlaw ? CREW_HERE : HERE), 5);
  });
  emit(w, 'toast', p, { slot: p.slot, text: `${come.map((a) => a.name).join(' and ')} came to help.` }); w.rev++;
}
/** Whether there is still something here they came for. */
export const aidNeeded = (w: World, p: Player) => w.actors.some((a) => !a.dead && !a.deep && (isBoss(a.kind) || (a.kind === 'hunter' && a.bounty !== undefined)) && dist(a, p) < 46);

/** Every couple of seconds: ranks to hand out, hunters to send, friends to fetch. */
export function tendPaths(w: World, m: GameMap) {
  for (const p of w.players) {
    claim(w, p);
    if (p.downT > 0) continue;
    callAid(w, p);
    const key = 'hunt:' + p.name;
    if (p.wanted < 3 || w.wave || w.deep.now || Math.hypot(p.x, p.z) < 34 || m.stations.some((s) => dist(s.at, p) < 20) || w.actors.some((a) => !a.dead && (a.hunts || isBoss(a.kind)) && dist(a, p) < 45)) continue;
    // They pick their moment.
    if (w.opened[key] === undefined) { w.opened[key] = w.time + range(w, 0.06, 0.16); continue; }
    if (w.opened[key] <= w.time && sendHunters(w, m, p)) delete w.opened[key];
  }
}
