/** Everything drawn as ordinary page elements. All words from the world or a model are escaped before use. */
import { MODELS, prefs, remembered, spend } from '../ai/openrouter';
import type { Input } from '../input/input';
import type { View } from '../render/view';
import { makeMap } from '../sim/gen';
import { openQuests, playerKey } from '../sim/life';
import { bladeCost, type Choice, MAX_UPGRADE, vigourCost } from '../sim/orders';
import { byId, hour, living, type Player, type World } from '../sim/types';
import { hostileToPlayer, useTarget } from '../sim/world';

export const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface App {
  input: Input; view: View;
  world(): World | null;
  me(): Player | undefined;
  resume(): void;
  quit(): void;
  newWorld(seed: string): void;
  continueWorld(): void;
  importSave(text: string): void;
  join(code: string): void;
  invite(): void;
  room(): { code: string; friends: number; guest: boolean };
  choose(id: string, c: Choice): void;
  chat(id: string): string;
  say(id: string, text: string): Promise<string | null>;
  canSay(id: string): boolean;
  signIn(): void; signOut(): void; signedIn(): boolean;
  setModel(id: string): void; setCap(v: number): void; setRemember(on: boolean): void;
  exportSave(): void; exportPack(): void;
  setQuality(high: boolean): void;
  toggleSound(): boolean; muted(): boolean;
  name(): string; setName(v: string): void;
}

const mood = (v: number) => (v > 50 ? 'Devoted to you' : v > 20 ? 'Friendly' : v > -20 ? 'Wary' : v > -55 ? 'Cold' : 'Hates you');
const part = (h: number) => (h < 0.12 ? 'Dawn' : h < 0.45 ? 'Day' : h < 0.68 ? 'Evening' : 'Night');
const meter = (label: string, v: number) => `<div class="meter ${v < 25 ? 'low' : ''}"><span>${label}</span><i><b style="width:${Math.round(v)}%"></b></i><em>${Math.round(v)}</em></div>`;

export class Hud {
  private q: Record<string, HTMLElement> = {};
  private screen: HTMLElement; private hud: HTMLElement;
  private cache: Record<string, string> = {};
  private labels = new Map<string, HTMLElement>();
  private mapBase: HTMLCanvasElement | null = null; private mapSeed = '';
  private slow = 0;
  /** Which panel is up, or '' for none. */
  open: '' | 'title' | 'menu' | 'journal' | 'talk' | 'wait' | 'over' = '';

  constructor(private app: App) {
    const root = document.getElementById('ui')!;
    root.innerHTML = `
      <div class="hud" hidden>
        <div class="labels" data-q="labels"></div>
        <div class="me"><div class="hp"><b data-q="hp"></b><span data-q="hpText"></span></div><div class="purse" data-q="purse"></div></div>
        <button class="ledger" data-q="ledger" aria-label="Village"></button>
        <div class="corner"><canvas data-q="map" width="128" height="128"></canvas><div class="clock" data-q="clock"></div>
          <div class="tools"><button data-q="journalBtn">Journal</button><button data-q="menuBtn">Menu</button></div></div>
        <div class="jobs" data-q="jobs"></div>
        <div class="toasts" data-q="toasts"></div>
        <div class="prompt" data-q="prompt"></div>
        <div class="touch"><div class="zone" data-q="zone"></div><div class="zone look" data-q="look"></div><div class="stick" data-q="stick"><i></i></div>
          <button class="pad hit" data-btn="Attack">Hit</button><button class="pad dodge" data-btn="Dodge">Dodge</button><button class="pad use" data-btn="Use" data-q="useBtn">Use</button></div>
      </div>
      <div class="screen" hidden></div>
      <div class="turn">Turn your phone sideways</div>`;
    root.querySelectorAll<HTMLElement>('[data-q]').forEach((n) => (this.q[n.dataset.q!] = n));
    this.hud = root.querySelector('.hud')!; this.screen = root.querySelector('.screen')!;
    app.input.bindTouch(this.q.zone, this.q.look, this.q.stick, this.q.stick.firstElementChild as HTMLElement, this.hud.querySelectorAll<HTMLElement>('.pad'));
    const touch = () => document.body.classList.toggle('is-touch', app.input.device === 'touch');
    app.input.onDevice = touch; touch();
    this.q.menuBtn.onclick = () => this.menu();
    this.q.journalBtn.onclick = () => this.journal();
    this.q.ledger.onclick = () => this.journal('village');
  }

  show(on: boolean) { this.hud.hidden = !on; if (!on) { for (const l of this.labels.values()) l.remove(); this.labels.clear(); } }
  close() { this.open = ''; this.screen.hidden = true; this.screen.innerHTML = ''; this.screen.className = 'screen'; }
  private panel(kind: Hud['open'], html: string, cls = '') {
    this.open = kind; this.screen.hidden = false; this.screen.className = 'screen ' + cls; this.screen.innerHTML = html;
    this.app.input.free(); this.app.input.clear();
  }
  private on(sel: string, f: (el: HTMLElement) => void) { this.screen.querySelectorAll<HTMLElement>(sel).forEach((el) => (el.onclick = () => f(el))); }
  /** "Are you sure?" as one of our own cards, not the browser's box. */
  private ask(title: string, text: string, yes: string, kind: 'title' | 'menu', done: () => void, back: () => void) {
    this.panel(kind, `<div class="card"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button data-a="no">Not now</button><button data-a="yes" class="danger">${esc(yes)}</button></div></div>`);
    this.on('[data-a=no]', back);
    this.on('[data-a=yes]', done);
  }
  private field(name: string) { return this.screen.querySelector<HTMLInputElement>(`[name=${name}]`); }

  toast(text: string, tone = '') {
    const n = document.createElement('div'); n.textContent = text; n.className = tone;
    this.q.toasts.append(n);
    while (this.q.toasts.children.length > 3) this.q.toasts.firstElementChild!.remove();
    setTimeout(() => n.remove(), 4200);
  }

  /* ───────── title and waiting ───────── */

  title(saved: World | null, seed: string, note = '') {
    this.show(false);
    this.panel('title', `<div class="card title">
      <h1>Emberwick</h1><p class="sub">A village that remembers. Its people live, choose and die whether you watch or not.</p>
      ${note ? `<p class="warn">${esc(note)}</p>` : ''}
      ${saved ? `<button class="big" data-a="continue">Continue <small>${esc(saved.seed)} · day ${Math.floor(saved.time) + 1}${saved.over ? ' · fallen' : ''}</small></button>` : ''}
      <div class="row"><input name="seed" maxlength="10" value="${esc(seed)}" aria-label="World seed" spellcheck="false"><button data-a="new">New world</button></div>
      <div class="row"><input name="code" maxlength="5" placeholder="Code" aria-label="Friend's room code" spellcheck="false"><input name="who" maxlength="14" value="${esc(this.app.name())}" aria-label="Your name"><button data-a="join">Join friend</button></div>
      <div class="row small"><button data-a="quality">Graphics: ${this.app.view.high ? 'High' : 'Low'}</button><button data-a="ai">${this.app.signedIn() ? 'AI: on' : 'Turn on AI folk'}</button><button data-a="load">Load save file</button></div>
      <input type="file" accept=".json,application/json" hidden></div>`, 'clear');
    this.on('[data-a=continue]', () => this.app.continueWorld());
    this.on('[data-a=new]', () => {
      const typed = this.field('seed')!.value;
      if (!saved || saved.over) return this.app.newWorld(typed);
      this.ask('Start a new world?', 'It replaces your saved one. To keep that one, continue it and choose Export save in the menu.', 'Replace it', 'title', () => this.app.newWorld(typed), () => this.title(saved, typed));
    });
    this.on('[data-a=join]', () => { this.app.setName(this.field('who')!.value); this.app.join(this.field('code')!.value); });
    this.on('[data-a=quality]', () => this.app.setQuality(!this.app.view.high));
    this.on('[data-a=ai]', () => this.ai(() => this.title(saved, seed)));
    const file = this.screen.querySelector<HTMLInputElement>('input[type=file]')!;
    this.on('[data-a=load]', () => file.click());
    file.onchange = () => { void file.files?.[0]?.text().then((t) => this.app.importSave(t)); };
  }

  prefill(code: string) { const f = this.field('code'); if (f) f.value = code; }

  wait(text: string) {
    this.panel('wait', `<div class="card"><h2>${esc(text)}</h2><button data-a="back">Back</button></div>`);
    this.on('[data-a=back]', () => this.app.quit());
  }

  /* ───────── menu ───────── */

  menu() {
    const w = this.app.world(); if (!w) return;
    const room = this.app.room(), link = room.code ? `${location.origin}${location.pathname}#join=${room.code}` : '';
    this.panel('menu', `<div class="card">
      <h2>Menu</h2>
      <button class="big" data-a="resume">Resume</button>
      <p>World seed <b class="code">${esc(w.seed)}</b> <button class="mini" data-a="copyseed">Copy</button></p>
      ${room.guest ? '<p>You are visiting a friend’s world.</p>' : room.code ? `<p>Room code <b class="code">${esc(room.code)}</b> · ${room.friends} friend${room.friends === 1 ? '' : 's'} here <button class="mini" data-a="copylink">Copy link</button></p>` : '<button data-a="invite">Play with friends</button>'}
      <div class="row small"><button data-a="journal">Journal</button><button data-a="sound">Sound: ${this.app.muted() ? 'off' : 'on'}</button>${room.guest ? '' : '<button data-a="ai">AI folk</button><button data-a="export">Export save</button>'}</div>
      ${this.app.input.device === 'touch' ? '<p class="hint">Left thumb moves. Drag on the right to look. Hit, Dodge, and Use to talk or pick things up.</p>' : '<p class="hint">WASD move · mouse look (click to capture) · click or J attack · Space dodge · E talk or use · Tab journal · Esc menu</p>'}
      <button data-a="quit">Save and quit to title</button></div>`);
    this.on('[data-a=resume]', () => this.app.resume());
    this.on('[data-a=quit]', () => this.app.quit());
    this.on('[data-a=invite]', () => this.app.invite());
    this.on('[data-a=journal]', () => this.journal());
    this.on('[data-a=sound]', (el) => (el.textContent = `Sound: ${this.app.toggleSound() ? 'off' : 'on'}`));
    this.on('[data-a=ai]', () => this.ai(() => this.menu()));
    this.on('[data-a=export]', () => this.app.exportSave());
    this.on('[data-a=copyseed]', (el) => { void navigator.clipboard?.writeText(w.seed); el.textContent = 'Copied'; });
    this.on('[data-a=copylink]', (el) => { void navigator.clipboard?.writeText(link); el.textContent = 'Copied'; });
  }

  ai(back: () => void) {
    const p = prefs(), on = this.app.signedIn(), was = this.open || 'menu';
    this.panel(was === 'title' ? 'title' : 'menu', `<div class="card">
      <h2>AI folk</h2>
      <p>Four villagers can think for themselves, and a Director writes missions from what happens. This uses <b>your</b> OpenRouter account and credit. The game plays fine without it.</p>
      ${on ? `<p class="good">Signed in. Spent this visit: $${spend.dollars.toFixed(4)} over ${spend.calls} calls.</p>` : '<button class="big" data-a="in">Sign in with OpenRouter</button>'}
      ${spend.trouble ? `<p class="warn">${esc(spend.trouble)}</p>` : ''}
      <label>Model <select name="model">${MODELS.map((m) => `<option value="${m.id}"${m.id === p.model ? ' selected' : ''}>${m.name}</option>`).join('')}</select></label>
      <label>Stop after spending (dollars per visit) <input name="cap" type="number" min="0.01" step="0.05" value="${p.cap}"></label>
      <label class="check"><input name="remember" type="checkbox"${remembered() ? ' checked' : ''}> Remember me on this device (keeps your key in this browser)</label>
      <div class="row small"><button data-a="back">Back</button><button data-a="pack">Export AI pack</button>${on ? '<button data-a="out">Sign out</button>' : ''}</div></div>`);
    this.on('[data-a=in]', () => this.app.signIn());
    this.on('[data-a=out]', () => { this.app.signOut(); this.ai(back); });
    this.on('[data-a=back]', back);
    this.on('[data-a=pack]', () => this.app.exportPack());
    const model = this.screen.querySelector<HTMLSelectElement>('[name=model]')!, cap = this.field('cap')!, rem = this.field('remember')!;
    model.onchange = () => this.app.setModel(model.value);
    cap.onchange = () => this.app.setCap(Number(cap.value));
    rem.onchange = () => this.app.setRemember(rem.checked);
  }

  /* ───────── journal ───────── */

  journal(tab: 'chronicle' | 'people' | 'village' = 'chronicle') {
    const w = this.app.world(), me = this.app.me(); if (!w) return;
    let body = '';
    if (tab === 'chronicle') body = [...w.chronicle].reverse().slice(0, 80).map((e) => `<li class="${e.tone}"><b>Day ${e.day}</b> ${esc(e.text)}</li>`).join('');
    else if (tab === 'people') body = w.actors.filter((a) => a.persona).sort((a, b) => Number(a.dead) - Number(b.dead) || Number(b.ai) - Number(a.ai)).map((a) => {
      const friends = Object.entries(a.rel).filter(([id, v]) => Math.abs(v) >= 40 && !id.startsWith('p:')).map(([id, v]) => { const o = byId(w, id); return o ? `${v > 0 ? 'friend of' : 'at odds with'} ${esc(o.name)}` : ''; }).filter(Boolean).slice(0, 3);
      return `<li class="${a.dead ? 'bad' : ''}"><b>${esc(a.name)}</b>${a.ai ? ' <mark>AI folk</mark>' : ''} · ${a.dead ? 'dead' : a.side === 'bandit' ? 'bandit' : esc(a.job)}
        <small>${esc(a.persona!.traits.join(', '))}${me && !a.dead ? ` · ${mood(a.rel[playerKey(me)] ?? 0)}` : ''}${friends.length ? ` · ${friends.join(', ')}` : ''}</small>${a.ai ? `<small>${esc(a.persona!.backstory)}</small>` : ''}</li>`;
    }).join('');
    else body = `<li>${meter('Food', w.village.food)}<small>Farmers and the trader fill the store. Everyone eats from it. Raiders and thieves empty it.</small></li>
      <li>${meter('Safety', w.village.safety)}<small>Guards, the smith and dead bandits raise it. Low safety brings raids and stops the trader.</small></li>
      <li>${meter('Morale', w.village.morale)}<small>Follows food and safety. When it sinks, people steal and desert. When it is high, newcomers arrive.</small></li>
      <li><b>${living(w).length}</b> villagers alive. If fewer than three remain, Emberwick falls.</li>`;
    this.panel('journal', `<div class="card wide"><div class="row tabs">${(['chronicle', 'people', 'village'] as const).map((t) => `<button data-t="${t}" class="${t === tab ? 'on' : ''}">${t}</button>`).join('')}<button data-a="close">Close</button></div><ul>${body}</ul></div>`);
    this.on('[data-t]', (el) => this.journal(el.dataset.t as typeof tab));
    this.on('[data-a=close]', () => this.app.resume());
  }

  /* ───────── talking ───────── */

  talkingTo = '';
  talk(id: string, line?: string) {
    const w = this.app.world(), me = this.app.me(), a = w && byId(w, id);
    if (!w || !me || !a || a.dead) return this.app.resume();
    this.talkingTo = id;
    const free = this.app.canSay(id);
    const shop = a.job === 'smith' && me.blade < MAX_UPGRADE ? ['blade', `Sharpen my blade (${bladeCost(me)} coin)`, me.coin >= bladeCost(me)] as const
      : a.job === 'healer' && me.vigour < MAX_UPGRADE ? ['vigour', `A hardiness tonic (${vigourCost(me)} coin)`, me.coin >= vigourCost(me)] as const : null;
    this.panel('talk', `<div class="card talk">
      <h3>${esc(a.name)} <small>${esc(a.job)} · ${esc(a.persona!.traits.join(', '))} · ${mood(a.rel[playerKey(me)] ?? 0)}</small></h3>
      <p class="line">${esc(line ?? this.app.chat(id))}</p>
      ${free ? '<form><input name="say" maxlength="200" placeholder="Say anything…" autocomplete="off"><button>Say</button></form>' : a.ai ? '<p class="hint">Turn on AI folk in the menu to talk freely with them.</p>' : ''}
      <div class="row small"><button data-a="more">Chat</button>${shop ? `<button data-a="${shop[0]}"${shop[2] ? '' : ' disabled'}>${shop[1]}</button>` : ''}<button data-a="provoke" class="danger">Draw steel</button><button data-a="bye">Leave</button></div></div>`, 'bottom');
    this.on('[data-a=more]', () => this.talk(id));
    this.on('[data-a=bye]', () => this.app.resume());
    for (const c of ['blade', 'vigour'] as const) this.on(`[data-a=${c}]`, () => { this.app.choose(id, c); setTimeout(() => this.open === 'talk' && this.talk(id, 'There. Use it well.'), 250); });
    this.on('[data-a=provoke]', () => this.ask(`Attack ${a.name}?`, 'The village will remember, and the dead stay dead.', 'Draw steel', 'menu', () => { this.app.choose(id, 'provoke'); this.app.resume(); }, () => this.talk(id)));
    this.app.choose(id, 'greet');
    const form = this.screen.querySelector('form');
    if (form) form.onsubmit = (e) => {
      e.preventDefault();
      const box = this.field('say')!, said = box.value.trim(), out = this.screen.querySelector<HTMLElement>('.line')!;
      if (!said) return;
      box.value = ''; out.textContent = '…';
      void this.app.say(id, said).then((r) => this.reply(id, r ?? (spend.trouble || 'They only shrug.')));
    };
  }
  reply(id: string, text: string) { if (this.open === 'talk' && this.talkingTo === id) this.screen.querySelector<HTMLElement>('.line')!.textContent = text; }

  over(w: World) {
    this.panel('over', `<div class="card"><h2>Emberwick has fallen</h2><p>It lasted ${Math.floor(w.time) + 1} days.</p><ul>${w.chronicle.slice(-8).map((e) => `<li class="${e.tone}">Day ${e.day}: ${esc(e.text)}</li>`).join('')}</ul>
      <div class="row"><button data-a="journal">Read the chronicle</button><button class="big" data-a="quit">To title</button></div></div>`);
    this.on('[data-a=quit]', () => this.app.quit());
    this.on('[data-a=journal]', () => this.journal());
  }

  /* ───────── every frame ───────── */

  private set(k: string, html: string) { if (this.cache[k] !== html) { this.cache[k] = html; this.q[k].innerHTML = html; } }

  update(w: World, dt: number) {
    const me = this.app.me(); if (!me) return;
    this.q.hp.style.width = `${(me.hp / me.max) * 100}%`;
    this.set('hpText', `${Math.ceil(me.hp)} / ${me.max}`);
    this.set('purse', `${me.coin} coin${me.blade ? ` · blade +${me.blade}` : ''}${me.weakT > 0 ? ' · <em>weakened</em>' : ''}`);
    const u = useTarget(w, me);
    this.set('useBtn', u ? (u.kind === 'talk' ? 'Talk' : u.kind === 'revive' ? 'Revive' : 'Take') : 'Use');
    this.q.useBtn.classList.toggle('ready', !!u);
    this.set('prompt', me.downT > 0 ? (w.players.length > 1 ? `Down! A friend has ${Math.ceil(me.downT)}s to reach you.` : 'You fall…') : u && this.app.input.device !== 'touch' ? `<kbd>E</kbd> ${esc(u.label)}` : '');
    this.labelsFor(w, me);
    if ((this.slow -= dt) > 0) return;
    this.slow = 0.15;
    this.set('ledger', meter('Food', w.village.food) + meter('Safety', w.village.safety) + meter('Morale', w.village.morale));
    this.set('clock', `Day ${Math.floor(w.time) + 1} · ${part(hour(w))}`);
    this.set('jobs', openQuests(w).slice(0, 3).map((q) => `<div class="${q.kind === 'defend' ? 'urgent' : ''}"><b>${esc(q.title)}${q.need > 1 ? ` ${q.have}/${q.need}` : ''}</b><span>${esc(q.brief)}</span></div>`).join(''));
    this.drawMap(w, me);
  }

  /** Names and speech over heads. */
  private labelsFor(w: World, me: Player) {
    const seen = new Set<string>();
    const put = (id: string, x: number, y: number, z: number, name: string, said: string, cls: string, hp: number) => {
      const s = this.app.view.screen(x, y, z); if (!s) return;
      let n = this.labels.get(id);
      if (!n) { n = document.createElement('div'); n.innerHTML = '<q></q><span></span><i><b></b></i>'; this.q.labels.append(n); this.labels.set(id, n); }
      seen.add(id);
      n.className = 'tag ' + cls;
      n.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px) translate(-50%, -100%)`;
      const [q, span, bar] = n.children as unknown as HTMLElement[];
      if (q.textContent !== said) q.textContent = said; q.hidden = !said;
      if (span.textContent !== name) span.textContent = name;
      bar.hidden = hp >= 1; (bar.firstElementChild as HTMLElement).style.width = `${hp * 100}%`;
    };
    for (const a of w.actors) {
      if (a.dead) continue;
      const d = Math.hypot(a.x - me.x, a.z - me.z);
      if (d > 28) continue;
      const foe = hostileToPlayer(a);
      put(a.id, a.x, a.kind === 'wolf' ? 1.8 : a.kind === 'chief' ? 3.2 : 2.45, a.z, d < 14 && a.persona ? a.name : a.kind === 'chief' && d < 20 ? `${a.name}, chief` : '', d < 16 ? a.say : '', foe ? 'foe' : a.ai ? 'ai' : '', foe || a.hp < a.max ? a.hp / a.max : 1);
    }
    for (const p of w.players) if (p.slot !== me.slot) put('p' + p.slot, p.x, 2.5, p.z, p.name, p.downT > 0 ? 'Help!' : '', 'friend', p.hp / p.max);
    for (const [id, n] of this.labels) if (!seen.has(id)) { n.remove(); this.labels.delete(id); }
  }

  private drawMap(w: World, me: Player) {
    const c = this.q.map as HTMLCanvasElement, g = c.getContext('2d')!, m = makeMap(w.seed), k = 128 / 200;
    const X = (x: number) => 64 + x * k, Z = (z: number) => 64 - z * k;
    if (this.mapSeed !== w.seed) {
      this.mapSeed = w.seed; this.mapBase = document.createElement('canvas'); this.mapBase.width = this.mapBase.height = 128;
      const b = this.mapBase.getContext('2d')!;
      b.fillStyle = '#86b45a'; b.beginPath(); b.arc(64, 64, 62, 0, 7); b.fill(); b.save(); b.clip();
      const { dx, dz, lo, hi, bridge } = m.river, mid = (lo + hi) / 2;
      b.strokeStyle = '#2f8fa8'; b.lineWidth = (hi - lo) * k; b.beginPath(); b.moveTo(X(dx * mid + dz * 120), Z(dz * mid - dx * 120)); b.lineTo(X(dx * mid - dz * 120), Z(dz * mid + dx * 120)); b.stroke();
      b.fillStyle = '#a87848'; b.fillRect(X(bridge.x) - 3, Z(bridge.z) - 3, 6, 6);
      const dot = (p: { x: number; z: number }, r: number, col: string) => { b.fillStyle = col; b.beginPath(); b.arc(X(p.x), Z(p.z), r * k, 0, 7); b.fill(); };
      dot(m.places.forest, 24, '#4f7e46'); dot(m.places.quarry, 13, '#a8a092'); dot(m.places.ruins, 10, '#8c8f98'); dot(m.places.camp, 11, '#8c5a4a'); dot(m.places.farm, 11, '#d8b84a'); dot(m.places.hearth, 25, '#c9a878');
      b.restore();
    }
    g.clearRect(0, 0, 128, 128); g.drawImage(this.mapBase!, 0, 0);
    const spot = (x: number, z: number, r: number, col: string) => { g.fillStyle = col; g.fillRect(X(x) - r, Z(z) - r, r * 2, r * 2); };
    for (const a of w.actors) if (!a.dead) spot(a.x, a.z, a.raid ? 2.5 : 1.5, a.side === 'village' ? '#fff6e0' : a.side === 'bandit' ? '#d9483b' : '#44465a');
    for (const q of openQuests(w)) { const t = q.kind === 'hunt' ? m.places.forest : q.kind === 'retrieve' ? (me.item === q.id ? byId(w, q.giver) : q.spot) : q.kind === 'defend' ? q.spot : byId(w, q.target); if (t) spot(t.x, t.z, 3, '#f6bf26'); }
    if (me.pack) spot(me.pack.x, me.pack.z, 2.5, '#c25bc0');
    for (const p of w.players) if (p !== me) spot(p.x, p.z, 2.5, '#2f8fd0');
    g.save(); g.translate(X(me.x), Z(me.z)); g.rotate(me.facing); g.fillStyle = '#fff'; g.strokeStyle = '#1b1b2f'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -6); g.lineTo(4.5, 5); g.lineTo(-4.5, 5); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
}
