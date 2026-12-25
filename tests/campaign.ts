import { expect } from 'vitest';
import { itemName } from '../src/sim/items';
import { openQuests } from '../src/sim/life';
import { rankOf } from '../src/sim/paths';
import { CHAPTERS, favoursDone } from '../src/sim/rpg';
import { byId, DAY, living, TICK, type World } from '../src/sim/types';
import { addPlayer, createWorld, step } from '../src/sim/world';
import { bot } from './bot';

export function sound(w: World) {
  const ids = w.actors.map((a) => a.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const v of Object.values(w.village)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); }
  for (const q of openQuests(w)) { if (q.kind === 'rescue' || q.kind === 'bounty') expect(byId(w, q.target)).toBeTruthy(); }
}

/** One world, from the first morning to the last boss. Each lives in a file of its own, so they run side by side. */
export function campaign(seed: string, cruel = false) {
  const w = createWorld(seed), p = addPlayer(w, 0, 'Bot');
  let was = 0, downs = 0;
  for (let n = 0; n < (DAY * 60) / TICK && w.chapter <= CHAPTERS.length; n++) {
    step(w, { 0: bot(w, n, 0, cruel) });
    for (const e of w.events) if (e.k === 'down' && !e.id) downs++;
    w.events = [];
    if (w.chapter !== was) { was = w.chapter; console.log(seed, cruel ? 'cruel' : 'kind', 'chapter', was, 'day', w.time.toFixed(1), 'level', p.level, 'hp', p.max, 'coin', p.coin, 'trust', p.trust, 'dread', p.dread, 'downs', downs, 'village', JSON.stringify(w.village), 'weapon', p.gear.weapon && itemName(p.gear.weapon)); }
  }
  expect({ seed, chapter: w.chapter, step: w.step }).toEqual({ seed, chapter: CHAPTERS.length + 1, step: 0 });
  expect(favoursDone(w)).toBeGreaterThanOrEqual(18); expect(w.ways).toHaveLength(11); expect(living(w).length).toBeGreaterThan(0); sound(w);
  // Whichever way it is played, it pays: the same strength at the end, and the last rank of one path or the other.
  expect(rankOf(p, cruel ? 'dread' : 'trust')).toBe(5);
  expect(p.level).toBeGreaterThanOrEqual(50); expect(p.level).toBeLessThanOrEqual(75);
  expect(p.gear.weapon!.tier).toBeGreaterThanOrEqual(12); expect(p.coin).toBeGreaterThan(20000);
  return { w, p, downs };
}
