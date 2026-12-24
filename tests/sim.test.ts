import { describe, expect, it } from 'vitest';
import { cleanSeed, isWater, makeMap, POOL_RIM } from '../src/sim/gen';
import { openQuests } from '../src/sim/life';
import { CHAPTERS, favoursDone } from '../src/sim/rpg';
import { parse, serialize } from '../src/sim/save';
import { byId, Btn, DAY, living, NO_INPUT, TICK, type World } from '../src/sim/types';
import { addPlayer, advanceTime, createWorld, move, step } from '../src/sim/world';
import { bot, forget } from './bot';

const SEEDS = Array.from({ length: 40 }, (_, i) => cleanSeed(`T${String(i).padStart(4, '0').replace(/[01]/g, 'A')}`));
/** Whole days pass, raids and all. */
const run = (w: World, days: number) => { for (let i = 0; i < days; i++) { advanceTime(w, 1); w.events = []; } };

function sound(w: World) {
  const ids = w.actors.map((a) => a.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const v of Object.values(w.village)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); }
  for (const q of openQuests(w)) { if (q.kind === 'rescue' || q.kind === 'bounty') expect(byId(w, q.target)).toBeTruthy(); }
}

describe('seeds', () => {
  it('reads codes however they are typed', () => {
    expect(cleanSeed('emb2-7kq4m')).toBe('EMB2-7KQ4M');
    expect(cleanSeed('7kq4m')).toBe('EMB2-7KQ4M');
    expect(cleanSeed('no')).toBe('');
  });
  it('gives the same start to the same code, and a different one to another', () => {
    const a = createWorld('EMB2-7KQ4M'), b = createWorld('EMB2-7KQ4M'), c = createWorld('EMB2-7KQ4N');
    expect(serialize(a)).toBe(serialize(b));
    expect(a.actors.map((x) => x.name)).not.toEqual(c.actors.map((x) => x.name));
  });
  it('lays out every valley with dry landmarks and four AI folk with stories', () => {
    for (const seed of SEEDS) {
      const m = makeMap(seed), w = createWorld(seed);
      for (const p of Object.values(m.places)) expect(isWater(m, p.x, p.z)).toBe(false);
      const ai = w.actors.filter((a) => a.ai);
      expect(ai).toHaveLength(4);
      for (const a of ai) expect(a.persona!.backstory.length).toBeGreaterThan(30);
      expect(living(w)).toHaveLength(12);
      expect(w.actors.filter((a) => a.land !== undefined)).toHaveLength(30);
    }
  });
});

describe('the living village', () => {
  it('stays sound over long stretches, and neither always falls nor always thrives', () => {
    let fallen = 0, thriving = 0, deserted = 0, deaths = 0;
    for (const seed of SEEDS) {
      const w = createWorld(seed);
      run(w, 40); sound(w);
      if (w.chronicle.some((e) => e.text.includes('wagon train'))) fallen++;
      else if (living(w).length >= 10 && w.village.morale > 70) thriving++;
      deserted += w.chronicle.filter((e) => e.text.includes('joined the bandits')).length;
      deaths += w.actors.filter((a) => a.dead).length;
    }
    console.log({ fallen, thriving, deserted, deaths });
    expect(fallen).toBeLessThan(SEEDS.length * 0.7);
    expect(thriving).toBeLessThan(SEEDS.length * 0.8);
    expect(deserted).toBeGreaterThan(0);
  });
  it('keeps the dead dead', () => {
    const w = createWorld(SEEDS[1]);
    const a = living(w)[0]; a.dead = true; a.hp = 0;
    run(w, 20);
    expect(byId(w, a.id)!.dead).toBe(true);
    expect(living(w).some((x) => x.name === a.name)).toBe(false);
  });
});

describe('playing', () => {
  it('can be played from the first morning to the last boss', () => {
    for (const seed of ['EMB2-ABCDE', 'EMB2-PQRST']) {
      const w = createWorld(seed); const p = addPlayer(w, 0, 'Bot');
      let was = '';
      const t0 = Date.now();
      for (let n = 0; n < (DAY * 60) / TICK && w.chapter <= CHAPTERS.length; n++) {
        step(w, { 0: bot(w, n) }); w.events = [];
        const now = `${w.chapter}.${w.step}`;
        if (now !== was) { was = now; console.log(seed, now, 'day', w.time.toFixed(1), 'level', p.level, 'hp', p.max, 'weapon', p.gear.weapon?.tier, 'armour', p.gear.armour?.tier, 'potions', p.potions, 'coin', p.coin, 's', ((Date.now() - t0) / 1000).toFixed(0)); }
      }
      expect({ seed, chapter: w.chapter, step: w.step }).toEqual({ seed, chapter: CHAPTERS.length + 1, step: 0 });
      expect(favoursDone(w)).toBeGreaterThanOrEqual(18); expect(w.ways).toHaveLength(11); sound(w);
    }
  }, 400000);
  it('brings a fallen player back with a penalty', () => {
    const w = createWorld(SEEDS[2]); const p = addPlayer(w, 0, 'Ash');
    p.coin = 50; p.mats.wood = 7; p.x = 20; p.z = 20; p.hp = 0; p.downT = 0.1;
    const t = w.time;
    for (let i = 0; i < 10; i++) step(w, { 0: NO_INPUT });
    expect(p.hp).toBe(p.max); expect(p.coin).toBe(0); expect(p.pack?.coin).toBe(50); expect(p.pack?.mats.wood).toBe(7); expect(p.mats.wood).toBe(0); expect(w.time - t).toBeGreaterThanOrEqual(0.5);
  });
  it('lets a friend revive one who is down', () => {
    const w = createWorld(SEEDS[3]); const a = addPlayer(w, 0, 'Ash'), b = addPlayer(w, 1, 'Bo');
    w.actors = w.actors.filter((x) => x.side === 'village');
    a.hp = 0; a.downT = 10; b.x = a.x + 1; b.z = a.z;
    for (let i = 0; i < 75; i++) step(w, { 1: { ...NO_INPUT, buttons: Btn.Use } });
    expect(a.downT).toBeLessThanOrEqual(0); expect(a.hp).toBeGreaterThan(0); expect(a.weakT).toBeLessThanOrEqual(0);
  });
  it('saves and loads without loss, and refuses junk', () => {
    const w = createWorld(SEEDS[4]); addPlayer(w, 0, 'Ash');
    for (let n = 0; n < 1200; n++) step(w, { 0: bot(w, n) });
    const back = parse(serialize(w))!; forget(w);
    for (let n = 1200; n < 1800; n++) { step(w, { 0: bot(w, n) }); step(back, { 0: bot(back, n) }); }
    expect(serialize(back)).toBe(serialize(w));
    expect(parse('{"v":2}')).toBeNull(); expect(parse(serialize(w).replace('"v":4', '"v":1'))).toBeNull(); expect(parse('nonsense')).toBeNull();
  });
});

describe('the river', () => {
  const seeds = ['EMB2-ABCDE', 'EMB2-PQRST', 'EMB2-4K338', 'EMB2-7KQ4M'];
  it('stops you everywhere it is drawn, out to the far side of both pools', () => {
    for (const seed of seeds) {
      const m = makeMap(seed), { dx, dz, lo, hi, half, end, pools, pool } = m.river;
      for (let c = half + 0.5; c <= end; c += 0.5) for (const side of [-c, c]) for (const a of [lo + 0.1, (lo + hi) / 2, hi - 0.1]) expect(isWater(m, dx * a + dz * side, dz * a - dx * side)).toBe(true);
      for (const p of pools) for (let turn = 0; turn < 6.28; turn += 0.2) for (const r of [0, pool / 2, pool]) expect(isWater(m, p.x + Math.sin(turn) * r, p.z + Math.cos(turn) * r)).toBe(true);
    }
  });
  it('has nothing to gather, open or fight standing in it', () => {
    for (const seed of seeds) {
      const m = makeMap(seed);
      for (const p of [...m.nodes, ...m.chests, ...m.camps, ...m.trees, ...m.rocks]) expect(isWater(m, p.x, p.z)).toBe(false);
    }
  });
  it('cannot be walked into, and lets out anyone left in it', () => {
    for (const seed of seeds) {
      const m = makeMap(seed), { pool } = m.river;
      for (const p of m.river.pools) {
        for (let turn = 0; turn < 6.28; turn += 0.4) {
          const b = { x: p.x + Math.sin(turn) * (pool + 4), z: p.z + Math.cos(turn) * (pool + 4) };
          for (let i = 0; i < 120; i++) { move(m, b, -Math.sin(turn) * 0.25, -Math.cos(turn) * 0.25); expect(Math.hypot(b.x - p.x, b.z - p.z)).toBeGreaterThanOrEqual(pool + POOL_RIM - 0.05); }
        }
        const stuck = { x: p.x + 1, z: p.z };
        move(m, stuck, 0.1, 0);
        expect(isWater(m, stuck.x, stuck.z)).toBe(false);
      }
    }
  });
});
