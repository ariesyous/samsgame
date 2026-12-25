/** Everything you can carry: weapons, helms, coats and charms, what they are worth and what they do. */
import { nextRandom, pick, range } from './rng';
import { type Affix, AFFIXES, type Gear, type Item, type Mats, type Res, type Slot, SLOTS, WEAPON_TYPES, type WeaponType } from './types';

export const BAG_SIZE = 30;
/** The colour of each tier's metal and cloth, on your hero and in your bag alike. */
export const TIER_COLOR = [0xa8765a, 0xb89a70, 0xaab4c4, 0xff9a5a, 0x7fbf7a, 0x46c0a8, 0x9fd8ff, 0x6a4a8a, 0xeadfb8, 0xffb020, 0xff7f86, 0x6fb4ff, 0xd99a48, 0xc79bff];
export const RARITY = ['Common', 'Fine', 'Rare', 'Epic', 'Legendary'];
export const RARITY_COLOR = ['#8a8178', '#2f8a4a', '#2f6fd0', '#8a46c8', '#d07a10'];

export interface Handling { name: string; damage: number; time: number; reach: number; arc: number; crit: number; shove: number; text: string }
/** Each sort of weapon fights differently. */
export const HANDLING: Record<WeaponType, Handling> = {
  sword: { name: 'blade', damage: 1, time: 1, reach: 2.9, arc: 0.3, crit: 0, shove: 1.4, text: 'Even-handed.' },
  axe: { name: 'axe', damage: 1.3, time: 1.25, reach: 2.9, arc: 0, crit: 0, shove: 1.6, text: 'Slower, heavier, wider.' },
  spear: { name: 'spear', damage: 0.95, time: 1.02, reach: 4.2, arc: 0.72, crit: 0.04, shove: 1.8, text: 'Long reach, straight ahead.' },
  hammer: { name: 'maul', damage: 1.65, time: 1.6, reach: 2.9, arc: 0, crit: 0, shove: 2.6, text: 'Very slow. Flattens what it hits.' },
  daggers: { name: 'daggers', damage: 0.6, time: 0.6, reach: 2.4, arc: 0.3, crit: 0.14, shove: 0.6, text: 'Very quick. Finds the gaps.' },
};

/** Base numbers by tier. */
export const WEAPON_DAMAGE = [12, 19, 29, 42, 58, 78, 102, 132, 168, 212, 262, 322, 394, 480];
const ARMOUR_HP = [0, 35, 75, 125, 185, 255, 335, 430, 540, 680, 840, 1030, 1250, 1500];
const HELM_HP = [0, 14, 30, 50, 74, 102, 134, 172, 216, 272, 336, 412, 500, 600];

const METAL = ['Rusty', 'Oakbound', 'Iron', 'Ember', 'Thornsteel', 'Mirescale', 'Rimeforged', 'Obsidian', 'Barrowbane', 'Ambergold', 'Coralbound', 'Stormforged', 'Clockwork', 'Starmetal'];
const COAT = ['Travel clothes', 'Hide coat', 'Iron mail', 'Warded mail', 'Silkweave harness', 'Scale hauberk', 'Rime plate', 'Obsidian plate', 'Barrow plate', 'Ambergold mail', 'Coral cuirass', 'Stormplate', 'Brass harness', 'Starmetal plate'];
const HELM = ['Felt cap', 'Hide hood', 'Iron helm', 'Warded helm', 'Silk cowl', 'Scale helm', 'Horned rime helm', 'Obsidian visor', 'Barrow crown', 'Antlered helm', 'Coral crown', 'Storm helm', 'Brass faceplate', 'Star diadem'];
const CHARM = ['Twine charm', 'Fang charm', 'Iron token', 'Ember pendant', 'Silk knot', 'Pearl eye', 'Frost ring', 'Coal heart', 'Bone signet', 'Amber bead', 'Tide shell', 'Bottled gale', 'Winding key', 'Fallen star'];

export interface Unique { name: string; slot: Slot; type?: WeaponType; tier: number; affix: [Affix, number][]; text: string }
/** One named treasure for each old thing in the world. */
export const UNIQUES: Record<string, Unique> = {
  greyjaw: { name: 'Greyjaw’s Fang', slot: 'weapon', type: 'daggers', tier: 2, affix: [['crit', 12], ['swift', 6]], text: 'Still warm.' },
  chief: { name: 'The Chief’s Cleaver', slot: 'weapon', type: 'axe', tier: 3, affix: [['might', 12], ['leech', 4]], text: 'He did not forge it. He took it.' },
  king: { name: 'Hollow Crown', slot: 'helm', tier: 4, affix: [['life', 90], ['focus', 15], ['might', 8]], text: 'It whispers about heirs.' },
  broodmother: { name: 'Widow’s Needle', slot: 'weapon', type: 'spear', tier: 5, affix: [['leech', 6], ['haste', 10], ['crit', 8]], text: 'One clean stitch.' },
  miremother: { name: 'Grandmother’s Pearl', slot: 'charm', tier: 6, affix: [['life', 160], ['leech', 4], ['luck', 20]], text: 'She kept it safe a thousand years.' },
  giant: { name: 'Hoarfather’s Maul', slot: 'weapon', type: 'hammer', tier: 7, affix: [['might', 18], ['life', 120]], text: 'The pass is quiet without it.' },
  drake: { name: 'Drakehide Mantle', slot: 'armour', tier: 8, affix: [['life', 180], ['swift', 10], ['might', 10]], text: 'It will not burn.' },
  regent: { name: 'Dawnbringer', slot: 'weapon', type: 'sword', tier: 8, affix: [['might', 25], ['crit', 12], ['leech', 5], ['haste', 10]], text: 'The first blade, and the last.' },
  hart: { name: 'Crown of the Hart', slot: 'helm', tier: 9, affix: [['swift', 14], ['life', 220], ['might', 12]], text: 'It sheds in spring. It was never spring.' },
  wreckback: { name: 'Anchor of the Merrily', slot: 'weapon', type: 'hammer', tier: 10, affix: [['might', 26], ['leech', 6], ['luck', 20]], text: 'It held a ship once. Then it held a crab.' },
  roc: { name: 'Skyrender', slot: 'weapon', type: 'spear', tier: 11, affix: [['haste', 20], ['crit', 16], ['swift', 10]], text: 'A feather, if you squint. A long, sharp feather.' },
  colossus: { name: 'The Foreman’s Heart', slot: 'charm', tier: 12, affix: [['haste', 18], ['focus', 24], ['might', 20]], text: 'Still ticking. Still disappointed in you.' },
  unlit: { name: 'Nightfall and Morning', slot: 'weapon', type: 'daggers', tier: 13, affix: [['crit', 22], ['leech', 8], ['might', 30], ['haste', 14]], text: 'One is dark. One is not. They do not like each other.' },
  hands: { name: 'Coat of Many Hands', slot: 'armour', tier: 8, affix: [['life', 320], ['focus', 16], ['swift', 8]], text: 'Every one of them sewed a piece. You can tell which piece was the smith’s.' },
  shadows: { name: 'Hood of Long Shadows', slot: 'helm', tier: 8, affix: [['might', 22], ['crit', 12], ['luck', 20]], text: 'Doors open before you knock. Mostly the back ones.' },
  deep10: { name: 'Delver’s Lantern', slot: 'charm', tier: 9, affix: [['luck', 40], ['life', 260], ['focus', 18]], text: 'It shows you what is there, which is not always a kindness.' },
  deep20: { name: 'Doorwarden’s Coat', slot: 'armour', tier: 12, affix: [['life', 420], ['might', 18], ['focus', 20]], text: 'Somebody stood at the bottom and held it shut from the other side.' },
  deep30: { name: 'Bottomless', slot: 'weapon', type: 'axe', tier: 13, affix: [['might', 38], ['leech', 9], ['luck', 30]], text: 'You can hear the depth in it when you swing.' },
};

export const AFFIX_TEXT: Record<Affix, (n: number) => string> = {
  might: (n) => `+${n}% damage`, life: (n) => `+${n} health`, crit: (n) => `+${n}% critical`, haste: (n) => `+${n}% attack speed`,
  swift: (n) => `+${n}% movement`, leech: (n) => `${n}% life stolen`, focus: (n) => `${n}% faster skills`, luck: (n) => `+${n}% coin and experience`,
};
const roll = (s: { rng: number }, a: Affix, tier: number, rarity: number): number => {
  const k = range(s, 0.75, 1.15) * (1 + rarity * 0.12);
  if (a === 'life') return Math.max(5, Math.round((12 + tier * 16) * k));
  const top = { might: 4 + tier * 1.1, crit: 3 + tier * 0.8, haste: 4 + tier * 0.9, swift: 3 + tier * 0.45, leech: 1 + tier * 0.4, focus: 5 + tier * 1.2, luck: 6 + tier * 1.6 }[a];
  return Math.max(1, Math.round(top * k));
};

export interface Recipe { slot: Slot; type?: WeaponType; tier: number; rarity: number }
/** Roll a new item. The same dice give the same thing. */
export function makeItem(s: { rng: number }, id: number, r: Recipe): Item {
  const pool = AFFIXES.filter((a) => !(r.slot === 'weapon' && a === 'life') && !(r.slot !== 'weapon' && r.slot !== 'charm' && (a === 'haste' || a === 'leech')));
  const affix: [Affix, number][] = [];
  for (let i = 0; i < [0, 1, 2, 3, 3][r.rarity] + (r.slot === 'charm' && r.rarity < 2 ? 1 : 0); i++) {
    const a = pool.splice(Math.floor(nextRandom(s) * pool.length), 1)[0];
    affix.push([a, roll(s, a, r.tier, r.rarity)]);
  }
  return { id, slot: r.slot, ...(r.slot === 'weapon' ? { type: r.type ?? pick(s, [...WEAPON_TYPES]) } : {}), tier: r.tier, rarity: r.rarity, plus: 0, affix };
}
export function makeUnique(id: number, key: string): Item {
  const u = UNIQUES[key];
  return { id, slot: u.slot, ...(u.type ? { type: u.type } : {}), tier: u.tier, rarity: 4, plus: 0, affix: u.affix.map(([a, n]) => [a, n]), unique: key };
}
/** The plain thing of a tier, as the forge made it before there were any others. */
export const plainItem = (id: number, slot: Slot, tier: number, type: WeaponType = 'sword'): Item =>
  ({ id, slot, ...(slot === 'weapon' ? { type } : {}), tier, rarity: 0, plus: 0, affix: [] });

export function itemName(i: Item): string {
  const base = i.of ? `${i.of}’s keepsake` : i.unique ? UNIQUES[i.unique].name : i.slot === 'weapon' ? `${METAL[i.tier]} ${HANDLING[i.type!].name}` : i.slot === 'armour' ? COAT[i.tier] : i.slot === 'helm' ? HELM[i.tier] : CHARM[i.tier];
  return i.plus ? `${base} +${i.plus}` : base;
}
const temper = (i: Item) => 1 + 0.08 * i.plus;
const better = (i: Item) => 1 + 0.05 * i.rarity;
/** The one big number on a thing: damage for a weapon, health for what you wear. */
export function baseStat(i: Item): number {
  const base = i.slot === 'weapon' ? WEAPON_DAMAGE[i.tier] * HANDLING[i.type!].damage : i.slot === 'armour' ? ARMOUR_HP[i.tier] : i.slot === 'helm' ? HELM_HP[i.tier] : 0;
  return Math.round(base * temper(i) * better(i));
}
export const affixTotal = (g: Gear, a: Affix) => SLOTS.reduce((n, s) => n + (g[s]?.affix.reduce((t, [k, v]) => t + (k === a ? v : 0), 0) ?? 0) * (g[s]?.slot === 'charm' ? temper(g[s]!) : 1), 0);

/** A rough measure of worth, to point out upgrades. */
export function power(i: Item): number {
  const extras = i.affix.reduce((n, [a, v]) => n + (a === 'life' ? v / (20 + i.tier * 8) : a === 'leech' ? v / 3 : a === 'luck' ? v / 30 : v / 10), 0);
  if (i.slot === 'weapon') return (baseStat(i) / HANDLING[i.type!].time) * (1 + extras * 0.09);
  if (i.slot === 'charm') return (1 + i.tier) * temper(i) + extras * 6;
  return baseStat(i) + extras * (8 + i.tier * 6);
}
export const isUpgrade = (g: Gear, i: Item) => !g[i.slot] || power(i) > power(g[i.slot]!) * 1.04;

export const sellValue = (i: Item) => Math.round((i.tier + 1) * (i.rarity * 2 + 1) * 4 * (1 + 0.3 * i.plus));
/** The material that belongs to each tier. */
export const TIER_RES: Res[] = ['wood', 'pelt', 'iron', 'shard', 'silk', 'scale', 'frost', 'obsidian', 'bone', 'amber', 'coral', 'storm', 'brass', 'star'];
export const salvageYield = (i: Item): Partial<Mats> => ({ [TIER_RES[i.tier]]: 1 + i.rarity + (i.tier ? Math.floor(i.plus / 2) : 0) });

/** What the forge asks. Helms and charms are smaller work. */
const FORGE: [Partial<Mats>, Partial<Mats>][] = [
  [{}, {}],
  [{ wood: 18, pelt: 6 }, { pelt: 10, wood: 6 }],
  [{ iron: 18, wood: 16 }, { iron: 16, pelt: 12 }],
  [{ shard: 18, iron: 14 }, { shard: 14, iron: 14 }],
  [{ silk: 16, iron: 16 }, { silk: 18, pelt: 14 }],
  [{ scale: 18, silk: 10 }, { scale: 20, silk: 10 }],
  [{ frost: 20, scale: 10 }, { frost: 22, pelt: 20 }],
  [{ obsidian: 22, frost: 12 }, { obsidian: 24, frost: 12 }],
  [{ bone: 24, obsidian: 14 }, { bone: 26, obsidian: 14 }],
  [{ amber: 24, bone: 14 }, { amber: 26, pelt: 24 }],
  [{ coral: 26, amber: 14 }, { coral: 28, scale: 16 }],
  [{ storm: 26, iron: 20 }, { storm: 28, frost: 16 }],
  [{ brass: 28, storm: 14 }, { brass: 30, obsidian: 16 }],
  [{ star: 30, brass: 16 }, { star: 32, shard: 20 }],
];
/** The best tier there is. */
export const TOP_TIER = FORGE.length - 1;
export function forgeCost(slot: Slot, tier: number): Partial<Mats> {
  const [weapon, coat] = FORGE[tier];
  if (slot === 'weapon') return weapon;
  if (slot === 'armour') return coat;
  return Object.fromEntries(Object.entries(coat).map(([r, n]) => [r, Math.ceil(n * 0.6)]));
}
/** How far a thing can be tempered: five times, and once more for every five depths cleared below the ruins. */
export const maxPlus = (depth: number) => Math.min(15, 5 + Math.floor(depth / 5));
export function temperCost(i: Item): { coin: number; mats: Partial<Mats> } {
  return { coin: (i.tier + 1) * 20 * (i.plus + 1) * (i.plus < 5 ? 1 : 4), mats: { [TIER_RES[i.tier]]: (i.plus + 1) * 4 } };
}
/** What it costs to have a thing's bonuses drawn again. */
export function reforgeCost(i: Item): { coin: number; mats: Partial<Mats> } {
  return { coin: (i.tier + 1) ** 2 * (i.rarity + 1) * 6, mats: { [TIER_RES[i.tier]]: 3 + i.rarity * 2 } };
}
/** Named treasures are what they are, and plain things have nothing to change. */
export const canChange = (i: Item) => !i.unique && i.affix.length > 0;
/** New bonuses, as many and as good a sort as before. The thing itself, and its tempering, stay. */
export function rerolled(s: { rng: number }, i: Item): Item['affix'] {
  return makeItem(s, i.id, { slot: i.slot, type: i.type, tier: i.tier, rarity: i.rarity }).affix;
}
