/**
 * Turns a seed code into a valley and its people. The same code always gives the same start.
 * Changing anything here changes what old codes mean, so bump VERSION when you do.
 */
import { nextRandom, pick, range } from './rng';
import { TALES } from './stories';
import { type Actor, type Job, type Node, type Persona, type Point, RADIUS } from './types';

export const VERSION = 'EMB2';
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const newSeed = () => `${VERSION}-${[...crypto.getRandomValues(new Uint8Array(5))].map((n) => LETTERS[n % LETTERS.length]).join('')}`;
/** Accepts what people type: any case, with or without the prefix. Returns '' if it is not a code. */
export function cleanSeed(s: string): string {
  const t = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (t.length === 9 && t.startsWith(VERSION)) return `${VERSION}-${t.slice(4)}`;
  return t.length === 5 ? `${VERSION}-${t}` : '';
}
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h | 0;
}

export interface Building extends Point { w: number; d: number; h: number; kind: 'house' | 'smithy' | 'healer' | 'hall' | 'barn' | 'tent' | 'ruin'; roof: number }
export interface Prop extends Point { r: number; s: number }
export type Place = 'hearth' | 'farm' | 'forest' | 'quarry' | 'ruins' | 'camp' | 'smithy' | 'healer' | 'hall';
export interface GameMap {
  places: Record<Place, Point>;
  buildings: Building[];
  trees: Prop[]; rocks: Prop[];
  /** The river is the strip where the distance along (dx,dz) is between lo and hi, except at the bridge. */
  river: { dx: number; dz: number; lo: number; hi: number; near: Point; far: Point; bridge: Point; half: number };
  fields: { x: number; z: number; w: number; d: number }[];
  /** Where things that can be struck for materials lie. */
  nodes: { kind: Node['kind']; x: number; z: number }[];
}

export const along = (m: GameMap, x: number, z: number) => x * m.river.dx + z * m.river.dz;
export const across = (m: GameMap, x: number, z: number) => x * m.river.dz - z * m.river.dx;
export const isWater = (m: GameMap, x: number, z: number) => {
  const a = along(m, x, z);
  return a > m.river.lo && a < m.river.hi && Math.abs(across(m, x, z)) > m.river.half;
};

const cache = new Map<string, GameMap>();
export function makeMap(seed: string): GameMap {
  let m = cache.get(seed);
  if (m) return m;
  const s = { rng: hashSeed(seed + ':map') };
  const turn = range(s, 0, Math.PI * 2);
  const at = (angle: number, r: number): Point => ({ x: Math.sin(angle) * r, z: Math.cos(angle) * r });
  const spokes = [0, 1, 2, 3, 4].map((i) => turn + (i * Math.PI * 2) / 5);
  // Where each landmark lies: the five spokes, shuffled.
  const order = [0, 1, 2, 3, 4];
  for (let i = 4; i > 0; i--) { const j = Math.floor(nextRandom(s) * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const [ca, fa, fo, qu, ru] = order.map((i) => spokes[i]);
  const places: Record<Place, Point> = {
    hearth: { x: 0, z: 0 }, camp: at(ca, 68), farm: at(fa, 32), forest: at(fo, 56), quarry: at(qu, 58), ruins: at(ru, 62),
    smithy: { x: 0, z: 0 }, healer: { x: 0, z: 0 }, hall: { x: 0, z: 0 },
  };
  const dir = at(ca, 1);
  const river = { dx: dir.x, dz: dir.z, lo: 40, hi: 48, half: 3.2, near: at(ca, 37), far: at(ca, 51), bridge: at(ca, 44) };

  const buildings: Building[] = [];
  const add = (p: Point, w: number, d: number, h: number, kind: Building['kind'], roof: number) => { buildings.push({ x: p.x, z: p.z, w, d, h, kind, roof }); return buildings.length - 1; };
  // Buildings sit between the roads, in two rings.
  const roofs = [0xb0503c, 0x8a5a3a, 0x4f7a6a, 0x6a5a8a, 0xc08a3a];
  const lots: Point[] = [];
  for (let i = 0; i < 5; i++) { lots.push(at(spokes[i] + Math.PI / 5, 13 + range(s, -1, 1))); lots.push(at(spokes[i] + Math.PI / 5 + (i % 2 ? 0.2 : -0.2), 23 + range(s, -1, 1))); }
  const door = (p: Point): Point => { const l = Math.hypot(p.x, p.z) || 1; return { x: p.x - (p.x / l) * 4.2, z: p.z - (p.z / l) * 4.2 }; };
  lots.forEach((p, i) => {
    const kind = i === 0 ? 'smithy' : i === 2 ? 'healer' : i === 4 ? 'hall' : 'house';
    const big = kind === 'hall';
    add(p, big ? 7 : 4.6, big ? 6 : 4.2, big ? 4 : 2.8, kind, pick(s, roofs));
    if (kind !== 'house') places[kind] = door(p);
  });
  add(at(fa, 39), 6, 5, 3.4, 'barn', 0x9a4434);
  for (let i = 0; i < 4; i++) { const c = places.camp, a = (i * Math.PI) / 2 + 0.6; add({ x: c.x + Math.sin(a) * 8, z: c.z + Math.cos(a) * 8 }, 3.2, 3.2, 2, 'tent', 0x5a3a4a); }
  for (let i = 0; i < 7; i++) { const c = places.ruins, a = i * 0.9; add({ x: c.x + Math.sin(a) * 7, z: c.z + Math.cos(a) * 7 }, 1.4, 1.4, range(s, 1, 3.6), 'ruin', 0x8c8f98); }

  const fields = [-1, 1].map((side) => { const c = places.farm; return { x: c.x + Math.cos(fa) * 7.5 * side, z: c.z - Math.sin(fa) * 7.5 * side, w: 10, d: 10 }; });

  const clear = (x: number, z: number, r: number) =>
    Math.hypot(x, z) > 30 && !(along({ river } as GameMap, x, z) > river.lo - 2 && along({ river } as GameMap, x, z) < river.hi + 2) &&
    Object.entries(places).every(([k, p]) => Math.hypot(x - p.x, z - p.z) > (k === 'forest' ? 3 : k === 'farm' ? 17 : 12) + r) &&
    // Keep the roads from the village open.
    spokes.every((a) => { const d = at(a, 1), t = x * d.x + z * d.z; return t < 0 || Math.abs(x * d.z - z * d.x) > 3.5 + r; });

  const trees: Prop[] = [], rocks: Prop[] = [];
  const scatter = (list: Prop[], n: number, place: () => Point, r: number) => {
    for (let tries = 0, made = 0; made < n && tries < n * 12; tries++) {
      const p = place(), size = range(s, 0.75, 1.35);
      if (Math.hypot(p.x, p.z) > RADIUS || !clear(p.x, p.z, r) || list.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 3)) continue;
      list.push({ ...p, r: r * size, s: size }); made++;
    }
  };
  const around = (c: Point, r: number) => () => { const a = range(s, 0, Math.PI * 2), d = Math.sqrt(nextRandom(s)) * r; return { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d }; };
  scatter(trees, 60, around(places.forest, 27), 0.6);
  scatter(trees, 150, around({ x: 0, z: 0 }, RADIUS), 0.6);
  scatter(rocks, 24, around(places.quarry, 16), 1.1);
  scatter(rocks, 30, around({ x: 0, z: 0 }, RADIUS), 0.8);

  // Materials have their own dice, so adding more never moves a tree.
  const n = { rng: hashSeed(seed + ':nodes') }, nodes: GameMap['nodes'] = [];
  const lay = (kind: Node['kind'], count: number, c: Point, inner: number, outer: number) => {
    for (let tries = 0, made = 0; made < count && tries < count * 20; tries++) {
      const a = range(n, 0, Math.PI * 2), d = inner + Math.sqrt(nextRandom(n)) * (outer - inner), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
      const l = along({ river } as GameMap, x, z);
      if (Math.hypot(x, z) > RADIUS - 3 || (l > river.lo - 2 && l < river.hi + 2)) continue;
      if (buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + 1.2 && Math.abs(z - b.z) < b.d / 2 + 1.2)) continue;
      if ([...trees, ...rocks].some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1) || nodes.some((o) => Math.hypot(o.x - x, o.z - z) < 3)) continue;
      nodes.push({ kind, x, z }); made++;
    }
  };
  const hearth = places.hearth;
  lay('wood', 7, hearth, 26, 36); lay('wood', 16, places.forest, 3, 24);
  lay('stone', 5, hearth, 28, 42); lay('stone', 12, places.quarry, 2, 15);
  lay('herb', 7, places.farm, 14, 22); lay('herb', 16, hearth, 28, 70);
  lay('iron', 12, places.quarry, 2, 14);
  lay('shard', 12, places.ruins, 3, 14);

  m = { places, buildings, trees, rocks, river, fields, nodes };
  cache.set(seed, m);
  if (cache.size > 24) cache.delete(cache.keys().next().value!);
  return m;
}

const SHE = ['Ada', 'Cora', 'Elsa', 'Greta', 'Juna', 'Mara', 'Orla', 'Rhea', 'Tova', 'Vesna', 'Yara', 'Anwen', 'Dara', 'Edda', 'Isolde', 'Maud', 'Sunniva', 'Tamsin', 'Wren'];
const HE = ['Bram', 'Dunn', 'Fenn', 'Hollis', 'Ivo', 'Kell', 'Lio', 'Nils', 'Pim', 'Quin', 'Sten', 'Ulric', 'Wim', 'Zeb', 'Bodo', 'Cass', 'Garrit', 'Jory', 'Osric'];
const FIRST = [...SHE, ...HE];
const TRAITS = ['brave', 'timid', 'generous', 'greedy', 'cheerful', 'bitter', 'curious', 'proud', 'loyal', 'sly', 'devout', 'hot-headed', 'patient', 'lonely'];
const ORIGIN = ['was born under the old mill wheel', 'walked here from the drowned coast', 'served as a scout in the border war', 'was raised by a travelling tinker', 'fled an arranged marriage in the city', 'grew up in the bandit camp and left it', 'kept bees for a lord who lost everything', 'came with a caravan that never left'];
const EVENT = ['lost a brother in the ruins', 'once saved the whole harvest and was never thanked', 'owes money to someone across the river', 'found something in the quarry and reburied it', 'was blamed for a fire they did not start', 'promised a dying friend to look after this village', 'broke an oath and has not forgiven themselves', 'saw a light moving in the ruins at midwinter'];
const WANT = ['to be trusted with the village keys', 'to get rich enough to leave', 'to rebuild what their family had', 'to see the bandits gone for good', 'one true friend', 'to open the sealed door in the ruins', 'to be remembered in a song', 'a quiet life and a full larder'];
const FEAR = ['the dark of the forest', 'going hungry again', 'being found out', 'dying alone', 'the bandit chief', 'being useless', 'fire', 'losing this home too'];

export function persona(s: { rng: number }): Persona {
  const a = pick(s, TRAITS); let b = pick(s, TRAITS); if (b === a) b = TRAITS[(TRAITS.indexOf(a) + 3) % TRAITS.length];
  const origin = pick(s, ORIGIN);
  return { traits: [a, b], backstory: `${origin[0].toUpperCase()}${origin.slice(1)}. Later, ${pick(s, EVENT)}.`, want: pick(s, WANT), fear: pick(s, FEAR) };
}

export const freshName = (s: { rng: number }, taken: Set<string>, g?: 'f' | 'm') => {
  const free = (g === 'f' ? SHE : g === 'm' ? HE : FIRST).filter((n) => !taken.has(n));
  return free.length ? pick(s, free) : `${pick(s, FIRST)} the Younger`;
};

export function makeActor(id: string, name: string, kind: Actor['kind'], side: Actor['side'], at: Point, hp: number): Actor {
  return { id, name, kind, side, ai: false, x: at.x, z: at.z, facing: 0, hp, max: hp, dead: false, deadT: 0, state: 'idle', t: 0, hurtT: 0, tx: at.x, tz: at.z, home: { ...at }, post: { ...at }, rel: {}, memory: [], virtue: 0, say: '', sayT: 0 };
}

export const POSTS: Record<Job, Place> = { farmer: 'farm', woodcutter: 'forest', guard: 'hearth', trader: 'hall', healer: 'healer', smith: 'smithy' };

export function makeVillager(s: { rng: number }, m: GameMap, id: string, name: string, job: Job, ai: boolean, lot: number, story?: number): Actor {
  const houses = m.buildings.filter((b) => b.kind !== 'tent' && b.kind !== 'ruin' && b.kind !== 'barn');
  const b = houses[lot % houses.length], l = Math.hypot(b.x, b.z) || 1;
  const home = { x: b.x - (b.x / l) * 4 + range(s, -1, 1), z: b.z - (b.z / l) * 4 + range(s, -1, 1) };
  const a = makeActor(id, name, 'villager', 'village', home, job === 'guard' ? 90 : 55);
  a.job = job; a.ai = ai;
  const tale = story === undefined ? undefined : TALES[story];
  if (tale) { a.story = story; a.persona = { traits: [...tale.traits], backstory: tale.backstory, want: tale.want, fear: tale.fear }; }
  else a.persona = persona(s);
  const post = m.places[POSTS[job]];
  // Guards each watch a different road.
  const g = job === 'guard' ? [m.places.farm, m.river.near, m.places.hearth][lot % 3] : post;
  a.post = { x: g.x * (job === 'guard' ? 0.75 : 1) + range(s, -2, 2), z: g.z * (job === 'guard' ? 0.75 : 1) + range(s, -2, 2) };
  if (job === 'woodcutter') a.post = { x: post.x * 0.72 + range(s, -3, 3), z: post.z * 0.72 + range(s, -3, 3) };
  a.virtue = Math.round(range(s, -25, 45));
  if (a.persona.traits.includes('greedy') || a.persona.traits.includes('sly')) a.virtue -= 25;
  if (a.persona.traits.includes('generous') || a.persona.traits.includes('loyal')) a.virtue += 20;
  return a;
}
