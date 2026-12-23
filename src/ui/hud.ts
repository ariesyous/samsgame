/** Everything drawn as ordinary page elements. All words from the world or a model are escaped before use. */
import { MODELS, prefs, remembered, spend } from '../ai/openrouter';
import type { Input } from '../input/input';
import type { View } from '../render/view';
import { makeMap } from '../sim/gen';
import { openQuests, playerKey } from '../sim/life';
import type { Command } from '../sim/orders';
import {
  ARMOUR_COST, ARMOURS, canPay, CHAPTERS, costText, currentStep, isBoss, MAX_POTIONS, nodeOpen, PERKS, POTION_COST, questOf, RES_NAMES, stepSpot, taleOf, taskText, WEAPON_COST, WEAPONS, WORKS, xpNeeded,
} from '../sim/rpg';
import { byId, hour, living, type Mats, type Player, RES, type World } from '../sim/types';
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
  command(c: Command['c'], id?: string): void;
  chat(id: string, turn: number): string;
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
const bagLine = (mats: Mats) => RES.filter((r) => mats[r]).map((r) => `<span class="res ${r}">${mats[r]} ${RES_NAMES[r]}</span>`).join('');

type Tab = 'quests' | 'bag' | 'people' | 'chronicle' | 'village';
export type Panel = '' | 'title' | 'menu' | 'journal' | 'talk' | 'wait' | 'over' | 'forge' | 'hearth' | 'perk' | 'intro' | 'won';

export class Hud {
  private q: Record<string, HTMLElement> = {};
  private screen: HTMLElement; private hud: HTMLElement;
  private cache: Record<string, string> = {};
  private labels = new Map<string, HTMLElement>();
  private mapBase: HTMLCanvasElement | null = null; private mapSeed = '';
  private slow = 0;
  /** A panel that redraws itself when what it shows changes. */
  private live: { html: () => string; bind: () => void; was: string } | null = null;
  private turns = new Map<string, number>();
  private later = 0; private bannerT = 0;
  /** Which panel is up, or '' for none. */
  open: Panel = '';

  constructor(private app: App) {
    const root = document.getElementById('ui')!;
    root.innerHTML = `
      <div class="hud" hidden>
        <div class="labels" data-q="labels"></div>
        <div class="left"><div class="me"><div class="hp"><b data-q="hp"></b><span data-q="hpText"></span></div><div class="xp"><b data-q="xp"></b></div><div class="purse" data-q="purse"></div><div class="bagline" data-q="bagline"></div></div>
        <div class="jobs" data-q="jobs"></div></div>
        <div class="corner"><canvas data-q="map" width="128" height="128"></canvas><div class="clock" data-q="clock"></div><div class="ledger" data-q="ledger"></div>
          <div class="tools"><button data-q="bagBtn">Bag</button><button data-q="journalBtn">Quests</button><button data-q="menuBtn">Menu</button></div></div>
        <div class="boss" data-q="boss" hidden><span></span><i><b></b></i></div>
        <div class="toasts" data-q="toasts"></div>
        <div class="banner" data-q="banner" hidden></div>
        <button class="levelup" data-q="levelup" hidden>Level up! Choose a perk</button>
        <div class="prompt" data-q="prompt"></div>
        <div class="touch"><div class="zone" data-q="zone"></div><div class="zone look" data-q="look"></div><div class="stick" data-q="stick"><i></i></div>
          <button class="pad hit" data-btn="Attack">Hit</button><button class="pad dodge" data-btn="Dodge">Dodge</button><button class="pad use" data-btn="Use" data-q="useBtn">Use</button><button class="pad drink" data-btn="Potion" data-q="drinkBtn">Drink</button></div>
      </div>
      <div class="screen" hidden></div>
      <div class="turn">Turn your phone sideways</div>`;
    root.querySelectorAll<HTMLElement>('[data-q]').forEach((n) => (this.q[n.dataset.q!] = n));
    this.hud = root.querySelector('.hud')!; this.screen = root.querySelector('.screen')!;
    app.input.bindTouch(this.q.zone, this.q.look, this.q.stick, this.q.stick.firstElementChild as HTMLElement, this.hud.querySelectorAll<HTMLElement>('.pad'));
    const touch = () => document.body.classList.toggle('is-touch', app.input.device === 'touch');
    app.input.onDevice = touch; touch();
    this.q.menuBtn.onclick = () => this.menu();
    this.q.journalBtn.onclick = () => this.journal('quests');
    this.q.bagBtn.onclick = () => this.journal('bag');
    this.q.levelup.onclick = () => this.perk();
  }

  show(on: boolean) { this.hud.hidden = !on; if (!on) { for (const l of this.labels.values()) l.remove(); this.labels.clear(); this.q.banner.hidden = true; this.q.toasts.innerHTML = ''; } }
  reset() { this.turns.clear(); this.later = 0; this.cache = {}; }
  close() { this.open = ''; this.live = null; this.screen.hidden = true; this.screen.innerHTML = ''; this.screen.className = 'screen'; }
  private panel(kind: Panel, html: string, cls = '') {
    this.open = kind; this.live = null; this.screen.hidden = false; this.screen.className = 'screen ' + cls; this.screen.innerHTML = html;
    this.app.input.free(); this.app.input.clear();
  }
  private livePanel(kind: Panel, html: () => string, bind: () => void) {
    const first = html();
    this.panel(kind, first); bind();
    this.live = { html, bind, was: first };
  }
  private refresh() {
    if (!this.live) return;
    const now = this.live.html();
    if (now === this.live.was) return;
    this.live.was = now;
    const at = this.screen.querySelector('.card')?.scrollTop ?? 0;
    this.screen.innerHTML = now; this.live.bind();
    const card = this.screen.querySelector('.card'); if (card) card.scrollTop = at;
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
  /** The big moments. */
  banner(title: string, text = '', seconds = 3.5) {
    this.q.banner.innerHTML = `<b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}`;
    this.q.banner.hidden = false; this.bannerT = seconds;
  }

  /* ───────── title and waiting ───────── */

  title(saved: World | null, seed: string, note = '') {
    this.show(false);
    this.panel('title', `<div class="card title">
      <h1>Emberwick</h1><p class="sub">Arm yourself, protect the village and put an end to what stirs beneath it. Its people live and die whether you watch or not.</p>
      ${note ? `<p class="warn">${esc(note)}</p>` : ''}
      ${saved ? `<button class="big" data-a="continue">Continue <small>${esc(saved.seed)} · day ${Math.floor(saved.time) + 1} · ${saved.over ? 'fallen' : saved.chapter > CHAPTERS.length ? 'saved' : `chapter ${saved.chapter}`}</small></button>` : ''}
      <div class="row"><input name="seed" maxlength="10" value="${esc(seed)}" aria-label="World seed" spellcheck="false"><button data-a="new" class="${saved ? '' : 'go'}">New world</button></div>
      <div class="row"><input name="code" maxlength="5" placeholder="Code" aria-label="Friend's room code" spellcheck="false"><input name="who" maxlength="14" value="${esc(this.app.name())}" aria-label="Your name"><button data-a="join">Join friend</button></div>
      <div class="row small"><button data-a="quality">Graphics: ${this.app.view.high ? 'High' : 'Low'}</button><button data-a="ai">${this.app.signedIn() ? 'AI: on' : 'AI folk (optional)'}</button><button data-a="load">Load save file</button></div>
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

  private controls() {
    return this.app.input.device === 'touch' ? '<p class="hint">Left thumb moves. Drag on the right to look. Hit fights and gathers. Use talks, picks up and opens. Drink heals.</p>'
      : '<p class="hint">WASD move · mouse look (click to capture) · click or J fight and gather · Space dodge · E talk or use · Q drink · Tab quests · Esc menu</p>';
  }

  /** The first thing a new arrival sees: what this is about, and what to do. */
  intro(w: World) {
    const c = CHAPTERS[0];
    this.panel('intro', `<div class="card"><h2>Chapter 1: ${esc(c.name)}</h2><p>${esc(c.intro)}</p>
      <p><b>Your next step is always at the top left.</b> The gold arrow shows where to go.</p>
      <p>Strike things to gather them. Craft at the forge, build at the hearth. Villagers with a <mark class="q">!</mark> want your help.</p>
      ${this.controls()}<button class="big" data-a="go">Begin</button></div>`);
    void w;
    this.on('[data-a=go]', () => this.app.resume());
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
      <div class="row small"><button data-a="journal">Quests</button><button data-a="sound">Sound: ${this.app.muted() ? 'off' : 'on'}</button>${room.guest ? '' : '<button data-a="ai">AI folk</button><button data-a="export">Export save</button>'}</div>
      ${this.controls()}
      <button data-a="quit">Save and quit to title</button></div>`);
    this.on('[data-a=resume]', () => this.app.resume());
    this.on('[data-a=quit]', () => this.app.quit());
    this.on('[data-a=invite]', () => this.app.invite());
    this.on('[data-a=journal]', () => this.journal('quests'));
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
      <p>Optional. Four villagers can think for themselves, and a Director writes extra missions from what happens. This uses <b>your</b> OpenRouter account and credit. The whole game works without it.</p>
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

  /* ───────── quests, bag, people ───────── */

  journal(tab: Tab = 'quests') {
    this.livePanel('journal', () => this.journalHtml(tab), () => {
      this.on('[data-t]', (el) => this.journal(el.dataset.t as Tab));
      this.on('[data-a=close]', () => this.app.resume());
    });
  }

  private journalHtml(tab: Tab): string {
    const w = this.app.world(), me = this.app.me(); if (!w || !me) return '';
    let body = '';
    if (tab === 'quests') {
      const c = CHAPTERS[w.chapter - 1];
      body = c ? `<li><b>Chapter ${w.chapter}: ${esc(c.name)}</b><small>${esc(c.intro)}</small></li>` + c.steps.map((s, i) => `<li class="${i < w.step ? 'done' : i === w.step ? 'now' : 'next'}">${i < w.step ? '✓' : i === w.step ? '➤' : '·'} <b>${esc(s.title)}</b>${i === w.step ? `<small>${esc(s.hint)}</small>` : ''}</li>`).join('')
        : '<li class="good"><b>The valley is safe.</b><small>Stay as long as you like.</small></li>';
      const yours = w.actors.map((a) => ({ a, q: questOf(w, a, me) })).filter((x) => x.q && x.q.state !== 'offer');
      const offers = w.actors.filter((a) => questOf(w, a, me)?.state === 'offer');
      body += '<li class="head">Villagers</li>' + yours.map(({ a, q }) => `<li><b>${esc(a.name)}</b> · ${esc(taskText(q!.part.task, q!.have))}${q!.state === 'ready' ? ' <mark class="q">ready</mark>' : ''}<small>${esc(q!.part.remind)}</small></li>`).join('');
      if (offers.length) body += `<li><small>Waiting to ask you something: ${offers.map((a) => esc(a.name)).join(', ')}.</small></li>`;
      body += openQuests(w).map((q) => `<li><b>${esc(q.title)}</b>${q.need > 1 ? ` ${q.have}/${q.need}` : ''} · ${q.reward} coin<small>${esc(q.brief)}</small></li>`).join('');
    } else if (tab === 'bag') {
      const perks = [...new Set(me.perks)].map((id) => { const n = me.perks.filter((x) => x === id).length; return `<li><b>${esc(PERKS[id].name)}</b>${n > 1 ? ` ×${n}` : ''}<small>${esc(PERKS[id].text)}</small></li>`; }).join('');
      body = `<li><b>Level ${me.level}</b> · ${me.xp}/${xpNeeded(me.level)} experience</li>
        <li><b>${WEAPONS[me.weapon].name}</b><small>${WEAPONS[me.weapon].damage} damage a blow</small></li>
        <li><b>${ARMOURS[me.armour].name}</b><small>${me.max} health in all</small></li>
        <li><b>${me.potions}</b> healing draught${me.potions === 1 ? '' : 's'} · <b>${me.coin}</b> coin</li>
        <li class="head">Materials</li><li>${bagLine(me.mats) || '<small>Nothing yet. Strike fallen timber, rocks and herbs.</small>'}</li>
        <li class="head">Perks</li>${perks || '<li><small>You pick one each time you gain a level.</small></li>'}`;
    } else if (tab === 'chronicle') body = [...w.chronicle].reverse().slice(0, 80).map((e) => `<li class="${e.tone}"><b>Day ${e.day}</b> ${esc(e.text)}</li>`).join('');
    else if (tab === 'people') body = w.actors.filter((a) => a.persona).sort((a, b) => Number(a.dead) - Number(b.dead) || Number(b.ai) - Number(a.ai)).map((a) => {
      const friends = Object.entries(a.rel).filter(([id, v]) => Math.abs(v) >= 40 && !id.startsWith('p:')).map(([id, v]) => { const o = byId(w, id); return o ? `${v > 0 ? 'friend of' : 'at odds with'} ${esc(o.name)}` : ''; }).filter(Boolean).slice(0, 3);
      return `<li class="${a.dead ? 'bad' : ''}"><b>${esc(a.name)}</b>${a.ai ? ' <mark>AI folk</mark>' : ''} · ${a.dead ? 'dead' : a.side === 'bandit' ? 'bandit' : esc(a.job)}
        <small>${esc(a.persona!.traits.join(', '))}${!a.dead ? ` · ${mood(a.rel[playerKey(me)] ?? 0)}` : ''}${friends.length ? ` · ${friends.join(', ')}` : ''}</small><small>${esc(a.persona!.backstory)}</small></li>`;
    }).join('');
    else body = `<li>${meter('Food', w.village.food)}<small>Farmers and the trader fill the store. Everyone eats from it. Raiders and thieves empty it.</small></li>
      <li>${meter('Safety', w.village.safety)}<small>Guards, the smith and dead bandits raise it. Low safety brings raids and stops the trader.</small></li>
      <li>${meter('Morale', w.village.morale)}<small>Follows food and safety. When it sinks, people steal and desert. When it is high, newcomers arrive.</small></li>
      <li><b>${living(w).length}</b> villagers alive. If fewer than three remain, Emberwick falls.</li>`;
    return `<div class="card wide"><div class="row tabs">${(['quests', 'bag', 'people', 'chronicle', 'village'] as const).map((t) => `<button data-t="${t}" class="${t === tab ? 'on' : ''}">${t}</button>`).join('')}<button data-a="close">Close</button></div><ul>${body}</ul></div>`;
  }

  /* ───────── the forge and the hearth ───────── */

  forge() {
    this.livePanel('forge', () => {
      const w = this.app.world(), me = this.app.me(); if (!w || !me) return '';
      const row = (slot: 'weapon' | 'armour', list: { name: string }[], costs: Partial<Mats>[], stat: (i: number) => string) => {
        const now = me[slot], next = now + 1;
        if (!list[next]) return `<div class="craft"><p><b>${esc(list[now].name)}</b> · ${stat(now)}<br><small>Nothing finer can be made.</small></p></div>`;
        const locked = next > w.chapter;
        return `<div class="craft"><p><b>${esc(list[next].name)}</b> · ${stat(next)} <small>(now ${esc(list[now].name)}, ${stat(now)})</small><br><small>${locked ? `The smith cannot work this until chapter ${next}.` : esc(costText(costs[next], me.mats))}</small></p>
          <button data-craft="${slot}" ${!locked && canPay(me, costs[next]) ? '' : 'disabled'}>Forge</button></div>`;
      };
      return `<div class="card"><h2>The forge</h2>${row('weapon', WEAPONS, WEAPON_COST, (i) => `${WEAPONS[i].damage} damage`)}${row('armour', ARMOURS, ARMOUR_COST, (i) => `+${ARMOURS[i].hp} health`)}
        <p class="bagline">${bagLine(me.mats) || 'Your bag is empty.'}</p><button data-a="close">Done</button></div>`;
    }, () => {
      this.on('[data-craft]', (el) => { this.app.command('craft', el.dataset.craft!); this.refresh(); });
      this.on('[data-a=close]', () => this.app.resume());
    });
  }

  hearth() {
    this.livePanel('hearth', () => {
      const w = this.app.world(), me = this.app.me(); if (!w || !me) return '';
      const bell = currentStep(w)?.k === 'bell';
      const works = Object.entries(WORKS).filter(([, k]) => k.from <= w.chapter).map(([id, k]) => {
        const done = w.built.includes(id);
        return `<div class="craft"><p><b>${esc(k.name)}</b>${done ? ' <mark class="q">built</mark>' : ''}<br><small>${esc(k.text)}${done ? '' : `<br>${esc(costText(k.cost, me.mats))}`}</small></p>${done ? '' : `<button data-build="${id}" ${canPay(me, k.cost) ? '' : 'disabled'}>Build</button>`}</div>`;
      }).join('');
      return `<div class="card"><h2>The hearth</h2>
        ${bell ? (w.wave ? `<p class="warn">The long night is here: wave ${w.wave}.</p>` : '<p>When the bell rings, three waves of the dead will come for the village. Build and drink first.</p><button class="big" data-a="bell">Ring the bell</button>') : ''}
        <div class="craft"><p><b>Healing draught</b> · you have ${me.potions}/${MAX_POTIONS}<br><small>${esc(costText(POTION_COST, me.mats))}</small></p><button data-a="brew" ${me.potions < MAX_POTIONS && canPay(me, POTION_COST) ? '' : 'disabled'}>Brew</button></div>
        ${works}<p class="bagline">${bagLine(me.mats) || 'Your bag is empty.'}</p><button data-a="close">Done</button></div>`;
    }, () => {
      this.on('[data-build]', (el) => { this.app.command('build', el.dataset.build!); this.refresh(); });
      this.on('[data-a=brew]', () => { this.app.command('brew'); this.refresh(); });
      this.on('[data-a=bell]', () => { this.app.command('bell'); this.app.resume(); });
      this.on('[data-a=close]', () => this.app.resume());
    });
  }

  /* ───────── levelling ───────── */

  perk() {
    const me = this.app.me(); if (!me?.offer.length) return;
    const offer = [...me.offer];
    this.panel('perk', `<div class="card"><h2>Level ${me.level}: choose a perk</h2><div class="perks">${offer.map((id, i) => `<button data-perk="${id}"><kbd>${i + 1}</kbd><b>${esc(PERKS[id].name)}</b><span>${esc(PERKS[id].text)}</span></button>`).join('')}</div><button data-a="later">Later</button></div>`);
    this.on('[data-perk]', (el) => { this.app.command('perk', el.dataset.perk!); this.app.resume(); });
    this.on('[data-a=later]', () => { this.later = me.level; this.app.resume(); });
  }
  /** Number keys pick a perk. */
  key(n: number) { if (this.open === 'perk') this.screen.querySelectorAll<HTMLElement>('[data-perk]')[n]?.click(); }

  /* ───────── talking ───────── */

  talkingTo = '';
  talk(id: string, line?: string) {
    const w = this.app.world(), me = this.app.me(), a = w && byId(w, id);
    if (!w || !me || !a || a.dead) return this.app.resume();
    this.talkingTo = id;
    const free = this.app.canSay(id), q = questOf(w, a, me), met = a.memory.includes(`Spoke with ${me.name}.`), tale = taleOf(a);
    let text = line;
    if (text === undefined) {
      const turn = this.turns.get(id) ?? (met ? 1 : 0);
      this.turns.set(id, turn);
      if (q?.state === 'offer') text = met || !tale ? q.part.ask : `${tale.hello} ${q.part.ask}`;
      else if (q?.state === 'ready') text = 'Is that what I think it is?';
      else text = this.app.chat(id, turn);
    }
    const quest = !q ? '' : q.state === 'offer' ? `<div class="quest"><p><b>${esc(taskText(q.part.task, 0))}</b></p><button data-a="accept">I’ll do it</button></div>`
      : `<div class="quest"><p><b>${esc(taskText(q.part.task, q.have))}</b></p>${q.state === 'ready' ? '<button data-a="hand">Here you go</button>' : ''}</div>`;
    const shop = a.job === 'smith' ? '<button data-a="forge">Open the forge</button>' : a.job === 'healer' ? `<button data-a="brew" ${me.potions < MAX_POTIONS && canPay(me, POTION_COST) ? '' : 'disabled'}>Brew a draught (${costText(POTION_COST)})</button>` : '';
    this.panel('talk', `<div class="card talk">
      <h3>${esc(a.name)} <small>${esc(a.job)} · ${esc(a.persona!.traits.join(', '))} · ${mood(a.rel[playerKey(me)] ?? 0)}</small></h3>
      <p class="line">${esc(text)}</p>${quest}
      ${free ? '<form><input name="say" maxlength="200" placeholder="Say anything…" autocomplete="off"><button>Say</button></form>' : ''}
      <div class="row small"><button data-a="more">Chat</button>${shop}<button data-a="provoke" class="danger">Draw steel</button><button data-a="bye">Leave</button></div></div>`, 'bottom');
    const answer = (words: string) => { this.screen.querySelector('.quest')?.remove(); this.screen.querySelector<HTMLElement>('.line')!.textContent = words; };
    this.on('[data-a=more]', () => { const n = (this.turns.get(id) ?? 0) + 1; this.turns.set(id, n); this.talk(id, this.app.chat(id, n)); });
    this.on('[data-a=bye]', () => this.app.resume());
    this.on('[data-a=accept]', () => { this.app.command('accept', id); answer(q!.part.remind); });
    this.on('[data-a=hand]', () => { this.app.command('hand', id); answer(q!.part.thanks); });
    this.on('[data-a=forge]', () => this.forge());
    this.on('[data-a=brew]', () => { this.app.command('brew'); this.talk(id, 'There. Do not drink it all at once.'); });
    this.on('[data-a=provoke]', () => this.ask(`Attack ${a.name}?`, 'The village will remember, and the dead stay dead.', 'Draw steel', 'menu', () => { this.app.command('provoke', id); this.app.resume(); }, () => this.talk(id)));
    this.app.command('greet', id);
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

  /* ───────── endings ───────── */

  over(w: World) {
    this.panel('over', `<div class="card"><h2>Emberwick has fallen</h2><p>It lasted ${Math.floor(w.time) + 1} days.</p><ul>${w.chronicle.slice(-8).map((e) => `<li class="${e.tone}">Day ${e.day}: ${esc(e.text)}</li>`).join('')}</ul>
      <div class="row"><button data-a="journal">Read the chronicle</button><button class="big" data-a="quit">To title</button></div></div>`);
    this.on('[data-a=quit]', () => this.app.quit());
    this.on('[data-a=journal]', () => this.journal('chronicle'));
  }

  won(w: World) {
    const dead = w.actors.filter((a) => a.dead && a.persona).map((a) => a.name);
    this.panel('won', `<div class="card"><h2>Emberwick is saved</h2><p>The Hollow King rests, ${Math.floor(w.time) + 1} days after you arrived.</p>
      <p>${living(w).length} villagers live to tell it.${dead.length ? ` Remember ${esc(dead.join(', '))}.` : ' Not one was lost.'}</p>
      <p class="hint">Another seed means other names, another valley and other grudges.</p>
      <div class="row"><button data-a="stay">Stay in the valley</button><button class="big" data-a="quit">To title</button></div></div>`);
    this.on('[data-a=quit]', () => this.app.quit());
    this.on('[data-a=stay]', () => this.app.resume());
  }

  /* ───────── every frame ───────── */

  private set(k: string, html: string) { if (this.cache[k] !== html) { this.cache[k] = html; this.q[k].innerHTML = html; } }

  update(w: World, dt: number) {
    const me = this.app.me(); if (!me) return;
    this.q.hp.style.width = `${(me.hp / me.max) * 100}%`;
    this.set('hpText', `${Math.ceil(me.hp)} / ${me.max}`);
    this.q.xp.style.width = `${(me.xp / xpNeeded(me.level)) * 100}%`;
    this.set('purse', `Level ${me.level} · ${me.coin} coin · ${me.potions} draught${me.potions === 1 ? '' : 's'}${me.weakT > 0 ? ' · <em>weakened</em>' : ''}`);
    this.set('bagline', bagLine(me.mats));
    const u = useTarget(w, me);
    this.set('useBtn', u ? (u.kind === 'talk' ? 'Talk' : u.kind === 'revive' ? 'Revive' : u.kind === 'forge' ? 'Forge' : u.kind === 'hearth' ? 'Build' : 'Take') : 'Use');
    this.q.useBtn.classList.toggle('ready', !!u);
    this.set('drinkBtn', `Drink ${me.potions}`);
    this.q.drinkBtn.classList.toggle('ready', me.potions > 0 && me.hp < me.max * 0.5);
    const hurt = me.potions > 0 && me.hp < me.max * 0.4 && this.app.input.device !== 'touch';
    this.set('prompt', this.open ? '' : me.downT > 0 ? (w.players.length > 1 ? `Down! A friend has ${Math.ceil(me.downT)}s to reach you.` : 'You fall…') : u && this.app.input.device !== 'touch' ? `<kbd>E</kbd> ${esc(u.label)}` : hurt ? '<kbd>Q</kbd> Drink a draught' : '');
    this.labelsFor(w, me);
    this.bossBar(w, me);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.q.banner.hidden = true;
    this.q.levelup.hidden = !me.offer.length || !!this.open;
    // Ask when it is safe to, once. After "Later" it waits for the button.
    if (me.offer.length && !this.open && this.later !== me.level && me.downT <= 0 && !w.actors.some((a) => hostileToPlayer(a) && Math.hypot(a.x - me.x, a.z - me.z) < 16)) this.perk();
    if ((this.slow -= dt) > 0) return;
    this.slow = 0.15;
    this.refresh();
    const low = (v: number) => (v < 25 ? ' class="low"' : '');
    this.set('ledger', `<span${low(w.village.food)}>Food ${Math.round(w.village.food)}</span><span${low(w.village.safety)}>Safety ${Math.round(w.village.safety)}</span><span${low(w.village.morale)}>Morale ${Math.round(w.village.morale)}</span>`);
    this.set('clock', `Day ${Math.floor(w.time) + 1} · ${part(hour(w))}`);
    this.set('jobs', this.tracker(w, me));
    this.drawMap(w, me);
  }

  /** What to do now: the story step first, then anything urgent or ready, then what you have taken on. */
  private tracker(w: World, me: Player) {
    const step = currentStep(w), out: string[] = [];
    if (step) {
      const cost = step.k === 'work' ? WORKS[step.id].cost : step.k === 'weapon' ? WEAPON_COST[step.tier] : step.k === 'armour' ? ARMOUR_COST[step.tier] : null;
      const ready = cost && canPay(me, cost);
      const hint = w.wave ? `Wave ${w.wave} of 3. Defend the hearth.` : ready ? (step.k === 'work' ? 'You have what you need. Use the hearth.' : 'You have what you need. Use the forge.') : step.hint;
      out.push(`<div class="main"><small>Chapter ${w.chapter} · ${esc(CHAPTERS[w.chapter - 1].name)}</small><b>${esc(step.title)}</b>${cost && !ready ? `<em>${esc(costText(cost, me.mats))}</em>` : ''}<span>${esc(hint)}</span></div>`);
    }
    const raid = openQuests(w).find((q) => q.kind === 'defend');
    if (raid) out.push(`<div class="urgent"><b>${esc(raid.title)} ${raid.have}/${raid.need}</b></div>`);
    const mine = w.actors.map((a) => ({ a, q: questOf(w, a, me) })).filter((x) => x.q && x.q.state !== 'offer');
    mine.sort((x, y) => Number(y.q!.state === 'ready') - Number(x.q!.state === 'ready'));
    for (const { a, q } of mine.slice(0, 2)) out.push(`<div><b>${esc(a.name)}</b> ${esc(q!.state === 'ready' ? 'Ready: go and see them' : taskText(q!.part.task, q!.have))}</div>`);
    const extra = openQuests(w).find((q) => q.kind !== 'defend');
    if (extra && out.length < 4) out.push(`<div><b>${esc(extra.title)}${extra.need > 1 ? ` ${extra.have}/${extra.need}` : ''}</b></div>`);
    return out.join('');
  }

  private bossBar(w: World, me: Player) {
    const a = w.actors.find((o) => isBoss(o.kind) && !o.dead && Math.hypot(o.x - me.x, o.z - me.z) < 30);
    this.q.boss.hidden = !a;
    if (!a) return;
    const [name, bar] = this.q.boss.children as unknown as HTMLElement[];
    if (name.textContent !== a.name) name.textContent = a.name;
    (bar.firstElementChild as HTMLElement).style.width = `${(Math.max(0, a.hp) / a.max) * 100}%`;
  }

  /** Names and speech over heads. */
  private labelsFor(w: World, me: Player) {
    const seen = new Set<string>();
    const put = (id: string, x: number, y: number, z: number, name: string, said: string, cls: string, hp: number, badge = '') => {
      const s = this.app.view.screen(x, y, z); if (!s) return;
      let n = this.labels.get(id);
      if (!n) { n = document.createElement('div'); n.innerHTML = '<u></u><q></q><span></span><i><b></b></i>'; this.q.labels.append(n); this.labels.set(id, n); }
      seen.add(id);
      n.className = 'tag ' + cls;
      n.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px) translate(-50%, -100%)`;
      const [mark, q, span, bar] = n.children as unknown as HTMLElement[];
      if (mark.textContent !== badge) mark.textContent = badge; mark.hidden = !badge;
      if (q.textContent !== said) q.textContent = said; q.hidden = !said;
      if (span.textContent !== name) span.textContent = name;
      bar.hidden = hp >= 1; (bar.firstElementChild as HTMLElement).style.width = `${hp * 100}%`;
    };
    for (const a of w.actors) {
      if (a.dead || isBoss(a.kind)) continue;
      const d = Math.hypot(a.x - me.x, a.z - me.z);
      if (d > 36) continue;
      const q = a.persona ? questOf(w, a, me) : null, badge = q?.state === 'offer' ? '!' : q?.state === 'ready' ? '?' : '';
      if (d > 28 && !badge) continue;
      const foe = hostileToPlayer(a);
      put(a.id, a.x, a.kind === 'wolf' ? 1.8 : a.kind === 'dire' ? 2.2 : 2.45, a.z, d < 14 && a.persona ? a.name : '', d < 16 ? a.say : '', foe ? 'foe' : a.ai ? 'ai' : '', foe || a.hp < a.max ? Math.max(0, a.hp) / a.max : 1, badge);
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
    const res = { wood: '#7a4a28', stone: '#e0e0e8', iron: '#ff9a4a', herb: '#d8ffd0', shard: '#c49aff' };
    for (const n of w.nodes) if (nodeOpen(w, n)) spot(n.x, n.z, 0.8, res[n.kind]);
    for (const a of w.actors) if (!a.dead) spot(a.x, a.z, isBoss(a.kind) ? 4 : a.raid ? 2.5 : 1.5, a.side === 'village' ? '#fff6e0' : a.side === 'bandit' ? '#d9483b' : '#44465a');
    for (const q of openQuests(w)) { const t = q.kind === 'hunt' ? m.places.forest : q.kind === 'retrieve' ? (q.carrier === me.slot ? byId(w, q.giver) : q.spot) : q.kind === 'defend' ? q.spot : byId(w, q.target); if (t) spot(t.x, t.z, 2.5, '#4fe0ff'); }
    // Lost things villagers have asked for, and those who are waiting on you.
    for (const st of Object.values(w.stories)) if (st.at && st.carrier === undefined) spot(st.at.x, st.at.z, 2.5, '#4fe0ff');
    for (const a of w.actors) { const q = !a.dead && a.persona ? questOf(w, a, me) : null; if (q && q.state !== 'doing') spot(a.x, a.z, 2.5, '#4fe0ff'); }
    if (me.pack) spot(me.pack.x, me.pack.z, 2.5, '#c25bc0');
    for (const p of w.players) if (p !== me) spot(p.x, p.z, 2.5, '#2f8fd0');
    const goal = stepSpot(w, me);
    if (goal) { g.fillStyle = '#f6bf26'; g.strokeStyle = '#1b1b2f'; g.lineWidth = 2; g.beginPath(); g.arc(X(goal.x), Z(goal.z), 5, 0, 7); g.fill(); g.stroke(); }
    g.save(); g.translate(X(me.x), Z(me.z)); g.rotate(me.facing); g.fillStyle = '#fff'; g.strokeStyle = '#1b1b2f'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -6); g.lineTo(4.5, 5); g.lineTo(-4.5, 5); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
}
