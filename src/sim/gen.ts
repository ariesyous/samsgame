/**
 * Turns a seed code into a world and its people. The same code always gives the same start.
 * Changing how the valley is laid out changes what old codes mean, so bump VERSION when you do.
 * The lands outside it have their own dice, so they can grow without disturbing the valley.
 */
import { FARLANDS, type Land, RING } from './lands';
import { nextRandom, pick, range } from './rng';
import { TALES } from './stories';
import { type Actor, clamp, FAR, type Job, type MobKind, type NodeKind, type Persona, type Point, RADIUS, VALLEY } from './types';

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

export interface Building extends Point { w: number; d: number; h: number; kind: 'house' | 'smithy' | 'healer' | 'hall' | 'barn' | 'tent' | 'ruin' | 'hut'; roof: number; land?: number }
export interface Prop extends Point { r: number; s: number; land?: number }
export type Place = 'hearth' | 'farm' | 'forest' | 'quarry' | 'ruins' | 'camp' | 'smithy' | 'healer' | 'hall';
/** A band of monsters that keeps to one spot. */
export interface Camp extends Point { id: number; land: number; kinds: MobKind[] }
export interface Station {
  land: Land;
  /** The bearing from the hearth that runs down the middle of the land. */
  angle: number;
  /** The waystation, and the old thing's lair. */
  at: Point; lair: Point;
  /** Far lands only: the middle of the round country, and the door in the pass that leads to it. */
  centre?: Point; gate?: Point;
}
export interface GameMap {
  places: Record<Place, Point>;
  buildings: Building[];
  trees: Prop[]; rocks: Prop[];
  /** Mountains between the lands and round the edge of the world. */
  peaks: Prop[];
  /** The river is the strip where the distance along (dx,dz) is between lo and hi, except at the bridge. It ends in a pool each side. */
  river: { dx: number; dz: number; lo: number; hi: number; near: Point; far: Point; bridge: Point; half: number; end: number; pools: Point[]; pool: number };
  fields: { x: number; z: number; w: number; d: number }[];
  /** Where things that can be struck for materials lie. */
  nodes: { kind: NodeKind; x: number; z: number }[];
  stations: Station[];
  camps: Camp[];
  chests: (Point & { tier: number })[];
  /** Old lamps in the far lands, waiting for someone to light them. */
  lamps: (Point & { land: number })[];
  /** The big things you steer by in the far lands: wrecks, windmills, chimneys. */
  sights: Prop[];
  /** Solid things near a spot. */
  near(x: number, z: number): Prop[];
}

/** A waystation keeps monsters out this far. */
export const WARD = 15;

export const along = (m: GameMap, x: number, z: number) => x * m.river.dx + z * m.river.dz;
export const across = (m: GameMap, x: number, z: number) => x * m.river.dz - z * m.river.dx;
/** The rocks round a pool: you are stopped this far out from its water. */
export const POOL_RIM = 0.8;
/** What stops you is exactly what is drawn: the channel to its ends, and both pools. */
export const isWater = (m: GameMap, x: number, z: number) => {
  const a = along(m, x, z), c = Math.abs(across(m, x, z)), r = m.river;
  if (a > r.lo && a < r.hi && c > r.half && c <= r.end) return true;
  return r.pools.some((p) => Math.hypot(x - p.x, z - p.z) < r.pool + POOL_RIM);
};
/** Moves a spot in or near the water to the closest dry ground, `room` clear of it. */
export function dryOut(r: GameMap['river'], p: Point, room: number) {
  const a = p.x * r.dx + p.z * r.dz, c = p.x * r.dz - p.z * r.dx;
  if (a > r.lo - room && a < r.hi + room && Math.abs(c) > r.half && Math.abs(c) <= r.end) {
    const to = a < (r.lo + r.hi) / 2 ? r.lo - room : r.hi + room;
    p.x = r.dx * to + r.dz * c; p.z = r.dz * to - r.dx * c;
  }
  for (const q of r.pools) {
    const d = Math.hypot(p.x - q.x, p.z - q.z), min = r.pool + POOL_RIM + room;
    if (d >= min) continue;
    const ux = d > 0.01 ? (p.x - q.x) / d : r.dx, uz = d > 0.01 ? (p.z - q.z) / d : r.dz;
    p.x = q.x + ux * (min + 0.01); p.z = q.z + uz * (min + 0.01);
  }
}
const gap = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** The land of the ring that lies in this direction from the hearth. */
export function wedgeAt(m: GameMap, x: number, z: number): Station {
  const a = Math.atan2(x, z);
  let best = m.stations[0];
  for (let i = 1; i < RING.length; i++) if (Math.abs(gap(a, m.stations[i].angle)) < Math.abs(gap(a, best.angle))) best = m.stations[i];
  return best;
}
/** Which land this spot is in, or null in the valley. */
export function landAt(m: GameMap, x: number, z: number): Station | null {
  const r = Math.hypot(x, z);
  if (r < VALLEY + 8) return null;
  const s = wedgeAt(m, x, z);
  return r > FAR.gate + 4 ? m.stations[s.land.id + RING.length] : s;
}
/** How far out along a land's own bearing a spot is, and how far to the side. */
export const bearings = (s: Station, x: number, z: number) => { const c = Math.cos(s.angle), n = Math.sin(s.angle); return { out: x * n + z * c, side: x * c - z * n }; };
/** The world has an edge: the ring, the passes out of it and the round lands beyond. Moves a spot outside all of them to the nearest one. */
export function confine(m: GameMap, p: Point) {
  const r = Math.hypot(p.x, p.z);
  if (r <= RADIUS) return;
  const s = wedgeAt(m, p.x, p.z), { out, side } = bearings(s, p.x, p.z);
  const deep = Math.hypot(out - FAR.centre, side);
  if (deep <= FAR.r || (Math.abs(side) <= FAR.pass && out < FAR.centre)) return;
  const spots: [number, number][] = [
    [(out * RADIUS) / r, (side * RADIUS) / r],
    [clamp(out, RADIUS - 1, FAR.centre), clamp(side, -FAR.pass, FAR.pass)],
    [FAR.centre + ((out - FAR.centre) * FAR.r) / deep, (side * FAR.r) / deep],
  ];
  const [u, v] = spots.reduce((a, b) => (Math.hypot(b[0] - out, b[1] - side) < Math.hypot(a[0] - out, a[1] - side) ? b : a));
  const c = Math.cos(s.angle), n = Math.sin(s.angle);
  p.x = u * n + v * c; p.z = u * c - v * n;
}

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
  const end = VALLEY + 6;
  const pools = [-end, end].map((c) => ({ x: dir.x * 44 + dir.z * c, z: dir.z * 44 - dir.x * c }));
  const river = { dx: dir.x, dz: dir.z, lo: 40, hi: 48, half: 3.2, near: at(ca, 37), far: at(ca, 51), bridge: at(ca, 44), end, pools, pool: 7 };

  const buildings: Building[] = [];
  const add = (p: Point, w: number, d: number, h: number, kind: Building['kind'], roof: number, land?: number) => { buildings.push({ x: p.x, z: p.z, w, d, h, kind, roof, ...(land === undefined ? {} : { land }) }); return buildings.length - 1; };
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

  const inStrip = (x: number, z: number) => { const l = x * river.dx + z * river.dz; return l > river.lo - 2 && l < river.hi + 2; };
  const clear = (x: number, z: number, r: number) =>
    Math.hypot(x, z) > 30 && !inStrip(x, z) &&
    Object.entries(places).every(([k, p]) => Math.hypot(x - p.x, z - p.z) > (k === 'forest' ? 3 : k === 'farm' ? 17 : 12) + r) &&
    // Keep the roads from the village open.
    spokes.every((a) => { const d = at(a, 1), t = x * d.x + z * d.z; return t < 0 || Math.abs(x * d.z - z * d.x) > 3.5 + r; });

  const trees: Prop[] = [], rocks: Prop[] = [];
  const scatter = (list: Prop[], n: number, place: () => Point, r: number) => {
    for (let tries = 0, made = 0; made < n && tries < n * 12; tries++) {
      const p = place(), size = range(s, 0.75, 1.35);
      if (Math.hypot(p.x, p.z) > VALLEY || !clear(p.x, p.z, r) || list.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 3)) continue;
      list.push({ ...p, r: r * size, s: size }); made++;
    }
  };
  const around = (c: Point, r: number) => () => { const a = range(s, 0, Math.PI * 2), d = Math.sqrt(nextRandom(s)) * r; return { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d }; };
  scatter(trees, 60, around(places.forest, 27), 0.6);
  scatter(trees, 150, around({ x: 0, z: 0 }, VALLEY), 0.6);
  scatter(rocks, 24, around(places.quarry, 16), 1.1);
  scatter(rocks, 30, around({ x: 0, z: 0 }, VALLEY), 0.8);

  // Materials have their own dice, so adding more never moves a tree.
  const n = { rng: hashSeed(seed + ':nodes') }, nodes: GameMap['nodes'] = [];
  const lay = (kind: NodeKind, count: number, c: Point, inner: number, outer: number) => {
    for (let tries = 0, made = 0; made < count && tries < count * 20; tries++) {
      const a = range(n, 0, Math.PI * 2), d = inner + Math.sqrt(nextRandom(n)) * (outer - inner), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
      if (Math.hypot(x, z) > VALLEY - 3 || inStrip(x, z)) continue;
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

  const peaks: Prop[] = [], stations: Station[] = [], camps: Camp[] = [], chests: GameMap['chests'] = [];
  // Chests in the valley: at the far side of each landmark.
  [ca, fo, qu, ru].forEach((a, i) => chests.push({ ...at(a + (i % 2 ? 0.34 : -0.34), 76), tier: i + 1 > 3 ? 3 : i + 1 }));

  /* ───────── the lands outside ───────── */

  const bearing = { forest: fo, farm: fa, quarry: qu, camp: ca, ruins: ru };
  const o = { rng: hashSeed(seed + ':lands') };
  for (const land of RING) {
    const angle = bearing[land.beyond];
    const station: Station = { land, angle, at: at(angle, 128), lair: at(angle, 212) };
    stations.push(station);
    const c = station.at;
    // A few huts around the waystone, open toward the road.
    for (const [side, out, w] of [[-1, -3, 4.4], [1, -3, 4.4], [1, 7, 3.6]] as const) {
      const p = at(angle + (side * 9) / 128, 128 + out);
      add(p, w, w - 0.4, 2.6, 'hut', land.leaf[0], land.id);
    }
    const spot = (lo: number, hi: number, spread: number): Point => at(angle + range(o, -spread, spread), range(o, lo, hi));
    const roomy = (p: Point, room: number) => Math.hypot(p.x - c.x, p.z - c.z) > WARD + room && Math.hypot(p.x - station.lair.x, p.z - station.lair.z) > 16 + room;
    // Camps, spread over the land so there is always a band ahead of you.
    const rings = [152, 152, 172, 172, 190, 190, 112];
    rings.forEach((r, i) => {
      const side = i === 6 ? (nextRandom(o) < 0.5 ? -1 : 1) : i % 2 ? 1 : -1;
      const p = at(angle + side * range(o, 0.16, 0.44) * (i === 6 ? 1.1 : 1), r + range(o, -7, 7));
      const first = land.mobs[i % 2], brute = land.mobs[2];
      const kinds: MobKind[] = [first, first, land.mobs[(i + 1) % 2]];
      if (i >= 2) kinds.push(land.mobs[i % 2]);
      if (brute && i >= 3 && i <= 5) kinds.push(brute);
      camps.push({ id: camps.length, land: land.id, x: p.x, z: p.z, kinds });
    });
    // Chests near the deeper camps.
    for (const side of [-1, 1]) chests.push({ ...at(angle + side * range(o, 0.36, 0.5), range(o, 160, 205)), tier: land.id + 4 });
    // Things that grow and lie about.
    const grow = (list: Prop[], count: number, r: number) => {
      for (let tries = 0, made = 0; made < count && tries < count * 8; tries++) {
        const p = spot(100, RADIUS - 6, Math.PI / 5), size = range(o, 0.8, 1.45);
        const d = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z);
        // The road to the lair stays open, and so do camps and the waystation.
        if (Math.abs(gap(a, angle)) * d < 5 || !roomy(p, 2) || camps.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < 8) || chests.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < 3)) continue;
        if (list.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 3.2)) continue;
        list.push({ x: p.x, z: p.z, r: r * size, s: size, land: land.id }); made++;
      }
    };
    grow(trees, land.tree === 'thorn' ? 190 : land.tree === 'dead' || land.tree === 'charred' ? 90 : 130, 0.6);
    grow(rocks, 34, 0.9);
    // Materials.
    land.nodes.forEach((kind, i) => {
      for (let tries = 0, made = 0; made < (i === 0 ? 22 : 8) && tries < 400; tries++) {
        const p = spot(108, 225, Math.PI / 5 - 0.08);
        if (!roomy(p, -2) || [...trees, ...rocks].some((t) => Math.abs(t.x - p.x) < 2 && Math.abs(t.z - p.z) < 2) || nodes.some((q) => Math.abs(q.x - p.x) < 3 && Math.abs(q.z - p.z) < 3)) continue;
        nodes.push({ kind, x: p.x, z: p.z }); made++;
      }
    });
  }
  // Mountain ranges between neighbouring lands, with a pass through each.
  const sorted = [...stations].sort((a, b) => gap(a.angle, turn) - gap(b.angle, turn));
  for (const st of sorted) {
    const edge = st.angle + Math.PI / 5;
    for (let r = 108; r < RADIUS; r += 6.5) {
      if (r > 146 && r < 176) continue;
      const p = at(edge + range(o, -0.012, 0.012), r), size = range(o, 0.9, 1.35) * (r > 200 ? 1.2 : 1);
      peaks.push({ x: p.x, z: p.z, r: 4.2 * size, s: size });
    }
  }
  for (let i = 0; i < 150; i++) {
    const p = at((i / 150) * Math.PI * 2, RADIUS + 6 + range(o, 0, 8)), size = range(o, 1.4, 2.4);
    peaks.push({ x: p.x, z: p.z, r: 4 * size, s: size });
  }

  /* ───────── the far lands, behind them ───────── */

  const q = { rng: hashSeed(seed + ':far') }, lamps: GameMap['lamps'] = [], sights: Prop[] = [];
  // The passes are cut through mountains that were already there.
  const inPass = (p: Prop) => stations.some((st) => { const b = bearings(st, p.x, p.z); return b.out > FAR.gate - 12 && Math.abs(b.side) < FAR.pass + p.r; });
  peaks.splice(0, peaks.length, ...peaks.filter((p) => !inPass(p)));
  for (const land of FARLANDS) {
    const angle = bearing[land.beyond];
    // Out is along the bearing from the middle of the round land. Side is across it.
    const spot = (out: number, side: number): Point => { const c = Math.cos(angle), n = Math.sin(angle), u = FAR.centre + out; return { x: u * n + side * c, z: u * c - side * n }; };
    const near = (out: number, side: number, off: number) => spot(out + range(q, -off, off), side + range(q, -off, off));
    const station: Station = { land, angle, at: at(angle, FAR.station), lair: at(angle, FAR.lair), centre: at(angle, FAR.centre), gate: at(angle, FAR.gate) };
    stations.push(station);
    for (const [side, out, w] of [[-9, -3, 4.4], [9, -3, 4.4], [9, 7, 3.6]] as const) add(spot(FAR.station - FAR.centre + out, side), w, w - 0.4, 2.6, 'hut', land.leaf[0], land.id);
    const first = camps.length;
    ([[-62, -45], [-62, 45], [-32, -28], [-32, 28], [-20, -66], [-20, 66], [2, 0], [8, -41], [8, 41], [32, -70], [32, 70], [66, -43], [66, 43]] as const).forEach(([out, side], i) => {
      const p = near(out, side, 5), a = land.mobs[i % 2], b = land.mobs[(i + 1) % 2], brute = land.mobs[2];
      // Where the second sort is the heavy one, never more than two of those together.
      const kinds: MobKind[] = brute ? (i % 3 === 2 || i > 8 ? [a, a, b, brute] : [a, a, b]) : i > 5 ? [land.mobs[0], land.mobs[0], land.mobs[1], land.mobs[1]] : [land.mobs[0], land.mobs[0], land.mobs[1]];
      camps.push({ id: camps.length, land: land.id, x: p.x, z: p.z, kinds });
    });
    const mine = camps.slice(first);
    for (const [out, side] of [[-44, -76], [-44, 76], [50, -66], [50, 66]] as const) chests.push({ ...near(out, side, 4), tier: land.id + 4 });
    for (const [out, side] of [[-72, 24], [-4, -86], [-4, 86], [40, -48], [40, 48]] as const) lamps.push({ ...near(out, side, 3), land: land.id });
    const kept = [...chests.slice(-4), ...lamps.slice(-5)], seen: Prop[] = [];
    for (const [out, side] of [[-24, 15], [22, -20], [27, 23], [-46, -54], [17, 63], [-7, -52]] as const) seen.push({ ...near(out, side, 2), r: 2.6, s: range(q, 0.9, 1.15), land: land.id });
    sights.push(...seen);
    const open = (p: Point, room: number) => {
      const b = bearings(station, p.x, p.z);
      return Math.abs(b.side) > 4 + room && Math.hypot(p.x - station.at.x, p.z - station.at.z) > WARD + room && Math.hypot(p.x - station.lair.x, p.z - station.lair.z) > 17 + room
        && !kept.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < 3 + room) && !seen.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < k.r + 2.5 + room);
    };
    const anywhere = () => { const a = range(q, 0, Math.PI * 2), d = Math.sqrt(nextRandom(q)) * (FAR.r - 5); return spot(Math.cos(a) * d, Math.sin(a) * d); };
    const own: Prop[] = [];
    const grow = (list: Prop[], count: number, r: number, gap: number) => {
      for (let tries = 0, made = 0; made < count && tries < count * 10; tries++) {
        const p = anywhere(), size = range(q, 0.8, 1.45);
        if (!open(p, 1.5) || mine.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < 8) || own.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < gap)) continue;
        const t = { x: p.x, z: p.z, r: r * size, s: size, land: land.id }; list.push(t); own.push(t); made++;
      }
    };
    grow(trees, { maple: 170, palm: 90, crag: 120, pipe: 100, crystal: 110 }[land.tree as 'maple'] ?? 100, 0.6, 3.4);
    grow(rocks, land.tree === 'crag' ? 70 : 40, 0.9, 3.4);
    land.nodes.forEach((kind, i) => {
      const from = nodes.length;
      for (let tries = 0, made = 0; made < (i === 0 ? 30 : 9) && tries < 600; tries++) {
        const p = anywhere();
        if (!open(p, 0) || own.some((t) => Math.abs(t.x - p.x) < 2 && Math.abs(t.z - p.z) < 2) || nodes.slice(from - 60 > 0 ? from - 60 : 0).some((o) => Math.abs(o.x - p.x) < 3 && Math.abs(o.z - p.z) < 3)) continue;
        nodes.push({ kind, x: p.x, z: p.z }); made++;
      }
    });
    // Mountains all the way round, but for the way in.
    for (let i = 0; i < 74; i++) {
      const a = (i / 74) * Math.PI * 2, d = FAR.r + 6 + range(q, 0, 7), size = range(q, 1.4, 2.3), p = { ...spot(Math.cos(a) * d, Math.sin(a) * d), r: 4 * size, s: size };
      const b = bearings(station, p.x, p.z);
      if (!(b.out < FAR.centre && Math.abs(b.side) < FAR.pass + p.r)) peaks.push(p);
    }
  }

  // Nothing grows, lies or camps in the water. Whatever landed there moves to the bank, keeping its number.
  for (const t of [...trees, ...rocks]) dryOut(river, t, t.r + 0.5);
  for (const p of nodes) dryOut(river, p, 1);
  for (const p of chests) dryOut(river, p, 1.5);
  for (const p of camps) dryOut(river, p, 6);

  // Looking up what is solid nearby must be quick, with this much of it.
  const CELL = 8, grid = new Map<number, Prop[]>(), key = (i: number, j: number) => i * 1000 + j;
  for (const list of [trees, rocks, peaks, sights]) for (const t of list) {
    const reach = t.r + 1.5;
    for (let i = Math.floor((t.x - reach) / CELL); i <= Math.floor((t.x + reach) / CELL); i++) for (let j = Math.floor((t.z - reach) / CELL); j <= Math.floor((t.z + reach) / CELL); j++) {
      const k = key(i, j); const cell = grid.get(k); if (cell) cell.push(t); else grid.set(k, [t]);
    }
  }
  const none: Prop[] = [];

  m = { places, buildings, trees, rocks, peaks, river, fields, nodes, stations, camps, chests, lamps, sights, near: (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? none };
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
  return { id, name, kind, side, ai: false, x: at.x, z: at.z, facing: 0, hp, max: hp, dead: false, deadT: 0, state: 'idle', t: 0, hurtT: 0, tx: at.x, tz: at.z, home: { x: at.x, z: at.z }, post: { x: at.x, z: at.z }, rel: {}, memory: [], virtue: 0, say: '', sayT: 0 };
}

export const POSTS: Record<Job, Place> = { farmer: 'farm', woodcutter: 'forest', guard: 'hearth', trader: 'hall', healer: 'healer', smith: 'smithy' };

export function makeVillager(s: { rng: number }, m: GameMap, id: string, name: string, job: Job, ai: boolean, lot: number, story?: number): Actor {
  const houses = m.buildings.filter((b) => b.kind !== 'tent' && b.kind !== 'ruin' && b.kind !== 'barn' && b.kind !== 'hut');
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

/** The people of the far lands have names of their own, so the lists above can stay as they were. */
const FAR_SHE = ['Aubrin', 'Calla', 'Delphine', 'Ismay', 'Keziah', 'Liesl', 'Marrow', 'Nerys', 'Oona', 'Perpetua', 'Sable', 'Thea', 'Ursa', 'Willa', 'Zinnia'];
const FAR_HE = ['Alaric', 'Barnaby', 'Corvin', 'Dov', 'Emeric', 'Faolan', 'Gideon', 'Halvard', 'Ingmar', 'Jasper', 'Lorcan', 'Magnus', 'Orrin', 'Percival', 'Tobiah'];

/** The people at the waystations, near or far. The same three stories in each land, with names from the seed. */
export function makeStationFolk(seed: string, taken: Set<string>, far = false): Actor[] {
  const m = makeMap(seed), s = { rng: hashSeed(seed + (far ? ':farfolk' : ':stations')) }, out: Actor[] = [];
  TALES.forEach((t, story) => {
    if (t.land === undefined || !!m.stations[t.land].land.far !== far) return;
    const st = m.stations[t.land];
    const name = far ? pick(s, (t.g === 'f' ? FAR_SHE : FAR_HE).filter((n) => !taken.has(n))) : freshName(s, taken, t.g);
    taken.add(name);
    const k = out.filter((a) => a.land === t.land).length, home = Math.hypot(st.at.x, st.at.z);
    const bearing = st.angle + ([-0.042, 0.042, 0.012][k % 3] * 128) / home, r = home + [-4.5, -4.5, 5][k % 3];
    const spot = { x: Math.sin(bearing) * r, z: Math.cos(bearing) * r };
    const a = makeActor(`folk${story}`, name, 'villager', 'village', spot, 200);
    a.job = t.job; a.story = story; a.land = t.land;
    a.persona = { traits: [...t.traits], backstory: t.backstory, want: t.want, fear: t.fear };
    out.push(a);
  });
  return out;
}
