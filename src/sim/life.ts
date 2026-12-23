/**
 * The village's life: deeds, relationships, the three village numbers, raids, missions and the chronicle.
 * Everything here works on plain data and can run without anyone playing.
 */
import { freshName, makeActor, makeMap, makeVillager } from './gen';
import { nextRandom, pick, range } from './rng';
import { gainXp, isBoss } from './rpg';
import {
  type Actor, byId, clamp, day, type Ev, type EvKind, type Job, type Kind, living, type Plan, type Player, type Point, QUEST_KINDS, type Quest, type QuestIdea, type Side, type Verb, VERBS, type World,
} from './types';

export const playerKey = (p: { name: string }) => 'p:' + p.name;
export const emit = (w: World, k: EvKind, at: Point, more: Partial<Omit<Ev, 'k' | 'x' | 'z'>> = {}) => { w.events.push({ k, x: at.x, z: at.z, ...more }); };
export function note(w: World, text: string, tone: 'good' | 'bad' | 'info' = 'info') {
  w.chronicle.push({ day: day(w) + 1, text, tone });
  if (w.chronicle.length > 300) w.chronicle.splice(0, w.chronicle.length - 300);
  w.rev++;
}
export function remember(a: Actor, text: string) { a.memory.push(text); if (a.memory.length > 8) a.memory.shift(); }
export function feel(a: Actor, id: string, delta: number) { a.rel[id] = clamp(Math.round((a.rel[id] ?? 0) + delta), -100, 100); }
const shift = (w: World, k: keyof World['village'], d: number) => { w.village[k] = clamp(Math.round((w.village[k] + d) * 10) / 10, 0, 100); };
const deed = (a: Actor, d: number) => { a.virtue = clamp(a.virtue + d, -100, 100); };
export const nameOf = (w: World, id: string) => (id.startsWith('p:') ? id.slice(2) : byId(w, id)?.name ?? 'someone');
const say = (a: Actor, text: string, t = 6) => { a.say = text; a.sayT = t; };

/* ───────────── death ───────────── */

export function kill(w: World, a: Actor, killer: string) {
  if (a.dead) return;
  a.dead = true; a.deadT = 0; a.hp = 0; a.state = 'idle'; a.raid = false; a.say = '';
  emit(w, 'die', a, { id: a.id });
  if (a.side !== 'village' && !a.persona) {
    if (isBoss(a.kind)) { note(w, `${nameOf(w, killer)} brought down ${a.name}.`, 'good'); shift(w, 'safety', 12); shift(w, 'morale', 10); }
    return;
  }
  const byPlayer = killer.startsWith('p:');
  if (a.side === 'village') {
    note(w, `${a.name} the ${a.job} was killed by ${nameOf(w, killer)}.`, 'bad');
    shift(w, 'morale', byPlayer ? -12 : -7);
    for (const o of living(w)) {
      if (byPlayer) feel(o, killer, -35);
      if ((o.rel[a.id] ?? 0) > 25) { remember(o, `${a.name}, my friend, was killed by ${nameOf(w, killer)}.`); if (killer) feel(o, killer, -30); }
    }
  } else note(w, `${a.name}, who once lived in Emberwick, died a bandit.`, 'info');
  w.rev++;
}

/* ───────────── deeds ───────────── */

const needsTarget: Partial<Record<Verb, 'villager' | 'anyone'>> = { befriend: 'anyone', quarrel: 'anyone', gift: 'anyone', rumor: 'anyone', help: 'villager', attack: 'villager' };

/** Whether this deed makes sense right now. Plans from a model pass through here like any other. */
export function validPlan(w: World, a: Actor, plan: { verb: string; target: string }): boolean {
  if (a.dead || a.side !== 'village' || a.state === 'held' || !VERBS.includes(plan.verb as Verb)) return false;
  const verb = plan.verb as Verb, need = needsTarget[verb];
  if (need) {
    const t = plan.target;
    const isPlayer = t.startsWith('p:') && w.players.some((p) => playerKey(p) === t);
    const other = byId(w, t);
    if (!(other && other !== a && !other.dead && other.side === 'village') && !(need === 'anyone' && isPlayer)) return false;
  }
  if (verb === 'attack') return (a.rel[plan.target] ?? 0) <= -45 && a.virtue < 0;
  if (verb === 'desert') return (a.virtue < -20 || w.village.morale < 35) && living(w).length > 5;
  if (verb === 'feast') return w.village.food >= 40;
  if (verb === 'steal') return w.village.food > 5;
  return true;
}

export function scriptedPlan(w: World, a: Actor): Plan {
  const has = (t: string) => a.persona?.traits.includes(t) ?? false;
  const others = living(w).filter((o) => o !== a);
  const sorted = [...others].sort((p, q) => (a.rel[p.id] ?? 0) - (a.rel[q.id] ?? 0));
  const someone = () => (others.length ? pick(w, others).id : '');
  const worst = sorted[0]?.id ?? '', best = sorted[sorted.length - 1]?.id ?? '';
  const options: [number, Verb, string][] = [
    [7, 'work', ''],
    [1.4, 'befriend', someone()],
    [has('hot-headed') || has('bitter') ? 1.6 : 0.4, 'quarrel', worst],
    [has('generous') ? 1.6 : a.virtue > 20 ? 0.6 : 0.1, 'gift', best],
    [a.virtue > 10 ? 1.2 : 0.2, 'help', someone()],
    [a.virtue < -10 ? (w.village.food < 35 ? 1.6 : 0.6) : 0, 'steal', ''],
    [a.job === 'guard' ? 4 : has('brave') ? 1.2 : 0, 'patrol', ''],
    [has('cheerful') && w.village.food > 60 ? 1.2 : 0.1, 'feast', ''],
    [has('sly') || has('bitter') ? 1 : 0.1, 'rumor', worst],
    [a.virtue < -30 ? 0.7 : 0, 'attack', worst],
    [w.village.morale < 35 && a.virtue < 10 ? 1.6 : a.virtue < -55 ? 0.25 : 0, 'desert', ''],
  ];
  const ok = options.filter(([k, verb, target]) => k > 0 && validPlan(w, a, { verb, target }));
  let n = nextRandom(w) * ok.reduce((s, o) => s + o[0], 0);
  const hit = ok.find((o) => (n -= o[0]) <= 0) ?? ok[0];
  return { verb: hit?.[1] ?? 'work', target: hit?.[2] ?? '', say: '' };
}

export function perform(w: World, a: Actor, plan: Plan) {
  if (!validPlan(w, a, plan)) return;
  const t = plan.target ? byId(w, plan.target) : undefined, tn = plan.target ? nameOf(w, plan.target) : '';
  if (plan.say) say(a, plan.say, 20);
  switch (plan.verb) {
    case 'work': break;
    case 'befriend': feel(a, plan.target, 10); if (t) { feel(t, a.id, 7); remember(t, `${a.name} was good company.`); } remember(a, `Spent time with ${tn}.`); break;
    case 'quarrel':
      feel(a, plan.target, -12); if (t) { feel(t, a.id, -12); remember(t, `${a.name} picked a quarrel with me.`); }
      remember(a, `Quarrelled with ${tn}.`); if (nextRandom(w) < 0.5) note(w, `${a.name} and ${tn} had a bitter quarrel.`); break;
    case 'gift': feel(a, plan.target, 5); deed(a, 3); if (t) { feel(t, a.id, 16); remember(t, `${a.name} gave me a gift.`); } remember(a, `Gave ${tn} a gift.`); note(w, `${a.name} gave ${tn} a gift.`, 'good'); break;
    case 'help': feel(a, plan.target, 5); deed(a, 4); shift(w, 'morale', 1); if (t) { feel(t, a.id, 12); remember(t, `${a.name} helped me when I needed it.`); } remember(a, `Helped ${tn}.`); break;
    case 'steal': {
      shift(w, 'food', -5); shift(w, 'morale', -2); deed(a, -8); remember(a, 'Took food from the store when nobody was looking.');
      const seen = living(w).filter((o) => o !== a);
      if (seen.length && nextRandom(w) < 0.45) { const o = pick(w, seen); feel(o, a.id, -30); remember(o, `I saw ${a.name} stealing from the store.`); note(w, `${o.name} caught ${a.name} stealing from the store.`, 'bad'); }
      else note(w, 'Food went missing from the store.', 'bad');
      break;
    }
    case 'patrol': shift(w, 'safety', 2); remember(a, 'Walked the roads and kept watch.'); break;
    case 'feast': shift(w, 'food', -10); shift(w, 'morale', 7); deed(a, 2); for (const o of living(w)) if (o !== a) feel(o, a.id, 3); note(w, `${a.name} threw a feast by the hearth.`, 'good'); break;
    case 'rumor': {
      deed(a, -4);
      const others = living(w).filter((o) => o !== a && o.id !== plan.target);
      for (let i = 0; i < 3 && others.length; i++) { const o = others.splice(Math.floor(nextRandom(w) * others.length), 1)[0]; feel(o, plan.target, -9); remember(o, `${a.name} says ${tn} cannot be trusted.`); }
      note(w, `An ugly rumour about ${tn} is going round.`, 'bad'); break;
    }
    case 'attack': {
      if (!t) break;
      deed(a, -10); feel(t, a.id, -40); shift(w, 'safety', -4); remember(t, `${a.name} attacked me.`); remember(a, `Came to blows with ${tn}.`);
      t.hp = Math.max(1, t.hp - 25);
      if (a.virtue < -45 && nextRandom(w) < 0.35) { note(w, `${a.name} attacked ${tn} in the night.`, 'bad'); kill(w, t, a.id); deed(a, -20); }
      else note(w, `${a.name} and ${tn} came to blows.`, 'bad');
      break;
    }
    case 'desert': {
      const m = makeMap(w.seed), c = m.places.camp;
      a.side = 'bandit'; a.hp = a.max = Math.max(a.max, 55); deed(a, -10);
      a.x = a.tx = c.x + range(w, -4, 4); a.z = a.tz = c.z + range(w, -4, 4); a.home = { x: a.x, z: a.z }; a.post = { ...a.home };
      shift(w, 'safety', -5); shift(w, 'morale', -5);
      note(w, `${a.name} slipped away in the night and joined the bandits.`, 'bad');
      break;
    }
  }
  w.rev++;
}

/* ───────────── creatures and newcomers ───────────── */

/** Every sort of body in the valley: how it moves, how hard it hits and how much it takes. */
export const FOES: Record<Kind, { speed: number; reach: number; damage: number; windup: number; sight: number; hp: number; side: Side; name: string }> = {
  villager: { speed: 4, reach: 1.9, damage: 11, windup: 0.4, sight: 13, hp: 55, side: 'village', name: 'Villager' },
  wolf: { speed: 5.4, reach: 1.7, damage: 9, windup: 0.45, sight: 11, hp: 30, side: 'wild', name: 'Wolf' },
  dire: { speed: 5.8, reach: 2.1, damage: 19, windup: 0.45, sight: 12, hp: 95, side: 'wild', name: 'Black wolf' },
  bandit: { speed: 4.3, reach: 1.9, damage: 13, windup: 0.5, sight: 10, hp: 50, side: 'bandit', name: 'Bandit' },
  archer: { speed: 3.8, reach: 12, damage: 15, windup: 0.6, sight: 14, hp: 40, side: 'bandit', name: 'Archer' },
  hollow: { speed: 3.4, reach: 2.1, damage: 27, windup: 0.7, sight: 12, hp: 140, side: 'wild', name: 'Hollow' },
  greyjaw: { speed: 5, reach: 2.8, damage: 20, windup: 0.6, sight: 18, hp: 800, side: 'wild', name: 'Old Greyjaw' },
  chief: { speed: 3.9, reach: 3, damage: 32, windup: 0.7, sight: 18, hp: 2400, side: 'bandit', name: 'Chief' },
  king: { speed: 3.3, reach: 3.4, damage: 40, windup: 0.8, sight: 20, hp: 4600, side: 'wild', name: 'The Hollow King' },
};

export function spawn(w: World, kind: Kind, at: Point, jitter = 0): Actor {
  const f = FOES[kind], pos = { x: at.x + range(w, -jitter, jitter), z: at.z + range(w, -jitter, jitter) };
  const a = makeActor(kind[0] + w.nextId++, f.name, kind, f.side, pos, f.hp);
  w.actors.push(a); w.rev++;
  return a;
}
export const spawnWolf = (w: World) => spawn(w, 'wolf', makeMap(w.seed).places.forest, 12);

function newcomer(w: World) {
  const folk = living(w);
  const count = (j: Job) => folk.filter((a) => a.job === j).length;
  const want: Record<Job, number> = { farmer: 4, guard: 3, woodcutter: 2, trader: 1, healer: 1, smith: 1 };
  const job = (Object.keys(want) as Job[]).sort((a, b) => count(a) / want[a] - count(b) / want[b])[0];
  const id = 'v' + w.nextId++;
  const name = freshName(w, new Set(w.actors.map((a) => a.name)));
  const a = makeVillager(w, makeMap(w.seed), id, name, job, folk.filter((x) => x.ai).length < 4, w.nextId);
  w.actors.push(a);
  note(w, `${name}, a ${job}, has come to live in Emberwick.`, 'good');
}

/* ───────────── missions ───────────── */

export const openQuests = (w: World) => w.quests.filter((q) => q.state === 'open');

export function validIdea(w: World, i: QuestIdea): boolean {
  if (!QUEST_KINDS.includes(i.kind) || i.kind === 'defend') return false;
  if (openQuests(w).some((q) => q.kind === i.kind)) return false;
  const giver = byId(w, i.giver), target = byId(w, i.target);
  if (!giver || giver.dead || giver.side !== 'village' || giver.state === 'held') return false;
  if (i.kind === 'rescue') return !!target && target !== giver && !target.dead && target.side === 'village' && target.state !== 'held';
  if (i.kind === 'bounty') return !!target && !target.dead && target.side === 'bandit' && !!target.persona && !target.raid;
  return true;
}

export function scriptedIdea(w: World): QuestIdea | null {
  const folk = living(w).filter((a) => a.state !== 'held');
  if (folk.length < 2) return null;
  const giver = pick(w, folk), other = pick(w, folk.filter((a) => a !== giver));
  const enemies = w.actors.filter((a) => !a.dead && a.side === 'bandit' && !a.raid && a.persona);
  const ideas: QuestIdea[] = [
    { kind: 'hunt', giver: giver.id, target: '', title: 'Wolves at the treeline', brief: `${giver.name} has heard howling close by. Thin out the pack in the forest.` },
    { kind: 'retrieve', giver: giver.id, target: '', title: `${giver.name}'s keepsake`, brief: `${giver.name} left something precious out in the wilds and dares not go back for it.` },
    { kind: 'rescue', giver: giver.id, target: other.id, title: `Bring ${other.name} home`, brief: `Bandits have dragged ${other.name} to their camp. Go and cut them loose.` },
  ];
  if (enemies.length) { const e = pick(w, enemies); ideas.push({ kind: 'bounty', giver: giver.id, target: e.id, title: `A price on ${e.name}`, brief: `${giver.name} will pay to see ${e.name} stopped, one way or another.` }); }
  const ok = ideas.filter((i) => validIdea(w, i));
  return ok.length ? pick(w, ok) : null;
}

export function addQuest(w: World, i: QuestIdea, ai: boolean): Quest {
  const m = makeMap(w.seed), target = byId(w, i.target);
  let spot: Point = m.places.forest, need = 1, reward = 30;
  if (i.kind === 'hunt') {
    need = 4; reward = 25;
    for (let n = w.actors.filter((a) => a.kind === 'wolf' && !a.dead).length; n < 4; n++) spawnWolf(w);
  } else if (i.kind === 'rescue' && target) {
    reward = 40; spot = { x: m.places.camp.x + range(w, -2, 2), z: m.places.camp.z + range(w, -2, 2) };
    target.state = 'held'; target.x = spot.x; target.z = spot.z; say(target, 'Help!', 1e6);
  } else if (i.kind === 'retrieve') {
    const c = nextRandom(w) < 0.5 ? m.places.ruins : m.places.quarry;
    spot = { x: c.x + range(w, -3, 3), z: c.z + range(w, -3, 3) };
  } else if (i.kind === 'bounty' && target) { reward = 50; spot = { x: target.x, z: target.z }; }
  const q: Quest = { id: w.nextId++, kind: i.kind, title: i.title, brief: i.brief, giver: i.giver, target: i.target, spot, need, have: 0, reward, due: w.time + 2.2, state: 'open', ai };
  w.quests.push(q);
  emit(w, 'quest', spot, { text: q.title });
  const giver = byId(w, i.giver); if (giver) say(giver, i.title, 30);
  w.rev++;
  return q;
}

function close(w: World, q: Quest, state: 'done' | 'failed') {
  q.state = state; w.rev++;
  const done = w.quests.filter((x) => x.state !== 'open');
  if (done.length > 10) w.quests.splice(w.quests.indexOf(done[0]), 1);
}

export function completeQuest(w: World, q: Quest, by?: Player) {
  if (q.state !== 'open') return;
  close(w, q, 'done');
  const giver = byId(w, q.giver), target = byId(w, q.target);
  // Pay is for those who did the work, not for what the guards manage on their own.
  const earned = !!by || q.have > 0;
  if (earned) for (const p of w.players) { p.coin += q.reward; gainXp(w, p, 30); }
  const who = by?.name ?? (earned ? w.players[0]?.name : undefined) ?? 'The guards';
  if (earned && giver && !giver.dead) { for (const p of w.players) feel(giver, playerKey(p), 25); remember(giver, `${who} did what I asked: ${q.title}.`); say(giver, 'Thank you. Truly.', 10); }
  if (q.kind === 'hunt') shift(w, 'safety', 10);
  if (q.kind === 'retrieve') shift(w, 'morale', 6);
  if (q.kind === 'rescue') { shift(w, 'morale', 10); if (target) { for (const p of w.players) feel(target, playerKey(p), 45); remember(target, `${who} cut me loose from the bandits.`); } }
  if (q.kind === 'bounty') shift(w, 'safety', 12);
  if (q.kind === 'defend') { shift(w, 'safety', 8); shift(w, 'morale', 6); }
  note(w, `${q.title}: done. ${who} saw to it.`, 'good');
  emit(w, 'done', by ?? q.spot, { text: earned ? `${q.title} (+${q.reward} coin)` : `${q.title}: the guards saw to it` });
}

export function failQuest(w: World, q: Quest) {
  if (q.state !== 'open') return;
  close(w, q, 'failed');
  const giver = byId(w, q.giver), target = byId(w, q.target);
  if (giver && !giver.dead) for (const p of w.players) feel(giver, playerKey(p), -8);
  if (q.kind === 'hunt') {
    shift(w, 'safety', -10);
    const folk = living(w).filter((a) => a.job !== 'guard' && a.state !== 'held');
    if (folk.length && nextRandom(w) < 0.3) { const v = pick(w, folk); note(w, `The wolves came for ${v.name}.`, 'bad'); kill(w, v, ''); }
    else note(w, 'The wolves grew bold. Nobody walks to the forest alone now.', 'bad');
  } else if (q.kind === 'rescue' && target && !target.dead) {
    target.state = 'idle'; target.say = '';
    if (nextRandom(w) < 0.5) { note(w, `No one came for ${target.name}.`, 'bad'); kill(w, target, ''); }
    else { for (const p of w.players) feel(target, playerKey(p), -30); perform(w, target, { verb: 'desert', target: '', say: '' }); if (target.side === 'village') { target.x = target.home.x; target.z = target.home.z; shift(w, 'morale', -6); note(w, `${target.name} escaped the camp alone, and will not forget who stayed away.`, 'bad'); } }
  } else { shift(w, 'morale', -5); note(w, `${q.title}: nobody saw to it.`, 'bad'); }
  emit(w, 'fail', q.spot, { text: q.title });
}

/* ───────────── night and dawn ───────────── */

export function nightfall(w: World) {
  emit(w, 'night', { x: 0, z: 0 });
  if (w.wave || day(w) < 1 || openQuests(w).some((q) => q.kind === 'defend') || nextRandom(w) > 0.14 + (100 - w.village.safety) / 220) return;
  const m = makeMap(w.seed), n = Math.min(w.chapter, 3) + 1 + (nextRandom(w) < 0.35 ? 1 : 0);
  let raiders: Actor[];
  if (w.chapter >= 3) {
    // Once the door is open it is the dead who come in the night.
    const r = m.places.ruins, l = Math.hypot(r.x, r.z);
    raiders = Array.from({ length: n - 1 }, () => spawn(w, 'hollow', { x: (r.x / l) * 38, z: (r.z / l) * 38 }, 4));
  } else raiders = w.actors.filter((a) => !a.dead && a.kind === 'bandit').slice(0, n);
  if (raiders.length < 2) return;
  for (const a of raiders) a.raid = true;
  w.raidDay = day(w);
  const farm = m.places.farm, giver = living(w).find((a) => a.job === 'farmer') ?? living(w)[0];
  const q: Quest = { id: w.nextId++, kind: 'defend', title: 'Raid on the farms', brief: 'Raiders are coming for the harvest. Stop them before dawn.', giver: giver?.id ?? '', target: '', spot: { ...farm }, need: raiders.length, have: 0, reward: 30, due: day(w) + 1, state: 'open', ai: false };
  w.quests.push(q);
  emit(w, 'raid', farm, { text: 'Raiders are coming for the farms!' });
  w.rev++;
}

/** Whatever is left of last night's raid gets settled: the guards fight who they can, and the rest run off with loot. */
function settleRaid(w: World) {
  if (w.wave) return;
  const raiders = w.actors.filter((a) => a.raid && !a.dead);
  const q = w.quests.find((x) => x.kind === 'defend' && x.state === 'open');
  const guards = living(w).filter((a) => a.job === 'guard' && a.state !== 'held');
  const has = (id: string) => w.built.includes(id);
  const odds = 0.45 + (has('tower') ? 0.2 : 0) + (has('brazier') ? 0.2 : 0) + (has('yard') ? 0.1 : 0);
  for (const g of guards) if (raiders.length && nextRandom(w) < odds) kill(w, raiders.pop()!, g.id);
  if (!raiders.length) { if (q) completeQuest(w, q); return; }
  const soften = has('palisade') ? 0.5 : 1;
  shift(w, 'food', -5 * raiders.length * soften); shift(w, 'safety', -4 * raiders.length * soften); shift(w, 'morale', -3 * raiders.length * soften);
  note(w, `Raiders got away with food from the farms.`, 'bad');
  const m = makeMap(w.seed);
  const standing = m.buildings.map((b, i) => [b, i] as const).filter(([b, i]) => (b.kind === 'house' || b.kind === 'barn') && !w.burnt.includes(i));
  if (!has('palisade') && standing.length && nextRandom(w) < 0.2) { const [b, i] = pick(w, standing); w.burnt.push(i); shift(w, 'morale', -5); note(w, `The raiders burned ${b.kind === 'barn' ? 'the barn' : 'a house'} to the ground.`, 'bad'); }
  if (guards.length && nextRandom(w) < 0.14) { const g = pick(w, guards); note(w, `${g.name} fell holding the farms.`, 'bad'); kill(w, g, raiders[0].id); }
  // The dead crumble at first light. The living slink home.
  for (const r of raiders) { r.raid = false; if (r.kind === 'hollow') w.actors.splice(w.actors.indexOf(r), 1); else { r.x = r.tx = m.places.camp.x + range(w, -5, 5); r.z = r.tz = m.places.camp.z + range(w, -5, 5); } }
  if (q) failQuest(w, q);
}

function economy(w: World) {
  const folk = living(w), n = (j: Job) => folk.filter((a) => a.job === j && a.state !== 'held').length;
  const bandits = w.actors.filter((a) => !a.dead && a.side === 'bandit').length;
  shift(w, 'food', n('farmer') * 6 + (n('trader') && w.village.safety > 35 ? 6 : 0) + (w.built.includes('granary') ? 4 : 0) - folk.length * 2);
  shift(w, 'safety', n('guard') * 3 + n('smith') + n('woodcutter') * 0.5 - bandits * 1.4 - 4);
  const { food, safety } = w.village;
  shift(w, 'morale', (food > 45 ? 2 : food < 20 ? -8 : -1) + (safety > 50 ? 2 : safety < 25 ? -6 : -1) + (n('healer') ? 1 : 0) - 1);
}

export function newDay(w: World) {
  const today = day(w);
  settleRaid(w);
  for (const q of openQuests(w)) if (w.time >= q.due) failQuest(w, q);
  for (const a of living(w)) {
    if (a.dead || a.side !== 'village' || a.state === 'held') continue;
    const planned = w.plans[a.id];
    perform(w, a, planned && validPlan(w, a, planned) ? planned : scriptedPlan(w, a));
    a.hp = Math.min(a.max, a.hp + 30); a.provoked = false;
  }
  w.plans = {};
  economy(w);

  if (w.village.morale > 50 && living(w).length < 12 && today % 3 === 0) newcomer(w);
  // The camp draws new blood whether or not anyone is watching.
  if (today % 2 === 0 && w.actors.filter((a) => !a.dead && a.kind === 'bandit').length < 5) spawn(w, 'bandit', makeMap(w.seed).places.camp, 6);
  // The long dead stay dead. Beasts and nameless bandits are cleared away.
  w.actors = w.actors.filter((a) => !a.dead || !!a.persona);

  let open = openQuests(w).filter((q) => q.kind !== 'defend').length;
  // One passing mission at a time, so it never drowns out the story.
  for (const idea of w.ideas) if (open < 1 && validIdea(w, idea)) { addQuest(w, idea, true); open++; }
  w.ideas = [];
  while (open < 1) { const idea = scriptedIdea(w); if (!idea) break; addQuest(w, idea, false); open++; }

  emit(w, 'dawn', { x: 0, z: 0 }, { text: `Day ${today + 1}` });
  w.rev++;
  if (living(w).length < 3 && !w.over) {
    w.over = true;
    note(w, 'Emberwick has fallen. Its hearth is cold.', 'bad');
    emit(w, 'over', { x: 0, z: 0 });
  }
}
