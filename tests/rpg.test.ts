import { describe, expect, it } from 'vitest';
import { makeMap } from '../src/sim/gen';
import { command, smalltalk } from '../src/sim/orders';
import { forgeCost, plainItem } from '../src/sim/items';
import { acceptQuest, currentStep, favoursDone, questOf, stepNote, stepSpot, takeBounty, taleOf } from '../src/sim/rpg';
import { TALES } from '../src/sim/stories';
import { Btn, living, NO_INPUT, type Player, type Point, TICK, type World } from '../src/sim/types';
import { addPlayer, createWorld, step } from '../src/sim/world';

const fresh = () => { const w = createWorld('EMB2-7KQ4M'); return { w, p: addPlayer(w, 0, 'Ash'), m: makeMap(w.seed) }; };
const stand = (p: Player, at: Point) => { p.x = at.x; p.z = at.z; };
const wait = (w: World, seconds: number, buttons = 0) => { for (let i = 0; i < seconds / TICK; i++) step(w, { 0: { ...NO_INPUT, buttons } }); };

describe('the villagers', () => {
  it('each have their own story, voice and something to ask', () => {
    const { w, p } = fresh();
    expect(new Set(living(w).map((a) => a.story)).size).toBe(TALES.filter((t) => t.land === undefined).length);
    const said = living(w).map((a) => smalltalk(w, p, a.id, 0));
    expect(new Set(said).size).toBe(living(w).length);
    for (const a of living(w)) expect(new Set(Array.from({ length: 6 }, (_, i) => smalltalk(w, p, a.id, i))).size).toBe(6);
    expect(living(w).filter((a) => questOf(w, a, p)?.state === 'offer').length).toBeGreaterThanOrEqual(9);
  });
  it('take a favour, wait for it and pay it back', () => {
    const { w, p } = fresh();
    const smith = living(w).find((a) => a.job === 'smith')!;
    command(w, p, { c: 'accept', id: smith.id }); expect(questOf(w, smith, p)!.state).toBe('offer'); // too far to hear
    stand(p, smith);
    command(w, p, { c: 'accept', id: smith.id }); expect(questOf(w, smith, p)!.state).toBe('doing');
    command(w, p, { c: 'hand', id: smith.id }); expect(favoursDone(w)).toBe(0);
    p.mats.stone = 12;
    command(w, p, { c: 'hand', id: smith.id });
    expect(favoursDone(w)).toBe(1); expect(p.mats.stone).toBe(2); expect(p.perks).toContain(taleOf(smith)!.reward.perk);
  });
});

describe('getting stronger', () => {
  it('forges only with the materials, at the forge, and in its chapter', () => {
    const { w, p, m } = fresh();
    Object.assign(p.mats, forgeCost('weapon', 1));
    command(w, p, { c: 'craft', id: 'weapon:1:sword' }); expect(p.gear.weapon!.tier).toBe(0);
    w.actors = w.actors.filter((a) => a.job !== 'smith');
    stand(p, m.places.smithy);
    command(w, p, { c: 'craft', id: 'weapon:1:axe' }); expect(p.gear.weapon).toMatchObject({ tier: 1, type: 'axe' }); expect(p.mats.wood).toBe(0);
    Object.assign(p.mats, forgeCost('weapon', 2));
    command(w, p, { c: 'craft', id: 'weapon:2:sword' }); expect(p.gear.weapon!.tier).toBe(1);
  });
  it('gathers by striking', () => {
    const { w, p } = fresh();
    const tree = w.nodes.find((n) => n.kind === 'wood')!;
    w.actors = w.actors.filter((a) => a.side === 'village');
    stand(p, { x: tree.x + 1.5, z: tree.z });
    wait(w, 3, Btn.Attack);
    expect(p.mats.wood).toBeGreaterThan(2); expect(p.xp).toBeGreaterThan(0);
  });
  it('offers three perks on a new level and takes only one of them', () => {
    const { w, p } = fresh();
    p.pending = 1; p.offer = ['edge', 'vigour', 'swift'];
    command(w, p, { c: 'perk', id: 'spin' }); expect(p.perks).toEqual([]);
    command(w, p, { c: 'perk', id: 'vigour' }); expect(p.perks).toEqual(['vigour']); expect(p.max).toBe(129); expect(p.offer).toEqual([]);
    expect(p.pending).toBe(0);
  });
  it('drinks to heal', () => {
    const { w, p } = fresh();
    p.hp = 10; wait(w, 0.1, Btn.Potion);
    expect(p.potions).toBe(1); expect(p.hp).toBeGreaterThan(60);
  });
});

describe('the story', () => {
  it('moves on as each step is done, and brings out the boss when it is time', () => {
    const { w, p, m } = fresh();
    expect(currentStep(w)!.k).toBe('shout'); wait(w, 0.1);
    w.actors = w.actors.filter((a) => a.part !== 'pins'); wait(w, 0.1);
    expect(currentStep(w)!.k).toBe('forge');
    stand(p, m.places.smithy); wait(w, 0.1);
    expect(currentStep(w)!.k).toBe('weapon');
    p.gear.weapon = plainItem(w.nextId++, 'weapon', 1); wait(w, 0.1);
    expect(currentStep(w)!.k).toBe('favours');
    for (const a of living(w).slice(0, 2)) w.stories[a.id] = { stage: 2, have: 0 };
    wait(w, 0.1);
    expect(w.actors.some((a) => a.kind === 'greyjaw')).toBe(false);
    w.built.push('palisade'); wait(w, 0.2);
    const boss = w.actors.filter((a) => a.kind === 'greyjaw');
    expect(boss).toHaveLength(1);
    wait(w, 10);
    expect(w.actors.filter((a) => a.kind === 'greyjaw')).toHaveLength(1);
    boss[0].hp = 1; stand(p, { x: boss[0].x + 1.2, z: boss[0].z }); p.invuln = 5;
    wait(w, 1, Btn.Attack);
    expect(w.chapter).toBe(2);
  });
  it('ignores junk from a panel', () => {
    const { w, p } = fresh();
    for (const junk of [null, 5, 'x', {}, { c: 'craft' }, { c: 'build', id: 'castle' }, { c: 'win', id: '' }, { c: 'accept', id: 'nobody' }]) command(w, p, junk);
    expect(w.built).toEqual([]); expect(w.chapter).toBe(1); expect(p.gear.weapon!.tier).toBe(0);
  });
});

describe('the gold arrow', () => {
  it('says who it is leading you to, and that a bounty will not do', () => {
    const w = createWorld('EMB2-4K338'), p = addPlayer(w, 0, 'A'), s = makeMap(w.seed).stations[1];
    step(w, {});
    w.chapter = 5; w.step = 1; p.level = 24; p.x = s.at.x; p.z = s.at.z - 1;
    for (const b of w.bounties.filter((x) => !x.taken).slice(0, 3)) takeBounty(w, b.id);
    const asking = w.actors.find((a) => Math.hypot(a.x - stepSpot(w, p)!.x, a.z - stepSpot(w, p)!.z) < 0.1)!;
    expect(stepNote(w, p)).toBe(`Talk to ${asking.name}, who has a ! over them. Bounties do not count.`);
    acceptQuest(w, p, asking);
    expect(stepNote(w, p)).toMatch(new RegExp(`^For ${asking.name}: `));
  });
});
