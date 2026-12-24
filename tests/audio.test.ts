import { describe, expect, it } from 'vitest';
import { SOUNDS, type Spec } from '../src/audio/list';
import { deathOf, sceneFor } from '../src/audio/scene';
import { makeMap } from '../src/sim/gen';
import { LANDS } from '../src/sim/lands';
import { BOSSES } from '../src/sim/types';
import { addPlayer, createWorld } from '../src/sim/world';

const setup = () => {
  const w = createWorld('EMB2-SOUND');
  addPlayer(w, 0, 'Ada');
  // Morning, with no old things about.
  w.time = 0.2; w.actors = w.actors.filter((a) => !(BOSSES as readonly string[]).includes(a.kind));
  return w;
};

describe('audio', () => {
  it('plays the village by day, hushes at night and takes up arms in a fight', () => {
    const w = setup(), home = { x: 2, z: 2 };
    expect(sceneFor(w, home, false)).toMatchObject({ music: 'music-village', amb: 'amb-day' });
    expect(sceneFor(w, home, true).music).toBe('music-combat');
    w.time = 0.8;
    expect(sceneFor(w, home, false)).toMatchObject({ music: 'music-night', amb: 'amb-night' });
  });

  it('gives each land its own sound', () => {
    const w = setup();
    for (const s of makeMap(w.seed).stations) {
      const scene = sceneFor(w, s.at, false);
      expect(SOUNDS[scene.music].sort).toBe('music'); expect(SOUNDS[scene.amb!].sort).toBe('loop');
      expect(scene.music).not.toBe('music-village');
      if (!s.land.far) expect(scene).toMatchObject({ music: `music-${s.land.key}`, amb: `amb-${s.land.key}` });
    }
  });

  it('crackles by the hearth and not out in the open', () => {
    const w = setup();
    expect(sceneFor(w, { x: 1, z: 1 }, false).fire).toBe(1);
    expect(sceneFor(w, { x: 40, z: 40 }, false).fire).toBe(0);
  });

  it('names a real sound for every death, and loops no longer than one take can cover', () => {
    for (const k of ['wolf', 'bandit', 'hollow', 'spider', 'yeti', ...LANDS.flatMap((l) => l.mobs), ...BOSSES] as const) expect(SOUNDS[deathOf(k)]).toBeDefined();
    for (const s of Object.values(SOUNDS) as Spec[]) if (s.sort === 'loop') expect(s.seconds).toBeLessThanOrEqual(26);
  });
});
