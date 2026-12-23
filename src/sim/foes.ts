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

const f = (name: string, side: Side, level: number, hp: number, damage: number, o: Partial<Foe> = {}): Foe =>
  ({ name, side, level, hp, damage, speed: 4.3, reach: 1.9, windup: 0.5, sight: 11, group: name, xp: 10, coin: 3, tier: 1, ...o });

export const FOES: Record<Kind, Foe> = {
  villager: f('Villager', 'village', 1, 55, 11, { speed: 4, windup: 0.4, sight: 13, xp: 0, coin: 0, tier: 0 }),
  wolf: f('Wolf', 'wild', 2, 30, 9, { speed: 5.4, reach: 1.7, windup: 0.45, group: 'Wolf pack', xp: 9, coin: 2, drop: 'pelt' }),
  dire: f('Black wolf', 'wild', 6, 95, 19, { speed: 5.8, reach: 2.1, windup: 0.45, sight: 12, group: 'Black wolf pack', xp: 18, coin: 5, drop: 'pelt', tier: 2 }),
  bandit: f('Bandit', 'bandit', 4, 50, 13, { sight: 10, group: 'Bandit crew', xp: 14, coin: 6 }),
  archer: f('Archer', 'bandit', 6, 40, 15, { speed: 3.8, reach: 12, windup: 0.6, sight: 14, group: 'Bandit crew', xp: 14, coin: 6, tier: 2, ranged: true }),
  hollow: f('Hollow', 'wild', 9, 140, 27, { speed: 3.4, reach: 2.1, windup: 0.7, sight: 12, group: 'The restless dead', xp: 22, coin: 8, drop: 'shard', tier: 3 }),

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

  greyjaw: f('Old Greyjaw', 'wild', 6, 800, 20, { speed: 5, reach: 2.8, windup: 0.6, sight: 18, group: 'The great wolf', xp: 200, coin: 60, drop: 'pelt', tier: 2 }),
  chief: f('Chief', 'bandit', 10, 2400, 32, { speed: 3.9, reach: 3, windup: 0.7, sight: 18, group: 'Lord of the camp', xp: 320, coin: 120, drop: 'iron', tier: 3 }),
  king: f('The Hollow King', 'wild', 14, 4600, 40, { speed: 3.3, reach: 3.4, windup: 0.8, sight: 20, group: 'What slept below', xp: 500, coin: 300, drop: 'shard', tier: 4 }),
  broodmother: f('The Broodmother', 'wild', 16, 7500, 70, { speed: 4.6, reach: 3.6, windup: 0.65, sight: 20, group: 'Queen of the Thornwood', xp: 1300, coin: 400, drop: 'silk', tier: 5 }),
  miremother: f('Grandmother Mire', 'wild', 20, 13000, 98, { speed: 3.2, reach: 3.6, windup: 0.75, sight: 22, group: 'Old thing of the fen', xp: 2200, coin: 550, drop: 'scale', tier: 6 }),
  giant: f('Hrimgar the Hoarfather', 'wild', 24, 22000, 145, { speed: 3.6, reach: 4.2, windup: 0.85, sight: 22, group: 'Giant of the pass', xp: 3400, coin: 700, drop: 'frost', tier: 7 }),
  drake: f('Vyrakka, the Ash Drake', 'wild', 28, 34000, 180, { speed: 4.8, reach: 4, windup: 0.7, sight: 24, group: 'Last of the drakes', xp: 5000, coin: 900, drop: 'obsidian', tier: 8 }),
  regent: f('The Pale Regent', 'wild', 33, 52000, 215, { speed: 3.8, reach: 3.8, windup: 0.75, sight: 24, group: 'Crown of the barrows', xp: 8000, coin: 1500, drop: 'bone', tier: 8 }),
};
