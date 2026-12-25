/** Every sort of body in the valley and beyond: how it moves, how hard it hits, what it is worth and what it leaves. */
import type { Kind, Res, Side } from './types';

export interface Foe {
  speed: number; reach: number; damage: number; windup: number; sight: number; hp: number; side: Side; name: string;
  /** Shown beside its name, so you know what you are picking a fight with. */
  level: number;
  /** What a band of them is called. */
  group: string;
  xp: number; coin: number;
  drop?: Res;
  /** Gear it may drop is of this tier. */
  tier: number;
  /** Throws from afar: the ground is marked where it will land. */
  ranged?: boolean;
  /** Heavy ones mark the ground and bring both arms down. */
  slams?: boolean;
  /** Runs you down from a distance. */
  charges?: boolean;
}

/** By the fourth chapter you know your way about, so from there on everything hits harder and takes more putting down. */
export const steep = (level: number) => Math.max(0, Math.min(1, (level - 10) / 20));
/** Heroes outgrow the five near lands fastest, so those bite hardest for their size. The Amberwold is a jump already. */
const bite = (level: number) => (level <= 14 ? 1 + 0.4 * steep(level) : level < 38 ? 1.95 : level < 42 ? 1.4 : 1.7);
const f = (name: string, side: Side, level: number, hp: number, damage: number, o: Partial<Foe> = {}): Foe =>
  ({ name, side, level, hp: Math.round(hp * (1 + 0.6 * steep(level))), damage: Math.round(damage * bite(level)), speed: 4.3, reach: 1.9, windup: 0.5, sight: 11, group: name, xp: 10, coin: 3, tier: 1, ...o });

export const FOES: Record<Kind, Foe> = {
  villager: f('Villager', 'village', 1, 55, 11, { speed: 4, windup: 0.4, sight: 13, xp: 0, coin: 0, tier: 0 }),
  wolf: f('Wolf', 'wild', 2, 30, 9, { speed: 5.4, reach: 1.7, windup: 0.45, group: 'Wolf pack', xp: 9, coin: 2, drop: 'pelt' }),
  dire: f('Black wolf', 'wild', 6, 95, 19, { speed: 5.8, reach: 2.1, windup: 0.45, sight: 12, group: 'Black wolf pack', xp: 18, coin: 5, drop: 'pelt', tier: 2 }),
  bandit: f('Bandit', 'bandit', 4, 50, 13, { sight: 10, group: 'Bandit crew', xp: 14, coin: 6 }),
  archer: f('Archer', 'bandit', 6, 40, 15, { speed: 3.8, reach: 12, windup: 0.6, sight: 14, group: 'Bandit crew', xp: 14, coin: 6, tier: 2, ranged: true }),
  hollow: f('Hollow', 'wild', 9, 140, 27, { speed: 3.4, reach: 2.1, windup: 0.7, sight: 12, group: 'The restless dead', xp: 22, coin: 8, drop: 'shard', tier: 3 }),

  hunter: f('Bounty hunter', 'village', 10, 170, 30, { speed: 5.2, reach: 2.2, windup: 0.5, sight: 28, group: 'Hunting party', xp: 40, coin: 14, tier: 3, charges: true }),

  boar: f('Tusker', 'wild', 12, 210, 46, { speed: 4.8, reach: 2.2, windup: 0.6, group: 'Sounder of tuskers', xp: 42, coin: 9, drop: 'pelt', tier: 4, charges: true }),
  spider: f('Thorn spider', 'wild', 13, 140, 36, { speed: 6, reach: 1.9, windup: 0.35, sight: 12, group: 'Spider nest', xp: 34, coin: 8, drop: 'silk', tier: 4 }),
  bogling: f('Bogling', 'wild', 16, 320, 64, { speed: 3.8, reach: 2.1, windup: 0.6, sight: 10, group: 'Bogling band', xp: 58, coin: 12, drop: 'scale', tier: 5 }),
  spitter: f('Mire toad', 'wild', 17, 210, 60, { speed: 3, reach: 11, windup: 0.7, sight: 13, group: 'Bogling band', xp: 58, coin: 12, drop: 'scale', tier: 5, ranged: true }),
  frostwolf: f('Rime wolf', 'wild', 20, 420, 80, { speed: 6.2, reach: 2.2, windup: 0.45, sight: 13, group: 'Rime pack', xp: 80, coin: 16, drop: 'pelt', tier: 6 }),
  yeti: f('Snow brute', 'wild', 22, 1100, 140, { speed: 3.8, reach: 3, windup: 0.85, group: 'Brutes of the pass', xp: 180, coin: 34, drop: 'frost', tier: 6, slams: true }),
  wisp: f('Frost wraith', 'wild', 21, 340, 85, { speed: 3.6, reach: 13, windup: 0.8, sight: 15, group: 'Rime pack', xp: 90, coin: 18, drop: 'frost', tier: 6, ranged: true }),
  imp: f('Cinder imp', 'wild', 25, 420, 100, { speed: 5.6, reach: 10, windup: 0.55, sight: 13, group: 'Cinder swarm', xp: 115, coin: 20, drop: 'obsidian', tier: 7, ranged: true }),
  cinder: f('Ash knight', 'wild', 27, 1100, 155, { speed: 4.3, reach: 2.5, windup: 0.6, sight: 12, group: 'The burnt company', xp: 190, coin: 36, drop: 'obsidian', tier: 7, slams: true }),
  revenant: f('Barrow knight', 'wild', 30, 1500, 185, { speed: 4.1, reach: 2.6, windup: 0.65, sight: 12, group: 'The barrow guard', xp: 250, coin: 44, drop: 'bone', tier: 8, slams: true }),
  shade: f('Pale shade', 'wild', 31, 800, 150, { speed: 3.6, reach: 14, windup: 0.75, sight: 15, group: 'The barrow guard', xp: 200, coin: 36, drop: 'bone', tier: 8, ranged: true }),

  stag: f('Bramble stag', 'wild', 38, 4200, 340, { speed: 6, reach: 2.4, windup: 0.5, sight: 12, group: 'Rutting stags', xp: 270, coin: 52, drop: 'amber', tier: 9, charges: true }),
  lion: f('Grass lion', 'wild', 39, 3300, 300, { speed: 6.9, reach: 2.2, windup: 0.36, sight: 14, group: 'Pride of the tall grass', xp: 260, coin: 52, drop: 'amber', tier: 9 }),
  drowned: f('Drowned sailor', 'wild', 42, 6200, 390, { speed: 4.4, reach: 2.3, windup: 0.55, sight: 12, group: 'Crew of no ship', xp: 340, coin: 60, drop: 'coral', tier: 10 }),
  siren: f('Reef siren', 'wild', 43, 4600, 400, { speed: 3.8, reach: 14, windup: 0.75, sight: 16, group: 'Crew of no ship', xp: 350, coin: 64, drop: 'coral', tier: 10, ranged: true }),
  crab: f('Anvil crab', 'wild', 44, 11500, 480, { speed: 3.9, reach: 3, windup: 0.8, sight: 12, group: 'Crew of no ship', xp: 640, coin: 110, drop: 'coral', tier: 10, slams: true }),
  harpy: f('Gale harpy', 'wild', 46, 7000, 490, { speed: 6, reach: 13, windup: 0.6, sight: 16, group: 'Screaming flight', xp: 430, coin: 72, drop: 'storm', tier: 11, ranged: true }),
  golem: f('Crag golem', 'wild', 47, 17000, 620, { speed: 3.6, reach: 3, windup: 0.85, sight: 12, group: 'Stones that walk', xp: 760, coin: 120, drop: 'storm', tier: 11, slams: true }),
  wasp: f('Clockwork wasp', 'wild', 50, 8600, 590, { speed: 7, reach: 2.1, windup: 0.35, sight: 15, group: 'Night shift', xp: 500, coin: 80, drop: 'brass', tier: 12 }),
  sentry: f('Brass sentry', 'wild', 51, 20500, 790, { speed: 4.2, reach: 2.8, windup: 0.65, sight: 13, group: 'Night shift', xp: 880, coin: 130, drop: 'brass', tier: 12, slams: true }),
  voidling: f('Voidling', 'wild', 54, 13000, 770, { speed: 6.4, reach: 2.2, windup: 0.4, sight: 14, group: 'What the dark kept', xp: 640, coin: 96, drop: 'star', tier: 13 }),
  seer: f('Blind seer', 'wild', 55, 12000, 800, { speed: 3.8, reach: 15, windup: 0.75, sight: 17, group: 'What the dark kept', xp: 680, coin: 100, drop: 'star', tier: 13, ranged: true }),
  titan: f('Fallen titan', 'wild', 56, 35000, 1020, { speed: 3.9, reach: 3.3, windup: 0.9, sight: 13, group: 'What the dark kept', xp: 1550, coin: 220, drop: 'star', tier: 13, slams: true }),

  greyjaw: f('Old Greyjaw', 'wild', 6, 1200, 20, { speed: 5, reach: 2.8, windup: 0.6, sight: 18, group: 'The great wolf', xp: 200, coin: 60, drop: 'pelt', tier: 2 }),
  chief: f('Chief', 'bandit', 10, 4600, 32, { speed: 3.9, reach: 3, windup: 0.7, sight: 18, group: 'Lord of the camp', xp: 320, coin: 120, drop: 'iron', tier: 3 }),
  king: f('The Hollow King', 'wild', 14, 9400, 40, { speed: 3.3, reach: 3.4, windup: 0.8, sight: 20, group: 'What slept below', xp: 500, coin: 300, drop: 'shard', tier: 4 }),
  broodmother: f('The Broodmother', 'wild', 16, 19500, 70, { speed: 4.6, reach: 3.6, windup: 0.65, sight: 20, group: 'Queen of the Thornwood', xp: 1300, coin: 400, drop: 'silk', tier: 5 }),
  miremother: f('Grandmother Mire', 'wild', 20, 38500, 98, { speed: 3.2, reach: 3.6, windup: 0.75, sight: 22, group: 'Old thing of the fen', xp: 2200, coin: 550, drop: 'scale', tier: 6 }),
  giant: f('Hrimgar the Hoarfather', 'wild', 24, 57700, 145, { speed: 3.6, reach: 4.2, windup: 0.85, sight: 22, group: 'Giant of the pass', xp: 3400, coin: 700, drop: 'frost', tier: 7 }),
  drake: f('Vyrakka, the Ash Drake', 'wild', 28, 110400, 180, { speed: 4.8, reach: 4, windup: 0.7, sight: 24, group: 'Last of the drakes', xp: 5000, coin: 900, drop: 'obsidian', tier: 8 }),
  regent: f('The Pale Regent', 'wild', 33, 150000, 215, { speed: 3.8, reach: 3.8, windup: 0.75, sight: 24, group: 'Crown of the barrows', xp: 8000, coin: 1500, drop: 'bone', tier: 8 }),
  hart: f('The Hart King', 'wild', 41, 243800, 390, { speed: 5.2, reach: 4, windup: 0.65, sight: 24, group: 'Lord of the last week of autumn', xp: 10000, coin: 1900, drop: 'amber', tier: 9 }),
  wreckback: f('Old Wreckback', 'wild', 45, 412500, 500, { speed: 3.7, reach: 4.4, windup: 0.8, sight: 24, group: 'It wears the ships', xp: 13000, coin: 2300, drop: 'coral', tier: 10 }),
  roc: f('Skarnhild, the Storm Roc', 'wild', 49, 750000, 620, { speed: 5.4, reach: 4.2, windup: 0.65, sight: 26, group: 'Mother of weather', xp: 16500, coin: 2800, drop: 'storm', tier: 11 }),
  colossus: f('The Foreman', 'wild', 53, 1000000, 790, { speed: 3.6, reach: 4.6, windup: 0.85, sight: 24, group: 'Last order of the Brassworks', xp: 21000, coin: 3400, drop: 'brass', tier: 12 }),
  unlit: f('The Unlit', 'wild', 58, 1450000, 960, { speed: 4.4, reach: 4.2, windup: 0.7, sight: 28, group: 'It ate the first star', xp: 27000, coin: 5000, drop: 'star', tier: 13 }),
};

/** How hard the usual thing of a level hits and how much it can take, against which anything can be measured. */
const harm = (level: number) => level ** 1.28 * Math.max(1, level / 30) ** 0.9, body = (level: number) => level ** 2.1 * Math.max(1, level / 30) ** 2.2;
/** What standing at another level does to one of these: how much more it takes, and how much harder it hits. */
export const grownTo = (kind: Kind, level: number) => ({ hp: body(level) / body(FOES[kind].level), might: harm(level) / harm(FOES[kind].level) });
const TIER_FROM = [1, 1, 6, 9, 12, 16, 20, 25, 30, 38, 42, 46, 50, 54];
/** The tier of gear that suits a level. */
export const tierAt = (level: number) => Math.max(1, TIER_FROM.filter((l) => l <= level).length - 1);
/** What bringing down something of this level is worth. */
export const xpAt = (level: number) => Math.round(0.27 * level * level);
