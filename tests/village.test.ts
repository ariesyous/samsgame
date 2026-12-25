import { describe, expect, it } from 'vitest';
import { AFFAIRS, affairOf, asking, choose } from '../src/sim/choices';
import { chapterLevel, drill, newDay, nightfall, openQuests, outlook, playerKey, raidArrives } from '../src/sim/life';
import { command } from '../src/sim/orders';
import { cleanSeed } from '../src/sim/gen';
import { parse, serialize } from '../src/sim/save';
import { type Actor, living, NO_INPUT, type Player, TICK, type World } from '../src/sim/types';
import { addPlayer, advanceTime, createWorld, hurtActor, step } from '../src/sim/world';

const start = (chapter = 2) => { const w = createWorld('EMB2-7KQ4M'), p = addPlayer(w, 0, 'Ash'); w.chapter = chapter; p.level = chapter * 4; p.x = 1; p.z = 1; w.time = 2.1; return { w, p }; };
/** Set the scene so that this one could happen, and ask it. */
function pose(kind: string) {
  const { w, p } = start(), folk = living(w), a = AFFAIRS.find((x) => x.kind === kind)!;
  if (kind === 'wedding') { folk[0].rel[folk[1].id] = 60; folk[1].rel[folk[0].id] = 60; }
  if (kind === 'feud') { folk[0].rel[folk[1].id] = -60; folk[1].rel[folk[0].id] = -60; }
  if (kind === 'deserter') folk[3].side = 'bandit';
  if (kind === 'captive') w.raidDay = 2;
  if (kind === 'burial') { folk[2].dead = true; folk[2].hp = 0; }
  if (kind === 'strangers' || kind === 'captive') w.actors = w.actors.filter((x) => x !== folk[5]);
  const who = a.cast(w); expect(who, kind).not.toBeNull();
  w.choice = { kind, who: who!.map((x) => x.id), until: w.time + 2 };
  return { w, p, who: who! };
}
/** Everything a choice could have given you, in one number each. */
const purse = (w: World, p: Player) => ({ coin: p.coin, things: p.bag.length + Object.values(p.gear).filter(Boolean).length, mats: Object.values(p.mats).reduce((a, b) => a + b, 0), xp: p.level * 1e6 + p.xp, trust: p.trust, dread: p.dread, folk: living(w).length, potions: p.potions });

describe('what the village asks', () => {
  for (const { kind, options } of AFFAIRS) for (const o of options) it(`pays for "${o.label}" (${kind})`, () => {
    const { w, p } = pose(kind); p.potions = 0; const before = purse(w, p), shown = asking(w, p)!;
    expect(shown.text.length).toBeGreaterThan(40); expect(shown.options.find((x) => x.id === o.id)!.pays.length).toBeGreaterThan(5);
    command(w, p, { c: 'choose', id: o.id });
    const after = purse(w, p), gained = Object.keys(before).filter((k) => after[k as keyof typeof after] > before[k as keyof typeof before]);
    expect(gained.length).toBeGreaterThan(0);
    // Nothing of yours is ever the price.
    for (const k of ['coin', 'things', 'mats', 'xp', 'trust', 'dread'] as const) expect(after[k]).toBeGreaterThanOrEqual(before[k]);
    expect(w.choice).toBeUndefined(); expect(w.settled?.text).toMatch(/^[A-Z]/); expect(w.settled?.text).not.toMatch(/undefined|NaN/);
    // And whatever comes of it later pays as well, or picks a fight worth having.
    const mid = purse(w, p), echo = w.echoes[0];
    if (echo && echo.kind !== 'grudge') { w.time = echo.due + 0.01; newDay(w); expect(w.echoes).not.toContain(echo); const late = purse(w, p); expect(late.coin + late.things + late.xp).toBeGreaterThan(mid.coin + mid.things + mid.xp); }
  });
  it('offers one kind, one cold and one cruel way, so no way of playing is left out', () => {
    let kind = 0, cruel = 0;
    for (const { kind: k, options } of AFFAIRS) for (const o of options) { const { w, p } = pose(k); choose(w, p, o.id); if (p.trust) kind++; if (p.dread) cruel++; }
    expect(kind).toBeGreaterThanOrEqual(9); expect(cruel).toBeGreaterThanOrEqual(9);
  });
  it('comes up by itself within a few mornings, waits two days and then blows over at no cost', () => {
    const { w, p } = start(); w.time = 1; newDay(w); expect(w.choice).toBeTruthy(); expect(affairOf(w)).toBeTruthy();
    const trust = p.trust, coin = p.coin, kind = w.choice!.kind; w.time = w.choice!.until + 0.01; w.opened.affair = 99; w.rng = 1; newDay(w);
    expect(w.choice?.kind).not.toBe(kind); expect(p.trust).toBe(trust); expect(p.coin).toBeGreaterThanOrEqual(coin);
  });
  it('only listens to someone standing at the hearth, and shrugs off nonsense', () => {
    const { w, p } = pose('thief'); p.x = 60; command(w, p, { c: 'choose', id: 'spare' }); expect(w.choice).toBeTruthy();
    p.x = 1; command(w, p, { c: 'choose', id: 'nonsense' }); expect(w.choice).toBeTruthy();
  });
});

describe('raids', () => {
  it('are seen at dusk, arrive after dark, and are led by whoever you wronged', () => {
    const { w, p } = pose('thief'), name = living(w).find((a) => a.id === w.choice!.who[0])!.name; choose(w, p, 'exile');
    w.time = 4.68; w.events = []; nightfall(w);
    expect(w.coming).toMatchObject({ lead: name }); expect(openQuests(w).some((q) => q.kind === 'defend')).toBe(true); expect(w.actors.some((a) => a.raid)).toBe(false);
    p.x = 100; w.time = w.coming!.at - TICK / 720; step(w, { 0: NO_INPUT });
    const raiders = w.actors.filter((a) => a.raid), lead = raiders.find((a) => a.elite)!; expect(lead.name).toBe(name); expect(raiders.length).toBeGreaterThanOrEqual(3);
    const coin = p.coin; hurtActor(w, lead, 1e9, playerKey(p)); expect(p.coin).toBeGreaterThan(coin + lead.purse! * 0.9);
  });
  it('keep pace with the story, and so do the guards', () => {
    const guardOf = (chapter: number) => { const { w } = start(chapter); drill(w); w.coming = { at: 0, n: 3 }; raidArrives(w); const g = living(w).find((a) => a.job === 'guard')!; return { hp: g.max, raider: Math.max(...w.actors.filter((a) => a.raid).map((a) => a.lvl ?? 0)), level: chapterLevel(w) }; };
    const early = guardOf(1), late = guardOf(10); expect(late.hp).toBeGreaterThan(early.hp * 20); expect(late.raider).toBe(late.level); expect(early.raider).toBe(early.level);
  });
  it('send wolves instead when the bandits are yours', () => {
    const { w, p } = start(1); p.dread = 20; w.coming = { at: 0, n: 3 }; raidArrives(w);
    expect(w.actors.filter((a) => a.raid).map((a) => a.kind)).toEqual(['wolf', 'wolf', 'wolf']);
  });
  it.each([1, 6, 11])('kill at most one villager in a night, however long you are away (chapter %i)', (chapter) => {
    {
      const { w, p } = start(chapter); p.x = 150; w.toll = 0; w.time = 2.7; w.duskDay = 2; drill(w); w.coming = { at: 0, n: 6 }; const before = living(w).length;
      for (let i = 0; i < 100 / TICK; i++) { p.hp = p.max; p.invuln = 9; step(w, { 0: NO_INPUT }); }
      expect(before - living(w).length).toBeLessThanOrEqual(1);
    }
  }, 20000);
});

describe('the three numbers', () => {
  const seeds = Array.from({ length: 16 }, (_, i) => cleanSeed(`V${String(i).padStart(4, 'A').replace(/[01]/g, 'B')}`));
  it('settle somewhere worth caring about, at every point in the story', () => {
    for (const [chapter, built] of [[1, []], [6, ['palisade', 'granary']], [13, ['palisade', 'granary', 'tower', 'yard', 'infirmary', 'market', 'brazier']]] as [number, string[]][]) {
      let morale = 0, folk = 0;
      for (const seed of seeds) { const w = createWorld(seed); w.chapter = chapter; w.built = [...built]; for (let i = 0; i < 15; i++) { advanceTime(w, 1); w.events = []; } morale += w.village.morale / seeds.length; folk += living(w).length / seeds.length; }
      expect(morale).toBeGreaterThan(28); expect(morale).toBeLessThan(80); expect(folk).toBeGreaterThan(5);
    }
  });
  it('never sit at full, however much is done for them', () => {
    const { w, p } = start(8); w.built = ['palisade', 'granary', 'tower', 'yard', 'infirmary', 'market', 'brazier'];
    for (let i = 0; i < 6; i++) { for (const q of openQuests(w)) q.due = 99; for (const k of ['food', 'safety', 'morale'] as const) for (let n = 0; n < 3; n++) hurtNothing(w, k); newDay(w); w.time += 1; }
    for (const v of Object.values(w.village)) expect(v).toBeLessThan(97);
    void p;
  });
  it('follow who is there to do the work', () => {
    const { w } = start(3), full = outlook(w); const gone = (j: string) => { const c = JSON.parse(JSON.stringify(w)) as World; c.actors = c.actors.filter((a: Actor) => a.job !== j || a.land !== undefined); return outlook(c); };
    expect(gone('farmer').food).toBeLessThan(full.food - 20); expect(gone('guard').safety).toBeLessThan(full.safety - 15); expect(gone('healer').morale).toBeLessThan(full.morale);
  });
});
/** A good deed's worth of push. */
const hurtNothing = (w: World, k: 'food' | 'safety' | 'morale') => { const v = w.village[k]; w.village[k] = v + 10 * Math.min(1, (100 - v) / 45); };

it('older saves have nothing waiting for them', () => {
  const { w } = start(), old = JSON.parse(serialize(w)); delete old.echoes; delete old.toll;
  const back = parse(JSON.stringify(old))!; expect(back.echoes).toEqual([]); expect(back.toll).toBe(0); newDay(back);
});
