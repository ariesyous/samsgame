/** Our own cast, assembled from simple shapes. Every model faces +z with its feet at y = 0. */
import '@babylonjs/core/Meshes/instancedMesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Actor, Job } from '../sim/types';
import { Geo } from './geo';
import type { Materials } from './materials';

export interface Rig { root: TransformNode; body: TransformNode; parts: Record<string, AbstractMesh>; dispose(): void }
type Part = { geo: Geo; at?: [number, number, number] };

const SKIN = [0xe8b48a, 0xd99a6c, 0xa9704a, 0x7d4f35];
const HAIR = [0x3a2a22, 0x8a5a2a, 0xc9a24a, 0x2b2440, 0xa0a4ab, 0x8c3a2a];
const SHIRT: Record<Job, number> = { farmer: 0x7d9a45, woodcutter: 0xa8563a, guard: 0x4a6a9a, trader: 0xb08a2e, healer: 0xe4ddc8, smith: 0x5a5560 };
export const CLOAKS = [0xd9483b, 0x2f8fd0, 0x3fae66, 0xc25bc0];
const CREAM = 0xf7ecd2, STEEL = 0xaab4c4, WOOD = 0x8a5a36, COAL = 0x34323c, GOLD = 0xf6bf26;

interface Look { shirt: number; skin: number; hair: number; trousers?: number; hat?: 'helm' | 'hood' | 'brim' | 'none'; tool?: 'sword' | 'axe' | 'hoe' | 'hammer' | 'staff' | 'bag' | 'club' | 'bow' | 'none'; cloak?: number; size?: number }

function person(o: Look, ink: number): Record<string, Part> {
  const G = () => new Geo(ink);
  const s = o.size ?? 1, b = (g: Geo, x: number, y: number, z: number, w: number, h: number, d: number, c: number, more = {}) => g.box(x * s, y * s, z * s, w * s, h * s, d * s, c, more);
  const torso = G(); b(torso, 0, 1.15, 0, 0.66, 0.7, 0.42, o.shirt, { taper: 1.12 }); b(torso, 0, 0.82, 0, 0.62, 0.14, 0.44, COAL);
  if (o.cloak !== undefined) b(torso, 0, 1.02, -0.29, 0.72, 1.0, 0.1, o.cloak, { taper: 0.72 });
  const head = G(); b(head, 0, 0.24, 0, 0.44, 0.46, 0.42, o.skin); b(head, -0.11, 0.28, 0.215, 0.07, 0.07, 0.02, COAL, { ink: 0 }); b(head, 0.11, 0.28, 0.215, 0.07, 0.07, 0.02, COAL, { ink: 0 });
  if (o.hat === 'helm') { b(head, 0, 0.47, 0, 0.52, 0.2, 0.5, STEEL, { taper: 0.6 }); b(head, 0, 0.3, 0.23, 0.08, 0.2, 0.04, STEEL); }
  else if (o.hat === 'hood') { b(head, 0, 0.46, -0.03, 0.54, 0.2, 0.52, o.shirt, { taper: 0.7 }); b(head, 0, 0.22, -0.23, 0.54, 0.46, 0.1, o.shirt); }
  else if (o.hat === 'brim') { b(head, 0, 0.47, 0, 0.78, 0.07, 0.76, 0xd8b45a); b(head, 0, 0.58, 0, 0.42, 0.18, 0.4, 0xd8b45a, { taper: 0.7 }); }
  else { b(head, 0, 0.48, -0.02, 0.5, 0.14, 0.48, o.hair); b(head, 0, 0.3, -0.23, 0.48, 0.34, 0.08, o.hair); }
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
  switch (a.kind) {
    case 'wolf': return { key: 'wolf', make: (ink) => wolf(ink) };
    case 'dire': return { key: 'dire', make: (ink) => wolf(ink, 0x2e2c3a, 0x1c1a26, 0xff5a3a), size: 1.3 };
    case 'greyjaw': return { key: 'greyjaw', make: (ink) => wolf(ink, 0x9a9eae, 0x50536a, 0xff3a2a), size: 2 };
    case 'bandit': return { key: 'bandit', make: bandit('hood', 'club') };
    case 'archer': return { key: 'archer', make: bandit('hood', 'bow', 0x4a5a3a) };
    case 'chief': return { key: 'chief', make: (ink) => person({ shirt: 0x3a2a40, skin: SKIN[2], hair: HAIR[5], hat: 'helm', tool: 'axe', cloak: 0x8c2a30 }, ink), size: 1.75 };
    case 'hollow': return { key: 'hollow', make: (ink) => hollow(ink, false) };
    case 'king': return { key: 'king', make: (ink) => hollow(ink, true), size: 2.2 };
  }
  const h = hash(a.id + a.name), job = a.job!, turned = a.side === 'bandit';
  const skin = SKIN[h % SKIN.length], hair = HAIR[(h >> 3) % HAIR.length];
  const tools: Record<Job, Look['tool']> = { farmer: 'hoe', woodcutter: 'axe', guard: 'sword', trader: 'bag', healer: 'staff', smith: 'hammer' };
  const hats: Partial<Record<Job, Look['hat']>> = { guard: 'helm', farmer: 'brim', healer: 'hood' };
  return { key: `${job}.${h % 24}.${turned}`, make: (ink) => person({ shirt: turned ? 0x6a3a44 : SHIRT[job], skin, hair, tool: tools[job], hat: turned ? 'hood' : hats[job], cloak: a.ai ? (turned ? 0x8c2a30 : 0x6a48c8) : undefined }, ink) };
}

export const heroLook = (slot: number) => ({ key: 'hero' + slot, make: (ink: number) => person({ shirt: CLOAKS[slot % CLOAKS.length], skin: SKIN[slot % 3], hair: HAIR[slot % 4], tool: 'sword', cloak: CLOAKS[slot % CLOAKS.length], trousers: CREAM }, ink) });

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
      i.parent = body; i.isPickable = false;
      if (part.at) i.position.set(...part.at);
      parts[name] = i;
    }
    return { root, body, parts, dispose: () => root.dispose(false, false) };
  }
}
