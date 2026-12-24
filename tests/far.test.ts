/** The far lands, what lies under the ruins, and the old worlds that have to fit into all of it. */
// @ts-ignore Tests run in Node, but the game is not typed for it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deepest, depthLevel, doorSpot, twistOf, WAVES } from '../src/sim/deep';
import { bearings, isWater, landAt, makeMap } from '../src/sim/gen';
import { LAND_HARM } from '../src/sim/hazards';
import { makeItem, maxPlus, reforgeCost, TOP_TIER } from '../src/sim/items';
import { FARLANDS, LANDS, RING } from '../src/sim/lands';
import { spawn } from '../src/sim/life';
import { command } from '../src/sim/orders';
import { canPay, CHAPTERS, currentStep, goalOf, ideas, lampsLit, PASSES, passesOpen, questOf, signpost, stepSpot, taleOf } from '../src/sim/rpg';
import { parse, serialize } from '../src/sim/save';
import { maxHp, SKILLS, wardOf } from '../src/sim/stats';
import { Btn, dist, EDGE, FAR, NO_INPUT, type Point, RADIUS, TICK, type World } from '../src/sim/types';
import { addPlayer, createWorld, move, step, useTarget } from '../src/sim/world';

const SEEDS = ['EMB2-ABCDE', 'EMB2-PQRST', 'EMB2-4K338', 'EMB2-7KQ4M', 'EMB2-AAAAA', 'EMB2-SOUND'];
const stand = (p: Point, at: Point) => { p.x = at.x; p.z = at.z; };
const wait = (w: World, seconds: number, buttons = 0) => { for (let i = 0; i < seconds / TICK; i++) step(w, { 0: { ...NO_INPUT, buttons } }); };
function hero(seed = SEEDS[0], chapter = PASSES) {
  const w = createWorld(seed), p = addPlayer(w, 0, 'Ash');
  w.chapter = chapter; w.step = 0;
  return { w, p, m: makeMap(seed) };
}
const quiet = (w: World) => { w.actors = w.actors.filter((a) => a.side === 'village'); w.spawnT = 1e9; w.skyT = 1e9; };
const along = (angle: number, out: number, side = 0) => ({ x: Math.sin(angle) * out + Math.cos(angle) * side, z: Math.cos(angle) * out - Math.sin(angle) * side });

describe('the lie of the far lands', () => {
  it('puts one behind each land of the ring, inside the edge and dry where it matters', () => {
    expect(FARLANDS).toHaveLength(RING.length);
    for (const seed of SEEDS) {
      const m = makeMap(seed);
      expect(m.stations).toHaveLength(LANDS.length);
      for (const s of m.stations.slice(RING.length)) {
        expect(landAt(m, s.at.x, s.at.z)?.land.key).toBe(s.land.key);
        expect(landAt(m, s.lair.x, s.lair.z)?.land.key).toBe(s.land.key);
        for (const q of [s.at, s.lair]) { expect(isWater(m, q.x, q.z)).toBe(false); expect(Math.hypot(q.x, q.z)).toBeLessThan(EDGE); }
        expect(m.lamps.filter((l) => l.land === s.land.id)).toHaveLength(5);
        expect(m.camps.filter((c) => c.land === s.land.id).length).toBeGreaterThan(5);
        for (const r of s.land.nodes) expect(m.nodes.some((n) => n.kind === r && landAt(m, n.x, n.z)?.land === s.land), `${seed} ${r}`).toBe(true);
      }
      for (const l of m.lamps) expect(isWater(m, l.x, l.z)).toBe(false);
    }
  });
  it('lets nobody through a pass until it is open, and then lets them all the way to the lair and back', () => {
    for (const seed of SEEDS) for (const s of makeMap(seed).stations.slice(RING.length)) {
      const { w, p, m } = hero(seed, PASSES - 1); quiet(w);
      const walk = (to: Point, steps: number) => { for (let i = 0; i < steps; i++) { const d = dist(p, to) || 1; step(w, { 0: { ...NO_INPUT, mx: (to.x - p.x) / d, mz: (to.z - p.z) / d } }); if (dist(p, to) < 1.5) return true; } return false; };
      stand(p, along(s.angle, RADIUS - 8));
      walk(along(s.angle, FAR.station), 150);
      expect(bearings(s, p.x, p.z).out, `${seed} ${s.land.key} shut`).toBeLessThan(FAR.inner);
      w.chapter = PASSES; w.step = 0;
      expect(walk(along(s.angle, FAR.inner + 8), 900), `${seed} ${s.land.key} open`).toBe(true);
      expect(landAt(m, p.x, p.z)?.land.key).toBe(s.land.key);
      expect(walk(along(s.angle, RADIUS - 12), 900), `${seed} ${s.land.key} home`).toBe(true);
    }
  }, 60000);
  it('keeps whoever is out there out there', () => {
    const { w, p, m } = hero();
    for (const s of m.stations.slice(RING.length)) for (let turn = 0; turn < 6.28; turn += 0.3) {
      stand(p, s.centre!);
      for (let i = 0; i < 700; i++) move(m, p, Math.sin(turn) * 0.3, Math.cos(turn) * 0.3);
      const { out, side } = bearings(s, p.x, p.z);
      expect(Math.hypot(p.x, p.z)).toBeLessThan(EDGE + 1);
      // In the land, or gone out by its one door.
      expect(dist(p, s.centre!) < FAR.r + 1 || Math.abs(side) <= FAR.pass || Math.hypot(p.x, p.z) <= RADIUS + 0.1, `${s.land.key} ${turn} ${out} ${side}`).toBe(true);
    }
    expect(w.players).toHaveLength(1);
  });
  it('sends the arrow round by the passes', () => {
    const { m } = hero(), [a, b] = m.stations.slice(RING.length);
    expect(bearings(a, signpost(m, { x: 0, z: 0 }, a.at).x, signpost(m, { x: 0, z: 0 }, a.at).z).out).toBeLessThan(FAR.inner);
    const out = signpost(m, a.lair, b.at);
    expect(Math.abs(bearings(a, out.x, out.z).side)).toBeLessThan(1);
    expect(signpost(m, a.at, a.lair)).toEqual(a.lair);
  });
});

describe('old worlds', () => {
  for (const file of ['five-lands-finished', 'five-lands-midway']) it(`carries over everything that was earned (${file})`, () => {
    const text = readFileSync(`tests/saves/${file}.json`, 'utf8'), old = JSON.parse(text), w = parse(text)!;
    expect(w).toBeTruthy(); expect(w.v).toBe(4); expect(w.grew).toBe(true);
    const was = old.players[0], p = w.players[0];
    expect(p).toMatchObject({ name: was.name, level: was.level, coin: was.coin, gear: was.gear, bag: was.bag, perks: was.perks, x: was.x, z: was.z });
    for (const [r, n] of Object.entries(was.mats)) expect(p.mats[r as 'wood']).toBe(n);
    expect(p.cds).toHaveLength(SKILLS.length);
    expect({ chapter: w.chapter, step: w.step, built: w.built, ways: w.ways }).toEqual({ chapter: old.chapter, step: old.step, built: old.built, ways: old.ways });
    // Everyone who was there still is, and fifteen more have turned up.
    for (const a of old.actors) expect(w.actors.find((x) => x.id === a.id)).toMatchObject({ name: a.name, dead: a.dead, memory: a.memory });
    const met = w.actors.filter((a) => a.land !== undefined && a.land >= RING.length);
    expect(met).toHaveLength(15); expect(new Set(w.actors.map((a) => a.id)).size).toBe(w.actors.length);
    expect(new Set(w.actors.filter((a) => a.persona).map((a) => a.name)).size).toBe(w.actors.filter((a) => a.persona).length);
    const nodes = makeMap(w.seed).nodes; expect(w.nodes).toHaveLength(nodes.length);
    for (const n of old.nodes) expect(w.nodes.find((x) => x.id === n.id)).toMatchObject({ kind: n.kind });
    // And it goes on from there, and saves as the new sort.
    wait(w, 3); expect(parse(serialize(w))!.players[0].level).toBeGreaterThanOrEqual(was.level);
  });
  it('gives a hero who had seen everything somewhere to go', () => {
    const w = parse(readFileSync('tests/saves/five-lands-finished.json', 'utf8'))!, p = w.players[0];
    expect(passesOpen(w)).toBe(true); expect(currentStep(w)?.title).toBeTruthy();
    expect(landAt(makeMap(w.seed), stepSpot(w, p)!.x, stepSpot(w, p)!.z)?.land.far).toBeTruthy();
    expect(LANDS[RING.length].level).toBeGreaterThan(36);
  });
  it('never runs out of things to point at, even when the story is done', () => {
    const { w, p } = hero(SEEDS[1], CHAPTERS.length + 1);
    p.level = 70; w.lit = makeMap(w.seed).lamps.map((_, i) => i); w.built = ['stables', 'harbour', 'rods', 'bellows', 'starwell'];
    for (const best of [0, 5, 40, 400]) { w.deep.best = best; expect(ideas(w, p).length).toBeGreaterThan(0); expect(goalOf(w, p)).toBeTruthy(); }
  });
});

describe('out in the far lands', () => {
  it('lights an old lamp once, for good, and for everyone', () => {
    const { w, p, m } = hero(); quiet(w);
    const before = maxHp(p, w); stand(p, { x: m.lamps[0].x + 1.4, z: m.lamps[0].z });
    expect(useTarget(w, p)?.kind).toBe('lamp');
    wait(w, 0.2, Btn.Use); wait(w, 0.2); wait(w, 0.2, Btn.Use);
    expect(w.lit).toEqual([0]); expect(lampsLit(w, m.lamps[0].land)).toBe(1); expect(maxHp(p, w)).toBeGreaterThan(before);
    expect(useTarget(w, p)?.kind).not.toBe('lamp');
  });
  it('has weather that hurts but never kills', () => {
    for (const s of makeMap(SEEDS[0]).stations.slice(RING.length)) {
      const { w, p } = hero(); quiet(w); stand(p, s.centre!); p.hp = 40;
      let struck = 0;
      for (let i = 0; i < 240 / TICK; i++) { step(w, { 0: NO_INPUT }); for (const e of w.events) if (e.k === 'hurt' && e.n) struck++; w.events = []; if (w.skyT > 1e6) w.skyT = 1; expect(p.downT).toBeLessThanOrEqual(0); w.actors = w.actors.filter((a) => a.side === 'village'); }
      expect(struck, s.land.key).toBeGreaterThan(0); expect(p.hp).toBeGreaterThan(0);
    }
    expect(LAND_HARM).toBeLessThan(0.2);
  }, 60000);
  it('has folk with tales of their own, and a favour from each', () => {
    const { w, p } = hero(SEEDS[0], CHAPTERS.length);
    const folk = w.actors.filter((a) => a.land !== undefined && a.land >= RING.length);
    expect(new Set(folk.map((a) => a.persona!.backstory)).size).toBe(15);
    for (const a of folk) { expect(taleOf(a)?.parts.length, a.id).toBeGreaterThan(0); expect(questOf(w, a, p)?.state, a.id).toBe('offer'); }
  });
});

describe('new things a hero can do', () => {
  it('takes blows on a ward, for a friend too', () => {
    const { w, p } = hero(); const friend = addPlayer(w, 1, 'Bo'); quiet(w);
    p.level = 20; p.max = p.hp = maxHp(p, w); stand(p, { x: 20, z: 20 }); stand(friend, { x: 21, z: 20 });
    wait(w, 0.1, Btn.Skill4);
    expect(p.shield).toBeCloseTo(p.max * wardOf(p), -1); expect(friend.shield).toBeGreaterThan(0); expect(p.cds[3]).toBeGreaterThan(10);
    wait(w, 8); expect(p.shield).toBe(0);
  });
  it('does not know a skill before its level', () => {
    const { w, p } = hero(); quiet(w); p.level = 19; wait(w, 0.2, Btn.Skill4 | Btn.Skill5);
    expect(p.shield).toBe(0); expect(p.cds[3]).toBe(0); expect(p.cds[4]).toBe(0);
  });
  it('draws new bonuses at a smith for a price, and only for things that have any', () => {
    const { w, p, m } = hero(); quiet(w);
    const good = makeItem(w, 900, { slot: 'charm', tier: 6, rarity: 3 }), plain = makeItem(w, 901, { slot: 'helm', tier: 6, rarity: 0 });
    good.plus = 3; p.bag = [good, plain]; p.coin = 1e6; for (const r of Object.keys(p.mats)) p.mats[r as 'wood'] = 500;
    stand(p, m.places.smithy);
    const cost = reforgeCost(good), was = JSON.stringify(good.affix);
    command(w, p, { c: 'reforge', id: '900' });
    const now = p.bag.find((i) => i.id === 900)!;
    expect(JSON.stringify(now.affix)).not.toBe(was); expect(now.affix).toHaveLength(good.affix.length);
    expect(now).toMatchObject({ slot: 'charm', tier: 6, rarity: 3, plus: 3 }); expect(p.coin).toBe(1e6 - cost.coin); expect(canPay(p, cost.mats)).toBe(true);
    command(w, p, { c: 'reforge', id: '901' }); expect(p.coin).toBe(1e6 - cost.coin);
    stand(p, { x: 60, z: 60 }); command(w, p, { c: 'reforge', id: '900' }); expect(p.coin).toBe(1e6 - cost.coin);
  });
});

describe('under the ruins', () => {
  it('opens at chapter four, by the door, one depth past the best', () => {
    const { w, p } = hero(SEEDS[0], 3); p.level = 12; stand(p, doorSpot(w));
    command(w, p, { c: 'deep', id: '1' }); expect(w.deep.now).toBe(0);
    w.chapter = 4;
    stand(p, { x: 0, z: 0 }); command(w, p, { c: 'deep', id: '1' }); expect(w.deep.now).toBe(0);
    stand(p, doorSpot(w));
    for (const id of ['2', '0', '-1', '1.5', 'x']) { command(w, p, { c: 'deep', id }); expect(w.deep.now, id).toBe(0); }
    command(w, p, { c: 'deep', id: '1' }); expect(w.deep.now).toBe(1);
  });
  it('sends up its waves, pays, and lets the forge go further every fifth', () => {
    const { w, p } = hero(); p.level = 45; stand(p, doorSpot(w)); w.deep.best = 4;
    const coin = p.coin, bag = p.bag.length;
    command(w, p, { c: 'deep', id: '5' });
    let waves = 0, was = 0;
    for (let i = 0; i < 60 / TICK && w.deep.now; i++) {
      step(w, { 0: NO_INPUT }); p.hp = p.max; w.zones = [];
      if (w.deep.wave !== was && w.deep.wave) { was = w.deep.wave; waves++; expect(w.actors.filter((a) => a.deep && !a.dead).every((a) => a.lvl === depthLevel(5))).toBe(true); }
      for (const a of w.actors) if (a.deep) { a.dead = true; a.hp = 0; }
    }
    expect(waves).toBe(WAVES); expect(w.deep).toMatchObject({ best: 5, now: 0 }); expect(p.coin).toBeGreaterThan(coin);
    expect(p.bag.length + Object.values(p.gear).filter(Boolean).length).toBeGreaterThan(bag);
    expect(maxPlus(4)).toBe(5); expect(maxPlus(5)).toBe(6); expect(maxPlus(1000)).toBe(15);
    expect(deepest(w)).toBeGreaterThanOrEqual(6);
  });
  it('shuts behind anyone who walks away, and keeps nothing', () => {
    const { w, p } = hero(); p.level = 45; stand(p, doorSpot(w)); command(w, p, { c: 'deep', id: '1' });
    wait(w, 4); stand(p, { x: 0, z: 0 }); wait(w, 0.2);
    expect(w.deep.now).toBe(0); expect(w.deep.best).toBe(0); expect(w.actors.some((a) => a.deep && !a.dead)).toBe(false);
  });
  it('does not count a shadow as the real thing', () => {
    const { w, p } = hero(SEEDS[0], 9); quiet(w); p.level = 60;
    w.step = CHAPTERS[8].steps.findIndex((s) => s.k === 'boss'); p.x = p.z = 0;
    const a = spawn(w, 'hart', { x: 3, z: 0 }, 0); a.deep = true; a.pack = -1; a.lvl = 22; a.max = a.hp = 1; w.deep.now = 5; w.deep.wave = 3; w.deep.waveT = 9;
    stand(p, doorSpot(w)); stand(a, { x: p.x + 1.6, z: p.z });
    p.invuln = 99; wait(w, 2, Btn.Attack);
    expect(a.dead).toBe(true); expect(w.chapter).toBe(9); expect(currentStep(w)?.k).toBe('boss'); expect(w.slain.hart).toBeUndefined();
    expect([...p.bag, ...Object.values(p.gear)].every((i) => !i?.unique && (i?.tier ?? 0) <= 9)).toBe(true);
  });
  it('is odd in the same way each time', () => {
    const { w } = hero(); expect(twistOf(w, 1)).toBe('none');
    for (let d = 2; d < 40; d++) expect(twistOf(w, d)).toBe(twistOf(hero().w, d));
    expect(new Set(Array.from({ length: 40 }, (_, i) => twistOf(w, i + 2))).size).toBeGreaterThan(3);
  });
});

describe('the ladder of gear', () => {
  it('has a tier for every land, each better than the last', () => {
    const { w } = hero();
    expect(TOP_TIER).toBe(13);
    for (const l of FARLANDS) expect(l.level).toBeGreaterThan(LANDS[l.id - 1].level);
    expect(makeItem(w, 1, { slot: 'weapon', tier: TOP_TIER, rarity: 4 }).affix.length).toBeGreaterThan(0);
  });
});
