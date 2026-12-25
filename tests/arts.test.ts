import { describe, expect, it } from 'vitest';
import { ART_FULL, ARTS, artOf, slipping } from '../src/sim/arts';
import { FOES } from '../src/sim/foes';
import { plainItem } from '../src/sim/items';
import { playerKey, spawn } from '../src/sim/life';
import { offer, PERKS, refit, takePerk } from '../src/sim/rpg';
import { parse, serialize } from '../src/sim/save';
import { type Actor, Btn, dist, isBoss, type Kind, NO_INPUT, type Player, TICK, WEAPON_TYPES, type WeaponType, type World } from '../src/sim/types';
import { addPlayer, blow, createWorld, hurtActor, step } from '../src/sim/world';

/** An empty field well away from everything, and somebody to stand in it. */
function field(type: WeaponType = 'sword', perks: string[] = []) {
  const w = createWorld('EMB2-7KQ4M'), p = addPlayer(w, 0, 'Ash'); w.actors = []; w.spawnT = 1e9; w.time = 1.2;
  p.level = 30; p.perks = perks; p.gear.weapon = plainItem(900, 'weapon', 6, type); p.x = 22; p.z = 4; p.facing = 0; p.invuln = 0; refit(w, p); p.hp = p.max;
  return { w, p };
}
const foe = (w: World, kind: Kind, x: number, z: number, hp = 1e7): Actor => { const a = spawn(w, kind, { x, z }); a.max = a.hp = hp; a.home = { x, z }; return a; };
const run = (w: World, seconds: number, buttons = 0) => { for (let i = 0; i < Math.round(seconds / TICK); i++) step(w, { 0: { ...NO_INPUT, buttons } }); };
const mark = (w: World, p: Player, damage = 50) => w.zones.push({ x: p.x, z: p.z, r: 2, t: 0, dur: 0.1, damage, kind: 'slam', fx: 0, fz: 0, side: 'wild', by: 'x' });

describe('a perfect dodge', () => {
  it('takes no harm, sharpens the next blow, fills the meter and brings skills back sooner', () => {
    const { w, p } = field(); p.cds = [5, 5, 5, 5, 5]; mark(w, p); step(w, { 0: { ...NO_INPUT, buttons: Btn.Dodge } }); run(w, 0.15);
    expect(p.hp).toBe(p.max); expect(p.riposteT).toBeGreaterThan(2.5); expect(p.edge).toBe(30); expect(p.cds[0]).toBeLessThan(4);
    expect(w.events.filter((e) => e.k === 'perfect')).toHaveLength(1);
    const a = foe(w, 'boar', p.x, p.z + 2); a.state = 'recover'; a.t = 99; p.facing = 0; p.dodgeT = -1; w.events = []; run(w, 0.5, Btn.Attack);
    expect(w.events.find((e) => e.k === 'hit')?.crit).toBe(true); expect(p.riposteT).toBeLessThanOrEqual(0);
  });
  it('needs a blow to land: rolling about in a field earns nothing', () => {
    const { w, p } = field(); step(w, { 0: { ...NO_INPUT, buttons: Btn.Dodge } }); run(w, 0.4); expect(p.edge).toBe(0); expect(p.riposteT).toBeLessThanOrEqual(0);
  });
  it('is not given for standing still', () => { const { w, p } = field(); mark(w, p); run(w, 0.2); expect(p.hp).toBeLessThan(p.max); expect(p.edge).toBe(0); });
});

describe('weapon arts', () => {
  it.each([...WEAPON_TYPES])('fill up as blows land, then the third stroke is a great one (%s)', (type) => {
    const { w, p } = field(type), a = foe(w, 'yeti', p.x, p.z + 2); a.state = 'recover'; a.t = 1e6;
    let n = 0; while (!w.events.some((e) => e.k === 'art') && n++ < 60 / TICK) { a.t = 1e6; a.state = 'recover'; a.x = p.x + Math.sin(p.facing) * 2; a.z = p.z + Math.cos(p.facing) * 2; w.events = []; step(w, { 0: { ...NO_INPUT, buttons: Btn.Attack } }); }
    const e = w.events.find((x) => x.k === 'art')!; expect(e.id).toBe(type); expect(e.text).toBe(artOf(p).name); expect(p.edge).toBeLessThan(ART_FULL);
    expect(n * TICK).toBeGreaterThan(4); expect(n * TICK).toBeLessThan(40);
    const great = w.events.filter((x) => x.k === 'hit').reduce((s, x) => s + x.n!, 0); hurtActor(w, a, 0, ''); w.events = []; blow(w, p, a, 1.7);
    expect(great).toBeGreaterThan(w.events.find((x) => x.k === 'hit')!.n! * 1.05);
  });
  const ready = (type: WeaponType) => { const s = field(type); s.p.edge = ART_FULL; s.p.chain = 1; s.p.chainT = 5; return s; };
  const hurt = (list: Actor[]) => list.map((a) => a.hp < a.max);
  it('each do something of their own', () => {
    { const { w, p } = ready('sword'); const l = [foe(w, 'boar', p.x, p.z + 3), foe(w, 'boar', p.x, p.z + 9), foe(w, 'boar', p.x + 6, p.z)]; run(w, 0.3, Btn.Attack); expect(hurt(l)).toEqual([true, true, false]); }
    { const { w, p } = ready('axe'); const a = foe(w, 'boar', p.x, p.z + 2.5); run(w, 0.3, Btn.Attack); expect(a.crackT).toBeGreaterThan(4); }
    { const { w, p } = ready('spear'); const z = p.z, l = [foe(w, 'boar', p.x, p.z + 3), foe(w, 'boar', p.x, p.z + 7)]; run(w, 0.3, Btn.Attack); expect(hurt(l)).toEqual([true, true]); expect(p.z).toBeGreaterThan(z + 5); }
    { const { w, p } = ready('hammer'); const l = [foe(w, 'boar', p.x, p.z + 3), foe(w, 'boar', p.x - 5, p.z), foe(w, 'boar', p.x, p.z - 5)]; run(w, 0.3, Btn.Attack); expect(hurt(l)).toEqual([true, true, true]); expect(l.every((a) => a.state === 'recover' && a.t > 1)).toBe(true); }
    { const { w, p } = ready('daggers'); const a = foe(w, 'boar', p.x, p.z + 3), was = p.z; run(w, 0.3, Btn.Attack); expect(p.z).toBeGreaterThan(a.z - 0.5); expect(p.z).toBeGreaterThan(was + 2); expect(w.events.filter((e) => e.k === 'hit' && e.crit).length).toBeGreaterThanOrEqual(6); }
  });
  it('wait for something to use them on', () => { const { w, p } = ready('sword'); run(w, 1, Btn.Attack); expect(p.edge).toBe(ART_FULL); });
  it('are all described', () => { for (const t of WEAPON_TYPES) expect(ARTS[t].text.length).toBeGreaterThan(20); });
});

describe('choosing how you fight', () => {
  const builds = Object.keys(PERKS).filter((id) => PERKS[id].build);
  it('comes every eight levels, three at a time, and older heroes are owed theirs', () => {
    expect(builds).toHaveLength(12);
    const { w, p } = field(); p.level = 24; p.pending = 2;
    for (let i = 0; i < 3; i++) { offer(w, p); expect(p.offer).toHaveLength(3); expect(p.offer.every((id) => PERKS[id].build)).toBe(true); takePerk(w, p, p.offer[0]); }
    // Then the ordinary ones, none of them lost.
    expect(p.pending).toBe(2); expect(p.offer).toHaveLength(3); expect(p.offer.some((id) => PERKS[id].build)).toBe(false); expect(new Set(p.perks).size).toBe(3);
    p.level = 200; p.offer = []; for (let i = 0; i < 9; i++) { offer(w, p); takePerk(w, p, p.offer[0]); } offer(w, p); expect(p.offer.some((id) => PERKS[id].build)).toBe(false);
  });
  it('wildfire burns, lanterns chain, footprints burst', () => {
    { const { w, p } = field('sword', ['wildfire']), a = foe(w, 'boar', p.x, p.z + 9); a.state = 'held'; blow(w, p, a, 1, true); a.state = 'recover'; a.t = 99; const hp = a.hp; run(w, 2); expect(a.hp).toBeLessThan(hp); }
    { const { w, p } = field('sword', ['pyre']), a = foe(w, 'boar', p.x, p.z + 9, 10), b = foe(w, 'boar', p.x + 2, p.z + 9); hurtActor(w, a, 99, playerKey(p)); run(w, 0.5); expect(b.hp).toBeLessThan(b.max); }
    { const { w, p } = field('sword', ['embers']), a = foe(w, 'boar', p.x + 2, p.z); a.state = 'recover'; a.t = 99; step(w, { 0: { ...NO_INPUT, buttons: Btn.Dodge } }); run(w, 0.4); expect(a.hp).toBeLessThan(a.max); }
  });
  it('ghosts have longer to slip, and it mends them', () => {
    const { w, p } = field('sword', ['ghost']); p.hp = p.max / 2; p.dodgeT = -0.1; expect(slipping(p)).toBe(true); mark(w, p); for (const z of w.zones) z.t = 0.09; step(w, { 0: NO_INPUT }); expect(p.hp).toBeGreaterThan(p.max * 0.54);
    p.perks = []; expect(slipping(p)).toBe(false);
  });
  it('the last laugh, nothing to lose and a name that carries all hit harder', () => {
    const total = (perks: string[], set: (p: Player) => void) => { const { w, p } = field('sword', perks), a = foe(w, 'boar', p.x, p.z + 2); set(p); for (let i = 0; i < 60; i++) blow(w, p, a, 1); return a.max - a.hp; };
    expect(total(['reaper'], (p) => { p.hp = p.max * 0.1; })).toBeGreaterThan(total([], (p) => { p.hp = p.max * 0.1; }) * 1.4);
    expect(total(['renown'], (p) => { p.trust = 90; p.dread = 90; })).toBeGreaterThan(total([], (p) => { p.trust = 90; }) * 1.3);
    const round = (perks: string[]) => { const { w, p } = field('sword', perks), behind = foe(w, 'boar', p.x, p.z - 2), front = foe(w, 'boar', p.x, p.z + 1.9); p.focus = front.id; p.riposteT = 2; run(w, 0.3, Btn.Attack); return behind.max - behind.hp; };
    expect(round([])).toBe(0); expect(round(['answer'])).toBeGreaterThan(0);
  });
  it('grave goods ward, showing off fills faster, keeping time and encores bring skills back', () => {
    { const { w, p } = field('sword', ['harvest']); hurtActor(w, foe(w, 'boar', p.x, p.z + 2, 5), 99, playerKey(p)); expect(p.shield).toBeCloseTo(p.max * 0.08, 0); }
    const hit = (perks: string[]) => { const { w, p } = field('sword', perks), a = foe(w, 'boar', p.x, p.z + 2); a.state = 'recover'; a.t = 99; p.cds = [6, 0, 0, 0, 0]; run(w, 0.3, Btn.Attack); return p; };
    expect(hit(['showpiece']).edge).toBeCloseTo(hit([]).edge * 2); expect(hit(['tempo']).cds[0]).toBeLessThan(hit([]).cds[0] - 0.2);
    const { w, p } = field('sword', ['encore']); let free = 0; for (let i = 0; i < 90; i++) { p.cds = [0, 0, 0, 0, 0]; p.leapT = 0; p.prev = 0; step(w, { 0: { ...NO_INPUT, buttons: Btn.Skill1 } }); if (p.cds[0] < 1) free++; } expect(free).toBeGreaterThan(15); expect(free).toBeLessThan(48);
  });
});

it('later foes are steeper, and early ones are as they were', () => {
  expect(FOES.wolf).toMatchObject({ hp: 30, damage: 9 }); expect(FOES.bandit).toMatchObject({ hp: 50, damage: 13 });
  expect(FOES.lion.damage).toBe(Math.round(300 * 1.4)); expect(Object.entries(FOES).filter(([k]) => isBoss(k as Kind)).every(([, f]) => f.hp > 1000)).toBe(true);
});
it('older heroes start with an empty meter', () => {
  const { w } = field(), old = JSON.parse(serialize(w)); for (const p of old.players) { delete p.edge; delete p.riposteT; }
  const p = parse(JSON.stringify(old))!.players[0]; expect(p.edge).toBe(0); expect(p.riposteT).toBe(0); expect(dist(p, p)).toBe(0);
});
