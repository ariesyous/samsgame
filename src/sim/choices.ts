/**
 * What the village cannot settle by itself. Some mornings it waits at the hearth for you, with three ways out of it.
 * Every way pays: in coin, in people, in things, in trust or in fear. Some of them come back a few days later.
 */
import { xpAt } from './foes';
import { TIER_RES } from './items';
import { emit, enlist, feel, newcomer, note, perform, playerKey, remember, shift } from './life';
import { earn, praise } from './paths';
import { nextRandom, pick } from './rng';
import { forgeTier, gainXp, loot, maxPotions, rarityRoll, RES_NAMES } from './rpg';
import { luckOf } from './stats';
import { type Actor, byId, type Echo, living, type Player, type Slot, type World } from './types';

interface Case { w: World; p: Player; who: Actor[] }
export interface Option {
  id: string; label: string;
  /** What it is worth to you, said before you choose. */
  pays: (c: Case) => string;
  /** Does it, and says what came of it. */
  run: (c: Case) => string;
}
export interface Affair {
  kind: string; title: string;
  /** Who it is about, or null if there is nobody it could happen to today. */
  cast: (w: World) => Actor[] | null;
  text: (who: Actor[], w: World) => string;
  options: [Option, Option, Option];
}

/* ───────────── what things are worth ───────────── */

const worth = (p: Player, k: number) => Math.round((20 + p.level * 8) * k * luckOf(p));
const coins = (k: number) => (c: Case) => `about ${worth(c.p, k)} coin`;
const pay = (c: Case, k: number) => { const n = worth(c.p, k); c.p.coin += n; emit(c.w, 'coin', c.p, { slot: c.p.slot }); return `${n} coin`; };
const kind = (c: Case, n: number) => praise(c.w, c.p, n);
const cruel = (c: Case, n: number) => earn(c.w, c.p, 'dread', n);
const gear = (c: Case, luck: number, slot?: Slot) => loot(c.w, c.p, { slot: slot ?? pick(c.w, ['weapon', 'helm', 'armour', 'charm'] as const), tier: forgeTier(c.w), rarity: Math.max(1, rarityRoll(c.w, luck)) });
const learn = (c: Case, k: number) => gainXp(c.w, c.p, Math.round(xpAt(Math.max(4, c.p.level)) * k));
const like = (c: Case, a: Actor, n: number, why: string) => { feel(a, playerKey(c.p), n); remember(a, why); };
const later = (c: Case, what: Echo['kind'], days: number, who = c.who[0]?.id ?? '') => { c.w.echoes.push({ kind: what, who, name: byId(c.w, who)?.name ?? '', by: playerKey(c.p), due: c.w.time + days }); };

/* ───────────── who things happen to ───────────── */

const free = (w: World) => living(w).filter((a) => !a.with && a.state !== 'held' && !a.provoked);
const plain = (w: World) => free(w).filter((a) => a.job === 'farmer' || a.job === 'woodcutter');
/** The two who get on worst, or best. */
function pair(w: World, best: boolean): Actor[] | null {
  const folk = free(w); let found: Actor[] | null = null, most = -Infinity;
  for (const a of folk) for (const b of folk) if (a.id < b.id) {
    const v = ((a.rel[b.id] ?? 0) + (b.rel[a.id] ?? 0)) * (best ? 1 : -1) + nextRandom(w) * 6;
    if (v > most) { most = v; found = [a, b]; }
  }
  return found;
}

export const AFFAIRS: Affair[] = [
  {
    kind: 'thief', title: 'A thief in the store',
    cast: (w) => { const folk = plain(w).sort((a, b) => a.virtue - b.virtue); return folk.length > 3 && living(w).length > 6 ? [folk[0]] : null; },
    text: ([a]) => `${a.name} was found in the store at midnight with a sack, a candle and no explanation. Everybody is looking at you.`,
    options: [
      { id: 'spare', label: 'Let them keep the sack', pays: () => 'Trust, and somebody who owes you', run: (c) => { const [a] = c.who; kind(c, 5); a.virtue = Math.min(100, a.virtue + 30); like(c, a, 40, `${c.p.name} let me go when nobody else would have.`); later(c, 'mended', 3); return `${c.p.name} let ${a.name} keep the sack. ${a.name} has not been able to look at it since.`; } },
      { id: 'fine', label: 'Have them pay it back twice', pays: coins(1.6), run: (c) => { const [a] = c.who; shift(c.w, 'food', 6); like(c, a, -5, `${c.p.name} made me pay for the sack twice.`); return `${a.name} paid for the sack twice over: food for the store, and ${pay(c, 1.6)} for ${c.p.name}.`; } },
      { id: 'exile', label: 'Put them over the bridge', pays: () => 'Dread, and everything they leave behind', run: (c) => { const [a] = c.who; cruel(c, 5); gear(c, 0.6); const got = pay(c, 0.8); later(c, 'grudge', 2); perform(c.w, a, { verb: 'desert', target: '', say: '' }, true); return `${c.p.name} put ${a.name} over the bridge with one boot on, and kept the rest. It came to ${got}.`; } },
    ],
  },
  {
    kind: 'feud', title: 'Two people, one fence',
    cast: (w) => { const two = pair(w, false); return two && (two[0].rel[two[1].id] ?? 0) + (two[1].rel[two[0].id] ?? 0) < 10 ? two : null; },
    text: ([a, b]) => `${a.name} says the fence was always there. ${b.name} says it was not there on Tuesday. They have both brought the fence.`,
    options: [
      { id: 'hear', label: 'Hear them both out', pays: () => 'Trust, and a quieter village', run: (c) => { const [a, b] = c.who; kind(c, 4); a.rel[b.id] = 25; b.rel[a.id] = 25; for (const x of c.who) like(c, x, 15, `${c.p.name} listened to all of it, fence included.`); shift(c.w, 'morale', 8); return `${c.p.name} listened to ${a.name} and ${b.name} until they ran out of fence.`; } },
      { id: 'bets', label: 'Let them fight, and take the bets', pays: coins(2), run: (c) => { const [a, b] = nextRandom(c.w) < 0.5 ? c.who : [c.who[1], c.who[0]]; b.hp = Math.max(1, Math.round(b.max * 0.4)); shift(c.w, 'morale', 5); a.rel[b.id] = 10; return `${a.name} beat ${b.name} fair and square, or near enough. ${c.p.name} held the bets and came away with ${pay(c, 2)}.`; } },
      { id: 'fence', label: 'Take the fence', pays: () => 'Dread, wood, and order', run: (c) => { const [a, b] = c.who; cruel(c, 3); const n = 12 + c.w.chapter * 2; c.p.mats.wood += n; emit(c.w, 'gather', c.p, { slot: c.p.slot, n, text: `+${n} wood` }); shift(c.w, 'safety', 8); a.rel[b.id] = 5; b.rel[a.id] = 5; return `${c.p.name} took the fence. ${a.name} and ${b.name} have found they agree about something after all.`; } },
    ],
  },
  {
    kind: 'strangers', title: 'Strangers at the gate',
    cast: (w) => (living(w).length < 14 ? [] : null),
    text: () => 'Two families with one cart are standing at the bridge. They say theirs was a nice village, and that you would not have heard of it, and that you will not now.',
    options: [
      { id: 'take', label: 'Take them in', pays: () => 'Trust, and two more pairs of hands', run: (c) => { kind(c, 4); const a = newcomer(c.w); newcomer(c.w); for (const x of living(c.w).slice(-2)) feel(x, playerKey(c.p), 20); shift(c.w, 'food', -6); later(c, 'thanks', 3, a.id); return `${c.p.name} had the cart brought in, and beds found.`; } },
      { id: 'charge', label: 'Rent them the beds', pays: (c) => `${coins(1.6)(c)}, and one of them stays`, run: (c) => { newcomer(c.w); return `The strangers paid ${pay(c, 1.6)} for two nights in a barn. One of them liked it.`; } },
      { id: 'toll', label: 'Take the cart, and wave them on', pays: () => 'Dread, and whatever is in the cart', run: (c) => { cruel(c, 5); gear(c, 0.8); gear(c, 0.3); later(c, 'grudge', 2, ''); return `${c.p.name} kept the cart. The strangers looked back a good many times.`; } },
    ],
  },
  {
    kind: 'deserter', title: 'Somebody wants to come home',
    cast: (w) => { const a = w.actors.find((x) => !x.dead && x.side === 'bandit' && x.kind === 'villager' && !x.outlaw && x.state !== 'held' && !x.raid && !x.with); return a ? [a] : null; },
    text: ([a]) => `${a.name}, who left in the night to be a bandit, is on the far bank with their hat in their hands. It turns out bandits do not do soup.`,
    options: [
      { id: 'home', label: 'Bring them home', pays: () => 'Trust, and what they know about the camp', run: (c) => { const [a] = c.who; kind(c, 5); bringHome(c, a); like(c, a, 45, `${c.p.name} let me come home.`); later(c, 'cache', 2); return `${a.name} came home. Somebody had kept their cup.`; } },
      { id: 'talk', label: 'Have them talk first', pays: (c) => `${coins(2)(c)}, and they may stay`, run: (c) => { const [a] = c.who; bringHome(c, a); like(c, a, 5, `${c.p.name} let me come home, for a price.`); return `${a.name} told ${c.p.name} where the camp buries things. It was ${pay(c, 2)}, and still damp.`; } },
      { id: 'sell', label: 'Sell them back to the camp', pays: (c) => `Dread, and ${coins(1.4)(c)}`, run: (c) => { const [a] = c.who; cruel(c, 5); feel(a, playerKey(c.p), -30); gear(c, 0.4); return `The camp paid ${pay(c, 1.4)} to have ${a.name} back, and threw in a gift. They were embarrassed about it.`; } },
    ],
  },
  {
    kind: 'toll', title: 'A note from the camp',
    cast: (w) => (w.chapter >= 2 && !w.seat && living(w).length > 5 ? [] : null),
    text: () => 'There is a note on the hearth, held down with a knife. It says PAY US FOR PERTECTION. It is a very good knife.',
    options: [
      { id: 'dare', label: 'Write back something rude', pays: () => 'Trust, the knife, and a fight tonight', run: (c) => { kind(c, 4); gear(c, 0.7, 'weapon'); c.w.echoes.push({ kind: 'grudge', who: '', name: '', by: playerKey(c.p), due: c.w.time }); return `${c.p.name} wrote back, and corrected the spelling. The camp will be along tonight to discuss it.`; } },
      { id: 'pay', label: 'Pay them out of the store', pays: (c) => `Four quiet nights, and ${coins(1)(c)} of the change`, run: (c) => { shift(c.w, 'food', -10); shift(c.w, 'safety', 15); c.w.opened.truce = c.w.time + 4; return `The camp took its sacks and promised four quiet nights. ${c.p.name} found ${pay(c, 1)} left over, and nobody asked.`; } },
      { id: 'collect', label: 'Offer to collect it for them', pays: (c) => `Dread, and ${coins(1.5)(c)}`, run: (c) => { cruel(c, 5); shift(c.w, 'morale', -5); c.w.opened.truce = c.w.time + 2; return `${c.p.name} went from door to door for the camp, and kept half: ${pay(c, 1.5)}.`; } },
    ],
  },
  {
    kind: 'fever', title: 'The fever has a foot in the door',
    cast: (w) => { const folk = free(w).filter((a) => a.job !== 'healer'); return folk.length > 3 ? [pick(w, folk)] : null; },
    text: ([a]) => `${a.name} has the fever, and so has the house next door. There is a cure. It wants an armful of herbs and somebody willing to go in.`,
    options: [
      { id: 'nurse', label: 'Go in yourself', pays: () => 'Trust, and the healer’s own draughts', run: (c) => { const [a] = c.who; kind(c, 6); a.hp = a.max; for (const x of free(c.w)) feel(x, playerKey(c.p), 6); like(c, a, 35, `${c.p.name} sat up with me when I had the fever.`); c.p.potions = maxPotions(c.w); shift(c.w, 'morale', 6); return `${c.p.name} sat up three nights with ${a.name}. The healer filled every bottle ${c.p.name} had.`; } },
      { id: 'sell', label: 'Sell the cure by the cup', pays: coins(2.2), run: (c) => { const [a] = c.who; a.hp = a.max; return `The cure went for ${pay(c, 2.2)}, all told. It worked, which helps with complaints.`; } },
      { id: 'shut', label: 'Nail the doors until it passes', pays: () => 'Dread, safety, and what was in the houses', run: (c) => { const [a] = c.who; cruel(c, 4); shift(c.w, 'safety', 10); gear(c, 0.5, 'charm'); like(c, a, -25, `${c.p.name} nailed my door shut with me behind it.`); return `${c.p.name} nailed the doors. Everyone lived, and a few things went missing from the shelves. ${a.name} has kept the nails.`; } },
    ],
  },
  {
    kind: 'wedding', title: 'A wedding, if somebody will hold it',
    cast: (w) => { const two = pair(w, true); return two && (two[0].rel[two[1].id] ?? 0) + (two[1].rel[two[0].id] ?? 0) > 20 ? two : null; },
    text: ([a, b]) => `${a.name} and ${b.name} would like to be married. It needs someone to say the words, someone to pour the ale and someone to stop the goat.`,
    options: [
      { id: 'words', label: 'Say the words', pays: () => 'Trust, a full heart, and a gift later', run: (c) => { const [a, b] = c.who; kind(c, 4); a.rel[b.id] = 90; b.rel[a.id] = 90; for (const x of c.who) like(c, x, 25, `${c.p.name} said the words at my wedding.`); shift(c.w, 'morale', 14); later(c, 'named', 3); return `${c.p.name} married ${a.name} to ${b.name}. The goat objected, and was overruled.`; } },
      { id: 'ale', label: 'Pour the ale, at a price', pays: coins(2), run: (c) => { const [a, b] = c.who; a.rel[b.id] = 80; b.rel[a.id] = 80; shift(c.w, 'morale', 8); shift(c.w, 'food', -5); return `${a.name} and ${b.name} were married, and ${c.p.name} sold the ale: ${pay(c, 2)}.`; } },
      { id: 'gifts', label: 'Look after the presents', pays: () => 'Dread, and the best of the presents', run: (c) => { const [a, b] = c.who; cruel(c, 4); gear(c, 0.9); a.rel[b.id] = 80; b.rel[a.id] = 80; return `${a.name} and ${b.name} were married. ${c.p.name} looked after the presents, and one or two are still being looked after.`; } },
    ],
  },
  {
    kind: 'captive', title: 'A raider in the well',
    cast: (w) => (w.raidDay >= 0 && w.time - w.raidDay < 3 && living(w).length < 15 ? [] : null),
    text: () => 'One of the raiders ran the wrong way in the dark and has been in the well since. They have asked for a rope, and, later, for some bread.',
    options: [
      { id: 'spear', label: 'Give them the rope and a spear', pays: () => 'Trust, and one more on the watch', run: (c) => { kind(c, 4); const a = newcomer(c.w, 'guard'); feel(a, playerKey(c.p), 20); remember(a, `${c.p.name} pulled me out of a well.`); return `${c.p.name} pulled the raider out, and ${a.name} has stood watch ever since. By the well, mostly.`; } },
      { id: 'ransom', label: 'Sell the rope to their friends', pays: coins(2.2), run: (c) => `The raider’s friends paid ${pay(c, 2.2)} for one rope, slightly used.` },
      { id: 'leave', label: 'Leave them until they are sorry', pays: () => 'Dread, safety, and what was in their pockets', run: (c) => { cruel(c, 5); shift(c.w, 'safety', 14); gear(c, 0.5); return `The raider came out of the well on the third day, extremely sorry. ${c.p.name} kept the pockets. The story has gone up and down the road.`; } },
    ],
  },
  {
    kind: 'spear', title: 'A farmer with a spear',
    cast: (w) => { const f = free(w).filter((a) => a.job === 'farmer' && !a.outlaw); return f.length > 2 ? [pick(w, f)] : null; },
    text: ([a]) => `${a.name} has tied a kitchen knife to a rake and would like to be a guard. The knife has come off twice while they were asking.`,
    options: [
      { id: 'watch', label: 'Find them a real spear', pays: () => 'Trust, and one more on the watch', run: (c) => { const [a] = c.who; kind(c, 4); enlist(c.w, a); like(c, a, 30, `${c.p.name} gave me my first real spear.`); shift(c.w, 'safety', 6); return `${a.name} has a real spear now, and has stopped apologising to it.`; } },
      { id: 'train', label: 'Teach them yourself', pays: () => 'Experience, and a friend for the road', run: (c) => { const [a] = c.who; learn(c, 9); like(c, a, 45, `${c.p.name} taught me to fight, in the rain.`); later(c, 'trained', 2); return `${c.p.name} taught ${a.name} to fight, and learned a good deal about rakes.`; } },
      { id: 'field', label: 'Send them back to the field, with a quota', pays: (c) => `Dread, food, and ${coins(1.2)(c)}`, run: (c) => { const [a] = c.who; cruel(c, 3); shift(c.w, 'food', 14); like(c, a, -12, `${c.p.name} laughed at my spear.`); return `${a.name} went back to the field and brought in ${pay(c, 1.2)} worth more than usual, all of it for ${c.p.name}.`; } },
    ],
  },
  {
    kind: 'burial', title: 'A grave to fill',
    cast: (w) => { const a = w.actors.filter((x) => x.dead && x.persona && x.kind === 'villager' && x.land === undefined && w.opened['buried:' + x.id] === undefined).pop(); return a && living(w).length > 2 ? [a] : null; },
    text: ([a]) => `They are burying ${a.name} this morning. Nobody wants to go first. ${a.name} would have.`,
    options: [
      { id: 'words', label: 'Go first', pays: () => 'Trust, and everyone who came', run: (c) => { const [a] = c.who; kind(c, 4); for (const x of free(c.w)) feel(x, playerKey(c.p), (x.rel[a.id] ?? 0) > 20 ? 20 : 8); shift(c.w, 'morale', 12); return `${c.p.name} spoke for ${a.name}. It was short, and it was true.`; } },
      { id: 'finish', label: 'Finish what they started', pays: () => 'Experience, and their tools', run: (c) => { const [a] = c.who, res = TIER_RES[forgeTier(c.w)], n = 8 + c.w.chapter; learn(c, 8); c.p.mats[res] += n; emit(c.w, 'gather', c.p, { slot: c.p.slot, n, text: `+${n} ${RES_NAMES[res]}` }); return `${c.p.name} spent the day on what ${a.name} had left half done, and it is done.`; } },
      { id: 'boots', label: 'See to their belongings', pays: (c) => `Dread, and ${coins(1.2)(c)} of belongings`, run: (c) => { const [a] = c.who; cruel(c, 3); gear(c, 0.6); return `${c.p.name} saw to what ${a.name} left behind. It came to ${pay(c, 1.2)}, and it fits.`; } },
    ],
  },
];

function bringHome(c: Case, a: Actor) {
  a.side = 'village'; a.raid = false; a.provoked = false; a.state = 'idle'; a.virtue = Math.min(100, a.virtue + 30);
  a.x = a.tx = 3; a.z = a.tz = -5; a.home = { x: 4, z: -7 }; a.post = { x: 3, z: -4 }; c.w.rev++;
}

export const affairOf = (w: World) => AFFAIRS.find((a) => a.kind === w.choice?.kind);
/** The people it is about, if they are all still there to ask. */
const castOf = (w: World) => (w.choice?.who ?? []).map((id) => byId(w, id)).filter((a): a is Actor => !!a && (!a.dead || w.choice!.kind === 'burial'));

/** What is waiting at the hearth, ready to be shown. */
export function asking(w: World, p: Player) {
  const a = affairOf(w); if (!a) return null;
  const who = castOf(w), c = { w, p, who };
  if (who.length < w.choice!.who.length) return null;
  return { title: a.title, text: a.text(who, w), options: a.options.map((o) => ({ id: o.id, label: o.label, pays: o.pays(c) })) };
}

/** Settle it. Returns whether there was anything to settle. */
export function choose(w: World, p: Player, id: string) {
  const a = affairOf(w), o = a?.options.find((x) => x.id === id), who = castOf(w);
  if (!a || !o || who.length < w.choice!.who.length) return false;
  if (a.kind === 'burial') w.opened['buried:' + who[0].id] = w.time + 999;
  delete w.choice;
  const text = o.run({ w, p, who });
  w.settled = { title: a.title, text };
  note(w, text, 'info'); emit(w, 'toast', p, { text });
  w.rev++;
  return true;
}

/** Each morning: let go of what nobody came to settle, and see whether anything new has come up. */
export function dawnChoice(w: World) {
  delete w.settled;
  if (w.choice && (w.time >= w.choice.until || castOf(w).length < w.choice.who.length)) {
    note(w, `${affairOf(w)?.title ?? 'It'}: they talked it over without anyone in the chair, and it blew over.`);
    delete w.choice;
  }
  if (w.choice || !w.players.length || (w.opened.affair !== undefined && nextRandom(w) > 0.6)) return;
  const could = AFFAIRS.filter((a) => w.opened['affair:' + a.kind] === undefined).map((a) => ({ a, who: a.cast(w) })).filter((x) => x.who);
  if (!could.length) return;
  // A burial will not wait, and nor will somebody in a well.
  const first = could.find((x) => x.a.kind === 'burial' || x.a.kind === 'captive') ?? pick(w, could);
  w.choice = { kind: first.a.kind, who: first.who!.map((x) => x.id), until: w.time + 2 };
  w.opened.affair = w.time + 999; w.opened['affair:' + first.a.kind] = w.time + (first.a.kind === 'burial' ? 2 : 7);
}

/** What was settled a few days ago, coming back up the road. Grudges wait for nightfall instead. */
export function dawnEchoes(w: World) {
  const due = w.echoes.filter((e) => e.kind !== 'grudge' && e.due <= w.time);
  if (!due.length) return;
  w.echoes = w.echoes.filter((e) => !due.includes(e));
  for (const e of due) {
    const a = byId(w, e.who), p = w.players.find((x) => playerKey(x) === e.by);
    if (!a || a.dead || !p) continue;
    const c = { w, p, who: [a] };
    if (e.kind === 'mended' && a.side === 'village') { if (!a.with) enlist(w, a); gear(c, 0.7); note(w, `${a.name}, who once robbed the store, now stands the night watch over it. There was something on ${p.name}’s step this morning.`, 'good'); }
    if (e.kind === 'cache') note(w, `${a.name} went out before dawn and dug up what they had hidden from the camp: ${pay(c, 2)}, and it was for ${p.name}.`, 'good');
    if (e.kind === 'thanks') { gear(c, 0.8); note(w, `${a.name} finally unpacked the cart, and there was something in it for ${p.name}.`, 'good'); }
    if (e.kind === 'named') { gear(c, 0.7, 'charm'); note(w, `${a.name} has named the goat after ${p.name}. There was a gift with it, to soften the news.`, 'good'); }
    if (e.kind === 'trained') { feel(a, e.by, 30); learn(c, 5); note(w, `${a.name} has beaten every fence post in Emberwick, and would like to try something that hits back. Ask them to walk with you.`, 'good'); }
  }
}
