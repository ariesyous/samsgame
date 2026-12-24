/** The land itself: ground, roads, river, buildings and everything that grows, in the valley, the ring of lands round it and the far lands behind those. */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { along, bearings, type Building, type GameMap, isWater, landAt, type Prop, type Station, WARD } from '../sim/gen';
import { type Land, RING } from '../sim/lands';
import { EDGE, FAR, type Point, RADIUS, VALLEY } from '../sim/types';
import { Geo, rand, ring } from './geo';
import { cap, scatterFar, sight, treeFar } from './farlands';
import { HAZE, type Materials } from './materials';

export interface Valley {
  setBurnt(burnt: number[]): void; flame: Mesh;
  /** The gates in the passes, and the door in the ruins. */
  setOpen(passes: boolean, door: boolean): void;
  /** Stop drawing what is lost in the haze. */
  cull(x: number, z: number): void;
  dispose(): void;
}

/** The side of one square of scenery, drawn and hidden as a whole. */
const CELL = 46;

function strip(g: Geo, ax: number, az: number, bx: number, bz: number, w: number, y: number, color: number) {
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
  g.plate([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]], y, color);
}

function house(b: Building, burnt: boolean, ink: number): Geo {
  const g = new Geo(ink), { x, z, w, d, h } = b;
  // The door looks toward the hearth.
  const fx = Math.abs(x) > Math.abs(z) ? -Math.sign(x) : 0, fz = fx ? 0 : -Math.sign(z || 1);
  const wall = burnt ? 0x2e2a2c : b.kind === 'smithy' ? 0x9a9aa4 : b.kind === 'barn' ? 0xa8543c : b.kind === 'hut' ? 0xc9b694 : 0xe6d3ae, beam = burnt ? 0x1c191b : 0x6a4630;
  if (b.kind === 'ruin') return g.box(x, h / 2, z, w, h, d, 0x9a9da6, { taper: 0.86, ry: 0 }).box(x + 0.5, h + 0.15, z, w * 0.5, 0.3, d * 0.5, 0x7a9a5a);
  if (b.kind === 'tent') return g.box(x, h / 2, z, w, h, d, b.roof, { taper: 0.08 }).box(x, h + 0.2, z, 0.12, 0.6, 0.12, beam).box(x + 0.3, h + 0.35, z, 0.55, 0.3, 0.05, 0xd9483b);
  if (burnt) {
    g.box(x, 0.45, z, w, 0.9, d, wall);
    for (const [ox, oz, t] of [[-1, -1, 1.9], [1, -1, 1.2], [-1, 1, 0.9], [1, 1, 2.2]]) g.box(x + (ox * w) / 2.2, t / 2 + 0.6, z + (oz * d) / 2.2, 0.28, t, 0.28, beam);
    return g.box(x, 1.1, z, w * 0.8, 0.2, 0.2, beam, { rz: 0.3, ry: 0.5 });
  }
  // A stone footing, then walls, beams and a two-part roof.
  g.box(x, 0.18, z, w + 0.24, 0.36, d + 0.24, 0x8c8a90).box(x, h / 2, z, w, h, d, wall).box(x, h - 0.12, z, w + 0.1, 0.18, d + 0.1, beam);
  for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + (ox * w) / 2, h / 2, z + (oz * d) / 2, 0.26, h, 0.26, beam);
  g.box(x, h + 0.75, z, w + 0.9, 1.5, d + 0.9, b.roof, { taper: 0.22 }).box(x, h + 0.12, z, w + 1.1, 0.16, d + 1.1, beam).box(x, h + 1.56, z, w * 0.34, 0.14, d * 0.34, beam);
  g.box(x + w * 0.24, h + 1.45, z, 0.5, 0.9, 0.5, 0x8c8f98).box(x + w * 0.24, h + 1.95, z, 0.64, 0.14, 0.64, 0x6a6c78);
  g.quad(x + (fx * w) / 2 + fx * 0.03, 0.85, z + (fz * d) / 2 + fz * 0.03, fx, fz, 1.1, 1.7, beam);
  g.quad(x + (fx * w) / 2 + fx * 0.05 + fz * 0.3, 0.9, z + (fz * d) / 2 + fz * 0.05 - fx * 0.3, fx, fz, 0.1, 0.1, 0xf6bf26, true);
  for (const s of [-1, 1]) {
    const wx = x + (fx * w) / 2 + fx * 0.03 + fz * s * (fx ? d : w) * 0.3, wz = z + (fz * d) / 2 + fz * 0.03 - fx * s * (fx ? d : w) * 0.3;
    g.quad(wx, 1.55, wz, fx, fz, 0.74, 0.74, beam).quad(wx + fx * 0.02, 1.55, wz + fz * 0.02, fx, fz, 0.58, 0.58, 0xffd58a, true).quad(wx + fx * 0.04, 1.55, wz + fz * 0.04, fx, fz, 0.07, 0.6, beam);
  }
  if (b.kind === 'smithy') g.box(x + fx * (w / 2 + 0.9), 0.4, z + fz * (d / 2 + 0.9) + 1.4, 0.9, 0.8, 0.5, 0x3c3c46).box(x + fx * (w / 2 + 0.9), 0.95, z + fz * (d / 2 + 0.9) + 1.4, 1.2, 0.28, 0.45, 0x55555f);
  if (b.kind === 'healer') g.box(x + (fx * w) / 2 + fx * 0.1, h + 0.1, z + (fz * d) / 2 + fz * 0.1, fx ? 0.1 : 1, 0.3, fz ? 0.1 : 1, 0x3fae66).box(x + (fx * w) / 2 + fx * 0.1, h + 0.1, z + (fz * d) / 2 + fz * 0.1, fx ? 0.1 : 0.3, 1, fz ? 0.1 : 0.3, 0x3fae66);
  if (b.kind === 'hall') g.cyl(x, h + 2.4, z, 0.08, 0.08, 1.8, 6, beam).box(x + 0.7, h + 2.95, z, 1.3, 0.75, 0.06, 0xf6bf26);
  return g;
}

/** A tree of the sort that grows in that land. */
function tree(g: Geo, t: Prop, land: Land, i: number) {
  if (land.far) return treeFar(g, t, land, i);
  const s = t.s, { x, z } = t, c = land.leaf[i % 2], trunk = land.trunk, turn = i * 2.4;
  const limb = (y: number, len: number, lean: number, ry: number) => g.box(x + Math.cos(ry) * len * 0.4, y * s, z - Math.sin(ry) * len * 0.4, len * s, 0.14 * s, 0.14 * s, trunk, { ry, rz: lean });
  switch (land.tree) {
    case 'thorn':
      g.cyl(x, 1.1 * s, z, 0.36 * s, 0.18 * s, 2.2 * s, 5, trunk, { rz: (rand(i) - 0.5) * 0.2 });
      g.cyl(x, 2.5 * s, z, 1.6 * s, 0.2, 1.5 * s, 6, c).cyl(x, 3.5 * s, z, 1.2 * s, 0, 1.7 * s, 6, land.leaf[2]);
      if (i % 3 === 0) limb(1.5, 1.3, 0.35, turn);
      if (i % 7 === 0) g.box(x + 0.9 * s, 1.5 * s, z, 0.04, 1.7 * s, 0.04, 0xe8eef0, { ink: 0 }).ball(x + 0.9 * s, 0.72 * s, z, 0.2 * s, 0.3 * s, 0.2 * s, 0xe8eef0, { n: 6 });
      break;
    case 'willow':
      g.cyl(x, 0.9 * s, z, 0.34 * s, 0.22 * s, 1.8 * s, 5, trunk).ball(x, 2.3 * s, z, 1.5 * s, 0.9 * s, 1.5 * s, c, { n: 7 });
      for (let k = 0; k < 6; k++) { const a = turn + k * 1.05; g.box(x + Math.sin(a) * 1.25 * s, 1.55 * s, z + Math.cos(a) * 1.25 * s, 0.34 * s, 1.3 * s, 0.14 * s, land.leaf[(i + 1) % 3], { taper: 1.6, ry: a, ink: 0 }); }
      break;
    case 'snowpine':
      g.cyl(x, 0.55 * s, z, 0.26 * s, 0.2 * s, 1.1 * s, 5, trunk);
      for (let k = 0; k < 3; k++) { const r = (1.45 - k * 0.34) * s, y = (1.7 + k * 0.95) * s; g.cyl(x, y, z, r, 0.05, 1.5 * s, 6, c).cyl(x, y + 0.46 * s, z, r * 0.5, 0, 0.66 * s, 6, 0xf2f6fc, { ink: 0 }); }
      break;
    case 'charred':
      g.cyl(x, 1.3 * s, z, 0.3 * s, 0.08 * s, 2.6 * s, 5, trunk, { rz: (rand(i) - 0.5) * 0.3 });
      limb(1.6, 1.4, 0.5, turn); limb(2.1, 1.0, 0.6, turn + 2.6);
      if (i % 3 === 0) g.box(x, 2.66 * s, z, 0.14 * s, 0.14 * s, 0.14 * s, 0xff8a3a, { glow: true, ink: 0 }).box(x + 0.18 * s, 0.12, z + 0.2, 0.3, 0.14, 0.3, 0xd8622a, { glow: true, ink: 0 });
      break;
    default:
      g.cyl(x, 1.2 * s, z, 0.34 * s, 0.1 * s, 2.4 * s, 5, trunk, { rz: (rand(i) - 0.5) * 0.35 });
      limb(1.5, 1.6, 0.45, turn); limb(2.0, 1.2, 0.7, turn + 2.2); limb(2.4, 0.8, 0.9, turn + 4.1);
  }
}

export function buildValley(scene: Scene, mats: Materials, m: GameMap, high: boolean): Valley {
  const ink = high ? 0.06 : 0, meshes: Mesh[] = [], chunks: { mesh: Mesh; x: number; z: number }[] = [];
  const keep = (g: Geo, name: string, mat = mats.land) => { const mesh = g.build(name, scene); mesh.material = mat; mesh.alwaysSelectAsActiveMesh = true; meshes.push(mesh); return mesh; };
  const cells = new Map<string, Geo>();
  /** The square of scenery that a spot belongs to. */
  const on = (x: number, z: number) => {
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let g = cells.get(key); if (!g) cells.set(key, (g = new Geo(ink)));
    return g;
  };
  const P = m.places, near5 = m.stations.slice(0, RING.length), far5 = m.stations.slice(RING.length);
  const polar = (a: number, r: number): Point => ({ x: Math.sin(a) * r, z: Math.cos(a) * r });

  /* ───────── the ground, laid in layers a little apart so they never fight ───────── */
  const land = new Geo(0);
  land.plate(ring(EDGE + 110, 48), -0.07, 0x5f6470);
  for (const s of near5) {
    const pts: [number, number][] = [[0, 0]];
    for (let i = 0; i <= 10; i++) { const p = polar(s.angle - Math.PI / 5 + (i / 10) * (Math.PI * 2 / 5), RADIUS + 20); pts.push([p.x, p.z]); }
    land.plate(pts, -0.055, s.land.ground);
  }
  for (const s of far5) {
    const c = s.centre!;
    land.plate(ring(FAR.r + 24, 40, c.x, c.z), -0.048, s.land.ground);
    // The floor of the pass, trodden by both sides.
    const a = polar(s.angle, FAR.gate - 14), b = polar(s.angle, FAR.inner + 10);
    strip(land, a.x, a.z, b.x, b.z, FAR.pass * 2 + 5, -0.043, s.land.patch);
  }
  land.plate(ring(VALLEY + 6, 56, 0, 0, 0.06), -0.04, 0x86b45a);
  for (let i = 0; i < (high ? 220 : 60); i++) {
    const a = rand(i) * Math.PI * 2, d = Math.sqrt(rand(i + 900)) * VALLEY;
    land.plate(ring(1.5 + rand(i + 50) * 3.5, 7, Math.sin(a) * d, Math.cos(a) * d, 0.6), -0.032 + (i % 5) * 0.001, [0x7aa852, 0x93c064, 0x80ae56][i % 3]);
  }
  for (const s of far5) for (let i = 0; i < (high ? 130 : 36); i++) {
    const n = i + s.land.id * 500, a = rand(n) * Math.PI * 2, d = Math.sqrt(rand(n + 7)) * (FAR.r + 6);
    land.plate(ring(2 + rand(n + 3) * 6, 7, s.centre!.x + Math.sin(a) * d, s.centre!.z + Math.cos(a) * d, 0.7), -0.03 + (i % 5) * 0.001, i % 4 ? s.land.patch : s.land.road);
  }
  for (const s of near5) for (let i = 0; i < (high ? 110 : 30); i++) {
    const n = i + s.land.id * 500, a = s.angle + (rand(n) - 0.5) * (Math.PI * 2 / 5), d = VALLEY - 2 + rand(n + 7) * (RADIUS - VALLEY);
    const p = polar(a, d);
    land.plate(ring(1.6 + rand(n + 3) * 5, 7, p.x, p.z, 0.7), -0.03 + (i % 5) * 0.001, i % 4 ? s.land.patch : s.land.ground);
  }
  land.plate(ring(27, 20, P.forest.x, P.forest.z, 0.25), -0.02, 0x567e46);
  land.plate(ring(16, 14, P.quarry.x, P.quarry.z, 0.3), -0.019, 0xa8a092);
  land.plate(ring(11, 14, P.ruins.x, P.ruins.z, 0.3), -0.018, 0x9a9a86);
  land.plate(ring(12, 14, P.camp.x, P.camp.z, 0.3), -0.017, 0x9a7a58);
  land.plate(ring(10.5, 18, 0, 0, 0.12), -0.01, 0xc9a878);
  for (const [k, p] of Object.entries(P)) if (['farm', 'forest', 'quarry', 'ruins'].includes(k)) strip(land, 0, 0, p.x * 0.92, p.z * 0.92, 2.6, -0.014, 0xbd9c6e);
  strip(land, 0, 0, m.river.near.x, m.river.near.z, 2.6, -0.012, 0xbd9c6e);
  strip(land, m.river.far.x, m.river.far.z, P.camp.x, P.camp.z, 2.4, -0.012, 0xa8865c);
  for (const f of m.fields) {
    land.plate([[f.x - f.w / 2, f.z - f.d / 2], [f.x + f.w / 2, f.z - f.d / 2], [f.x + f.w / 2, f.z + f.d / 2], [f.x - f.w / 2, f.z + f.d / 2]], -0.008, 0x8a6a42);
    for (let i = 0; i < 5; i++) land.plate([[f.x - f.w / 2 + 0.3, f.z - f.d / 2 + 0.6 + i * 2], [f.x + f.w / 2 - 0.3, f.z - f.d / 2 + 0.6 + i * 2], [f.x + f.w / 2 - 0.3, f.z - f.d / 2 + 1.5 + i * 2], [f.x - f.w / 2 + 0.3, f.z - f.d / 2 + 1.5 + i * 2]], -0.004, 0xd8b84a);
  }
  /** A road out: a little crooked, as old roads are. */
  const road = (a: Point, b: Point, w: number, color: number, seed: number) => {
    let was = a;
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 9);
    for (let i = 1; i <= steps; i++) {
      const k = i / steps, bend = i === steps ? 0 : (rand(seed + i) - 0.5) * 2.4;
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, p = { x: a.x + (b.x - a.x) * k + (-(b.z - a.z) / l) * bend, z: a.z + (b.z - a.z) * k + ((b.x - a.x) / l) * bend };
      strip(land, was.x, was.z, p.x, p.z, w, -0.013 + (i % 2) * 0.0006, color);
      land.plate(ring(w / 2, 8, p.x, p.z), -0.0125, color);
      was = p;
    }
  };
  for (const s of m.stations) {
    // From the valley to the first station, or out of the old lair behind you and through the pass.
    road(polar(s.angle, s.gate ? 226 : 58), s.at, 2.8, s.land.road, s.land.id * 40);
    road(s.at, s.lair, 2.4, s.land.road, s.land.id * 40 + 20);
    land.plate(ring(WARD - 2, 20, s.at.x, s.at.z, 0.14), -0.009, s.land.road);
    land.plate(ring(17, 22, s.lair.x, s.lair.z, 0.2), -0.008, s.land.patch);
    land.plate(ring(11, 18, s.lair.x, s.lair.z, 0.3), -0.006, s.land.rock);
  }
  keep(land, 'land');

  /* ───────── the river, with one bridge ───────── */
  const { dx, dz, lo, hi, half, near, far, end } = m.river;
  const at = (a: number, c: number): [number, number] => [dx * a + dz * c, dz * a - dx * c];
  const water = new Geo(0);
  water.plate([at(lo, -end), at(hi, -end), at(hi, end), at(lo, end)], 0.004, 0x2f8fa8);
  // Sandy banks, and at each end a pool shut in by boulders.
  const shore = new Geo(0), rim = new Geo(ink), sand = 0xc2ad7e, { pools: lakes, pool } = m.river;
  for (const [from, to] of [[lo - 0.9, lo], [hi, hi + 0.9]]) shore.plate([at(from, -end), at(to, -end), at(to, end), at(from, end)], 0.002, sand);
  lakes.forEach((p, n) => {
    shore.plate(ring(pool + 1.5, 26, p.x, p.z), 0.0015, sand);
    water.plate(ring(pool + 0.2, 26, p.x, p.z), 0.0045, 0x2f8fa8);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2, x = p.x + Math.sin(a) * pool, z = p.z + Math.cos(a) * pool, k = i + n * 40;
      // Leave the mouth open where the river runs in.
      const c = Math.abs(x * dz - z * dx), mouth = c < end && Math.abs(x * dx + z * dz - (lo + hi) / 2) < (hi - lo) / 2 + 0.7;
      if (mouth) continue;
      // The tall ones stand at the far side.
      const big = c > end + pool * 0.6 ? 1.7 : 1, s = 0.62 + rand(k + 300) * 0.28;
      rim.ball(x, 0.3 * s * big, z, s, 0.8 * s * big, s, [0x9a96a0, 0x85818e, 0xaaa6ae][i % 3], { n: 6 });
      if (i % 4 === 1) for (let j = 0; j < 3; j++) {
        const rx = p.x + Math.sin(a + j * 0.04) * (pool - 1.1 - j * 0.2), rz = p.z + Math.cos(a + j * 0.04) * (pool - 1.1 - j * 0.2);
        shore.box(rx, 0.35 + j * 0.1, rz, 0.08, 0.7 + j * 0.2, 0.08, 0x6a8a4a, { ink: 0 });
      }
    }
  });
  keep(shore, 'shore');
  keep(rim, 'rim');
  keep(water, 'river', mats.water);
  const deck = new Geo(ink);
  deck.plate([at(lo - 1, -half), at(hi + 1, -half), at(hi + 1, half), at(lo - 1, half)], 0.02, 0xa87848);
  for (let a = lo; a < hi + 0.5; a += 1.2) deck.plate([at(a, -half), at(a + 0.18, -half), at(a + 0.18, half), at(a, half)], 0.025, 0x6a4630);
  for (const c of [-half - 0.2, half + 0.2]) for (let a = lo - 0.5; a <= hi + 0.5; a += 2.25) { const [x, z] = at(a, c); deck.box(x, 0.55, z, 0.24, 1.1, 0.24, 0x6a4630); }
  for (const p of [near, far]) deck.box(p.x + dz * (half + 0.6), 0.7, p.z - dx * (half + 0.6), 0.16, 1.4, 0.16, 0x6a4630).box(p.x + dz * (half + 0.6), 1.5, p.z - dx * (half + 0.6), 0.3, 0.3, 0.3, 0xffd58a, { glow: true });
  keep(deck, 'bridge');

  /* ───────── trees, rocks and mountains ───────── */
  m.trees.forEach((t, i) => {
    const g = on(t.x, t.z), s = t.s;
    if (t.land !== undefined) { tree(g, t, m.stations[t.land].land, i); return; }
    const c = [0x3f7a4a, 0x4f8c4c, 0x2f6a4e][i % 3];
    g.cyl(t.x, 0.7 * s, t.z, 0.28 * s, 0.2 * s, 1.4 * s, 5, 0x6a4630);
    if (i % 4 === 0) g.ball(t.x, 2.5 * s, t.z, 1.35 * s, 1.25 * s, 1.35 * s, 0x6a9a40, { n: 6 }).ball(t.x + 0.5 * s, 3.1 * s, t.z + 0.3 * s, 0.75 * s, 0.7 * s, 0.75 * s, 0x7fae4a, { n: 6 });
    else g.cyl(t.x, 2.1 * s, t.z, 1.35 * s, 0.1, 1.9 * s, 6, c).cyl(t.x, 3.2 * s, t.z, 0.95 * s, 0, 1.6 * s, 6, c);
  });
  m.rocks.forEach((r, i) => {
    const tone = r.land === undefined ? 0x9a96a0 : m.stations[r.land].land.rock;
    on(r.x, r.z).ball(r.x, 0.45 * r.s, r.z, 1.1 * r.s, 0.85 * r.s, 1.0 * r.s, tone, { n: 6 });
    if (i % 3 === 0) on(r.x, r.z).ball(r.x + 0.8 * r.s, 0.2, r.z + 0.4, 0.45 * r.s, 0.35 * r.s, 0.4 * r.s, tone, { n: 5 });
  });
  m.peaks.forEach((p, i) => {
    const s = landAt(m, p.x, p.z) ?? m.stations[0], h = p.r * (2 + rand(i) * 0.9), g = on(p.x, p.z), outer = Math.hypot(p.x, p.z) > RADIUS;
    g.cyl(p.x, h / 2 - 0.2, p.z, p.r * 1.25, p.r * 0.08, h, 6, s.land.rock, { ry: i, ink: outer ? 0 : ink });
    if (!outer) g.cyl(p.x + p.r * 0.7, h * 0.2, p.z + p.r * 0.4, p.r * 0.7, 0.1, h * 0.45, 5, s.land.rock, { ry: i * 2, ink: 0 });
    const top = cap(s.land);
    if (s.land.key === 'frost' || h > 11) g.cyl(p.x, h * 0.84 - 0.2, p.z, p.r * 0.29, p.r * 0.09, h * 0.33, 6, top.color, { ry: i, ink: 0, glow: top.glow });
  });
  m.sights.forEach((p, i) => sight(on(p.x, p.z), p, m.stations[p.land!], i));

  /* ───────── small things underfoot ───────── */
  for (let i = 0; i < (high ? 620 : 120); i++) {
    const a = rand(i + 11) * Math.PI * 2, d = 11 + Math.sqrt(rand(i + 12)) * (VALLEY - 12), x = Math.sin(a) * d, z = Math.cos(a) * d, q = along(m, x, z);
    if (isWater(m, x, z) || (q > lo - 1 && q < hi + 1 && d < end)) continue;
    if (i % 7 === 0) on(x, z).box(x, 0.18, z, 0.16, 0.16, 0.16, [0xf6f1e4, 0xf6bf26, 0xe85d75][i % 3], { ink: 0, ry: a });
    else if (i % 19 === 0) on(x, z).ball(x, 0.25, z, 0.6, 0.4, 0.6, 0x5a8a42, { n: 6, ink: 0 });
    else on(x, z).box(x, 0.16, z, 0.34, 0.34, 0.07, 0x5f8e40, { taper: 0.1, ink: 0, ry: a });
  }
  for (const s of near5) scatter(m, s, high ? 260 : 80, on);
  for (const s of far5) scatterFar(s, high ? 420 : 120, on);
  // Pools lie about the fen.
  const pools = new Geo(0);
  const fen = m.stations.find((s) => s.land.key === 'mire');
  if (fen) for (let i = 0; i < 46; i++) {
    const a = fen.angle + (rand(i + 70) - 0.5) * 1.1, p = polar(a, 104 + rand(i + 71) * 130);
    if (Math.abs(a - fen.angle) * Math.hypot(p.x, p.z) < 8 || Math.hypot(p.x - fen.at.x, p.z - fen.at.z) < WARD + 4 || Math.hypot(p.x - fen.lair.x, p.z - fen.lair.z) < 18) continue;
    pools.plate(ring(1.8 + rand(i + 72) * 4, 9, p.x, p.z, 0.5), -0.004, 0x2f6a6a);
  }
  // Warm shallows all over the Glass Shore, and the sea itself beyond the last rocks.
  const shoreland = far5.find((s) => s.land.key === 'glass');
  if (shoreland) for (let i = 0; i < 60; i++) {
    const c = shoreland.centre!, a = rand(i + 170) * Math.PI * 2, d = 12 + Math.sqrt(rand(i + 171)) * (FAR.r - 10), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
    if (Math.abs(bearings(shoreland, x, z).side) < 8 || Math.hypot(x - shoreland.at.x, z - shoreland.at.z) < WARD + 5 || Math.hypot(x - shoreland.lair.x, z - shoreland.lair.z) < 20) continue;
    pools.plate(ring(2.2 + rand(i + 172) * 5, 11, x, z, 0.4), -0.004, 0x2f6a6a);
  }
  if (!pools.empty) keep(pools, 'pools', mats.water);

  /* ───────── the village ───────── */
  const green = new Geo(ink);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; green.ball(Math.sin(a) * 1.05, 0.18, Math.cos(a) * 1.05, 0.34, 0.26, 0.34, 0x8c8f98, { n: 6 }); }
  green.box(0, 0.22, 0, 1.3, 0.2, 0.26, 0x5a3a28, { ry: 0.8 }).box(0, 0.22, 0, 1.3, 0.2, 0.26, 0x5a3a28, { ry: -0.8 });
  green.box(P.camp.x, 0.2, P.camp.z, 1.4, 0.2, 0.3, 0x5a3a28, { ry: 0.6 }).box(P.camp.x, 0.55, P.camp.z, 0.45, 0.7, 0.45, 0xff8a3a, { taper: 0.1, glow: true, ink: 0 });
  // Lamp posts round the green, barrels and crates by the doors, and a fence about each field.
  for (let i = 0; i < 5; i++) { const p = polar(i * 1.2566 + 0.35, 9.6); green.box(p.x, 1.1, p.z, 0.16, 2.2, 0.16, 0x4a3a30).box(p.x, 2.34, p.z, 0.36, 0.36, 0.36, 0xffd58a, { glow: true }).box(p.x, 2.6, p.z, 0.5, 0.12, 0.5, 0x4a3a30); }
  m.buildings.forEach((b, i) => {
    if (b.kind === 'ruin' || b.kind === 'tent') return;
    const x = b.x + b.w / 2 + 0.55, z = b.z + (i % 2 ? 0.8 : -0.8), g = b.kind === 'hut' ? on(x, z) : green;
    g.cyl(x, 0.42, z, 0.36, 0.34, 0.84, 7, 0x8a5a36).cyl(x, 0.42, z, 0.39, 0.39, 0.1, 7, 0x4a3a30, { ink: 0 });
    if (i % 2) g.box(x, 0.3, z + 0.8, 0.6, 0.6, 0.6, 0xb08a54, { ry: 0.4 });
  });
  for (const f of m.fields) for (let i = 0; i <= 5; i++) for (const side of [-1, 1]) {
    const x = f.x - f.w / 2 + (i * f.w) / 5, z = f.z + (side * f.d) / 2;
    on(x, z).box(x, 0.45, z, 0.16, 0.9, 0.16, 0x8a6a48);
    if (i < 5) on(x, z).box(x + f.w / 10, 0.66, z, f.w / 5, 0.1, 0.07, 0x8a6a48, { ink: 0 });
  }
  keep(green, 'green');

  /* ───────── waystations and lairs ───────── */
  for (const s of m.stations) {
    const g = on(s.at.x, s.at.z), inward = (d: number, side: number) => polar(s.angle + side / Math.hypot(s.at.x, s.at.z), Math.hypot(s.at.x, s.at.z) - d);
    const fire = inward(-4, 0);
    for (let i = 0; i < 7; i++) { const a = i * 0.9; g.ball(fire.x + Math.sin(a) * 0.8, 0.15, fire.z + Math.cos(a) * 0.8, 0.26, 0.2, 0.26, 0x8c8f98, { n: 6 }); }
    g.box(fire.x, 0.2, fire.z, 1.1, 0.18, 0.24, 0x5a3a28, { ry: 0.6 }).box(fire.x, 0.62, fire.z, 0.5, 0.82, 0.5, 0xff8a3a, { taper: 0.1, glow: true, ink: 0 }).box(fire.x, 0.5, fire.z, 0.3, 0.55, 0.3, 0xffd34d, { taper: 0.1, glow: true, ink: 0, ry: 0.78 });
    // Lanterns mark the edge of the ward, where monsters stop.
    for (let i = 0; i < 8; i++) {
      const a = s.angle + Math.PI / 8 + (i * Math.PI) / 4, x = s.at.x + Math.sin(a) * (WARD - 1), z = s.at.z + Math.cos(a) * (WARD - 1);
      on(x, z).box(x, 0.8, z, 0.18, 1.6, 0.18, 0x4a3a30).box(x, 1.74, z, 0.34, 0.34, 0.34, 0x8affd0, { glow: true }).box(x, 1.98, z, 0.46, 0.1, 0.46, 0x4a3a30);
    }
    const flag = inward(6, 3);
    g.cyl(flag.x, 2, flag.z, 0.1, 0.08, 4, 6, 0x6a4630).box(flag.x + 0.62, 3.5, flag.z, 1.16, 0.8, 0.06, s.land.leaf[s.land.leaf.length - 1]);
    // The lair: a ring of old stones with something lit at their tops.
    const light = s.land.mote.color;
    for (let i = 0; i < 11; i++) {
      const a = s.angle + 0.29 + (i / 11) * Math.PI * 2, x = s.lair.x + Math.sin(a) * 15.5, z = s.lair.z + Math.cos(a) * 15.5, h = 2.6 + rand(i + s.land.id) * 3.2;
      if (i === 5) continue; // the way in
      on(x, z).box(x, h / 2, z, 1.1, h, 0.8, s.land.rock, { ry: a, taper: 0.55 }).box(x, h + 0.22, z, 0.3, 0.3, 0.3, light, { glow: true, ry: 0.7, rz: 0.78 });
    }
  }

  const f = new Geo(0).box(0, 0.45, 0, 0.7, 0.9, 0.7, 0xff8a3a, { taper: 0.1, glow: true }).box(0, 0.35, 0, 0.45, 0.6, 0.45, 0xffd34d, { taper: 0.1, glow: true, ry: 0.78 });
  const flame = keep(f, 'flame');

  // Hide the lot by squares, so a huge world costs no more than the part you can see.
  for (const [key, g] of cells) {
    if (g.empty) continue;
    const [i, j] = key.split(',').map(Number), mesh = g.build('cell' + key, scene);
    mesh.material = mats.land;
    chunks.push({ mesh, x: (i + 0.5) * CELL, z: (j + 0.5) * CELL });
  }
  const cull = (x: number, z: number) => { for (const c of chunks) c.mesh.setEnabled(Math.hypot(c.x - x, c.z - z) < HAZE.far + CELL * 0.8); };
  cull(0, 0);

  let built: Mesh[] = [], was = '';
  const setBurnt = (burnt: number[]) => {
    const now = burnt.join();
    if (built.length && now === was) return;
    was = now; for (const b of built) b.dispose();
    built = m.buildings.map((b, i) => { const mesh = house(b, burnt.includes(i), ink).build('house' + i, scene); mesh.material = mats.land; return mesh; });
  };
  setBurnt([]);
  let doors: Mesh | null = null, set = '';
  const setOpen = (passes: boolean, door: boolean) => {
    const now = `${passes}${door}`;
    if (doors && now === set) return;
    set = now; doors?.dispose();
    const g = new Geo(ink);
    for (const s of far5) gate(g, s, passes);
    ruinDoor(g, P.ruins, door);
    doors = g.build('doors', scene); doors.material = mats.land; doors.alwaysSelectAsActiveMesh = true;
  };
  setOpen(false, false);
  return { setBurnt, setOpen, flame, cull, dispose() { doors?.dispose(); for (const x of [...meshes, ...built, ...chunks.map((c) => c.mesh)]) x.dispose(); built = []; chunks.length = 0; } };
}

/** Two old towers across a pass. Shut, there is a wall of stone and cold light between them. */
function gate(g: Geo, s: Station, open: boolean) {
  const at = s.gate!, a = s.angle, sin = Math.sin(a), cos = Math.cos(a), rock = 0x7a7888, light = open ? s.land.mote.color : 0x9ad8ff;
  const put = (side: number, y: number, out: number, w: number, h: number, d: number, c: number, o = {}) => g.box(at.x + side * cos + out * sin, y, at.z - side * sin + out * cos, w, h, d, c, { ry: a, ...o });
  for (const k of [-1, 1]) {
    put(k * 8.2, 4.2, 0, 3.2, 8.4, 3.2, rock, { taper: 0.82 }); put(k * 8.2, 8.7, 0, 3.4, 0.7, 3.4, 0x5c5a6c); put(k * 8.2, 9.9, 0, 1.1, 1.8, 1.1, light, { glow: true, ink: 0, taper: 0.1 });
    for (const f of [-1, 1]) put(k * 8.2, 4.6, f * 1.55, 0.7, 2.6, 0.12, light, { glow: true, ink: 0, taper: 0.4 });
  }
  put(0, 9.1, 0, 14, 1.1, 1.5, rock); put(0, 9.9, 0, 5, 0.7, 1.3, 0x5c5a6c); put(0, 9.1, -0.8, 1.2, 1.2, 0.12, light, { glow: true, ink: 0, rz: 0.785 });
  if (open) for (const k of [-1, 1]) put(k * 6.3, 3.9, 2.6, 0.7, 7.6, 5.6, 0x5c5a6c); // the leaves stand back against the walls
  else {
    for (const k of [-1, 1]) { put(k * 3.3, 4.1, 0, 6.5, 8.2, 0.8, 0x5c5a6c); put(k * 3.3, 4.1, -0.5, 4.6, 6, 0.14, 0x4a4858); for (let i = 0; i < 3; i++) put(k * 3.3, 2.1 + i * 2, -0.6, 3.4 - i * 0.7, 0.24, 0.1, light, { glow: true, ink: 0 }); }
    put(0, 4.4, -0.7, 1.5, 1.5, 0.2, light, { glow: true, ink: 0, rz: 0.785 });
  }
}
/** The door under the ruins: sealed at first, then standing open on a stair that goes down a long way. */
function ruinDoor(g: Geo, p: Point, open: boolean) {
  const { x, z } = p, stone = 0x70737e;
  if (!open) { g.box(x, 1.5, z, 2.6, 3, 0.7, stone).box(x, 1.3, z + 0.38, 1.4, 2.4, 0.1, 0x3a2a6b).box(x, 2.0, z + 0.45, 0.4, 0.4, 0.05, 0x9a7aff, { glow: true, ink: 0, rz: 0.78 }); return; }
  for (const k of [-1, 1]) g.box(x + k * 1.25, 1.6, z, 0.7, 3.2, 1.1, stone).box(x + k * 1.25, 3.6, z, 0.36, 0.7, 0.36, 0x9a7aff, { glow: true, ink: 0, taper: 0.1 }).box(x + k * 2.5, 0.55, z + 1.9, 0.5, 1.1, 0.5, stone, { taper: 0.7 }).box(x + k * 2.5, 1.35, z + 1.9, 0.3, 0.5, 0.3, 0x9a7aff, { glow: true, ink: 0, taper: 0.1 });
  g.box(x, 3.3, z, 3.4, 0.5, 1.3, stone).box(x, 1.5, z - 0.3, 1.9, 3, 0.2, 0x0c0a18, { ink: 0 }).box(x, 1.4, z - 0.16, 1.2, 1.9, 0.04, 0x3a2a7a, { glow: true, ink: 0, taper: 0.6 }).box(x, 1.2, z - 0.12, 0.6, 1.2, 0.04, 0x8a6aff, { glow: true, ink: 0, taper: 0.5 });
  for (let i = 0; i < 3; i++) g.box(x, 0.3 - i * 0.1, z + 0.35 + i * 0.4, 1.9, 0.2, 0.42, 0x5a5d68);
}

/** What litters the ground in each land. */
function scatter(m: GameMap, s: Station, n: number, on: (x: number, z: number) => Geo) {
  const key = s.land.key;
  for (let i = 0; i < n; i++) {
    const seed = i * 7 + s.land.id * 9000, a = s.angle + (rand(seed) - 0.5) * (Math.PI * 2 / 5 - 0.06), d = VALLEY + 6 + rand(seed + 1) * (RADIUS - VALLEY - 8);
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (isWater(m, x, z) || Math.hypot(x - s.at.x, z - s.at.z) < 10 || Math.abs(a - s.angle) * d < 3) continue;
    const g = on(x, z), big = rand(seed + 2), turn = seed;
    if (key === 'thorn') {
      if (i % 5 === 0) g.cyl(x, 0.2, z, 0.08, 0.06, 0.4, 5, 0xe8e0cc, { ink: 0 }).cyl(x, 0.46, z, 0.26, 0.02, 0.18, 6, i % 2 ? 0xc04a5a : 0x9a7aff, { ink: 0, glow: i % 2 === 0 });
      else g.box(x, 0.22, z, 0.5, 0.44, 0.08, 0x2f5a34, { taper: 0.1, ink: 0, ry: turn }).box(x, 0.18, z, 0.5, 0.36, 0.08, 0x3c6a3c, { taper: 0.1, ink: 0, ry: turn + 1.6 });
    } else if (key === 'mire') {
      if (i % 3) for (let k = 0; k < 3; k++) g.box(x + k * 0.2 - 0.2, 0.4 + k * 0.08, z + (k % 2) * 0.2, 0.07, 0.8 + k * 0.16, 0.07, 0x7a8a4a, { ink: 0 });
      else g.box(x, 0.55, z, 0.07, 1.1, 0.07, 0x6a7a3a, { ink: 0 }).box(x, 1.16, z, 0.15, 0.3, 0.15, 0x6a4430, { ink: 0 });
    } else if (key === 'frost') {
      if (i % 6 === 0) g.cyl(x, 0.6 + big * 0.6, z, 0.3 + big * 0.2, 0, 1.2 + big * 1.2, 5, 0xbfe6ff, { ry: turn });
      else g.ball(x, 0.02, z, 0.6 + big, 0.25 + big * 0.2, 0.6 + big, 0xf2f6fc, { n: 6, ink: 0 });
    } else if (key === 'cinder') {
      if (i % 3 === 0) g.plate(ring(0.3 + big * 0.7, 5, x, z, 0.9), -0.005, 0xff7a2a).plate(ring(0.16 + big * 0.4, 5, x, z, 0.9), -0.004, 0xffc040);
      else g.box(x, 0.12, z, 0.3 + big * 0.5, 0.24, 0.3 + big * 0.4, 0x2a2230, { ry: turn, taper: 0.5, ink: 0 });
    } else if (i % 9 === 0) {
      // A barrow: a long mound with a leaning stone at its head.
      g.ball(x, 0, z, 1.4, 0.55 + big * 0.4, 2.2, 0x5f6a62, { n: 7, ry: turn }).box(x + Math.sin(turn) * 2, 0.7, z + Math.cos(turn) * 2, 0.7, 1.4, 0.24, 0x9a9aa8, { ry: turn, rz: (big - 0.5) * 0.4, taper: 0.7 });
    } else if (i % 4 === 0) g.box(x, 0.08, z, 0.5, 0.1, 0.1, 0xd8d4c0, { ry: turn, ink: 0 }).ball(x + 0.3, 0.12, z + 0.2, 0.14, 0.12, 0.14, 0xd8d4c0, { n: 5, ink: 0 });
    else g.box(x, 0.2, z, 0.3, 0.4, 0.07, 0x8a8494, { taper: 0.1, ry: turn, ink: 0 });
  }
}
