import { describe, expect, it } from 'vitest';
import { bondOf, companionOf, DOWN_TIME, GIFTS, notComing } from '../src/sim/company';
import { makeMap } from '../src/sim/gen';
import { itemName } from '../src/sim/items';
import { playerKey, spawn } from '../src/sim/life';
import { atSmith, command } from '../src/sim/orders';
import { junkOf } from '../src/sim/rpg';
import { ROAD } from '../src/sim/road';
import { parse, serialize } from '../src/sim/save';
import { TALES } from '../src/sim/stories';
import { type Actor, Btn, dist, type Job, living, NO_INPUT, type Player, TICK, type World } from '../src/sim/types';
import { addPlayer, createWorld, hurtActor, removePlayer, step, travel, useTarget } from '../src/sim/world';

/** A quiet meadow with nobody in it but the hero and someone of the given trade, already friendly. */
function pair(job: Job = 'guard', rel = 30) {
  const w = createWorld('EMB2-7KQ4M'), p = addPlayer(w, 0, 'Ash'), a = living(w).find((x) => x.job === job)!;
  w.actors = w.actors.filter((x) => x.side === 'village'); w.step = 1;
  p.level = 20; p.x = 30; p.z = 4; a.x = 31; a.z = 4; a.rel[playerKey(p)] = rel;
  return { w, p, a };
}
const wait = (w: World, seconds: number, buttons = 0, mx = 0) => { for (let i = 0; i < seconds / TICK; i++) { w.spawnT = 9; step(w, { 0: { ...NO_INPUT, mx, buttons } }); } };
const join = (w: World, p: Player, a: Actor) => command(w, p, { c: 'join', id: a.id });
const foe = (w: World, p: Player, kind: 'wolf' | 'boar' | 'yeti' = 'boar') => { const f = spawn(w, kind, { x: p.x + 3, z: p.z }); f.max = f.hp = 1e6; return f; };

describe('walking together', () => {
  it('has words on the road for every founder', () => {
    expect(ROAD).toHaveLength(TALES.filter((t) => t.land === undefined).length);
    expect(TALES.slice(0, ROAD.length).every((t) => t.land === undefined)).toBe(true);
    const all = ROAD.flatMap((r) => [r.join, ...r.road, r.saved, r.saves]);
    expect(new Set(all).size).toBe(all.length); expect(all.length).toBeGreaterThanOrEqual(70);
  });
  it('takes a favour first, one of them at a time, and only from those with no post to keep', () => {
    const { w, p, a } = pair('guard', 5);
    expect(notComing(w, p, a)).toBe('Do them a favour first');
    join(w, p, a); expect(companionOf(w, p)).toBeUndefined();
    a.rel[playerKey(p)] = 20; join(w, p, a); expect(companionOf(w, p)).toBe(a);
    const b = living(w).find((x) => x.job === 'smith')!; b.x = p.x; b.z = p.z + 1; b.rel[playerKey(p)] = 40;
    join(w, p, b); expect(companionOf(w, p)).toBe(b); expect(a.with).toBeUndefined(); expect(a.max).toBe(90);
    const keeper = w.actors.find((x) => x.land !== undefined)!; keeper.rel[playerKey(p)] = 90; p.x = keeper.x; p.z = keeper.z;
    join(w, p, keeper); expect(keeper.with).toBeUndefined();
  });
  it('keeps up on foot and through a waystone, and leaves when asked', () => {
    const { w, p, a } = pair(); join(w, p, a);
    wait(w, 4, 0, 1); expect(dist(a, p)).toBeLessThan(6);
    w.ways.push('frost'); expect(travel(w, p, 'frost')).toBe(true); expect(dist(a, p)).toBeLessThan(3);
    command(w, p, { c: 'part', id: a.id });
    expect(a.with).toBeUndefined(); expect(dist(a, a.post)).toBeLessThan(1);
  });
  it('leaves the village a pair of hands short, and brings a trade with it', () => {
    const { w, p, a } = pair('smith'); p.x = a.x = 80; a.x++;
    expect(atSmith(w, { x: 80, z: 40 })).toBe(false);
    join(w, p, a); expect(atSmith(w, p)).toBe(true);
    // They are always at your elbow, so they never take the Use button from a chest.
    const chest = makeMap(w.seed).chests[0]; p.x = a.x = chest.x; p.z = a.z = chest.z;
    expect(useTarget(w, p)!.kind).toBe('chest');
  });
  it('is a share of whoever they walk with, and more as the bond grows', () => {
    const { w, p, a } = pair(); join(w, p, a); wait(w, 0.1);
    expect(a.max).toBe(Math.round(p.max * GIFTS.guard.hp));
    a.rel[playerKey(p)] = 85; expect(bondOf(a, p)).toBe(3); wait(w, 0.1);
    expect(a.max).toBe(Math.round(p.max * GIFTS.guard.hp * 1.5));
    p.level = 40; p.gear.armour = null; p.perks = Array(6).fill('vigour'); command(w, p, { c: 'junk', id: '' });
    step(w, {}); expect(a.max).toBe(Math.round(p.max * GIFTS.guard.hp * 1.5));
  });
});

describe('fighting together', () => {
  it('helps with what is after you, and what they bring down is yours', () => {
    const { w, p, a } = pair('woodcutter'); join(w, p, a);
    const f = foe(w, p); wait(w, 6); expect(f.hp).toBeLessThan(f.max);
    f.hp = 1; const xp = p.xp + p.level * 1e6, coin = p.coin;
    wait(w, 4); expect(w.actors.includes(f) && !f.dead).toBe(false);
    expect(p.xp + p.level * 1e6).toBeGreaterThan(xp); expect(p.coin).toBeGreaterThan(coin);
  });
  it('gives every trade something of its own', () => {
    const healer = pair('healer'); join(healer.w, healer.p, healer.a); healer.p.hp = 20; foe(healer.w, healer.p, 'wolf').hp = 1e6; healer.p.invuln = 99;
    wait(healer.w, 1); expect(healer.p.hp).toBeGreaterThan(24);
    const smith = pair('smith'); join(smith.w, smith.p, smith.a); const f = foe(smith.w, smith.p); wait(smith.w, 5); expect(f.crackT).toBeGreaterThan(0);
    const rate = (job: Job) => { const { w, p, a } = pair(job); join(w, p, a); p.hp = 10; wait(w, 3); return p.hp; };
    expect(rate('farmer')).toBeGreaterThan(rate('guard') + 5);
  });
  it('puts a guard between you and the blow', () => {
    const taken = (job: Job) => { const { w, p, a } = pair(job); join(w, p, a); foe(w, p, 'yeti').x = p.x + 6; p.max = 1e6; p.hp = 1e6; wait(w, 1); a.max = a.hp = 1e7; const had = p.hp; for (let i = 0; i < 300; i++) { w.spawnT = 9; p.hp = Math.min(p.hp, p.max); step(w, { 0: NO_INPUT }); } return had - p.hp; };
    expect(taken('guard')).toBeLessThan(taken('trader') + 1);
  });
});

describe('going down', () => {
  const fell = (job: Job = 'guard') => { const t = pair(job); join(t.w, t.p, t.a); wait(t.w, 0.2); hurtActor(t.w, t.a, 1e9, ''); return t; };
  it('leaves time to reach them, and holding Use gets them up', () => {
    const { w, p, a } = fell();
    expect(a.dead).toBe(false); expect(a.downT).toBe(DOWN_TIME);
    p.x = a.x + 1; p.z = a.z; expect(useTarget(w, p)).toMatchObject({ kind: 'revive', id: a.id });
    const bond = a.rel[playerKey(p)];
    wait(w, 2.2, Btn.Use);
    expect(a.downT).toBeUndefined(); expect(a.hp).toBeGreaterThan(0); expect(a.with).toBe(playerKey(p)); expect(a.rel[playerKey(p)]).toBeGreaterThan(bond);
  });
  it('is for good if nobody comes, and leaves something with their name on it', () => {
    const { w, p, a } = fell('smith'); p.x = a.x + 20; p.gear.charm = null;
    wait(w, DOWN_TIME + 0.5);
    expect(a.dead).toBe(true); expect(a.with).toBeUndefined();
    const charm = [p.gear.charm, ...p.bag].find((i) => i?.of === a.name)!;
    expect(itemName(charm)).toBe(`${a.name}’s keepsake`); expect(charm.affix.map(([k]) => k)).toEqual(expect.arrayContaining(['might', 'life']));
    p.bag.push(charm); expect(junkOf(p)).not.toContain(charm);
    expect(w.chronicle.some((e) => e.text.includes(`${a.name} the smith was killed`))).toBe(true);
  });
  it('works the other way round, once every five minutes, even alone', () => {
    const { w, p, a } = pair(); join(w, p, a); wait(w, 0.2);
    const drop = () => { p.invuln = 0; p.hp = 1; const f = spawn(w, 'wolf', { x: p.x + 1, z: p.z }); f.might = 50; let n = 0; while (p.downT <= 0 && n++ < 200) { w.spawnT = 9; p.invuln = 0; step(w, { 0: NO_INPUT }); } w.actors = w.actors.filter((x) => x.kind !== 'wolf'); };
    // The guard would take the blow, so stand back a moment.
    a.x = p.x - 14; drop(); expect(p.downT).toBeGreaterThan(5); p.coin = 77;
    wait(w, 5); expect(p.downT).toBeLessThanOrEqual(0); expect(p.hp).toBeGreaterThan(1); expect(p.coin).toBe(77);
    a.x = p.x - 14; drop(); expect(p.downT).toBeLessThan(2);
  });
  it('brings you both home if you fall as well', () => {
    const { w, p, a } = fell(); p.hp = 0; p.downT = 0.1; wait(w, 0.3);
    expect(a.dead).toBe(false); expect(a.downT).toBeUndefined(); expect(dist(a, p)).toBeLessThan(4);
  });
});

describe('keeping track of them', () => {
  it('survives a save, and sends them home when their friend leaves', () => {
    const { w, p, a } = pair(); join(w, p, a); const back = parse(serialize(w))!;
    expect(companionOf(back, back.players[0])!.id).toBe(a.id);
    removePlayer(w, 0); expect(a.with).toBeUndefined(); expect(a.max).toBe(90);
  });
});
