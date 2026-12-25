import { describe, expect, it } from 'vitest';
import { Guest, Host, tidy } from '../src/net/coop';
import { spawn } from '../src/sim/life';
import { rankOf } from '../src/sim/paths';
import { ALL_BUTTONS, living, NO_INPUT } from '../src/sim/types';
import { addPlayer, createWorld, hostileToPlayer, hurtActor } from '../src/sim/world';

function pair(name = 'Bo', version = 'a', guestVersion = version) {
  const w = createWorld('EMB2-7KQ4M'); addPlayer(w, 0, 'Ash');
  const host = new Host(w, version);
  const toGuest: string[] = [], toHost: string[] = [];
  const guest = new Guest({ send: (t) => toHost.push(t) }, guestVersion, name);
  const wire = { send: (t: string) => toGuest.push(t) };
  const flush = () => { for (const t of toHost.splice(0)) host.hear(1, wire, t); for (const t of toGuest.splice(0)) guest.hear(t); };
  return { w, host, guest, flush };
}

describe('co-op', () => {
  it('lets a friend join, walk, be seen and leave with their things kept', () => {
    const { w, host, guest, flush } = pair();
    flush();
    expect(guest.slot).toBe(1); expect(w.players).toHaveLength(2);
    const start = w.players[1].x;
    for (let i = 0; i < 90; i++) { guest.tick({ mx: 1, mz: 0, buttons: 0 }); flush(); host.tick(NO_INPUT); flush(); }
    expect(w.players[1].x).toBeGreaterThan(start + 3);
    const mine = guest.world!.players.find((p) => p.slot === 1)!;
    expect(Math.abs(mine.x - w.players[1].x)).toBeLessThan(2);
    expect(guest.world!.actors.length).toBe(w.actors.length);
    w.players[1].coin = 99;
    host.leave(1);
    expect(w.players).toHaveLength(1);
    expect(addPlayer(w, 1, 'Bo').coin).toBe(99);
  });
  it('lets a friend act on their own things', () => {
    const { w, guest, flush } = pair();
    flush();
    const bo = w.players[1];
    bo.offer = ['edge', 'swift', 'vigour']; bo.pending = 1;
    guest.command('perk', 'swift'); flush();
    expect(bo.perks).toEqual(['swift']); expect(w.players[0].perks).toEqual([]);
  });
  it('turns away another version', () => {
    const { w, guest, flush } = pair('Bo', 'a', 'b');
    let why = ''; guest.onRefused = (x) => { why = x; };
    flush();
    expect(why).toBe('old'); expect(w.players).toHaveLength(1);
  });
  it('trusts nothing a guest sends', () => {
    expect(tidy({ mx: 99, mz: NaN, buttons: 4095 })).toEqual({ mx: 1, mz: 0, buttons: ALL_BUTTONS });
    const { w, host, flush } = pair('<img src=x>');
    flush();
    expect(w.players[1].name).not.toMatch(/[<>]/);
    host.hear(1, { send: () => {} }, 'junk'); host.hear(1, { send: () => {} }, '{"k":"cmd","cmd":"give me everything"}');
  });
  it('shows a friend who walks with whom, who is down, and what the story is staging', () => {
    const { w, host, guest, flush } = pair(); flush();
    const go = (n: number) => { for (let i = 0; i < n; i++) { guest.tick(NO_INPUT); flush(); host.tick(NO_INPUT); flush(); } };
    go(40); expect(guest.world!.scene).toEqual(w.scene); expect(guest.world!.scene!.k).toBe('shout'); expect(guest.world!.actors.filter((a) => a.part === 'pins')).toHaveLength(3);
    const bo = w.players[1], a = living(w).find((x) => x.job === 'guard')!; a.rel['p:Bo'] = 40; a.x = bo.x + 1; a.z = bo.z;
    guest.command('join', a.id); flush(); expect(a.with).toBe('p:Bo'); go(40);
    const theirs = () => guest.world!.actors.find((x) => x.id === a.id)!; expect(theirs().with).toBe('p:Bo');
    hurtActor(w, a, 1e9, 'x'); go(4); expect(theirs().downT).toBeGreaterThan(10); expect(theirs().downT).toBeLessThan(12);
    // Whoever is nearest can get them up, not only the one they set out with.
    const ash = w.players[0]; ash.x = a.x + 1; ash.z = a.z; for (let i = 0; i < 70; i++) { host.tick({ ...NO_INPUT, buttons: 4 }); flush(); } expect(a.downT).toBeUndefined(); go(4); expect(theirs().downT).toBeUndefined();
  });
  it('lets two friends in one world be thought of differently', () => {
    const { w, flush } = pair(); flush();
    const [ash, bo] = w.players, bandit = spawn(w, 'bandit', { x: 40, z: 0 }), a = living(w).find((x) => x.job === 'farmer')!; bo.dread = 30; ash.trust = 30;
    expect(rankOf(bo, 'dread')).toBeGreaterThanOrEqual(2); expect(hostileToPlayer(bandit, ash)).toBe(true); expect(hostileToPlayer(bandit, bo)).toBe(false); expect(hostileToPlayer(a, ash)).toBe(false);
  });
});
