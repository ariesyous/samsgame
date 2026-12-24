/** A carried weapon must not cut into the hero carrying it, whatever is worn and at every point of a stride. */
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { describe, expect, it, vi } from 'vitest';
import { TOP_TIER } from '../src/sim/items';
import { Geo } from '../src/render/geo';
import { grip, heroLook } from '../src/render/models';
import { type Item, type Player, WEAPON_TYPES, type WeaponType } from '../src/sim/types';

type V = [number, number, number];
/** Every solid shape a model is built from, noted as it is made. */
const shapes = new Map<Geo, { verts: V[]; faces: number[][] }[]>();
const convex = Geo.prototype.convex;
vi.spyOn(Geo.prototype, 'convex').mockImplementation(function (this: Geo, verts, faces, at, color, o = {}) {
  const { rx = 0, ry = 0, rz = 0 } = o, turned = Matrix.RotationZ(rz).multiply(Matrix.RotationX(rx)).multiply(Matrix.RotationY(ry));
  const placed = verts.map((v) => Vector3.TransformCoordinates(Vector3.FromArray(v), turned).add(Vector3.FromArray(at)).asArray() as V);
  if (!shapes.has(this)) shapes.set(this, []);
  shapes.get(this)!.push({ verts: placed, faces });
  return convex.call(this, verts, faces, at, color, o);
});

const item = (slot: Item['slot'], tier: number, type?: WeaponType): Item => ({ id: 1, slot, type, tier, rarity: 4, plus: 5, affix: [] });
/** As a mesh sits on its parent: turned, then moved. */
const place = (turn: V, at: V) => Matrix.RotationYawPitchRoll(turn[1], turn[0], turn[2]).multiply(Matrix.Translation(...at));
/** Points spread all through a box, from its eight corners. */
function fill(verts: V[]) {
  const c = verts.map((v) => Vector3.FromArray(v)), out: Vector3[] = [], lerp = Vector3.Lerp;
  const n = 6;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) for (let k = 0; k <= n * 3; k++) {
    const u = i / n, v = j / n, w = k / (n * 3);
    const low = lerp(lerp(c[0], c[1], u), lerp(c[3], c[2], u), v), high = lerp(lerp(c[4], c[5], u), lerp(c[7], c[6], u), v);
    out.push(lerp(low, high, w));
  }
  return out;
}
/** Is the point inside the shape, by more than a hair? */
function inside(p: Vector3, verts: Vector3[], faces: number[][]) {
  const mid = verts.reduce((m, v) => m.add(v.scale(1 / verts.length)), Vector3.Zero());
  return faces.every((f) => {
    let n = Vector3.Cross(verts[f[1]].subtract(verts[f[0]]), verts[f[2]].subtract(verts[f[0]])).normalize();
    if (Vector3.Dot(n, verts[f[0]].subtract(mid)) < 0) n = n.negate();
    return Vector3.Dot(p.subtract(verts[f[0]]), n) < -0.01;
  });
}

/** Which parts of the hero the carried weapon passes into. */
function cuts(type: WeaponType, tier: number) {
  shapes.clear();
  const gear = { weapon: item('weapon', tier, type), helm: item('helm', tier), armour: item('armour', tier), charm: null };
  const parts = heroLook({ slot: 0, gear } as Player).make(0.035);
  const hit = new Set<string>();
  for (const [side, holder, name] of [[1, 'armR', 'weapon'], [-1, 'armL', 'weaponL']] as const) {
    if (!parts[name]) continue;
    for (const stride of [-0.85, -0.4, 0, 0.4, 0.85]) {
      const swing: Record<string, number> = { armL: -stride * 0.8, armR: stride * 0.8, legL: stride, legR: -stride };
      const splay: Record<string, number> = { armR: grip(1, true, stride).splay, armL: parts.weaponL ? grip(-1, true, stride).splay : 0 };
      const pose = Object.fromEntries(Object.entries(parts).filter(([, p]) => !p.on).map(([n, p]) => [n, place([swing[n] ?? 0, 0, splay[n] ?? 0], p.at ?? [0, 0, 0])]));
      const held = grip(side, true, stride), onBody = place(held.turn, held.at).multiply(pose[holder]);
      const points = shapes.get(parts[name].geo)!.flatMap((s) => fill(s.verts)).map((p) => Vector3.TransformCoordinates(p, onBody));
      for (const [part, m] of Object.entries(pose)) {
        // The sleeve and fist are meant to be wrapped round it. Anything worn over them is not.
        shapes.get(parts[part].geo)!.slice(part === holder ? 2 : 0).forEach((s, i) => {
          const verts = s.verts.map((v) => Vector3.TransformCoordinates(Vector3.FromArray(v), m));
          // Only points within the shape's bounds need the slower test.
          const low = verts.reduce((m, v) => Vector3.Minimize(m, v), verts[0]), high = verts.reduce((m, v) => Vector3.Maximize(m, v), verts[0]);
          const near = (p: Vector3) => p.x > low.x && p.x < high.x && p.y > low.y && p.y < high.y && p.z > low.z && p.z < high.z;
          if (points.some((p) => near(p) && inside(p, verts, s.faces))) hit.add(`${name} into ${part}${part === holder ? ' plate' : ''} #${i}`);
        });
      }
    }
  }
  return [...hit];
}

describe('carrying a weapon', () => {
  for (const type of WEAPON_TYPES) {
    it(`keeps the ${type} clear of the body at every tier`, () => {
      for (let tier = 0; tier <= TOP_TIER; tier++) expect(cuts(type, tier), `tier ${tier}`).toEqual([]);
    }, 30_000);
  }
});
