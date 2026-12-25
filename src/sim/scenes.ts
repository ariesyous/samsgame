/**
 * The three things the story stages for you: a shout on the first morning, somebody to see safely down a road, and a
 * gate to hold. Each can be done kindly or not, and each pays either way.
 */
import { DOWN_TIME, lying, speak } from './company';
import { FOES, xpAt } from './foes';
import { type GameMap, makeMap, type Station, WARD } from './gen';
import { LANDS } from './lands';
import { emit, feel, newcomer, note, playerKey, remember, spawn } from './life';
import { earn, praise } from './paths';
import { pick, range } from './rng';
import { currentStep, gainXp, loot, nextStep } from './rpg';
import { type Actor, byId, dist, type Kind, living, type Player, type Point, TICK, type World } from './types';
import { walk } from './world';

/* ───────────── what they say ───────────── */

const SHOUTS = ['Help! Over here!', 'Somebody! Anybody!', 'Good dog. Good dogs. HELP!'];
/** Who is waiting out on the road in each land that has one, and what they say as they set off, on the way, and at the gate. */
const TRAVELLERS: Record<number, { set: string; road: string[]; there: string }> = {
  1: {
    set: 'You are going to Stiltwater? Oh, thank the Mother. The other one. I have a bell clapper here that weighs more than I do.',
    road: ['If I sink, take the bell. If the bell sinks, take me.', 'That was a frog. Tell me that was a frog.', 'Is the ground meant to breathe?'],
    there: 'Dry boards! I could kiss them. I will not. They are very old boards. Look, have you any room in that village of yours?',
  },
  6: {
    set: 'Shipwright. Last one out of the wrecks. I have the only good chart of this shore up my sleeve, and something with claws knows it.',
    road: ['Mind the sand that is not moving. That is the bad sand.', 'Eleven ships. I built two of them. Do not say anything.', 'I can hear it clicking. Walk faster.'],
    there: 'Gullhaven. I never thought I would be glad of the smell. I have built my last ship, I think. Would your village want a pair of hands?',
  },
};
const ALONE = 'Wait! Do not leave me out here!';

/* ───────────── setting it up and seeing it through ───────────── */

const near = (w: World, at: Point, r: number) => w.players.filter((p) => p.downT <= 0 && dist(p, at) < r);
/** The one of these people closest to there. */
const closest = (list: Player[], at: Point) => [...list].sort((a, b) => dist(a, at) - dist(b, at))[0] as Player | undefined;
const whoOf = (w: World) => (w.scene?.who ? byId(w, w.scene.who) : undefined);
/** Whether a player is walking somebody down a road, and so has to stay on it. */
export const minding = (w: World, p: Player) => w.actors.some((a) => a.part === 'ward' && !a.dead && a.with === playerKey(p));

/** Whether this player is in the middle of something that good news should not interrupt. */
export const engaged = (w: World, p: Player) => minding(w, p) || (w.scene?.k === 'hold' && w.scene.n > 0 && dist(makeMap(w.seed).stations[w.scene.land!].at, p) < 80);
/** Where the traveller waits: out along the road from the waystation to the lair. */
export const roadEnd = (st: Station): Point => { const d = Math.hypot(st.at.x, st.at.z) + (st.land.far ? 94 : 66); return { x: Math.sin(st.angle) * d, z: Math.cos(st.angle) * d }; };

/** Every tick: start whatever the story wants staged, move it on, and tidy up after it. */
export function stage(w: World, m: GameMap) {
  const s = currentStep(w), want = s && (s.k === 'shout' || s.k === 'walk' || s.k === 'hold') ? s : null;
  if (w.scene && w.scene.k !== want?.k) strike(w);
  if (!want || !w.players.length) return;
  if (want.k === 'shout') shout(w, m); else if (want.k === 'walk') road(w, m, want.land); else hold(w, m, want.land, want.n);
}
/** Clear the boards. */
function strike(w: World) {
  for (const a of w.actors) if (a.part) { if (a.part === 'ward') delete a.with; delete a.part; }
  delete w.scene; w.rev++;
}
/** What everyone who was there gets for it, on top of the story moving on. */
function pay(w: World, at: Point, land: number, rarity: number, share = 1) {
  const { level, boss } = LANDS[land];
  for (const p of w.players) {
    const coin = Math.round((20 + level * 9) * share);
    p.coin += coin; emit(w, 'coin', at, { slot: p.slot, text: `+${coin} coin` });
    gainXp(w, p, xpAt(level) * 6); loot(w, p, { slot: pick(w, ['weapon', 'helm', 'armour', 'charm'] as const), tier: FOES[boss].tier, rarity }, at);
  }
}

/* ───────────── the first morning ───────────── */

/** Not a band from any camp, so nothing puts them away. */
const WOLVES = -1;
function shout(w: World, m: GameMap) {
  const s = w.scene;
  if (!s) {
    const farmers = living(w).filter((a) => a.job === 'farmer' && !a.with && a.state !== 'held');
    if (!farmers.length) return nextStep(w);
    const a = pick(w, farmers), f = m.places.forest, l = Math.hypot(f.x, f.z) || 1, at = { x: (f.x / l) * 25, z: (f.z / l) * 25 };
    a.x = a.tx = at.x; a.z = a.tz = at.z; a.part = 'caller'; a.state = 'idle';
    for (let i = 0; i < 3; i++) {
      const wolf = spawn(w, 'wolf', { x: at.x + Math.sin(i * 2.1) * 3.4, z: at.z + Math.cos(i * 2.1) * 3.4 });
      wolf.pack = WOLVES; wolf.part = 'pins'; wolf.home = { ...at };
    }
    w.scene = { k: 'shout', who: a.id, n: 0, t: 110 }; w.rev++;
    return;
  }
  const a = whoOf(w), pack = w.actors.filter((o) => o.pack === WOLVES && !o.dead);
  const here = a ? near(w, a, 9) : [];
  if (here.length || pack.some((o) => o.angry)) rouse(w);
  const done = (line?: string) => { if (a && line) speak(a, line, 8); strike(w); nextStep(w); };
  if (!a || a.dead) return done();
  if (a.robbed) {
    note(w, `${a.name} paid to be let out of a ring of wolves.`, 'bad');
    return done('Take it! Take it! I would have given you twice that!');
  }
  if (!pack.length) {
    const by = closest(near(w, a, 60), a) ?? w.players[0];
    for (const p of w.players) feel(a, playerKey(p), 30);
    remember(a, `${by.name} came when I shouted.`); note(w, `${by.name} got ${a.name} out of a ring of wolves.`, 'good');
    praise(w, by, 3); by.potions++;
    emit(w, 'toast', a, { slot: by.slot, text: `${a.name} gives you a draught, and would walk with you if you asked.` });
    return done('You came! Nobody ever comes! If you want company out there, you only have to ask.');
  }
  // Nobody is made to help. Nobody is thanked for not helping, either, but there is something in it.
  if (!near(w, a, 22).length && (s.t -= TICK) <= 0) {
    a.hp = Math.max(1, Math.round(a.max * 0.4)); a.x = a.tx = a.home.x; a.z = a.tz = a.home.z;
    for (const p of w.players) { p.coin += 18; earn(w, p, 'dread', 3); feel(a, playerKey(p), -8); emit(w, 'toast', p, { slot: p.slot, text: `${a.name} got away, badly bitten. You find the purse they dropped: 18 coin.` }); }
    remember(a, 'I shouted, and nobody came.'); note(w, `${a.name} was left to the wolves, and ran for it.`, 'bad');
    return done();
  }
}
/** They stop circling and pick somebody. Not all at once: this is a first fight. */
function rouse(w: World) {
  let i = 0;
  for (const o of w.actors) if (o.part === 'pins') { w.rev++; delete o.part; o.angry = 8; o.state = 'recover'; o.t = 0.2 + i++ * 1.3; }
}

/* ───────────── somebody to see down the road ───────────── */

/** How far along the road trouble is waiting. */
const AMBUSH = [0.12, 0.42, 0.7];
function road(w: World, m: GameMap, land: number) {
  const st = m.stations[land], from = roadEnd(st), s = w.scene, words = TRAVELLERS[land] ?? TRAVELLERS[1];
  let a = whoOf(w);
  if (!s || !a || a.dead) {
    // Somebody new sets out, once the last one has been mourned.
    if (s && s.t > 0) { s.t -= TICK; if (!a?.dead || !s.who) return; }
    if (s && a?.dead) { if (a.provoked) { strike(w); nextStep(w); return; } delete s.who; s.t = 12; return; }
    a = newcomer(w, undefined, true); a.part = 'ward'; a.x = a.tx = from.x; a.z = a.tz = from.z; a.state = 'idle';
    w.scene = { k: 'walk', who: a.id, n: 0, t: 0 }; w.rev++;
    return;
  }
  if (a.robbed) { note(w, `${a.name} paid their way down the road, and then ran the rest of it.`, 'bad'); leave(a); strike(w); nextStep(w); return; }
  if (a.provoked) return;
  const lead = closest(near(w, a, a.with ? 26 : 5), a), was = a.with;
  if (lead && !a.with) { a.base ??= a.max; speak(a, s.n ? 'There you are. Do not do that again.' : words.set, 9); if (!s.n) emit(w, 'toast', a, { text: `See ${a.name} safely to ${st.land.station}.` }); }
  if (lead) a.with = playerKey(lead); else if (was && !a.downT) { delete a.with; speak(a, ALONE, 8); a.state = 'idle'; }
  if (!a.with || a.downT) return;
  const gone = 1 - Math.max(0, dist(a, st.at) - 10) / (dist(from, st.at) - 10);
  if (s.n < AMBUSH.length && gone >= AMBUSH[s.n]) {
    s.n++;
    const l = dist(a, st.at) || 1, on = Math.min(20, l - WARD), side = pick(w, [-1, 1]) * range(w, 5, 11), dx = (st.at.x - a.x) / l, dz = (st.at.z - a.z) / l;
    const at = { x: a.x + dx * on + dz * side, z: a.z + dz * on - dx * side };
    const band = Array.from({ length: 3 + s.n + (w.players.length - 1) * 2 }, () => foeOf(w, land, at));
    for (const o of band) o.angry = 40;
    if (s.n === AMBUSH.length) grim(band[0]);
    emit(w, 'raid', at, { text: pick(w, ['They were waiting for you!', 'Something steps out into the road!', 'You are not the only ones on this road!']) });
  } else if (a.sayT <= 0 && (s.t -= TICK) <= 0) { s.t = 16; speak(a, words.road[s.n % words.road.length], 6); }
  if (dist(a, st.at) > 12) return;
  for (const p of w.players) feel(a, playerKey(p), p === lead ? 45 : 30);
  remember(a, `${lead!.name} walked me the whole way.`); note(w, `${lead!.name} saw ${a.name} safely to ${st.land.station}.`, 'good');
  speak(a, words.there, 10); praise(w, lead, 5); pay(w, a, land, 2);
  emit(w, 'done', a, { text: `${a.name} is safe, and is moving to Emberwick.` });
  leave(a, true); strike(w); nextStep(w);
}
/** They have somewhere to be, and it is not here. */
function leave(a: Actor, whole = false) {
  a.max = a.base ?? a.max; delete a.base; delete a.with; delete a.downT; a.hp = whole ? a.max : Math.min(a.hp, a.max);
  a.x = a.tx = a.home.x; a.z = a.tz = a.home.z; a.state = 'idle'; a.act = undefined;
}

const foeOf = (w: World, land: number, at: Point, kind: Kind = pick(w, LANDS[land].mobs)) => spawn(w, kind, at, 3.5);
function grim(a: Actor) { a.elite = true; a.max = a.hp = a.max * 3; a.name = `Grim ${a.name.toLowerCase()}`; }

/* ───────────── a gate to hold ───────────── */

/** What one pair of claws does to the gate in a second, out of 100. */
const CLAWS = 0.75;
function hold(w: World, m: GameMap, land: number, waves: number) {
  const st = m.stations[land], s = w.scene, here = near(w, st.at, 18);
  if (!s) {
    if (!here.length) return;
    w.scene = { k: 'hold', land, n: 0, t: 14, gate: 100 }; w.rev++;
    emit(w, 'raid', st.at, { text: `They are coming for ${st.land.station}. Hold the gate!` });
    return;
  }
  const left = w.actors.filter((a) => a.part === 'siege' && !a.dead);
  // Nobody has to stand there alone and watch: if you go, they wait for you.
  if (!near(w, st.at, 80).length) { w.actors = w.actors.filter((a) => a.part !== 'siege'); delete w.scene; w.rev++; return; }
  if (s.gate! <= 0) {
    w.actors = w.actors.filter((a) => a.part !== 'siege'); s.n = 0; s.t = 16; s.gate = 100; w.rev++;
    emit(w, 'fail', st.at, { text: `They broke in at ${st.land.station}, ate the supper and left. They will be back.` });
    return;
  }
  if (left.length) return;
  if (s.n >= waves) {
    const p = closest(near(w, st.at, 80), st.at)!, whole = s.gate! >= 60;
    // The grateful give what they can spare. The frightened give what you ask.
    const feared = p.dread > p.trust;
    if (feared) earn(w, p, 'dread', 5); else praise(w, p, 5);
    pay(w, st.at, land, whole ? 3 : 2, feared ? 2 : 1);
    note(w, `${p.name} held the gate of ${st.land.station}${whole ? '' : ', what was left of it'}.`, 'good');
    emit(w, 'done', st.at, { text: feared ? `${st.land.station} stands, and pays you to keep it that way.` : `${st.land.station} stands.${whole ? ' There is hardly a scratch on the gate.' : ''}` });
    strike(w); nextStep(w);
    return;
  }
  if ((s.t -= TICK) > 0) return;
  s.n++; s.t = 5;
  // From the wild side, never from home, and after the first time from both ends of it at once.
  const spread = s.n > 1 ? 1.15 : 0.2, from = [-spread, spread].map((b): Point => ({ x: st.at.x + Math.sin(st.angle + b) * 27, z: st.at.z + Math.cos(st.angle + b) * 27 })), at = from[0];
  const band = Array.from({ length: 3 + s.n * 2 + (w.players.length - 1) * 2 }, (_, i) => foeOf(w, land, from[i % 2]));
  for (const o of band) o.part = 'siege';
  if (s.n === waves) grim(band[0]);
  emit(w, 'raid', at, { text: s.n === waves ? 'The last of them, and the worst!' : `Wave ${s.n} of ${waves}!` });
}

/* ───────────── each one's part in it ───────────── */

/** Whether someone's part decides what they do this tick. If not, they are left to themselves. */
export function playPart(w: World, m: GameMap, a: Actor): boolean {
  const s = w.scene;
  if (!s || a.provoked) return false;
  if (a.part === 'caller') {
    a.state = 'idle';
    if (a.sayT <= 0) speak(a, pick(w, SHOUTS), 4);
    return true;
  }
  if (a.part === 'pins') {
    // Round and round, and closer.
    const c = whoOf(w); if (!c) return false;
    const turn = Math.atan2(a.x - c.x, a.z - c.z) + 0.35;
    walk(m, a, { x: c.x + Math.sin(turn) * 3.4, z: c.z + Math.cos(turn) * 3.4 }, 2.2); a.facing = Math.atan2(c.x - a.x, c.z - a.z);
    return true;
  }
  if (a.part === 'siege') {
    const st = m.stations[s.land ?? 0];
    if (a.state === 'windup' || a.state === 'recover' || a.state === 'charge' || near(w, a, 8.5).length) return false;
    if (dist(a, st.at) > 4) walk(m, a, st.at, FOES[a.kind].speed * 0.85); else { a.state = 'idle'; a.facing = Math.atan2(st.at.x - a.x, st.at.z - a.z); s.gate = Math.max(0, (s.gate ?? 100) - CLAWS * TICK); }
    return true;
  }
  if (a.part !== 'ward') return false;
  const p = w.players.find((o) => playerKey(o) === a.with);
  if (!p) { a.state = 'idle'; return true; }
  if (a.downT) { lying(w, a, p); return true; }
  // As hard to kill as you are, near enough, and no use at all in a fight.
  const max = Math.round(p.max * 0.9); if (max !== a.max) { a.hp = Math.min(max, (a.hp * max) / a.max); a.max = max; }
  if (a.hp < a.max) a.hp = Math.min(a.max, a.hp + a.max * 0.012 * TICK);
  const d = dist(a, p), foe = w.actors.find((o) => !o.dead && o.side === 'wild' && dist(o, a) < 7);
  if (foe && d < 9) { const dx = p.x - foe.x, dz = p.z - foe.z, l = Math.hypot(dx, dz) || 1; walk(m, a, { x: p.x + (dx / l) * 2.6, z: p.z + (dz / l) * 2.6 }, 5.4); }
  else if (d > 2.6) walk(m, a, p, d > 7 ? 7.4 : 5.8); else a.state = 'idle';
  return true;
}

/* ───────────── telling you about it ───────────── */

/** Where the arrow should point, if something is being staged. */
export function sceneSpot(w: World, m: GameMap): Point | null {
  const s = currentStep(w); if (!s) return null;
  if (s.k === 'shout') return whoOf(w) ?? m.places.hearth;
  if (s.k === 'walk') { const a = whoOf(w); return !a || a.dead ? roadEnd(m.stations[s.land]) : a.with && !a.downT ? m.stations[s.land].at : a; }
  if (s.k !== 'hold') return null;
  const at = m.stations[s.land].at;
  return w.actors.filter((a) => a.part === 'siege' && !a.dead).sort((a, b) => dist(a, at) - dist(b, at))[0] ?? at;
}
/** And what it wants of you, in words. */
export function sceneNote(w: World): string | null {
  const s = currentStep(w), c = w.scene; if (!s || !c || c.k !== s.k) return null;
  const a = whoOf(w);
  if (s.k === 'shout') return a ? `${a.name} is ringed by wolves. Help, or see what they would pay.` : null;
  if (s.k === 'walk') return !a || a.dead ? 'Somebody else will try the road soon.' : a.downT ? `${a.name} is down! ${Math.ceil(Math.min(DOWN_TIME, a.downT))}s` : a.with ? `Stay close to ${a.name}. They follow you.` : c.n ? `${a.name} is waiting for you.` : `${a.name} is waiting out on the lair road.`;
  if (s.k === 'hold') return c.n ? `Wave ${c.n} of ${s.n}. The gate: ${Math.ceil(c.gate ?? 100)}%.` : `They are nearly here. ${Math.ceil(c.t)}s`;
  return null;
}
