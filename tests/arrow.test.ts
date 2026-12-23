import { describe, expect, it } from 'vitest';
import { makeMap } from '../src/sim/gen';
import { CHAPTERS, questOf, stepSpot, taleOf } from '../src/sim/rpg';
import { dist, NO_INPUT, type Player, type Point, TICK, type World } from '../src/sim/types';
import { addPlayer, createWorld, step } from '../src/sim/world';

const stand = (p: Player, at: Point) => { p.x = at.x; p.z = at.z; };
const wait = (w: World, seconds: number) => { for (let i = 0; i < seconds / TICK; i++) step(w, { 0: NO_INPUT }); };

/** Chapter 7, half way through the favour that sends you after ten ash knights. */
function hunting(seed: string) {
  const w = createWorld(seed), p = addPlayer(w, 0, 'Ash'), m = makeMap(w.seed);
  w.chapter = 7; w.step = CHAPTERS[6].steps.findIndex((s) => s.k === 'help');
  const giver = w.actors.find((a) => taleOf(a)?.parts.some((q) => q.task.k === 'hunt' && q.task.foe === 'cinder'))!;
  const part = taleOf(giver)!.parts.findIndex((q) => q.task.k === 'hunt' && q.task.foe === 'cinder');
  w.stories[giver.id] = { stage: part * 2 + 1, have: 5 };
  p.max = p.hp = 1e9; w.ways.push('cinder'); stand(p, m.stations[3].at);
  return { w, p, m, giver };
}
const knights = (w: World) => w.actors.filter((a) => a.kind === 'cinder' && !a.dead);
/** Come up to a spot from a way off, as a walker would, so that whatever lives there has turned up. */
function approach(w: World, p: Player, at: Point) {
  const away = Math.hypot(at.x, at.z);
  stand(p, { x: at.x - (at.x / away) * 45, z: at.z - (at.z / away) * 45 }); wait(w, 2.5);
}

describe('the gold arrow on a hunt', () => {
  for (const seed of ['EMB2-7KQ4M', 'EMB2-SOUND', 'EMB2-4K338', 'EMB2-AAAAA']) {
    it(`always leads to something to kill, camp after camp (${seed})`, () => {
      const { w, p, giver } = hunting(seed);
      expect(questOf(w, giver, p)!.state).toBe('doing');
      for (let round = 0; round < 6; round++) {
        approach(w, p, stepSpot(w, p)!);
        const spot = stepSpot(w, p)!;
        expect(knights(w).some((a) => dist(a, spot) < 12), `round ${round + 1}`).toBe(true);
        // Stand in the middle of them and put them all down.
        stand(p, spot);
        for (const a of knights(w)) if (dist(a, p) < 40) a.dead = true;
        wait(w, 2.5);
      }
    });
  }
});
