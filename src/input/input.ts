import { Btn, type Input as Frame } from '../sim/types';
import { Cursor } from './cursor';

export type Device = 'keys' | 'touch' | 'pad';

// Never use Ctrl, Alt or Cmd: with another key they close the tab, and a page cannot stop that.
const KEYS: Record<string, number> = { Space: Btn.Dodge, ShiftLeft: Btn.Dodge, ShiftRight: Btn.Dodge, KeyE: Btn.Use, KeyF: Btn.Use, KeyJ: Btn.Attack, KeyK: Btn.Dodge, KeyQ: Btn.Potion, KeyR: Btn.Potion };
const PAD: Record<number, number> = { 0: Btn.Use, 1: Btn.Dodge, 2: Btn.Attack, 3: Btn.Potion, 4: Btn.Skill1, 5: Btn.Skill2, 6: Btn.Skill3, 7: Btn.Attack, 14: Btn.Skill4, 15: Btn.Skill5 };
const SKILL_KEYS = [Btn.Skill1, Btn.Skill2, Btn.Skill3, Btn.Skill4, Btn.Skill5];
/** A press that moved and lasted less than this is a click or a tap, not a drag. */
const STILL = 9, QUICK = 260;
/** Width of a slider's handle, as styled. */
const THUMB = 24;
const isSlider = (el: EventTarget | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'range';

/** Reads keyboard, mouse, touch and gamepad, and turns whichever is in use into one frame. */
export class Input {
  device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  onDevice: (d: Device) => void = () => {};
  onMenu: () => void = () => {};
  onJournal: () => void = () => {};
  /** Fired when Use is pressed, so talking can open a panel. */
  onUse: () => void = () => {};
  /** A number key. Returns true if a panel used it, or it falls through to a skill. */
  onNumber: (n: number) => boolean = () => false;
  onMap: () => void = () => {};
  onBag: () => void = () => {};
  /** A click or a tap on the world, in page pixels: used to mark a foe. */
  onTap: (x: number, y: number) => void = () => {};
  /** The scroll wheel over the world, in pixels: positive is away. */
  onZoom: (d: number) => void = () => {};
  /** The mouse got out: Esc, or the player went to another window. */
  onLetGo: () => void = () => {};
  /**
   * On by default: a click keeps the mouse inside the game, so it cannot wander to another screen.
   * Esc lets it out. Either way you hold a button and drag to look.
   */
  lockMouse = localStorage.getItem('ew.lock') !== '0';
  private cursor = new Cursor();
  /** The piece of the interface the locked pointer is pressing on. */
  private pressed: HTMLElement | null = null;
  private lostAt = -1000;
  private drag: { x: number; y: number; at: number; moved: number; button: number } | null = null;
  playing = false;
  /** A mouse button is held on the world, so the camera is the player's to hold. */
  get looking() { return this.drag !== null; }
  private down = new Set<string>(); private held = 0; private latch = 0;
  private turn = { x: 0, y: 0 }; private stick = { x: 0, y: 0 };
  private padWas = 0; private locked = false; private letGo = false;
  private get isLocked() { return document.pointerLockElement === this.canvas; }

  constructor(private canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      // Typing stays in its box. A slider only wants the arrows, so the menu keys still work over it.
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLInputElement && !(isSlider(e.target) && (e.code === 'Escape' || e.code === 'KeyP')))) return;
      // Some browsers report the Esc that freed the mouse as well. It has already been dealt with.
      if (e.code === 'Escape' && performance.now() - this.lostAt < 150) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.onMenu(); return; }
      if (!this.playing) return;
      if (/^Digit[1-5]$/.test(e.code)) {
        const n = Number(e.code.slice(5)) - 1;
        if (!e.repeat && !this.onNumber(n)) { this.press(SKILL_KEYS[n]); this.release(SKILL_KEYS[n]); }
        return;
      }
      if (e.code === 'KeyM') { if (!e.repeat) this.onMap(); return; }
      if (e.code === 'KeyB' || e.code === 'KeyI') { if (!e.repeat) this.onBag(); return; }
      if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) this.onJournal(); return; }
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.use('keys'); this.down.add(e.code);
      if (KEYS[e.code]) this.press(KEYS[e.code]);
    });
    window.addEventListener('keyup', (e) => { this.down.delete(e.code); if (KEYS[e.code]) this.release(KEYS[e.code]); });
    window.addEventListener('blur', () => this.clear());
    // Pointer events, not mouse events: the 3D engine cancels pointerdown, which silences mousemove while a button is held.
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      // Some browsers report one huge jump when the mouse is first captured.
      const jump = Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400;
      const dragging = this.playing && this.device !== 'touch' && !!e.buttons && this.drag !== null;
      if (!dragging) {
        if (!this.isLocked) this.cursor.place(e.clientX, e.clientY);
        else if (!jump) this.cursor.move(e.movementX, e.movementY);
        if (isSlider(this.pressed) && e.buttons & 1) this.slide(this.pressed);
        return;
      }
      // A second button pressed or let go during a drag arrives here, so you can swing while you look.
      if (e.button === 0) { if (e.buttons & 1) this.press(Btn.Attack); else this.release(Btn.Attack); }
      this.drag!.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      // A shaky click should not swing the camera.
      if (this.drag!.moved < STILL || jump) return;
      // While you turn the camera the pointer waits where it was.
      this.cursor.show(false);
      this.turn.x += e.movementX * 0.0028; this.turn.y += e.movementY * 0.0022;
    });
    document.addEventListener('pointerlockchange', () => {
      const on = this.isLocked, escaped = this.locked && !on && !this.letGo && this.playing;
      this.locked = on; this.letGo = false; this.pressed = null;
      this.cursor.show(on);
      if (escaped) { this.lostAt = performance.now(); this.drag = null; this.onLetGo(); }
    });
    // Pressing a button with a free mouse locks it too, once the press has done its work.
    window.addEventListener('click', (e) => { if (e.isTrusted && this.playing && !this.isLocked) this.capture(); });
    canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    // Phones send no click while another finger is down, so a button pressed as the other thumb steers has to click itself.
    window.addEventListener('touchend', (e) => {
      if (!e.touches.length) return;
      for (const t of e.changedTouches) {
        const on = (t.target as Element).closest?.<HTMLElement>('button:not(.pad), .corner canvas');
        if (!on || !on.contains(document.elementFromPoint(t.clientX, t.clientY))) continue;
        if (e.cancelable) e.preventDefault();
        on.click();
      }
    }, { passive: false });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || !this.playing) return;
      this.use('keys');
      if (!this.isLocked) this.cursor.place(e.clientX, e.clientY);
      else {
        // Locked, every click lands on the world. Hand it to whatever the pointer is really over.
        const under = this.cursor.under();
        if (under && under !== canvas) {
          if (e.button === 0) { this.pressed = under.closest('button') ?? under; if (isSlider(this.pressed)) this.slide(this.pressed); }
          return;
        }
      }
      const { x, y } = this.cursor;
      this.drag = { x, y, at: performance.now(), moved: 0, button: e.button };
      this.capture();
      if (e.button === 0) { this.onTap(x, y); this.press(Btn.Attack); }
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0 && this.pressed) {
        const was = this.pressed, under = this.cursor.under();
        this.pressed = null;
        if (isSlider(was)) { was.dispatchEvent(new Event('change', { bubbles: true })); return; }
        if (was.isConnected && under && was.contains(under)) this.clickOn(was);
        return;
      }
      if (e.button === 0) this.release(Btn.Attack);
      else if (e.button === 2) {
        // The right button looks, and only a plain click dodges.
        const l = this.drag;
        if (this.playing && l && l.button === 2 && l.moved < STILL && performance.now() - l.at < QUICK) this.press(Btn.Dodge);
        this.release(Btn.Dodge);
      }
      if (!e.buttons) { this.drag = null; this.cursor.show(this.isLocked); }
    });
    window.addEventListener('pointercancel', (e) => { if (e.pointerType === 'mouse') this.clear(); });
    canvas.addEventListener('wheel', (e) => {
      if (!this.playing || e.ctrlKey) return;
      e.preventDefault();
      const by = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
      const under = this.isLocked ? this.cursor.under() : null;
      if (!under || under === canvas) return this.onZoom(by);
      // Locked, scroll whichever list is under the pointer.
      for (let n: HTMLElement | null = under; n; n = n.parentElement) {
        if (n.scrollHeight > n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY)) { n.scrollTop += by; return; }
      }
    }, { passive: false });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** A locked pointer cannot drag a slider by itself, so put the handle where the drawn pointer is. */
  private slide(el: HTMLInputElement) {
    const r = el.getBoundingClientRect(), t = Math.max(0, Math.min(1, (this.cursor.x - r.left - THUMB / 2) / (r.width - THUMB)));
    const min = Number(el.min || 0), max = Number(el.max || 100);
    el.value = String(min + t * (max - min));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** Do what a real click would have done there. */
  private clickOn(el: HTMLElement) {
    if (el instanceof HTMLInputElement && /text|number/.test(el.type)) return el.focus();
    (document.activeElement as HTMLElement | null)?.blur?.();
    if ((el as HTMLButtonElement).disabled) return;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: this.cursor.x, clientY: this.cursor.y }));
  }

  private use(d: Device) { if (d !== this.device) { this.device = d; this.onDevice(d); } }
  press(b: number) { this.held |= b; this.latch |= b; if (b === Btn.Use) this.onUse(); }
  release(b: number) { this.held &= ~b; }
  setLock(on: boolean) {
    this.lockMouse = on; localStorage.setItem('ew.lock', on ? '1' : '0');
    if (on) this.capture(); else this.free();
  }
  capture() {
    // A drop-down list only opens for a real pointer.
    if (this.device !== 'keys' || !this.lockMouse || this.isLocked || document.querySelector('.screen:not([hidden]) select')) return;
    try { void (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* the game plays fine with a free mouse */ }
  }
  free() { if (document.pointerLockElement) { this.letGo = true; document.exitPointerLock(); } }
  clear() { this.drag = null; this.held = this.latch = 0; this.down.clear(); this.stick = { x: 0, y: 0 }; this.turn = { x: 0, y: 0 }; }

  /** Hook up the on-screen stick, the look area and the buttons. */
  bindTouch(zone: HTMLElement, look: HTMLElement, base: HTMLElement, knob: HTMLElement, buttons: Iterable<HTMLElement>) {
    let id = -1, ox = 0, oy = 0;
    zone.addEventListener('pointerdown', (e) => {
      if (id !== -1) return;
      if (e.pointerType !== 'mouse') this.use('touch');
      id = e.pointerId; ox = e.clientX; oy = e.clientY; zone.setPointerCapture(id);
      base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.add('live');
      e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - ox, dy = e.clientY - oy, d = Math.hypot(dx, dy), k = d > 0 ? Math.min(1, d / 48) / d : 0;
      this.stick = { x: dx * k, y: -dy * k };
      knob.style.transform = `translate(${dx * k * 40}px, ${dy * k * 40}px)`;
    });
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; this.stick = { x: 0, y: 0 }; knob.style.transform = ''; base.classList.remove('live'); };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);

    // Dragging anywhere on the right, buttons included, turns the camera.
    const swipe = (n: HTMLElement, taps = false) => {
      let who = -1, x = 0, y = 0, moved = 0, at = 0;
      n.addEventListener('pointerdown', (e) => { if (who === -1) { who = e.pointerId; x = e.clientX; y = e.clientY; moved = 0; at = performance.now(); n.setPointerCapture(who); if (e.pointerType !== 'mouse') this.use('touch'); } });
      n.addEventListener('pointermove', (e) => { if (e.pointerId !== who) return; moved += Math.abs(e.clientX - x) + Math.abs(e.clientY - y); this.turn.x += (e.clientX - x) * 0.0065; this.turn.y += (e.clientY - y) * 0.0045; x = e.clientX; y = e.clientY; });
      const off = (e: PointerEvent) => {
        if (e.pointerId !== who) return;
        who = -1;
        if (taps && e.type === 'pointerup' && moved < STILL * 2 && performance.now() - at < QUICK) this.onTap(e.clientX, e.clientY);
      };
      n.addEventListener('pointerup', off); n.addEventListener('pointercancel', off);
    };
    swipe(look, true);
    swipe(zone, true);
    for (const b of buttons) {
      const bit = Btn[b.dataset.btn as keyof typeof Btn];
      swipe(b);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); this.press(bit); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(8); });
      const up = () => { b.classList.remove('on'); this.release(bit); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
  }

  private pad() { return [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard') ?? null; }

  /** Camera turn since last asked. Call once per drawn frame. */
  look(dt: number) {
    const g = this.pad();
    let { x, y } = this.turn;
    if (g && Math.hypot(g.axes[2], g.axes[3]) > 0.18) { this.use('pad'); x += g.axes[2] * Math.abs(g.axes[2]) * 3.2 * dt; y += g.axes[3] * Math.abs(g.axes[3]) * 2 * dt; }
    const k = (c: string) => (this.down.has(c) ? 1 : 0);
    x += (k('ArrowRight') - k('ArrowLeft')) * 2.4 * dt; y += (k('ArrowDown') - k('ArrowUp')) * 1.4 * dt;
    this.turn = { x: 0, y: 0 };
    return { x, y };
  }

  /** Read the gamepad's buttons. Call once per drawn frame. */
  poll() {
    const g = this.pad(); if (!g) return;
    let now = 0, mapped = 0;
    g.buttons.forEach((b, i) => { if (b.pressed) { now |= 1 << i; mapped |= PAD[i] ?? 0; } });
    const hit = now & ~this.padWas, gone = this.padWas & ~now; this.padWas = now;
    if (now) this.use('pad');
    for (const i of Object.keys(PAD).map(Number)) { if (hit & (1 << i)) this.press(PAD[i]); if (gone & (1 << i) && !(mapped & PAD[i])) this.release(PAD[i]); }
    if (hit & (1 << 9)) this.onMenu();
    if (hit & (1 << 8)) this.onJournal();
    if (hit & (1 << 12)) this.onMap();
    if (hit & (1 << 13)) this.onBag();
  }

  /** This step's input. Movement is relative to where the camera looks. */
  sample(yaw: number): Frame {
    let sx = 0, sy = 0;
    const k = (c: string) => this.down.has(c);
    if (k('KeyD')) sx++; if (k('KeyA')) sx--; if (k('KeyW')) sy++; if (k('KeyS')) sy--;
    const g = this.pad();
    if (g && Math.hypot(g.axes[0], g.axes[1]) > 0.22) { sx = g.axes[0]; sy = -g.axes[1]; this.use('pad'); }
    if (this.device === 'touch' && (this.stick.x || this.stick.y)) { sx = this.stick.x; sy = this.stick.y; }
    const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; }
    const s = Math.sin(yaw), c = Math.cos(yaw), buttons = this.held | this.latch;
    this.latch = 0;
    return { mx: sx * c + sy * s, mz: sy * c - sx * s, buttons };
  }
}
