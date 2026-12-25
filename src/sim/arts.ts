/**
 * What comes of fighting well. Slip a blow as it lands and the next one you strike is sure to tell. Keep hitting and a
 * meter fills, and when it is full your next third stroke is the one great thing that weapon can do.
 */
import { confine, dryOut, type GameMap } from './gen';
import { emit } from './life';
import { count } from './stats';
import { type Actor, dist, isBoss, type Player, type Point, type WeaponType, type World } from './types';
import { blow, hostileToPlayer, move, targetOf } from './world';

export const ART_FULL = 100;
export const ARTS: Record<WeaponType, { name: string; text: string; hits: number }> = {
  sword: { name: 'The Long Cut', text: 'throws a bright arc through everything in front of you', hits: 4.2 },
  axe: { name: 'Timber', text: 'brings the whole tree down on one spot, and cracks whatever it was wearing', hits: 5.4 },
  spear: { name: 'Straight Through', text: 'carries you through the line and out of the other side', hits: 4.2 },
  hammer: { name: 'Ring the Ground', text: 'shakes everything near you off its feet', hits: 3 },
  daggers: { name: 'Six Small Reasons', text: 'puts you behind them, six times in one breath', hits: 0.95 },
};
const armed = (p: Player): WeaponType => p.gear.weapon?.type ?? 'sword';
export const artOf = (p: Player) => ARTS[armed(p)];

export function fill(p: Player, n: number) { p.edge = Math.min(ART_FULL, p.edge + n * (count(p, 'showpiece') ? 2 : 1)); }

/** Whether a blow landing now would find only where you were. */
export const slipping = (p: Player) => p.dodgeT > (count(p, 'ghost') ? -0.2 : 0);
/** A blow has landed where you just were. It counts once for each dodge. */
export function slipped(w: World, p: Player) {
  if (p.riposteT > 2.55 || p.downT > 0) return;
  p.riposteT = 3; fill(p, 30);
  p.cds = p.cds.map((t) => Math.max(0, t - 1));
  if (count(p, 'ghost')) p.hp = Math.min(p.max, p.hp + p.max * 0.06);
  emit(w, 'perfect', p, { slot: p.slot });
}

/** The great stroke. Costs the whole meter. */
export function art(w: World, m: GameMap, p: Player) {
  const type = armed(p), a = ARTS[type], t = targetOf(w, p, type === 'sword' || type === 'spear' ? 10 : 7);
  if (t) p.facing = Math.atan2(t.x - p.x, t.z - p.z);
  const sin = Math.sin(p.facing), cos = Math.cos(p.facing), from = { x: p.x, z: p.z }, wide = (o: Actor) => (isBoss(o.kind) ? 0.9 : 0);
  const foes = w.actors.filter((o) => hostileToPlayer(o, p));
  const lane = (long: number, half: number) => foes.filter((o) => { const dx = o.x - from.x, dz = o.z - from.z, on = dx * sin + dz * cos; return on > -0.8 && on < long + wide(o) && Math.abs(dx * cos - dz * sin) < half + wide(o); });
  const round = (at: Point, r: number) => foes.filter((o) => dist(o, at) < r + wide(o));
  const stagger = (o: Actor, time: number) => { if (!isBoss(o.kind)) { o.state = 'recover'; o.t = time; o.act = undefined; } };
  let struck: Actor[] = [], at: Point = from, size = 3;
  p.edge = 0; p.invuln = Math.max(p.invuln, 0.4);
  if (type === 'sword') { struck = lane(11, 1.8); size = 11; }
  else if (type === 'axe') { at = { x: p.x + sin * 2, z: p.z + cos * 2 }; size = 3.6; struck = round(at, size); for (const o of struck) { o.crackT = 5; stagger(o, 0.8); } }
  else if (type === 'spear') { struck = lane(9, 1.5); size = 9; for (let i = 0; i < 16; i++) move(m, p, sin * 0.5, cos * 0.5); }
  else if (type === 'hammer') { size = 6.5; struck = round(from, size); for (const o of struck) { stagger(o, 1.8); if (isBoss(o.kind)) o.crackT = 3; } }
  else if (t) {
    const d = dist(p, t) || 1, gap = 1.3 + wide(t);
    p.x = t.x + ((t.x - from.x) / d) * gap; p.z = t.z + ((t.z - from.z) / d) * gap; dryOut(m.river, p, 0.6); confine(m, p);
    p.facing = Math.atan2(t.x - p.x, t.z - p.z); at = { x: t.x, z: t.z };
    for (let i = 0; i < 6 && !t.dead; i++) blow(w, p, t, a.hits, true);
  }
  emit(w, 'art', at, { slot: p.slot, id: type, n: size, text: a.name, fx: from.x + sin, fz: from.z + cos });
  for (const o of struck) if (!o.dead) blow(w, p, o, a.hits, p.riposteT > 0);
  p.riposteT = 0;
}
