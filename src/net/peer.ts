import type { DataConnection, Peer } from 'peerjs';

/**
 * The wire between browsers. PeerJS's free public service introduces them, then they talk directly.
 * Each player can see the others' internet address, as with any direct connection.
 */
export type Trouble = 'nobody' | 'blocked' | 'lost' | 'old' | 'full';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', ROOM = 'ewck-', QUIET = 20000;
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const newCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map((n) => LETTERS[n % LETTERS.length]).join('');
const load = async () => (await import('peerjs')).Peer;

/** A connection that says when it has gone quiet. */
function tend(c: DataConnection, text: (t: string) => void, gone: () => void, open: () => void) {
  let heard = 0, beat = 0, over = false;
  const end = () => { if (over) return; over = true; clearInterval(beat); c.close(); gone(); };
  c.on('open', () => {
    heard = performance.now(); open();
    beat = window.setInterval(() => { if (c.open) c.send('.'); if (performance.now() - heard > QUIET) end(); }, 2000);
  });
  c.on('data', (d) => { heard = performance.now(); if (typeof d === 'string' && d !== '.' && !over) text(d); });
  c.on('close', end); c.on('error', end);
  return { send: (t: string) => { if (c.open) c.send(t); }, close: end };
}
export type Wire = ReturnType<typeof tend>;

abstract class Line {
  protected peer: Peer | null = null; protected done = false;
  constructor() { document.addEventListener('visibilitychange', this.wake); }
  /** Phones cut the introduction service off while the browser is in the background, such as while sharing a code. */
  protected wake = () => { if (!document.hidden && this.peer?.disconnected && !this.peer.destroyed && !this.done) this.peer.reconnect(); };
  close() {
    this.done = true; document.removeEventListener('visibilitychange', this.wake);
    const p = this.peer; setTimeout(() => p?.destroy(), 200);
  }
}

export interface RoomEvents { code(code: string): void; join(id: number, wire: Wire): void; text(id: number, text: string): void; leave(id: number): void; trouble(why: Trouble): void }

/** The host's side: a room that up to `seats` friends can walk into. */
export class Room extends Line {
  private wires = new Map<number, Wire>(); private next = 1; private tries = 0;
  constructor(private on: RoomEvents, private seats: number) { super(); }
  async open() {
    let P: typeof Peer;
    try { P = await load(); } catch { this.on.trouble('blocked'); return; }
    if (this.done) return;
    const code = newCode(), peer = (this.peer = new P(ROOM + code));
    peer.on('open', () => { if (!this.done) this.on.code(code); });
    peer.on('connection', (c) => {
      if (this.wires.size >= this.seats) { c.on('open', () => { c.send('{"k":"no","why":"full"}'); setTimeout(() => c.close(), 500); }); return; }
      const id = this.next++;
      const wire: Wire = tend(c, (t) => this.on.text(id, t), () => { if (this.wires.delete(id) && !this.done) this.on.leave(id); }, () => { if (!this.done) this.on.join(id, wire); });
      this.wires.set(id, wire);
    });
    peer.on('error', (e) => { if (e.type === 'unavailable-id' && this.tries++ < 3) { peer.destroy(); void this.open(); } else if (!this.wires.size) this.on.trouble('blocked'); });
    peer.on('disconnected', () => setTimeout(this.wake, 1500));
  }
  override close() { super.close(); for (const w of this.wires.values()) w.close(); this.wires.clear(); }
}

export interface VisitEvents { open(wire: Wire): void; text(text: string): void; closed(why: Trouble): void }

/** A guest's side: one wire to the host. */
export class Visit extends Line {
  private wire: Wire | null = null; private patience = 0; private opened = false;
  constructor(private on: VisitEvents) { super(); }
  async join(code: string) {
    let P: typeof Peer;
    try { P = await load(); } catch { this.on.closed('blocked'); return; }
    if (this.done) return;
    const peer = (this.peer = new P());
    const fail = (why: Trouble) => { if (this.done) return; this.close(); this.on.closed(why); };
    peer.on('open', () => {
      if (this.wire || this.done) return;
      this.wire = tend(peer.connect(ROOM + code, { reliable: true }), (t) => this.on.text(t), () => fail('lost'), () => { this.opened = true; clearTimeout(this.patience); this.on.open(this.wire!); });
    });
    peer.on('error', (e) => { if (!this.opened) fail(e.type === 'peer-unavailable' ? 'nobody' : 'blocked'); });
    this.patience = window.setTimeout(() => { if (!this.opened) fail('blocked'); }, 20000);
  }
  override close() { super.close(); clearTimeout(this.patience); this.wire?.close(); }
}
