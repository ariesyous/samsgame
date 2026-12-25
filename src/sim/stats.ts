/** What a hero adds up to: gear, perks, level and the village's blessings together. */
import { affixTotal, baseStat, HANDLING, WEAPON_DAMAGE } from './items';
import type { Player, World } from './types';

export const count = (p: Player, id: string) => p.perks.filter((x) => x === id).length;
export const weaponOf = (p: Player) => HANDLING[p.gear.weapon?.type ?? 'sword'];
/** What each lamp lit in the far lands is worth to everyone, wherever they are. */
export const LAMP_WORTH = 0.01;
/** The Great Hearth blesses everyone once it burns, and so does every lamp. */
const blessing = (w?: World) => (w ? (w.built.includes('greathearth') ? 1.1 : 1) + LAMP_WORTH * w.lit.length : 1);

export const maxHp = (p: Player, w?: World) =>
  Math.round((100 + 6 * (p.level - 1) + (p.gear.armour ? baseStat(p.gear.armour) : 0) + (p.gear.helm ? baseStat(p.gear.helm) : 0) + affixTotal(p.gear, 'life') + 25 * count(p, 'vigour'))
    * (1 + 0.03 * count(p, 'vigour') + 0.06 * count(p, 'titan') + 0.1 * count(p, 'beloved')) * (1 + 0.02 * count(p, 'paragon')) * blessing(w));
export const damageOf = (p: Player, w?: World) =>
  (p.gear.weapon ? baseStat(p.gear.weapon) : Math.round(WEAPON_DAMAGE[0] * 0.8))
    * (1 + 0.15 * count(p, 'edge') + affixTotal(p.gear, 'might') / 100 + 0.015 * (p.level - 1) + 0.02 * count(p, 'paragon')) * blessing(w);
export const speedOf = (p: Player) => 6.6 * (1 + 0.08 * count(p, 'swift') + 0.12 * count(p, 'song') + Math.min(30, affixTotal(p.gear, 'swift')) / 100) * (p.weakT > 0 ? 0.8 : 1) * (p.riding ? 1.75 : 1);
export const critOf = (p: Player) => Math.min(0.6, 0.05 + 0.06 * count(p, 'keen') + (affixTotal(p.gear, 'crit') / 100) + weaponOf(p).crit);
/** Time between swings, as a share of the usual. */
export const swingTime = (p: Player) => (weaponOf(p).time * (1 - 0.11 * count(p, 'frenzy'))) / (1 + Math.min(50, affixTotal(p.gear, 'haste')) / 100);
export const leechOf = (p: Player) => affixTotal(p.gear, 'leech') / 100;
export const skillHaste = (p: Player) => 1 - Math.min(0.5, affixTotal(p.gear, 'focus') / 100 + 0.1 * count(p, 'focus'));
export const luckOf = (p: Player) => 1 + affixTotal(p.gear, 'luck') / 100;

export interface Skill { id: string; name: string; short: string; level: number; cd: number; text: string }
/** Things you learn to do, each in its own time. */
export const SKILLS: Skill[] = [
  { id: 'leap', name: 'Leap Strike', short: 'Leap', level: 3, cd: 7, text: 'Spring forward and slam the ground.' },
  { id: 'bolt', name: 'Ember Bolt', short: 'Bolt', level: 6, cd: 5, text: 'Hurl fire at your target from afar.' },
  { id: 'whirl', name: 'Whirlwind', short: 'Whirl', level: 10, cd: 11, text: 'Spin through everything near you and catch your breath.' },
  { id: 'ward', name: 'Hearth Ward', short: 'Ward', level: 20, cd: 16, text: 'A shell of warm light takes the next blows for you and anyone beside you.' },
  { id: 'dawn', name: 'Dawnfall', short: 'Dawn', level: 42, cd: 26, text: 'Call the morning down on your target. It is a large morning.' },
];
/** The share of your health a ward takes for you, and how long it holds. */
export const wardOf = (p: Player) => 0.35 + 0.12 * count(p, 'bulwark');
export const WARD_TIME = 7;
