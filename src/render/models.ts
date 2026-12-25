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

/* ───────── the far lands ───────── */

/** A deer, more or less. The Hart King is what the others are drawn from. */
function deer(ink: number, coatC = 0x9a5f34, belly = 0xe8cfa0, horn = 0xf0dcb0, king = false): Record<string, Part> {
  const G = () => new Geo(ink), hoof = 0x3a2a22, lit = { glow: king };
  const torso = G().box(0, 1.22, -0.1, 0.56, 0.6, 1.3, coatC, { taper: 0.86 }).box(0, 1.0, -0.05, 0.42, 0.22, 1.1, belly).box(0, 1.56, 0.62, 0.34, 0.86, 0.38, coatC, { rx: 0.5 }).box(0, 1.4, -0.82, 0.2, 0.26, 0.16, belly);
  if (king) { torso.box(0, 1.5, 0.5, 0.74, 0.7, 0.6, 0xf2e2b8, { taper: 0.7 }); for (const x of [-0.3, 0.3]) torso.box(x, 1.36, -0.2, 0.03, 0.36, 0.7, 0xffb020, { glow: true, ink: 0 }); }
  const head = G().box(0, 0.06, 0.14, 0.3, 0.32, 0.36, coatC).box(0, 0, 0.42, 0.2, 0.2, 0.3, belly).box(-0.24, 0.2, 0, 0.24, 0.08, 0.12, coatC, { rz: -0.4 }).box(0.24, 0.2, 0, 0.24, 0.08, 0.12, coatC, { rz: 0.4 });
  eyes(head, 0.13, 0.1, 0.33, king ? 0xffe04a : 0xff8a3a, 0.07);
  for (const s of [-1, 1]) {
    head.box(s * 0.26, 0.62, -0.04, 0.09, 0.86, 0.09, horn, { rz: -s * 0.45, taper: 0.6, ...lit }).box(s * 0.62, 0.98, -0.04, 0.07, 0.62, 0.07, horn, { rz: s * 0.25, taper: 0.4, ...lit }).box(s * 0.44, 0.66, 0.16, 0.06, 0.44, 0.06, horn, { rx: 0.7, taper: 0.3, ...lit }).box(s * 0.34, 1.0, -0.08, 0.06, 0.42, 0.06, horn, { rz: s * 0.5, taper: 0.3, ...lit });
    if (king) head.box(s * 0.92, 0.9, -0.04, 0.06, 0.5, 0.06, horn, { rz: -s * 0.7, taper: 0.3, glow: true }).box(s * 0.6, 1.34, -0.04, 0.24, 0.2, 0.05, 0xd0582a, { rz: 0.6, ink: 0.02 }).box(s * 0.94, 1.16, 0, 0.2, 0.18, 0.05, 0xe09a36, { rz: 0.3, ink: 0.02 });
  }
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.96, 0.86] }, ...four(() => G().box(0, -0.4, 0, 0.16, 0.86, 0.18, coatC, { taper: 1.2 }).box(0, -0.86, 0.02, 0.17, 0.14, 0.2, hoof), 0.2, 0.94, 0.4, -0.52) };
}

/** What carries you, once there is a stable. It has the hero's cloak colour on its back. */
function horse(ink: number, cloth: number): Record<string, Part> {
  const G = () => new Geo(ink), hide = 0x8a5a3a, mane = 0x3a2820;
  const torso = G().box(0, 1.12, -0.1, 0.62, 0.66, 1.5, hide, { taper: 0.88 }).box(0, 1.44, 0.78, 0.36, 0.9, 0.46, hide, { rx: 0.55 }).box(0, 1.62, 0.6, 0.12, 0.86, 0.2, mane, { rx: 0.55 }).box(0, 1.0, -0.98, 0.16, 0.8, 0.18, mane, { rx: 0.25 });
  torso.box(0, 1.47, -0.1, 0.72, 0.08, 0.8, cloth).box(0, 1.55, -0.12, 0.46, 0.14, 0.56, 0x5a3a28).box(-0.35, 1.2, -0.1, 0.05, 0.5, 0.74, cloth).box(0.35, 1.2, -0.1, 0.05, 0.5, 0.74, cloth);
  const head = G().box(0, 0, 0.16, 0.3, 0.36, 0.44, hide).box(0, -0.08, 0.5, 0.24, 0.26, 0.4, hide, { taper: 0.9 }).box(0, -0.1, 0.71, 0.22, 0.18, 0.04, mane, { ink: 0 }).box(-0.1, 0.24, 0.02, 0.08, 0.18, 0.08, hide).box(0.1, 0.24, 0.02, 0.08, 0.18, 0.08, hide).box(0, 0.16, 0.12, 0.1, 0.16, 0.3, mane);
  head.box(-0.16, 0.05, 0.28, 0.02, 0.07, 0.07, COAL, { ink: 0 }).box(0.16, 0.05, 0.28, 0.02, 0.07, 0.07, COAL, { ink: 0 });
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.96, 1.04] }, ...four(() => G().box(0, -0.36, 0, 0.2, 0.76, 0.22, hide, { taper: 1.15 }).box(0, -0.76, 0.02, 0.22, 0.14, 0.26, mane), 0.22, 0.84, 0.44, -0.62) };
}

function lion(ink: number): Record<string, Part> {
  const G = () => new Geo(ink), hide = 0xe0a850, mane = 0xa04a24, dark = 0x6a3420;
  const torso = G().box(0, 0.86, -0.15, 0.62, 0.56, 1.2, hide, { taper: 0.9 }).box(0, 1.0, 0.36, 0.86, 0.86, 0.5, mane, { taper: 0.84 }).box(0, 0.98, -0.98, 0.1, 0.1, 0.74, hide, { rx: 0.45 }).ball(0, 1.18, -1.36, 0.14, 0.14, 0.18, mane, { n: 6 });
  const head = G().ball(0, 0.06, -0.02, 0.54, 0.54, 0.26, mane, { n: 8 }).box(0, 0.06, 0.2, 0.44, 0.42, 0.36, hide).box(0, -0.06, 0.44, 0.28, 0.24, 0.2, 0xf6e2b0).box(0, 0.05, 0.55, 0.12, 0.08, 0.04, dark, { ink: 0 }).box(-0.08, -0.2, 0.53, 0.05, 0.12, 0.04, 0xffffff, { ink: 0 }).box(0.08, -0.2, 0.53, 0.05, 0.12, 0.04, 0xffffff, { ink: 0 });
  eyes(head, 0.13, 0.16, 0.39, 0xffe04a, 0.08);
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.22, 0.66] }, ...four(() => G().box(0, -0.28, 0, 0.22, 0.6, 0.26, hide).box(0, -0.54, 0.08, 0.26, 0.14, 0.34, 0xf6e2b0), 0.24, 0.6, 0.38, -0.56) };
}

/** Wide, low and armoured. The big one has a wreck for a house. */
function crab(ink: number, shell = 0xe06a4a, under = 0xf6d0a8, wreck = false): Record<string, Part> {
  const G = () => new Geo(ink), dark = 0x8a3a2c;
  const torso = G().ball(0, 0.68, -0.06, 0.86, 0.4, 0.62, shell, { n: 8 }).box(0, 0.46, 0.02, 1.2, 0.24, 0.84, under, { taper: 1.1 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) torso.box(s * 0.98, 0.44, 0.24 - i * 0.32, 0.6, 0.1, 0.12, shell, { rz: s * 0.5, ry: -s * (0.24 - i * 0.24) }).box(s * 1.26, 0.2, 0.34 - i * 0.4, 0.1, 0.46, 0.1, dark, { rz: s * 0.3, taper: 0.5 });
  if (wreck) {
    // Ribs, a deck and half a mast, and lamps nobody lit.
    const w = 0x6a4630;
    torso.box(0, 1.16, -0.2, 1.1, 0.5, 1.6, w, { taper: 1.25 }).box(0, 1.45, -0.2, 1.24, 0.1, 1.76, 0x9a6a44).box(0, 1.5, 0.74, 0.3, 0.6, 0.3, w, { rx: 0.6 }).box(0.08, 2.3, -0.2, 0.12, 1.7, 0.12, w, { rz: -0.14 }).box(0.16, 2.6, -0.16, 1.1, 0.08, 0.08, w, { rz: -0.14 }).box(0.14, 2.24, -0.12, 0.86, 0.66, 0.03, 0xe8e0cc, { rz: -0.14, taper: 0.8, ink: 0.02 });
    for (const [x, z] of [[-0.58, 0.5], [0.58, 0.5], [-0.58, -0.9], [0.58, -0.9]]) torso.box(x, 1.66, z, 0.08, 0.36, 0.08, w).box(x, 1.9, z, 0.15, 0.15, 0.15, 0x8affe0, { glow: true });
    for (const [x, y, z] of [[-0.7, 0.86, 0.2], [0.62, 0.9, -0.1], [0.3, 0.98, 0.4]]) torso.cyl(x, y, z, 0.16, 0.07, 0.2, 6, 0xf2ead8);
  }
  const head = G().box(-0.18, 0.2, 0, 0.07, 0.4, 0.07, shell).box(0.18, 0.2, 0, 0.07, 0.4, 0.07, shell).ball(-0.18, 0.44, 0.02, 0.1, 0.1, 0.1, wreck ? 0x8affe0 : 0x1c1420, { n: 6, glow: wreck }).ball(0.18, 0.44, 0.02, 0.1, 0.1, 0.1, wreck ? 0x8affe0 : 0x1c1420, { n: 6, glow: wreck });
  const claw = (s: number, k: number) => G().box(s * 0.1, -0.02, 0.24, 0.18, 0.18, 0.5, shell).box(s * 0.04, 0.04, 0.72 * k, 0.4 * k, 0.32 * k, 0.5 * k, shell, { taper: 0.8 }).box(-s * 0.08 * k, 0.04, 1.12 * k, 0.12 * k, 0.2 * k, 0.4 * k, under, { taper: 0.6 }).box(s * 0.16 * k, 0.04, 1.1 * k, 0.12 * k, 0.24 * k, 0.44 * k, shell, { taper: 0.6 });
  return { torso: { geo: torso }, head: { geo: head, at: [0, 0.78, 0.44] }, armL: { geo: claw(-1, 1), at: [-0.7, 0.62, 0.36] }, armR: { geo: claw(1, 1.3), at: [0.7, 0.62, 0.36] } };
}

/** She sings, and the tide does as it is told. */
function siren(ink: number): Record<string, Part> {
  const skin = 0x9ad8cc, tail = 0x2f8a86, hair = 0xd8608a, G = () => new Geo(ink);
  const p = person({ shirt: 0xd8f0e8, skin, hair, tool: 'none' }, ink);
  const torso = p.torso.geo;
  torso.box(0, 0.62, 0, 0.56, 0.5, 0.42, tail, { taper: 1.1 }).box(0, 0.3, -0.16, 0.4, 0.42, 0.36, tail, { rx: 0.5 }).box(0, 0.16, -0.56, 0.26, 0.22, 0.6, tail).box(-0.2, 0.18, -1.0, 0.36, 0.08, 0.46, 0x8affe0, { ry: 0.5, ink: 0.03 }).box(0.2, 0.18, -1.0, 0.36, 0.08, 0.46, 0x8affe0, { ry: -0.5, ink: 0.03 }).box(0, 1.0, -0.26, 0.5, 0.9, 0.12, hair, { taper: 0.8 });
  p.head.geo.box(-0.24, 0.1, 0.02, 0.1, 0.6, 0.34, hair).box(0.24, 0.1, 0.02, 0.1, 0.6, 0.34, hair).box(0, 0.58, 0.14, 0.16, 0.16, 0.06, 0xffe0d8, { glow: true, rz: 0.78 });
  eyes(p.head.geo, 0.11, 0.28, 0.23, 0xffffff, 0.08);
  p.armR.geo.box(0, -0.52, 0.3, 0.08, 1.8, 0.08, 0xf2ead8).box(0, 0.44, 0.3, 0.44, 0.1, 0.1, 0xff7f86).box(-0.2, 0.62, 0.3, 0.08, 0.34, 0.08, 0xff7f86, { taper: 0.3 }).box(0.2, 0.62, 0.3, 0.08, 0.34, 0.08, 0xff7f86, { taper: 0.3 }).box(0, 0.66, 0.3, 0.08, 0.42, 0.08, 0xff7f86, { taper: 0.3 });
  void G;
  return { torso: p.torso, head: p.head, armL: p.armL, armR: p.armR };
}

/** A sailor who has been reported missing for some time. */
function drowned(ink: number): Record<string, Part> {
  const skin = 0x7aa89a, coatC = 0x2f4a5a, weed = 0x3f7a4a;
  const p = person({ shirt: coatC, skin, hair: weed, trousers: 0x4a4a42, tool: 'none' }, ink);
  p.head.geo.box(0, 0.52, 0, 0.8, 0.08, 0.6, 0x2a2430).box(0, 0.62, -0.02, 0.44, 0.2, 0.42, 0x2a2430, { taper: 0.8 }).box(0, 0.62, 0.22, 0.14, 0.14, 0.04, 0xe8e0cc, { ink: 0 }).box(0.14, 0.02, 0.22, 0.06, 0.34, 0.04, weed, { ink: 0 }).box(-0.06, -0.04, 0.22, 0.06, 0.26, 0.04, weed, { ink: 0 });
  eyes(p.head.geo, 0.11, 0.28, 0.23, 0x8affe0, 0.09);
  p.torso.geo.box(0.12, 1.1, 0.24, 0.08, 0.5, 0.04, weed, { ink: 0, rz: 0.3 }).ball(-0.32, 1.36, 0.14, 0.13, 0.11, 0.13, 0xf2ead8, { n: 5 }).ball(0.3, 0.96, -0.16, 0.12, 0.12, 0.1, 0xf2ead8, { n: 5 });
  p.armR.geo.box(0, -0.56, 0.12, 0.34, 0.08, 0.08, GOLD).box(0, -0.56, 0.66, 0.05, 0.16, 1.04, 0x9ab0a8, { rx: -0.08 }).box(0, -0.48, 1.18, 0.05, 0.16, 0.24, 0x9ab0a8, { rx: -0.5, taper: 0.5 });
  return p;
}

/** Wings for arms. The same bird, at two very different sizes. */
function harpy(ink: number, feather = 0x5a6a8a, tip = 0x2c3448, face = 0xd8b498, roc = false): Record<string, Part> {
  const G = () => new Geo(ink), beak = 0xf0b040;
  const torso = G().ball(0, 1.12, -0.05, 0.44, 0.56, 0.42, feather, { n: 7 }).box(0, 1.2, 0.32, 0.4, 0.5, 0.12, roc ? 0xe8ecf4 : 0xc8d0dc, { taper: 0.7 }).box(0, 0.86, -0.62, 0.5, 0.1, 0.8, tip, { rx: 0.4, taper: 0.6 }).box(-0.24, 0.84, -0.6, 0.2, 0.08, 0.7, feather, { rx: 0.4, ry: 0.35 }).box(0.24, 0.84, -0.6, 0.2, 0.08, 0.7, feather, { rx: 0.4, ry: -0.35 });
  const head = G().ball(0, 0.18, 0.02, 0.3, 0.32, 0.32, roc ? 0xe8ecf4 : face, { n: 7 }).box(0, 0.12, 0.38, 0.16, 0.16, 0.32, beak, { taper: 0.3, rx: 0.2 });
  for (let i = 0; i < 4; i++) head.box((i - 1.5) * 0.14, 0.5, -0.12, 0.08, 0.4, 0.08, i % 2 ? feather : tip, { rx: -0.6, taper: 0.3 });
  eyes(head, 0.14, 0.26, 0.29, roc ? 0x9ad8ff : 0xff5a3a, 0.1);
  if (roc) for (const x of [-0.16, 0.16]) torso.box(x, 1.3, 0.4, 0.05, 0.5, 0.03, 0x9ad8ff, { glow: true, ink: 0, rz: x * 2 });
  const wing = (s: number) => { const g = G().box(s * 0.48, 0.1, -0.05, 1.0, 0.16, 0.3, feather, { rz: s * 0.35 }).box(s * 1.2, 0.34, -0.1, 0.8, 0.12, 0.26, feather, { rz: s * 0.1 }); for (let i = 0; i < 5; i++) g.box(s * (0.4 + i * 0.28), 0.1 + i * 0.06, -0.44 - (i % 2) * 0.05, 0.24, 0.05, 0.74, i % 2 ? tip : feather, { ry: -s * i * 0.09, taper: 0.7, ink: 0.03 }); if (roc) g.box(s * 1.2, 0.42, -0.1, 0.7, 0.03, 0.06, 0x9ad8ff, { glow: true, ink: 0, rz: s * 0.1 }); return g; };
  const leg = () => { const g = G().box(0, -0.24, 0, 0.12, 0.5, 0.12, beak); for (const a of [-0.5, 0, 0.5]) g.box(Math.sin(a) * 0.16, -0.5, Math.cos(a) * 0.16, 0.08, 0.08, 0.3, beak, { ry: a, taper: 0.4 }); return g; };
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.6, 0.1] }, armL: { geo: wing(-1), at: [-0.32, 1.4, 0] }, armR: { geo: wing(1), at: [0.32, 1.4, 0] }, legL: { geo: leg(), at: [-0.18, 0.62, 0] }, legR: { geo: leg(), at: [0.18, 0.62, 0] } };
}

/** Boulders that have agreed to be somebody. */
function golem(ink: number, rock: number, core: number, crystal = false): Record<string, Part> {
  const G = () => new Geo(ink), dark = ((rock >> 1) & 0x7f7f7f);
  const torso = G().ball(0, 1.3, 0, 0.74, 0.66, 0.52, rock, { n: 6 }).ball(0, 0.74, 0, 0.42, 0.3, 0.36, dark, { n: 6 }).box(0, 1.34, 0.46, 0.3, 0.3, 0.12, core, { glow: true, rz: 0.78 }).box(-0.3, 1.1, 0.42, 0.05, 0.4, 0.05, core, { glow: true, ink: 0, rz: 0.5 }).box(0.3, 1.5, 0.4, 0.05, 0.36, 0.05, core, { glow: true, ink: 0, rz: -0.6 });
  if (crystal) for (const [x, y, z, r] of [[-0.42, 1.94, -0.1, 0.5], [0.44, 1.98, -0.14, -0.5], [0, 2.0, -0.34, 0]]) torso.cyl(x, y, z, 0.2, 0, 0.9, 5, core, { glow: true, rz: r, rx: -0.3 });
  else torso.box(-0.3, 1.88, -0.1, 0.4, 0.14, 0.4, 0x7a9a6a, { ink: 0 }).box(0.36, 1.82, -0.06, 0.3, 0.12, 0.34, 0x7a9a6a, { ink: 0 });
  const head = G().ball(0, 0.1, 0.06, 0.3, 0.26, 0.28, dark, { n: 6 }); eyes(head, 0.11, 0.14, 0.33, core, 0.1);
  const arm = () => G().ball(0, -0.06, 0, 0.3, 0.3, 0.3, rock, { n: 6 }).ball(0, -0.5, 0.04, 0.24, 0.32, 0.26, dark, { n: 6 }).ball(0, -0.94, 0.1, 0.38, 0.34, 0.38, rock, { n: 6 });
  const leg = () => G().ball(0, -0.18, 0, 0.26, 0.3, 0.26, dark, { n: 6 }).box(0, -0.48, 0.04, 0.44, 0.28, 0.5, rock, { taper: 0.8 });
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.86, 0.2] }, armL: { geo: arm(), at: [-0.88, 1.56, 0] }, armR: { geo: arm(), at: [0.88, 1.56, 0] }, legL: { geo: leg(), at: [-0.3, 0.62, 0] }, legR: { geo: leg(), at: [0.3, 0.62, 0] } };
}

/** Wound up a very long time ago. Nobody has told it to stop. */
function wasp(ink: number): Record<string, Part> {
  const G = () => new Geo(ink), brass = 0xd99a48, dark = 0x4a3428;
  const torso = G().ball(0, 1.3, 0.1, 0.32, 0.32, 0.36, brass, { n: 7 });
  for (let i = 0; i < 4; i++) torso.cyl(0, 1.18 - i * 0.1, -0.36 - i * 0.22, 0.32 - i * 0.05, 0.28 - i * 0.05, 0.2, 7, i % 2 ? dark : brass, { rx: 1.2 });
  torso.cyl(0, 0.66, -1.2, 0.07, 0, 0.44, 5, 0xe8ecf4, { rx: -2.1 }).cyl(0, 1.66, 0.06, 0.2, 0.2, 0.08, 8, 0x58a48c).box(0, 1.8, 0.06, 0.06, 0.24, 0.22, 0x58a48c);
  for (const s of [-1, 1]) for (const z of [0, 0.24]) torso.box(s * 0.26, 0.96, z, 0.05, 0.46, 0.05, dark, { rz: s * 0.4 });
  const head = G().ball(0, 0, 0.08, 0.24, 0.24, 0.24, dark, { n: 7 }).ball(-0.15, 0.06, 0.2, 0.13, 0.15, 0.1, 0xffa040, { n: 6, glow: true }).ball(0.15, 0.06, 0.2, 0.13, 0.15, 0.1, 0xffa040, { n: 6, glow: true }).box(-0.1, 0.34, 0.14, 0.04, 0.36, 0.04, brass, { rx: 0.5, ink: 0 }).box(0.1, 0.34, 0.14, 0.04, 0.36, 0.04, brass, { rx: 0.5, ink: 0 });
  const wing = (s: number) => G().box(s * 0.52, 0.12, -0.04, 1.0, 0.03, 0.34, 0xfff2d0, { rz: s * 0.3, glow: true, taper: 0.9 }).box(s * 0.42, 0.02, -0.34, 0.74, 0.03, 0.26, 0xffe0a0, { rz: s * 0.2, ry: s * 0.3, glow: true });
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.36, 0.46] }, armL: { geo: wing(-1), at: [-0.14, 1.54, 0.06] }, armR: { geo: wing(1), at: [0.14, 1.54, 0.06] } };
}

/** One eye, two arms, no lunch hour. The Foreman has a furnace, and opinions. */
function machine(ink: number, foreman = false): Record<string, Part> {
  const G = () => new Geo(ink), brass = 0xc08a44, green = 0x58a48c, dark = 0x3a2c28, hot = foreman ? 0xff7a2a : 0xffc050;
  const torso = G().cyl(0, 1.24, 0, 0.5, 0.58, 0.9, 8, brass).cyl(0, 0.76, 0, 0.34, 0.46, 0.2, 8, dark).cyl(0, 1.52, 0, 0.62, 0.62, 0.1, 8, green).cyl(0, 0.98, 0, 0.55, 0.55, 0.08, 8, green).box(0, 1.24, 0.54, 0.42, 0.36, 0.1, dark).box(0, 1.24, 0.6, 0.3, 0.22, 0.04, hot, { glow: true, ink: 0 }).box(0, 1.24, 0.63, 0.04, 0.26, 0.02, dark, { ink: 0 });
  if (foreman) {
    for (const x of [-0.32, 0.32]) torso.cyl(x, 2.1, -0.34, 0.16, 0.13, 1.1, 7, dark).cyl(x, 2.68, -0.34, 0.19, 0.19, 0.12, 7, brass).cyl(x, 2.76, -0.34, 0.12, 0.1, 0.06, 7, hot, { glow: true, ink: 0 });
    torso.cyl(0, 1.3, -0.62, 0.46, 0.46, 0.14, 9, green, { rx: Math.PI / 2 }).box(0, 1.3, -0.72, 0.8, 0.14, 0.1, brass, { rz: 0.6 }).box(0, 1.3, -0.72, 0.8, 0.14, 0.1, brass, { rz: -0.9 }).box(0, 0.9, 0.56, 0.6, 0.2, 0.06, hot, { glow: true, ink: 0 });
  }
  const head = G().cyl(0, 0.2, 0, 0.32, 0.24, 0.4, 8, brass).box(0, 0.2, 0.28, 0.26, 0.24, 0.1, dark).ball(0, 0.2, 0.33, 0.1, 0.1, 0.05, hot, { n: 7, glow: true, ink: 0 });
  if (foreman) head.cyl(0, 0.46, 0, 0.56, 0.56, 0.06, 9, dark).cyl(0, 0.64, 0, 0.32, 0.3, 0.34, 8, dark).cyl(0, 0.52, 0, 0.335, 0.335, 0.08, 8, 0xc8503a).box(0, -0.02, 0.32, 0.36, 0.1, 0.06, green); else head.cyl(0, 0.46, 0, 0.1, 0.02, 0.2, 6, green);
  const arm = (tool: 'blade' | 'fist' | 'hammer') => {
    const g = G().ball(0, 0, 0, 0.22, 0.22, 0.22, green, { n: 7 }).cyl(0, -0.3, 0, 0.12, 0.12, 0.44, 6, dark).ball(0, -0.54, 0, 0.16, 0.16, 0.16, brass, { n: 6 });
    if (tool === 'blade') g.box(0, -0.56, 0.5, 0.07, 0.2, 0.96, 0xd8dce4, { taper: 0.6 }).box(0, -0.56, 0.12, 0.2, 0.26, 0.14, brass);
    else if (tool === 'hammer') g.box(0, -0.56, 0.5, 0.12, 0.12, 1.0, dark).cyl(0, -0.56, 1.06, 0.34, 0.34, 0.8, 8, brass).cyl(0, -0.14, 1.06, 0.38, 0.38, 0.08, 8, hot, { glow: true }).cyl(0, -0.98, 1.06, 0.38, 0.38, 0.08, 8, hot, { glow: true });
    else g.box(0, -0.72, 0.04, 0.3, 0.26, 0.32, brass).box(-0.08, -0.9, 0.12, 0.08, 0.16, 0.1, dark).box(0.08, -0.9, 0.12, 0.08, 0.16, 0.1, dark);
    return g;
  };
  const leg = () => G().cyl(0, -0.24, 0, 0.13, 0.15, 0.5, 6, dark).box(0, -0.56, 0.08, 0.34, 0.2, 0.5, brass, { taper: 0.8 });
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.7, 0] }, armL: { geo: arm('fist'), at: [-0.72, 1.5, 0] }, armR: { geo: arm(foreman ? 'hammer' : 'blade'), at: [0.72, 1.5, 0] }, legL: { geo: leg(), at: [-0.24, 0.68, 0] }, legR: { geo: leg(), at: [0.24, 0.68, 0] } };
}

/** A hole in the night with legs. */
function voidling(ink: number): Record<string, Part> {
  const G = () => new Geo(ink), dark = 0x1c1436, edge = 0x4a3a8a, star = 0xfff2b0;
  const torso = G().ball(0, 0.72, -0.12, 0.42, 0.4, 0.62, dark, { n: 6 });
  for (let i = 0; i < 5; i++) torso.cyl(0, 1.12 - Math.abs(i - 1) * 0.06, 0.24 - i * 0.24, 0.1, 0, 0.46, 4, i % 2 ? edge : 0xc79bff, { rx: -0.7, glow: i % 2 === 0 });
  for (const [x, y, z] of [[-0.36, 0.8, 0.1], [0.38, 0.7, -0.2], [-0.32, 0.62, -0.4], [0.3, 0.92, 0.16], [0.22, 0.98, -0.42]]) torso.box(x, y, z, 0.07, 0.07, 0.07, star, { glow: true, ink: 0, rz: 0.78 });
  const head = G().box(0, 0, 0.18, 0.38, 0.32, 0.46, dark, { taper: 0.8 }).box(0, -0.14, 0.4, 0.3, 0.06, 0.2, 0xc79bff, { glow: true, ink: 0 }).cyl(-0.2, 0.26, 0, 0.08, 0, 0.4, 4, edge, { rz: 0.4 }).cyl(0.2, 0.26, 0, 0.08, 0, 0.4, 4, edge, { rz: -0.4 });
  eyes(head, 0.1, 0.08, 0.43, star, 0.1);
  return { torso: { geo: torso }, head: { geo: head, at: [0, 0.82, 0.44] }, ...four(() => G().box(0, -0.22, 0, 0.13, 0.5, 0.15, edge, { taper: 1.4 }).box(0, -0.46, 0.08, 0.16, 0.08, 0.26, 0xc79bff, { glow: true, ink: 0 }), 0.26, 0.5, 0.3, -0.44) };
}

/** Reads what is coming, and then throws it at you. */
function seer(ink: number): Record<string, Part> {
  const p = floater(ink, 0x4a3a8a, 0xfff2b0), G = () => new Geo(ink);
  p.head.geo.cyl(0, 0.82, -0.04, 0.44, 0.02, 1.0, 7, 0x3a2e60, { rx: -0.16 }).cyl(0, 0.38, 0, 0.62, 0.56, 0.07, 9, 0x3a2e60).cyl(0, 0.46, 0, 0.44, 0.42, 0.1, 8, GOLD).box(0, 0.8, 0.26, 0.15, 0.15, 0.05, 0xfff2b0, { glow: true, ink: 0, rz: 0.78 });
  p.torso.geo.box(0, 0.9, -0.24, 0.5, 0.9, 0.06, 0xc79bff, { taper: 0.6, ink: 0.02 });
  for (let i = 0; i < 6; i++) { const a = i * 1.047; p.torso.geo.box(Math.sin(a) * 0.86, 1.1 + Math.sin(a * 2) * 0.12, Math.cos(a) * 0.86, 0.13, 0.13, 0.13, i % 2 ? 0xc79bff : 0xfff2b0, { glow: true, ink: 0, rz: 0.78, ry: a }); }
  p.armR.geo = G().box(0, -0.2, 0.2, 0.08, 1.9, 0.08, 0x8f7fc8).ball(0, 0.86, 0.2, 0.22, 0.22, 0.22, 0xfff2b0, { n: 6, glow: true });
  return p;
}

/** The dark between the stars, wearing a crown it was not given. */
function unlit(ink: number): Record<string, Part> {
  const G = () => new Geo(ink), black = 0x14102a, cloth = 0x2a1f52, star = 0xfff2b0, violet = 0xc79bff;
  const torso = G().box(0, 1.24, 0, 0.8, 0.8, 0.5, black, { taper: 1.25 }).box(0, 0.56, 0, 0.98, 0.9, 0.7, cloth, { taper: 0.6 }).box(0, 0.98, -0.36, 1.3, 1.7, 0.1, cloth, { taper: 0.6 });
  // A ring of dead stars behind the shoulders, and one hollow place where a heart goes.
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; torso.box(Math.sin(a) * 1.15, 1.75 + Math.cos(a) * 1.15, -0.46, 0.2, 0.34, 0.1, i % 3 ? violet : star, { glow: true, rz: -a, ink: 0.02, taper: 0.4 }); }
  torso.box(0, 1.3, 0.3, 0.34, 0.34, 0.06, star, { glow: true, rz: 0.78, ink: 0 }).box(0, 1.3, 0.34, 0.2, 0.2, 0.05, black, { rz: 0.78, ink: 0 });
  for (const [x, y] of [[-0.3, 0.7], [0.24, 0.5], [0.36, 0.9], [-0.18, 0.36]]) torso.box(x, y, 0.36, 0.07, 0.07, 0.04, star, { glow: true, ink: 0, rz: 0.78 });
  const head = G().ball(0, 0.24, 0, 0.3, 0.36, 0.3, black, { n: 7 }); eyes(head, 0.12, 0.26, 0.29, star, 0.12);
  for (const x of [-0.24, -0.12, 0, 0.12, 0.24]) head.cyl(x, 0.74 - Math.abs(x) * 0.7, 0, 0.07, 0, 0.62 - Math.abs(x), 4, violet, { glow: true });
  const arm = (scythe: boolean) => {
    const g = G().box(0, -0.24, 0, 0.26, 0.6, 0.28, cloth, { taper: 1.2 }).box(0, -0.62, 0.04, 0.2, 0.26, 0.2, black);
    if (scythe) { g.box(0, -0.2, 0.24, 0.08, 2.6, 0.08, 0x5a4a8a); for (let i = 0; i < 5; i++) g.box(0, 1.1 - i * i * 0.06, 0.4 + i * 0.26, 0.05, 0.3 - i * 0.04, 0.34, i % 2 ? violet : star, { glow: true, rx: 0.15 + i * 0.22, ink: 0.02 }); }
    else for (const x of [-0.08, 0, 0.08]) g.box(x, -0.84, 0.1, 0.05, 0.26, 0.06, violet, { glow: true, taper: 0.3, ink: 0 });
    return g;
  };
  return { torso: { geo: torso }, head: { geo: head, at: [0, 1.68, 0.04] }, armL: { geo: arm(false), at: [-0.62, 1.5, 0.04] }, armR: { geo: arm(true), at: [0.62, 1.5, 0.04] } };
}

export const horseLook = (slot: number): Looks => ({ key: 'horse' + (slot % CLOAKS.length), make: (ink) => horse(ink, CLOAKS[slot % CLOAKS.length]), size: 1.05 });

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
    case 'hunter': return beast((ink) => person({ shirt: 0x3a3f55, skin: SKIN[1], hair: HAIR[2], hat: 'brim', tool: 'sword', cloak: 0x1f2436 }, ink), 1.08);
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
    case 'stag': return beast((ink) => deer(ink), 1.25);
    case 'lion': return beast(lion, 1.5);
    case 'crab': return beast((ink) => crab(ink), 1.25);
    case 'siren': return beast(siren, 1.15);
    case 'drowned': return beast(drowned, 1.15);
    case 'harpy': return beast((ink) => harpy(ink), 1.15);
    case 'golem': return beast((ink) => golem(ink, 0x7c879c, 0x9ad8ff), 1.5);
    case 'wasp': return beast(wasp, 1.15);
    case 'sentry': return beast((ink) => machine(ink), 1.35);
    case 'voidling': return beast(voidling, 1.2);
    case 'seer': return beast(seer, 1.25);
    case 'titan': return beast((ink) => golem(ink, 0x5a4a8a, 0xff9ad0, true), 1.8);
    case 'hart': return beast((ink) => deer(ink, 0xc07a3a, 0xf2e2b8, 0xffd878, true), 2.7);
    case 'wreckback': return beast((ink) => crab(ink, 0x4f8a9a, 0xe8dcc0, true), 3);
    case 'roc': return beast((ink) => harpy(ink, 0x3f5f90, 0x24304c, 0xe8ecf4, true), 3);
    case 'colossus': return beast((ink) => machine(ink, true), 2.8);
    case 'unlit': return beast(unlit, 2.7);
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
/** The light in what is made from the stuff of each far land. */
const FAR_LIGHT = [0xffd060, 0xffb0b4, 0x9ad8ff, 0xffe0a0, 0xe0c0ff];

/** The weapon in the right hand, and for daggers in the left too. Blades grow with tier. */
function blade(g: Geo, item: Item) {
  // Built around the fist, pointing forward.
  const t = Math.min(8, item.tier), metal = TIER_COLOR[item.tier], shine = SHINE[item.rarity], trim = item.rarity >= 2 ? GOLD : 0x8a7a68, y = 0;
  const gem = (z: number, s = 0.11) => { if (shine) g.box(0, y, z, s, s, s, shine, { glow: true, ink: 0, rz: 0.78 }); };
  /** An edge of light down the best of them. */
  const edge = (z: number, len: number, w = 0.03) => { if (shine && (item.rarity >= 3 || t >= 6)) g.box(0, y + 0.035, z, w, 0.02, len, shine, { glow: true, ink: 0 }); else if (item.tier > 8) g.box(0, y + 0.035, z, w, 0.02, len, FAR_LIGHT[item.tier - 9], { glow: true, ink: 0 }); };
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
  // Tempering shows: five bright flecks, then the same five go blue, then rose.
  for (let i = 0; i < Math.min(5, item.plus); i++) g.box(0, y + 0.07, 0.32 + i * 0.13, 0.05, 0.05, 0.05, [0xfff0b8, 0x6fe0ff, 0xff9ad0][Math.min(2, Math.floor((item.plus - 1 - i) / 5))], { glow: true, ink: 0 });
}

/** Coats from travel clothes up to barrow plate, each heavier to look at than the last. */
function coat(p: Record<string, Part>, item: Item | null, cloak: number) {
  const real = item?.tier ?? 0, t = Math.min(8, real), torso = p.torso.geo, light = real > 8 ? FAR_LIGHT[real - 9] : 0x9ad8ff;
  if (!item || t === 0) return;
  const main = TIER_COLOR[real], trim = item.rarity >= 3 ? GOLD : t >= 6 ? 0xf2f6fa : 0x5a4a40, shine = SHINE[item.rarity];
  torso.box(0, 1.17, 0, 0.72, 0.6, 0.48, t === 1 ? 0x8a6240 : main, { taper: 1.12 }).box(0, 0.86, 0, 0.66, 0.1, 0.5, trim);
  if (t === 1 || t === 6) torso.box(0, 1.5, 0, 0.7, 0.14, 0.52, t === 1 ? 0xd8c8a8 : 0xf2f6fa, { taper: 0.8 });
  if (t === 3) torso.box(0, 1.2, 0.26, 0.08, 0.34, 0.03, 0xb48aff, { glow: true, ink: 0 }).box(0, 1.28, 0.26, 0.26, 0.07, 0.03, 0xb48aff, { glow: true, ink: 0 });
  if (t === 5) for (let row = 0; row < 3; row++) for (const x of [-0.2, 0, 0.2]) torso.box(x + (row % 2) * 0.08 - 0.04, 1.32 - row * 0.15, 0.26, 0.17, 0.14, 0.04, row % 2 ? 0x2f8a7a : 0x6fe0c0, { ink: 0 });
  if (t === 7) torso.box(-0.14, 1.16, 0.27, 0.04, 0.44, 0.02, 0xff7a2a, { glow: true, ink: 0, rz: 0.4 }).box(0.16, 1.22, 0.27, 0.04, 0.3, 0.02, 0xff7a2a, { glow: true, ink: 0, rz: -0.5 });
  if (t >= 8 || shine) torso.box(0, 1.26, 0.27, 0.15, 0.15, 0.04, shine || light, { glow: true, ink: 0, rz: 0.78 });
  // Plate from beyond the passes has its own land's light in the seams.
  if (real > 8) for (const s of [-1, 1]) torso.box(s * 0.25, 1.14, 0.262, 0.04, 0.42, 0.02, light, { glow: true, ink: 0, rz: s * 0.2 }).box(s * 0.25, 1.1, -0.262, 0.04, 0.5, 0.02, light, { glow: true, ink: 0 });
  // Shoulders, then skirts of plate.
  if (t >= 2) {
    const s = 0.24 + t * 0.022;
    for (const side of [-1, 1]) {
      const g = side < 0 ? p.armL.geo : p.armR.geo;
      g.box(side * 0.03, 0.03, 0, s + 0.06, 0.2 + t * 0.008, s + 0.14, main, { taper: 0.6 });
      if (t >= 6 || item.unique) g.box(side * 0.16, 0.2, 0, 0.1, 0.24 + (item.unique ? 0.16 : 0), 0.1, item.unique ? (item.unique === 'drake' ? 0x7a2a26 : 0x9a7aff) : trim, { rz: -side * 0.6, taper: 0.15 });
      if (t >= 4) g.box(0, -0.4, 0, 0.23, 0.18, 0.25, main);
      (side < 0 ? p.legL.geo : p.legR.geo).box(0, -0.6, 0.06, 0.29, 0.2, 0.42, main, { taper: 0.8 });
    }
  }
  if (t >= 4) torso.box(-0.2, 0.68, 0.2, 0.22, 0.28, 0.08, main, { taper: 1.2 }).box(0.2, 0.68, 0.2, 0.22, 0.28, 0.08, main, { taper: 1.2 });
  // Seen from behind, which is mostly how you see yourself.
  torso.box(0, 1.4, -0.25, 0.56, 0.1, 0.04, trim);
  if (shine || t >= 3) torso.box(0, 1.28, -0.26, 0.14, 0.14, 0.03, shine || (t === 7 ? 0xff7a2a : light), { glow: true, ink: 0, rz: 0.78 });
  // A finer cloak, with a hem.
  if (t >= 5) torso.box(0, 0.5, -0.33, 0.7, 0.08, 0.1, trim);
  void cloak;
}

function helmet(head: Geo, item: Item | null, shirt: number) {
  if (!item) return;
  const t = Math.min(8, item.tier), main = TIER_COLOR[item.tier], shine = SHINE[item.rarity];
  const slit = (c: number) => head.box(0, 0.29, 0.245, 0.34, 0.07, 0.03, c, { glow: true, ink: 0 });
  if (item.unique === 'hart') {
    head.box(0, 0.48, 0, 0.54, 0.14, 0.52, 0xc07a3a, { taper: 0.9 }).box(0, 0.5, 0.27, 0.12, 0.12, 0.04, 0xffd060, { glow: true, ink: 0, rz: 0.78 });
    for (const s of [-1, 1]) head.box(s * 0.32, 0.78, -0.06, 0.07, 0.5, 0.07, 0xf0dcb0, { rz: -s * 0.6, taper: 0.6 }).box(s * 0.52, 1.02, -0.06, 0.06, 0.36, 0.06, 0xf0dcb0, { rz: s * 0.2, taper: 0.3 }).box(s * 0.36, 0.96, 0.06, 0.05, 0.3, 0.05, 0xf0dcb0, { rx: 0.7, taper: 0.3 });
    return;
  }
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
    if (item.tier === 8) for (const x of [-0.18, 0, 0.18]) head.box(x, 0.72, 0, 0.09, 0.24, 0.09, 0x9ad8ff, { glow: true, taper: 0.2 });
    // Leaves, a fin, wings, a cog and a star: one crest for each far land.
    if (item.tier === 9) for (const s of [-1, 1]) head.box(s * 0.26, 0.66, 0, 0.1, 0.34, 0.2, 0xd0582a, { rz: -s * 0.5, taper: 0.3 }).box(s * 0.12, 0.74, 0, 0.08, 0.26, 0.16, 0xffd060, { rz: -s * 0.2, taper: 0.3, glow: true });
    if (item.tier === 10) head.box(0, 0.74, -0.06, 0.06, 0.36, 0.56, 0xffb0b4, { taper: 0.4, glow: true }).box(-0.29, 0.42, -0.04, 0.05, 0.26, 0.3, 0xffb0b4, { rz: 0.3, taper: 0.5 }).box(0.29, 0.42, -0.04, 0.05, 0.26, 0.3, 0xffb0b4, { rz: -0.3, taper: 0.5 });
    if (item.tier === 11) for (const s of [-1, 1]) head.box(s * 0.34, 0.58, -0.08, 0.05, 0.4, 0.26, 0xe8f4ff, { rz: -s * 0.35, rx: -0.4, taper: 0.4 }).box(s * 0.31, 0.44, -0.02, 0.04, 0.2, 0.2, 0x9ad8ff, { rz: -s * 0.3, glow: true });
    if (item.tier === 12) head.cyl(0, 0.76, -0.02, 0.2, 0.2, 0.08, 8, 0xc08a44, { rx: 1.57 }).cyl(0, 0.76, -0.02, 0.08, 0.08, 0.1, 6, 0xffe0a0, { rx: 1.57, glow: true });
    if (item.tier === 13) { head.box(0, 0.82, 0, 0.18, 0.18, 0.18, 0xfff2b0, { glow: true, rz: 0.78, rx: 0.6 }); for (const s of [-1, 1]) head.box(s * 0.2, 0.68, 0, 0.08, 0.26, 0.08, 0xe0c0ff, { glow: true, rz: -s * 0.4, taper: 0.2 }); }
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
