import { Engine } from '@babylonjs/core/Engines/engine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { Scene } from '@babylonjs/core/scene';
import { landAt, makeMap } from '../sim/gen';
import { openQuests, playerKey } from '../sim/life';
import { DEEP_FROM } from '../sim/deep';
import { LANDS } from '../sim/lands';
import { goalOf, nodeOpen, passesOpen, signpost } from '../sim/rpg';
import { weaponOf } from '../sim/stats';
import { byId, clamp, type Ev, hour, isBoss, type Point, VALLEY, type World } from '../sim/types';
import { markOf } from '../sim/world';
import { Cam } from './camera';
import { Geo } from './geo';
import { flat, HAZE, makeMaterials, type Materials, type Mood, MOODS, setMood, setResolution } from './materials';
import { grip, heroLook, horseLook, type Looks, lookOf, Models, type Rig } from './models';
import { Props } from './props';
import { buildValley, type Valley } from './valley';

interface Figure { rig: Rig; shadow: AbstractMesh; mark: AbstractMesh | null; phase: number; key: string; x: number; z: number; facing: number; seen: number; swing: number }
interface Spark { mesh: AbstractMesh; vx: number; vy: number; vz: number; t: number }
/** A ring that races outward where something struck the ground. */
interface Burst { mesh: AbstractMesh; r: number; t: number }
/** The bright edge a blade throws, on its way out. */
interface Cut { mesh: AbstractMesh; x: number; z: number; sin: number; cos: number; t: number }
interface Mote { mesh: AbstractMesh; x: number; y: number; z: number; p: number }

/** A flat band between two circles, or part of one. */
function band(inner: number, outer: number, from: number, to: number, n: number, name: string, scene: Scene): Mesh {
  const g = new Geo(0), at = (a: number, r: number): [number, number] => [Math.sin(a) * r, Math.cos(a) * r];
  for (let i = 0; i < n; i++) { const a = from + ((to - from) * i) / n, b = from + ((to - from) * (i + 1)) / n; g.poly([at(a, inner), at(a, outer), at(b, outer), at(b, inner)], 0); }
  return g.build(name, scene);
}

const mix = (a: Mood, b: Mood, k: number): Mood => ({ fog: a.fog.map((v, i) => v + (b.fog[i] - v) * k), top: a.top.map((v, i) => v + (b.top[i] - v) * k), tint: a.tint.map((v, i) => v + (b.tint[i] - v) * k) });
function moodAt(h: number): Mood {
  const stops: [number, Mood][] = [[0, MOODS.dawn], [0.12, MOODS.noon], [0.48, MOODS.noon], [0.63, MOODS.dusk], [0.74, MOODS.night], [0.94, MOODS.night], [1, MOODS.dawn]];
  const i = stops.findIndex(([t]) => t > h);
  if (i <= 0) return MOODS.dawn;
  const [t0, a] = stops[i - 1], [t1, b] = stops[i];
  return mix(a, b, (h - t0) / (t1 - t0));
}

export class View {
  readonly engine: Engine;
  readonly cam = new Cam();
  private scene: Scene; private camera: FreeCamera; private mats: Materials; private models: Models;
  private valley: Valley | null = null; private seed = '';
  private figures = new Map<string, Figure>(); private frame = 0; private time = 0;
  private props: Props;
  private shadowSrc: Mesh; private markSrc: Mesh; private alertSrc: Mesh; private graveSrc: Mesh; private sparkSrc: Mesh; private sideSrc: Mesh; private sky: Mesh;
  private marks: AbstractMesh[] = []; private graves = new Map<string, AbstractMesh>(); private sparks: Spark[] = []; private packs = new Map<number, Mesh>(); private item: Mesh;
  private lost: AbstractMesh[] = []; private main: AbstractMesh;
  private aspect = 1;
  /** Seconds for which everything holds still, so that a great blow lands like one, and how long since the last time. */
  private still = 0; private moved = 1;
  /** Whether blows shake the camera and hold the moment. Off for those who ask their device for less movement. */
  shaky = (localStorage.getItem('ew.shake') ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on')) === 'on';
  setShaky(on: boolean) { this.shaky = on; localStorage.setItem('ew.shake', on ? 'on' : 'off'); }
  private thump(jolt: number, still = 0) {
    if (!this.shaky) return;
    this.cam.jolt(jolt);
    // Not so often that a flurry turns into a slideshow.
    if (still && (this.moved > 0.4 || still > 0.1)) { this.still = still; this.moved = 0; }
  }
  me = 0;
  /** Rings under the foe you are set on and under its fellows, shockwaves, and the sweep of each weapon. */
  private aim: Mesh; private mates: AbstractMesh[] = []; private mate: Mesh; private wave: Mesh; private bursts: Burst[] = []; private cuts: Cut[] = [];
  private arcs: Mesh[] = []; private swings = new Map<number, AbstractMesh>();
  private moteSrc: Mesh[] = []; private motes: Mote[] = []; private moteLand = -1;
  private mood: Mood | null = null;
  /** Seed of the backdrop behind the title screen. */
  constructor(private canvas: HTMLCanvasElement, readonly high: boolean) {
    this.engine = new Engine(canvas, false, { stencil: true, preserveDrawingBuffer: false, powerPreference: high ? 'high-performance' : 'low-power' }, false);
    const s = (this.scene = new Scene(this.engine));
    s.clearColor = new Color4(0.8, 0.9, 0.9, 1);
    s.skipPointerMovePicking = true;
    this.camera = new FreeCamera('cam', new Vector3(0, 6, -10), s);
    this.camera.minZ = 0.25; this.camera.maxZ = HAZE.far + 20; this.camera.inputs.clear(); this.camera.fov = this.cam.fov;
    this.mats = makeMaterials(s);
    this.sky = new Geo(0).box(0, 0, 0, 2, 2, 2, 0xffffff).build('sky', s);
    this.sky.material = this.mats.sky; this.sky.alwaysSelectAsActiveMesh = true; this.sky.scaling.setAll(95); this.sky.alphaIndex = -1;
    this.models = new Models(s, this.mats, high ? 0.045 : 0);
    const make = (g: Geo, name: string) => { const m = g.build(name, s); m.material = this.mats.solid; m.isVisible = false; return m; };
    this.shadowSrc = new Geo(0).poly(Array.from({ length: 10 }, (_, i): [number, number] => [Math.sin(i * 0.628) * 0.55, Math.cos(i * 0.628) * 0.55]), 0).build('shadow', s);
    this.shadowSrc.material = flat(s, 0.03, 0.03, 0.1, 0.32, true); this.shadowSrc.isVisible = false;
    this.markSrc = make(new Geo(0.05).box(0, 0.22, 0, 0.45, 0.45, 0.45, 0xf6bf26, { taper: 0.05, glow: true }).box(0, -0.22, 0, 0.45, 0.45, 0.45, 0xf6bf26, { rz: Math.PI, taper: 0.05, glow: true }), 'mark');
    this.alertSrc = make(new Geo(0.05).box(0, 0.22, 0, 0.14, 0.4, 0.14, 0xff4a3a, { glow: true }).box(0, -0.12, 0, 0.14, 0.14, 0.14, 0xff4a3a, { glow: true }), 'alert');
    this.graveSrc = make(new Geo(0.05).box(0, 0.45, 0, 0.62, 0.9, 0.18, 0x9a9da6, { taper: 0.82 }).box(0, 0.06, 0.45, 0.75, 0.12, 0.8, 0x7a5a3a).box(0, 0.58, 0.1, 0.3, 0.07, 0.04, 0x5a5d68).box(0, 0.55, 0.1, 0.07, 0.3, 0.04, 0x5a5d68), 'grave');
    this.sparkSrc = make(new Geo(0).box(0, 0, 0, 0.14, 0.14, 0.14, 0xfff0b8, { glow: true }), 'spark');
    this.sideSrc = make(new Geo(0.04).box(0, 0.18, 0, 0.32, 0.32, 0.32, 0x4fe0ff, { taper: 0.05, glow: true }).box(0, -0.18, 0, 0.32, 0.32, 0.32, 0x4fe0ff, { rz: Math.PI, taper: 0.05, glow: true }), 'side');
    this.main = this.markSrc.createInstance('main'); this.main.scaling.setAll(1.5);
    this.props = new Props(s, this.mats, high);
    this.item = make(new Geo(0.04).box(0, 0.3, 0, 0.45, 0.3, 0.35, 0x8a5a36).box(0, 0.5, 0, 0.5, 0.14, 0.4, 0xf6bf26, { glow: true }), 'item');
    const paint = (mesh: Mesh, r: number, g: number, b: number, a: number) => { mesh.material = flat(s, r, g, b, a); mesh.isVisible = false; return mesh; };
    this.aim = paint(band(0.72, 0.98, 0, Math.PI * 2, 20, 'aim', s), 1, 0.8, 0.15, 0.9);
    this.mate = paint(band(0.62, 0.76, 0, Math.PI * 2, 16, 'mate', s), 1, 0.42, 0.3, 0.6);
    this.wave = paint(band(0.82, 1, 0, Math.PI * 2, 28, 'wave', s), 1, 0.72, 0.3, 0.75);
    // A better weapon leaves a brighter trail.
    this.arcs = [[1, 1, 1], [0.5, 1, 0.65], [0.5, 0.75, 1], [0.85, 0.55, 1], [1, 0.76, 0.3]].map(([r, g, b], i) => paint(band(1.5, 2.6, -1.15, 1.15, 12, 'arc' + i, s), r, g, b, 0.4));
    this.moteSrc = LANDS.map((l) => make(new Geo(0).box(0, 0, 0, 0.09, 0.09, 0.09, l.mote.color, { glow: true }), 'mote' + l.id));
    const fit = () => {
      // Draw a small picture and let the browser blow it up with hard pixels. Cheap, and it is the look.
      this.engine.setHardwareScalingLevel(Math.max(1, canvas.clientHeight / (this.high ? 600 : 324)));
      this.engine.resize();
      this.aspect = this.engine.getRenderWidth() / Math.max(1, this.engine.getRenderHeight());
      setResolution(this.engine.getRenderWidth(), this.engine.getRenderHeight());
    };
    window.addEventListener('resize', fit); fit();
  }

  private load(w: World) {
    if (this.seed === w.seed) return;
    this.seed = w.seed;
    this.valley?.dispose();
    this.valley = buildValley(this.scene, this.mats, makeMap(w.seed), this.high);
    this.reset();
    this.props.load(makeMap(w.seed));
  }
  reset() {
    for (const f of this.figures.values()) { f.rig.dispose(); f.shadow.dispose(); f.mark?.dispose(); }
    this.figures.clear();
    for (const g of this.graves.values()) g.dispose(); this.graves.clear();
    for (const g of this.packs.values()) g.dispose(); this.packs.clear();
    for (const s of this.sparks) s.mesh.dispose(); this.sparks = [];
    for (const m of this.lost) m.dispose(); this.lost = [];
    for (const m of this.mates) m.dispose(); this.mates = [];
    for (const b of this.bursts) b.mesh.dispose(); this.bursts = [];
    for (const m of this.swings.values()) m.dispose(); this.swings.clear();
    for (const m of this.motes) m.mesh.dispose(); this.motes = []; this.moteLand = -1;
    this.aim.isVisible = false; this.mood = null;
    this.props.reset();
  }

  events(list: Ev[]) {
    for (const e of list) {
      const mine = e.slot === this.me, seen = this.figures.get('p' + this.me), off = seen ? Math.hypot(seen.x - e.x, seen.z - e.z) : 99;
      if (mine && e.k === 'hit' && e.crit) this.thump(0.12, 0.045);
      else if (mine && e.k === 'art') this.thump(0.6, 0.09);
      else if (mine && e.k === 'perfect') this.thump(0, 0.08);
      else if (mine && e.k === 'hurt' && e.n) this.thump(0.4);
      else if (e.k === 'slam' && (e.n ?? 0) > 4 && off < 16) this.thump(0.3);
      else if (e.k === 'boss' && off < 30) this.thump(0.5);
      else if (e.k === 'die' && e.n && off < 45) this.thump(1, 0.17);
      if (e.k === 'swing') { const f = this.figures.get('p' + e.slot); if (f) f.swing = 0.3; }
      if (e.k === 'gather') this.props.shake(e.x, e.z);
      if ((e.k === 'slam' || e.k === 'ward') && e.n) this.bursts.push({ mesh: this.wave.createInstance('w'), r: e.n, t: 0 }), this.bursts[this.bursts.length - 1].mesh.position.set(e.x, 0.12, e.z);
      const ring = (r: number, x = e.x, z = e.z, late = 0) => { const mesh = this.wave.createInstance('w'); mesh.position.set(x, 0.12, z); mesh.scaling.setAll(0.01); this.bursts.push({ mesh, r, t: -late }); };
      if (e.k === 'perfect') ring(1.7);
      // The old things do not go quietly.
      if (e.k === 'die' && e.n) for (let i = 0; i < 6; i++) ring(3 + i * 1.6, e.x, e.z, i * 0.13);
      if (e.k === 'art') {
        const dx = e.fx! - e.x, dz = e.fz! - e.z, l = Math.hypot(dx, dz) || 1, sin = dx / l, cos = dz / l;
        if (e.id === 'sword') { const mesh = this.arcs[4].createInstance('cut'); mesh.rotation.y = Math.atan2(sin, cos); this.cuts.push({ mesh, x: e.x, z: e.z, sin, cos, t: 0 }); }
        else if (e.id === 'spear') for (let i = 1; i <= 4; i++) ring(1.5, e.x + sin * i * 2.2, e.z + cos * i * 2.2, i * 0.04);
        else if (e.id === 'daggers') for (let i = 0; i < 4; i++) ring(1.2 + i * 0.5, e.x, e.z, i * 0.07);
        else for (let i = 0; i < 3; i++) ring(e.n! * (1 - i * 0.22), e.x, e.z, i * 0.08);
      }
      const n = e.k === 'art' ? 26 : e.k === 'die' && e.n ? 70 : e.k === 'perfect' ? 9 : e.k === 'hit' ? (e.crit ? 12 : 5) : e.k === 'hurt' || e.k === 'gather' || e.k === 'arrow' ? 5 : e.k === 'die' ? 10 : e.k === 'slam' || e.k === 'level' || e.k === 'way' || e.k === 'travel' || e.k === 'lamp' || e.k === 'deep' ? 18 : e.k === 'loot' ? 6 + (e.n ?? 0) * 4 : e.k === 'coin' || e.k === 'revive' || e.k === 'done' || e.k === 'drink' || e.k === 'craft' || e.k === 'skill' || e.k === 'mend' ? 8 : 0;
      for (let i = 0; i < (this.high ? n : n >> 1); i++) {
        const mesh = this.sparkSrc.createInstance('s');
        mesh.position.set(e.x, 1.1, e.z);
        const far = e.k === 'die' && e.n ? 2.2 : 1;
        this.sparks.push({ mesh, vx: (Math.random() - 0.5) * 7 * far, vy: Math.random() * 5 * far, vz: (Math.random() - 0.5) * 7 * far, t: 0.45 * far });
      }
    }
  }

  private figure(key: string, look: Looks, p: Point & { facing: number }): Figure {
    let f = this.figures.get(key);
    if (f && f.key !== look.key) { f.rig.dispose(); f.shadow.dispose(); f.mark?.dispose(); f = undefined; }
    if (!f) {
      const shadow = this.shadowSrc.createInstance('sh');
      shadow.scaling.setAll(look.size ?? 1);
      f = { rig: this.models.make(look), shadow, mark: null, phase: Math.random() * 6, key: look.key, x: p.x, z: p.z, facing: p.facing, seen: 0, swing: 0 };
      this.figures.set(key, f);
    }
    f.seen = this.frame;
    return f;
  }

  private pose(f: Figure, p: Point & { facing: number }, dt: number, o: { dead?: number; windup?: boolean; hurt?: boolean; held?: boolean; down?: boolean; dodge?: number; y?: number; ride?: boolean }) {
    const k = Math.min(1, dt * 18), far = Math.hypot(p.x - f.x, p.z - f.z) > 6;
    const ox = f.x, oz = f.z;
    f.x = far ? p.x : f.x + (p.x - f.x) * k; f.z = far ? p.z : f.z + (p.z - f.z) * k;
    f.facing += Math.atan2(Math.sin(p.facing - f.facing), Math.cos(p.facing - f.facing)) * Math.min(1, dt * 14);
    const speed = dt > 0 && !far ? Math.hypot(f.x - ox, f.z - oz) / dt : 0;
    f.phase += speed * dt * 2.3;
    const stride = Math.sin(f.phase) * Math.min(1, speed / 4) * 0.85;
    const { root, body, parts } = f.rig;
    root.position.set(f.x, 0, f.z); root.rotation.y = f.facing;
    body.position.y = o.hurt ? 0.08 : Math.abs(Math.sin(f.phase)) * Math.min(0.09, speed * 0.02);
    body.rotation.x = 0; body.rotation.z = 0;
    if (o.dead !== undefined) { body.rotation.x = -Math.min(1, o.dead * 2.4) * 1.5; body.position.y = Math.min(1, o.dead * 2.4) * 0.3; }
    else if (o.down) { body.rotation.x = -1.45; body.position.y = 0.3; }
    else if (o.dodge && o.dodge > 0) { body.rotation.x = (1 - o.dodge / 0.28) * Math.PI * 2; body.position.y = 0.35; }
    if (o.y) body.position.y = o.y;
    if (parts.legL) { parts.legL.rotation.x = o.ride ? -0.5 : stride; parts.legR.rotation.x = o.ride ? -0.5 : -stride; parts.legL.rotation.z = o.ride ? -0.55 : 0; parts.legR.rotation.z = o.ride ? 0.55 : 0; }
    f.swing = Math.max(0, f.swing - dt);
    if (parts.armL) {
      parts.armL.rotation.y = 0;
      parts.armL.rotation.x = -stride * 0.8; parts.armR.rotation.x = stride * 0.8; parts.armR.rotation.y = 0;
      if (o.windup) parts.armR.rotation.x = -2.4;
      else if (f.swing > 0) { const s = 1 - f.swing / 0.3; parts.armR.rotation.x = -1.35; parts.armR.rotation.y = 1.5 - s * 3; }
      // One hand on the reins.
      else if (o.ride) { parts.armL.rotation.x = -0.8; parts.armR.rotation.x = 0; }
      else if (o.held) { parts.armL.rotation.x = 0.6; parts.armR.rotation.x = 0.6; body.position.y = -0.3; }
    }
    // Carried upright where you can see it, and brought level to strike.
    const carried = !(f.swing > 0 || o.held || o.dead !== undefined || o.down);
    if (parts.armL) parts.armL.rotation.z = parts.armR.rotation.z = 0;
    for (const [part, arm, side] of [[parts.weapon, parts.armR, 1], [parts.weaponL, parts.armL, -1]] as const) {
      if (!part) continue;
      const { at, turn, splay } = grip(side, carried, stride);
      part.position.set(...at); part.rotation.set(...turn); arm.rotation.z = splay;
    }
    f.shadow.position.set(f.x, 0.03, f.z);
    if (o.windup && !f.mark) { f.mark = this.alertSrc.createInstance('a'); }
    if (f.mark) { if (!o.windup) { f.mark.dispose(); f.mark = null; } else f.mark.position.set(f.x, 3.1 * root.scaling.y, f.z); }
  }

  /** Small blue markers over whatever your other tasks want next. The big gold one is the story. */
  private goals(w: World): Point[] {
    const out: Point[] = [];
    for (const q of openQuests(w)) {
      if (q.kind === 'retrieve') { const g = byId(w, q.giver); if (q.carrier === this.me && g) out.push(g); else out.push(q.spot); }
      else if (q.kind === 'defend') { for (const a of w.actors) if (a.raid && !a.dead) out.push(a); }
      else if (q.kind === 'hunt') out.push(makeMap(w.seed).places.forest);
      else { const t = byId(w, q.target); if (t && !t.dead) out.push(t); }
    }
    for (const a of w.actors) if (a.downT && !a.dead) out.push(a);
    for (const [id, st] of Object.entries(w.stories)) {
      if (st.stage % 2 === 0) continue;
      if (st.at && st.carrier === undefined) out.push(st.at);
      else if (st.carrier === this.me) { const a = byId(w, id); if (a) out.push(a); }
    }
    return out;
  }

  /** The colour of the air: the time of day, and the land you are in. */
  private air(w: World, at: Point | null, dt: number) {
    const day = moodAt(hour(w)), m = makeMap(w.seed);
    let now = day, land = -1;
    if (at) {
      const k = clamp((Math.hypot(at.x, at.z) - (VALLEY - 4)) / 30, 0, 1), st = landAt(m, at.x, at.z);
      if (k > 0 && st) {
        const light = (day.fog[0] + day.fog[1] + day.fog[2]) / (MOODS.noon.fog[0] + MOODS.noon.fog[1] + MOODS.noon.fog[2]);
        const there: Mood = { fog: st.land.fog.map((v) => v * light), top: day.top.map((v, i) => v * 0.5 + st.land.fog[i] * light * 0.35), tint: day.tint.map((v, i) => v * st.land.tint[i]) };
        now = mix(day, there, k * 0.85);
        if (k > 0.5) land = st.land.id;
      }
    }
    // Ease across the passes, so the sky never snaps.
    this.mood = this.mood ? mix(this.mood, now, Math.min(1, dt * 1.6)) : now;
    setMood(this.mood);
    return land;
  }

  /** Snow, embers, pollen: whatever drifts where you are. */
  private drift(land: number, at: Point, dt: number) {
    if (land !== this.moteLand) {
      for (const m of this.motes) m.mesh.dispose(); this.motes = []; this.moteLand = land;
      if (land >= 0) for (let i = 0; i < (this.high ? 90 : 35); i++) this.motes.push({ mesh: this.moteSrc[land].createInstance('o'), x: at.x + (Math.random() - 0.5) * 30, y: Math.random() * 7, z: at.z + (Math.random() - 0.5) * 30, p: Math.random() * 6 });
    }
    if (land < 0) return;
    const fall = LANDS[land].mote.fall;
    for (const m of this.motes) {
      m.y -= fall * dt; if (m.y < 0) m.y += 7; else if (m.y > 7) m.y -= 7;
      m.x += Math.sin(this.time + m.p) * 0.4 * dt; m.z += Math.cos(this.time * 0.7 + m.p) * 0.4 * dt;
      // Keep the cloud of them around the hero.
      if (m.x - at.x > 15) m.x -= 30; else if (at.x - m.x > 15) m.x += 30;
      if (m.z - at.z > 15) m.z -= 30; else if (at.z - m.z > 15) m.z += 30;
      m.mesh.position.set(m.x, m.y, m.z);
    }
  }

  render(w: World, dt: number) {
    this.load(w); this.moved += dt;
    if (this.still > 0 && dt > 0) { this.still -= dt; this.scene.render(); return; }
    this.time += dt; this.frame++;
    const me = w.players.find((p) => p.slot === this.me);
    if (me) this.cam.update(me, dt, me.moving);
    else { this.cam.yaw += dt * 0.06; this.cam.pitch = 0.5; this.cam.update({ x: 0, z: 0, facing: this.cam.yaw }, dt, false, false, 24); }

    // Whoever walks with a rider rides too.
    const riding = new Set(w.players.filter((p) => p.riding).map(playerKey));
    for (const a of w.actors) {
      // Nothing that far off can be seen through the haze.
      if (me && !isBoss(a.kind) && Math.hypot(a.x - me.x, a.z - me.z) > 100) continue;
      if (a.dead && a.persona && a.deadT > 3) {
        if (!this.graves.has(a.id)) { const g = this.graveSrc.createInstance('g' + a.id); g.position.set(a.x, 0, a.z); this.graves.set(a.id, g); }
        continue;
      }
      const f = this.figure(a.id, lookOf(a), a);
      this.pose(f, a, dt, { dead: a.dead ? a.deadT : undefined, windup: a.state === 'windup', hurt: a.hurtT > 0, held: a.state === 'held', down: !!a.downT, ride: riding.has(a.with ?? ''), y: riding.has(a.with ?? '') ? 0.86 + Math.abs(Math.sin(this.time * 9 + 1)) * 0.1 : 0 });
      if (a.with && riding.has(a.with)) this.pose(this.figure('h' + a.id, horseLook(3), a), a, dt, {});
    }
    for (const p of w.players) {
      const f = this.figure('p' + p.slot, heroLook(p), p);
      this.pose(f, p, dt, { down: p.downT > 0, dodge: p.dodgeT, hurt: p.hurtT > 0, ride: p.riding, y: p.leapT > 0 ? Math.sin((1 - p.leapT / 0.3) * Math.PI) * 2.2 : p.riding ? 0.86 + Math.abs(Math.sin(this.time * 9)) * 0.1 : 0 });
      if (p.riding) this.pose(this.figure('h' + p.slot, horseLook(p.slot), p), p, dt, {});
      // The sweep of the blade, as wide and long as the weapon that makes it.
      const hand = weaponOf(p), rarity = p.gear.weapon?.rarity ?? 0;
      let arc = this.swings.get(p.slot);
      const sweeping = p.atkT > 0.04 && p.atkT < 0.2 && p.downT <= 0;
      if (arc && (!sweeping || arc.name !== 'sw' + rarity)) { arc.dispose(); this.swings.delete(p.slot); arc = undefined; }
      if (sweeping) {
        if (!arc) { arc = this.arcs[rarity].createInstance('sw' + rarity); this.swings.set(p.slot, arc); }
        const size = hand.reach / 2.6, narrow = hand.arc > 0.5 ? 0.45 : hand.arc <= 0 ? 1.2 : 1;
        arc.position.set(f.x, 1.05, f.z); arc.rotation.y = p.facing + (p.atkT - 0.12) * (p.chain === 1 ? 5 : -5); arc.scaling.set(size * narrow, 1, size);
      }
    }
    // Who your blows are for, and who stands with them.
    const foe = me ? markOf(w, me) : undefined;
    this.aim.isVisible = !!foe;
    let pack = 0;
    if (foe) {
      const size = (this.figures.get(foe.id)?.rig.root.scaling.x ?? 1) * (1 + Math.sin(this.time * 5) * 0.05);
      this.aim.position.set(this.figures.get(foe.id)?.x ?? foe.x, 0.09, this.figures.get(foe.id)?.z ?? foe.z); this.aim.scaling.set(size, 1, size);
      for (const a of w.actors) {
        if (a === foe || a.dead || !(foe.pack !== undefined ? a.pack === foe.pack : foe.raid && a.raid)) continue;
        const ring = this.mates[pack] ?? (this.mates[pack] = this.mate.createInstance('mt' + pack));
        const big = this.figures.get(a.id)?.rig.root.scaling.x ?? 1;
        ring.setEnabled(true); ring.position.set(this.figures.get(a.id)?.x ?? a.x, 0.08, this.figures.get(a.id)?.z ?? a.z); ring.scaling.set(big, 1, big);
        pack++;
      }
    }
    for (let i = pack; i < this.mates.length; i++) this.mates[i].setEnabled(false);
    this.bursts = this.bursts.filter((b) => {
      b.t += dt; if (b.t < 0) return true;
      if (b.t > 0.32) { b.mesh.dispose(); return false; }
      const r = 0.4 + (b.r - 0.4) * Math.min(1, b.t / 0.24); b.mesh.scaling.set(r, 1, r); return true;
    });
    this.cuts = this.cuts.filter((c) => {
      c.t += dt; if (c.t > 0.3) { c.mesh.dispose(); return false; }
      const out = c.t * 30; c.mesh.position.set(c.x + c.sin * out, 1, c.z + c.cos * out); const s = 0.9 + c.t * 2; c.mesh.scaling.set(s, 1, s); return true;
    });
    for (const [id, f] of this.figures) if (f.seen !== this.frame) { f.rig.dispose(); f.shadow.dispose(); f.mark?.dispose(); this.figures.delete(id); }

    const goals = this.goals(w);
    while (this.marks.length < goals.length) { const m = this.sideSrc.createInstance('m'); this.marks.push(m); }
    this.marks.forEach((m, i) => { const g = goals[i]; m.setEnabled(!!g); if (g) { m.position.set(g.x, 3.7 + Math.sin(this.time * 3 + i) * 0.2, g.z); m.rotation.y = this.time * 2; } });
    const spot = me ? goalOf(w, me) : null;
    this.main.setEnabled(!!spot);
    if (spot) { this.main.position.set(spot.x, 4.6 + Math.sin(this.time * 2.5) * 0.3, spot.z); this.main.rotation.y = this.time * 1.5; }
    // Things waiting to be picked up, for a passing mission or for a villager.
    const lost: Point[] = openQuests(w).filter((q) => q.kind === 'retrieve' && q.carrier === undefined).map((q) => q.spot);
    for (const st of Object.values(w.stories)) if (st.at && st.carrier === undefined) lost.push(st.at);
    while (this.lost.length < lost.length) this.lost.push(this.item.createInstance('lost'));
    this.lost.forEach((m, i) => { const g = lost[i]; m.setEnabled(!!g); if (g) { m.position.set(g.x, 0, g.z); m.rotation.y = this.time; } });
    // From another country the arrow points at the pass between, not through the mountains.
    this.props.update(w, me ?? null, me && spot ? signpost(makeMap(w.seed), me, spot) : spot, nodeOpen, this.time, dt);
    for (const p of w.players) {
      let m = this.packs.get(p.slot);
      if (p.pack && !m) { m = this.item.clone('pack' + p.slot); m.isVisible = true; this.packs.set(p.slot, m); }
      if (p.pack && m) m.position.set(p.pack.x, 0, p.pack.z); else if (m) { m.dispose(); this.packs.delete(p.slot); }
    }

    this.sparks = this.sparks.filter((s) => {
      s.t -= dt; if (s.t <= 0) { s.mesh.dispose(); return false; }
      s.vy -= 14 * dt; s.mesh.position.x += s.vx * dt; s.mesh.position.y = Math.max(0.1, s.mesh.position.y + s.vy * dt); s.mesh.position.z += s.vz * dt;
      s.mesh.scaling.setAll(Math.min(1.4, s.t * 2.2)); return true;
    });

    const v = this.valley!;
    v.setBurnt(w.burnt); v.setOpen(passesOpen(w), w.chapter >= DEEP_FROM); v.cull(me?.x ?? 0, me?.z ?? 0);
    v.flame.scaling.set(1 + Math.sin(this.time * 13) * 0.08, 1 + Math.sin(this.time * 9) * 0.22, 1 + Math.cos(this.time * 11) * 0.08); v.flame.rotation.y = this.time;
    const land = this.air(w, me ?? null, dt);
    if (me) this.drift(land, me, dt);
    this.mats.sky.setFloat('time', this.time); this.mats.water.setFloat('time', this.time);

    this.camera.position.set(this.cam.x, this.cam.y, this.cam.z);
    const shook = this.cam.tremble(dt);
    if (shook) { this.camera.position.x += Math.cos(this.cam.yaw) * shook.side; this.camera.position.z -= Math.sin(this.cam.yaw) * shook.side; this.camera.position.y += shook.up; }
    this.camera.rotation.set(this.cam.pitch, this.cam.yaw, 0);
    this.sky.position.set(this.cam.x, this.cam.y, this.cam.z);
    // Dissolve whatever stands between the camera and your hero.
    const rw = this.engine.getRenderWidth(), rh = this.engine.getRenderHeight();
    const q = me ? this.cam.project(me.x, 1.2, me.z, this.aspect) : null;
    const peek = q ? new Vector4(q.x * rw, (1 - q.y) * rh, q.depth - 0.9, rh * 0.34) : new Vector4(0, 0, 0, 1);
    this.mats.land.setVector4('peek', peek).setFloat('feet', 0.3);
    this.scene.render();
  }

  /** Screen position in CSS pixels, or null if behind the camera. */
  screen(x: number, y: number, z: number) {
    const q = this.cam.project(x, y, z, this.aspect);
    return q.front && q.depth < 48 ? { x: q.x * this.canvas.clientWidth, y: q.y * this.canvas.clientHeight, depth: q.depth } : null;
  }
}
