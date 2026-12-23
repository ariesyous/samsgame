/** The things on the land that change: materials to gather, works you raise, danger underfoot and the way ahead. */
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { GameMap } from '../sim/gen';
import { chestShut, towerSpot } from '../sim/rpg';
import { waystones } from '../sim/world';
import { type Node, type Player, type Point, type World, type Zone } from '../sim/types';
import { Geo } from './geo';
import { flat, type Materials } from './materials';

const disc = (scene: Scene, name: string) => new Geo(0).poly(Array.from({ length: 24 }, (_, i): [number, number] => [Math.sin((i / 24) * Math.PI * 2), Math.cos((i / 24) * Math.PI * 2)]), 0).build(name, scene);

export class Props {
  private kinds: Record<Node['kind'], Mesh>;
  private nodes = new Map<number, AbstractMesh>(); private shakes = new Map<number, number>();
  private warn: Mesh; private fill: Mesh; private arrow: Mesh; private way: Mesh;
  private rings: AbstractMesh[] = []; private cores: AbstractMesh[] = []; private arrows: AbstractMesh[] = []; private balls: AbstractMesh[] = [];
  private chest: Mesh; private opened: Mesh; private ball: Mesh;
  private chests: { shut: AbstractMesh; open: AbstractMesh }[] = [];
  private stones: { key: string; mesh: Mesh | null; lit: boolean; x: number; z: number }[] = [];
  private fixed: Mesh | null = null; private works: Mesh | null = null; private built = '';
  private map: GameMap | null = null; private world: World | null = null;
  private ink: number;

  constructor(private scene: Scene, private mats: Materials, high: boolean) {
    const ink = (this.ink = high ? 0.045 : 0);
    const make = (name: string, g: Geo) => { const m = g.build(name, scene); m.material = mats.solid; m.isVisible = false; return m; };
    const wood = 0x8a5a36, cut = 0xe0b878, rock = 0x9a96a0;
    this.kinds = {
      wood: make('n.wood', new Geo(ink).cyl(0, 0.32, 0, 0.32, 0.32, 1.7, 7, wood, { rz: Math.PI / 2 }).cyl(0.86, 0.32, 0, 0.27, 0.27, 0.06, 7, cut, { rz: Math.PI / 2, ink: 0 }).cyl(-0.3, 0.75, 0.1, 0.2, 0.2, 1.1, 6, wood, { rz: Math.PI / 2, ry: 0.5 }).cyl(0.5, 0.2, -0.55, 0.28, 0.24, 0.4, 6, wood)),
      stone: make('n.stone', new Geo(ink).ball(0, 0.4, 0, 0.62, 0.55, 0.55, 0xc4c2cc, { n: 6 }).ball(0.55, 0.24, 0.3, 0.34, 0.3, 0.32, rock, { n: 6 }).ball(-0.45, 0.2, 0.35, 0.28, 0.25, 0.28, rock, { n: 6 })),
      iron: make('n.iron', new Geo(ink).ball(0, 0.45, 0, 0.6, 0.62, 0.55, 0x55525e, { n: 6 }).box(0.25, 0.75, 0.3, 0.22, 0.22, 0.22, 0xe8803a, { ry: 0.6, rx: 0.5 }).box(-0.34, 0.5, 0.36, 0.2, 0.2, 0.2, 0xff9a4a, { rz: 0.7 }).box(0.42, 0.35, -0.2, 0.2, 0.2, 0.2, 0xe8803a, { ry: 0.9 })),
      herb: make('n.herb', new Geo(ink).box(0, 0.22, 0, 0.5, 0.44, 0.5, 0x4fae52, { taper: 0.4 }).box(0.3, 0.16, 0.18, 0.3, 0.32, 0.3, 0x6fcc62, { taper: 0.3, ry: 0.7 }).box(0, 0.52, 0, 0.18, 0.16, 0.18, 0xffffff, { glow: true }).box(0.3, 0.38, 0.18, 0.12, 0.12, 0.12, 0xfff0b8, { glow: true }).box(-0.26, 0.34, -0.14, 0.12, 0.12, 0.12, 0xffffff, { glow: true })),
      silk: make('n.silk', new Geo(ink).ball(0, 0.55, 0, 0.42, 0.58, 0.42, 0xeef0f4, { n: 7 }).box(0, 1.14, 0, 0.05, 0.6, 0.05, 0xeef0f4, { ink: 0 }).box(0.36, 0.3, 0.1, 0.8, 0.04, 0.04, 0xeef0f4, { rz: -0.6, ink: 0 }).box(-0.34, 0.3, -0.1, 0.8, 0.04, 0.04, 0xeef0f4, { rz: 0.6, ink: 0 }).box(0, 0.66, 0.42, 0.12, 0.12, 0.04, 0xd8f07a, { glow: true, ink: 0 })),
      scale: make('n.scale', new Geo(ink).ball(0, 0.16, 0, 0.7, 0.2, 0.6, 0x4a5a40, { n: 7 }).box(-0.2, 0.42, 0, 0.42, 0.5, 0.1, 0x46c0a8, { rz: 0.4, taper: 0.4 }).box(0.24, 0.38, 0.14, 0.36, 0.42, 0.1, 0x6fe0c0, { rz: -0.5, ry: 0.6, taper: 0.4, glow: true }).box(0.04, 0.34, -0.28, 0.32, 0.38, 0.1, 0x2f8a7a, { ry: -0.5, taper: 0.4 })),
      frost: make('n.frost', new Geo(ink).cyl(0, 0.68, 0, 0.3, 0, 1.36, 6, 0xbfe9ff, { glow: true }).cyl(0.36, 0.38, 0.12, 0.18, 0, 0.78, 6, 0x9fd8ff, { glow: true, rz: -0.4 }).cyl(-0.32, 0.32, -0.12, 0.17, 0, 0.66, 6, 0xdff4ff, { glow: true, rz: 0.45 }).ball(0, 0.08, 0, 0.66, 0.18, 0.6, 0xe8eef6, { n: 6 })),
      obsidian: make('n.obsidian', new Geo(ink).box(0, 0.5, 0, 0.5, 1.0, 0.44, 0x2a2038, { taper: 0.25, rz: 0.12 }).box(0.4, 0.3, 0.16, 0.3, 0.62, 0.3, 0x3a2a50, { taper: 0.25, rz: -0.4 }).box(-0.36, 0.28, -0.14, 0.28, 0.56, 0.28, 0x1c1628, { taper: 0.25, rz: 0.5 }).box(0.02, 0.62, 0.24, 0.06, 0.34, 0.03, 0xd88aff, { glow: true, ink: 0 }).box(0, 0.06, 0, 0.9, 0.08, 0.8, 0xff7a2a, { glow: true, ink: 0 })),
      bone: make('n.bone', new Geo(ink).ball(0, 0.16, 0, 0.68, 0.18, 0.62, 0x5f6a62, { n: 7 }).box(-0.1, 0.44, 0, 1.1, 0.14, 0.14, 0xeadfb8, { rz: 0.35 }).box(0.12, 0.36, 0.2, 0.9, 0.12, 0.12, 0xeadfb8, { rz: -0.25, ry: 0.9 }).ball(0.3, 0.52, -0.2, 0.26, 0.24, 0.28, 0xf2ead0, { n: 6 }).box(0.24, 0.54, 0.05, 0.07, 0.07, 0.03, 0x8affd0, { glow: true, ink: 0 }).box(0.4, 0.54, 0.05, 0.07, 0.07, 0.03, 0x8affd0, { glow: true, ink: 0 })),
      shard: make('n.shard', new Geo(ink).cyl(0, 0.55, 0, 0.26, 0, 1.1, 5, 0xb48aff, { glow: true }).cyl(0.34, 0.3, 0.1, 0.16, 0, 0.66, 5, 0x8a6ae0, { glow: true, rz: -0.4 }).cyl(-0.3, 0.26, -0.1, 0.15, 0, 0.55, 5, 0x9a7aff, { glow: true, rz: 0.45 }).ball(0, 0.08, 0, 0.55, 0.14, 0.5, 0x4a4658, { n: 6 })),
    };
    this.warn = disc(scene, 'warn'); this.warn.material = flat(scene, 0.95, 0.15, 0.1, 0.3); this.warn.isVisible = false;
    this.fill = disc(scene, 'fill'); this.fill.material = flat(scene, 1, 0.3, 0.15, 0.42); this.fill.isVisible = false;
    const lid = 0x9a6a3a, band = 0xf6bf26;
    this.chest = make('chest', new Geo(ink).box(0, 0.3, 0, 1.0, 0.6, 0.66, wood).box(0, 0.72, 0, 1.04, 0.3, 0.7, lid, { taper: 0.78 }).box(-0.34, 0.45, 0, 0.1, 0.72, 0.72, band).box(0.34, 0.45, 0, 0.1, 0.72, 0.72, band).box(0, 0.52, 0.36, 0.18, 0.22, 0.08, band, { glow: true }).box(0, 1.5, 0, 0.14, 0.14, 0.14, 0xfff0b8, { glow: true, ink: 0, rz: 0.78 }));
    this.opened = make('chest.open', new Geo(ink).box(0, 0.3, 0, 1.0, 0.6, 0.66, wood).box(0, 0.86, -0.5, 1.04, 0.62, 0.14, lid, { rx: -0.35 }).box(0, 0.6, 0, 0.82, 0.03, 0.48, 0x2a1c18, { ink: 0 }));
    this.ball = make('fireball', new Geo(0).ball(0, 0, 0, 0.32, 0.32, 0.32, 0xff8a3a, { n: 7, glow: true }).box(0, 0, 0, 0.42, 0.42, 0.42, 0xffd34d, { glow: true, ry: 0.8, rz: 0.8 }));
    this.arrow = make('arrow', new Geo(0.03).box(0, 0, 0, 0.07, 0.07, 0.9, wood).box(0, 0, 0.52, 0.16, 0.16, 0.18, 0xe8ecf4, { taper: 0.2, glow: true }).box(0, 0, -0.46, 0.22, 0.04, 0.2, 0xd9483b));
    this.way = new Geo(0).poly([[0, 0.75], [0.55, -0.15], [0.22, -0.15], [0, 0.2], [-0.22, -0.15], [-0.55, -0.15]], 0).build('way', scene);
    this.way.material = flat(scene, 0.99, 0.78, 0.12, 0.92); this.way.isVisible = false;
  }

  load(map: GameMap) {
    this.map = map;
    this.reset();
    // The anvil by the smithy and the bell by the hearth.
    const s = map.places.smithy, coal = 0x3c3c46, beam = 0x6a4630;
    const g = new Geo(this.ink)
      .box(s.x, 0.3, s.z, 0.5, 0.6, 0.5, beam).box(s.x, 0.72, s.z, 1.15, 0.26, 0.46, coal).box(s.x + 0.66, 0.74, s.z, 0.36, 0.16, 0.26, coal, { taper: 0.5 }).box(s.x - 0.2, 0.92, s.z + 0.05, 0.12, 0.12, 0.42, 0xff8a3a, { glow: true })
      .box(-2.4, 1.3, -0.6, 0.2, 2.6, 0.2, beam).box(-2.4, 1.3, 0.6, 0.2, 2.6, 0.2, beam).box(-2.4, 2.65, 0, 0.24, 0.2, 1.6, beam).cyl(-2.4, 2.15, 0, 0.42, 0.2, 0.62, 8, 0xd8a838).ball(-2.4, 1.78, 0, 0.11, 0.11, 0.11, coal, { n: 6 });
    this.fixed = g.build('fixed', this.scene); this.fixed.material = this.mats.land; this.fixed.alwaysSelectAsActiveMesh = true;
    this.chests = map.chests.map((c, i) => {
      const shut = this.chest.createInstance('chest' + i), open = this.opened.createInstance('open' + i);
      for (const m of [shut, open]) { m.position.set(c.x, 0, c.z); m.rotation.y = Math.atan2(-c.x, -c.z); }
      return { shut, open };
    });
    // The hearth's stone stands a little to one side, out from under your feet.
    this.stones = waystones(map).map((s) => ({ key: s.key, mesh: null, lit: false, x: s.key === 'hearth' ? 5.6 : s.x, z: s.key === 'hearth' ? 5.6 : s.z }));
  }

  /** A waystone, dark until someone wakes it. */
  private stone(x: number, z: number, lit: boolean) {
    const g = new Geo(this.ink), rock = 0x8c8a9c, light = lit ? 0x4fe0ff : 0x55586a;
    g.cyl(x, 0.14, z, 1.1, 0.96, 0.28, 8, 0x6a6878).box(x, 1.35, z, 0.72, 2.3, 0.5, rock, { taper: 0.6, ry: 0.5 }).box(x, 2.82, z, 0.34, 0.34, 0.34, light, { glow: lit, rz: 0.78, ry: 0.5 });
    g.box(x + 0.14, 1.5, z + 0.27, 0.1, 0.8, 0.02, light, { glow: lit, ink: 0, ry: 0.5 }).box(x + 0.14, 1.76, z + 0.27, 0.3, 0.09, 0.02, light, { glow: lit, ink: 0, ry: 0.5 });
    const mesh = g.build('way', this.scene); mesh.material = this.mats.land;
    return mesh;
  }

  reset() {
    for (const m of this.nodes.values()) m.dispose(); this.nodes.clear(); this.shakes.clear();
    for (const list of [this.rings, this.cores, this.arrows, this.balls]) { for (const m of list) m.dispose(); list.length = 0; }
    for (const c of this.chests) { c.shut.dispose(); c.open.dispose(); } this.chests = [];
    for (const s of this.stones) s.mesh?.dispose(); this.stones = [];
    this.works?.dispose(); this.works = null; this.built = '';
    this.fixed?.dispose(); this.fixed = null;
    this.way.isVisible = false;
  }

  shake(x: number, z: number) {
    const n = this.world?.nodes.find((o) => Math.abs(o.x - x) < 0.1 && Math.abs(o.z - z) < 0.1);
    if (n) this.shakes.set(n.id, 0.22);
  }

  private raise(built: string[]) {
    const now = [...built].sort().join();
    if (now === this.built || !this.map) return;
    this.built = now;
    this.works?.dispose(); this.works = null;
    if (!built.length) return;
    const m = this.map, g = new Geo(this.ink), wood = 0x8a5a36, beam = 0x6a4630;
    const roads = [m.places.farm, m.places.forest, m.places.quarry, m.places.ruins, m.river.near].map((p) => Math.atan2(p.x, p.z));
    const open = (a: number, gap: number) => roads.some((r) => Math.abs(Math.atan2(Math.sin(a - r), Math.cos(a - r))) < gap);
    if (built.includes('palisade')) for (let i = 0; i < 150; i++) {
      const a = (i / 150) * Math.PI * 2;
      if (!open(a, 0.11)) g.cyl(Math.sin(a) * 29.5, 0.75, Math.cos(a) * 29.5, 0.24, 0.2, 1.5, 5, wood).cyl(Math.sin(a) * 29.5, 1.72, Math.cos(a) * 29.5, 0.2, 0, 0.45, 5, 0xc89a62);
    }
    if (built.includes('granary')) {
      const f = m.places.farm, x = f.x * 0.6 + f.z * 0.2, z = f.z * 0.6 - f.x * 0.2;
      for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + ox * 1.1, 0.4, z + oz * 1.1, 0.3, 0.8, 0.3, beam);
      g.box(x, 1.65, z, 2.9, 1.7, 2.9, 0xc8a060).box(x, 3.1, z, 3.5, 1.3, 3.5, 0xd8b84a, { taper: 0.12 });
    }
    if (built.includes('tower')) {
      const t = towerSpot({ seed: this.world!.seed } as World);
      for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(t.x + ox * 0.8, 2.1, t.z + oz * 0.8, 0.24, 4.2, 0.24, beam);
      g.box(t.x, 4.25, t.z, 2.4, 0.22, 2.4, wood).box(t.x, 4.75, t.z + 1.1, 2.4, 0.7, 0.18, wood).box(t.x, 4.75, t.z - 1.1, 2.4, 0.7, 0.18, wood).box(t.x + 1.1, 4.75, t.z, 0.18, 0.7, 2.4, wood).box(t.x - 1.1, 4.75, t.z, 0.18, 0.7, 2.4, wood).box(t.x, 6.3, t.z, 2.9, 1.1, 2.9, 0xb0503c, { taper: 0.1 }).box(t.x, 4.8, t.z, 0.5, 0.9, 0.4, 0x4a6a9a).box(t.x, 5.45, t.z, 0.4, 0.4, 0.4, 0xe8b48a);
    }
    if (built.includes('yard')) {
      const a = roads[0] + Math.PI;
      for (let i = -1; i <= 1; i++) {
        const x = Math.sin(a + i * 0.3) * 8.5, z = Math.cos(a + i * 0.3) * 8.5;
        g.box(x, 0.75, z, 0.18, 1.5, 0.18, beam).box(x, 1.15, z, 1.0, 0.16, 0.16, beam).box(x, 1.05, z, 0.5, 0.65, 0.34, 0xd8b84a).box(x, 1.65, z, 0.34, 0.34, 0.34, 0xc8a060);
      }
    }
    if (built.includes('brazier')) for (const r of roads) for (const side of [-0.15, 0.15]) {
      const x = Math.sin(r + side) * 31, z = Math.cos(r + side) * 31;
      g.box(x, 0.6, z, 0.24, 1.2, 0.24, 0x55555f).cyl(x, 1.3, z, 0.25, 0.45, 0.3, 6, 0x55555f).box(x, 1.75, z, 0.4, 0.7, 0.4, 0xb48aff, { taper: 0.1, glow: true, ink: 0 });
    }
    // The later works stand inside the palisade, each between two roads.
    const spot = (i: number, r: number) => { const a = roads[0] + 0.62 + i * 1.256; return { x: Math.sin(a) * r, z: Math.cos(a) * r }; };
    if (built.includes('market')) {
      const p = spot(0, 18);
      for (const [ox, oz] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) g.box(p.x + ox, 1.0, p.z + oz, 0.14, 2.0, 0.14, beam);
      g.box(p.x, 0.75, p.z, 2.5, 0.3, 1.4, wood);
      for (let i = 0; i < 6; i++) g.box(p.x - 1.15 + i * 0.46, 2.2, p.z, 0.46, 0.22, 2.0, i % 2 ? 0xf6f1e4 : 0xd9483b, { ink: 0 });
      for (let i = 0; i < 4; i++) g.ball(p.x - 0.75 + i * 0.5, 1.05, p.z, 0.18, 0.18, 0.18, [0xf6bf26, 0xd9483b, 0x7fbf7a, 0xb48aff][i], { n: 6 });
    }
    if (built.includes('infirmary')) {
      const p = spot(1, 18.5);
      g.box(p.x, 0.9, p.z, 2.8, 1.8, 2.2, 0xf2ead8).box(p.x, 2.2, p.z, 3.3, 0.9, 2.7, 0x3fae66, { taper: 0.3 }).box(p.x, 3.1, p.z, 0.22, 0.8, 0.14, 0x8affd0, { glow: true }).box(p.x, 3.15, p.z, 0.64, 0.22, 0.14, 0x8affd0, { glow: true });
    }
    if (built.includes('greathearth')) {
      // The hearth grows a ring of stone and four tall flames.
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4, x = Math.sin(a) * 2.3, z = Math.cos(a) * 2.3; g.box(x, 0.6, z, 0.6, 1.2, 0.6, 0x8c8f98, { taper: 0.7 }).box(x, 1.6, z, 0.44, 0.8, 0.44, 0xff8a3a, { taper: 0.1, glow: true, ink: 0 }).box(x, 1.5, z, 0.26, 0.52, 0.26, 0xffd34d, { taper: 0.1, glow: true, ink: 0, ry: 0.8 }); }
    }
    if (built.includes('beacon')) {
      const p = spot(2, 20);
      g.cyl(p.x, 3, p.z, 1.3, 0.8, 6, 7, 0x8c8a9c).cyl(p.x, 6.2, p.z, 1.3, 1.3, 0.5, 7, 0x55525e).box(p.x, 7.3, p.z, 1.0, 1.8, 1.0, 0xffb03a, { taper: 0.1, glow: true, ink: 0 }).box(p.x, 7.0, p.z, 0.62, 1.2, 0.62, 0xffe07a, { taper: 0.1, glow: true, ink: 0, ry: 0.8 });
    }
    this.works = g.build('works', this.scene); this.works.material = this.mats.land; this.works.alwaysSelectAsActiveMesh = true;
  }

  private pool(list: AbstractMesh[], src: Mesh, n: number) {
    while (list.length < n) list.push(src.createInstance(src.name + list.length));
    for (let i = 0; i < list.length; i++) list[i].setEnabled(i < n);
    return list;
  }

  update(w: World, me: Player | null, goal: Point | null, open: (w: World, n: Node) => boolean, time: number, dt: number) {
    this.world = w;
    for (const n of w.nodes) {
      let mesh = this.nodes.get(n.id);
      if (!mesh) { mesh = this.kinds[n.kind].createInstance('n' + n.id); mesh.position.set(n.x, 0, n.z); mesh.rotation.y = n.id * 2.4; this.nodes.set(n.id, mesh); }
      mesh.setEnabled(open(w, n) && (!me || Math.hypot(n.x - me.x, n.z - me.z) < 110));
      const s = this.shakes.get(n.id) ?? 0;
      if (s > 0) this.shakes.set(n.id, s - dt);
      mesh.scaling.set(1 + Math.max(0, s), 1 - Math.max(0, s) * 1.4, 1 + Math.max(0, s));
    }
    this.raise(w.built);

    // Red ground is about to hurt. The inner disc grows until it lands.
    const danger = w.zones.filter((z: Zone) => z.side !== 'village');
    const rings = this.pool(this.rings, this.warn, danger.length), cores = this.pool(this.cores, this.fill, danger.length);
    danger.forEach((z, i) => {
      rings[i].position.set(z.x, 0.05, z.z); rings[i].scaling.set(z.r, 1, z.r);
      const k = z.r * Math.min(1, z.t / z.dur); cores[i].position.set(z.x, 0.07, z.z); cores[i].scaling.set(k, 1, k);
    });
    const casts = w.zones.filter((z) => z.kind === 'bolt'), balls = this.pool(this.balls, this.ball, casts.length);
    casts.forEach((z, i) => {
      const k = Math.min(1, z.t / z.dur);
      balls[i].position.set(z.fx + (z.x - z.fx) * k, 1.3, z.fz + (z.z - z.fz) * k); balls[i].rotation.set(time * 9, time * 7, 0);
    });
    this.chests.forEach((c, i) => { const shut = chestShut(w, i); c.shut.setEnabled(shut); c.open.setEnabled(!shut); });
    for (const s of this.stones) {
      const lit = w.ways.includes(s.key);
      if (!s.mesh || lit !== s.lit) { s.mesh?.dispose(); s.mesh = this.stone(s.x, s.z, lit); s.lit = lit; }
    }
    const flying = w.zones.filter((z) => z.kind === 'arrow');
    const arrows = this.pool(this.arrows, this.arrow, flying.length);
    flying.forEach((z, i) => {
      const k = Math.min(1, z.t / z.dur);
      arrows[i].position.set(z.fx + (z.x - z.fx) * k, 1.4 - k * 0.6 + Math.sin(k * Math.PI) * 1.3, z.fz + (z.z - z.fz) * k);
      arrows[i].rotation.set(-Math.cos(k * Math.PI) * 0.5, Math.atan2(z.x - z.fx, z.z - z.fz), 0);
    });

    // A gold pointer at your feet, toward the next step.
    const far = me && goal ? Math.hypot(goal.x - me.x, goal.z - me.z) : 0;
    this.way.isVisible = far > 9;
    if (me && goal && far > 9) {
      const a = Math.atan2(goal.x - me.x, goal.z - me.z), d = 2.1 + Math.sin(time * 4) * 0.15;
      this.way.position.set(me.x + Math.sin(a) * d, 0.09, me.z + Math.cos(a) * d); this.way.rotation.y = a;
    }
  }
}
