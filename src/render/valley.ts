/** The land itself: ground, roads, river, buildings and everything that grows. */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { along, type Building, type GameMap } from '../sim/gen';
import { RADIUS } from '../sim/types';
import { Geo } from './geo';
import type { Materials } from './materials';

export interface Valley { setBurnt(burnt: number[]): void; flame: Mesh; dispose(): void }

const rand = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function ring(r: number, n: number, cx = 0, cz = 0, wobble = 0): [number, number][] {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, d = r * (1 + (rand(i + r) - 0.5) * wobble); return [cx + Math.sin(a) * d, cz + Math.cos(a) * d]; });
}
function strip(g: Geo, ax: number, az: number, bx: number, bz: number, w: number, y: number, color: number) {
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
  g.plate([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]], y, color);
}

function house(b: Building, burnt: boolean, ink: number): Geo {
  const g = new Geo(ink), { x, z, w, d, h } = b;
  // The door looks toward the hearth.
  const fx = Math.abs(x) > Math.abs(z) ? -Math.sign(x) : 0, fz = fx ? 0 : -Math.sign(z || 1);
  const wall = burnt ? 0x2e2a2c : b.kind === 'smithy' ? 0x9a9aa4 : b.kind === 'barn' ? 0xa8543c : 0xe6d3ae, beam = burnt ? 0x1c191b : 0x6a4630;
  if (b.kind === 'ruin') return g.box(x, h / 2, z, w, h, d, 0x9a9da6, { taper: 0.86, ry: 0 }).box(x + 0.5, h + 0.15, z, w * 0.5, 0.3, d * 0.5, 0x7a9a5a);
  if (b.kind === 'tent') return g.box(x, h / 2, z, w, h, d, b.roof, { taper: 0.08 }).box(x, h + 0.2, z, 0.12, 0.6, 0.12, beam).box(x + 0.3, h + 0.35, z, 0.55, 0.3, 0.05, 0xd9483b);
  if (burnt) {
    g.box(x, 0.45, z, w, 0.9, d, wall);
    for (const [ox, oz, t] of [[-1, -1, 1.9], [1, -1, 1.2], [-1, 1, 0.9], [1, 1, 2.2]]) g.box(x + (ox * w) / 2.2, t / 2 + 0.6, z + (oz * d) / 2.2, 0.28, t, 0.28, beam);
    return g.box(x, 1.1, z, w * 0.8, 0.2, 0.2, beam, { rz: 0.3, ry: 0.5 });
  }
  g.box(x, h / 2, z, w, h, d, wall);
  for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + (ox * w) / 2, h / 2, z + (oz * d) / 2, 0.26, h, 0.26, beam);
  g.box(x, h + 0.75, z, w + 0.9, 1.5, d + 0.9, b.roof, { taper: 0.22 });
  g.box(x + w * 0.24, h + 1.45, z, 0.5, 0.9, 0.5, 0x8c8f98);
  g.quad(x + (fx * w) / 2 + fx * 0.03, 0.85, z + (fz * d) / 2 + fz * 0.03, fx, fz, 1.1, 1.7, beam);
  for (const s of [-1, 1]) g.quad(x + (fx * w) / 2 + fx * 0.03 + fz * s * (fx ? d : w) * 0.3, 1.55, z + (fz * d) / 2 + fz * 0.03 - fx * s * (fx ? d : w) * 0.3, fx, fz, 0.6, 0.6, 0xffd58a, true);
  if (b.kind === 'smithy') g.box(x + fx * (w / 2 + 0.9), 0.4, z + fz * (d / 2 + 0.9) + 1.4, 0.9, 0.8, 0.5, 0x3c3c46).box(x + fx * (w / 2 + 0.9), 0.95, z + fz * (d / 2 + 0.9) + 1.4, 1.2, 0.28, 0.45, 0x55555f);
  if (b.kind === 'healer') g.box(x + (fx * w) / 2 + fx * 0.1, h + 0.1, z + (fz * d) / 2 + fz * 0.1, fx ? 0.1 : 1, 0.3, fz ? 0.1 : 1, 0x3fae66).box(x + (fx * w) / 2 + fx * 0.1, h + 0.1, z + (fz * d) / 2 + fz * 0.1, fx ? 0.1 : 0.3, 1, fz ? 0.1 : 0.3, 0x3fae66);
  if (b.kind === 'hall') g.cyl(x, h + 2.4, z, 0.08, 0.08, 1.8, 6, beam).box(x + 0.7, h + 2.95, z, 1.3, 0.75, 0.06, 0xf6bf26);
  return g;
}

export function buildValley(scene: Scene, mats: Materials, m: GameMap, high: boolean): Valley {
  const ink = high ? 0.06 : 0, meshes: Mesh[] = [];
  const keep = (g: Geo, name: string, mat = mats.land) => { const mesh = g.build(name, scene); mesh.material = mat; mesh.alwaysSelectAsActiveMesh = true; meshes.push(mesh); return mesh; };
  const P = m.places;

  // Ground, laid in layers a little apart so they never fight.
  const land = new Geo(0);
  land.plate(ring(RADIUS + 80, 24), -0.06, 0x6f9a4e);
  land.plate(ring(RADIUS + 3, 48), -0.04, 0x86b45a);
  for (let i = 0; i < (high ? 220 : 60); i++) {
    const a = rand(i) * Math.PI * 2, d = Math.sqrt(rand(i + 900)) * RADIUS;
    land.plate(ring(1.5 + rand(i + 50) * 3.5, 7, Math.sin(a) * d, Math.cos(a) * d, 0.6), -0.03 + (i % 5) * 0.001, [0x7aa852, 0x93c064, 0x80ae56][i % 3]);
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
  keep(land, 'land');

  // The river runs right across, with one bridge.
  const { dx, dz, lo, hi, half, bridge, near, far } = m.river, len = RADIUS + 20;
  const at = (a: number, c: number): [number, number] => [dx * a + dz * c, dz * a - dx * c];
  const water = new Geo(0);
  water.plate([at(lo, -len), at(hi, -len), at(hi, len), at(lo, len)], 0.004, 0x2f8fa8);
  keep(water, 'river', mats.water);
  const deck = new Geo(ink);
  deck.plate([at(lo - 1, -half), at(hi + 1, -half), at(hi + 1, half), at(lo - 1, half)], 0.02, 0xa87848);
  for (let a = lo; a < hi + 0.5; a += 1.2) deck.plate([at(a, -half), at(a + 0.18, -half), at(a + 0.18, half), at(a, half)], 0.025, 0x6a4630);
  for (const c of [-half - 0.2, half + 0.2]) for (let a = lo - 0.5; a <= hi + 0.5; a += 2.25) { const [x, z] = at(a, c); deck.box(x, 0.55, z, 0.24, 1.1, 0.24, 0x6a4630); }
  for (const p of [near, far]) deck.box(p.x + dz * (half + 0.6), 0.7, p.z - dx * (half + 0.6), 0.16, 1.4, 0.16, 0x6a4630).box(p.x + dz * (half + 0.6), 1.5, p.z - dx * (half + 0.6), 0.3, 0.3, 0.3, 0xffd58a, { glow: true });
  void bridge;
  keep(deck, 'bridge');

  const green = new Geo(ink);
  m.trees.forEach((t, i) => {
    const s = t.s, c = [0x3f7a4a, 0x4f8c4c, 0x2f6a4e][i % 3];
    green.cyl(t.x, 0.7 * s, t.z, 0.28 * s, 0.2 * s, 1.4 * s, 5, 0x6a4630);
    if (i % 4 === 0) green.ball(t.x, 2.5 * s, t.z, 1.35 * s, 1.25 * s, 1.35 * s, 0x6a9a40, { n: 6 });
    else green.cyl(t.x, 2.1 * s, t.z, 1.35 * s, 0.1, 1.9 * s, 6, c).cyl(t.x, 3.2 * s, t.z, 0.95 * s, 0, 1.6 * s, 6, c);
  });
  for (const r of m.rocks) green.ball(r.x, 0.45 * r.s, r.z, 1.1 * r.s, 0.85 * r.s, 1.0 * r.s, 0x9a96a0, { n: 6 });
  // Outside the playable ring, a wall of hills.
  for (let i = 0; i < (high ? 90 : 45); i++) {
    const a = (i / (high ? 90 : 45)) * Math.PI * 2, d = RADIUS + 9 + rand(i + 3) * 9, x = Math.sin(a) * d, z = Math.cos(a) * d, s = 2 + rand(i + 7) * 2.6;
    const q = along(m, x, z); if (q > lo - 4 && q < hi + 4) continue;
    green.cyl(x, s * 1.4, z, s * 1.4, 0, s * 3.2, 6, i % 2 ? 0x3a6a46 : 0x4a7a50, { ink: 0 });
  }
  if (high) for (let i = 0; i < 500; i++) {
    const a = rand(i + 11) * Math.PI * 2, d = 11 + Math.sqrt(rand(i + 12)) * (RADIUS - 12), x = Math.sin(a) * d, z = Math.cos(a) * d, q = along(m, x, z);
    if (q > lo - 1 && q < hi + 1) continue;
    if (i % 7 === 0) green.box(x, 0.18, z, 0.16, 0.16, 0.16, [0xf6f1e4, 0xf6bf26, 0xe85d75][i % 3], { ink: 0, ry: a });
    else green.box(x, 0.16, z, 0.34, 0.34, 0.07, 0x5f8e40, { taper: 0.1, ink: 0, ry: a });
  }
  // The hearth, the well beside it and the camp fire.
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; green.ball(Math.sin(a) * 1.05, 0.18, Math.cos(a) * 1.05, 0.34, 0.26, 0.34, 0x8c8f98, { n: 6 }); }
  green.box(0, 0.22, 0, 1.3, 0.2, 0.26, 0x5a3a28, { ry: 0.8 }).box(0, 0.22, 0, 1.3, 0.2, 0.26, 0x5a3a28, { ry: -0.8 });
  green.box(P.camp.x, 0.2, P.camp.z, 1.4, 0.2, 0.3, 0x5a3a28, { ry: 0.6 }).box(P.camp.x, 0.55, P.camp.z, 0.45, 0.7, 0.45, 0xff8a3a, { taper: 0.1, glow: true, ink: 0 });
  // A sealed door in the ruins.
  green.box(P.ruins.x, 1.5, P.ruins.z, 2.6, 3, 0.7, 0x70737e).box(P.ruins.x, 1.3, P.ruins.z + 0.38, 1.4, 2.4, 0.1, 0x3a2a6b).box(P.ruins.x, 2.0, P.ruins.z + 0.45, 0.4, 0.4, 0.05, 0x9a7aff, { glow: true, ink: 0, rz: 0.78 });
  keep(green, 'green');

  const f = new Geo(0).box(0, 0.45, 0, 0.7, 0.9, 0.7, 0xff8a3a, { taper: 0.1, glow: true }).box(0, 0.35, 0, 0.45, 0.6, 0.45, 0xffd34d, { taper: 0.1, glow: true, ry: 0.78 });
  const flame = keep(f, 'flame');

  let built: Mesh[] = [], was = '';
  const setBurnt = (burnt: number[]) => {
    const now = burnt.join();
    if (built.length && now === was) return;
    was = now; for (const b of built) b.dispose();
    built = m.buildings.map((b, i) => { const mesh = house(b, burnt.includes(i), ink).build('house' + i, scene); mesh.material = mats.land; return mesh; });
  };
  setBurnt([]);
  return { setBurnt, flame, dispose() { for (const x of [...meshes, ...built]) x.dispose(); built = []; } };
}
