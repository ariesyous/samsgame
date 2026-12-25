import { describe, expect, it } from 'vitest';
import { companionOf } from '../src/sim/company';
import { makeMap } from '../src/sim/gen';
import { itemName } from '../src/sim/items';
import { newDay, playerKey, spawn } from '../src/sim/life';
import { atBoard, atSmith, atTrader, command, smalltalk } from '../src/sim/orders';
import { atPeace, callAid, campOpen, demand, earn, LADDER, notPaying, openCamp, priceOn, rankOf, RANKS, sendHunters } from '../src/sim/paths';
import { askOf, favoursDone, payBounty, priceOf, progress } from '../src/sim/rpg';
import { parse, serialize } from '../src/sim/save';
import { FEARED_LINES, OUTLAW_LINES } from '../src/sim/stories';
import { type Actor, Btn, dist, living, NO_INPUT, type Player, TICK, type World } from '../src/sim/types';
import { addPlayer, createWorld, hostileToPlayer, hurtActor, step, useTarget } from '../src/sim/world';

const start = (level = 12) => { const w = createWorld('EMB2-7KQ4M'), p = addPlayer(w, 0, 'Ash'); p.level = level; return { w, p, m: makeMap(w.seed) }; };
const beside = (p: Player, a: Actor) => { p.x = a.x + 1; p.z = a.z; };
const wait = (w: World, seconds: number, buttons = 0) => { for (let i = 0; i < seconds / TICK; i++) step(w, { 0: { ...NO_INPUT, buttons } }); };
const meek = (w: World) => living(w).find((a) => a.job === 'farmer' && !a.persona!.traits.some((t) => t === 'brave' || t === 'hot-headed'))!;

describe('trust and dread', () => {
  it('are kept apart, and every rank of both hands something over once', () => {
    const { w, p } = start();
    for (const path of ['trust', 'dread'] as const) {
      expect(LADDER[path]).toHaveLength(RANKS.length);
      RANKS.forEach((n, i) => { w.events = []; earn(w, p, path, n - p[path]); expect(rankOf(p, path)).toBe(i + 1); expect(w.events.filter((e) => e.k === 'rank')).toHaveLength(1); });
    }
    const named = [...p.bag, ...Object.values(p.gear)].filter((i) => i?.unique).map((i) => itemName(i!)).sort();
    expect(named).toEqual(['Coat of Many Hands', 'Hood of Long Shadows']);
    expect(p.perks).toEqual(expect.arrayContaining(['beloved', 'feared']));
    const had = p.bag.length; earn(w, p, 'trust', 50); expect(p.bag.length).toBe(had);
  });
  it('both pay at dawn, both move prices, and neither takes anything away', () => {
    const value = (path: 'trust' | 'dread', n: number) => { const { w, p } = start(); p[path] = n; const coin = p.coin, mats = Object.values(p.mats).reduce((a, b) => a + b, 0), potions = p.potions; for (let i = 0; i < 10; i++) { p.potions = potions; newDay(w); } return { coin: p.coin - coin, mats: Object.values(p.mats).reduce((a, b) => a + b, 0) - mats, gear: p.bag.length }; };
    const none = value('trust', 0), kind = value('trust', 60), cruel = value('dread', 60);
    expect(kind.mats).toBeGreaterThan(none.mats + 50); expect(cruel.coin).toBeGreaterThan(none.coin + 500);
    expect(kind.gear).toBeGreaterThan(none.gear); expect(cruel.gear).toBeGreaterThan(none.gear);
    const { w, p } = start(), item = p.gear.weapon!, plain = { ask: askOf(p, 100), get: priceOf(w, { ...item, tier: 5 }, p) };
    p.trust = 20; expect(askOf(p, 100)).toBeLessThan(plain.ask); expect(priceOf(w, { ...item, tier: 5 }, p)).toBeGreaterThan(plain.get);
    p.trust = 0; p.dread = 20; expect(askOf(p, 100)).toBeLessThan(plain.ask);
  });
});

describe('taking what you want', () => {
  it('pays, once every two days, and counts toward the story by halves', () => {
    const { w, p } = start(), a = meek(w), coin = p.coin; beside(p, a);
    command(w, p, { c: 'demand', id: a.id });
    expect(p.coin).toBeGreaterThan(coin + 30); expect(p.dread).toBeGreaterThan(0); expect(favoursDone(w)).toBe(0.5); expect(a.dead).toBe(false);
    expect(notPaying(w, a)).not.toBe(''); const now = p.coin; command(w, p, { c: 'demand', id: a.id }); expect(p.coin).toBe(now);
    w.time += 2.1; newDay(w); expect(notPaying(w, a)).toBe('');
  });
  it('carries the first chapter on its own', () => {
    const { w, p } = start(); w.step = 3;
    for (const a of living(w)) { if (w.step !== 3) break; beside(p, a); while (!notPaying(w, a)) demand(w, p, a); if (a.stand) hurtActor(w, a, a.hp - 1, playerKey(p)); progress(w); }
    expect(w.step).toBeGreaterThan(3); expect(living(w)).toHaveLength(12);
  });
  it('meets some who stand up to you, who give in for double rather than die', () => {
    const { w, p } = start(), g = living(w).find((a) => a.job === 'guard')!; beside(p, g);
    for (let i = 0; i < 40 && !g.stand; i++) { delete w.opened['paid:' + g.id]; demand(w, p, g); }
    expect(g.stand).toBe(playerKey(p)); expect(hostileToPlayer(g, p)).toBe(true);
    // Nobody else joins in over a purse.
    expect(living(w).filter((a) => a.provoked)).toEqual([g]);
    const coin = p.coin; hurtActor(w, g, 1e6, playerKey(p));
    expect(g.dead).toBe(false); expect(g.hp).toBeGreaterThan(0); expect(g.provoked).toBe(false); expect(p.coin).toBeGreaterThan(coin + 60);
  });
  it('makes a killing worth something, and brings the guards', () => {
    const { w, p } = start(), a = meek(w), guard = living(w).find((x) => x.job === 'guard')!;
    guard.x = a.x + 5; guard.z = a.z; beside(p, a);
    command(w, p, { c: 'provoke', id: a.id }); expect(guard.provoked).toBe(true);
    const before = { coin: p.coin, xp: p.xp + p.level * 1e6, dread: p.dread };
    hurtActor(w, a, 1e6, playerKey(p));
    expect(a.dead).toBe(true); expect(p.coin).toBeGreaterThan(before.coin + 50); expect(p.xp + p.level * 1e6).toBeGreaterThan(before.xp); expect(p.dread).toBeGreaterThan(before.dread);
    newDay(w); expect(guard.provoked).toBeFalsy();
  });
  it('gets you a different sort of conversation', () => {
    const { w, p } = start(), a = living(w)[0]; a.rel[playerKey(p)] = -40; p.dread = 10;
    expect(FEARED_LINES).toContain(smalltalk(w, p, a.id, 0));
  });
  it('sends hunters after you who carry the price on your head', () => {
    const { w, p, m } = start(); w.actors = w.actors.filter((a) => a.side === 'village' && a.kind === 'villager'); p.x = 60; p.z = 30; p.wanted = 4; p.coin = 0;
    const price = priceOn(p); expect(sendHunters(w, m, p)).toBe(true);
    const party = w.actors.filter((a) => a.kind === 'hunter'), lead = party.find((a) => a.purse)!;
    expect(party.length).toBeGreaterThanOrEqual(2); expect(lead.purse).toBe(price); expect(living(w)).toHaveLength(12); expect(p.wanted).toBe(0);
    const far = Math.min(...party.map((a) => dist(a, p))); p.invuln = 1.4; for (let i = 0; i < 90; i++) { p.invuln = 1.4; w.spawnT = 9; step(w, { 0: NO_INPUT }); }
    expect(Math.min(...party.map((a) => dist(a, p)))).toBeLessThan(far - 6);
    hurtActor(w, lead, 1e9, playerKey(p)); expect(p.coin).toBeGreaterThanOrEqual(price); expect(w.events.some((e) => e.k === 'loot')).toBe(true);
  });
});

describe('the camp', () => {
  it('lets the feared go by until they pick a fight, and only for them', () => {
    const { w, p, m } = start(), q = addPlayer(w, 1, 'Bo'), b = spawn(w, 'bandit', m.places.camp);
    expect(hostileToPlayer(b, p)).toBe(true); p.dread = 20;
    expect(atPeace(b, p)).toBe(true); expect(hostileToPlayer(b, p)).toBe(false); expect(hostileToPlayer(b, q)).toBe(true);
    p.x = b.x + 2; p.z = b.z; q.x = -80; q.z = -80; p.hp = 50; w.actors = [b, ...w.actors.filter((a) => a.kind === 'villager')]; w.spawnT = 99;
    wait(w, 3); expect(p.hp).toBeGreaterThanOrEqual(50);
    command(w, p, { c: 'focus', id: b.id }); expect(hostileToPlayer(b, p)).toBe(true);
    hurtActor(w, b, 1, playerKey(p)); expect(b.provoked).toBe(true); p.focus = ''; expect(hostileToPlayer(b, p)).toBe(true);
    newDay(w); expect(hostileToPlayer(b, p)).toBe(false);
  });
  it('is yours if you beat the chief while they fear you, with a forge, a trader and work', () => {
    const { w, p, m } = start(); p.dread = 20; const chief = spawn(w, 'chief', m.places.camp);
    expect(hostileToPlayer(chief, p)).toBe(true);
    hurtActor(w, chief, 1e9, playerKey(p)); expect(w.seat).toBe(playerKey(p));
    p.x = m.places.camp.x; p.z = m.places.camp.z;
    expect(atSmith(w, p) && atTrader(w, p) && atBoard(w, p)).toBe(true); expect(useTarget(w, p)).toMatchObject({ kind: 'board', id: 'camp' });
    const q = addPlayer(w, 1, 'Bo'); q.x = p.x; q.z = p.z; expect(atSmith(w, q)).toBe(false);
    newDay(w); expect(w.bounties.filter((b) => b.camp).length).toBeGreaterThanOrEqual(3); expect(w.actors.filter((a) => a.crew && !a.dead)).toHaveLength(5);
    const smith = w.actors.find((a) => a.crew && a.job === 'smith')!; expect(OUTLAW_LINES).toContain(smalltalk(w, p, smith.id, 0));
  });
  it('gives work that counts as a favour and adds to the dread', () => {
    const { w, p } = start(); openCamp(w, p); newDay(w);
    const job = w.bounties.find((b) => b.camp && b.kind === 'raid')!; job.taken = true; p.x = job.spot!.x + 20; p.z = job.spot!.z; w.spawnT = 0; step(w, {});
    const guards = w.actors.filter((a) => a.bounty === job.id); expect(guards).toHaveLength(job.need);
    const had = favoursDone(w), dread = p.dread, coin = p.coin;
    for (const g of guards) hurtActor(w, g, 1e9, playerKey(p));
    expect(favoursDone(w)).toBe(had + 1); expect(p.dread).toBeGreaterThan(dread + 3); expect(p.coin).toBeGreaterThan(coin + job.coin * 0.9); expect(w.bounties).not.toContain(job);
    w.chapter = 5; w.step = 1; const shake = w.bounties.find((b) => b.camp)!; payBounty(w, shake, p); expect(favoursDone(w, 1)).toBe(1);
  });
  it('has people who will walk with a captain, and nobody else', () => {
    const { w, p } = start(); openCamp(w, p); const a = w.actors.find((x) => x.crew && x.job === 'woodcutter')!; beside(p, a);
    p.dread = 20; command(w, p, { c: 'join', id: a.id }); expect(companionOf(w, p)).toBeUndefined();
    p.dread = 40; command(w, p, { c: 'join', id: a.id }); expect(companionOf(w, p)).toBe(a);
    command(w, p, { c: 'part', id: a.id }); expect(a.with).toBeUndefined(); expect(a.side).toBe('bandit');
  });
  it('fills the houses you empty with a smith, a trader and a healer among them', () => {
    const { w, p } = start(); p.dread = 40;
    for (const a of living(w)) hurtActor(w, a, 1e9, playerKey(p));
    w.spawnT = 0; step(w, {});
    const jobs = living(w).map((a) => a.job); expect(jobs).toEqual(expect.arrayContaining(['smith', 'trader', 'healer', 'farmer', 'guard']));
    expect(living(w).every((a) => a.outlaw)).toBe(true); expect(campOpen(w) || w.seat === undefined).toBe(true);
    // Nobody is short of a story for it: the step moves on by itself.
    w.step = 3; progress(w); expect(w.step).toBeGreaterThan(3);
  });
});

describe('help when it counts', () => {
  it('brings neighbours to a boss, and sends them home hurt rather than dead', () => {
    const { w, p, m } = start(); p.trust = 60; for (const a of living(w)) a.rel[playerKey(p)] = 50;
    p.x = m.places.ruins.x; p.z = m.places.ruins.z; const king = spawn(w, 'king', p); king.x += 10;
    callAid(w, p); const come = w.actors.filter((a) => a.aid); expect(come).toHaveLength(2); expect(companionOf(w, p)).toBeUndefined();
    hurtActor(w, come[0], 1e9, king.id); expect(come[0].dead).toBe(false); expect(come[0].with).toBeUndefined(); expect(dist(come[0], come[0].post)).toBeLessThan(2);
    hurtActor(w, king, 1e9, playerKey(p)); wait(w, 0.2); expect(w.actors.some((a) => a.aid)).toBe(false);
  });
  it('brings your crew if that is who you have', () => {
    const { w, p, m } = start(); openCamp(w, p); p.dread = 60; p.x = m.places.forest.x; p.z = m.places.forest.z; spawn(w, 'greyjaw', { x: p.x + 8, z: p.z });
    callAid(w, p); expect(w.actors.filter((a) => a.aid && a.outlaw)).toHaveLength(2);
  });
});

describe('older saves', () => {
  it('are owed trust for what was already done', () => {
    const { w } = start(); w.built = ['palisade', 'granary']; w.stories[living(w)[0].id] = { stage: 4, have: 0 };
    const old = JSON.parse(serialize(w)); delete old.deeds; for (const p of old.players) { delete p.trust; delete p.dread; delete p.claimed; delete p.wanted; }
    const back = parse(JSON.stringify(old))!; expect(back.players[0]).toMatchObject({ trust: 8, dread: 0, claimed: [], wanted: 0 });
    back.spawnT = 0; step(back, { 0: { ...NO_INPUT, buttons: Btn.Use } }); expect(back.players[0].claimed).toEqual(['trust1']);
  });
});
