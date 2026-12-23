/** The world drawn flat: the small round map in the corner, and the big one you open with M. */
import { type GameMap, makeMap } from '../sim/gen';
import { openQuests } from '../sim/life';
import { chestShut, nodeOpen, questOf, stepSpot } from '../sim/rpg';
import { byId, isBoss, type Player, type Point, RADIUS, VALLEY, type World } from '../sim/types';
import { waystones } from '../sim/world';

const css = (c: number) => '#' + c.toString(16).padStart(6, '0');
const SIZE = 1024, SPAN = RADIUS + 16;
/** World position to a pixel on the painted map. North, +z, is up. */
export const toMap = (p: Point, size: number) => ({ x: (0.5 + p.x / (SPAN * 2)) * size, y: (0.5 - p.z / (SPAN * 2)) * size });

const painted = new Map<string, HTMLCanvasElement>();
/** The land itself, which never changes, painted once per world. */
export function paintMap(seed: string): HTMLCanvasElement {
  let c = painted.get(seed);
  if (c) return c;
  const m = makeMap(seed), k = SIZE / (SPAN * 2);
  c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  const at = (p: Point) => toMap(p, SIZE);
  const dot = (p: Point, r: number, col: string) => { const q = at(p); g.fillStyle = col; g.beginPath(); g.arc(q.x, q.y, r * k, 0, 7); g.fill(); };
  const line = (a: Point, b: Point, w: number, col: string) => { const p = at(a), q = at(b); g.strokeStyle = col; g.lineWidth = w * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); };
  const on = (angle: number, r: number): Point => ({ x: Math.sin(angle) * r, z: Math.cos(angle) * r });

  g.save(); g.beginPath(); g.arc(SIZE / 2, SIZE / 2, (RADIUS + 8) * k, 0, 7); g.clip();
  // Each land is a wedge of its own colour around the valley.
  for (const s of m.stations) {
    g.fillStyle = css(s.land.ground); g.beginPath(); g.moveTo(SIZE / 2, SIZE / 2);
    for (let i = 0; i <= 12; i++) { const q = at(on(s.angle - Math.PI / 5 + (i / 12) * (Math.PI * 2 / 5), SPAN)); g.lineTo(q.x, q.y); }
    g.closePath(); g.fill();
  }
  dot({ x: 0, z: 0 }, VALLEY + 8, '#86b45a');
  const P = m.places;
  dot(P.forest, 27, '#567e46'); dot(P.quarry, 16, '#a8a092'); dot(P.ruins, 11, '#9a9a86'); dot(P.camp, 12, '#9a7a58'); dot(P.hearth, 12, '#c9a878');
  for (const p of [P.farm, P.forest, P.quarry, P.ruins, m.river.near]) line(P.hearth, p, 2.4, '#bd9c6e');
  line(m.river.far, P.camp, 2.4, '#a8865c');
  // The roads out: hearth to waystation to lair.
  for (const s of m.stations) { line(on(s.angle, 60), s.at, 3, css(s.land.road)); line(s.at, s.lair, 3, css(s.land.road)); dot(s.at, 13, css(s.land.patch)); dot(s.lair, 14, css(s.land.patch)); }
  for (const f of m.fields) { const q = at({ x: f.x - f.w / 2, z: f.z + f.d / 2 }); g.fillStyle = '#d8b84a'; g.fillRect(q.x, q.y, f.w * k, f.d * k); }
  const { dx, dz, lo, hi, bridge, end } = m.river, mid = (lo + hi) / 2;
  line({ x: dx * mid + dz * end, z: dz * mid - dx * end }, { x: dx * mid - dz * end, z: dz * mid + dx * end }, hi - lo, '#2f8fa8');
  for (const p of m.river.pools) dot(p, m.river.pool + 0.5, '#2f8fa8');
  dot(bridge, 4, '#a87848');
  const tree = (p: GameMap['trees'][number]) => dot(p, 1.4 * p.s, p.land === undefined ? '#3f6e42' : css(m.stations[p.land].land.leaf[0]));
  m.trees.forEach(tree);
  for (const r of m.rocks) dot(r, r.r, r.land === undefined ? '#8f8c96' : css(m.stations[r.land].land.rock));
  // Mountains, each with a lit side.
  for (const p of m.peaks) {
    const q = at(p), r = p.r * k * 1.15;
    g.fillStyle = '#5a5566'; g.beginPath(); g.moveTo(q.x - r, q.y + r * 0.7); g.lineTo(q.x, q.y - r); g.lineTo(q.x + r, q.y + r * 0.7); g.closePath(); g.fill();
    g.fillStyle = '#b9b4c4'; g.beginPath(); g.moveTo(q.x - r * 0.4, q.y - r * 0.25); g.lineTo(q.x, q.y - r); g.lineTo(q.x + r * 0.4, q.y - r * 0.25); g.closePath(); g.fill();
  }
  for (const b of m.buildings) { const q = at({ x: b.x - b.w / 2, z: b.z + b.d / 2 }); g.fillStyle = css(b.kind === 'ruin' ? 0x70737e : b.roof); g.fillRect(q.x, q.y, b.w * k, b.d * k); }
  g.restore();
  g.strokeStyle = '#1b1b2f'; g.lineWidth = 6; g.beginPath(); g.arc(SIZE / 2, SIZE / 2, (RADIUS + 8) * k, 0, 7); g.stroke();
  painted.set(seed, c);
  if (painted.size > 3) painted.delete(painted.keys().next().value!);
  return c;
}

type Draw = (p: Point, shape: 'dot' | 'square' | 'star' | 'cross', r: number, col: string) => void;

/** Everything that moves or changes, drawn over the land. `scale` sizes the marks in pixels. */
function marks(g: CanvasRenderingContext2D, w: World, me: Player, at: (p: Point) => { x: number; y: number }, scale: number, detail: boolean) {
  const m = makeMap(w.seed);
  const draw: Draw = (p, shape, r, col) => {
    const q = at(p), s = r * scale;
    g.fillStyle = col; g.strokeStyle = '#1b1b2f'; g.lineWidth = Math.max(1, scale * 0.6);
    g.beginPath();
    if (shape === 'square') g.rect(q.x - s, q.y - s, s * 2, s * 2);
    else if (shape === 'dot') g.arc(q.x, q.y, s, 0, 7);
    else if (shape === 'star') { for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, d = i % 2 ? s * 0.45 : s; g.lineTo(q.x + Math.sin(a) * d, q.y - Math.cos(a) * d); } g.closePath(); }
    else { g.moveTo(q.x - s, q.y - s); g.lineTo(q.x + s, q.y + s); g.moveTo(q.x + s, q.y - s); g.lineTo(q.x - s, q.y + s); g.lineWidth = scale * 1.6; g.strokeStyle = col; g.stroke(); return; }
    g.fill(); if (r >= 2.5) g.stroke();
  };
  const res = { wood: '#b07a48', stone: '#e0e0e8', iron: '#ff9a4a', herb: '#d8ffd0', shard: '#c49aff', silk: '#f4ecff', scale: '#6fe0b0', frost: '#bfe6ff', obsidian: '#8a5ab8', bone: '#fff2cc' };
  for (const n of w.nodes) if (nodeOpen(w, n)) draw(n, 'square', detail ? 0.9 : 0.8, res[n.kind]);
  if (detail) m.chests.forEach((c, i) => { if (chestShut(w, i)) draw(c, 'square', 2.6, '#f6bf26'); });
  for (const a of w.actors) {
    if (a.dead) continue;
    const big = isBoss(a.kind) ? 5 : a.bounty !== undefined ? 4 : a.raid ? 2.5 : 1.4;
    draw(a, isBoss(a.kind) ? 'star' : 'square', big, a.bounty !== undefined ? '#ff8a3a' : a.side === 'village' ? '#fff6e0' : a.side === 'bandit' ? '#d9483b' : isBoss(a.kind) ? '#ff4a3a' : '#2e2c3a');
  }
  // What your missions and favours want, and who is waiting on you.
  for (const q of openQuests(w)) { const t = q.kind === 'hunt' ? m.places.forest : q.kind === 'retrieve' ? (q.carrier === me.slot ? byId(w, q.giver) : q.spot) : q.kind === 'defend' ? q.spot : byId(w, q.target); if (t) draw(t, 'dot', 3, '#4fe0ff'); }
  for (const st of Object.values(w.stories)) if (st.at && st.carrier === undefined) draw(st.at, 'dot', 3, '#4fe0ff');
  for (const b of w.bounties) if (b.taken && b.spot) draw(b.spot, 'cross', 4, '#ff8a3a');
  for (const a of w.actors) { const q = !a.dead && a.persona ? questOf(w, a, me) : null; if (q && q.state !== 'doing') draw(a, 'dot', 2.8, '#4fe0ff'); }
  for (const s of waystones(m)) draw(s, 'star', detail ? 6 : 4.5, w.ways.includes(s.key) ? '#4fe0ff' : '#8c8f98');
  if (me.pack) draw(me.pack, 'cross', 4, '#e070e0');
  const goal = stepSpot(w, me);
  if (goal) draw(goal, 'dot', 5, '#f6bf26');
}

/** A player's heading, pointing the way they face. */
function arrow(g: CanvasRenderingContext2D, q: { x: number; y: number }, facing: number, s: number, col: string, edge: number) {
  g.save(); g.translate(q.x, q.y); g.rotate(facing); g.fillStyle = col; g.strokeStyle = '#1b1b2f'; g.lineWidth = edge;
  g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.75, s * 0.8); g.lineTo(-s * 0.75, s * 0.8); g.closePath(); g.fill(); g.stroke(); g.restore();
}

/** You on the big map: a ring that keeps beating, and the word, so nothing on the map can swallow you. */
function youAreHere(g: CanvasRenderingContext2D, me: Player, q: { x: number; y: number }, scale: number) {
  const ring = (r: number) => {
    for (const [width, col] of [[6, '#1b1b2f'], [3, '#fff']] as const) { g.strokeStyle = col; g.lineWidth = width * scale; g.beginPath(); g.arc(q.x, q.y, r * scale, 0, 7); g.stroke(); }
  };
  const beat = (performance.now() % 1200) / 1200;
  g.globalAlpha = 1 - beat; ring(17 + beat * 24); g.globalAlpha = 1;
  ring(17);
  arrow(g, q, me.facing, 11 * scale, '#ff4fd8', 2.5 * scale);
  g.textAlign = 'center'; g.lineJoin = 'round'; g.font = `bold ${Math.round(16 * scale)}px Impact, 'Arial Black', sans-serif`;
  g.lineWidth = 5 * scale; g.strokeStyle = '#1b1b2f'; g.fillStyle = '#fff';
  g.strokeText('YOU', q.x, q.y + 35 * scale); g.fillText('YOU', q.x, q.y + 35 * scale);
}

/** The corner map: what is around you. */
export function drawMini(canvas: HTMLCanvasElement, w: World, me: Player) {
  const g = canvas.getContext('2d')!, size = canvas.width, half = size / 2, view = 62;
  const land = paintMap(w.seed), k = SIZE / (SPAN * 2), here = toMap(me, SIZE);
  const zoom = half / view;
  g.clearRect(0, 0, size, size);
  g.save(); g.beginPath(); g.arc(half, half, half, 0, 7); g.clip();
  g.drawImage(land, here.x - view * k, here.y - view * k, view * 2 * k, view * 2 * k, 0, 0, size, size);
  const at = (p: Point) => ({ x: half + (p.x - me.x) * zoom, y: half - (p.z - me.z) * zoom });
  marks(g, w, me, at, 1, false);
  for (const p of w.players) if (p !== me) arrow(g, at(p), p.facing, 5, '#2f8fd0', 1.2);
  arrow(g, at(me), me.facing, 6, '#fff', 1.2);
  // The next step stays on the rim when it is out of sight.
  const goal = stepSpot(w, me);
  if (goal) {
    const dx = goal.x - me.x, dz = goal.z - me.z, d = Math.hypot(dx, dz);
    if (d > view - 5) { g.fillStyle = '#f6bf26'; g.strokeStyle = '#1b1b2f'; g.lineWidth = 2; g.beginPath(); g.arc(half + (dx / d) * (half - 7), half - (dz / d) * (half - 7), 5, 0, 7); g.fill(); g.stroke(); }
  }
  g.restore();
}

/** The whole world, with names on it. */
export function drawWorld(canvas: HTMLCanvasElement, w: World, me: Player, picked: string) {
  const g = canvas.getContext('2d')!, size = canvas.width, m = makeMap(w.seed);
  g.clearRect(0, 0, size, size);
  g.drawImage(paintMap(w.seed), 0, 0, size, size);
  const at = (p: Point) => toMap(p, size), scale = size / 640;
  marks(g, w, me, at, scale, true);
  const label = (p: Point, text: string, sub: string, dy: number, col = '#fff6e0') => {
    const q = at(p);
    g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = '#1b1b2f'; g.fillStyle = col;
    g.font = `bold ${Math.round(15 * scale)}px Impact, 'Arial Black', sans-serif`; g.lineWidth = 4 * scale;
    g.strokeText(text, q.x, q.y + dy * scale); g.fillText(text, q.x, q.y + dy * scale);
    if (!sub) return;
    g.font = `bold ${Math.round(10 * scale)}px 'Trebuchet MS', sans-serif`; g.lineWidth = 3 * scale; g.fillStyle = '#e8e0cc';
    g.strokeText(sub, q.x, q.y + (dy + 12) * scale); g.fillText(sub, q.x, q.y + (dy + 12) * scale);
  };
  label(m.places.hearth, 'Emberwick', '', -28, '#f6bf26');
  for (const [key, name] of [['forest', 'Forest'], ['quarry', 'Quarry'], ['ruins', 'Ruins'], ['camp', 'Bandit camp'], ['farm', 'Farms']] as const) label(m.places[key], name, '', 4);
  for (const s of m.stations) {
    const open = w.chapter >= s.land.chapter || w.ways.includes(s.land.key);
    label({ x: Math.sin(s.angle) * 176, z: Math.cos(s.angle) * 176 }, s.land.name, `Level ${s.land.level}+${open ? '' : ' · chapter ' + s.land.chapter}`, 0, open ? '#fff6e0' : '#b8b4c4');
    label(s.at, s.land.station, '', 22, w.ways.includes(s.land.key) ? '#4fe0ff' : '#c8c4d4');
  }
  const stone = waystones(m).find((s) => s.key === picked);
  if (stone) { const q = at(stone); g.strokeStyle = '#f6bf26'; g.lineWidth = 3 * scale; g.beginPath(); g.arc(q.x, q.y, 13 * scale, 0, 7); g.stroke(); }
  for (const p of w.players) if (p !== me) arrow(g, at(p), p.facing, 8 * scale, '#2f8fd0', 2 * scale);
  youAreHere(g, me, at(me), scale);
}

/** The waystone nearest to a tap on the big map, if one is close enough. `x,y` are 0..1 across the picture. */
export function stoneAt(seed: string, x: number, y: number): string {
  let best = '', bd = 0.05;
  for (const s of waystones(makeMap(seed))) { const q = toMap(s, 1), d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = s.key; } }
  return best;
}
