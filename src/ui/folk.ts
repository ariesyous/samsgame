/** What each trade is good for to you, and the little sign that stands for it: over a head, on the maps and in the lists. */
import type { Actor, Job, World } from '../sim/types';

export interface Sign { path: string; color: string }
export interface Trade { name: string; does: string; /** Only those who do something for you have one. */ sign?: Sign }
export const TRADES: Record<Job, Trade> = {
  trader: { name: 'Trader', does: 'buys your gear, sells gear and draughts', sign: { color: '#a8641c', path: 'M8 1h8l-2.5 5h-3zM9.5 7.5h5C19 10.5 21 14 21 17.5a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5C3 14 5 10.5 9.5 7.5z' } },
  smith: { name: 'Smith', does: 'forges and tempers gear, and buys it', sign: { color: '#3d4a66', path: 'M1 6h7V4h15c0 5-4 8-8 8v3l4 3v3H6v-3l4-3v-3C5 12 1 10 1 6z' } },
  healer: { name: 'Healer', does: 'brews draughts from your herbs', sign: { color: '#d9333b', path: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z' } },
  guard: { name: 'Guard', does: 'fights beside you' },
  farmer: { name: 'Farmer', does: 'keeps the village fed' },
  woodcutter: { name: 'Woodcutter', does: 'works the forest' },
};
export const SERVICES = (Object.keys(TRADES) as Job[]).filter((j) => TRADES[j].sign);

export const signSvg = (s: Sign) => `<svg class="sign" viewBox="0 0 24 24" fill="${s.color}" aria-hidden="true"><path d="${s.path}"/></svg>`;

/** The trade of someone alive and willing to deal with you. Null for anyone else. */
export const tradeOf = (a: Actor): Trade | null => (a.job && a.persona && !a.dead && a.kind === 'villager' && (a.side === 'village' || a.outlaw) && a.state !== 'held' && !a.downT && !a.provoked ? TRADES[a.job] : null);
/** What can be had in a place: the village, or one of the lands. */
export const servicesAt = (w: World, land: number | undefined) => SERVICES.filter((j) => w.actors.some((a) => a.job === j && a.land === land && tradeOf(a)));

const shapes = new Map<Sign, Path2D>();
/** The same sign on a map: a pale plate with the shape on it, `r` pixels from middle to edge. */
export function drawSign(g: CanvasRenderingContext2D, s: Sign, x: number, y: number, r: number) {
  let shape = shapes.get(s);
  if (!shape) shapes.set(s, (shape = new Path2D(s.path)));
  g.fillStyle = '#fff6e0'; g.strokeStyle = '#1b1b2f'; g.lineWidth = Math.max(1, r * 0.2);
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
  g.save(); g.translate(x - r * 0.68, y - r * 0.68); g.scale((r * 1.36) / 24, (r * 1.36) / 24); g.fillStyle = s.color; g.fill(shape); g.restore();
}
