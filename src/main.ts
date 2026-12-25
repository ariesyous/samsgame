import { dress, loadShipped, pack } from './ai/library';
import { direct, planDay, talk } from './ai/mind';
import { finishSignIn, setPrefs, setRemember, signedIn, signIn, signOut } from './ai/openrouter';
import { Sound } from './audio/audio';
import { Input } from './input/input';
import { cleanCode, Room, type Trouble, Visit } from './net/peer';
import { Guest, Host } from './net/coop';
import { View } from './render/view';
import { cleanSeed, newSeed } from './sim/gen';
import { command, smalltalk } from './sim/orders';
import { CHAPTERS } from './sim/rpg';
import { loadWorld, parse, serialize, storeWorld } from './sim/save';
import { Btn, byId, type Ev, hour, TICK, type World } from './sim/types';
import { atPeace } from './sim/paths';
import { addPlayer, createWorld, hostileToPlayer, removePlayer, step, useTarget } from './sim/world';
import { type App, Hud } from './ui/hud';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const quality = localStorage.getItem('ew.quality');
const high = quality ? quality === 'high' : !matchMedia('(pointer: coarse)').matches;

const view = new View(canvas, high), input = new Input(canvas), sound = new Sound();
/** The world behind the title screen. */
const backdrop = createWorld(newSeed());
let world: World | null = null, saved: World | null = null;
let playing = false, bank = 0, last = performance.now(), saveT = 0;
/** Co-op. `host` and `room` when friends visit us, `guest` and `visit` when we visit them. */
let host: Host | null = null, room: Room | null = null, roomCode = '';
let guest: Guest | null = null, visit: Visit | null = null;
let replyToMe: ((text: string) => void) | null = null;

const me = () => world?.players.find((p) => p.slot === (guest ? guest.slot : 0));
const name = () => localStorage.getItem('ew.name') || 'Wanderer';

const app: App = {
  input, view, me, name,
  world: () => world,
  setName: (v) => localStorage.setItem('ew.name', v.trim().slice(0, 14) || 'Wanderer'),
  resume() { hud.close(); input.clear(); input.playing = true; input.capture(); },
  quit() {
    void keep().then(() => { hangUp(); title(); });
  },
  newWorld(typed) {
    const w = createWorld(cleanSeed(typed) || newSeed());
    dress(w);
    addPlayer(w, 0, name());
    enter(w);
    hud.intro(w);
  },
  continueWorld() {
    if (!saved) return;
    const w = saved;
    // Friends from last time are not here yet.
    for (const p of [...w.players]) if (p.slot !== 0) removePlayer(w, p.slot);
    if (!w.players.length) addPlayer(w, 0, name());
    enter(w);
  },
  importSave(text) {
    const w = parse(text);
    if (!w) return title('That file is not an Emberwick save.');
    saved = w; void storeWorld(w); title();
  },
  join(typed) {
    const code = cleanCode(typed);
    if (code.length !== 5) return title('Room codes are five characters.');
    sound.unlock(); hangUp(); hud.wait('Looking for your friend…');
    visit = new Visit({
      open: (wire) => {
        const g = (guest = new Guest(wire, __BUILD__, name()));
        g.onStart = () => enter(g.world!);
        g.onRefused = (why) => lost(why as Trouble);
        g.onReply = (_, text) => { replyToMe?.(text); replyToMe = null; };
      },
      text: (t) => guest?.hear(t),
      closed: lost,
    });
    void visit.join(code);
  },
  invite() {
    if (!world || host) return;
    const h = (host = new Host(world, __BUILD__));
    h.onParty = (t) => hud.toast(t);
    h.onTalk = (p, id, text, reply) => {
      if (!byId(world!, id)?.ai) return;
      void talk(world!, p, id, text).then((r) => reply(r?.reply ?? 'They only shrug.'));
    };
    room = new Room({
      code: (c) => { roomCode = c; if (hud.open === 'menu') hud.menu(); },
      join: (id, wire) => wires.set(id, wire),
      text: (id, t) => h.hear(id, wires.get(id)!, t),
      leave: (id) => { wires.delete(id); h.leave(id); },
      trouble: () => { hud.toast('Could not open a room. Try another network.', 'bad'); closeRoom(); if (hud.open === 'menu') hud.menu(); },
    }, 3);
    void room.open();
  },
  room: () => ({ code: roomCode, friends: host?.count ?? 0, guest: !!guest }),
  command(c, id = '') {
    if (guest) return guest.command(c, id);
    const p = me(); if (!world || !p) return;
    command(world, p, { c, id });
    // Alone, a panel stops the clock, so say what happened now.
    if (paused()) { report(world.events); world.events = []; }
  },
  chat(id, turn) { const p = me(); return world && p ? smalltalk(world, p, id, turn, pack().lines.slice(-20)) : ''; },
  canSay: (id) => !!world && !!byId(world, id)?.ai && (!!guest || signedIn()),
  say(id, text) {
    if (guest) return new Promise((done) => { replyToMe = done; guest!.talk(id, text); setTimeout(() => { if (replyToMe === done) { replyToMe = null; done(null); } }, 30000); });
    const p = me();
    return world && p ? talk(world, p, id, text).then((r) => r?.reply ?? null) : Promise.resolve(null);
  },
  signIn() { void keep().then(signIn); },
  signOut, signedIn,
  setModel: (model) => setPrefs({ model }),
  setCap: (cap) => setPrefs({ cap }),
  setRemember,
  exportSave() { if (world) download(`emberwick-${world.seed}-day${Math.floor(world.time) + 1}.json`, serialize(world)); },
  exportPack() { download('pack.json', JSON.stringify(pack(), null, 2)); },
  setQuality(h) { localStorage.setItem('ew.quality', h ? 'high' : 'low'); void keep().then(() => location.reload()); },
  volume: (channel) => sound.volume(channel),
  setVolume: (channel, v) => sound.setVolume(channel, v),
  testSound: () => { sound.play('coin'); },
};
const hud = new Hud(app);
const wires = new Map<number, { send(t: string): void }>();

function download(file: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = file; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Save our own world. A visitor's copy belongs to the host. */
async function keep() { if (world && !guest && playing) { saved = world; await storeWorld(world); } }

function enter(w: World) {
  sound.unlock(); world = w; view.me = guest ? guest.slot : 0;
  playing = true; bank = 0; saveT = 0; asked = -1;
  view.reset(); hud.reset(); hud.close(); hud.show(true); input.clear(); input.playing = true;
  const p = me(); if (p) view.cam.snap(p);
  if (input.device === 'touch') document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  input.capture();
  hud.toast(`Day ${Math.floor(w.time) + 1} in Emberwick`);
  // A hero from before the world grew is told what is new, once.
  if ((w.grew || w.stirred) && !guest) { const grew = !!w.grew; delete w.grew; delete w.stirred; if (grew) hud.news(w, () => hud.stirred()); else hud.stirred(); }
  void keep();
}

function title(note = '') {
  playing = false; world = null; input.playing = false; input.free(); view.reset(); view.me = -1;
  hud.title(saved, newSeed(), note);
}

function closeRoom() { room?.close(); room = null; host = null; roomCode = ''; wires.clear(); }
function hangUp() { closeRoom(); visit?.close(); visit = null; guest = null; replyToMe = null; }
const TROUBLE: Record<Trouble, string> = {
  nobody: 'Nobody is waiting in that room. Check the code, and that your friend still has the game open.',
  blocked: 'Could not connect. Some school, office and phone networks block this.',
  lost: 'The connection to your friend dropped.', old: 'You have different versions of the game. Both refresh the page and try again.', full: 'That room is full.',
};
function lost(why: Trouble) { hangUp(); title(TROUBLE[why]); }

/* ───────── the AI, once a day ───────── */

let asked = -1;
/** As evening falls, ask what tomorrow holds. The answers wait for dawn. */
function think(w: World) {
  const today = Math.floor(w.time);
  if (asked === today || hour(w) < 0.55 || hour(w) > 0.95 || !signedIn()) return;
  asked = today;
  void planDay(w);
  void direct(w);
}

/* ───────── the loop ───────── */

function report(list: Ev[]) {
  if (!list.length || !world) return;
  const p = me(); if (!p) return;
  view.events(list); sound.events(list, p, world); hud.floats(list, p.slot);
  for (const e of list) {
    const mine = e.slot === undefined || e.slot === p.slot;
    if (e.k === 'quest') { if (mine) hud.toast(e.slot === undefined ? `New mission: ${e.text}` : e.text!); }
    else if (e.k === 'level') { if (mine) hud.banner(e.text!); }
    else if (e.k === 'die' && e.n) hud.hush = 4;
    else if (e.k === 'goal') { hud.banner(e.text!); if (!guest) void keep(); }
    else if (e.k === 'chapter') { const c = CHAPTERS[world.chapter - 1]; hud.banner(e.text!, c?.intro, 9); if (!guest) void keep(); }
    else if (e.k === 'boss') hud.toast(e.text!, 'bad');
    else if (e.k === 'craft') { if (mine) hud.toast(e.text!, 'good'); }
    // There is no ending: the last chapter closes and the world carries on.
    else if (e.k === 'won') { hud.banner(e.text!, 'And the door under the ruins is still open. Nobody has found the bottom of the stairs.', 10); if (!guest) void keep(); }
    else if (e.k === 'loot') { if (mine) hud.toast(`Found: ${e.text}`, `loot r${e.n}`); }
    else if (e.k === 'way') { hud.banner(e.text!, 'Travel here from the map (M).'); if (!guest) void keep(); }
    else if (e.k === 'lamp') { hud.toast(e.text!, 'good'); if (!guest) void keep(); }
    else if (e.k === 'deep') hud.banner(e.text!);
    else if (e.k === 'travel') { if (mine) { view.cam.snap(p); hud.toast(`You travel to ${e.text}`); } }
    else if (e.k === 'done') hud.toast(e.text!, 'good');
    else if (e.k === 'fail') hud.toast(e.text!, 'bad');
    else if (e.k === 'raid') hud.toast(e.text!, 'bad');
    else if (e.k === 'dawn') {
      if (!guest) { dress(world); void keep(); }
      hud.morning(e.text!, list.filter((x) => x.id === 'dues' && x.slot === p.slot).map((x) => x.text!));
    } else if (e.id === 'dues') { /* told over breakfast */
    } else if ((e.k === 'toast' || e.k === 'coin') && mine && e.text) hud.toast(e.text);
    else if (e.k === 'rank' && mine) { const [name, text] = e.text!.split('|'); hud.banner(name, text, 6); }
    else if (e.k === 'down' && (e.id || !mine)) hud.toast(e.text!, 'bad');
    else if (e.k === 'revive') hud.toast(e.text!, 'good');
    if (e.k === 'hurt' && e.slot === p.slot && input.device === 'touch' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(40);
  }
}

/** Panels stop the world when you are alone in it. With friends, it goes on. */
const paused = () => !!hud.open && !guest && !host?.count;

function advance(dt: number) {
  if (!world || !playing) return;
  if (paused()) { bank = 0; return; }
  bank = Math.min(bank + dt, 0.25);
  while (bank >= TICK) {
    bank -= TICK;
    const f = hud.open ? { mx: 0, mz: 0, buttons: 0 } : input.sample(view.cam.yaw);
    if (guest) { guest.tick(f); world = guest.world!; report(guest.drain()); continue; }
    if (host) host.tick(f); else step(world, { 0: f });
    report(world.events); world.events = [];
    think(world);
  }
  if ((saveT += dt) > 20) { saveT = 0; void keep(); }
}

input.onMenu = () => { if (!playing) return; if (!hud.open) hud.menu(); else app.resume(); };
// Esc closes a panel or opens the menu. Leaving the window only pauses, and keeps what was open.
input.onLetGo = () => { if (!playing) return; if (!hud.open) hud.menu(); else if (document.hasFocus()) app.resume(); };
input.onJournal = () => { if (!playing) return; if (hud.open === 'journal') app.resume(); else if (!hud.open) hud.journal(); };
input.onNumber = (n) => hud.key(n);
input.onMap = () => { if (!playing) return; if (hud.open === 'map') app.resume(); else if (!hud.open || hud.open === 'menu' || hud.open === 'bag' || hud.open === 'journal') hud.map(); };
input.onBag = () => { if (!playing) return; if (hud.open === 'bag') app.resume(); else if (!hud.open || hud.open === 'menu' || hud.open === 'map' || hud.open === 'journal') hud.bag(); };
/** Mark whichever foe was clicked or tapped, so your blows go to it. */
input.onTap = (x, y) => {
  const p = me();
  if (!playing || hud.open || !world || !p) return;
  let best = '', bd = input.device === 'touch' ? 60 : 44;
  for (const a of world.actors) {
    if (!hostileToPlayer(a, p) && !atPeace(a, p)) continue;
    const s = view.screen(a.x, 1.1, a.z); if (!s) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) { bd = d; best = a.id; }
  }
  if (best) app.command('focus', best);
};
input.onZoom = (d) => { if (playing && !hud.open) view.cam.zoom(d); };
input.onUse = () => {
  const p = me();
  if (!playing || hud.open || !world || !p) return;
  const u = useTarget(world, p);
  if (u?.kind === 'talk' || u?.kind === 'forge' || u?.kind === 'hearth' || u?.kind === 'board' || u?.kind === 'door') {
    input.release(Btn.Use);
    if (u.kind === 'talk') hud.talk(u.id); else if (u.kind === 'forge') hud.forge(); else if (u.kind === 'board') hud.board(); else if (u.kind === 'door') hud.below(); else hud.hearth();
  }
};

view.engine.runRenderLoop(() => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  input.poll();
  const turn = input.look(dt);
  if (playing && !hud.open) view.cam.look(turn.x, turn.y);
  view.cam.follow = input.looking ? 0 : input.device === 'touch' ? 1.6 : input.device === 'pad' ? 1 : 0.35;
  if (!document.hidden) advance(dt);
  const shown = world ?? backdrop;
  view.render(shown, paused() ? 0 : dt);
  if (world && playing) hud.update(world, dt);
  sound.update(playing ? world : null, me(), paused() ? 0 : dt);
});

// A hidden tab stops drawing, but friends in our world should not freeze. A worker's clock keeps ticking.
const clock = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),66)'], { type: 'text/javascript' })));
let hiddenAt = performance.now();
clock.onmessage = () => {
  const now = performance.now(), dt = Math.min(0.25, (now - hiddenAt) / 1000);
  hiddenAt = now;
  if (document.hidden && (host?.count || guest)) advance(dt);
};
// Sound may only start from a tap or a key, so take the first one, wherever it lands.
for (const type of ['pointerup', 'keydown']) window.addEventListener(type, () => sound.unlock(), { capture: true });
// Menu buttons click. The fighting pads do not: what they do has its own sound.
document.getElementById('ui')!.addEventListener('click', (e) => { const b = (e.target as Element).closest('button'); if (b && !b.classList.contains('pad')) sound.play('click'); }, { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { input.clear(); void keep(); } });
window.addEventListener('pagehide', () => void keep());

async function boot() {
  const wrong = await finishSignIn();
  await loadShipped();
  const found = await loadWorld();
  saved = found === 'old' ? null : found;
  title(wrong ?? (found === 'old' ? 'Your earlier world came from the first version and cannot be continued. Start a new one.' : signedIn() ? 'AI folk are on. Continue or start a world.' : ''));
  const invited = /^#join=([A-Za-z0-9]{5})$/.exec(location.hash)?.[1];
  if (invited) { history.replaceState(null, '', location.pathname + location.search); hud.prefill(cleanCode(invited)); }
}
void boot();

// Handy while developing: inspect or drive the game from the console.
if (import.meta.env.DEV) Object.assign(window, { ew: { run(seconds: number) { for (let i = 0; i < seconds / TICK; i++) advance(TICK); }, get world() { return world; }, get host() { return host; }, get guest() { return guest; }, get code() { return roomCode; }, app, view, input, hud } });
