import { describe, expect, it } from 'vitest';
import { companionOf, notComing } from '../src/sim/company';
import { makeMap } from '../src/sim/gen';
import { makeItem } from '../src/sim/items';
import { playerKey } from '../src/sim/life';
import { command } from '../src/sim/orders';
import { CHAPTERS, currentStep, refit, stepNote, stepSpot } from '../src/sim/rpg';
import { minding, roadEnd } from '../src/sim/scenes';
import { parse, serialize } from '../src/sim/save';
import { type Actor, byId, dist, living, NO_INPUT, type Player, TICK, type World } from '../src/sim/types';
import { addPlayer, canTravel, createWorld, hurtActor, step } from '../src/sim/world';
import { bot } from './bot';

const run = (w: World, seconds: number) => { for (let i = 0; i < Math.round(seconds / TICK); i++) step(w, { 0: NO_INPUT }); };
const who = (w: World) => byId(w, w.scene!.who!)!;
/** A hero standing at the start of one of the staged steps, and strong enough for it. */
function at(k: 'walk' | 'hold', chapter: number, seed = 'EMB2-7KQ4M') {
  const w = createWorld(seed), p = addPlayer(w, 0, 'Ash'), m = makeMap(seed);
  w.chapter = chapter; w.step = CHAPTERS[chapter - 1].steps.findIndex((s) => s.k === k); w.ways = ['hearth', ...m.stations.map((s) => s.land.key)];
  const s = currentStep(w) as { land: number }, st = m.stations[s.land];
  p.level = 4 + chapter * 4; p.pending = p.level; p.potions = 4;
  for (const slot of ['weapon', 'helm', 'armour', 'charm'] as const) p.gear[slot] = makeItem(w, w.nextId++, { slot, tier: chapter, rarity: 2 });
  p.x = st.at.x; p.z = st.at.z - 2; refit(w, p); p.hp = p.max;
  return { w, p, m, st };
}
const play = (w: World, seconds: number, cruel = false) => { const { chapter, step: from } = w; let n = 0; while (w.chapter === chapter && w.step === from && n < seconds / TICK) step(w, { 0: bot(w, n++, 0, cruel) }); return n * TICK; };
const beside = (p: Player, a: Actor) => { p.x = a.x + 1; p.z = a.z; };

describe('the shout on the first morning', () => {
  const start = () => { const w = createWorld('EMB2-7KQ4M'), p = addPlayer(w, 0, 'Ash'); run(w, 0.2); return { w, p, a: who(w) }; };
  it('is a farmer in a ring of wolves, not far off, who comes to no harm for being left a while', () => {
    const { w, p, a } = start(); expect(currentStep(w)!.k).toBe('shout'); expect(a.job).toBe('farmer'); expect(dist(a, p)).toBeLessThan(32);
    expect(stepSpot(w, p)).toBe(a); expect(stepNote(w, p)).toContain(a.name); run(w, 40); expect(a.hp).toBe(a.max); expect(w.step).toBe(0); expect(a.say).not.toBe('');
  });
  it('makes a friend of them if you help, and one who would walk with you', () => {
    const { w, p, a } = start(), had = p.potions; expect(play(w, 60)).toBeLessThan(40); expect(w.step).toBe(1); expect(w.scene).toBeUndefined();
    expect(a.dead).toBe(false); expect(a.part).toBeUndefined(); expect(p.trust).toBeGreaterThan(0); expect(p.potions + 1).toBeGreaterThanOrEqual(had); expect(notComing(w, p, a)).toBe('');
  });
  it('pays if you rob them instead', () => {
    const { w, p, a } = start(), coin = p.coin; beside(p, a); command(w, p, { c: 'demand', id: a.id }); run(w, 0.1);
    expect(w.step).toBe(1); expect(p.coin).toBeGreaterThan(coin); expect(p.dread).toBeGreaterThan(0); expect(a.dead).toBe(false); expect(a.provoked).toBeFalsy();
  });
  it('pays if you do nothing at all', () => {
    const { w, p, a } = start(), coin = p.coin; p.x = 3; p.z = -14; run(w, 130); expect(w.step).toBe(1); expect(p.coin).toBe(coin + 18); expect(p.dread).toBeGreaterThan(0); expect(a.dead).toBe(false);
  });
  it('is skipped in a world that began before there was one', () => {
    const w = createWorld('EMB2-7KQ4M'); addPlayer(w, 0, 'Ash'); w.step = 1; const old = JSON.parse(serialize(w)); delete old.deeds; expect(parse(JSON.stringify(old))!.stirred).toBe(true); expect(parse(serialize(w))!.stirred).toBeUndefined();
    expect(CHAPTERS[0].steps[parse(JSON.stringify(old))!.step].k).toBe('weapon'); expect(parse(serialize(w))!.step).toBe(1);
  });
});

describe('seeing somebody down a road', () => {
  it.each([5, 10])('can be done, and they move in (chapter %i)', (chapter) => {
    const { w, p } = at('walk', chapter); run(w, 0.2); const a = who(w), folk = living(w).map((o) => o.id), coin = p.coin; expect(living(w)).not.toContain(a);
    expect(play(w, 200)).toBeGreaterThan(12); expect(currentStep(w)!.k).not.toBe('walk'); expect(w.scene).toBeUndefined(); expect(p.coin).toBeGreaterThan(coin + 100); expect(p.trust).toBeGreaterThanOrEqual(5);
    const home = living(w).find((o) => !folk.includes(o.id))!; expect(Math.hypot(home.x, home.z)).toBeLessThan(60); expect(home.with).toBeUndefined(); expect(home.part).toBeUndefined();
  }, 20000);
  it('keeps to the road: they follow, wait when you run off, and stones will not take you', () => {
    const { w, p, st } = at('walk', 5); run(w, 0.2); const a = who(w); expect(dist(a, roadEnd(st))).toBeLessThan(1); beside(p, a); p.invuln = 99; run(w, 0.2);
    expect(a.with).toBe(playerKey(p)); expect(minding(w, p)).toBe(true); expect(canTravel(w, p)).toBe(false); expect(companionOf(w, p)).toBeUndefined();
    p.x += 40; run(w, 0.2); expect(a.with).toBeUndefined(); expect(minding(w, p)).toBe(false); expect(w.scene!.k).toBe('walk');
  });
  it('sends another if one is lost, and leaves you what the first was carrying', () => {
    const { w, p } = at('walk', 5); run(w, 0.2); const a = who(w); beside(p, a); p.invuln = 1e9; run(w, 0.1); hurtActor(w, a, 1e9, 'x'); expect(a.downT).toBeGreaterThan(0);
    const bag = p.bag.length; a.downT = 0.01; run(w, 0.1); expect(a.dead).toBe(true); expect(p.bag.length).toBeGreaterThan(bag); expect(currentStep(w)!.k).toBe('walk');
    run(w, 13); expect(who(w)).not.toBe(a); expect(who(w).dead).toBe(false);
  });
  it('pays if you rob them, or worse', () => {
    for (const c of ['demand', 'provoke'] as const) {
      const { w, p } = at('walk', 5); run(w, 0.2); const a = who(w), coin = p.coin; beside(p, a); run(w, 0.2); command(w, p, { c, id: a.id }); if (c === 'provoke') hurtActor(w, a, 1e9, playerKey(p)); run(w, 0.2);
      expect(currentStep(w)!.k).not.toBe('walk'); expect(p.coin).toBeGreaterThan(coin + 50); expect(p.dread).toBeGreaterThan(2);
    }
  });
});

describe('holding a gate', () => {
  it.each([[7, false], [7, true], [12, false]] as const)('takes three waves and pays (chapter %i, cruel: %s)', (chapter, cruel) => {
    const { w, p } = at('hold', chapter); if (cruel) p.dread = 40; const coin = p.coin; expect(play(w, 200, cruel)).toBeGreaterThan(20); expect(currentStep(w)!.k).not.toBe('hold'); expect(p.coin).toBeGreaterThan(coin + 100);
    expect(cruel ? p.dread > 40 : p.trust > 0).toBe(true); expect(w.actors.some((a) => a.part)).toBe(false);
  }, 20000);
  it('wears the gate down if nobody stands in the way, and only costs you the supper', () => {
    const { w, p, st } = at('hold', 7); run(w, 0.2); expect(w.scene!.k).toBe('hold'); const coin = p.coin; p.x += 40; p.invuln = 1e9; run(w, 40); expect(w.scene!.n).toBe(1); expect(w.scene!.gate).toBeLessThan(100);
    let least = 100; for (let i = 0; i < 80 && least > 50; i++) { p.x = st.at.x + 40; p.invuln = 1e9; run(w, 1); least = Math.min(least, w.scene!.gate!); } expect(least).toBeLessThan(60); expect(currentStep(w)!.k).toBe('hold'); expect(p.coin).toBeGreaterThanOrEqual(coin);
    w.scene!.gate = 0; run(w, 0.1); expect(w.scene!.n).toBe(0); expect(w.scene!.gate).toBe(100); expect(w.actors.some((a) => a.part === 'siege')).toBe(false);
  });
  it('waits if you leave altogether', () => { const { w, p } = at('hold', 7); run(w, 20); p.x = 0; p.z = 5; run(w, 0.2); expect(w.scene).toBeUndefined(); expect(currentStep(w)!.k).toBe('hold'); });
  it('says how it is going', () => { const { w, p } = at('hold', 7); run(w, 0.2); expect(stepNote(w, p)).toContain('nearly here'); w.scene!.n = 2; expect(stepNote(w, p)).toContain('Wave 2 of 3'); });
});

it('leaves every other chapter with something new to do in it, and no scene left over', () => {
  expect(CHAPTERS.flatMap((c) => c.steps).filter((s) => s.k === 'walk')).toHaveLength(2); expect(CHAPTERS.flatMap((c) => c.steps).filter((s) => s.k === 'hold')).toHaveLength(2);
  const { w } = at('hold', 7); run(w, 0.2); w.step++; run(w, 0.1); expect(w.scene).toBeUndefined();
});
