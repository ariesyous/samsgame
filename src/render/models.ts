/** Our own cast, assembled from simple shapes. Every model faces +z with its feet at y = 0. */
import '@babylonjs/core/Meshes/instancedMesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { TIER_COLOR } from '../sim/items';
import type { Actor, Item, Job, Player } from '../sim/types';
import { Geo } from './geo';
import type { Materials } from './materials';

export interface Rig { root: TransformNode; body: TransformNode; parts: Record<string, AbstractMesh>; dispose(): void }
type Part = { geo: Geo; at?: [number, number, number]; /** Another part it hangs from and moves with. */ on?: string };

const SKIN = [0xe8b48a, 0xd99a6c, 0xa9704a, 0x7d4f35];
const HAIR = [0x3a2a22, 0x8a5a2a, 0xc9a24a, 0x2b2440, 0xa0a4ab, 0x8c3a2a];
const SHIRT: Record<Job, number> = { farmer: 0x7d9a45, woodcutter: 0xa8563a, guard: 0x4a6a9a, trader: 0xb08a2e, healer: 0xe4ddc8, smith: 0x5a5560 };
export const CLOAKS = [0xd9483b, 0x2f8fd0, 0x3fae66, 0xc25bc0];
const CREAM = 0xf7ecd2, STEEL = 0xaab4c4, WOOD = 0x8a5a36, COAL = 0x34323c, GOLD = 0xf6bf26;

interface Look { shirt: number; skin: number; hair: number; trousers?: number; hat?: 'helm' | 'hood' | 'brim' | 'none' | 'helm-off'; tool?: 'sword' | 'axe' | 'hoe' | 'hammer' | 'staff' | 'bag' | 'club' | 'bow' | 'none'; cloak?: number; size?: number }

function person(o: Look, ink: number): Record<string, Part> {
  const G = () => new Geo(ink);
  const s = o.size ?? 1, b = (g: Geo, x: number, y: number, z: number, w: number, h: number, d: number, c: number, more = {}) => g.box(x * s, y * s, z * s, w * s, h * s, d * s, c, more);
  const torso = G(); b(torso, 0, 1.15, 0, 0.66, 0.7, 0.42, o.shirt, { taper: 1.12 }); b(torso, 0, 0.82, 0, 0.62, 0.14, 0.44, COAL);
  if (o.cloak !== undefined) b(torso, 0, 1.02, -0.29, 0.72, 1.0, 0.1, o.cloak, { taper: 0.72 });
  const head = G(); b(head, 0, 0.24, 0, 0.44, 0.46, 0.42, o.skin); b(head, -0.11, 0.28, 0.215, 0.07, 0.07, 0.02, COAL, { ink: 0 }); b(head, 0.11, 0.28, 0.215, 0.07, 0.07, 0.02, COAL, { ink: 0 });
  if (o.hat === 'helm') { b(head, 0, 0.47, 0, 0.52, 0.2, 0.5, STEEL, { taper: 0.6 }); b(head, 0, 0.3, 0.23, 0.08, 0.2, 0.04, STEEL); }
  else if (o.hat === 'hood') { b(head, 0, 0.46, -0.03, 0.54, 0.2, 0.52, o.shirt, { taper: 0.7 }); b(head, 0, 0.22, -0.23, 0.54, 0.46, 0.1, o.shirt); }
  else if (o.hat === 'brim') { b(head, 0, 0.47, 0, 0.78, 0.07, 0.76, 0xd8b45a); b(head, 0, 0.58, 0, 0.42, 0.18, 0.4, 0xd8b45a, { taper: 0.7 }); }
  // 'helm-off' leaves the head bare for a helmet to be put on it.
  else if (o.hat !== 'helm-off') { b(head, 0, 0.48, -0.02, 0.5, 0.14, 0.48, o.hair); b(head, 0, 0.3, -0.23, 0.48, 0.34, 0.08, o.hair); }
  const arm = () => { const g = G(); b(g, 0, -0.22, 0, 0.19, 0.5, 0.21, o.shirt); b(g, 0, -0.55, 0, 0.2, 0.19, 0.22, o.skin); return g; };
  const right = arm();
  if (o.tool === 'sword') { b(right, 0, -0.56, 0.62, 0.09, 0.05, 1.0, STEEL); b(right, 0, -0.56, 0.12, 0.34, 0.07, 0.07, GOLD); }
  else if (o.tool === 'axe') { b(right, 0, -0.56, 0.38, 0.07, 0.07, 0.8, WOOD); b(right, 0, -0.56, 0.74, 0.07, 0.36, 0.2, STEEL); }
  else if (o.tool === 'hoe') { b(right, 0, -0.56, 0.42, 0.06, 0.06, 1.0, WOOD); b(right, 0, -0.68, 0.9, 0.28, 0.24, 0.05, STEEL); }
  else if (o.tool === 'hammer') { b(right, 0, -0.56, 0.3, 0.07, 0.07, 0.6, WOOD); b(right, 0, -0.56, 0.62, 0.24, 0.22, 0.2, COAL); }
  else if (o.tool === 'staff') { b(right, 0, -0.45, 0.22, 0.07, 1.4, 0.07, WOOD); b(right, 0, 0.3, 0.22, 0.17, 0.17, 0.17, 0x8dffb0, { glow: true }); }
  else if (o.tool === 'bow') { b(right, 0, -0.56, 0.2, 0.06, 1.0, 0.08, WOOD); b(right, 0, -0.56, 0.12, 0.02, 0.94, 0.02, CREAM, { ink: 0 }); }
  else if (o.tool === 'bag') b(right, 0.06, -0.72, 0, 0.3, 0.3, 0.34, WOOD);
  else if (o.tool === 'club') { b(right, 0, -0.56, 0.45, 0.1, 0.1, 0.8, WOOD); b(right, 0, -0.56, 0.9, 0.26, 0.26, 0.34, 0x6a4426); }
  const leg = () => { const g = G(); b(g, 0, -0.27, 0, 0.23, 0.54, 0.26, o.trousers ?? 0x4a4658); b(g, 0, -0.64, 0.06, 0.26, 0.22, 0.4, 0x5a3a28); return g; };
  return {
    torso: { geo: torso },
    head: { geo: head, at: [0, 1.52 * s, 0] },
    armL: { geo: arm(), at: [-0.44 * s, 1.44 * s, 0] }, armR: { geo: right, at: [0.44 * s, 1.44 * s, 0] },
    legL: { geo: leg(), at: [-0.17 * s, 0.77 * s, 0] }, legR: { geo: leg(), at: [0.17 * s, 0.77 * s, 0] },
  };
}

function wolf(ink: number, fur = 0x6a6e7c, dark = 0x454857, eye = GOLD): Record<string, Part> {
  const G = () => new Geo(ink);
  const leg = () => G().box(0, -0.25, 0, 0.16, 0.5, 0.18, dark);
  return {
    torso: { geo: G().box(0, 0.72, -0.08, 0.5, 0.46, 1.1, fur).box(0, 0.8, 0.3, 0.6, 0.56, 0.45, fur).box(0, 0.86, -0.82, 0.16, 0.16, 0.55, dark, { rx: 0.5 }) },
    head: { geo: G().box(0, 0.06, 0.14, 0.42, 0.38, 0.4, fur).box(0, -0.02, 0.44, 0.22, 0.18, 0.3, dark).box(-0.13, 0.32, 0.08, 0.1, 0.18, 0.08, dark).box(0.13, 0.32, 0.08, 0.1, 0.18, 0.08, dark).box(-0.11, 0.1, 0.35, 0.07, 0.06, 0.03, eye, { glow: true, ink: 0 }).box(0.11, 0.1, 0.35, 0.07, 0.06, 0.03, eye, { glow: true, ink: 0 }), at: [0, 0.92, 0.55] },
    legL: { geo: leg(), at: [-0.18, 0.52, -0.45] }, legR: { geo: leg(), at: [0.18, 0.52, -0.45] },
    armL: { geo: leg(), at: [-0.2, 0.52, 0.35] }, armR: { geo: leg(), at: [0.2, 0.52, 0.35] },
  };
}

/** Four legs, or what passes for them. The names are what the walk and the swing move. */
const four = (leg: () => Geo, w: number, y: number, front: number, back: number): Record<string, Part> => ({
  legL: { geo: leg(), at: [-w, y, back] }, legR: { geo: leg(), at: [w, y, back] },
  armL: { geo: leg(), at: [-w, y, front] }, armR: { geo: leg(), at: [w, y, front] },
});
const eyes = (g: Geo, x: number, y: number, z: number, c: number, s = 0.07) => g.box(-x, y, z, s, s * 0.85, 0.03, c, { glow: true, ink: 0 }).box(x, y, z, s, s * 0.85, 0.03, c, { glow: true, ink: 0 });

function boar(ink: number): Record<string, Part> {
  const G = () => new Geo(ink), hide = 0x6a4a3a, dark = 0x42302a, tusk = 0xf2e8cc;
  const head = G().box(0, 0, 0.2, 0.56, 0.5, 0.56, hide, { taper: 0.85 }).box(0, -0.08, 0.55, 0.34, 0.28, 0.24, 0xb07a6a).box(-0.22, -0.1, 0.6, 0.08, 0.34, 0.08, tusk, { rz: 0.5, taper: 0.3 }).box(0.22, -0.1, 0.6, 0.08, 0.34, 0.08, tusk, { rz: -0.5, taper: 0.3 }).box(-0.2, 0.3, 0.1, 0.12, 0.2, 0.08, dark).box(0.2, 0.3, 0.1, 0.12, 0.2, 0.08, dark);
  eyes(head, 0.14, 0.1, 0.49, 0xff7a3a, 0.06);
  const torso = G().box(0, 0.7, -0.1, 0.86, 0.72, 1.2, hide, { taper: 0.8 }).box(0, 0.95, 0.25, 0.7, 0.5, 0.55, hide);
  for (let i = 0; i < 6; i++) torso.box(0, 1.22 - i * 0.02, 0.4 - i * 0.2, 0.08, 0.24, 0.12, dark, { rx: -0.5, taper: 0.2 });
  return { torso: { geo: torso }, head: { geo: head, at: [0, 0.74, 0.55] }, ...four(() => G().box(0, -0.2, 0, 0.2, 0.42, 0.22, dark), 0.28, 0.42, 0.3, -0.5) };
}

function spider(ink: number, body = 0x3a2c46, mark = 0xd8f07a, mother = false): Record<string, Part> {
  const G = () => new Geo(ink), dark = 0x241c2c;
  const torso = G().ball(0, 0.72, -0.5, 0.56, 0.46, 0.64, body, { n: 7 }).ball(0, 0.55, 0.14, 0.34, 0.27, 0.36, dark, { n: 6 }).box(0, 1.16, -0.52, 0.18, 0.06, 0.5, mark, { glow: true, ink: 0 }).box(0, 1.14, -0.5, 0.46, 0.06, 0.14, mark, { glow: true, ink: 0 });
  if (mother) for (const [x, y, z] of [[-0.34, 0.98, -0.8], [0.3, 1.02, -0.9], [0, 0.86, -1.1], [0.4, 0.86, -0.35]]) torso.ball(x, y, z, 0.2, 0.2, 0.2, 0xe8f0c8, { n: 6 });
  const head = G().box(0, 0, 0.08, 0.34, 0.26, 0.26, dark).box(-0.09, -0.18, 0.22, 0.07, 0.24, 0.07, 0xe8e0d0, { taper: 0.3, rz: 0.2 }).box(0.09, -0.18, 0.22, 0.07, 0.24, 0.07, 0xe8e0d0, { taper: 0.3, rz: -0.2 });
  eyes(head, 0.11, 0.06, 0.22, 0xff4a3a, 0.08); eyes(head, 0.04, 0.12, 0.22, 0xff4a3a, 0.05);
  const pair = (side: number) => () => {
    const g = G();
    for (const dz of [-0.16, 0.2]) g.box(side * 0.3, 0.16, dz, 0.56, 0.09, 0.09, dark, { rz: side * 0.55, ry: -side * dz * 1.6 }).box(side * 0.66, -0.12, dz * 1.6, 0.09, 0.7, 0.09, body, { rz: side * 0.35 });
    return g;
  };
  return {
    torso: { geo: torso }, head: { geo: head, at: [0, 0.58, 0.46] },
    legL: { geo: pair(-1)(), at: [-0.16, 0.5, -0.2] }, legR: { geo: pair(1)(), at: [0.16, 0.5, -0.2] },
    armL: { geo: pair(-1)(), at: [-0.16, 0.5, 0.22] }, armR: { geo: pair(1)(), at: [0.16, 0.5, 0.22] },
  };
}

function bogling(ink: number): Record<string, Part> {
  const G = () => new Geo(ink), skin = 0x5f9a5a, belly = 0xc8d89a, dark = 0x3a6a46;
  const torso = G().box(0, 0.82, 0, 0.72, 0.62, 0.5, skin, { taper: 0.8 }).box(0, 0.78, 0.24, 0.46, 0.44, 0.08, belly).box(0, 0.54, 0, 0.6, 0.14, 0.5, 0x6a4a30).box(0, 1.08, -0.3, 0.12, 0.34, 0.2, dark, { rx: -0.6, taper: 0.3 });
  const head = G().box(0, 0.16, 0.06, 0.78, 0.34, 0.54, skin, { taper: 0.75 }).box(0, 0.06, 0.34, 0.6, 0.05, 0.04, 0x2a2030, { ink: 0 }).ball(-0.24, 0.4, 0.14, 0.14, 0.14, 0.14, dark, { n: 6 }).ball(0.24, 0.4, 0.14, 0.14, 0.14, 0.14, dark, { n: 6 });
  eyes(head, 0.24, 0.42, 0.29, 0xffe04a, 0.1);
  const arm = (spear: boolean) => { const g = G().box(0, -0.24, 0, 0.16, 0.54, 0.16, skin).box(0, -0.54, 0.04, 0.24, 0.1, 0.24, dark); if (spear) g.box(0, -0.52, 0.4, 0.07, 0.07, 1.5, 0x6a4a30).box(0, -0.52, 1.2, 0.16, 0.08, 0.3, 0xd8d4c0, { taper: 0.2 }); return g; };
  const leg = () => G().box(0, -0.18, 0.02, 0.24, 0.34, 0.26, dark).box(0, -0.4, 0.14, 0.32, 0.1, 0.44, skin);
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.14, 0.04] }, armL: { geo: arm(false), at: [-0.48, 1.04, 0] }, armR: { geo: arm(true), at: [0.48, 1.04, 0] }, legL: { geo: leg(), at: [-0.2, 0.46, 0] }, legR: { geo: leg(), at: [0.2, 0.46, 0] } };
}

function toad(ink: number, skin = 0x7a8a4a, mother = false): Record<string, Part> {
  const G = () => new Geo(ink), dark = 0x4a5a34, belly = 0xd8c890;
  const torso = G().ball(0, 0.6, -0.12, 0.72, 0.5, 0.72, skin, { n: 8 }).ball(0, 0.46, 0.2, 0.52, 0.32, 0.5, belly, { n: 7 });
  for (const [x, y, z] of [[-0.36, 0.98, -0.2], [0.26, 1.06, -0.36], [0.44, 0.84, 0.02], [-0.1, 1.1, -0.1], [-0.5, 0.72, -0.4]]) torso.ball(x, y, z, 0.12, 0.1, 0.12, dark, { n: 6 });
  if (mother) { torso.cyl(-0.3, 1.34, -0.3, 0.06, 0.05, 0.5, 5, 0xe8e0cc).cyl(-0.3, 1.64, -0.3, 0.3, 0.04, 0.2, 7, 0xc04a6a).cyl(0.34, 1.2, -0.5, 0.05, 0.04, 0.34, 5, 0xe8e0cc).cyl(0.34, 1.4, -0.5, 0.2, 0.03, 0.14, 7, 0xc04a6a); for (const x of [-0.6, 0.55]) torso.cyl(x, 0.95, -0.3, 0.32, 0.32, 0.04, 8, 0x5aa85a); }
  const head = G().box(0, 0.04, 0.1, 0.8, 0.32, 0.46, skin, { taper: 0.8 }).box(0, -0.06, 0.34, 0.66, 0.05, 0.04, 0x3a2030, { ink: 0 }).ball(-0.24, 0.26, 0.14, 0.17, 0.17, 0.17, skin, { n: 6 }).ball(0.24, 0.26, 0.14, 0.17, 0.17, 0.17, skin, { n: 6 });
  eyes(head, 0.24, 0.3, 0.32, mother ? 0xff6a9a : 0xffb02a, 0.12);
  return { torso: { geo: torso }, head: { geo: head, at: [0, 0.82, 0.46] }, ...four(() => G().box(0, -0.14, 0.04, 0.26, 0.3, 0.3, dark).box(0, -0.3, 0.16, 0.34, 0.08, 0.36, skin), 0.56, 0.34, 0.3, -0.42) };
}

/** Big, shaggy and long in the arm. The Hoarfather wears horns. */
function brute(ink: number, fur: number, face: number, horns = false): Record<string, Part> {
  const G = () => new Geo(ink);
  const torso = G().box(0, 1.2, 0, 1.0, 0.86, 0.66, fur, { taper: 1.18 }).box(0, 0.72, 0, 0.74, 0.24, 0.5, fur).box(0, 1.42, 0.34, 0.5, 0.36, 0.08, face);
  for (const [x, y] of [[-0.46, 1.66], [0.46, 1.66], [0, 1.72]]) torso.box(x, y, -0.2, 0.3, 0.26, 0.3, fur, { taper: 0.2 });
  const head = G().box(0, 0.2, 0.08, 0.5, 0.44, 0.46, fur).box(0, 0.14, 0.32, 0.36, 0.28, 0.06, face);
  eyes(head, 0.1, 0.22, 0.36, 0x6ad8ff, 0.08);
  if (horns) head.box(-0.36, 0.44, 0.06, 0.14, 0.6, 0.14, 0xe8e0c8, { rz: 0.8, taper: 0.2 }).box(0.36, 0.44, 0.06, 0.14, 0.6, 0.14, 0xe8e0c8, { rz: -0.8, taper: 0.2 }).box(0, -0.12, 0.3, 0.34, 0.36, 0.1, 0xf2f6fa, { rz: Math.PI, taper: 0.4 });
  const arm = (club: boolean) => { const g = G().box(0, -0.3, 0, 0.34, 0.66, 0.36, fur).box(0, -0.74, 0.02, 0.3, 0.34, 0.32, face); if (club) g.box(0, -0.78, 0.5, 0.14, 0.14, 1.0, 0x7a5a44).box(0, -0.78, 1.1, 0.42, 0.42, 0.52, 0xbfe6ff, { taper: 0.7, glow: horns }); return g; };
  const leg = () => G().box(0, -0.28, 0, 0.36, 0.58, 0.4, fur).box(0, -0.6, 0.08, 0.38, 0.14, 0.5, face);
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.66, 0.16] }, armL: { geo: arm(false), at: [-0.72, 1.5, 0] }, armR: { geo: arm(horns), at: [0.72, 1.5, 0] }, legL: { geo: leg(), at: [-0.26, 0.68, 0] }, legR: { geo: leg(), at: [0.26, 0.68, 0] } };
}

/** A hood of cloth and cold light that never touches the ground. */
function floater(ink: number, cloth: number, light: number): Record<string, Part> {
  const G = () => new Geo(ink);
  const torso = G().box(0, 1.1, 0, 0.66, 0.9, 0.44, cloth, { taper: 0.5 }).box(0, 0.5, 0, 0.3, 0.56, 0.24, cloth, { rz: Math.PI, taper: 0.2 }).box(0, 1.2, 0.2, 0.16, 0.16, 0.08, light, { glow: true, rz: 0.78 });
  const head = G().box(0, 0.22, 0, 0.5, 0.52, 0.48, cloth, { taper: 0.6 }).box(0, 0.16, 0.21, 0.32, 0.3, 0.08, 0x14101e, { ink: 0 });
  eyes(head, 0.08, 0.2, 0.26, light, 0.08);
  const shard = () => G().cyl(0, -0.3, 0.05, 0.12, 0, 0.5, 5, light, { glow: true }).cyl(0, -0.02, 0.05, 0, 0.12, 0.18, 5, light, { glow: true }).box(0, 0.08, 0, 0.18, 0.2, 0.18, cloth);
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.52, 0] }, armL: { geo: shard(), at: [-0.56, 1.34, 0.1] }, armR: { geo: shard(), at: [0.56, 1.34, 0.1] } };
}

function imp(ink: number): Record<string, Part> {
  const skin = 0xc0442e, horn = 0x2e1c1c;
  const p = person({ shirt: skin, skin, hair: skin, trousers: 0x6a2a22, tool: 'none' }, ink);
  p.head.geo.box(-0.2, 0.56, 0, 0.1, 0.34, 0.1, horn, { rz: 0.5, taper: 0.15 }).box(0.2, 0.56, 0, 0.1, 0.34, 0.1, horn, { rz: -0.5, taper: 0.15 });
  eyes(p.head.geo, 0.11, 0.28, 0.23, 0xffe04a, 0.09);
  p.torso.geo.box(-0.6, 1.4, -0.32, 0.7, 0.46, 0.05, horn, { rz: -0.45, taper: 0.4 }).box(0.6, 1.4, -0.32, 0.7, 0.46, 0.05, horn, { rz: 0.45, taper: 0.4 }).box(0, 0.8, -0.5, 0.1, 0.1, 0.6, skin, { rx: -0.6 });
  p.armR.geo.ball(0, -0.66, 0.2, 0.16, 0.16, 0.16, 0xffb03a, { n: 6, glow: true });
  return p;
}

/** Armour with nothing kind left inside. */
function knight(ink: number, plate: number, glow: number, shield: boolean): Record<string, Part> {
  const p = person({ shirt: plate, skin: 0x24202a, hair: plate, trousers: plate, tool: 'none' }, ink);
  p.torso.geo.box(0, 1.24, 0.23, 0.3, 0.08, 0.04, glow, { glow: true, ink: 0 }).box(0.08, 1.06, 0.23, 0.08, 0.3, 0.04, glow, { glow: true, ink: 0 }).box(-0.48, 1.52, 0, 0.36, 0.24, 0.42, plate, { taper: 0.5 }).box(0.48, 1.52, 0, 0.36, 0.24, 0.42, plate, { taper: 0.5 });
  p.head.geo.box(0, 0.36, 0, 0.54, 0.42, 0.52, plate, { taper: 0.8 }).box(0, 0.3, 0.27, 0.34, 0.07, 0.03, glow, { glow: true, ink: 0 }).box(0, 0.66, -0.04, 0.08, 0.24, 0.4, plate, { taper: 0.4 });
  p.armR.geo.box(0, -0.56, 0.2, 0.1, 0.1, 0.34, 0x3a3038).box(0, -0.56, 0.4, 0.46, 0.1, 0.1, plate).box(0, -0.56, 1.02, 0.18, 0.08, 1.18, 0x8a8494, { taper: 0.9 }).box(0, -0.5, 1.02, 0.05, 0.03, 1.0, glow, { glow: true, ink: 0 });
  if (shield) p.armL.geo.box(-0.14, -0.36, 0.14, 0.1, 0.72, 0.56, plate, { taper: 0.8 }).box(-0.2, -0.34, 0.14, 0.04, 0.2, 0.2, glow, { glow: true, rx: 0.78 });
  return p;
}

function drake(ink: number): Record<string, Part> {
  const G = () => new Geo(ink), hide = 0x7a2a26, belly = 0xd8843a, dark = 0x34181a, horn = 0xe8d8b0;
  const torso = G().box(0, 1.0, -0.2, 0.94, 0.8, 1.5, hide, { taper: 0.82 }).box(0, 0.74, -0.1, 0.62, 0.36, 1.3, belly).box(0, 1.34, 0.5, 0.46, 0.8, 0.46, hide, { rx: 0.55 });
  for (let i = 0; i < 6; i++) torso.box(0, 1.5 - (i > 3 ? (i - 3) * 0.12 : 0), 0.36 - i * 0.26, 0.09, 0.3, 0.16, horn, { rx: -0.4, taper: 0.1 });
  torso.box(0, 0.86, -1.25, 0.42, 0.34, 0.8, hide, { taper: 0.8 }).box(0, 0.78, -1.9, 0.22, 0.2, 0.7, hide).box(0, 0.82, -2.35, 0.5, 0.08, 0.4, horn, { ry: 0.78 });
  const head = G().box(0, 0.1, 0.18, 0.54, 0.4, 0.56, hide).box(0, 0.04, 0.66, 0.34, 0.24, 0.5, hide, { taper: 0.8 }).box(0, -0.16, 0.56, 0.3, 0.1, 0.6, belly).box(-0.2, 0.42, -0.02, 0.1, 0.56, 0.1, horn, { rx: -0.8, taper: 0.15 }).box(0.2, 0.42, -0.02, 0.1, 0.56, 0.1, horn, { rx: -0.8, taper: 0.15 }).box(0, -0.06, 0.9, 0.2, 0.06, 0.06, 0xffc040, { glow: true, ink: 0 });
  eyes(head, 0.2, 0.18, 0.47, 0xffd030, 0.11);
  const wing = (side: number) => G().box(side * 0.5, 0.36, -0.1, 1.1, 0.1, 0.14, dark, { rz: side * 0.55 }).box(side * 1.12, 0.52, -0.1, 0.8, 0.08, 0.12, dark, { rz: -side * 0.35 }).box(side * 0.7, 0.24, -0.46, 1.3, 0.05, 0.7, 0xb0503a, { rz: side * 0.3, taper: 0.7 });
  const leg = () => G().box(0, -0.3, 0, 0.3, 0.6, 0.36, hide).box(0, -0.62, 0.12, 0.34, 0.16, 0.5, dark);
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.74, 0.82] }, armL: { geo: wing(-1), at: [-0.4, 1.3, 0.1] }, armR: { geo: wing(1), at: [0.4, 1.3, 0.1] }, legL: { geo: leg(), at: [-0.44, 0.7, -0.4] }, legR: { geo: leg(), at: [0.44, 0.7, -0.4] } };
}

function regent(ink: number): Record<string, Part> {
  const pale = 0xe8e6f4, robe = 0x2c2648, light = 0x9ad8ff;
  const p = knight(ink, robe, light, false);
  p.torso.geo.box(0, 0.9, -0.34, 0.9, 1.5, 0.1, 0x4a3a78, { taper: 0.55 }).box(0, 1.56, -0.2, 0.8, 0.4, 0.16, pale, { taper: 1.3 });
  for (const x of [-0.24, -0.08, 0.08, 0.24]) p.head.geo.box(x, 0.82 - Math.abs(x) * 0.4, 0, 0.08, 0.42, 0.08, pale, { glow: true, taper: 0.1 });
  p.armR.geo.box(0, -0.56, 1.6, 0.26, 0.06, 0.5, light, { glow: true, taper: 0.2 });
  p.armL.geo.ball(0, -0.82, 0.1, 0.18, 0.18, 0.18, light, { n: 6, glow: true });
  return p;
}

const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return Math.abs(h); };

/** Bare bones and two cold lights. */
function hollow(ink: number, crown: boolean): Record<string, Part> {
  const bone = 0xd8d4c0, rag = crown ? 0x2a1f4a : 0x4a4a58;
  const parts = person({ shirt: rag, skin: bone, hair: bone, trousers: rag, tool: 'sword', cloak: crown ? 0x4a2a8a : undefined }, ink);
  const head = parts.head.geo;
  head.box(-0.11, 0.28, 0.235, 0.1, 0.09, 0.02, 0xb48aff, { glow: true, ink: 0 }).box(0.11, 0.28, 0.235, 0.1, 0.09, 0.02, 0xb48aff, { glow: true, ink: 0 });
  if (crown) for (const x of [-0.18, 0, 0.18]) head.box(x, 0.68, 0, 0.09, 0.24, 0.09, 0xb48aff, { glow: true, taper: 0.2 });
  return parts;
}

export interface Looks { key: string; make: (ink: number) => Record<string, Part>; size?: number }
const bandit = (hat: Look['hat'], tool: Look['tool'], shirt = 0x6a3a44) => (ink: number) => person({ shirt, skin: SKIN[1], hair: HAIR[0], hat, tool }, ink);

/** A key for how someone looks, and the recipe for it. */
export function lookOf(a: Actor): Looks {
  // The big ones of a kind, and those with a price on them, stand taller.
  const grow = a.elite || a.bounty !== undefined ? 1.32 : 1;
  const beast = (make: Looks['make'], size = 1): Looks => ({ key: a.kind + (grow > 1 ? '+' : ''), make, size: size * grow });
  switch (a.kind) {
    case 'wolf': return beast((ink) => wolf(ink));
    case 'dire': return beast((ink) => wolf(ink, 0x2e2c3a, 0x1c1a26, 0xff5a3a), 1.3);
    case 'greyjaw': return beast((ink) => wolf(ink, 0x9a9eae, 0x50536a, 0xff3a2a), 2);
    case 'bandit': return beast(bandit('hood', 'club'));
    case 'archer': return beast(bandit('hood', 'bow', 0x4a5a3a));
    case 'chief': return beast((ink) => person({ shirt: 0x3a2a40, skin: SKIN[2], hair: HAIR[5], hat: 'helm', tool: 'axe', cloak: 0x8c2a30 }, ink), 1.75);
    case 'hollow': return beast((ink) => hollow(ink, false));
    case 'king': return beast((ink) => hollow(ink, true), 2.2);
    case 'boar': return beast(boar, 1.2);
    case 'spider': return beast((ink) => spider(ink), 1);
    case 'broodmother': return beast((ink) => spider(ink, 0x5a2a46, 0xff5a7a, true), 2.7);
    case 'bogling': return beast(bogling, 1.05);
    case 'spitter': return beast((ink) => toad(ink), 1.05);
    case 'miremother': return beast((ink) => toad(ink, 0x5a7a5a, true), 2.8);
    case 'frostwolf': return beast((ink) => wolf(ink, 0xcfe0f0, 0x7a93b8, 0x6ad8ff), 1.4);
    case 'yeti': return beast((ink) => brute(ink, 0xeef4fa, 0x8a9ab8), 1.45);
    case 'giant': return beast((ink) => brute(ink, 0xcfdcea, 0x6a7a9a, true), 2.5);
    case 'wisp': return beast((ink) => floater(ink, 0x5a78a8, 0xbfeaff));
    case 'imp': return beast(imp, 0.82);
    case 'cinder': return beast((ink) => knight(ink, 0x3a3038, 0xff7a2a, false), 1.35);
    case 'drake': return beast(drake, 2.1);
    case 'revenant': return beast((ink) => knight(ink, 0x6a6a7a, 0x8affd0, true), 1.4);
    case 'shade': return beast((ink) => floater(ink, 0x3a3052, 0xd8a8ff), 1.25);
    case 'regent': return beast(regent, 2.4);
  }
  const h = hash(a.id + a.name), job = a.job!, turned = a.side === 'bandit';
  const skin = SKIN[h % SKIN.length], hair = HAIR[(h >> 3) % HAIR.length];
  const tools: Record<Job, Look['tool']> = { farmer: 'hoe', woodcutter: 'axe', guard: 'sword', trader: 'bag', healer: 'staff', smith: 'hammer' };
  const hats: Partial<Record<Job, Look['hat']>> = { guard: 'helm', farmer: 'brim', healer: 'hood' };
  return { key: `${job}.${h % 24}.${turned}`, make: (ink) => person({ shirt: turned ? 0x6a3a44 : SHIRT[job], skin, hair, tool: tools[job], hat: turned ? 'hood' : hats[job], cloak: a.ai ? (turned ? 0x8c2a30 : 0x6a48c8) : undefined }, ink) };
}

/* ───────── your hero, wearing what you wear ───────── */

/** The light a fine thing gives off, by rarity. */
const SHINE = [0, 0x6aff9a, 0x6ab8ff, 0xd88aff, 0xffc040];

/** The weapon in the right hand, and for daggers in the left too. Blades grow with tier. */
function blade(g: Geo, item: Item) {
  // Built around the fist, pointing forward.
  const t = item.tier, metal = TIER_COLOR[t], shine = SHINE[item.rarity], trim = item.rarity >= 2 ? GOLD : 0x8a7a68, y = 0;
  const gem = (z: number, s = 0.11) => { if (shine) g.box(0, y, z, s, s, s, shine, { glow: true, ink: 0, rz: 0.78 }); };
  /** An edge of light down the best of them. */
  const edge = (z: number, len: number, w = 0.03) => { if (shine && (item.rarity >= 3 || t >= 6)) g.box(0, y + 0.035, z, w, 0.02, len, shine, { glow: true, ink: 0 }); };
  switch (item.type) {
    case 'daggers': {
      const len = 0.36 + t * 0.035;
      g.box(0, y, 0.12, 0.2, 0.07, 0.06, trim).box(0, y, 0.16 + len / 2, 0.1, 0.045, len, metal, { taper: 0.9 }).box(0, y, 0.2 + len, 0.06, 0.04, 0.12, metal);
      edge(0.16 + len / 2, len); gem(0.12, 0.09);
      break;
    }
    case 'axe': {
      const size = 0.34 + t * 0.035;
      g.box(0, y, 0.42, 0.08, 0.08, 1.0, WOOD).box(0, y + size / 2 - 0.04, 0.82, 0.07, size, 0.26 + t * 0.012, metal, { taper: 1.2 });
      if (t >= 4) g.box(0, y - size / 2 + 0.04, 0.82, 0.07, size * 0.8, 0.24, metal, { taper: 0.8 });
      if (t >= 6) g.box(0, y, 1.0, 0.06, 0.08, 0.26, metal, { taper: 0.2 });
      gem(0.82, 0.13);
      break;
    }
    case 'spear': {
      g.box(0, y, 0.55, 0.065, 0.065, 2.1, WOOD).box(0, y, 1.62, 0.16 + t * 0.008, 0.07, 0.1, trim).box(0, y, 1.84 + t * 0.012, 0.15 + t * 0.012, 0.05, 0.36 + t * 0.025, metal, { taper: 0.55 }).box(0, y, 2.06 + t * 0.03, 0.07, 0.04, 0.16, metal);
      if (item.rarity >= 1) g.box(0, y - 0.14, 1.56, 0.05, 0.22, 0.09, item.rarity >= 2 ? 0xd9483b : 0x3fae66);
      edge(1.86, 0.34, 0.04); gem(1.6);
      break;
    }
    case 'hammer': {
      const size = 0.32 + t * 0.028;
      g.box(0, y, 0.45, 0.09, 0.09, 1.1, WOOD).box(0, y, 1.04, size * 1.25, size, size, metal, { taper: 0.9 }).box(0, y, 1.04, size * 1.32, size * 0.3, size * 1.06, trim);
      if (t >= 5) g.box(0, y + size * 0.66, 1.04, 0.1, size * 0.5, 0.1, metal, { taper: 0.1 }).box(0, y, 1.04 + size * 0.7, 0.1, 0.1, size * 0.5, metal, { taper: 0.2 });
      if (shine) g.box(size * 0.66, y, 1.04, 0.04, size * 0.5, size * 0.5, shine, { glow: true, ink: 0 }).box(-size * 0.66, y, 1.04, 0.04, size * 0.5, size * 0.5, shine, { glow: true, ink: 0 });
      break;
    }
    default: {
      const len = 0.82 + t * 0.07, w = 0.1 + t * 0.009;
      g.box(0, y, 0.06, 0.08, 0.08, 0.16, WOOD).box(0, y, 0.16, 0.3 + t * 0.022, 0.08, 0.08, trim).box(0, y, 0.2 + len / 2, w, 0.05, len, metal, { taper: 0.92 }).box(0, y, 0.26 + len, w * 0.55, 0.04, 0.14, metal);
      edge(0.2 + len / 2, len, w * 0.34); gem(0.16);
    }
  }
  // Tempering shows, one bright fleck for each time.
  for (let i = 0; i < item.plus; i++) g.box(0, y + 0.07, 0.32 + i * 0.13, 0.05, 0.05, 0.05, 0xfff0b8, { glow: true, ink: 0 });
}

/** Coats from travel clothes up to barrow plate, each heavier to look at than the last. */
function coat(p: Record<string, Part>, item: Item | null, cloak: number) {
  const t = item?.tier ?? 0, torso = p.torso.geo;
  if (!item || t === 0) return;
  const main = TIER_COLOR[t], trim = item.rarity >= 3 ? GOLD : t >= 6 ? 0xf2f6fa : 0x5a4a40, shine = SHINE[item.rarity];
  torso.box(0, 1.17, 0, 0.72, 0.6, 0.48, t === 1 ? 0x8a6240 : main, { taper: 1.12 }).box(0, 0.86, 0, 0.66, 0.1, 0.5, trim);
  if (t === 1 || t === 6) torso.box(0, 1.5, 0, 0.7, 0.14, 0.52, t === 1 ? 0xd8c8a8 : 0xf2f6fa, { taper: 0.8 });
  if (t === 3) torso.box(0, 1.2, 0.26, 0.08, 0.34, 0.03, 0xb48aff, { glow: true, ink: 0 }).box(0, 1.28, 0.26, 0.26, 0.07, 0.03, 0xb48aff, { glow: true, ink: 0 });
  if (t === 5) for (let row = 0; row < 3; row++) for (const x of [-0.2, 0, 0.2]) torso.box(x + (row % 2) * 0.08 - 0.04, 1.32 - row * 0.15, 0.26, 0.17, 0.14, 0.04, row % 2 ? 0x2f8a7a : 0x6fe0c0, { ink: 0 });
  if (t === 7) torso.box(-0.14, 1.16, 0.27, 0.04, 0.44, 0.02, 0xff7a2a, { glow: true, ink: 0, rz: 0.4 }).box(0.16, 1.22, 0.27, 0.04, 0.3, 0.02, 0xff7a2a, { glow: true, ink: 0, rz: -0.5 });
  if (t >= 8 || shine) torso.box(0, 1.26, 0.27, 0.15, 0.15, 0.04, shine || 0x9ad8ff, { glow: true, ink: 0, rz: 0.78 });
  // Shoulders, then skirts of plate.
  if (t >= 2) {
    const s = 0.24 + t * 0.022;
    for (const side of [-1, 1]) {
      const g = side < 0 ? p.armL.geo : p.armR.geo;
      g.box(side * 0.03, 0.03, 0, s + 0.06, 0.2 + t * 0.008, s + 0.14, main, { taper: 0.6 });
      if (t >= 6 || item.unique) g.box(side * 0.16, 0.2, 0, 0.1, 0.24 + (item.unique ? 0.16 : 0), 0.1, item.unique ? 0x7a2a26 : trim, { rz: -side * 0.6, taper: 0.15 });
      if (t >= 4) g.box(0, -0.4, 0, 0.23, 0.18, 0.25, main);
      (side < 0 ? p.legL.geo : p.legR.geo).box(0, -0.6, 0.06, 0.29, 0.2, 0.42, main, { taper: 0.8 });
    }
  }
  if (t >= 4) torso.box(-0.2, 0.68, 0.2, 0.22, 0.28, 0.08, main, { taper: 1.2 }).box(0.2, 0.68, 0.2, 0.22, 0.28, 0.08, main, { taper: 1.2 });
  // Seen from behind, which is mostly how you see yourself.
  torso.box(0, 1.4, -0.25, 0.56, 0.1, 0.04, trim);
  if (shine || t >= 3) torso.box(0, 1.28, -0.26, 0.14, 0.14, 0.03, shine || (t === 7 ? 0xff7a2a : 0x9ad8ff), { glow: true, ink: 0, rz: 0.78 });
  // A finer cloak, with a hem.
  if (t >= 5) torso.box(0, 0.5, -0.33, 0.7, 0.08, 0.1, trim);
  void cloak;
}

function helmet(head: Geo, item: Item | null, shirt: number) {
  if (!item) return;
  const t = item.tier, main = TIER_COLOR[t], shine = SHINE[item.rarity];
  const slit = (c: number) => head.box(0, 0.29, 0.245, 0.34, 0.07, 0.03, c, { glow: true, ink: 0 });
  if (item.unique) { head.box(0, 0.5, 0, 0.52, 0.1, 0.5, 0x4a3a78); for (const [x, z] of [[-0.2, 0.2], [0.2, 0.2], [0, 0.23], [-0.2, -0.2], [0.2, -0.2]]) head.box(x, 0.68, z, 0.08, 0.28, 0.08, 0xb48aff, { glow: true, taper: 0.2 }); return; }
  if (t === 0) head.box(0, 0.5, -0.02, 0.5, 0.16, 0.48, shirt, { taper: 0.7 });
  else if (t === 1 || t === 4) head.box(0, 0.47, -0.03, 0.54, 0.2, 0.52, t === 1 ? 0x8a6240 : 0x7fbf7a, { taper: 0.7 }).box(0, 0.22, -0.23, 0.54, 0.46, 0.1, t === 1 ? 0x8a6240 : 0x7fbf7a);
  else {
    head.box(0, 0.48, 0, 0.54, 0.24, 0.52, main, { taper: 0.64 }).box(0, 0.28, -0.22, 0.54, 0.36, 0.1, main).box(-0.25, 0.26, 0.02, 0.06, 0.3, 0.34, main).box(0.25, 0.26, 0.02, 0.06, 0.3, 0.34, main);
    if (t === 2) head.box(0, 0.3, 0.23, 0.08, 0.2, 0.04, main);
    if (t === 3) head.box(0, 0.68, -0.04, 0.08, 0.22, 0.34, 0xd9483b, { taper: 0.6 });
    if (t === 5) head.box(0, 0.7, -0.08, 0.06, 0.3, 0.4, 0x6fe0c0, { taper: 0.3 });
    if (t === 6) head.box(-0.36, 0.56, 0, 0.11, 0.44, 0.11, 0xf2ead0, { rz: 0.85, taper: 0.2 }).box(0.36, 0.56, 0, 0.11, 0.44, 0.11, 0xf2ead0, { rz: -0.85, taper: 0.2 });
    if (t === 7) { head.box(0, 0.32, 0.22, 0.48, 0.22, 0.06, main); slit(0xff7a2a); }
    if (t >= 8) for (const x of [-0.18, 0, 0.18]) head.box(x, 0.72, 0, 0.09, 0.24, 0.09, 0x9ad8ff, { glow: true, taper: 0.2 });
  }
  if (shine && t >= 1) head.box(0, 0.45, 0.27, 0.1, 0.1, 0.05, shine, { glow: true, ink: 0, rz: 0.78 });
}

type Three = [number, number, number];
/**
 * Where a weapon sits on the arm that holds it, how it is turned, and how far that arm comes away
 * from the body. `side` is 1 for the right hand. Carried, it stands leaning out and forward, edge
 * away from the face, so that even a great hammer misses the head and shoulder plate.
 */
export function grip(side: 1 | -1, carried: boolean, stride: number): { at: Three; turn: Three; splay: number } {
  if (!carried) return { at: [0, -0.56, 0.06], turn: [0, 0, 0], splay: 0 };
  const out = side * Math.tan(0.5), forward = Math.tan(0.55 + side * stride * 0.2);
  return { at: [side * 0.08, -0.56, 0.13], turn: [-Math.atan2(1, Math.hypot(out, forward)), Math.atan2(out, forward), side * Math.PI], splay: side * 0.15 };
}

export function heroLook(p: Player): Looks {
  const { weapon, helm, armour, charm } = p.gear;
  const tag = (i: Item | null) => (i ? `${i.type ?? ''}${i.tier}${i.rarity}${i.plus}${i.unique ?? ''}` : '-');
  const slot = p.slot, color = CLOAKS[slot % CLOAKS.length];
  return {
    key: `hero${slot}.${tag(weapon)}.${tag(helm)}.${tag(armour)}.${charm ? charm.rarity : '-'}`,
    make: (ink) => {
      const parts = person({ shirt: color, skin: SKIN[slot % 3], hair: HAIR[slot % 4], tool: 'none', trousers: (armour?.tier ?? 0) >= 2 ? 0x4a4658 : CREAM, hat: helm ? 'helm-off' : 'none' }, ink);
      // Your colour, so friends can tell you apart. Armour shows above a shorter cloak.
      const worn = (armour?.tier ?? 0) > 0;
      parts.torso.geo.box(0, worn ? 0.82 : 1.02, -0.31, worn ? 0.66 : 0.72, worn ? 0.72 : 1.0, 0.09, color, { taper: worn ? 0.82 : 0.72 });
      coat(parts, armour, color);
      helmet(parts.head.geo, helm, color);
      if (weapon) {
        const hold = (on: 'armR' | 'armL') => { const g = new Geo(ink); blade(g, weapon); parts[on === 'armR' ? 'weapon' : 'weaponL'] = { geo: g, at: [0, -0.56, 0.06], on }; };
        hold('armR');
        if (weapon.type === 'daggers') hold('armL');
      }
      if (charm) parts.torso.geo.box(0, 1.4, 0.26, 0.09, 0.09, 0.05, SHINE[charm.rarity] || TIER_COLOR[charm.tier], { glow: true, ink: 0, rz: 0.78 });
      return parts;
    },
  };
}

export class Models {
  private sources = new Map<string, Record<string, { mesh: Mesh; part: Part }>>();
  private n = 0;
  constructor(private scene: Scene, private mats: Materials, private ink: number) {}

  make(look: Looks): Rig {
    let src = this.sources.get(look.key);
    if (!src) {
      src = {};
      for (const [name, part] of Object.entries(look.make(this.ink))) {
        const mesh = part.geo.build(look.key + '.' + name, this.scene);
        mesh.material = this.mats.solid; mesh.isVisible = false;
        src[name] = { mesh, part };
      }
      this.sources.set(look.key, src);
    }
    const id = this.n++, root = new TransformNode('rig' + id, this.scene), body = new TransformNode('body' + id, this.scene);
    body.parent = root;
    root.scaling.setAll(look.size ?? 1);
    const parts: Record<string, AbstractMesh> = {};
    for (const [name, { mesh, part }] of Object.entries(src)) {
      const i = mesh.createInstance(name + id);
      i.parent = part.on ? parts[part.on] : body; i.isPickable = false;
      if (part.at) i.position.set(...part.at);
      parts[name] = i;
    }
    return { root, body, parts, dispose: () => root.dispose(false, false) };
  }
}
