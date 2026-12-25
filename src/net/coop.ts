/**
 * Co-op. Only the host runs the world. Guests send what they are pressing, the host sends back what happened.
 * A guest moves their own hero straight away and lets the host's answer pull it gently into line.
 */
import { clean, command, type Command } from '../sim/orders';
import { ALL_BUTTONS, type Ev, type Input, MAX_PLAYERS, NO_INPUT, TICK, type Player, type World } from '../sim/types';
import { addPlayer, removePlayer, step, steer } from '../sim/world';

export interface Pipe { send(text: string): void }

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(-1, Math.min(1, v)) * 1000) / 1000 : 0);
/** The only way input from outside gets in. */
export const tidy = (i: Partial<Input> | undefined): Input => ({ mx: num(i?.mx), mz: num(i?.mz), buttons: Number.isInteger(i?.buttons) ? (i!.buttons as number) & ALL_BUTTONS : 0 });
const read = (text: string): Record<string, unknown> | null => { try { const m = JSON.parse(text); return m && typeof m === 'object' ? m : null; } catch { return null; } };

interface Guesting { pipe: Pipe; slot: number; input: Input; latch: number; talked: number }

export class Host {
  private guests = new Map<number, Guesting>(); private events: Ev[] = []; private ticks = 0; private sentRev = -1;
  /** A guest said something to one of the AI folk. Answer with `reply`. */
  onTalk: (p: Player, id: string, text: string, reply: (answer: string) => void) => void = () => {};
  onParty: (text: string) => void = () => {};
  constructor(public world: World, private version: string) {}
  get count() { return this.guests.size; }

  hear(id: number, pipe: Pipe, text: string) {
    const m = read(text); if (!m) return;
    const g = this.guests.get(id), w = this.world;
    if (m.k === 'hi' && !g) {
      const refuse = (why: string) => pipe.send(JSON.stringify({ k: 'no', why }));
      if (m.v !== this.version) return refuse('old');
      const slot = [1, 2, 3].find((s) => s < MAX_PLAYERS && !w.players.some((p) => p.slot === s));
      if (!slot) return refuse('full');
      let name = clean(m.name, 14) || 'Friend';
      while (w.players.some((p) => p.name === name)) name = `${name.slice(0, 12)} ${slot + 1}`;
      addPlayer(w, slot, name);
      this.guests.set(id, { pipe, slot, input: NO_INPUT, latch: 0, talked: 0 });
      pipe.send(JSON.stringify({ k: 'welcome', slot, world: w }));
      this.onParty(`${name} joined.`);
    } else if (!g) return;
    else if (m.k === 'in') { g.input = tidy(m.i as Input); g.latch |= g.input.buttons; }
    else {
      const p = w.players.find((q) => q.slot === g.slot)!;
      if (m.k === 'cmd') command(w, p, m.cmd);
      else if (m.k === 'talk' && this.ticks - g.talked > 90) {
        g.talked = this.ticks;
        const to = String(m.id);
        this.onTalk(p, to, clean(m.text, 200), (answer) => pipe.send(JSON.stringify({ k: 'reply', id: to, text: answer })));
      }
    }
  }

  leave(id: number) {
    const g = this.guests.get(id); if (!g) return;
    const name = this.world.players.find((p) => p.slot === g.slot)?.name;
    this.guests.delete(id); removePlayer(this.world, g.slot);
    if (name) this.onParty(`${name} left.`);
  }

  /** Run one step with the host's input and the latest from everyone else. */
  tick(local: Input) {
    const inputs: Record<number, Input> = { 0: local };
    for (const g of this.guests.values()) { inputs[g.slot] = { ...g.input, buttons: g.input.buttons | g.latch }; g.latch = 0; }
    step(this.world, inputs);
    this.events.push(...this.world.events);
    this.ticks++;
    if (this.ticks % 2) return;
    const w = this.world;
    if (this.guests.size) {
      // Slow-changing things, bags among them, go in full at most once a second. The rest goes many times a second.
      if (w.rev !== this.sentRev && this.ticks % 30 === 0) { this.sentRev = w.rev; this.all({ k: 'world', world: w }); }
      const r = (v: number) => Math.round(v * 100) / 100;
      this.all({
        k: 'snap', time: w.time, village: w.village, chapter: w.chapter, step: w.step, tally: w.tally, wave: w.wave, scene: w.scene, deep: w.deep, zones: w.zones, players: w.players.map(({ bag, sold, ...p }) => p), events: this.events,
        actors: w.actors.map((a) => [a.id, r(a.x), r(a.z), r(a.facing), a.hp, a.state, a.dead ? r(a.deadT) : -1, r(a.hurtT), a.say, a.downT ? r(a.downT) : 0]),
      });
    }
    this.events = [];
  }
  private all(m: object) { const t = JSON.stringify(m); for (const g of this.guests.values()) g.pipe.send(t); }
}

export class Guest {
  world: World | null = null;
  slot = -1;
  onStart: () => void = () => {}; onRefused: (why: string) => void = () => {}; onReply: (id: string, text: string) => void = () => {};
  private events: Ev[] = []; private last = '';
  private since = 0;
  constructor(private pipe: Pipe, version: string, name: string) { this.say({ k: 'hi', v: version, name }); }
  private say(m: object) { this.pipe.send(JSON.stringify(m)); }
  private get me() { return this.world?.players.find((p) => p.slot === this.slot); }

  hear(text: string) {
    const m = read(text); if (!m) return;
    if (m.k === 'no') this.onRefused(String(m.why));
    else if (m.k === 'welcome') { this.world = m.world as World; this.slot = m.slot as number; this.world.events = []; this.onStart(); }
    else if (!this.world) return;
    else if (m.k === 'world') {
      const mine = this.me;
      this.world = m.world as World; this.world.events = [];
      if (mine) this.adopt(mine);
    } else if (m.k === 'reply') this.onReply(String(m.id), clean(m.text, 320));
    else if (m.k === 'snap') {
      const w = this.world, mine = this.me;
      w.time = m.time as number; w.village = m.village as World['village'];
      w.chapter = m.chapter as number; w.step = m.step as number; w.tally = m.tally as number; w.wave = m.wave as number; w.scene = m.scene as World['scene']; w.deep = m.deep as World['deep']; w.zones = m.zones as World['zones'];
      // Bags are only sent with the whole world, so keep the ones we have.
      w.players = (m.players as Player[]).map((p) => { const had = w.players.find((q) => q.slot === p.slot); return { ...p, bag: had?.bag ?? [], ...(had?.sold ? { sold: had.sold } : {}) }; });
      if (mine) this.adopt(mine);
      const here = new Set<string>();
      for (const [id, x, z, facing, hp, state, deadT, hurtT, say, downT] of m.actors as [string, number, number, number, number, World['actors'][number]['state'], number, number, string, number][]) {
        const a = w.actors.find((q) => q.id === id); if (!a) continue;
        here.add(id);
        Object.assign(a, { x, z, facing, hp, state, dead: deadT >= 0, deadT: Math.max(0, deadT), hurtT, say });
        if (downT) a.downT = downT; else delete a.downT;
      }
      w.actors = w.actors.filter((a) => here.has(a.id));
      this.events.push(...(m.events as Ev[]));
    }
  }
  /** Keep our own idea of where we stand, unless the host strongly disagrees. */
  private adopt(mine: Player) {
    const theirs = this.me; if (!theirs) return;
    const far = Math.hypot(theirs.x - mine.x, theirs.z - mine.z) > 3 || theirs.downT > 0 || theirs.dodgeT > 0;
    if (!far) { theirs.x = mine.x + (theirs.x - mine.x) * 0.12; theirs.z = mine.z + (theirs.z - mine.z) * 0.12; if (mine.moving && theirs.atkT <= 0) theirs.facing = mine.facing; }
  }
  tick(local: Input) {
    const me = this.me, f = tidy(local);
    if (me && this.world) steer(this.world, me, f, TICK);
    const now = JSON.stringify(f);
    // Send changes at once, and repeat now and then.
    if (now !== this.last || ++this.since > 6) { this.last = now; this.since = 0; this.say({ k: 'in', i: f }); }
  }
  command(c: Command['c'], id = '') { this.say({ k: 'cmd', cmd: { c, id } }); }
  talk(id: string, text: string) { this.say({ k: 'talk', id, text }); }
  drain() { const e = this.events; this.events = []; return e; }
}
