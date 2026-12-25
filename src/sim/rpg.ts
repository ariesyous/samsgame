/**
 * What makes it a game: the campaign and its next step, experience and perks, the bag and the forge,
 * the village works, the bounty board and each villager's own quest.
 */
import { FOES, xpAt } from './foes';
import { bearings, type Camp, dryOut, type GameMap, landAt, makeMap } from './gen';
import { BAG_SIZE, canChange, forgeCost, isUpgrade, itemName, makeItem, makeUnique, maxPlus, power, type Recipe, reforgeCost, rerolled, salvageYield, sellValue, temperCost, TOP_TIER, UNIQUES } from './items';
import { LANDS } from './lands';
import { emit, feel, note, playerKey, remember, shift } from './life';
import { campOpen, deed, earn, notPaying, praise, rankOf } from './paths';
import { nextRandom, pick, range } from './rng';
import { sceneNote, sceneSpot } from './scenes';
import { count, luckOf, maxHp, SKILLS } from './stats';
import { type Tale, TALES, type Task } from './stories';
import {
  type Actor, type Bounty, type BossKind, byId, day, dist, FAR, type Item, type Kind, type Mats, type MobKind, type Node, type NodeKind, type Player, type Point, RES, type Res, type Slot, type World,
} from './types';

export { count, damageOf, maxHp, speedOf } from './stats';

type Cost = Partial<Mats>;
export const POTION_COST: Cost = { herb: 3 };
export const maxPotions = (w: World) => (w.built.includes('infirmary') ? 10 : 6);

export const RES_NAMES: Record<Res, string> = { wood: 'wood', stone: 'stone', iron: 'iron', herb: 'herbs', pelt: 'pelts', shard: 'ember shards', silk: 'silk', scale: 'scales', frost: 'rime crystals', obsidian: 'obsidian', bone: 'old bones', amber: 'amber', coral: 'coral', storm: 'stormglass', brass: 'brass', star: 'starmetal' };
export const costText = (c: Cost, have?: Mats) => (Object.entries(c) as [Res, number][]).map(([r, n]) => (have ? `${RES_NAMES[r]} ${Math.min(n, have[r])}/${n}` : `${n} ${RES_NAMES[r]}`)).join(', ');
export const canPay = (p: Player, c: Cost) => (Object.entries(c) as [Res, number][]).every(([r, n]) => p.mats[r] >= n);
const pay = (p: Player, c: Cost) => { for (const [r, n] of Object.entries(c) as [Res, number][]) p.mats[r] -= n; };

export interface Work { name: string; text: string; cost: Cost; from: number }
export const WORKS: Record<string, Work> = {
  palisade: { name: 'Palisade', text: 'Sharpened stakes ring the village. Raiders crossing them are slowed and hurt.', cost: { wood: 30 }, from: 1 },
  granary: { name: 'Granary', text: 'Food keeps. The store fills a little every day.', cost: { wood: 20, stone: 14 }, from: 1 },
  tower: { name: 'Watchtower', text: 'An archer shoots at anything that raids.', cost: { wood: 24, stone: 24 }, from: 2 },
  yard: { name: 'Training yard', text: 'Guards grow tougher and hit harder.', cost: { wood: 20, iron: 12 }, from: 2 },
  brazier: { name: 'Ward braziers', text: 'Cold fire at the edge of the village burns whatever raids it.', cost: { stone: 30, shard: 10 }, from: 3 },
  market: { name: 'Market stall', text: 'The trader keeps finer goods, and trade feeds the village.', cost: { wood: 40, silk: 12 }, from: 4 },
  infirmary: { name: 'Infirmary', text: 'Carry four more draughts.', cost: { stone: 30, scale: 14 }, from: 5 },
  greathearth: { name: 'Great Hearth', text: 'Its warmth goes with you: a tenth more health and damage, everywhere.', cost: { stone: 40, frost: 20 }, from: 6 },
  beacon: { name: 'Beacon tower', text: 'Lit from end to end of the world. Every bounty pays half again.', cost: { wood: 50, obsidian: 24 }, from: 7 },
  stables: { name: 'Stables', text: 'On the open road, with nothing after you, you ride. So does everyone with you.', cost: { wood: 50, amber: 18 }, from: 9 },
  harbour: { name: 'Trade dock', text: 'The merchants show five things a day and pay half again for yours.', cost: { wood: 60, coral: 22 }, from: 10 },
  rods: { name: 'Storm rods', text: 'The air stays sharp. Your skills return a tenth sooner.', cost: { iron: 30, storm: 22 }, from: 11 },
  bellows: { name: 'Clockwork bellows', text: 'Gear you break down gives twice as much.', cost: { stone: 50, brass: 24 }, from: 12 },
  starwell: { name: 'Star well', text: 'A blow that would fell you leaves you standing instead, once every five minutes.', cost: { stone: 60, star: 26 }, from: 13 },
};
/** Seconds before the stars will catch the same person twice. */
export const GRACE = 300;

/* ───────────── perks ───────────── */

export interface Perk { name: string; text: string; max: number; /** Only given by a villager, never offered. */ charm?: boolean; /** One of the few that change how you fight. A choice of these comes every eight levels. */ build?: boolean; /** The level it is first offered at. */ from?: number }
export const PERKS: Record<string, Perk> = {
  edge: { name: 'Keen Edge', text: 'Your blows do 15% more.', max: 4 },
  vigour: { name: 'Hale', text: '25 more health, and 3% on top.', max: 6 },
  swift: { name: 'Fleet', text: 'Move 8% faster.', max: 2 },
  frenzy: { name: 'Quick Hands', text: 'Swing 11% faster.', max: 3 },
  keen: { name: 'Eye for Gaps', text: '6% more critical blows.', max: 4 },
  focus: { name: 'Clear Head', text: 'Skills return 10% sooner.', max: 3 },
  nimble: { name: 'Nimble', text: 'Dodge again much sooner.', max: 2 },
  leech: { name: 'Second Wind', text: 'Each kill gives back 2% of your health.', max: 3 },
  cleave: { name: 'Wide Swing', text: 'Your strikes reach further and wider.', max: 2 },
  spin: { name: 'Cyclone', text: 'Every third strike hits all around you.', max: 1 },
  burn: { name: 'Ember Burst', text: 'Every third strike bursts, hurting all nearby.', max: 3 },
  gatherer: { name: 'Forager', text: 'One more from every strike on wood, stone and the rest.', max: 3 },
  scholar: { name: 'Quick Study', text: '20% more experience.', max: 2 },
  apothecary: { name: 'Herbwise', text: 'Potions heal half as much again.', max: 2 },
  warden: { name: 'Captain', text: 'Villagers and towers hit 40% harder.', max: 2 },
  stone: { name: 'Stoneskin', text: 'Take 8% less harm.', max: 4 },
  channel: { name: 'Deep Embers', text: 'Your skills hit 15% harder.', max: 4, from: 20 },
  bulwark: { name: 'Bulwark', text: 'Your wards take a third more harm for you.', max: 3, from: 20 },
  hunter: { name: 'Giant-feller', text: 'Hit bosses and named beasts 10% harder.', max: 3, from: 24 },
  finisher: { name: 'Last Word', text: 'Hit foes who are nearly down 25% harder.', max: 2, from: 28 },
  titan: { name: 'Mountain’s Share', text: '6% more health.', max: 4, from: 32 },
  paragon: { name: 'Legend', text: '2% more damage and health. There is no end to it.', max: 999 },
  song: { name: 'Marching Song', text: 'Move 12% faster.', max: 1, charm: true },
  beloved: { name: 'Held Dear', text: '10% more health, and those who fight beside you hit half as hard again.', max: 1, charm: true },
  wildfire: { name: 'Wildfire', text: 'Your critical blows set foes alight for three seconds.', max: 1, build: true },
  pyre: { name: 'Chain of Lanterns', text: 'Whatever you kill bursts, and hurts what was standing next to it.', max: 1, build: true },
  embers: { name: 'Hot Footprints', text: 'Every dodge leaves a burst of embers where you were.', max: 1, build: true },
  ghost: { name: 'Not Quite There', text: 'Perfect dodges come much easier, and each one mends 6% of your health.', max: 1, build: true },
  answer: { name: 'The Last Laugh', text: 'The blow after a perfect dodge hits twice as hard, and all around you.', max: 1, build: true },
  encore: { name: 'Encore', text: 'One time in three, a skill is ready again at once.', max: 1, build: true },
  tempo: { name: 'Keeping Time', text: 'Every stroke that lands brings all your skills back a little sooner.', max: 1, build: true },
  showpiece: { name: 'Showing Off', text: 'Your weapon’s great stroke is ready twice as often.', max: 1, build: true },
  pack: { name: 'Never Alone', text: 'Whoever walks with you hits twice as hard. While they stand, you take 15% less harm.', max: 1, build: true },
  reaper: { name: 'Nothing to Lose', text: 'The more you are hurt, the harder you hit: up to 60% more.', max: 1, build: true },
  harvest: { name: 'Grave Goods', text: 'Every kill wraps you in a ward worth 8% of your health.', max: 1, build: true },
  renown: { name: 'A Name That Carries', text: 'Hit 4% harder for every rank of Trust, and every rank of Dread.', max: 1, build: true },
  feared: { name: 'No Last Words', text: 'Ordinary foes left with less than a fifth of their health fall at once.', max: 1, charm: true },
};
export const wardenOf = (w: World) => 1 + 0.4 * w.players.reduce((n, p) => Math.max(n, count(p, 'warden')), 0);
export const xpNeeded = (level: number) => 50 + level * 40 + 12 * Math.max(0, level - 12) ** 2 + 22 * Math.max(0, level - 40) ** 2;

export function refit(w: World, p: Player) { const max = maxHp(p, w); if (max > p.max) p.hp += max - p.max; p.max = max; p.hp = Math.min(p.hp, max); }

const BUILDS = Object.keys(PERKS).filter((id) => PERKS[id].build);
/** How many more ways of fighting you have earned than you have chosen. */
const owed = (p: Player) => Math.min(BUILDS.length, Math.floor(p.level / 8)) - BUILDS.filter((id) => p.perks.includes(id)).length;
export function offer(w: World, p: Player) {
  if (p.offer.length) return;
  if (owed(p) > 0) {
    const pool = BUILDS.filter((id) => !p.perks.includes(id));
    while (p.offer.length < 3 && pool.length) p.offer.push(pool.splice(Math.floor(nextRandom(w) * pool.length), 1)[0]);
    return;
  }
  if (!p.pending) return;
  const pool = Object.keys(PERKS).filter((id) => !PERKS[id].charm && !PERKS[id].build && id !== 'paragon' && (PERKS[id].from ?? 0) <= p.level && count(p, id) < PERKS[id].max);
  while (p.offer.length < 3 && pool.length) p.offer.push(pool.splice(Math.floor(nextRandom(w) * pool.length), 1)[0]);
  if (p.offer.length < 3) p.offer.push('paragon');
}
export function takePerk(w: World, p: Player, id: string) {
  if (!p.offer.includes(id)) return;
  p.perks.push(id); p.offer = []; if (!PERKS[id].build) p.pending--; refit(w, p); offer(w, p); w.rev++;
}
export function gainXp(w: World, p: Player, n: number) {
  p.xp += Math.round(n * (1 + 0.2 * count(p, 'scholar')) * luckOf(p));
  while (p.xp >= xpNeeded(p.level)) {
    p.xp -= xpNeeded(p.level); p.level++; p.pending++;
    refit(w, p); p.hp = p.max;
    const learned = SKILLS.find((s) => s.level === p.level);
    emit(w, 'level', p, { slot: p.slot, text: learned ? `Level ${p.level}! New skill: ${learned.name}` : `Level ${p.level}! Choose a perk.` }); w.rev++;
  }
  offer(w, p);
}

/* ───────────── gear and the bag ───────────── */

/** How fine a thing the forges can make. */
export const forgeTier = (w: World) => Math.min(TOP_TIER, Math.max(1, w.chapter));

/** Put a new thing in the bag. A full bag breaks down the plainest thing instead of losing the best. */
export function give(w: World, p: Player, item: Item, at: Point = p) {
  if (!p.gear[item.slot]) { p.gear[item.slot] = item; refit(w, p); }
  else {
    p.bag.push(item);
    if (p.bag.length > BAG_SIZE) {
      const junk = p.bag.filter((x) => !x.keep && !x.of).sort((a, b) => a.rarity - b.rarity || a.tier - b.tier)[0] ?? item;
      salvage(w, p, junk.id);
      emit(w, 'toast', p, { slot: p.slot, text: `Bag full: broke down ${itemName(junk)}` });
    }
  }
  emit(w, 'loot', at, { slot: p.slot, n: item.rarity, text: `${itemName(item)}${p.bag.includes(item) && isUpgrade(p.gear, item) ? ' ▲ upgrade' : ''}` });
  w.rev++;
}
export const loot = (w: World, p: Player, r: Recipe, at: Point = p) => give(w, p, makeItem(w, w.nextId++, r), at);
export const treasure = (w: World, p: Player, key: string, at: Point = p) => give(w, p, makeUnique(w.nextId++, key), at);

export function equip(w: World, p: Player, id: number) {
  const i = p.bag.findIndex((x) => x.id === id); if (i < 0) return false;
  const item = p.bag[i], was = p.gear[item.slot];
  p.gear[item.slot] = item;
  if (was) p.bag[i] = was; else p.bag.splice(i, 1);
  refit(w, p); w.rev++;
  return true;
}
export function salvage(w: World, p: Player, id: number) {
  const i = p.bag.findIndex((x) => x.id === id); if (i < 0) return false;
  for (const [r, n] of Object.entries(salvageYield(p.bag[i])) as [Res, number][]) p.mats[r] += n * (w.built.includes('bellows') ? 2 : 1);
  p.bag.splice(i, 1); w.rev++;
  return true;
}
/** What a merchant gives you for a thing. */
export const priceOf = (w: World, i: Item, p?: Player) => Math.round(sellValue(i) * (w.built.includes('harbour') ? 1.5 : 1) * (p && rankOf(p, 'trust') >= 2 ? 1.25 : 1));
/** What a merchant asks of you: a little less of a friend, and a good deal less of someone they are afraid of. */
export const askOf = (p: Player, price: number) => Math.round(price * (rankOf(p, 'trust') >= 2 ? 0.9 : 1) * (rankOf(p, 'dread') >= 2 ? 0.67 : 1));
/** Something no better than what you wear. Named treasures, and what you have marked to keep, never are. */
export const isSpare = (p: Player, i: Item) => !i.keep && !i.unique && !i.of && !!p.gear[i.slot] && power(i) <= power(p.gear[i.slot]!);
/** Sell any number of things at once. The last sale is remembered, so it can be taken back. */
export function sell(w: World, p: Player, ids: number[]) {
  const items = p.bag.filter((i) => ids.includes(i.id)); if (!items.length) return false;
  const coin = items.reduce((n, i) => n + priceOf(w, i, p), 0);
  p.bag = p.bag.filter((i) => !items.includes(i)); p.coin += coin; p.sold = { items, coin }; w.rev++;
  emit(w, 'coin', p, { slot: p.slot, text: `Sold ${items.length > 1 ? `${items.length} things` : itemName(items[0])} for ${coin} coin` });
  return true;
}
export const canUnsell = (p: Player) => !!p.sold && p.coin >= p.sold.coin && p.bag.length + p.sold.items.length <= BAG_SIZE;
/** Hand the coin back and have the last sale returned. */
export function unsell(w: World, p: Player) {
  if (!p.sold || !canUnsell(p)) return false;
  p.coin -= p.sold.coin; p.bag.push(...p.sold.items); delete p.sold; w.rev++;
  emit(w, 'coin', p, { slot: p.slot });
  return true;
}
/** Mark a thing to be kept: never offered for sale, and never broken down with the rest. */
export function setKeep(w: World, p: Player, id: number, on: boolean) {
  const item = findItem(p, id); if (!item) return;
  if (on) item.keep = true; else delete item.keep;
  w.rev++;
}
/** What goes when you break down everything plain at once: common things, and Fine ones you have no use for. */
export const junkOf = (p: Player) => p.bag.filter((x) => !x.keep && (x.rarity === 0 || (x.rarity === 1 && !isUpgrade(p.gear, x))));
export function salvageJunk(w: World, p: Player) { for (const i of junkOf(p)) salvage(w, p, i.id); }
export const findItem = (p: Player, id: number) => p.bag.find((x) => x.id === id) ?? (Object.values(p.gear) as (Item | null)[]).find((x) => x?.id === id) ?? null;
export function canTemper(w: World, p: Player, item: Item) {
  const c = temperCost(item);
  return item.plus < maxPlus(w.deep.best) && item.tier <= forgeTier(w) && p.coin >= c.coin && canPay(p, c.mats);
}
export function temper(w: World, p: Player, id: number) {
  const item = findItem(p, id); if (!item || !canTemper(w, p, item)) return false;
  const c = temperCost(item);
  p.coin -= c.coin; pay(p, c.mats); item.plus++; refit(w, p); w.rev++;
  emit(w, 'craft', p, { slot: p.slot, text: `Tempered: ${itemName(item)}` });
  return true;
}

export function canReforge(p: Player, item: Item) {
  const c = reforgeCost(item);
  return canChange(item) && p.coin >= c.coin && canPay(p, c.mats);
}
/** Have a thing's bonuses drawn again. The rest of it stays as it was. */
export function reforge(w: World, p: Player, id: number) {
  const item = findItem(p, id); if (!item || !canReforge(p, item)) return false;
  const c = reforgeCost(item);
  p.coin -= c.coin; pay(p, c.mats); item.affix = rerolled(w, item); refit(w, p); w.rev++;
  emit(w, 'craft', p, { slot: p.slot, text: `Reforged: ${itemName(item)}` });
  return true;
}

export function craft(w: World, p: Player, slot: Slot, tier: number, type: Item['type'] = 'sword') {
  if (tier < 1 || tier > forgeTier(w)) return false;
  const cost = forgeCost(slot, tier);
  if (!canPay(p, cost)) return false;
  pay(p, cost);
  const item = makeItem(w, w.nextId++, { slot, type, tier, rarity: 1 });
  // What you ask the forge for is what you want to wear, unless what you have is plainly better.
  const worn = p.gear[slot], wear = !worn || isUpgrade(p.gear, item) || tier > worn.tier;
  p.bag.push(item);
  if (wear) equip(w, p, item.id);
  else if (p.bag.length > BAG_SIZE) salvage(w, p, item.id);
  emit(w, 'craft', p, { slot: p.slot, text: `You forged: ${itemName(item)}` }); w.rev++;
  return true;
}
export function brew(w: World, p: Player) {
  if (p.potions >= maxPotions(w) || !canPay(p, POTION_COST)) return false;
  pay(p, POTION_COST); p.potions++; emit(w, 'craft', p, { slot: p.slot, text: 'Healing draught brewed' }); w.rev++;
  return true;
}
export function build(w: World, p: Player, id: string) {
  const work = WORKS[id];
  if (!work || w.built.includes(id) || w.chapter < work.from || !canPay(p, work.cost)) return false;
  pay(p, work.cost); w.built.push(id); w.rev++;
  note(w, `${p.name} raised the ${work.name.toLowerCase()}.`, 'good');
  emit(w, 'craft', p, { text: `${work.name} built` });
  for (const q of w.players) { refit(w, q); gainXp(w, q, 30 * work.from); }
  praise(w, p, 3);
  if (id === 'yard') for (const a of w.actors) if (a.job === 'guard' && a.land === undefined && !a.dead) { a.max += 50; a.hp += 50; }
  return true;
}
export function drink(w: World, p: Player) {
  if (p.potions <= 0 || p.potionT > 0 || p.hp >= p.max || p.downT > 0) return;
  p.potions--; p.potionT = 1.5;
  p.hp = Math.min(p.max, p.hp + Math.round((45 + p.max * 0.3) * (1 + 0.5 * count(p, 'apothecary'))));
  emit(w, 'drink', p, { slot: p.slot });
}

/* ───────────── the merchant ───────────── */

export interface Ware { key: string; item: Item; price: number; sold: boolean }
/** What is for sale today: three things, or five once there is a dock. The same day shows the same goods. */
export function wares(w: World, p: Player): Ware[] {
  const s = { rng: [...w.seed].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, day(w) * 977 + 13) };
  const tier = forgeTier(w), fine = w.built.includes('market') ? 1 : 0;
  return (w.built.includes('harbour') ? [0, 1, 2, 3, 4] : [0, 1, 2]).map((i) => {
    const slot = i === 0 ? 'weapon' : pick(s, ['helm', 'armour', 'charm'] as const);
    const item = makeItem(s, -(day(w) * 10 + i + 1), { slot, tier, rarity: (nextRandom(s) < 0.2 + 0.3 * fine ? 2 : 1) });
    const key = `ware:${day(w)}:${i}:${p.name}`;
    return { key, item, price: askOf(p, sellValue(item) * 5), sold: w.opened[key] !== undefined };
  });
}
export function buy(w: World, p: Player, index: number) {
  const ware = wares(w, p)[index];
  if (!ware || ware.sold || p.coin < ware.price || p.bag.length >= BAG_SIZE) return false;
  p.coin -= ware.price; w.opened[ware.key] = w.time + 1.2;
  give(w, p, { ...ware.item, id: w.nextId++ });
  return true;
}
export const DRAUGHT_PRICE = 15;
export function buyDraught(w: World, p: Player) {
  const price = askOf(p, DRAUGHT_PRICE);
  if (p.coin < price || p.potions >= maxPotions(w)) return false;
  p.coin -= price; p.potions++; w.rev++;
  emit(w, 'coin', p, { slot: p.slot });
  return true;
}

/* ───────────── the campaign ───────────── */

export type Step =
  | { k: 'shout'; title: string; hint: string }
  | { k: 'forge'; title: string; hint: string }
  | { k: 'weapon' | 'armour'; tier: number; title: string; hint: string }
  | { k: 'work'; id: string; title: string; hint: string }
  | { k: 'bell'; night: number; title: string; hint: string }
  | { k: 'favours'; n: number; title: string; hint: string }
  | { k: 'reach'; land: number; title: string; hint: string }
  | { k: 'help'; land: number; n: number; title: string; hint: string }
  | { k: 'slay'; land: number; n: number; title: string; hint: string }
  | { k: 'lamps'; land: number; n: number; title: string; hint: string }
  | { k: 'hold'; land: number; n: number; title: string; hint: string }
  | { k: 'walk'; land: number; title: string; hint: string }
  | { k: 'deep'; n: number; title: string; hint: string }
  | { k: 'boss'; boss: BossKind; title: string; hint: string };

export const CHAPTERS: { name: string; intro: string; steps: Step[] }[] = [
  {
    name: 'The Howling Wood', intro: 'Something huge leads the wolves. Arm yourself, fence the village, and go after it.',
    steps: [
      { k: 'shout', title: 'Somebody is shouting', hint: 'Just past the houses. Follow the gold arrow.' },
      { k: 'forge', title: 'Visit the forge', hint: 'The smith is in the village. Follow the gold arrow.' },
      { k: 'weapon', tier: 1, title: 'Forge a better weapon', hint: 'Strike fallen timber for wood. Wolves leave pelts.' },
      { k: 'favours', n: 2, title: 'Make a name in the village', hint: 'Do favours for those with a ! above them. Or demand tribute: that settles things too, two for one.' },
      { k: 'work', id: 'palisade', title: 'Raise a palisade', hint: 'Gather wood, then use the hearth.' },
      { k: 'boss', boss: 'greyjaw', title: 'Hunt Old Greyjaw', hint: 'Deep in the forest. Dodge when it charges.' },
    ],
  },
  {
    name: 'The Chief’s Due', intro: 'With the great wolf gone, the bandits grow bold. The quarry holds iron, if you can take it.',
    steps: [
      { k: 'weapon', tier: 2, title: 'Forge an iron weapon', hint: 'Mine iron at the quarry. Watch for archers.' },
      { k: 'work', id: 'tower', title: 'Build a watchtower', hint: 'Wood and stone, then use the hearth.' },
      { k: 'favours', n: 5, title: 'Bring the village to heel, or to your side', hint: 'Five favours in all, or make them pay you: tribute counts by halves.' },
      { k: 'armour', tier: 2, title: 'Forge iron mail', hint: 'Iron and pelts, at the forge.' },
      { k: 'boss', boss: 'chief', title: 'Cross the river and end the chief', hint: 'When the ground marks, get clear.' },
    ],
  },
  {
    name: 'What Sleeps Below', intro: 'The chief was digging in the ruins. The sealed door stands open, and the dead are walking out.',
    steps: [
      { k: 'weapon', tier: 3, title: 'Forge an ember weapon', hint: 'Ember shards lie in the ruins, and in the dead.' },
      { k: 'favours', n: 8, title: 'Settle every debt', hint: 'Settle what you can before the night: eight favours in all, or tribute, or jobs from the camp.' },
      { k: 'bell', night: 0, title: 'Hold the long night', hint: 'When you are ready, ring the bell at the hearth.' },
      { k: 'boss', boss: 'king', title: 'Put the Hollow King to rest', hint: 'He waits in the ruins. Watch the ground.' },
    ],
  },
  {
    name: 'Silk and Thorn', intro: 'With the valley quiet, the old roads open. Beyond the forest, Thornrest has been calling for help.',
    steps: [
      { k: 'reach', land: 0, title: 'Find Thornrest', hint: 'North past the forest. Press M to see the way.' },
      { k: 'slay', land: 0, n: 12, title: 'Thin the Thornwood', hint: 'Tuskers charge. Spiders are quick.' },
      { k: 'help', land: 0, n: 2, title: 'Help the folk of Thornrest', hint: 'Two favours, for those with a ! there.' },
      { k: 'weapon', tier: 4, title: 'Forge a thornsteel weapon', hint: 'Silk from spiders and cocoons, and iron.' },
      { k: 'boss', boss: 'broodmother', title: 'Burn out the Broodmother', hint: 'At the far end of the wood. Keep moving.' },
    ],
  },
  {
    name: 'The Drowned Parish', intro: 'Downhill from the farms the ground turns to water, and the water has a mother.',
    steps: [
      { k: 'reach', land: 1, title: 'Find Stiltwater', hint: 'Past the farms. Your waystones will carry you home.' },
      { k: 'help', land: 1, n: 2, title: 'Help the folk of Stiltwater', hint: 'Two favours there.' },
      { k: 'walk', land: 1, title: 'See a traveller safely to Stiltwater', hint: 'They are waiting out on the lair road. Stay close, and mind the toads.' },
      { k: 'armour', tier: 5, title: 'Forge a scale hauberk', hint: 'Scales from the fen.' },
      { k: 'boss', boss: 'miremother', title: 'Face Grandmother Mire', hint: 'She is slow, and very patient.' },
    ],
  },
  {
    name: 'The Hoarfather', intro: 'Something tall is walking the snow above the quarry, and the avalanches follow it down.',
    steps: [
      { k: 'reach', land: 2, title: 'Climb to Highwatch', hint: 'Beyond the quarry.' },
      { k: 'slay', land: 2, n: 14, title: 'Break the rime packs', hint: 'Wraiths throw cold. Brutes slam the ground.' },
      { k: 'help', land: 2, n: 3, title: 'Help the folk of Highwatch', hint: 'Three favours there.' },
      { k: 'weapon', tier: 6, title: 'Forge a rimeforged weapon', hint: 'Rime crystals and scales.' },
      { k: 'boss', boss: 'giant', title: 'Bring down the Hoarfather', hint: 'When both arms rise, be far away.' },
    ],
  },
  {
    name: 'Ash on the Wind', intro: 'Past the bandit camp the ground still smokes, and something there has finally woken.',
    steps: [
      { k: 'reach', land: 3, title: 'Cross the Waste to Kilnhold', hint: 'Past the river and the camp.' },
      { k: 'help', land: 3, n: 3, title: 'Help the folk of Kilnhold', hint: 'Three favours there.' },
      { k: 'hold', land: 3, n: 3, title: 'Hold the gate of Kilnhold', hint: 'The burnt company is marching on it. Be there first.' },
      { k: 'armour', tier: 7, title: 'Forge obsidian plate', hint: 'Obsidian from the Waste.' },
      { k: 'boss', boss: 'drake', title: 'Slay Vyrakka, the Ash Drake', hint: 'The last of its kind. It charges and it rains fire.' },
    ],
  },
  {
    name: 'The Pale Crown', intro: 'Every old thing you have ended had the same master. He is putting on his crown.',
    steps: [
      { k: 'reach', land: 4, title: 'Find the Last Lantern', hint: 'Beyond the ruins.' },
      { k: 'slay', land: 4, n: 18, title: 'Break the barrow guard', hint: 'Strike between their blows.' },
      { k: 'weapon', tier: 8, title: 'Forge a barrowbane weapon', hint: 'Old bones and obsidian.' },
      { k: 'bell', night: 1, title: 'Hold the last night', hint: 'They will come for the village first. Ring the bell at the hearth.' },
      { k: 'boss', boss: 'regent', title: 'Unmake the Pale Regent', hint: 'Everything you have learned.' },
    ],
  },
  {
    name: 'The Last Week of Autumn', intro: 'The Regent was holding more than a crown. With him gone the mountains have let go, and orange leaves are blowing out of a gap behind the Broodmother’s lair.',
    steps: [
      { k: 'reach', land: 5, title: 'Go through the pass to Harrowmere', hint: 'Past the forest and the old nest, straight on into the mountains.' },
      { k: 'lamps', land: 5, n: 2, title: 'Light two of the old lamps', hint: 'Each one makes everyone a little stronger, for good. The land is calmer near them.' },
      { k: 'slay', land: 5, n: 14, title: 'Quiet the tall grass', hint: 'Stags charge in a line. Lions do not wait.' },
      { k: 'work', id: 'stables', title: 'Raise the stables', hint: 'Wood and amber, then use the hearth. After that, you ride.' },
      { k: 'weapon', tier: 9, title: 'Forge an ambergold weapon', hint: 'Amber from the Amberwold, and old bones.' },
      { k: 'boss', boss: 'hart', title: 'Release the Hart King', hint: 'He brings the herd with him. Go sideways.' },
    ],
  },
  {
    name: 'Eleven Ships', intro: 'There is warm sand in the fen. Behind Grandmother Mire’s pool lies a shore that nobody drew on any map, and something there collects ships.',
    steps: [
      { k: 'reach', land: 6, title: 'Follow the sand to Gullhaven', hint: 'Behind the old pool in Mirefen.' },
      { k: 'help', land: 6, n: 2, title: 'Help the folk of Gullhaven', hint: 'Two favours there.' },
      { k: 'walk', land: 6, title: 'See the last shipwright to Gullhaven', hint: 'Out on the lair road, among the wrecks. Crabs hit with both claws.' },
      { k: 'deep', n: 1, title: 'See what is under the ruins', hint: 'The drowned all talk of a door with stairs behind it. You know where that is.' },
      { k: 'armour', tier: 10, title: 'Forge a coral cuirass', hint: 'Coral and scales.' },
      { k: 'boss', boss: 'wreckback', title: 'Sink Old Wreckback', hint: 'When the sand boils in a ring, leave the ring.' },
    ],
  },
  {
    name: 'Mother of Weather', intro: 'Thunder over the quarry, and no clouds. Something above the Hoarfather’s pass has been hatching storms.',
    steps: [
      { k: 'reach', land: 7, title: 'Climb to Kitesrest', hint: 'Behind the Hoarfather’s seat in Frostreach.' },
      { k: 'slay', land: 7, n: 18, title: 'Break the screaming flight', hint: 'Harpies throw the wind. Golems slam.' },
      { k: 'lamps', land: 7, n: 3, title: 'Light three lamps in the storm', hint: 'Lightning leaves the ground near a lit lamp alone.' },
      { k: 'weapon', tier: 11, title: 'Forge a stormforged weapon', hint: 'Stormglass and iron.' },
      { k: 'boss', boss: 'roc', title: 'Ground the Storm Roc', hint: 'Watch for the marks. Most of it comes from above.' },
    ],
  },
  {
    name: 'The Last Shift', intro: 'The ground ticks past the bandit camp. Behind the drake’s crater a works the size of a city has been running all night, for eighty years, with nobody in it.',
    steps: [
      { k: 'reach', land: 8, title: 'Clock in at Cogwell', hint: 'Behind the crater in the Cinder Waste.' },
      { k: 'help', land: 8, n: 3, title: 'Help the folk of Cogwell', hint: 'Three favours there.' },
      { k: 'hold', land: 8, n: 3, title: 'Hold the gate of Cogwell', hint: 'The night shift wants in. Wasps are quick. Sentries are not.' },
      { k: 'armour', tier: 12, title: 'Forge a brass harness', hint: 'Brass and obsidian.' },
      { k: 'boss', boss: 'colossus', title: 'Stop the Foreman', hint: 'Steam comes up in a cross. Stand in the corners.' },
    ],
  },
  {
    name: 'The Unlit', intro: 'The stars over the barrows are going out. What the Regent feared, and what the lamps were lit against, has woken up hungry.',
    steps: [
      { k: 'reach', land: 9, title: 'Find the Orrery', hint: 'Behind the Regent’s throne in the Barrowlands.' },
      { k: 'slay', land: 9, n: 20, title: 'Push back the dark', hint: 'Titans slam. Seers aim for your feet.' },
      { k: 'lamps', land: 9, n: 5, title: 'Light every lamp in Starfall', hint: 'All five. It cannot see past them.' },
      { k: 'weapon', tier: 13, title: 'Forge a starmetal weapon', hint: 'Starmetal and brass.' },
      { k: 'bell', night: 2, title: 'Hold the dark night', hint: 'It will come for the hearth, because the hearth is bright. Ring the bell.' },
      { k: 'boss', boss: 'unlit', title: 'Face the Unlit', hint: 'Run at the dark. It does not expect that.' },
    ],
  },
];
/** The chapter that opens the passes to the far lands. */
export const PASSES = 9;
export const passesOpen = (w: World) => w.chapter >= PASSES;
export const currentStep = (w: World): Step | null => CHAPTERS[w.chapter - 1]?.steps[w.step] ?? null;

/** How many villager quests have been finished, whoever did them, and whatever else counts as much. */
export const favoursDone = (w: World, land?: number) => Object.entries(w.stories).reduce((n, [id, st]) => {
  const a = byId(w, id);
  return n + (land === undefined || a?.land === land ? st.stage >> 1 : 0);
}, 0) + (land === undefined ? Object.values(w.deeds).reduce((n, d) => n + d, 0) : w.deeds[land] ?? 0);
/** Those with something to ask or to be handed, so the arrow can point at them. */
const waiting = (w: World, p: Player) => w.actors.filter((a) => { const q = questOf(w, a, p); return q && q.state !== 'doing'; });

export function nextStep(w: World) {
  const chapter = CHAPTERS[w.chapter - 1];
  if (!chapter) return;
  const was = chapter.steps[w.step];
  w.step++; w.tally = 0; w.rev++;
  for (const p of w.players) gainXp(w, p, 40 * w.chapter);
  if (w.step < chapter.steps.length) { emit(w, 'goal', { x: 0, z: 0 }, { text: `Done: ${was.title}` }); return; }
  w.chapter++; w.step = 0;
  note(w, `${chapter.name} is over.`, 'good');
  if (w.chapter > CHAPTERS.length) {
    note(w, 'The stars came out again over Starfall, one at a time. There is still a door in the ruins, and nobody has found the bottom of the stairs.', 'good');
    emit(w, 'won', { x: 0, z: 0 }, { text: 'The stars come out again' });
  } else {
    if (w.chapter === 4) note(w, 'The old roads are open. Five lands lie beyond the valley.', 'good');
    if (w.chapter === PASSES) note(w, 'The mountains have let go. There is a pass behind each of the old lairs, and a far country behind each pass.', 'good');
    emit(w, 'chapter', { x: 0, z: 0 }, { text: `Chapter ${w.chapter}: ${CHAPTERS[w.chapter - 1].name}` });
  }
}

/** Tick off whatever the players have managed. */
export function progress(w: World) {
  const s = currentStep(w);
  if (!s) return;
  const m = makeMap(w.seed);
  // If the dead or departed have left too few favours to do, do not hold the story up.
  const stuck = (land?: number) => w.players.length > 0 && !w.actors.some((a) => (land === undefined || a.land === land) && w.players.some((p) => questOf(w, a, p)));
  if (s.k === 'forge') { if (w.players.some((p) => dist(p, m.places.smithy) < 4)) nextStep(w); }
  else if (s.k === 'weapon' || s.k === 'armour') { if (w.players.some((p) => (p.gear[s.k as 'weapon' | 'armour']?.tier ?? 0) >= s.tier)) nextStep(w); }
  else if (s.k === 'work') { if (w.built.includes(s.id)) nextStep(w); }
  else if (s.k === 'favours') { if (favoursDone(w) >= s.n || stuck()) nextStep(w); }
  else if (s.k === 'reach') { if (w.players.some((p) => dist(p, m.stations[s.land].at) < 14)) nextStep(w); }
  else if (s.k === 'help') { if (favoursDone(w, s.land) >= s.n || stuck(s.land)) nextStep(w); }
  else if (s.k === 'slay' || s.k === 'deep') { if (w.tally >= s.n) nextStep(w); }
  else if (s.k === 'lamps') { if (lampsLit(w, s.land) >= s.n) nextStep(w); }
  else if (s.k === 'boss' && w.actors.some((a) => a.kind === s.boss && a.dead && !a.deep)) nextStep(w);
}

/* ───────────── the old lamps ───────────── */

/** How many lamps burn, everywhere or in one land. */
export const lampsLit = (w: World, land?: number) => { const all = makeMap(w.seed).lamps; return w.lit.filter((i) => land === undefined || all[i]?.land === land).length; };
export function lightLamp(w: World, p: Player, i: number) {
  const m = makeMap(w.seed), lamp = m.lamps[i];
  if (!lamp || w.lit.includes(i)) return false;
  const land = LANDS[lamp.land];
  w.lit.push(i); w.rev++;
  for (const o of w.players) { refit(w, o); o.hp = o.max; o.coin += land.level * 6; gainXp(w, o, xpAt(land.level) * 5); }
  const n = lampsLit(w, lamp.land), all = m.lamps.filter((l) => l.land === lamp.land).length;
  emit(w, 'lamp', lamp, { text: `Lamp lit, ${n} of ${all} here. Everyone is 1% stronger.` });
  if (n === all) {
    note(w, `Every lamp in ${land.name} is burning.`, 'good');
    for (const o of w.players) loot(w, o, { slot: 'charm', tier: land.id + 4, rarity: 3 }, lamp);
  }
  return true;
}

/* ───────────── where to find things ───────────── */

/** What leaves each material behind. */
const DROPPERS = Object.fromEntries(RES.map((r) => [r, (Object.keys(FOES) as Kind[]).filter((k) => FOES[k].drop === r && k !== 'villager')])) as Record<Res, Kind[]>;
const closest = <T extends Point>(list: T[], from: Point): T | null => { let best: T | null = null, bd = Infinity; for (const t of list) { const d = dist(t, from); if (d < bd) { bd = d; best = t; } } return best; };
const campsOf = (m: GameMap, kinds: Kind[]) => m.camps.filter((c) => c.kinds.some((k) => kinds.includes(k)));

/** Nobody turns up at a camp while a player is standing this close to it. */
export const CAMP_CLEAR = 20;
/** Days a camp lies empty once its band has come out, and the shorter rest while someone is after what lives there. */
export const CAMP_REST = 0.5;
const HUNT_REST = 0.05;

/** What someone is after right now, for a favour, a bounty or the story. */
export function hunted(w: World): Set<Kind> {
  const out = new Set<Kind>();
  const add = (k: Kind) => { out.add(k); if (k === 'wolf') out.add('dire'); if (k === 'bandit') out.add('archer'); };
  for (const [id, st] of Object.entries(w.stories)) {
    const a = st.stage % 2 ? byId(w, id) : undefined, task = a && taleOf(a)?.parts[st.stage >> 1]?.task;
    if (task?.k === 'hunt' && st.have < task.n) add(task.foe);
  }
  for (const b of w.bounties) if (b.taken && b.kind === 'cull') add(b.foe!);
  const s = currentStep(w);
  if (s?.k === 'slay') LANDS[s.land].mobs.forEach(add);
  return out;
}
/** Whether a camp's band may come out again. */
export const campReady = (w: World, c: Camp, sought = hunted(w)) => (w.camps[c.id] ?? 0) - (c.kinds.some((k) => sought.has(k)) ? CAMP_REST - HUNT_REST : 0) <= w.time;
/**
 * The camp to send someone to: the nearest that will have its band out as they walk up. An emptied one,
 * or one they are already standing in, would only leave them waiting at nothing.
 */
function campToVisit(w: World, camps: Camp[], from: Point): Camp | null {
  const sought = hunted(w), away = camps.filter((c) => !w.players.some((p) => dist(p, c) <= CAMP_CLEAR));
  return closest(away.filter((c) => campReady(w, c, sought)), from) ?? away.sort((a, b) => (w.camps[a.id] ?? 0) - (w.camps[b.id] ?? 0))[0] ?? null;
}
function homeOf(w: World, kind: Kind, from: Point): Point {
  const m = makeMap(w.seed), camp = campToVisit(w, campsOf(m, [kind]), from);
  if (camp) return camp;
  return kind === 'bandit' || kind === 'archer' ? m.places.camp : kind === 'hollow' ? m.places.ruins : m.places.forest;
}
/** The nearest place to get a material. */
export function sourceOf(w: World, res: Res, p: Point): Point {
  const node = closest(w.nodes.filter((n) => n.kind === res && nodeOpen(w, n)), p);
  const beast = closest(w.actors.filter((a) => !a.dead && !a.raid && DROPPERS[res].includes(a.kind)), p);
  if (node && (!beast || dist(node, p) <= dist(beast, p))) return node;
  if (beast) return beast;
  return DROPPERS[res].length ? homeOf(w, DROPPERS[res][0], p) : p;
}

/** For a step that wants favours: whose favour the arrow is leading you on. */
function favourLead(w: World, p: Player) {
  const s = currentStep(w);
  if (s?.k !== 'favours' && s?.k !== 'help') return null;
  const mine = (a: Actor) => (s.k === 'help' ? a.land === s.land : a.land === undefined);
  const asking = waiting(w, p).filter(mine).sort((a, b) => Number(questOf(w, b, p)!.state === 'ready') - Number(questOf(w, a, p)!.state === 'ready') || dist(a, p) - dist(b, p));
  // Something to hand in comes first, then a favour in hand, then whoever is asking.
  const a = asking[0] && questOf(w, asking[0], p)!.state === 'ready' ? asking[0] : w.actors.filter(mine).find((o) => questOf(w, o, p)?.state === 'doing') ?? asking[0];
  return a ? { a, q: questOf(w, a, p)! } : null;
}
/** For those who would sooner be feared: the nearest person the step has in mind who still has something to give. */
function shakeLead(w: World, p: Player): Actor | null {
  const s = currentStep(w);
  if ((s?.k !== 'favours' && s?.k !== 'help') || p.dread <= p.trust) return null;
  return closest(w.actors.filter((a) => (s.k === 'help' ? a.land === s.land : a.land === undefined) && !notPaying(w, a)), p);
}
/** What the arrow wants of you there, in words. People often stand by a bounty board, so say who. */
export function stepNote(w: World, p: Player): string | null {
  const staged = sceneNote(w);
  if (staged) return staged;
  const purse = shakeLead(w, p);
  if (purse) return `Demand tribute from ${purse.name}.`;
  const lead = favourLead(w, p);
  if (!lead) return null;
  const { a, q } = lead;
  if (q.state === 'ready') return `Go back to ${a.name}.`;
  if (q.state === 'offer') return `Talk to ${a.name}, who has a ! over them. Bounties do not count.`;
  return `For ${a.name}: ${taskText(q.part.task, q.have)}`;
}
/** Where the next step wants you, for the gold arrow. */
export function stepSpot(w: World, p: Player): Point | null {
  const s = currentStep(w), m = makeMap(w.seed);
  if (!s) return null;
  if (s.k === 'shout' || s.k === 'walk' || s.k === 'hold') return sceneSpot(w, m);
  if (s.k === 'forge') return m.places.smithy;
  if (s.k === 'reach') return m.stations[s.land].at;
  if (s.k === 'slay') {
    const near = closest(w.actors.filter((a) => !a.dead && !a.raid && a.side !== 'village' && inLand(m, a, s.land) && dist(a, p) < 60), p);
    return near ?? campToVisit(w, m.camps.filter((c) => c.land === s.land), p) ?? m.stations[s.land].at;
  }
  if (s.k === 'favours' || s.k === 'help') {
    const purse = shakeLead(w, p);
    if (purse) return purse;
    const lead = favourLead(w, p);
    if (!lead) return s.k === 'help' ? m.stations[s.land].at : null;
    return lead.q.state === 'doing' ? taskSpot(w, p, lead.a, lead.q.part.task) : lead.a;
  }
  if (s.k === 'bell') return closest(w.actors.filter((a) => a.raid && !a.dead), p) ?? m.places.hearth;
  if (s.k === 'deep') return m.places.ruins;
  if (s.k === 'lamps') return unlit(w, p, s.land);
  if (s.k === 'boss') return w.actors.find((a) => a.kind === s.boss && !a.dead && !a.deep) ?? bossSpot(w, s.boss);
  if (s.k === 'work') {
    const short = (Object.entries(WORKS[s.id].cost) as [Res, number][]).find(([r, n]) => p.mats[r] < n)?.[0];
    return short ? sourceOf(w, short, p) : m.places.hearth;
  }
  const slot = s.k as 'weapon' | 'armour';
  const short = (Object.entries(forgeCost(slot, s.tier)) as [Res, number][]).find(([r, n]) => p.mats[r] < n)?.[0];
  return short ? sourceOf(w, short, p) : smithSpot(w, p);
}
/** Where the gold arrow leads: the story's next step, or when it has none, whatever is most worth doing. */
export const goalOf = (w: World, p: Player): Point | null => (currentStep(w) ? stepSpot(w, p) : ideas(w, p)[0]?.at ?? null);
/** The nearest lamp that is still dark. */
export const unlit = (w: World, from: Point, land?: number) => closest(makeMap(w.seed).lamps.filter((l, i) => (land === undefined || l.land === land) && !w.lit.includes(i)), from);
/**
 * The way to somewhere far off. The far lands have one door each, so from outside one, or from another,
 * the next thing to walk to is a pass.
 */
export function signpost(m: GameMap, from: Point, to: Point): Point {
  const far = (q: Point) => { const s = landAt(m, q.x, q.z); return s?.land.far ? s : null; };
  const here = far(from), there = far(to);
  if (here === there) return to;
  // Just this side of the door, until you are in line with it.
  const s = here ?? there!, b = bearings(s, from.x, from.z), end = here ? FAR.gate - 8 : FAR.inner + 10;
  if (Math.abs(b.side) < FAR.pass - 1 && (here ? b.out < FAR.inner + 12 : b.out > FAR.gate - 14)) return { x: Math.sin(s.angle) * end, z: Math.cos(s.angle) * end };
  const mouth = here ? FAR.inner + 6 : FAR.gate - 10;
  return { x: Math.sin(s.angle) * mouth, z: Math.cos(s.angle) * mouth };
}

/** Things to be getting on with when the story is not asking for anything. There is always at least one. */
export interface Idea { title: string; hint: string; at: Point }
export function ideas(w: World, p: Player): Idea[] {
  const m = makeMap(w.seed), out: Idea[] = [];
  const back = (Object.entries(w.slain) as [BossKind, number][]).filter(([, t]) => w.time - t >= 2).map(([boss]) => ({ boss, at: bossSpot(w, boss) }));
  const echo = back.sort((a, b) => dist(a.at, p) - dist(b.at, p))[0];
  if (w.chapter >= 4) out.push({ title: w.deep.now ? `Hold the door: depth ${w.deep.now}` : w.deep.best ? `Go below the ruins (deepest: ${w.deep.best})` : 'Go below the ruins', hint: 'Every depth is harder and pays better. Every fifth lets the forge temper one step further.', at: m.places.ruins });
  if (echo) out.push({ title: `An echo has risen: ${FOES[echo.boss].name}`, hint: 'As strong as you are now, and carrying something worth the walk.', at: echo.at });
  const lamp = passesOpen(w) ? unlit(w, p) : null;
  if (lamp) out.push({ title: `Light the old lamps (${w.lit.length}/${m.lamps.length})`, hint: `The nearest dark one is in ${LANDS[lamp.land].name}.`, at: lamp });
  const work = Object.entries(WORKS).find(([id, k]) => !w.built.includes(id) && w.chapter >= k.from);
  if (work) out.push({ title: `Raise the ${work[1].name.toLowerCase()}`, hint: work[1].text, at: m.places.hearth });
  return out;
}
/** Where one task wants you. */
export function taskSpot(w: World, p: Player, a: Actor, t: Task): Point {
  const st = w.stories[a.id];
  if (t.k === 'fetch') return st?.carrier === undefined ? st?.at ?? a : a;
  if (t.k === 'hunt') {
    const want = (k: Kind) => k === t.foe || (t.foe === 'bandit' && k === 'archer') || (t.foe === 'wolf' && k === 'dire');
    return closest(w.actors.filter((o) => !o.dead && !o.raid && want(o.kind)), p) ?? homeOf(w, t.foe, p);
  }
  return p.mats[t.res] >= t.n ? a : sourceOf(w, t.res, p);
}
/** The nearest forge: the village smithy, or a waystation's. */
export function smithSpot(w: World, p: Point): Point {
  const m = makeMap(w.seed);
  return closest<Point>([m.places.smithy, ...w.actors.filter((a) => a.land !== undefined && taleOf(a)?.shop && a.job === 'smith' && w.ways.includes(LANDS[a.land!].key))], p)!;
}
const inLand = (m: GameMap, a: Point, land: number) => landAt(m, a.x, a.z)?.land.id === land;
export function bossSpot(w: World, boss: Kind): Point {
  const m = makeMap(w.seed);
  if (boss === 'greyjaw') return { x: m.places.forest.x * 1.18, z: m.places.forest.z * 1.18 };
  // His old seat is taken, so what is left of him keeps to the scrub behind it.
  if (boss === 'chief') return w.seat ? { x: m.places.camp.x * 1.25, z: m.places.camp.z * 1.25 } : m.places.camp;
  if (boss === 'king') return { x: m.places.ruins.x * 0.93, z: m.places.ruins.z * 0.93 };
  return m.stations.find((s) => s.land.boss === boss)!.lair;
}

/* ───────────── what can be struck ───────────── */

const NODE_YIELD: Record<NodeKind, number> = { wood: 5, stone: 5, iron: 4, herb: 3, shard: 3, silk: 4, scale: 4, frost: 4, obsidian: 4, bone: 4, amber: 4, coral: 4, storm: 4, brass: 4, star: 4 };
export const nodeOpen = (w: World, n: Node) => n.left > 0 && (n.kind !== 'iron' || w.chapter >= 2) && (n.kind !== 'shard' || w.chapter >= 3);

export function strikeNode(w: World, p: Player, n: Node) {
  const got = Math.min(n.left, 1 + count(p, 'gatherer'));
  n.left -= got; p.mats[n.kind] += got; gainXp(w, p, got);
  if (!n.left) n.back = w.time + 0.3;
  emit(w, 'gather', n, { slot: p.slot, id: n.kind, n: got, text: `+${got} ${RES_NAMES[n.kind]}` }); w.rev++;
}
export function regrow(w: World) {
  for (const n of w.nodes) if (!n.left && w.time >= n.back) { n.left = NODE_YIELD[n.kind]; w.rev++; }
}
export function makeNodes(w: World) {
  const m = makeMap(w.seed);
  w.nodes = m.nodes.map((n, i) => ({ id: i + 1, kind: n.kind, x: n.x, z: n.z, left: NODE_YIELD[n.kind], back: 0 }));
}

/* ───────────── chests ───────────── */

export const chestShut = (w: World, i: number) => (w.opened['chest:' + i] ?? 0) <= w.time;
export function openChest(w: World, p: Player, i: number) {
  const c = makeMap(w.seed).chests[i];
  if (!c || !chestShut(w, i)) return;
  w.opened['chest:' + i] = w.time + 3;
  const coin = Math.round((12 + c.tier * 9) * (1 + nextRandom(w)) * luckOf(p));
  p.coin += coin;
  emit(w, 'coin', c, { slot: p.slot, text: `A chest! +${coin} coin` });
  if (nextRandom(w) < 0.5) p.potions = Math.min(maxPotions(w), p.potions + 1);
  loot(w, p, { slot: pick(w, ['weapon', 'helm', 'armour', 'charm'] as const), tier: c.tier, rarity: rarityRoll(w, 0.5) }, c);
  for (const o of w.players) gainXp(w, o, 15 * c.tier);
}
/** Mostly plain, now and then something to shout about. `luck` leans it upward. */
export function rarityRoll(w: World, luck = 0): number {
  const n = nextRandom(w) + luck * 0.3;
  return n > 1.08 ? 4 : n > 0.97 ? 3 : n > 0.82 ? 2 : n > 0.5 ? 1 : 0;
}

/* ───────────── the bounty board ───────────── */

export const BOUNTY_LIMIT = 3;
const BEAST_NAMES = ['Old', 'Red', 'One-Eye', 'Grim', 'Mother', 'Black', 'Laughing', 'Starving', 'Scarred', 'Lame'];
const BEAST_TAILS = ['Fang', 'Jack', 'Tooth', 'Bristle', 'Hide', 'Widow', 'Grin', 'Claw', 'Morrow', 'Sorrow'];
/** How far out the board dares to send you. */
function reachOf(w: World): number[] {
  return LANDS.filter((l) => w.chapter >= l.chapter || w.ways.includes(l.key)).map((l) => l.id);
}
function postBounty(w: World, m: GameMap): Bounty {
  const lands = reachOf(w);
  const beyond = lands.length > 0 && nextRandom(w) < 0.85;
  const land = beyond ? lands[Math.max(0, lands.length - 1 - Math.floor(nextRandom(w) * nextRandom(w) * lands.length))] : -1;
  const mobs: MobKind[] = land >= 0 ? LANDS[land].mobs : (['wolf', 'bandit', 'dire', 'hollow'] as MobKind[]).slice(0, w.chapter >= 3 ? 4 : w.chapter >= 2 ? 3 : 2);
  const foe = pick(w, mobs), f = FOES[foe], where = land >= 0 ? LANDS[land].name : 'the valley';
  const tier = Math.max(1, f.tier), roll = nextRandom(w);
  const base = { id: w.nextId++, have: 0, taken: false, tier };
  if (roll < 0.4) {
    const camp = land >= 0 ? pick(w, m.camps.filter((c) => c.land === land)) : null;
    const spot = camp ?? (foe === 'bandit' ? m.places.camp : foe === 'hollow' ? m.places.ruins : m.places.forest);
    const name = `${pick(w, BEAST_NAMES)} ${pick(w, BEAST_TAILS)}`;
    return { ...base, kind: 'elite', foe, name, spot: { x: spot.x + range(w, -5, 5), z: spot.z + range(w, -5, 5) }, need: 1, title: `Wanted: ${name}, a ${f.name.toLowerCase()} of ${where}`, coin: f.coin * 8 + 40, xp: f.xp * 7, rarity: 2 };
  }
  if (roll < 0.8 || land < 0) {
    const need = 6 + Math.floor(nextRandom(w) * 7);
    return { ...base, kind: 'cull', foe, need, title: `Cull ${need} × ${f.name.toLowerCase()} in ${where}`, coin: f.coin * need + 20, xp: f.xp * Math.ceil(need / 2), rarity: 1 };
  }
  const res = pick(w, LANDS[land].nodes.slice(0, 2)) as Res, need = 8 + Math.floor(nextRandom(w) * 7);
  return { ...base, kind: 'gather', res, need, title: `Supplies: ${need} ${RES_NAMES[res]}`, coin: 30 + tier * need * 2, xp: tier * need * 6, rarity: 1 };
}
/** Work of the other sort, from the camp. It is as good as a favour wherever the story asks for one. */
function postJob(w: World, m: GameMap): Bounty {
  const level = w.players.reduce((n, p) => Math.max(n, p.level), 3), roll = nextRandom(w), tier = forgeTier(w), crew = w.players.some((p) => rankOf(p, 'dread') >= 4);
  const base = { id: w.nextId++, have: 0, taken: false, tier, camp: true };
  // One of each before two of either.
  const has = (k: Bounty['kind']) => w.bounties.some((b) => b.camp && !b.taken && b.kind === k);
  if (!has('raid') || (has('shake') && roll < 0.5)) {
    const roads = m.stations.filter((s) => reachOf(w).includes(s.land.id) && !s.land.far), to = roads.length && roll < 0.6 ? pick(w, roads).at : pick(w, [m.places.farm, m.places.quarry, m.places.forest]);
    const k = Math.hypot(to.x, to.z) > 100 ? range(w, 0.6, 0.78) : range(w, 1.05, 1.25), spot = { x: to.x * k + range(w, -6, 6), z: to.z * k + range(w, -6, 6) };
    dryOut(m.river, spot, 2);
    const need = crew ? 6 : 3;
    return { ...base, kind: 'raid', spot, name: 'Caravan guard', need, title: crew ? 'Lead a raid on the great caravan' : 'Rob a caravan on the road', coin: Math.round((50 + level * 14) * (crew ? 2.2 : 1)), xp: xpAt(level) * (crew ? 9 : 5), rarity: crew ? 3 : 2 };
  }
  const need = 2 + Math.floor(nextRandom(w) * 2);
  return { ...base, kind: 'shake', need, title: `Collect tribute from ${need} people`, coin: 30 + level * 9, xp: xpAt(level) * 4, rarity: 1 };
}
/** Keep the board full. Postings nobody has taken are swapped for new ones each dawn. */
export function fillBoard(w: World, fresh = false) {
  const m = makeMap(w.seed);
  if (fresh) w.bounties = w.bounties.filter((b) => b.taken);
  while (w.bounties.filter((b) => !b.taken && !b.camp).length < 4) { w.bounties.push(postBounty(w, m)); w.rev++; }
  while (campOpen(w) && w.bounties.filter((b) => !b.taken && b.camp).length < 3) { w.bounties.push(postJob(w, m)); w.rev++; }
}
export function takeBounty(w: World, id: number) {
  const b = w.bounties.find((x) => x.id === id);
  if (!b || b.taken || w.bounties.filter((x) => x.taken).length >= BOUNTY_LIMIT) return false;
  b.taken = true; w.rev++; fillBoard(w);
  return true;
}
export function dropBounty(w: World, id: number) {
  const b = w.bounties.find((x) => x.id === id && x.taken);
  if (!b) return false;
  w.bounties.splice(w.bounties.indexOf(b), 1);
  w.actors = w.actors.filter((a) => a.bounty !== id); w.rev++;
  return true;
}
export function payBounty(w: World, b: Bounty, by: Player) {
  w.bounties.splice(w.bounties.indexOf(b), 1);
  const rich = w.built.includes('beacon') ? 1.5 : 1;
  for (const p of w.players) {
    p.coin += Math.round(b.coin * rich * luckOf(p)); gainXp(w, p, Math.round(b.xp * rich));
    loot(w, p, { slot: pick(w, ['weapon', 'helm', 'armour', 'charm'] as const), tier: b.tier, rarity: Math.min(4, Math.max(b.rarity, rarityRoll(w, 0.6))) });
  }
  if (b.camp) { const s = currentStep(w); deed(w, 1, s?.k === 'help' ? s.land : undefined); earn(w, by, 'dread', 4); if (b.kind === 'raid') by.wanted += 1; }
  note(w, b.camp ? `${by.name} did a job for the camp: ${b.title.toLowerCase()}.` : `${by.name} collected a bounty: ${b.title}.`, b.camp ? 'bad' : 'good');
  emit(w, 'goal', by, { text: `${b.camp ? 'Job done' : 'Bounty paid'}: ${Math.round(b.coin * rich)} coin` });
  if (b.camp) fillBoard(w);
}
/** Hand over a supply bounty at the board. */
export function deliverBounty(w: World, p: Player, id: number) {
  const b = w.bounties.find((x) => x.id === id && x.taken);
  if (!b || b.kind !== 'gather' || p.mats[b.res!] < b.need) return false;
  p.mats[b.res!] -= b.need; payBounty(w, b, p);
  return true;
}
export function bountyKill(w: World, a: Actor, kind: Kind, by: Player) {
  for (const b of [...w.bounties]) {
    if (!b.taken) continue;
    if (b.kind === 'elite' && a.bounty === b.id) payBounty(w, b, by);
    else if (b.kind === 'raid' && a.bounty === b.id) { if (++b.have >= b.need) payBounty(w, b, by); else w.rev++; }
    else if (b.kind === 'cull' && b.foe === kind) { if (++b.have >= b.need) payBounty(w, b, by); else w.rev++; }
  }
}

/* ───────────── villagers’ own quests ───────────── */

export const taleOf = (a: Actor): Tale | undefined => (a.story === undefined ? undefined : TALES[a.story]);
export function taskText(t: Task, have: number): string {
  if (t.k === 'bring') return `Bring ${t.n} ${RES_NAMES[t.res]} (${Math.min(have, t.n)}/${t.n})`;
  if (t.k === 'hunt') return `Defeat ${t.n} × ${FOES[t.foe].name.toLowerCase()} (${Math.min(have, t.n)}/${t.n})`;
  const land = LANDS.find((l) => l.key === t.place)?.name.replace(/^The /, 'the ');
  const place = land ?? { forest: 'the forest', quarry: 'the quarry', ruins: 'the ruins', camp: 'the bandit camp', farm: 'the farms' }[t.place as 'farm'];
  return have ? `Take ${t.item} back` : `Find ${t.item} at ${place}`;
}

/** Where this villager's quest stands for this player. */
export function questOf(w: World, a: Actor, p: Player) {
  const tale = taleOf(a), st = w.stories[a.id];
  if (!tale || a.dead || a.side !== 'village' || a.kind !== 'villager') return null;
  const stage = st?.stage ?? 0, part = tale.parts[stage >> 1];
  if (!part) return null;
  if (stage % 2 === 0) return w.chapter >= part.from ? { part, tale, state: 'offer' as const, have: 0 } : null;
  const t = part.task;
  const have = t.k === 'bring' ? p.mats[t.res] : t.k === 'fetch' ? (st.carrier === undefined ? 0 : 1) : st.have;
  const ready = t.k === 'bring' ? have >= t.n : t.k === 'hunt' ? have >= t.n : st.carrier === p.slot;
  return { part, tale, state: ready ? ('ready' as const) : ('doing' as const), have };
}

export function acceptQuest(w: World, p: Player, a: Actor) {
  const q = questOf(w, a, p);
  if (q?.state !== 'offer') return;
  const st = (w.stories[a.id] ??= { stage: 0, have: 0 });
  st.stage++; st.have = 0; delete st.carrier; delete st.at;
  if (q.part.task.k === 'fetch') {
    const m = makeMap(w.seed), place = q.part.task.place;
    const station = m.stations.find((s) => s.land.key === place);
    if (station) {
      const camp = pick(w, m.camps.filter((c) => c.land === station.land.id && Math.hypot(c.x, c.z) > 140));
      st.at = { x: camp.x + range(w, -4, 4), z: camp.z + range(w, -4, 4) };
    } else {
      const c = m.places[place as 'farm'], off = place === 'farm' ? 11 : 6;
      st.at = { x: c.x + (nextRandom(w) - 0.5) * off, z: c.z + (nextRandom(w) - 0.5) * off };
    }
  }
  emit(w, 'quest', a, { text: taskText(q.part.task, 0), slot: p.slot }); w.rev++;
}

export function handIn(w: World, p: Player, a: Actor) {
  const q = questOf(w, a, p);
  if (q?.state !== 'ready') return;
  const st = w.stories[a.id];
  if (q.part.task.k === 'bring') p.mats[q.part.task.res] -= q.part.task.n;
  const index = st.stage >> 1;
  st.stage++; delete st.carrier; delete st.at; w.rev++;
  feel(a, playerKey(p), 30); remember(a, `${p.name} did what I asked.`); praise(w, p, 3);
  const worth = 30 * q.part.from * Math.min(8, q.part.from) + 40;
  for (const o of w.players) { gainXp(w, o, Math.round(worth)); o.coin += 10 * q.part.from; }
  shift(w, 'morale', 4);
  emit(w, 'done', a, { text: `${a.name}: quest complete` });
  const g = q.part.gift;
  // Friends share every reward, so no one has to race for it.
  if (g) for (const o of w.players) {
    o.coin += g.coin;
    loot(w, o, { slot: pick(w, ['weapon', 'helm', 'armour', 'charm'] as const), tier: g.tier, rarity: g.rarity }, a);
  }
  // The first round of their troubles earns what they promised.
  const first = q.tale.parts.filter((x) => (q.tale.land === undefined ? !x.gift : true)).length;
  if (index !== first - 1) return;
  const r = q.tale.reward;
  for (const o of w.players) {
    o.coin += r.coin ?? 0; o.potions = Math.min(maxPotions(w), o.potions + (r.potions ?? 0));
    if (r.perk) { o.perks.push(r.perk); refit(w, o); }
  }
  note(w, `${p.name} saw ${a.name}'s troubles to an end.`, 'good');
  emit(w, 'goal', a, { text: `Reward: ${r.text}` });
}

export function countKill(w: World, kind: Kind) {
  for (const [id, st] of Object.entries(w.stories)) {
    if (st.stage % 2 === 0) continue;
    const a = byId(w, id), task = a && taleOf(a)?.parts[st.stage >> 1]?.task;
    if (task?.k === 'hunt' && (task.foe === kind || (task.foe === 'bandit' && kind === 'archer') || (task.foe === 'wolf' && kind === 'dire'))) { st.have++; w.rev++; }
  }
}
/** A kill out in a land counts toward the story, if that is where the story is. */
export function countSlain(w: World, at: Point) {
  const s = currentStep(w);
  if (s?.k === 'slay' && inLand(makeMap(w.seed), at, s.land)) { w.tally++; w.rev++; }
}

export const towerSpot = (w: World): Point => { const f = makeMap(w.seed).places.farm; return { x: f.x * 0.6 - f.z * 0.16, z: f.z * 0.6 + f.x * 0.16 }; };
export const uniqueFor = (kind: Kind) => (UNIQUES[kind] ? kind : null);
