/** A camera that rides behind the hero. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const NEAR = 5, FAR = 22;

export class Cam {
  yaw = 0; pitch = 0.56; x = 0; y = 8; z = -10; readonly fov = 0.95;
  private px = 0; private pz = 0; private t = 0;
  /** How eagerly it swings round behind you. Thumbs need the help. */
  follow = 0.5;
  /** How far behind the hero it sits, as the player left it. */
  distance = Math.max(NEAR, Math.min(FAR, Number(globalThis.localStorage?.getItem('ew.zoom')) || 10.5));

  /** How hard the ground is still shaking. */
  private jolted = 0;
  jolt(n: number) { this.jolted = Math.min(1, Math.max(this.jolted, n)); }
  /** Where the shaking has put the camera just now, off to the side and up. It dies away fast. */
  tremble(dt: number) {
    if (this.jolted < 0.01) return null;
    this.jolted *= Math.exp(-dt * 7.5);
    const n = this.jolted * 0.34; return { side: (Math.random() - 0.5) * n * 2, up: (Math.random() - 0.5) * n * 2 };
  }

  zoom(d: number) {
    this.distance = Math.max(NEAR, Math.min(FAR, this.distance * Math.exp(d * 0.0012)));
    globalThis.localStorage?.setItem('ew.zoom', this.distance.toFixed(2));
  }

  look(dx: number, dy: number) { this.yaw = wrap(this.yaw + dx); this.pitch = Math.max(0.12, Math.min(1.1, this.pitch + dy)); if (dx) this.t = 1.2; }
  snap(p: { x: number; z: number; facing: number }) { this.px = p.x; this.pz = p.z; this.yaw = p.facing; this.update(p, 0, false, true); }

  update(p: { x: number; z: number; facing: number }, dt: number, moving: boolean, still = false, distance = this.distance) {
    this.t -= dt;
    // Ease round for gentle turns. Running straight at the camera does not spin it.
    if (moving && this.t <= 0 && !still) this.yaw = wrap(this.yaw + Math.sin(wrap(p.facing - this.yaw)) * this.follow * dt);
    const k = still ? 1 : 1 - Math.exp(-dt * 10);
    this.px += (p.x - this.px) * k; this.pz += (p.z - this.pz) * k;
    const cp = Math.cos(this.pitch);
    this.x = this.px - Math.sin(this.yaw) * cp * distance; this.z = this.pz - Math.cos(this.yaw) * cp * distance;
    this.y = 1.4 + Math.sin(this.pitch) * distance;
  }

  /** World position to a 0..1 screen position. `front` is false for anything behind the camera. */
  project(x: number, y: number, z: number, aspect: number) {
    const dx = x - this.x, dy = y - this.y, dz = z - this.z;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const f = dx * sy * cp - dy * sp + dz * cy * cp, r = dx * cy - dz * sy, u = dx * sy * sp + dy * cp + dz * cy * sp;
    const d = Math.max(0.1, Math.abs(f)) * Math.tan(this.fov / 2) * 2;
    return { x: 0.5 + r / d / aspect, y: 0.5 - u / d, front: f > 0.1, depth: f };
  }
}
