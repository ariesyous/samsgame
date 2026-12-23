import { Engine } from '@babylonjs/core/Engines/engine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { Scene } from '@babylonjs/core/scene';
import { makeMap } from '../sim/gen';
import { openQuests } from '../sim/life';
import { nodeOpen, stepSpot } from '../sim/rpg';
import { byId, type Ev, hour, type Point, type World } from '../sim/types';
import { Cam } from './camera';
import { Geo } from './geo';
import { flat, HAZE, makeMaterials, type Materials, type Mood, MOODS, setMood, setResolution } from './materials';
import { heroLook, type Looks, lookOf, Models, type Rig } from './models';
import { Props } from './props';
import { buildValley, type Valley } from './valley';

interface Figure { rig: Rig; shadow: AbstractMesh; mark: AbstractMesh | null; phase: number; key: string; x: number; z: number; facing: number; seen: number; swing: number }
interface Spark { mesh: AbstractMesh; vx: number; vy: number; vz: number; t: number }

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
  me = 0;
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
    const fit = () => {
      // Draw a small picture and let the browser blow it up with hard pixels. Cheap, and it is the look.
      this.engine.setHardwareScalingLevel(Math.max(1, canvas.clientHeight / (this.high ? 432 : 270)));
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
    this.props.load(makeMap(w.seed));
    this.reset();
  }
  reset() {
    for (const f of this.figures.values()) { f.rig.dispose(); f.shadow.dispose(); f.mark?.dispose(); }
    this.figures.clear();
    for (const g of this.graves.values()) g.dispose(); this.graves.clear();
    for (const g of this.packs.values()) g.dispose(); this.packs.clear();
    for (const s of this.sparks) s.mesh.dispose(); this.sparks = [];
    for (const m of this.lost) m.dispose(); this.lost = [];
    this.props.reset();
  }

  events(list: Ev[]) {
    for (const e of list) {
      if (e.k === 'swing') { const f = this.figures.get('p' + e.slot); if (f) f.swing = 0.3; }
      if (e.k === 'gather') this.props.shake(e.x, e.z);
      const n = e.k === 'hit' || e.k === 'hurt' || e.k === 'gather' || e.k === 'arrow' ? 5 : e.k === 'die' ? 10 : e.k === 'slam' || e.k === 'level' ? 18 : e.k === 'coin' || e.k === 'revive' || e.k === 'done' || e.k === 'drink' || e.k === 'craft' ? 8 : 0;
      for (let i = 0; i < (this.high ? n : n >> 1); i++) {
        const mesh = this.sparkSrc.createInstance('s');
        mesh.position.set(e.x, 1.1, e.z);
        this.sparks.push({ mesh, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 5, vz: (Math.random() - 0.5) * 7, t: 0.45 });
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

  private pose(f: Figure, p: Point & { facing: number }, dt: number, o: { dead?: number; windup?: boolean; hurt?: boolean; held?: boolean; down?: boolean; dodge?: number; y?: number }) {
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
    if (parts.legL) { parts.legL.rotation.x = stride; parts.legR.rotation.x = -stride; }
    f.swing = Math.max(0, f.swing - dt);
    if (parts.armL) {
      parts.armL.rotation.x = -stride * 0.8; parts.armR.rotation.x = stride * 0.8; parts.armR.rotation.y = 0;
      if (o.windup) parts.armR.rotation.x = -2.4;
      else if (f.swing > 0) { const s = 1 - f.swing / 0.3; parts.armR.rotation.x = -1.35; parts.armR.rotation.y = 1.5 - s * 3; }
      else if (o.held) { parts.armL.rotation.x = 0.6; parts.armR.rotation.x = 0.6; body.position.y = -0.3; }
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
    for (const [id, st] of Object.entries(w.stories)) {
      if (st.stage % 2 === 0) continue;
      if (st.at && st.carrier === undefined) out.push(st.at);
      else if (st.carrier === this.me) { const a = byId(w, id); if (a) out.push(a); }
    }
    return out;
  }

  render(w: World, dt: number) {
    this.load(w);
    this.time += dt; this.frame++;
    const me = w.players.find((p) => p.slot === this.me);
    if (me) this.cam.update(me, dt, me.moving);
    else { this.cam.yaw += dt * 0.06; this.cam.pitch = 0.5; this.cam.update({ x: 0, z: 0, facing: this.cam.yaw }, dt, false, false, 24); }

    for (const a of w.actors) {
      if (a.dead && a.persona && a.deadT > 3) {
        if (!this.graves.has(a.id)) { const g = this.graveSrc.createInstance('g' + a.id); g.position.set(a.x, 0, a.z); this.graves.set(a.id, g); }
        continue;
      }
      const f = this.figure(a.id, lookOf(a), a);
      this.pose(f, a, dt, { dead: a.dead ? a.deadT : undefined, windup: a.state === 'windup', hurt: a.hurtT > 0, held: a.state === 'held' });
    }
    for (const p of w.players) {
      const f = this.figure('p' + p.slot, heroLook(p.slot), p);
      this.pose(f, p, dt, { down: p.downT > 0, dodge: p.dodgeT, hurt: p.hurtT > 0 });
    }
    for (const [id, f] of this.figures) if (f.seen !== this.frame) { f.rig.dispose(); f.shadow.dispose(); f.mark?.dispose(); this.figures.delete(id); }

    const goals = this.goals(w);
    while (this.marks.length < goals.length) { const m = this.sideSrc.createInstance('m'); this.marks.push(m); }
    this.marks.forEach((m, i) => { const g = goals[i]; m.setEnabled(!!g); if (g) { m.position.set(g.x, 3.7 + Math.sin(this.time * 3 + i) * 0.2, g.z); m.rotation.y = this.time * 2; } });
    const spot = me ? stepSpot(w, me) : null;
    this.main.setEnabled(!!spot);
    if (spot) { this.main.position.set(spot.x, 4.6 + Math.sin(this.time * 2.5) * 0.3, spot.z); this.main.rotation.y = this.time * 1.5; }
    // Things waiting to be picked up, for a passing mission or for a villager.
    const lost: Point[] = openQuests(w).filter((q) => q.kind === 'retrieve' && q.carrier === undefined).map((q) => q.spot);
    for (const st of Object.values(w.stories)) if (st.at && st.carrier === undefined) lost.push(st.at);
    while (this.lost.length < lost.length) this.lost.push(this.item.createInstance('lost'));
    this.lost.forEach((m, i) => { const g = lost[i]; m.setEnabled(!!g); if (g) { m.position.set(g.x, 0, g.z); m.rotation.y = this.time; } });
    this.props.update(w, me ?? null, spot, nodeOpen, this.time, dt);
    for (const p of w.players) {
      let m = this.packs.get(p.slot);
      if (p.pack && !m) { m = this.item.clone('pack' + p.slot); m.isVisible = true; this.packs.set(p.slot, m); }
      if (p.pack && m) m.position.set(p.pack.x, 0, p.pack.z); else if (m) { m.dispose(); this.packs.delete(p.slot); }
    }

    this.sparks = this.sparks.filter((s) => {
      s.t -= dt; if (s.t <= 0) { s.mesh.dispose(); return false; }
      s.vy -= 14 * dt; s.mesh.position.x += s.vx * dt; s.mesh.position.y = Math.max(0.1, s.mesh.position.y + s.vy * dt); s.mesh.position.z += s.vz * dt;
      s.mesh.scaling.setAll(s.t * 2.2); return true;
    });

    const v = this.valley!;
    v.setBurnt(w.burnt);
    v.flame.scaling.set(1 + Math.sin(this.time * 13) * 0.08, 1 + Math.sin(this.time * 9) * 0.22, 1 + Math.cos(this.time * 11) * 0.08); v.flame.rotation.y = this.time;
    setMood(moodAt(hour(w)));
    this.mats.sky.setFloat('time', this.time); this.mats.water.setFloat('time', this.time);

    this.camera.position.set(this.cam.x, this.cam.y, this.cam.z);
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
    return q.front && q.depth < 45 ? { x: q.x * this.canvas.clientWidth, y: q.y * this.canvas.clientHeight, depth: q.depth } : null;
  }
}
