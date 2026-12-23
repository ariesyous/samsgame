import type { Ev } from '../sim/types';

/** All sound is made on the fly: nothing to download. */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer;
  private last: Record<string, number> = {};
  muted = localStorage.getItem('ew.mute') === '1';

  /** Browsers only allow sound after a tap or key press. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.4; this.out.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  toggle() { this.muted = !this.muted; localStorage.setItem('ew.mute', this.muted ? '1' : '0'); if (this.ctx) this.out.gain.value = this.muted ? 0 : 0.4; return this.muted; }

  private tone(type: OscillatorType, f0: number, f1: number, len: number, vol: number, at = 0) {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + len);
  }
  private hiss(f0: number, f1: number, len: number, vol: number) {
    const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 0.5); s.stop(t + len);
  }
  private tune(notes: number[], gap: number, vol = 0.2) { notes.forEach((n, i) => this.tone('triangle', 220 * 2 ** (n / 12), 220 * 2 ** (n / 12), gap * 2.4, vol, i * gap)); }

  events(list: Ev[], me: { x: number; z: number; slot: number }) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (const e of list) {
      const far = Math.hypot(e.x - me.x, e.z - me.z);
      if (['hit', 'swing', 'die', 'hurt', 'dodge'].includes(e.k) && far > 22) continue;
      if (now - (this.last[e.k] ?? -1) < 0.05) continue;
      this.last[e.k] = now;
      switch (e.k) {
        case 'swing': this.hiss(1200, 400, 0.12, 0.2); break;
        case 'hit': this.tone('square', 220, 90, 0.09, 0.2); this.hiss(1600, 500, 0.08, 0.3); break;
        case 'hurt': if (e.slot === me.slot) this.tone('sawtooth', 300, 100, 0.18, 0.25); break;
        case 'dodge': this.hiss(600, 2600, 0.15, 0.25); break;
        case 'die': this.tone('sawtooth', 160, 45, 0.3, 0.2); break;
        case 'coin': this.tune([19, 26], 0.06); break;
        case 'quest': this.tune([0, 7, 12], 0.11); break;
        case 'done': case 'revive': this.tune([0, 4, 7, 12], 0.1, 0.25); break;
        case 'fail': this.tune([7, 3, 0, -5], 0.14); break;
        case 'dawn': this.tune([12, 19, 16], 0.25, 0.14); break;
        case 'raid': this.tone('sawtooth', 110, 105, 0.9, 0.25); this.tone('sawtooth', 165, 160, 0.9, 0.18); break;
        case 'down': this.tune([3, 0, -4, -9], 0.2, 0.25); break;
        case 'gather': if (e.slot === me.slot) { this.tone('square', 330, 180, 0.07, 0.18); this.hiss(900, 300, 0.06, 0.2); } break;
        case 'level': if (e.slot === me.slot) this.tune([0, 7, 12, 19], 0.09, 0.25); break;
        case 'goal': case 'craft': this.tune([7, 12, 16, 19], 0.09, 0.22); break;
        case 'chapter': case 'won': this.tune([0, 4, 7, 12, 7, 12, 16], 0.17, 0.25); break;
        case 'loot': if (e.slot === me.slot) this.tune(e.n! >= 3 ? [7, 12, 19, 24, 31] : e.n! >= 2 ? [12, 19, 24] : [19, 24], 0.07, 0.16); break;
        case 'way': this.tune([0, 7, 12, 19, 24], 0.12, 0.2); break;
        case 'travel': this.hiss(300, 3000, 0.5, 0.3); this.tune([12, 19, 24], 0.08, 0.16); break;
        case 'skill': this.hiss(400, 1800, 0.22, 0.28); this.tone('triangle', 300, 600, 0.18, 0.18); break;
        case 'boss': this.tone('sawtooth', 90, 60, 0.8, 0.3); break;
        case 'slam': this.tone('sawtooth', 90, 35, 0.35, 0.35); this.hiss(500, 80, 0.3, 0.35); break;
        case 'arrow': this.hiss(2600, 900, 0.09, 0.15); break;
        case 'drink': if (e.slot === me.slot) this.tune([2, 9, 14], 0.08, 0.18); break;
      }
    }
  }
}
