/** What grows, lies about and stands tall in the five far lands. */
import { bearings, type Prop, type Station, WARD } from '../sim/gen';
import type { Land } from '../sim/lands';
import { FAR } from '../sim/types';
import { type Geo, rand, ring } from './geo';

const WHITE = 0xf6f8fc, WOOD = 0x7a5236, DARK = 0x3a2c28;

/** What lies on the tops of the mountains there. */
export function cap(land: Land): { color: number; glow: boolean } {
  switch (land.key) {
    case 'cinder': return { color: 0xd8622a, glow: true };
    case 'star': return { color: 0xc49aff, glow: true };
    case 'brass': return { color: 0x58a48c, glow: false };
    case 'gold': return { color: 0xe09a36, glow: false };
    default: return { color: 0xf2f6fc, glow: false };
  }
}

export function treeFar(g: Geo, t: Prop, land: Land, i: number) {
  const s = t.s, { x, z } = t, c = land.leaf[i % 3], d = land.leaf[(i + 1) % 3], trunk = land.trunk, turn = i * 2.4;
  switch (land.tree) {
    case 'maple': {
      // Broad, and burning with colour from top to bottom.
      g.cyl(x, 0.9 * s, z, 0.36 * s, 0.22 * s, 1.8 * s, 5, trunk);
      g.ball(x, 2.5 * s, z, 1.6 * s, 1.1 * s, 1.6 * s, c, { n: 6 }).ball(x + Math.sin(turn) * 0.7 * s, 3.4 * s, z + Math.cos(turn) * 0.7 * s, 1.05 * s, 0.85 * s, 1.05 * s, d, { n: 6 });
      if (i % 2) g.plate(ring(1.7 * s, 8, x, z, 0.4), -0.003, d);
      break;
    }
    case 'palm': {
      // Three lengths of trunk, each leaning a little further.
      let px = x, pz = z, lean = 0;
      const dx = Math.sin(turn), dz = Math.cos(turn), tall = 1.25 * s;
      for (let k = 0; k < 3; k++) { const l = 0.1 + k * 0.13; g.cyl(px + dx * l * tall * 0.5, tall * (k + 0.5), pz + dz * l * tall * 0.5, 0.24 * s - k * 0.03, 0.2 * s - k * 0.03, tall * 1.06, 6, trunk, { ry: turn, rx: l }); px += dx * l * tall; pz += dz * l * tall; lean = l; }
      void lean;
      for (let k = 0; k < 7; k++) { const a = turn + k * 0.898, r = 0.85 * s; g.box(px + Math.sin(a) * r, tall * 3 - 0.12 * s, pz + Math.cos(a) * r, 0.42 * s, 0.07, 1.8 * s, k % 2 ? c : d, { ry: a, rx: 0.42, taper: 0.7, ink: 0.02 }); }
      for (let k = 0; k < 2; k++) g.ball(px + (k ? 0.2 : -0.16) * s, tall * 3 - 0.32 * s, pz + 0.16 * s, 0.17 * s, 0.17 * s, 0.17 * s, 0x6a4430, { n: 5 });
      break;
    }
    case 'crag': {
      // Everything here has grown away from the same wind.
      g.cyl(x + 0.35 * s, 1.3 * s, z, 0.3 * s, 0.14 * s, 2.8 * s, 5, trunk, { rz: -0.28 });
      for (let k = 0; k < 3; k++) g.box(x + (1.05 + k * 0.22) * s, (1.5 + k * 0.75) * s, z + (k % 2 ? 0.25 : -0.2) * s, (2.1 - k * 0.45) * s, 0.36 * s, (1.3 - k * 0.25) * s, k === 2 ? d : c, { rz: 0.1, taper: 0.7 });
      break;
    }
    case 'pipe': {
      // Something had to come up here, and this is what it came up through.
      const h = (1.6 + (i % 3) * 0.7) * s, dx = Math.cos(turn), dz = -Math.sin(turn);
      g.cyl(x, h / 2, z, 0.3 * s, 0.3 * s, h, 7, i % 4 ? trunk : 0x58a48c).cyl(x, 0.12, z, 0.48 * s, 0.44 * s, 0.24, 7, DARK).cyl(x, h * 0.55, z, 0.38 * s, 0.38 * s, 0.16 * s, 7, 0x8a5a34);
      if (i % 3 === 0) g.cyl(x, h + 0.16 * s, z, 0.46 * s, 0.3 * s, 0.3 * s, 7, 0x8a5a34).ball(x, h + 0.4 * s, z, 0.24 * s, 0.24 * s, 0.24 * s, 0xffb050, { n: 6, glow: true, ink: 0 });
      else if (i % 3 === 1) g.cyl(x + dx * 0.55 * s, h, z + dz * 0.55 * s, 0.26 * s, 0.26 * s, 1.3 * s, 7, trunk, { rz: Math.PI / 2, ry: turn }).cyl(x + dx * 1.2 * s, h * 0.5, z + dz * 1.2 * s, 0.26 * s, 0.26 * s, h, 7, trunk);
      else g.cyl(x + dx * 0.34 * s, h * 0.72, z + dz * 0.34 * s, 0.4 * s, 0.4 * s, 0.09 * s, 8, 0xc8503a, { rz: Math.PI / 2, ry: turn }).ball(x, h, z, 0.31 * s, 0.24 * s, 0.31 * s, trunk, { n: 7 });
      break;
    }
    default: {
      // A tree, if you had only ever been told about trees.
      const glow = i % 3 !== 0;
      g.cyl(x, 0.9 * s, z, 0.26 * s, 0.12 * s, 1.8 * s, 5, trunk, { rz: (rand(i) - 0.5) * 0.3 });
      g.cyl(x, 2.6 * s, z, 0.62 * s, 0, 2.2 * s, 5, c, { glow, ry: turn }).cyl(x, 1.3 * s, z, 0, 0.62 * s, 0.7 * s, 5, c, { glow, ry: turn, ink: 0 });
      for (let k = 0; k < 3; k++) { const a = turn + k * 2.09; g.cyl(x + Math.sin(a) * 0.62 * s, (1.6 + k * 0.3) * s, z + Math.cos(a) * 0.62 * s, 0.22 * s, 0, 1.1 * s, 4, d, { glow: k !== 1, ry: a, rx: 0.5 }); }
    }
  }
}

/** The things you steer by. Six in each land, and no two together. */
export function sight(g: Geo, p: Prop, s: Station, i: number) {
  const { x, z } = p, k = p.s, n = i % 6, face = Math.atan2(s.at.x - x, s.at.z - z), light = s.land.mote.color;
  const sin = Math.sin(face), cos = Math.cos(face);
  /** Placed by how far ahead and to the side of the thing's own front it is. */
  const put = (side: number, y: number, ahead: number, w: number, h: number, d: number, c: number, o = {}) => g.box(x + (side * cos + ahead * sin) * k, y * k, z + (ahead * cos - side * sin) * k, w * k, h * k, d * k, c, { ry: face, ...o });
  switch (s.land.key) {
    case 'gold':
      if (n % 3 === 0) {
        // A windmill, still turning grain for nobody.
        g.cyl(x, 3.2 * k, z, 2.1 * k, 1.3 * k, 6.4 * k, 8, 0xe6d3ae).cyl(x, 7.1 * k, z, 1.6 * k, 0.1, 1.5 * k, 8, 0x9a4434);
        put(0, 1, 2.0, 1, 2, 0.2, DARK);
        for (let b = 0; b < 4; b++) { const a = b * 1.571 + 0.5; put(Math.sin(a) * 2.1, 5.6 + Math.cos(a) * 2.1, 1.75, 0.2, 4.2, 0.12, WOOD, { rz: -a }); put(Math.sin(a + 0.14) * 2.6, 5.6 + Math.cos(a + 0.14) * 2.6, 1.7, 0.95, 2.8, 0.06, 0xf6ead0, { rz: -a, ink: 0.02 }); }
      } else if (n % 3 === 1) {
        // Ricks, and a scarecrow keeping count.
        for (const [a, b, r] of [[0, 0, 1.8], [2.2, -1, 1.3], [-1.9, -1.2, 1.2]]) g.cyl(x + a * k, r * 0.8 * k, z + b * k, r * k, r * 0.85 * k, r * 1.6 * k, 8, 0xe0b040).cyl(x + a * k, r * 1.95 * k, z + b * k, r * 1.05 * k, 0.08, r * 0.9 * k, 8, 0xc48a30);
        put(0, 1.2, 3, 0.16, 2.4, 0.16, WOOD); put(0, 1.8, 3, 1.7, 0.14, 0.14, WOOD); put(0, 1.6, 3, 0.7, 0.8, 0.36, 0x6a4a7a); put(0, 2.3, 3, 0.42, 0.42, 0.42, 0xe8a040); put(0, 2.56, 3, 0.9, 0.08, 0.9, DARK);
      } else {
        // A stag of old stone, green with age.
        const st = 0xa8a08c;
        put(0, 0.5, 0, 2.4, 1, 3.6, 0x8c8474); put(0, 3, -0.2, 1.1, 1.2, 2.6, st); for (const a of [-0.38, 0.38]) for (const b of [-1.1, 0.8]) put(a, 1.7, b, 0.3, 1.6, 0.34, st);
        put(0, 4, 1.2, 0.6, 1.7, 0.7, st, { rx: 0.4 }); put(0, 4.9, 1.7, 0.6, 0.6, 1, st); for (const a of [-1, 1]) { put(a * 0.7, 5.9, 1.4, 0.16, 1.7, 0.16, st, { rz: -a * 0.6 }); put(a * 1.1, 5.9, 1.4, 0.14, 1, 0.14, st, { rz: a * 0.5 }); }
        put(0, 3.62, -0.2, 0.9, 0.16, 2, 0x7a8a4a, { ink: 0 });
      }
      break;
    case 'glass':
      if (n % 2 === 0) {
        // A ship that very nearly got away.
        for (let r = 0; r < 6; r++) for (const a of [-1, 1]) { const w = 1.9 - Math.abs(r - 2.2) * 0.34; put(a * w, 1.4, r * 1.3 - 3.2, 0.24, 3.0, 0.24, WOOD, { rz: -a * 0.35 }); if (r < 4 && (r + n + (a > 0 ? 1 : 0)) % 3) put(a * (w - 0.2), 1.0, r * 1.3 - 2.5, 0.12, 1.4, 1.4, 0x8f6240, { rz: -a * 0.35 }); }
        put(0, 0.2, 0, 0.5, 0.4, 8.4, DARK); put(0, 1.5, 4.4, 0.5, 2.8, 0.5, WOOD, { rx: 0.5 });
        put(0.3, 3.4, 0.4, 0.3, 6.8, 0.3, WOOD, { rz: 0.16, rx: 0.12 }); put(-0.4, 5.1, 0.6, 3.6, 0.18, 0.18, WOOD, { rz: 0.24 }); put(-0.7, 4.2, 0.7, 2.6, 1.6, 0.06, 0xf2ead8, { rz: 0.24, taper: 0.7, ink: 0.02 });
      } else {
        // An arch the sea has been working on.
        const st = 0xdce6e2;
        put(-2, 1.9, 0, 1.6, 3.8, 1.6, st, { taper: 0.8 }); put(2, 1.6, 0, 1.4, 3.2, 1.5, st, { taper: 0.8 }); put(0, 3.8, 0, 5.4, 1.2, 1.5, st, { rz: 0.09, taper: 0.8 });
        for (const [a, y, c] of [[-2.1, 1, 0xff7f86], [2.0, 0.8, 0xffb070], [-1.2, 0.3, 0xc06ad0]] as const) g.ball(x + (a * cos + 0.9 * sin) * k, y * k, z + (0.9 * cos - a * sin) * k, 0.45 * k, 0.5 * k, 0.45 * k, c, { n: 6 });
      }
      break;
    case 'storm':
      if (n % 2 === 0) {
        // A spire with a rod on it. Somebody was brave.
        g.cyl(x, 3.6 * k, z, 2.2 * k, 0.9 * k, 7.2 * k, 6, s.land.rock, { ry: i }).cyl(x + 1.4 * k, 1.6 * k, z + 0.7 * k, 1.2 * k, 0.4 * k, 3.2 * k, 5, 0x67728a, { ry: i * 2 });
        g.cyl(x, 8.6 * k, z, 0.12 * k, 0.05, 3 * k, 5, 0xd99a48).ball(x, 10.2 * k, z, 0.4 * k, 0.4 * k, 0.4 * k, 0xaad4ff, { n: 6, glow: true });
        for (let r = 0; r < 3; r++) g.cyl(x, (7.6 + r * 0.7) * k, z, 0.4 * k, 0.4 * k, 0.1 * k, 7, 0xd99a48, { ink: 0 });
      } else {
        // Kites on poles, for telling the weather what you think of it.
        for (const [a, h, c] of [[-1.8, 5, 0xd9483b], [0, 7, 0xf6bf26], [1.9, 5.8, 0x4fa0e0]] as const) {
          put(a, h / 2, 0, 0.16, h, 0.16, WOOD); put(a + 0.9, h + 0.9, 0.2, 1.5, 1.5, 0.08, c, { rz: 0.785 + a * 0.1 }); put(a + 0.9, h + 0.9, 0.26, 0.12, 2.0, 0.04, WHITE, { rz: 0.785 + a * 0.1, ink: 0 });
          for (let t = 0; t < 3; t++) put(a + 0.3 - t * 0.35, h - 0.3 - t * 0.4, 0.2, 0.3, 0.16, 0.05, c, { rz: 0.6, ink: 0 });
        }
        put(0, 0.3, 0, 5, 0.6, 1, s.land.rock);
      }
      break;
    case 'brass':
      if (n % 3 === 0) {
        // Half a wheel, and the other half down where the work was.
        const teeth = 12, r = 3.6;
        for (let t = 0; t < teeth; t++) { const a = (t / teeth) * Math.PI * 2, y = 1 + Math.cos(a) * r; if (y < -0.4) continue; put(Math.sin(a) * r, y, 0, 1.9, 1, 0.9, 0xc08a44, { rz: -a }); put(Math.sin(a) * (r + 0.75), 1 + Math.cos(a) * (r + 0.75), 0, 0.7, 0.8, 0.8, 0xa87844, { rz: -a }); }
        for (const a of [0, 0.785, -0.785]) put(0, 1.4, 0, 0.5, r * 1.9, 0.5, 0x8a5a34, { rz: a }); put(0, 1, 0, 1.7, 1.7, 1.1, 0x58a48c, { rz: 0.4 });
      } else if (n % 3 === 1) {
        // A chimney, still warm.
        g.cyl(x, 4.4 * k, z, 1.7 * k, 1.0 * k, 8.8 * k, 8, 0x8a4a3c).cyl(x, 9 * k, z, 1.3 * k, 1.3 * k, 0.6 * k, 8, DARK).cyl(x, 9.4 * k, z, 0.9 * k, 0.7 * k, 0.3 * k, 8, 0xffa040, { glow: true, ink: 0 });
        for (const y of [2.2, 5]) g.cyl(x, y * k, z, (1.75 - y * 0.08) * k, (1.72 - y * 0.08) * k, 0.3 * k, 8, 0xc08a44);
        put(0, 0.9, 1.7, 1.3, 1.6, 0.5, DARK); put(0, 0.8, 2.0, 0.9, 1, 0.1, 0xff8a3a, { glow: true, ink: 0 });
      } else {
        // A tank on legs, with a gauge that has opinions.
        for (const a of [-1, 1]) for (const b of [-1, 1]) put(a * 1.3, 1, b * 1.3, 0.24, 2, 0.24, DARK);
        g.cyl(x, 3.4 * k, z, 2 * k, 2 * k, 3 * k, 9, 0x58a48c).cyl(x, 5.3 * k, z, 2 * k, 0.5 * k, 0.9 * k, 9, 0xc08a44); for (const y of [2.3, 4.4]) g.cyl(x, y * k, z, 2.08 * k, 2.08 * k, 0.24 * k, 9, 0xc08a44);
        put(0, 3.5, 2.0, 1, 1, 0.2, 0xf2ead8); put(0.12, 3.6, 2.13, 0.1, 0.5, 0.05, 0xc8503a, { rz: -0.6, ink: 0 });
      }
      break;
    default:
      if (n % 2 === 0) {
        // Where one came down. It is still lit.
        for (let t = 0; t < 11; t++) { const a = t * 0.571; g.box(x + Math.sin(a) * 3.1 * k, 0.4 * k, z + Math.cos(a) * 3.1 * k, 1.8 * k, (0.8 + rand(t + i) * 0.9) * k, 1 * k, s.land.rock, { ry: a, taper: 0.6, rx: 0.3 }); }
        g.ball(x, 1.2 * k, z, 1.3 * k, 1.3 * k, 1.3 * k, 0xfff2b0, { n: 6, glow: true }); for (let t = 0; t < 5; t++) { const a = t * 1.257; g.cyl(x + Math.sin(a) * 1.3 * k, (1.2 + Math.cos(a * 2) * 0.6) * k, z + Math.cos(a) * 1.3 * k, 0.4 * k, 0, 1.5 * k, 4, 0xffd878, { glow: true, ry: a, rx: 1.3 }); }
      } else {
        // Rings within rings, left running by whoever made them.
        put(0, 0.5, 0, 2, 1, 2, 0x5a4a8a, { taper: 0.7 }); put(0, 1.6, 0, 0.4, 1.6, 0.4, 0xd8a838);
        for (const [r, tilt, c] of [[2.9, 0.3, 0xd8a838], [2.1, -0.6, 0xc49aff]] as const) for (let t = 0; t < 14; t++) { const a = (t / 14) * Math.PI * 2; put(Math.sin(a) * r, 4.4 + Math.cos(a) * r, Math.sin(a) * r * tilt, r * 0.47, 0.18, 0.24, c, { rz: -a, glow: c !== 0xd8a838, ink: 0.03 }); }
        g.ball(x, 4.4 * k, z, 0.75 * k, 0.75 * k, 0.75 * k, light, { n: 7, glow: true });
      }
  }
}

/** What litters the ground out there. */
export function scatterFar(s: Station, n: number, on: (x: number, z: number) => Geo) {
  const key = s.land.key, c = s.centre!;
  for (let i = 0; i < n; i++) {
    const seed = i * 7 + s.land.id * 9000, a = rand(seed) * Math.PI * 2, d = Math.sqrt(rand(seed + 1)) * (FAR.r + 1), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
    if (Math.hypot(x - s.at.x, z - s.at.z) < WARD - 4 || Math.hypot(x - s.lair.x, z - s.lair.z) < 12 || Math.abs(bearings(s, x, z).side) < 2.6) continue;
    const g = on(x, z), big = rand(seed + 2), turn = seed;
    if (key === 'gold') {
      if (i % 11 === 0) g.ball(x, 0.3, z, 0.36, 0.3, 0.36, 0xe8802a, { n: 7 }).box(x, 0.62, z, 0.08, 0.16, 0.08, 0x5a7a3a, { ink: 0 });
      else if (i % 9 === 0) g.cyl(x, 0.55, z, 0.62, 0.62, 1.1, 8, 0xe0b040, { rz: Math.PI / 2, ry: turn });
      else for (let k = 0; k < 3; k++) g.box(x + (k - 1) * 0.3, 0.34 + big * 0.2, z + (k % 2) * 0.3, 0.44, 0.7 + big * 0.4, 0.07, [0xe8c060, 0xd8a840, 0xf0d080][k], { taper: 0.15, ink: 0, ry: turn + k });
    } else if (key === 'glass') {
      if (i % 8 === 0) g.cyl(x, 0.1, z, 0.34 + big * 0.2, 0.02, 0.24, 7, [0xff9aa0, 0xffd0a0, WHITE][i % 3], { ry: turn, ink: 0.03 });
      else if (i % 13 === 0) g.box(x, 0.12, z, 0.26, 0.18, 2 + big * 1.4, 0xb09a7a, { ry: turn });
      else if (i % 5 === 0) g.cyl(x, 0.3, z, 0.12, 0.2, 0.6, 5, 0xff7f86, { ink: 0 }).cyl(x + 0.24, 0.24, z + 0.1, 0.08, 0.16, 0.46, 5, 0xffa0b0, { ink: 0, rz: -0.4 }).cyl(x - 0.2, 0.2, z, 0.07, 0.14, 0.4, 5, 0xff7f86, { ink: 0, rz: 0.4 });
      else g.box(x, 0.24, z, 0.36, 0.5, 0.06, 0x9ac08a, { taper: 0.1, ink: 0, ry: turn }).box(x + 0.16, 0.2, z, 0.3, 0.4, 0.06, 0x7fb08a, { taper: 0.1, ink: 0, ry: turn + 1.2 });
    } else if (key === 'storm') {
      if (i % 9 === 0) g.cyl(x, 0.4 + big * 0.5, z, 0.2 + big * 0.14, 0, 0.8 + big, 5, 0x9ad8ff, { glow: true, ry: turn, rz: (big - 0.5) * 0.5 });
      else if (i % 3 === 0) g.box(x, 0.16, z, 0.5 + big * 0.7, 0.34 + big * 0.4, 0.4 + big * 0.5, s.land.rock, { ry: turn, taper: 0.6, ink: 0 });
      else g.box(x + 0.1, 0.16, z, 0.5, 0.36, 0.07, i % 2 ? 0x6a5a8a : 0x5a7088, { taper: 0.2, ink: 0, ry: turn, rz: -0.35 });
    } else if (key === 'brass') {
      if (i % 5 === 0) { const r = 0.4 + big * 0.5; g.cyl(x, 0.08, z, r, r, 0.14, 8, i % 2 ? 0xc08a44 : 0x58a48c, { ry: turn, rx: (big - 0.5) * 0.3 }).cyl(x, 0.17, z, r * 0.4, r * 0.4, 0.06, 6, DARK, { ink: 0 }); }
      else if (i % 11 === 0) g.cyl(x, 0.22, z, 0.22, 0.22, 2 + big * 1.6, 7, 0xb07a3c, { rz: Math.PI / 2, ry: turn });
      else if (i % 7 === 0) g.plate(ring(0.7 + big * 0.5, 7, x, z), -0.004, DARK).box(x, 0.02, z, 0.9, 0.04, 0.1, 0xffa040, { glow: true, ink: 0, ry: turn });
      else g.box(x, 0.1, z, 0.2 + big * 0.24, 0.16, 0.2, [0xb07a3c, 0x665850, 0x4c8272][i % 3], { ry: turn, ink: 0 });
    } else if (i % 10 === 0) g.plate(ring(0.9 + big * 1.6, 9, x, z, 0.3), -0.005, 0x2a2048).plate(ring(0.4 + big * 0.8, 7, x, z, 0.3), -0.004, 0x9a7ae0);
    else if (i % 3 === 0) g.cyl(x, 0.26 + big * 0.3, z, 0.12 + big * 0.1, 0, 0.5 + big * 0.6, 4, s.land.leaf[i % 3], { glow: true, ink: 0, ry: turn, rz: (big - 0.5) * 0.7 });
    else g.box(x, 0.2, z, 0.06, 0.4, 0.06, 0x8f7fc8, { ink: 0 }).box(x, 0.44, z, 0.2, 0.2, 0.2, [0xfff2b0, 0xff9ad0, 0x7fe0e8][i % 3], { glow: true, ink: 0, rz: 0.78, ry: turn });
  }
}
