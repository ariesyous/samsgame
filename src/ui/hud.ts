/** Everything drawn as ordinary page elements. All words from the world or a model are escaped before use. */
import type { Channel } from '../audio/audio';
import { MODELS, prefs, remembered, spend } from '../ai/openrouter';
import type { Input } from '../input/input';
import type { View } from '../render/view';
import { FOES } from '../sim/foes';
import { asking } from '../sim/choices';
import { companionOf, GIFTS, notComing, rescuer } from '../sim/company';
import { doorSpot, TWIST_TEXT, WAVES } from '../sim/deep';
import { LADDER, notPaying, PATHS, priceOn, rankOf, RANKS, tributeOf } from '../sim/paths';
import { openQuests, outlook, playerKey } from '../sim/life';
import { LANDS } from '../sim/lands';
import { atCamp, type Command } from '../sim/orders';
import {
  canPay, CHAPTERS, costText, currentStep, favoursDone, ideas, lampsLit, maxPotions, PASSES, passesOpen, PERKS, POTION_COST, questOf, stepNote, taleOf, taskText, WORKS, xpNeeded,
} from '../sim/rpg';
import { forgeCost } from '../sim/items';
import { SKILLS } from '../sim/stats';
import { type Actor, type BossKind, byId, type Ev, hour, isBoss, type Kind, living, type Player, type Res, type World } from '../sim/types';
import { engaged, minding } from '../sim/scenes';
import { ENTRANCES } from './entrances';
import { canTravel, hostileToPlayer, markOf, useTarget, waystones } from '../sim/world';
import { landAt, makeMap } from '../sim/gen';
import { servicesAt, signSvg, SERVICES, tradeOf, TRADES } from './folk';
import { drawMini, drawWorld, lensFor, stoneAt } from './map';
import { bagHtml, bagLine, belowHtml, boardHtml, esc, forgeHtml, noPicks, type Picks, sellHtml, shopHtml, ticked } from './panels';

export { esc };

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
  /** Volume sliders, 0 to 1. */
  volume(channel: Channel): number; setVolume(channel: Channel, v: number): void; testSound(): void;
  name(): string; setName(v: string): void;
}

const serves = (a: Actor) => !!tradeOf(a)?.sign;
const signOf = (a: Actor) => { const sign = tradeOf(a)?.sign; return sign ? signSvg(sign) : ''; };
const mood = (v: number) => (v > 50 ? 'Devoted to you' : v > 20 ? 'Friendly' : v > -20 ? 'Wary' : v > -55 ? 'Cold' : 'Hates you');
const part = (h: number) => (h < 0.12 ? 'Dawn' : h < 0.45 ? 'Day' : h < 0.68 ? 'Evening' : 'Night');
const meter = (label: string, v: number, to = v) => `<div class="meter ${v < 25 ? 'low' : ''}"><span>${label}</span><i><b style="width:${Math.round(v)}%"></b><u style="left:${Math.round(to)}%"></u></i><em>${Math.round(v)}</em></div>`;

/** How far over a creature's feet its name floats, where it is not the height of a person. */
const TALL: Partial<Record<Kind, number>> = {
  wolf: 1.8, spider: 1.8, imp: 1.9, dire: 2.2, boar: 2.2, frostwolf: 2.2, yeti: 4,
  stag: 3.9, lion: 2.9, crab: 2, siren: 2.9, drowned: 2.9, harpy: 2.9, golem: 3.6, wasp: 2.7, sentry: 3.3, voidling: 2, seer: 3.8, titan: 4.6,
};
/** Which land a waystone stands in. The one in the village is in none of them. */
const landOf = (key: string) => { const i = LANDS.findIndex((l) => l.key === key); return i < 0 ? undefined : i; };
const VALLEY_RES: Res[] = ['wood', 'stone', 'iron', 'herb', 'pelt', 'shard'];
type Tab = 'quests' | 'people' | 'standing' | 'chronicle' | 'village';
type HearthTab = 'ask' | 'works' | 'board';
export type Panel = '' | 'title' | 'menu' | 'journal' | 'talk' | 'wait' | 'forge' | 'hearth' | 'perk' | 'intro' | 'bag' | 'shop' | 'sell' | 'map' | 'below';

export class Hud {
  private q: Record<string, HTMLElement> = {};
  private screen: HTMLElement; private hud: HTMLElement;
  private cache: Record<string, string> = {};
  private labels = new Map<string, HTMLElement>();
  private slow = 0;
  private picks: Picks = noPicks();
  /** The waystone picked out on the big map. */
  private stone = '';
  /** The big map shows what is near you, or everything. */
  private closeUp = false;
  private hearthTab: HearthTab = 'works';
  /** This morning's news, held back until nobody is trying to kill you. */
  private overnight: { html: string; left: number } | null = null;
  /** A panel that redraws itself when what it shows changes. */
  private live: { html: () => string; bind: () => void; was: string } | null = null;
  private turns = new Map<string, number>();
  private later = 0; private bannerT = 0;
  /** Seconds for which nothing may open by itself, so that a great moment is not covered up. */
  hush = 0;
  /** Which panel is up, or '' for none. */
  open: Panel = '';

  constructor(private app: App) {
    const root = document.getElementById('ui')!;
    // The thumb areas cover most of a phone's screen, so they come first: anything after them stays pressable.
    root.innerHTML = `
      <div class="hud" hidden>
        <div class="labels" data-q="labels"></div><div class="floats" data-q="floats"></div>
        <div class="touch"><div class="zone" data-q="zone"></div><div class="zone look" data-q="look"></div><div class="stick" data-q="stick"><i></i></div>
          <button class="pad hit" data-btn="Attack" data-q="hitBtn">Hit</button><button class="pad dodge" data-btn="Dodge">Dodge</button><button class="pad use" data-btn="Use" data-q="useBtn">Use</button><button class="pad drink" data-btn="Potion" data-q="drinkBtn">Drink</button>
          <button class="pad skill s0" data-btn="Skill1" data-q="s0"></button><button class="pad skill s1" data-btn="Skill2" data-q="s1"></button><button class="pad skill s2" data-btn="Skill3" data-q="s2"></button><button class="pad skill s3" data-btn="Skill4" data-q="s3"></button><button class="pad skill s4" data-btn="Skill5" data-q="s4"></button></div>
        <div class="left"><div class="me"><div class="hp"><b data-q="hp"></b><i data-q="shield"></i><span data-q="hpText"></span></div><div class="xp"><b data-q="xp"></b></div><div class="edge" title="Fills as you land blows. When it is full, your third stroke is a great one."><b data-q="edge"></b></div><div class="purse" data-q="purse"></div><div class="bagline" data-q="bagline"></div></div>
        <div class="mate" data-q="mate" hidden><div class="hp"><b></b><span></span></div></div>
        <div class="jobs" data-q="jobs"></div></div>
        <div class="corner"><canvas data-q="map" width="128" height="128" title="Open the map (M)"></canvas><div class="clock" data-q="clock"></div><div class="ledger" data-q="ledger"></div>
          <div class="tools"><button data-q="mapBtn">Map</button><button data-q="bagBtn">Bag</button><button data-q="journalBtn">Quests</button><button data-q="menuBtn">Menu</button></div></div>
        <div class="boss" data-q="boss" hidden><span></span><i><b></b></i></div>
        <div class="target" data-q="target" hidden><span></span><small></small><i><b></b></i></div>
        <div class="skills" data-q="skills"></div>
        <div class="toasts" data-q="toasts"></div>
        <div class="banner" data-q="banner" hidden></div>
        <button class="levelup" data-q="levelup" hidden>Level up! Choose a perk</button>
        <button class="levelup gohome" data-q="goHome" hidden>Raiders! Go home</button>
        <div class="prompt" data-q="prompt"></div>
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
    this.q.bagBtn.onclick = () => this.bag();
    this.q.mapBtn.onclick = () => this.map();
    this.q.map.onclick = () => this.map();
    // With a mouse, the skill chips can be clicked as well as typed.
    this.q.skills.innerHTML = SKILLS.map((_, i) => `<button data-s="${i}"><kbd>${i + 1}</kbd><span></span></button>`).join('');
    this.q.skills.querySelectorAll<HTMLElement>('button').forEach((b, i) => (b.onclick = () => this.cast(i)));
    this.q.levelup.onclick = () => this.perk();
    this.q.goHome.onclick = () => this.app.command('travel', 'hearth');
  }

  show(on: boolean) { this.hud.hidden = !on; if (!on) { for (const l of this.labels.values()) l.remove(); this.labels.clear(); this.q.banner.hidden = true; this.q.toasts.innerHTML = ''; } }
  reset() { this.turns.clear(); this.later = 0; this.cache = {}; this.picks = noPicks(); this.stone = ''; this.overnight = null; this.met.clear(); }
  cast(i: number) { const bit = 16 << i; this.app.input.press(bit); this.app.input.release(bit); }
  close() { this.open = ''; this.live = null; this.screen.hidden = true; this.screen.innerHTML = ''; this.screen.className = 'screen'; }
  private panel(kind: Panel, html: string, cls = '') {
    this.open = kind; this.live = null; this.screen.hidden = false; this.screen.className = 'screen ' + cls; this.screen.innerHTML = html;
    // The title screen and drop-down lists need the real pointer back.
    if (kind === 'title' || this.screen.querySelector('select')) this.app.input.free();
    this.app.input.clear();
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
  /** Buttons that do something in the world, and ones that only change what a panel shows. */
  private wire() {
    this.on('[data-cmd]', (el) => { this.app.command(el.dataset.cmd as Command['c'], el.dataset.id ?? ''); this.refresh(); });
    this.on('[data-item]', (el) => { this.picks.item = Number(el.dataset.item); this.refresh(); });
    this.on('[data-set]', (el) => {
      const [key, v] = el.dataset.set!.split(':');
      Object.assign(this.picks, { [key]: key === 'tier' || key === 'depth' ? Number(v) : v }); this.refresh();
    });
    this.on('[data-a=close]', () => this.app.resume());
  }
  private field(name: string) { return this.screen.querySelector<HTMLInputElement>(`[name=${name}]`); }

  /** What happened overnight, in one small card. A tap puts it away, and so does a while. */
  morning(text: string, dues: string[]) {
    const [head, village, ...lines] = text.split('\n'), ask = this.app.world()?.choice;
    this.overnight = {
      left: 60, html: `<b>${esc(head)}</b><small>${esc(village)}</small>`
        + [...lines.map((l) => l.split('|')), ...dues.map((d) => ['good', d])].slice(0, 5).map(([tone, ...rest]) => `<p class="${esc(tone)}">${esc(rest.join('|'))}</p>`).join('')
        + (ask ? '<p class="ask">The village has something to ask you. Go to the hearth.</p>' : ''),
    };
  }
  private tellNews(dt: number, busy: boolean) {
    if (!this.overnight || this.open) return;
    if (busy) { if ((this.overnight.left -= dt) <= 0) this.overnight = null; return; }
    this.q.toasts.querySelector('.report')?.remove();
    const n = document.createElement('div'); n.className = 'report'; n.innerHTML = this.overnight.html; this.overnight = null;
    n.onclick = () => n.remove(); this.q.toasts.prepend(n); setTimeout(() => n.remove(), 11000);
  }

  toast(text: string, tone = '') {
    const n = document.createElement('div'); n.textContent = text; n.className = tone;
    this.q.toasts.append(n);
    const all = this.q.toasts.querySelectorAll('div:not(.report)'); for (let i = 0; i < all.length - (this.q.toasts.querySelector('.report') ? 1 : 3); i++) all[i].remove();
    setTimeout(() => n.remove(), 4200);
  }
  /** Numbers that leap off whatever was struck. */
  floats(list: Ev[], slot: number) {
    for (const e of list) {
      const mine = e.k === 'hit' && e.slot === slot, hurt = e.k === 'hurt' && e.slot === slot;
      const mended = e.k === 'mend' && e.slot === slot && !!e.n, shout = (e.k === 'perfect' || e.k === 'art') && e.slot === slot;
      if (!mine && !hurt && !mended && !shout && !(e.k === 'gather' && e.slot === slot)) continue;
      const at = this.app.view.screen(e.x + (Math.random() - 0.5), 2.2, e.z); if (!at) continue;
      const n = document.createElement('b');
      const warded = hurt && !e.n;
      n.className = shout ? e.k : warded ? 'ward' : hurt ? 'hurt' : e.k === 'gather' || mended ? 'got' : e.crit ? 'crit' : '';
      n.textContent = shout ? (e.k === 'perfect' ? 'Perfect!' : `${e.text}!`) : mended ? `+${e.n}` : e.k === 'gather' ? e.text! : warded ? 'Warded' : `${e.n}${e.crit ? '!' : ''}`;
      n.style.left = at.x + 'px'; n.style.top = at.y + 'px';
      this.q.floats.append(n);
      while (this.q.floats.children.length > 24) this.q.floats.firstElementChild!.remove();
      setTimeout(() => n.remove(), 800);
    }
  }
  /** The big moments. */
  banner(title: string, text = '', seconds = 3.5) {
    this.q.banner.innerHTML = `<b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}`;
    this.q.banner.classList.remove('foe'); this.q.banner.hidden = false; this.bannerT = seconds;
  }

  /* ───────── title and waiting ───────── */

  title(saved: World | null, seed: string, note = '') {
    this.show(false);
    this.panel('title', `<div class="card title">
      <h1>Emberwick</h1><p class="sub">Arm yourself, protect the village and put an end to what stirs beneath it. Its people live and die whether you watch or not.</p>
      ${note ? `<p class="warn">${esc(note)}</p>` : ''}
      ${saved ? `<button class="big" data-a="continue">Continue <small>${esc(saved.seed)} · day ${Math.floor(saved.time) + 1} · level ${saved.players[0]?.level ?? 1} · ${saved.chapter > CHAPTERS.length ? 'wide open' : `chapter ${saved.chapter}`}</small></button>` : ''}
      <div class="row"><input name="seed" maxlength="10" value="${esc(seed)}" aria-label="World seed" spellcheck="false"><button data-a="new" class="${saved ? '' : 'go'}">New world</button></div>
      <div class="row"><input name="code" maxlength="5" placeholder="Code" aria-label="Friend's room code" spellcheck="false"><input name="who" maxlength="14" value="${esc(this.app.name())}" aria-label="Your name"><button data-a="join">Join friend</button></div>
      <div class="row small"><button data-a="quality">Graphics: ${this.app.view.high ? 'High' : 'Low'}</button><button data-a="ai">${this.app.signedIn() ? 'AI: on' : 'AI folk (optional)'}</button><button data-a="load">Load save file</button></div>
      <input type="file" accept=".json,application/json" hidden></div>`, 'clear');
    this.on('[data-a=continue]', () => this.app.continueWorld());
    this.on('[data-a=new]', () => {
      const typed = this.field('seed')!.value;
      if (!saved) return this.app.newWorld(typed);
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
    return this.app.input.device === 'touch' ? '<p class="hint">Left thumb moves. Drag on the right to look. Tap a foe to mark it. Hit fights and gathers. Use talks, picks up and opens. Drink heals. Tap the little map for the big one.</p>'
      : `<p class="hint">WASD move · drag with the mouse or use the arrows to look · scroll to zoom · click or J fight and gather · click a foe to mark it · Space dodge · E talk or use · Q drink · 1 to 5 skills · M map · B bag · Tab quests · Esc menu${this.app.input.lockMouse ? ' and frees the mouse' : ''}</p>`;
  }

  /** The first thing a new arrival sees: what this is about, and what to do. */
  intro(w: World) {
    const c = CHAPTERS[0];
    this.panel('intro', `<div class="card"><h2>Chapter 1: ${esc(c.name)}</h2><p>${esc(c.intro)}</p>
      <p><b>Your next step is always at the top left.</b> The gold arrow shows where to go.</p>
      <p>Strike things to gather them. Craft at the forge, build at the hearth. Villagers with a <mark class="q">!</mark> want your help.</p>
      <p>Dodge just as a blow lands, and your next one is sure to tell. Be kind to people or be feared by them. Both pay.</p>
      <p>Signs over heads, and on the map, show who to go to: ${SERVICES.map((j) => `${signSvg(TRADES[j].sign!)}<b>${TRADES[j].name}</b> ${TRADES[j].does}`).join('. ')}.</p>
      ${this.controls()}<button class="big" data-a="go">Begin</button></div>`);
    void w;
    this.on('[data-a=go]', () => this.app.resume());
  }

  /** Shown once to a hero from before the world grew. */
  news(w: World, then: () => void) {
    const level = w.players[0]?.level ?? 1, skills = SKILLS.slice(3).map((s) => `<b>${esc(s.name)}</b> (${level >= s.level ? 'yours now' : `level ${s.level}`})`).join(' and ');
    this.panel('intro', `<div class="card"><h2>The world has grown</h2>
      <p>${passesOpen(w) ? '<b>The mountains have let go.</b> Behind each of the old lairs a pass now stands open, with a far country beyond it.' : `Behind each of the five lands lies another, further out. The passes to them open at chapter ${PASSES}.`} That is five new lands and five new chapters, with their own monsters, bosses, people and gear. Everything you had came with you.</p>
      <p>${w.chapter >= 4 ? '<b>The door in the ruins is open.</b> Go down as deep as you dare. It has no bottom.' : 'The sealed door in the ruins opens at chapter 4, on stairs with no bottom.'}</p>
      <p>Two new skills: ${skills}. Smiths can now draw new bonuses for your gear, and old lamps in the far lands make everyone stronger when lit.</p>
      ${this.controls()}<button class="big" data-a="go">Onward</button></div>`);
    this.on('[data-a=go]', then);
  }
  /** And to one from before people took sides. */
  stirred() {
    this.panel('intro', `<div class="card"><h2>Emberwick has opinions now</h2>
      <p><b>Ask someone along.</b> Anyone who likes you will walk and fight beside you, each trade in its own way. If they go down you have twelve seconds to get them up.</p>
      <p><b>Trust and dread.</b> Help people and they bring you gifts, and join your big fights. Take from them and they pay you to stop, and the bandits come to call you boss. Both pay, all the way up.</p>
      <p><b>The village asks.</b> Some mornings there is something to settle at the hearth. Raids are bigger, and you can see them coming.</p>
      <p><b>Fight sharper.</b> Dodge just as a blow lands and your next one is sure to tell. Fill the blue bar and your third stroke is a great one. Every eight levels you choose how you fight, and you are owed those already. Later foes have been practising too.</p>
      <button class="big" data-a="go">Onward</button></div>`);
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
      <div class="row small"><button data-a="map">Map</button><button data-a="bag">Bag</button><button data-a="journal">Quests</button>${this.app.input.device === 'keys' ? `<button data-a="mouse">Mouse: ${this.app.input.lockMouse ? 'locked in' : 'free'}</button>` : ''}${room.guest ? '' : '<button data-a="ai">AI folk</button><button data-a="export">Export save</button>'}</div>
      ${this.slider('music', 'Music')}${this.slider('fx', 'Effects')}
      <div class="row small"><button data-a="shake">Screen shake: ${this.app.view.shaky ? 'on' : 'off'}</button></div>
      ${this.controls()}
      <button data-a="quit">Save and quit to title</button></div>`);
    this.on('[data-a=resume]', () => this.app.resume());
    this.on('[data-a=quit]', () => this.app.quit());
    this.on('[data-a=invite]', () => this.app.invite());
    this.on('[data-a=journal]', () => this.journal('quests'));
    this.on('[data-a=map]', () => this.map());
    this.on('[data-a=bag]', () => this.bag());
    this.on('[data-a=mouse]', () => { this.app.input.setLock(!this.app.input.lockMouse); this.menu(); });
    this.screen.querySelectorAll<HTMLInputElement>('input[data-vol]').forEach((el) => {
      const channel = el.dataset.vol as Channel;
      el.oninput = () => { this.app.setVolume(channel, Number(el.value) / 100); el.nextElementSibling!.textContent = `${el.value}%`; };
      // Let go of the effects slider and hear how loud that is.
      if (channel === 'fx') el.onchange = () => this.app.testSound();
    });
    this.on('[data-a=shake]', () => { this.app.view.setShaky(!this.app.view.shaky); this.menu(); });
    this.on('[data-a=ai]', () => this.ai(() => this.menu()));
    this.on('[data-a=export]', () => this.app.exportSave());
    this.on('[data-a=copyseed]', (el) => { void navigator.clipboard?.writeText(w.seed); el.textContent = 'Copied'; });
    this.on('[data-a=copylink]', (el) => { void navigator.clipboard?.writeText(link); el.textContent = 'Copied'; });
  }

  private slider(channel: Channel, name: string) {
    const v = Math.round(this.app.volume(channel) * 100);
    return `<label class="vol"><span>${name}</span><input type="range" data-vol="${channel}" min="0" max="100" step="5" value="${v}"><output>${v}%</output></label>`;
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
    const folk = w.actors.filter((a) => a.persona);
    const where = (land?: number) => (land === undefined ? '' : ` <mark>${esc(LANDS[land].station)}</mark>`);
    if (tab === 'quests') {
      const c = CHAPTERS[w.chapter - 1];
      body = c ? `<li><b>Chapter ${w.chapter}: ${esc(c.name)}</b><small>${esc(c.intro)}</small></li>` + c.steps.map((s, i) => `<li class="${i < w.step ? 'done' : i === w.step ? 'now' : 'next'}">${i < w.step ? '✓' : i === w.step ? '➤' : '·'} <b>${esc(s.title)}</b>${i === w.step ? `<small>${esc(s.hint)}</small>` : ''}</li>`).join('')
        : '<li class="good"><b>The stars are out, and the world is wide open.</b><small>There is always something further down, further out or not yet lit.</small></li>';
      const out = ideas(w, me);
      if (out.length) body += '<li class="head">Also out there</li>' + out.map((i) => `<li><b>${esc(i.title)}</b><small>${esc(i.hint)}</small></li>`).join('');
      const yours = folk.map((a) => ({ a, q: questOf(w, a, me) })).filter((x) => x.q && x.q.state !== 'offer');
      const offers = folk.filter((a) => questOf(w, a, me)?.state === 'offer');
      const taken = w.bounties.filter((b) => b.taken);
      if (taken.length) body += '<li class="head">Bounties</li>' + taken.map((b) => `<li><b>${esc(b.title)}</b>${b.kind === 'cull' || b.kind === 'shake' || b.kind === 'raid' ? ` · ${b.have}/${b.need}` : ''}<small>${b.coin} coin</small></li>`).join('');
      body += '<li class="head">Favours</li>' + yours.map(({ a, q }) => `<li><b>${esc(a.name)}</b>${where(a.land)} · ${esc(taskText(q!.part.task, q!.have))}${q!.state === 'ready' ? ' <mark class="q">ready</mark>' : ''}<small>${esc(q!.part.remind)}</small></li>`).join('');
      if (offers.length) body += `<li><small>Waiting to ask you something: ${offers.map((a) => esc(a.name) + (a.land === undefined ? '' : ` (${esc(LANDS[a.land].station)})`)).join(', ')}.</small></li>`;
      body += openQuests(w).map((q) => `<li><b>${esc(q.title)}</b>${q.need > 1 ? ` ${q.have}/${q.need}` : ''} · ${q.reward} coin<small>${esc(q.brief)}</small></li>`).join('');
    } else if (tab === 'chronicle') body = [...w.chronicle].reverse().slice(0, 80).map((e) => `<li class="${e.tone}"><b>Day ${e.day}</b> ${esc(e.text)}</li>`).join('');
    else if (tab === 'people') body = folk.sort((a, b) => Number(a.dead) - Number(b.dead) || Number(a.land !== undefined) - Number(b.land !== undefined) || Number(serves(b)) - Number(serves(a)) || Number(b.ai) - Number(a.ai)).map((a) => {
      const friends = Object.entries(a.rel).filter(([id, v]) => Math.abs(v) >= 40 && !id.startsWith('p:')).map(([id, v]) => { const o = byId(w, id); return o ? `${v > 0 ? 'friend of' : 'at odds with'} ${esc(o.name)}` : ''; }).filter(Boolean).slice(0, 3);
      return `<li class="${a.dead ? 'bad' : ''}"><b>${esc(a.name)}</b>${a.ai ? ' <mark>AI folk</mark>' : ''}${where(a.land)} · ${a.dead ? 'dead' : a.side === 'bandit' && !a.outlaw ? 'bandit' : `${a.crew ? 'at the camp · ' : ''}${signOf(a)}${esc(a.job)}${a.job ? `: ${TRADES[a.job].does}` : ''}`}
        <small>${esc(a.persona!.traits.join(', '))}${!a.dead ? ` · ${mood(a.rel[playerKey(me)] ?? 0)}${a.with ? ` · walks with ${a.with === playerKey(me) ? 'you' : esc(a.with.slice(2))}` : ''}` : ''}${friends.length ? ` · ${friends.join(', ')}` : ''}</small><small>${esc(a.persona!.backstory)}</small></li>`;
    }).join('');
    else if (tab === 'standing') body = this.standing(w, me);
    else { const to = outlook(w); body = `<li><small>What you do moves these for a few days. The mark shows where each one settles by itself.</small></li>
      <li>${meter('Food', w.village.food, to.food)}<small>Farmers, the trader, the granary and the market fill the store. Everyone eats from it. Raiders and thieves empty it.</small></li>
      <li>${meter('Safety', w.village.safety, to.safety)}<small>Guards, the smith and the village works raise it. Bandits, and whatever the story has woken, bring it down. Low safety brings raids and stops the trader.</small></li>
      <li>${meter('Morale', w.village.morale, to.morale)}<small>Follows food and safety, and a healer helps. When it sinks, people steal and desert. When it is high, newcomers arrive.</small></li>
      <li><b>${living(w).length}</b> villagers alive.</li>`; }
    return `<div class="card wide"><div class="row tabs">${(['quests', 'people', 'standing', 'chronicle', 'village'] as const).map((t) => `<button data-t="${t}" class="${t === tab ? 'on' : ''}">${t}</button>`).join('')}<button data-a="close">Close</button></div><ul>${body}</ul></div>`;
  }

  /** What people make of you, and what comes of it. */
  private standing(w: World, me: Player) {
    const about = { trust: ['Trust', 'Favours, missions, works for the village and people carried home. Everyone who sees you do good thinks better of you.'], dread: ['Dread', 'Tribute, robbery, jobs from the bandit camp and worse. Talk to anyone and Demand tribute to begin.'] } as const;
    return `<li><small>Two reputations, kept apart. Either one will carry you through the story, and you can have both. Every rank pays.</small></li>` + PATHS.map((path) => {
      const have = me[path], rank = rankOf(me, path), next = RANKS[rank], from = rank ? RANKS[rank - 1] : 0;
      return `<li class="path ${path}"><b>${about[path][0]}</b> <em>${Math.floor(have)}${next ? ` of ${next}` : ''}</em><i><b style="width:${next ? ((have - from) / (next - from)) * 100 : 100}%"></b></i><small>${about[path][1]}</small></li>`
        + LADDER[path].map((r, i) => `<li class="${i < rank ? 'done kept' : i === rank ? 'now' : 'next'}">${i < rank ? '✓' : i === rank ? '➤' : '·'} <b>${esc(r.name)}</b><small>${esc(r.text)}</small></li>`).join('');
    }).join('') + (me.wanted > 0 ? `<li class="bad"><b>Price on your head: ${priceOn(me)} coin</b><small>${me.wanted >= 3 ? 'Hunters are already on the road. If they lose, it is yours.' : 'When it is worth their while, hunters will come. If they lose, it is yours.'}</small></li>` : '') + (w.seat === playerKey(me) ? '<li class="good"><b>The chief’s old seat is yours.</b><small>Forge, trader, healer and jobs, at the bandit camp.</small></li>' : '');
  }

  /* ───────── the bag, the forge, the shop and the hearth ───────── */

  private mine(kind: Panel, html: (w: World, me: Player) => string, bind: () => void = () => this.wire()) {
    this.livePanel(kind, () => { const w = this.app.world(), me = this.app.me(); return w && me ? html(w, me) : ''; }, bind);
  }
  bag() { this.mine('bag', (w, me) => bagHtml(w, me, this.picks), () => this.trade()); }
  /** The buttons of a panel that lead to selling, buying and forging. */
  private trade() {
    this.wire();
    this.on('[data-a=sell]', () => this.sell()); this.on('[data-a=shop]', () => this.shop()); this.on('[data-a=forge]', () => this.forge());
  }
  /** Everything in the bag laid out with a price on it. Tapping a thing changes whether it goes. */
  sell() {
    this.picks.item = 0; this.picks.also = [];
    this.mine('sell', (w, me) => sellHtml(w, me, this.picks), () => {
      this.trade();
      this.on('[data-item]', (el) => {
        const me = this.app.me(), id = Number(el.dataset.item), item = me?.bag.find((i) => i.id === id); if (!me || !item) return;
        const going = ticked(me, this.picks).includes(item), asked = this.picks.also.includes(id);
        this.picks.item = id;
        this.picks.also = this.picks.also.filter((n) => n !== id);
        // What you spare from a sale stays spared next time, until you tap it again.
        if (going && !asked) this.app.command('keep', `${id}:1`);
        else if (!going) { if (item.keep) this.app.command('keep', `${id}:0`); this.picks.also.push(id); }
        this.refresh();
      });
    });
  }
  forge() { this.picks.tier = 0; this.picks.type = this.app.me()?.gear.weapon?.type ?? 'sword'; this.mine('forge', (w, me) => forgeHtml(w, me, this.picks), () => this.trade()); }
  shop() { this.mine('shop', shopHtml, () => this.trade()); }

  /** The door under the ruins. */
  below() {
    this.picks.depth = 0;
    this.mine('below', (w, me) => belowHtml(w, me, this.picks), () => { this.wire(); this.on('[data-a=down]', (el) => { this.app.resume(); this.app.command('deep', el.dataset.depth!); }); });
  }

  hearth(tab: HearthTab = this.app.world()?.choice ? 'ask' : this.hearthTab === 'ask' ? 'works' : this.hearthTab) {
    this.hearthTab = tab;
    this.mine('hearth', (w, me) => {
      const step = currentStep(w), bell = step?.k === 'bell';
      const about = asking(w, me), has = about || w.settled, tabs = `<div class="row tabs">${has ? `<button data-h="ask" class="${tab === 'ask' ? 'on' : ''}">To settle</button>` : ''}<button data-h="works" class="${tab === 'works' ? 'on' : ''}">Works</button><button data-h="board" class="${tab === 'board' ? 'on' : ''}">Bounties</button><button data-a="close">Done</button></div>`;
      const ring = bell ? (w.wave ? `<p class="warn">The long night is here: wave ${w.wave}.</p>` : '<p>When the bell rings, the dead will come for the village in waves. Build and drink first.</p><button class="big" data-a="bell">Ring the bell</button>') : '';
      if (tab === 'board') return `<div class="card">${tabs}${boardHtml(w, me)}</div>`;
      if (tab === 'ask' && about) return `<div class="card">${tabs}${ring}<h3>${esc(about.title)}</h3><p class="line">${esc(about.text)}</p><div class="ways">${about.options.map((o) => `<button data-cmd="choose" data-id="${o.id}"><b>${esc(o.label)}</b><small>${esc(o.pays)}</small></button>`).join('')}</div></div>`;
      if (tab === 'ask' && w.settled) return `<div class="card">${tabs}${ring}<h3>${esc(w.settled.title)}</h3><p class="line">${esc(w.settled.text)}</p></div>`;
      // What is still to be raised comes first.
      const works = Object.entries(WORKS).filter(([, k]) => k.from <= w.chapter).sort(([a], [b]) => Number(w.built.includes(a)) - Number(w.built.includes(b))).map(([id, k]) => {
        const done = w.built.includes(id);
        return `<div class="craft"><p><b>${esc(k.name)}</b>${done ? ' <mark class="q">built</mark>' : ''}<br><small>${esc(k.text)}${done ? '' : `<br>${esc(costText(k.cost, me.mats))}`}</small></p>${done ? '' : `<button data-cmd="build" data-id="${id}" ${canPay(me, k.cost) ? '' : 'disabled'}>Build</button>`}</div>`;
      }).join('');
      return `<div class="card">${tabs}${ring}
        <div class="craft"><p><b>Healing draught</b> · you have ${me.potions}/${maxPotions(w)}<br><small>${esc(costText(POTION_COST, me.mats))}</small></p><button data-cmd="brew" ${me.potions < maxPotions(w) && canPay(me, POTION_COST) ? '' : 'disabled'}>Brew</button></div>
        ${works}<p class="bagline">${bagLine(me.mats) || 'Your bag is empty.'}</p></div>`;
    }, () => {
      this.wire();
      this.on('[data-h]', (el) => this.hearth(el.dataset.h as HearthTab));
      this.on('[data-a=bell]', () => { this.app.command('bell'); this.app.resume(); });
    });
  }
  /** The board at a waystation. */
  board() { this.mine('hearth', (w, me) => `<div class="card"><div class="row head"><h2>${atCamp(w, me) ? 'Jobs at the camp' : 'Bounty board'}</h2><button data-a="close">Done</button></div>${boardHtml(w, me)}</div>`); }

  /* ───────── the map ───────── */

  map() {
    const me = this.app.me(); if (!me) return;
    this.stone = '';
    this.mine('map', (w, p) => {
      const free = canTravel(w, p), open = passesOpen(w), stones = waystones(makeMap(w.seed)).filter((s) => open || !LANDS.some((l) => l.far && l.key === s.key));
      const list = stones.map((s) => w.ways.includes(s.key)
        ? `<button data-stone="${s.key}" class="${this.stone === s.key ? 'on' : ''}">✦ ${esc(s.name)} ${servicesAt(w, landOf(s.key)).map((j) => signSvg(TRADES[j].sign!)).join('')}</button>`
        : `<button disabled>✧ ${esc(s.name)}</button>`).join('');
      const to = stones.find((s) => s.key === this.stone && w.ways.includes(s.key));
      return `<div class="card map"><div class="row head"><h2>The world</h2><button data-a="close">Close</button></div>
        <div class="mapwrap"><canvas width="900" height="900"></canvas>
          <div class="side">${open ? `<button data-a="closer">${this.closeUp ? 'See the whole world' : 'See what is near'}</button>` : ''}<p class="hint">Waystones. Walk up to one to wake it, then travel there from anywhere.</p><div class="stones">${list}</div>
            ${to ? `<button data-a="travel" class="go" ${free ? '' : 'disabled'}>${free ? `Travel to ${esc(to.name)}` : minding(w, p) ? 'Not while somebody is following you' : 'Not while you are under attack'}</button>` : ''}
            <p class="hint key"><i style="background:#f6bf26"></i>next step <i style="background:#4fe0ff"></i>favour <i style="background:#ff8a3a"></i>bounty <i style="background:#ff4a3a"></i>boss ${open ? '<i style="background:#ffe27a"></i>lamp ' : ''}<i style="background:#e070e0"></i>your pack</p>
            <p class="hint">${SERVICES.map((j) => `${signSvg(TRADES[j].sign!)}${TRADES[j].name}: ${TRADES[j].does}`).join('<br>')}</p></div></div></div>`;
    }, () => {
      this.on('[data-a=close]', () => this.app.resume());
      this.on('[data-a=closer]', () => { this.closeUp = !this.closeUp; this.refresh(); this.paint(); });
      this.on('[data-stone]', (el) => { this.stone = el.dataset.stone!; this.refresh(); });
      this.on('[data-a=travel]', () => { const to = this.stone; this.app.resume(); this.app.command('travel', to); });
      const canvas = this.screen.querySelector<HTMLCanvasElement>('canvas')!;
      canvas.onclick = (e) => {
        const w = this.app.world(), p = this.app.me(); if (!w || !p) return;
        // The picture is square and sits in the middle of its frame, whatever shape that is.
        const r = canvas.getBoundingClientRect(), side = Math.min(r.width, r.height), part = (at: number, from: number, all: number) => (at - from - (all - side) / 2) / side;
        const key = stoneAt(w.seed, part(e.clientX, r.left, r.width), part(e.clientY, r.top, r.height), lensFor(w, p, this.closeUp));
        if (key && w.ways.includes(key)) { this.stone = key; this.refresh(); this.paint(); }
      };
      this.paint();
    });
  }
  private paint() {
    const w = this.app.world(), me = this.app.me(), canvas = this.screen.querySelector<HTMLCanvasElement>('.card.map canvas');
    if (w && me && canvas) drawWorld(canvas, w, me, this.stone, this.closeUp);
  }

  /* ───────── levelling ───────── */

  perk() {
    const me = this.app.me(); if (!me?.offer.length) return;
    const offer = [...me.offer];
    this.panel('perk', `<div class="card"><h2>${PERKS[offer[0]].build ? 'Choose how you fight' : `Level ${me.level}: choose a perk`}</h2>${PERKS[offer[0]].build ? '<p class="hint">One of these comes every eight levels, and each changes how a fight goes.</p>' : ''}<div class="perks">${offer.map((id, i) => `<button data-perk="${id}"><kbd>${i + 1}</kbd><b>${esc(PERKS[id].name)}</b><span>${esc(PERKS[id].text)}</span></button>`).join('')}</div><button data-a="later">Later</button></div>`);
    this.on('[data-perk]', (el) => { this.app.command('perk', el.dataset.perk!); this.app.resume(); });
    this.on('[data-a=later]', () => { this.later = me.level; this.app.resume(); });
  }
  /** Number keys pick a perk. Returns false if there was no perk to pick. */
  key(n: number) { if (this.open !== 'perk') return false; this.screen.querySelectorAll<HTMLElement>('[data-perk]')[n]?.click(); return true; }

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
    const sells = '<button data-a="sell" class="on">Sell gear</button>';
    const shop = a.job === 'smith' ? `<button data-a="forge" class="on">Open the forge</button>${sells}` : a.job === 'trader' ? `${sells}<button data-a="shop" class="on">Buy</button>` : a.job === 'healer' ? `<button data-a="brew" class="on" ${me.potions < maxPotions(w) && canPay(me, POTION_COST) ? '' : 'disabled'}>Brew a draught (${costText(POTION_COST)})</button>` : '';
    const no = notComing(w, me, a);
    const why = notPaying(w, a), robs = a.side !== 'village' || (a.with && !a.part) ? '' : `<button data-a="demand" class="danger" ${why ? 'disabled' : ''}>Demand tribute (${why ? esc(why.toLowerCase()) : `about ${tributeOf(me, a)} coin`})</button>`;
    const along = a.land !== undefined || a.part ? '' : a.with === playerKey(me) ? '<button data-a="part">Part ways</button>' : `<button data-a="join" ${no ? 'disabled' : 'class="on"'}>Walk with me${no ? ` (${esc(no.toLowerCase())})` : `: ${GIFTS[a.job!].does}`}</button>`;
    this.panel('talk', `<div class="card talk">
      <h3>${esc(a.name)} <small>${signOf(a)}${esc(a.job)}${a.land === undefined ? '' : ` of ${esc(LANDS[a.land].station)}`} · ${esc(a.persona!.traits.join(', '))} · ${mood(a.rel[playerKey(me)] ?? 0)}</small></h3>
      <p class="line">${esc(text)}</p>${quest}
      ${free ? '<form><input name="say" maxlength="200" placeholder="Say anything…" autocomplete="off"><button>Say</button></form>' : ''}
      <div class="row small">${shop}<button data-a="more">Chat</button>${along}${robs}${a.land === undefined ? '<button data-a="provoke" class="danger">Draw steel</button>' : ''}<button data-a="bye">Leave</button></div></div>`, 'bottom');
    const answer = (words: string) => { this.screen.querySelector('.quest')?.remove(); this.screen.querySelector<HTMLElement>('.line')!.textContent = words; };
    this.on('[data-a=more]', () => { const n = (this.turns.get(id) ?? 0) + 1; this.turns.set(id, n); this.talk(id, this.app.chat(id, n)); });
    this.on('[data-a=bye]', () => this.app.resume());
    this.on('[data-a=accept]', () => { this.app.command('accept', id); answer(q!.part.remind); });
    this.on('[data-a=hand]', () => { this.app.command('hand', id); answer(q!.part.thanks); });
    this.on('[data-a=forge]', () => this.forge());
    this.on('[data-a=shop]', () => this.shop());
    this.on('[data-a=sell]', () => this.sell());
    this.on('[data-a=brew]', () => { this.app.command('brew'); this.talk(id, 'There. Do not drink it all at once.'); });
    this.on('[data-a=demand]', () => { this.app.command('demand', id); this.app.resume(); });
    this.on('[data-a=join]', () => { this.app.command('join', id); this.app.resume(); });
    this.on('[data-a=part]', () => { this.app.command('part', id); this.app.resume(); });
    this.on('[data-a=provoke]', () => this.ask(`Attack ${a.name}?`, a.side === 'village' ? 'The guards will come, and the dead stay dead. What they own is yours, and so is the name you get for it.' : 'The whole crew will take it personally, at least until morning.', 'Draw steel', 'menu', () => { this.app.command('provoke', id); this.app.resume(); }, () => this.talk(id)));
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

  /* ───────── every frame ───────── */

  private set(k: string, html: string) { if (this.cache[k] !== html) { this.cache[k] = html; this.q[k].innerHTML = html; } }

  update(w: World, dt: number) {
    this.hush -= dt;
    const me = this.app.me(); if (!me) return;
    this.q.hp.style.width = `${(me.hp / me.max) * 100}%`;
    this.q.shield.style.width = `${Math.min(100, (Math.max(0, me.shield) / me.max) * 100)}%`;
    this.set('hpText', `${Math.ceil(me.hp)} / ${me.max}`);
    this.q.xp.style.width = `${(me.xp / xpNeeded(me.level)) * 100}%`;
    this.q.edge.style.width = `${me.edge}%`;
    this.q.edge.parentElement!.classList.toggle('full', me.edge >= 100); this.q.hitBtn.classList.toggle('art', me.edge >= 100); this.q.hitBtn.classList.toggle('sure', me.riposteT > 0);
    this.set('purse', `Level ${me.level} · ${me.coin} coin · ${me.potions} draught${me.potions === 1 ? '' : 's'}${me.weakT > 0 ? ' · <em>weakened</em>' : ''}`);
    const u = useTarget(w, me);
    this.set('useBtn', u ? (u.kind === 'talk' ? 'Talk' : u.kind === 'revive' ? 'Revive' : u.kind === 'forge' ? 'Forge' : u.kind === 'hearth' ? 'Build' : u.kind === 'board' ? 'Board' : u.kind === 'chest' ? 'Open' : u.kind === 'lamp' ? 'Light' : u.kind === 'door' ? 'Below' : 'Take') : 'Use');
    this.q.useBtn.classList.toggle('ready', !!u);
    this.set('drinkBtn', `Drink ${me.potions}`);
    this.q.drinkBtn.classList.toggle('ready', me.potions > 0 && me.hp < me.max * 0.5);
    const hurt = me.potions > 0 && me.hp < me.max * 0.4 && this.app.input.device !== 'touch';
    const rescue = me.downT > 0 ? rescuer(w, me) : undefined;
    this.set('prompt', this.open ? '' : me.downT > 0 ? (rescue ? `Down! ${esc(rescue.name)} is coming for you.` : w.players.length > 1 ? `Down! A friend has ${Math.ceil(me.downT)}s to reach you.` : 'You fall…') : u && this.app.input.device !== 'touch' ? `<kbd>E</kbd> ${esc(u.label)}` : hurt ? '<kbd>Q</kbd> Drink a draught' : '');
    this.mateBar(w, me);
    this.skillBar(me);
    const foe = this.targetFrame(w, me);
    this.labelsFor(w, me, foe);
    this.bossBar(w, me);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.q.banner.hidden = true;
    this.q.levelup.hidden = !me.offer.length || !!this.open;
    // Ask when it is safe to, once. After "Later" it waits for the button.
    if (me.offer.length && !this.open && this.later !== me.level && me.downT <= 0 && this.hush <= 0 && !engaged(w, me) && !w.actors.some((a) => hostileToPlayer(a, me) && Math.hypot(a.x - me.x, a.z - me.z) < 16)) this.perk();
    if ((this.slow -= dt) > 0) return;
    const busy = me.downT > 0 || w.actors.some((a) => hostileToPlayer(a, me) && Math.hypot(a.x - me.x, a.z - me.z) < 16);
    this.tellNews(0.15, busy || this.hush > 0 || engaged(w, me));
    const farm = makeMap(w.seed).places.farm;
    this.q.goHome.hidden = !!this.open || !openQuests(w).some((q) => q.kind === 'defend') || Math.hypot(farm.x - me.x, farm.z - me.z) < 70 || !canTravel(w, me);
    this.slow = 0.15;
    this.refresh();
    const low = (v: number) => (v < 25 ? ' class="low"' : '');
    this.set('ledger', `<span${low(w.village.food)}>Food ${Math.round(w.village.food)}</span><span${low(w.village.safety)}>Safety ${Math.round(w.village.safety)}</span><span${low(w.village.morale)}>Morale ${Math.round(w.village.morale)}</span>`);
    this.set('clock', `Day ${Math.floor(w.time) + 1} · ${part(hour(w))}`);
    this.set('jobs', this.tracker(w, me));
    // With so many sorts of thing to carry, show the ones that matter here. The bag has them all.
    const step = currentStep(w), land = landAt(makeMap(w.seed), me.x, me.z)?.land;
    const cost = step?.k === 'work' ? WORKS[step.id].cost : step?.k === 'weapon' || step?.k === 'armour' ? forgeCost(step.k, step.tier) : {};
    this.set('bagline', bagLine(me.mats, new Set<Res>([...(land?.nodes ?? VALLEY_RES), ...(Object.keys(cost) as Res[])])));
    drawMini(this.q.map as HTMLCanvasElement, w, me);
    if (this.open === 'map') this.paint();
  }

  /** Whoever walks with you, and how they are holding up. */
  private mateBar(w: World, me: Player) {
    const a = companionOf(w, me);
    this.q.mate.hidden = !a;
    if (!a) return;
    const [bar, text] = this.q.mate.firstElementChild!.children as unknown as HTMLElement[], down = !!a.downT;
    this.q.mate.classList.toggle('down', down);
    bar.style.width = `${(down ? a.downT! / 12 : a.hp / a.max) * 100}%`;
    const say = down ? `${a.name} is down! ${Math.ceil(a.downT!)}s` : `${a.name} the ${a.job}`;
    if (text.textContent !== say) text.textContent = say;
  }

  private skillBar(me: Player) {
    SKILLS.forEach((s, i) => {
      const locked = me.level < s.level, wait = Math.ceil(me.cds[i] ?? 0), text = locked ? `Lv ${s.level}` : wait > 0 ? `${wait}s` : s.short;
      const chip = this.q.skills.children[i] as HTMLElement, pad = this.q['s' + i];
      // Of the ones you have yet to learn, show only the next.
      const hide = locked && i > 0 && me.level < SKILLS[i - 1].level;
      for (const el of [chip, pad]) { if (el.hidden !== hide) el.hidden = hide; el.classList.toggle('locked', locked); el.classList.toggle('ready', !locked && wait <= 0); }
      const label = chip.lastElementChild!;
      if (label.textContent !== text) label.textContent = text;
      this.set('s' + i, text);
    });
  }

  /** Who your next blow is for, what they belong to and how many of them there are. */
  private targetFrame(w: World, me: Player): string {
    const a = this.open ? undefined : markOf(w, me);
    this.q.target.hidden = !a || isBoss(a.kind);
    if (!a) return '';
    if (isBoss(a.kind)) return a.id;
    const foe = FOES[a.kind], mates = a.pack !== undefined ? w.actors.filter((o) => o.pack === a.pack && !o.dead).length : a.raid ? w.actors.filter((o) => o.raid && !o.dead).length : 1;
    const [name, sub, bar] = this.q.target.children as unknown as HTMLElement[];
    if (name.textContent !== a.name) name.textContent = a.name;
    const group = a.kind === 'villager' ? (a.side === 'bandit' ? 'Bandit crew' : 'Villager') : a.raid ? 'Raiding party' : foe.group;
    const level = a.lvl ?? foe.level, text = `Level ${level}${a.elite ? ' · elite' : ''}${a.bounty !== undefined ? ' · bounty' : ''} · ${group}${mates > 1 ? ` · ${mates} of them` : ''}`;
    if (sub.textContent !== text) sub.textContent = text;
    this.q.target.classList.toggle('deadly', level > me.level + 3);
    (bar.firstElementChild as HTMLElement).style.width = `${(Math.max(0, a.hp) / a.max) * 100}%`;
    return a.id;
  }

  /** What to do now: the story step first, then anything urgent or ready, then what you have taken on. */
  private tracker(w: World, me: Player) {
    const step = currentStep(w), out: string[] = [];
    if (step) {
      const cost = step.k === 'work' ? WORKS[step.id].cost : step.k === 'weapon' || step.k === 'armour' ? forgeCost(step.k, step.tier) : null;
      const ready = cost && canPay(me, cost);
      const hint = w.wave ? `Wave ${w.wave}. Defend the hearth.` : ready ? (step.k === 'work' ? 'You have what you need. Use the hearth.' : 'You have what you need. Use a forge.') : step.hint;
      const count = step.k === 'slay' || step.k === 'deep' ? [w.tally, step.n] : step.k === 'lamps' ? [lampsLit(w, step.land), step.n] : step.k === 'favours' ? [Math.floor(favoursDone(w)), step.n] : step.k === 'help' ? [Math.floor(favoursDone(w, step.land)), step.n] : null;
      // Who to see, shown on phones too, where the longer hints are tucked away.
      const lead = stepNote(w, me);
      out.push(`<div class="main"><small>Chapter ${w.chapter} · ${esc(CHAPTERS[w.chapter - 1].name)}</small><b>${esc(step.title)}${count ? ` ${Math.min(count[0], count[1])}/${count[1]}` : ''}</b>${cost && !ready ? `<em>${esc(costText(cost, me.mats))}</em>` : ''}${lead ? `<em>${esc(lead)}</em>` : `<span>${esc(hint)}</span>`}</div>`);
    } else {
      // The story has said its piece. There is still always a next thing.
      const [first, second] = ideas(w, me);
      out.push(`<div class="main"><small>The world goes on</small><b>${esc(first.title)}</b><span>${esc(first.hint)}</span></div>`);
      if (second) out.push(`<div><b>${esc(second.title)}</b></div>`);
    }
    if (w.deep.now) out.unshift(`<div class="urgent"><b>Depth ${w.deep.now} · wave ${Math.max(1, w.deep.wave)} of ${WAVES}</b>${w.deep.twist === 'none' ? '' : `<br>${esc(TWIST_TEXT[w.deep.twist].split(':')[0])}`}${Math.hypot(me.x - doorSpot(w).x, me.z - doorSpot(w).z) > 26 ? '<br>Get back to the door, or it shuts.' : ''}</div>`);
    for (const b of w.bounties.filter((x) => x.taken).slice(0, 2)) out.push(`<div class="bounty"><b>${esc(b.title)}</b>${b.kind === 'cull' || b.kind === 'shake' || b.kind === 'raid' ? ` ${b.have}/${b.need}` : b.kind === 'gather' ? ` ${Math.min(b.need, me.mats[b.res!])}/${b.need}${me.mats[b.res!] >= b.need ? ' · hand in at any board' : ''}` : ''}</div>`);
    const raid = openQuests(w).find((q) => q.kind === 'defend');
    if (raid) out.push(`<div class="urgent"><b>${esc(raid.title)} ${w.coming ? 'at dark' : `${raid.have}/${raid.need}`}</b></div>`);
    if (w.choice) { const about = asking(w, me); if (about) out.push(`<div class="asks"><b>The village asks</b> ${esc(about.title)} · at the hearth</div>`); }
    const mine = w.actors.map((a) => ({ a, q: questOf(w, a, me) })).filter((x) => x.q && x.q.state !== 'offer');
    mine.sort((x, y) => Number(y.q!.state === 'ready') - Number(x.q!.state === 'ready'));
    for (const { a, q } of mine.slice(0, 2)) out.push(`<div><b>${esc(a.name)}</b> ${esc(q!.state === 'ready' ? 'Ready: go and see them' : taskText(q!.part.task, q!.have))}</div>`);
    const extra = openQuests(w).find((q) => q.kind !== 'defend');
    if (extra && out.length < 4) out.push(`<div><b>${esc(extra.title)}${extra.need > 1 ? ` ${extra.have}/${extra.need}` : ''}</b></div>`);
    return out.join('');
  }

  /** Old things already announced. */
  private met = new Set<string>();
  private bossBar(w: World, me: Player) {
    const a = w.actors.find((o) => isBoss(o.kind) && !o.dead && Math.hypot(o.x - me.x, o.z - me.z) < 30);
    this.q.boss.hidden = !a;
    if (!a) return;
    if (!this.met.has(a.id) && !this.open && Math.hypot(a.x - me.x, a.z - me.z) < 22) { this.met.add(a.id); this.banner(a.name, ENTRANCES[a.kind as BossKind], 3.6); this.q.banner.classList.add('foe'); }
    const [name, bar] = this.q.boss.children as unknown as HTMLElement[];
    const title = `${a.name} · level ${a.lvl ?? FOES[a.kind].level}`;
    if (name.textContent !== title) name.textContent = title;
    (bar.firstElementChild as HTMLElement).style.width = `${(Math.max(0, a.hp) / a.max) * 100}%`;
  }

  /** Names and speech over heads. */
  private labelsFor(w: World, me: Player, target: string) {
    const seen = new Set<string>();
    const put = (id: string, x: number, y: number, z: number, name: string, said: string, cls: string, hp: number, badge = '', role = '') => {
      const s = this.app.view.screen(x, y, z); if (!s) return;
      let n = this.labels.get(id);
      if (!n) { n = document.createElement('div'); n.innerHTML = '<u></u><q></q><span></span><em></em><i><b></b></i>'; this.q.labels.append(n); this.labels.set(id, n); }
      seen.add(id);
      n.className = 'tag ' + cls;
      n.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px) translate(-50%, -100%)`;
      const [mark, q, span, job, bar] = n.children as unknown as HTMLElement[];
      if (mark.textContent !== badge) mark.textContent = badge; mark.hidden = !badge;
      if (q.textContent !== said) q.textContent = said; q.hidden = !said;
      if (span.textContent !== name) span.textContent = name;
      if (job.dataset.is !== role) { job.dataset.is = role; job.innerHTML = role; } job.hidden = !role;
      bar.hidden = hp >= 1; (bar.firstElementChild as HTMLElement).style.width = `${hp * 100}%`;
    };
    for (const a of w.actors) {
      if (a.dead || isBoss(a.kind)) continue;
      const d = Math.hypot(a.x - me.x, a.z - me.z);
      if (d > 36) continue;
      const q = a.persona ? questOf(w, a, me) : null, badge = q?.state === 'offer' ? '!' : q?.state === 'ready' ? '?' : '';
      const foe = hostileToPlayer(a, me), marked = a.id === target, trade = foe ? null : tradeOf(a);
      if (d > 28 && !badge && !trade?.sign) continue;
      // Those who do something for you hang out a sign, readable from across the village. The rest say what they are up close.
      const role = a.with ? '' : trade?.sign ? `<mark>${signSvg(trade.sign)}${trade.name}</mark>` : trade && d < 14 ? trade.name : '';
      const tall = TALL[a.kind] ?? 2.45;
      put(a.id, a.x, tall * (a.elite || a.bounty !== undefined ? 1.3 : 1), a.z, marked || a.bounty !== undefined || (d < 14 && a.persona) ? a.name : '', a.downT ? `Help! ${Math.ceil(a.downT)}` : d < 16 ? a.say : '', (foe ? 'foe' : a.with ? 'friend' : a.ai ? 'ai' : '') + (marked ? ' marked' : ''), foe || a.hp < a.max ? Math.max(0, a.hp) / a.max : 1, marked ? '▼' : badge, role);
    }
    if (w.choice && Math.hypot(me.x, me.z) < 34) put('asks', 0, 3.4, 0, 'The village asks', '', 'ai', 1, '!');
    for (const p of w.players) if (p.slot !== me.slot) put('p' + p.slot, p.x, 2.5, p.z, p.name, p.downT > 0 ? 'Help!' : '', 'friend', p.hp / p.max);
    for (const [id, n] of this.labels) if (!seen.has(id)) { n.remove(); this.labels.delete(id); }
  }
}
