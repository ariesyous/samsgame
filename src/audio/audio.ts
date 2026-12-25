import { byId, type Ev, type Player, type World } from '../sim/types';
import { type Name, SOUNDS, type Spec } from './list';
import { deathOf, type Scene, sceneFor, TITLE } from './scene';

/** The generated files that exist, by path. A sound without one is synthesised instead. */
const FILES = import.meta.glob<string>('./files/*.mp3', { eager: true, query: '?url', import: 'default' });
const takesOf = (name: Name) => Object.keys(FILES).filter((k) => k.replace(/^\.\/files\/|(-\d+)?\.mp3$/g, '') === name).map((k) => FILES[k]);
/** Loops carry this much of themselves on either side. See tools/audio.mjs. */
const WRAP = 0.5;
const VOLUME = 0.6;

export type Channel = 'music' | 'fx';
/** Where a volume slider was left, 0 to 1. Before there were sliders, sound and music were only on or off. */
function saved(channel: Channel) {
  const kept = localStorage.getItem(`ew.vol.${channel}`), n = Number(kept);
  if (kept !== null && n >= 0 && n <= 1) return n;
  return localStorage.getItem('ew.mute') === '1' || (channel === 'music' && localStorage.getItem('ew.music') === '0') ? 0 : 1;
}
/** Ears are not linear: squared, half way along the slider sounds about half as loud. */
const gainOf = (v: number) => v * v;

/**
 * One bed of looping sound at a time, faded across to the next. Only the playing and previous
 * buffers are kept, because a minute of decoded music is large.
 */
class Bed {
  private want: Name | null = null;
  private now: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private kept = new Map<Name, AudioBuffer>();
  constructor(private ctx: AudioContext, private out: GainNode, private load: (url: string) => Promise<AudioBuffer>, private fade: number) {}

  get playing() { return this.now ? this.want : null; }

  set(name: Name | null) {
    if (name === this.want) return;
    this.want = name;
    const url = name && takesOf(name)[0];
    if (!name || !url) return this.stop();
    const have = this.kept.get(name);
    if (have) return this.start(name, have);
    // The old bed plays on until the new one has arrived.
    this.load(url).then((b) => { if (this.want === name) this.start(name, b); }, () => {});
  }

  private start(name: Name, buffer: AudioBuffer) {
    this.stop();
    this.kept.delete(name); this.kept.set(name, buffer);
    for (const old of [...this.kept.keys()].slice(0, -2)) this.kept.delete(old);
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(), t = this.ctx.currentTime;
    src.buffer = buffer; src.loop = true; src.loopStart = WRAP; src.loopEnd = WRAP + SOUNDS[name].seconds;
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(SOUNDS[name].vol, t + this.fade);
    // Join a loop anywhere, so coming back to it does not always sound the same opening. The title begins at the top.
    src.connect(gain).connect(this.out); src.start(t, WRAP + (name === 'music-title' ? 0 : Math.random() * SOUNDS[name].seconds));
    this.now = { src, gain };
  }

  private stop() {
    if (!this.now) return;
    const { src, gain } = this.now, t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + this.fade);
    src.stop(t + this.fade + 0.05);
    this.now = null;
  }
}

export class Sound {
  private ctx: AudioContext | null = null; private effects!: GainNode; private noise!: AudioBuffer;
  private fx!: GainNode; private tunes!: GainNode; private air!: GainNode; private hearth!: GainNode; private dip!: GainNode;
  private music!: Bed; private amb!: Bed; private fire!: Bed;
  private buffers = new Map<Name, AudioBuffer[]>();
  private last: Record<string, number> = {};
  private fightUntil = 0; private bossUntil = 0; private stride = 0;
  private scene: Scene = TITLE; private pending = ''; private since = 0;
  private level: Record<Channel, number> = { music: saved('music'), fx: saved('fx') };

  constructor() {
    document.addEventListener('visibilitychange', () => { if (this.ctx) void (document.hidden ? this.ctx.suspend() : this.ctx.resume()); });
  }

  /** Browsers only allow sound after a tap or key press. */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    const squash = c.createDynamicsCompressor(); squash.threshold.value = -8; squash.ratio.value = 6; squash.connect(c.destination);
    const bus = (to: AudioNode, v = 1) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const out = bus(squash, VOLUME);
    // The two sliders. Effects covers everything that is not the music bed: blows, jingles, birds and fire.
    this.effects = bus(out, gainOf(this.level.fx));
    this.tunes = bus(out, gainOf(this.level.music));
    this.fx = bus(this.effects);
    this.dip = bus(this.tunes);
    this.air = bus(this.effects);
    this.hearth = bus(this.effects, 0);
    const load = async (url: string) => c.decodeAudioData(await (await fetch(url)).arrayBuffer());
    this.music = new Bed(c, this.dip, load, 2.5);
    this.amb = new Bed(c, this.air, load, 3);
    this.fire = new Bed(c, this.hearth, load, 1);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Short sounds are small, so fetch them all up front. Music is fetched when first needed.
    for (const [name, s] of Object.entries(SOUNDS) as [Name, Spec][]) {
      if (s.sort !== 'sfx' && s.sort !== 'jingle') continue;
      void Promise.all(takesOf(name).map(load)).then((b) => { if (b.length) this.buffers.set(name, b); }, () => {});
    }
  }
  volume(channel: Channel) { return this.level[channel]; }
  setVolume(channel: Channel, v: number) {
    this.level[channel] = Math.max(0, Math.min(1, v));
    localStorage.setItem(`ew.vol.${channel}`, String(this.level[channel]));
    if (this.ctx) (channel === 'music' ? this.tunes : this.effects).gain.value = gainOf(this.level[channel]);
  }

  /** Plays a file, or returns false if there is none to play. */
  play(name: Name, level = 1) {
    const list = this.buffers.get(name), c = this.ctx;
    if (!c || !list || !this.level.fx) return false;
    const s: Spec = SOUNDS[name], src = c.createBufferSource(), g = c.createGain();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    // Music keeps its pitch. Everything else wobbles a little, so repeats pass unnoticed.
    if (s.sort === 'sfx') src.playbackRate.value = 0.94 + Math.random() * 0.12;
    g.gain.value = s.vol * level;
    src.connect(g).connect(this.fx); src.start();
    if (s.sort === 'jingle') this.duck(src.buffer.duration);
    return true;
  }
  /** The music steps back while a jingle plays. */
  private duck(seconds: number) {
    const g = this.dip.gain, t = this.ctx!.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.2, t + 0.15); g.setValueAtTime(0.2, t + seconds * 0.8); g.linearRampToValueAtTime(1, t + seconds + 0.8);
  }

  /** Called every frame. `w` is null on the title screen; `dt` is 0 while the game is paused. */
  update(w: World | null, me: Player | undefined, dt: number) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || (!this.level.fx && !this.level.music)) return;
    if (!w) this.fightUntil = this.bossUntil = 0;
    const next = w && me ? sceneFor(w, me, c.currentTime < this.fightUntil) : TITLE;
    // Hold a change for a moment, so walking along a border does not flip the music back and forth.
    const key = `${next.music} ${next.amb}`;
    if (key !== this.pending) { this.pending = key; this.since = c.currentTime; }
    const urgent = next.music === 'music-boss' || next.music === 'music-combat' || !w || this.scene === TITLE;
    if (urgent || c.currentTime - this.since > 1.2) this.scene = next;
    if (this.scene.music === 'music-boss') this.bossUntil = c.currentTime + 3;
    const music = c.currentTime < this.bossUntil ? 'music-boss' : this.scene.music;
    // A silent channel is not worth downloading for.
    if (this.level.music) this.music.set(music);
    this.amb.set(this.level.fx ? this.scene.amb : null);
    this.fire.set(this.level.fx && next.fire > 0 ? 'amb-fire' : null);
    this.hearth.gain.setTargetAtTime(next.fire, c.currentTime, 0.2);
    this.walk(w, me, dt);
  }

  private walk(w: World | null, me: Player | undefined, dt: number) {
    if (!w || !me || !me.moving || me.downT > 0 || me.dodgeT > 0 || me.leapT > 0) { this.stride = 0.2; return; }
    if ((this.stride += dt) < (me.riding ? 0.19 : 0.33)) return;
    this.stride = 0;
    this.play(this.scene.amb === 'amb-frost' ? 'step-snow' : this.scene.amb === 'amb-mire' ? 'step-wet' : 'step-grass');
  }

  private tone(type: OscillatorType, f0: number, f1: number, len: number, vol: number, at = 0) {
    const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(this.fx); o.start(t); o.stop(t + len);
  }
  private hiss(f0: number, f1: number, len: number, vol: number) {
    const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(this.fx); s.start(t, Math.random() * 0.5); s.stop(t + len);
  }
  private tune(notes: number[], gap: number, vol = 0.2) { notes.forEach((n, i) => this.tone('triangle', 220 * 2 ** (n / 12), 220 * 2 ** (n / 12), gap * 2.4, vol, i * gap)); }

  events(list: Ev[], me: { x: number; z: number; slot: number }, w: World) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const e of list) {
      if ((e.k === 'hit' || e.k === 'hurt') && e.slot === me.slot) this.fightUntil = now + 6;
      if (e.k === 'down' && !e.id && e.slot === me.slot) this.fightUntil = this.bossUntil = 0;
      if (!this.level.fx) continue;
      const far = Math.hypot(e.x - me.x, e.z - me.z);
      const close = ['hit', 'swing', 'die', 'hurt', 'dodge', 'arrow', 'slam', 'boss', 'gather'].includes(e.k);
      if (close && far > 22) continue;
      if (now - (this.last[e.k] ?? -1) < 0.05) continue;
      this.last[e.k] = now;
      const name = this.fileFor(e, me.slot, w);
      // Other people's doings fade with distance.
      if (name === null || (name && this.play(name, close ? 1 - far / 30 : 1))) continue;
      this.synth(e, me.slot);
    }
  }

  /** The sound an event should make: null for silence, undefined if only the synth has one. */
  private fileFor(e: Ev, slot: number, w: World): Name | null | undefined {
    const mine = e.slot === slot;
    switch (e.k) {
      case 'swing': {
        const type = w.players.find((p) => p.slot === e.slot)?.gear.weapon?.type;
        return type === 'axe' || type === 'hammer' ? 'swing-heavy' : type === 'daggers' ? 'swing-quick' : 'swing-blade';
      }
      case 'hit': return e.crit ? 'crit' : 'hit';
      case 'die': { const a = e.id ? byId(w, e.id) : undefined; return a ? deathOf(a.kind) : undefined; }
      case 'slam': return e.id === 'bolt' ? 'burst' : 'slam';
      case 'skill': return e.id === 'leap' || e.id === 'bolt' || e.id === 'whirl' ? `skill-${e.id}` : undefined;
      case 'gather':
        if (!mine) return null;
        // Only a struck node says what it is made of; anything else was picked up.
        return !e.id ? 'pickup' : e.id === 'wood' ? 'gather-wood' : e.id === 'herb' || e.id === 'silk' ? 'gather-plant' : 'gather-stone';
      case 'loot': return !mine ? null : e.n! >= 3 ? 'loot-rare' : 'loot';
      case 'hurt': return !mine ? null : e.n ? 'hurt' : undefined;
      case 'drink': case 'level': return mine ? e.k : null;
      case 'lamp': return 'way';
      case 'deep': return 'night';
      case 'won': return 'chapter';
      case 'coin': case 'quest': case 'done': case 'fail': case 'dawn': case 'night': case 'raid': case 'down': case 'revive':
      case 'goal': case 'craft': case 'chapter': case 'boss': case 'arrow': case 'way': case 'travel': case 'dodge':
        return e.k;
      case 'mend': return mine ? undefined : null;
      case 'rank': return mine ? 'level' : null;
      case 'perfect': case 'art': return mine ? undefined : null;
      default: return null;
    }
  }

  private synth(e: Ev, slot: number) {
    switch (e.k) {
      case 'swing': this.hiss(1200, 400, 0.12, 0.2); break;
      case 'hit': this.tone('square', 220, 90, 0.09, 0.2); this.hiss(1600, 500, 0.08, 0.3); break;
      // A blow that a ward took rings instead.
      case 'hurt': if (e.slot === slot) { if (e.n) this.tone('sawtooth', 300, 100, 0.18, 0.25); else { this.tone('triangle', 990, 660, 0.16, 0.2); this.tone('sine', 1480, 1200, 0.22, 0.1); } } break;
      case 'dodge': this.hiss(600, 2600, 0.15, 0.25); break;
      case 'die': this.tone('sawtooth', 160, 45, 0.3, 0.2); break;
      case 'coin': this.tune([19, 26], 0.06); break;
      case 'quest': this.tune([0, 7, 12], 0.11); break;
      case 'done': case 'revive': this.tune([0, 4, 7, 12], 0.1, 0.25); break;
      case 'fail': this.tune([7, 3, 0, -5], 0.14); break;
      case 'dawn': this.tune([12, 19, 16], 0.25, 0.14); break;
      case 'raid': this.tone('sawtooth', 110, 105, 0.9, 0.25); this.tone('sawtooth', 165, 160, 0.9, 0.18); break;
      case 'down': this.tune([3, 0, -4, -9], 0.2, 0.25); break;
      case 'gather': if (e.slot === slot) { this.tone('square', 330, 180, 0.07, 0.18); this.hiss(900, 300, 0.06, 0.2); } break;
      case 'level': if (e.slot === slot) this.tune([0, 7, 12, 19], 0.09, 0.25); break;
      case 'goal': case 'craft': this.tune([7, 12, 16, 19], 0.09, 0.22); break;
      case 'chapter': case 'won': this.tune([0, 4, 7, 12, 7, 12, 16], 0.17, 0.25); break;
      case 'loot': if (e.slot === slot) this.tune(e.n! >= 3 ? [7, 12, 19, 24, 31] : e.n! >= 2 ? [12, 19, 24] : [19, 24], 0.07, 0.16); break;
      case 'way': case 'lamp': this.tune([0, 7, 12, 19, 24], 0.12, 0.2); break;
      case 'travel': this.hiss(300, 3000, 0.5, 0.3); this.tune([12, 19, 24], 0.08, 0.16); break;
      case 'skill':
        if (e.id === 'ward') { this.tune([0, 7, 16, 19], 0.05, 0.2); break; }
        if (e.id === 'dawn') { this.tune([12, 16, 19, 24, 28], 0.13, 0.2); this.tone('sine', 220, 880, 0.8, 0.16); break; }
        this.hiss(400, 1800, 0.22, 0.28); this.tone('triangle', 300, 600, 0.18, 0.18); break;
      case 'boss': this.tone('sawtooth', 90, 60, 0.8, 0.3); break;
      case 'slam': this.tone('sawtooth', 90, 35, 0.35, 0.35); this.hiss(500, 80, 0.3, 0.35); break;
      case 'mend': this.tune([7, 12, 16], 0.07, 0.14); break;
      case 'perfect': this.tone('triangle', 1175, 1760, 0.16, 0.22); this.tone('sine', 1760, 2350, 0.3, 0.12, 0.05); break;
      case 'art':
        this.tone('sawtooth', e.id === 'hammer' || e.id === 'axe' ? 130 : 520, e.id === 'hammer' || e.id === 'axe' ? 32 : 180, 0.5, 0.34); this.hiss(e.id === 'daggers' ? 3200 : 2200, 160, 0.42, 0.4); this.tune([12, 19, 24], 0.05, 0.14); break;
      case 'arrow': this.hiss(2600, 900, 0.09, 0.15); break;
      case 'drink': if (e.slot === slot) this.tune([2, 9, 14], 0.08, 0.18); break;
    }
  }
}
