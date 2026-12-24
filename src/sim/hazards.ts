/** Shapes of trouble: the marks that bosses put on the ground, and what the far lands do by themselves. */
import { type GameMap, landAt, WARD } from './gen';
import type { Far } from './lands';
import { emit } from './life';
import { nextRandom, pick, range } from './rng';
import { type Actor, dist, type Player, type Point, TICK, type World, type Zone } from './types';

export type Pattern = 'scatter' | 'line' | 'ring' | 'cross';
/** Where the marks of a pattern fall round a spot, and how much later than the first each one lands. */
export function marks(w: World, pattern: Pattern, at: Point, n: number, facing = 0): (Point & { wait: number })[] {
  const out: (Point & { wait: number })[] = [], sin = Math.sin(facing), cos = Math.cos(facing);
  const put = (ahead: number, side: number, wait: number) => out.push({ x: at.x + sin * ahead + cos * side, z: at.z + cos * ahead - sin * side, wait });
  if (pattern === 'scatter') { put(0, 0, 0); for (let i = 1; i < n; i++) put(range(w, -7.5, 7.5), range(w, -7.5, 7.5), i * 0.15); }
  else if (pattern === 'line') for (let i = 0; i < n; i++) put((i - (n - 1) / 2) * 3.3, 0, i * 0.11);
  else if (pattern === 'ring') { for (let i = 0; i < n - 1; i++) { const a = (i / (n - 1)) * Math.PI * 2; put(Math.cos(a) * 6.2, Math.sin(a) * 6.2, 0); } put(0, 0, 0.75); }
  else { put(0, 0, 0); for (let i = 1; i <= Math.ceil((n - 1) / 4); i++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(a * i * 3.4, b * i * 3.4, i * 0.14); }
  return out;
}

/** A lit lamp calms the land this far around it. */
export const CALM = 26;
const SHAPES: Record<Far['hazard'], { pattern: Pattern; n: number; r: number; dur: number; kind: Zone['kind'] }> = {
  stampede: { pattern: 'line', n: 11, r: 2.3, dur: 1.5, kind: 'land' },
  geysers: { pattern: 'ring', n: 10, r: 2.2, dur: 1.5, kind: 'land' },
  lightning: { pattern: 'scatter', n: 6, r: 2.3, dur: 1.2, kind: 'sky' },
  steam: { pattern: 'cross', n: 13, r: 1.9, dur: 1.5, kind: 'land' },
  stars: { pattern: 'scatter', n: 8, r: 2.6, dur: 1.4, kind: 'sky' },
};
/** What the land takes from whoever is standing in it, as a share of their health. It never takes the last of it. */
export const LAND_HARM = 0.13, LAND_HARM_BEASTS = 0.16;

/** Every so often a far land does what it does, near whoever is out in it. */
export function weather(w: World, m: GameMap) {
  if ((w.skyT -= TICK) > 0) return;
  w.skyT = 5;
  const out = w.players.filter((p) => p.downT <= 0 && landAt(m, p.x, p.z)?.land.far);
  if (!out.length) return;
  const p: Player = pick(w, out), s = landAt(m, p.x, p.z)!, far = s.land.far!;
  // Not at a waystation, not by a lit lamp, and not while something old already has your attention.
  if (dist(p, s.at) < WARD + 10 || w.lit.some((i) => dist(m.lamps[i], p) < CALM) || w.actors.some((a: Actor) => a.kind === s.land.boss && !a.dead && dist(a, p) < 34)) return;
  w.skyT = range(w, 15, 27);
  const k = SHAPES[far.hazard];
  for (const q of marks(w, k.pattern, p, k.n, nextRandom(w) * Math.PI * 2)) w.zones.push({ x: q.x, z: q.z, r: k.r, t: 0, dur: k.dur + q.wait, damage: 1, kind: k.kind, fx: q.x, fz: q.z, side: 'wild', by: 'land' });
  // It says so the first time. After that you know the signs.
  const told = `warn:${s.land.key}:${p.name}`;
  if (w.opened[told] === undefined) { w.opened[told] = 1e9; emit(w, 'toast', p, { slot: p.slot, text: far.warn }); }
}
