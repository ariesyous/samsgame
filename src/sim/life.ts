/**
 * The village's life: deeds, relationships, the three village numbers, raids, missions and the chronicle.
 * Everything here works on plain data and can run without anyone playing.
 */
import { dawnChoice, dawnEchoes } from './choices';
import { grow } from './deep';
import { FOES, grownTo } from './foes';
import { freshName, makeActor, makeMap, makeVillager } from './gen';
import { nextRandom, pick, range } from './rng';
import { LANDS } from './lands';
import { dawnDues, moveIn, praise, priceOn, rankOf, staffCamp } from './paths';
import { fillBoard, gainXp } from './rpg';
import {
  type Actor, byId, clamp, day, type Ev, type EvKind, isBoss, type Job, type Kind, living, type Plan, type Player, type Point, QUEST_KINDS, type Quest, type QuestIdea, type Verb, VERBS, type Village, type World,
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
/** Push one of the village's three numbers. The nearer it is to full, or to empty, the less a push does. */
export const shift = (w: World, k: keyof World['village'], d: number) => { const v = w.village[k], room = Math.min(1, d > 0 ? (100 - v) / 55 : v / 35); w.village[k] = clamp(Math.round((v + d * room) * 10) / 10, 0, 100); };
/** What level of trouble the story has stirred up by now. */
export const chapterLevel = (w: World) => [2, 5, 8, 12, 15, 19, 24, 29, 36, 41, 45, 49, 54, 58][Math.min(w.chapter, 14) - 1];
/** How much sturdier the village's own defences have become to match it. */
export const sturdy = (w: World) => Math.max(1, 1.5 * grownTo('hollow', chapterLevel(w)).hp);
const deed = (a: Actor, d: number) => { a.virtue = clamp(a.virtue + d, -100, 100); };
export const nameOf = (w: World, id: string) => (id.startsWith('p:') ? id.slice(2) : byId(w, id)?.name ?? 'someone');
const say = (a: Actor, text: string, t = 6) => { a.say = text; a.sayT = t; };

/* ───────────── death ───────────── */

export function kill(w: World, a: Actor, killer: string) {
  if (a.dead) return;
  a.dead = true; a.deadT = 0; a.hp = 0; a.state = 'idle'; a.raid = false; a.say = ''; delete a.with; delete a.downT;
  emit(w, 'die', a, { id: a.id, ...(isBoss(a.kind) ? { n: 1 } : {}) });
  if (a.kind !== 'villager') {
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
  } else note(w, a.outlaw ? `${a.name} the ${a.job} died over the river, at the camp.` : `${a.name}, who once lived in Emberwick, died a bandit.`, 'info');
  w.rev++;
}

/* ───────────── deeds ───────────── */

const needsTarget: Partial<Record<Verb, 'villager' | 'anyone'>> = { befriend: 'anyone', quarrel: 'anyone', gift: 'anyone', rumor: 'anyone', help: 'villager', attack: 'villager' };

/** Whether this deed makes sense right now. Plans from a model pass through here like any other. */
export function validPlan(w: World, a: Actor, plan: { verb: string; target: string }): boolean {
  if (a.dead || a.with || a.side !== 'village' || a.state === 'held' || !VERBS.includes(plan.verb as Verb)) return false;
  const verb = plan.verb as Verb, need = needsTarget[verb];
  if (need) {
    const t = plan.target;
    const isPlayer = t.startsWith('p:') && w.players.some((p) => playerKey(p) === t);
    const other = byId(w, t);
    if (!(other && other !== a && !other.dead && other.side === 'village' && (verb !== 'attack' || !other.with)) && !(need === 'anyone' && isPlayer)) return false;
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

export function perform(w: World, a: Actor, plan: Plan, forced = false) {
  if (!forced && !validPlan(w, a, plan)) return;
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

export function spawn(w: World, kind: Kind, at: Point, jitter = 0): Actor {
  const f = FOES[kind], pos = { x: at.x + range(w, -jitter, jitter), z: at.z + range(w, -jitter, jitter) };
  const a = makeActor(kind[0] + w.nextId++, f.name, kind, f.side, pos, f.hp);
  w.actors.push(a); w.rev++;
  return a;
}
export const spawnWolf = (w: World) => spawn(w, 'wolf', makeMap(w.seed).places.forest, 12);

/** Hand someone a spear and somewhere to stand with it. */
export function enlist(w: World, a: Actor) {
  const f = makeMap(w.seed).places.farm;
  a.job = 'guard'; a.post = { x: f.x * 0.75 + range(w, -3, 3), z: f.z * 0.75 + range(w, -3, 3) }; drill(w); w.rev++;
}
/** The guards keep pace with whatever the story has woken, so nobody has to stay home and mind them. */
export function drill(w: World) {
  const g = grownTo('hollow', chapterLevel(w)), max = Math.round(Math.max(90, 125 * g.hp) * (w.built.includes('yard') ? 1.4 : 1));
  for (const a of living(w)) if (a.job === 'guard' && !a.with && !a.stand && a.max !== max) { a.hp = Math.round((a.hp / a.max) * max); a.max = max; a.might = Math.round(sturdy(w) * 100) / 100; }
}

export function newcomer(w: World, as?: Job, quiet = false) {
  const folk = living(w);
  const count = (j: Job) => folk.filter((a) => a.job === j).length;
  const want: Record<Job, number> = { farmer: 4, guard: 3, woodcutter: 2, trader: 1, healer: 1, smith: 1 };
  const job = as ?? (Object.keys(want) as Job[]).sort((a, b) => count(a) / want[a] - count(b) / want[b])[0];
  const id = 'v' + w.nextId++;
  const name = freshName(w, new Set(w.actors.map((a) => a.name)));
  const a = makeVillager(w, makeMap(w.seed), id, name, job, folk.filter((x) => x.ai).length < 4, w.nextId);
  // They came because of what they had heard about you.
  for (const p of w.players) a.rel[playerKey(p)] = 24;
  w.actors.push(a);
  if (!quiet) note(w, `${name}, a ${job}, has come to live in Emberwick.`, 'good');
  if (job === 'guard') drill(w);
  return a;
}

/** The village never ends. If too few are left, others come to take up the empty houses. The dead stay dead. */
export function resettle(w: World) {
  if (living(w).length >= 3) return;
  // Whoever emptied the houses may have people of their own to put in them.
  if (moveIn(w)) { w.village.food = Math.max(w.village.food, 45); w.village.safety = Math.max(w.village.safety, 45); w.village.morale = Math.max(w.village.morale, 50); w.rev++; return; }
  for (let i = living(w).length; i < 6; i++) newcomer(w);
  w.village.food = Math.max(w.village.food, 45); w.village.safety = Math.max(w.village.safety, 40); w.village.morale = Math.max(w.village.morale, 40);
  note(w, 'The houses stood nearly empty, until a wagon train saw the smoke and stayed.', 'info');
  w.rev++;
}

/* ───────────── missions ───────────── */

export const openQuests = (w: World) => w.quests.filter((q) => q.state === 'open');

export function validIdea(w: World, i: QuestIdea): boolean {
  if (!QUEST_KINDS.includes(i.kind) || i.kind === 'defend') return false;
  if (openQuests(w).some((q) => q.kind === i.kind)) return false;
  const giver = byId(w, i.giver), target = byId(w, i.target);
  if (!giver || giver.dead || giver.with || giver.side !== 'village' || giver.state === 'held') return false;
  if (i.kind === 'rescue') return !!target && target !== giver && !target.dead && target.side === 'village' && !target.with && target.state !== 'held';
  if (i.kind === 'bounty') return !!target && !target.dead && target.side === 'bandit' && !!target.persona && !target.raid && !target.outlaw && !target.with;
  return true;
}

export function scriptedIdea(w: World): QuestIdea | null {
  const folk = living(w).filter((a) => a.state !== 'held' && !a.with);
  if (folk.length < 2) return null;
  const giver = pick(w, folk), other = pick(w, folk.filter((a) => a !== giver));
  const enemies = w.actors.filter((a) => !a.dead && a.side === 'bandit' && !a.raid && a.persona && !a.outlaw && !a.with);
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
  if (earned) { for (const p of w.players) { p.coin += q.reward; gainXp(w, p, 30); } praise(w, by ?? w.players[0], q.kind === 'rescue' ? 5 : 3); }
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
    const folk = living(w).filter((a) => a.job !== 'guard' && a.state !== 'held' && !a.with);
    if (folk.length && nextRandom(w) < 0.3) { const v = pick(w, folk); note(w, `The wolves came for ${v.name}.`, 'bad'); kill(w, v, ''); }
    else note(w, 'The wolves grew bold. Nobody walks to the forest alone now.', 'bad');
  } else if (q.kind === 'rescue' && target && !target.dead) {
    target.state = 'idle'; target.say = '';
    if (nextRandom(w) < 0.5) { note(w, `No one came for ${target.name}.`, 'bad'); kill(w, target, ''); }
    else { for (const p of w.players) feel(target, playerKey(p), -30); perform(w, target, { verb: 'desert', target: '', say: '' }); if (target.side === 'village') { target.x = target.home.x; target.z = target.home.z; shift(w, 'morale', -6); note(w, `${target.name} escaped the camp alone, and will not forget who stayed away.`, 'bad'); } }
  } else { shift(w, 'morale', -5); note(w, `${q.title}: nobody saw to it.`, 'bad'); }
  emit(w, 'fail', q.spot, { text: `Failed: ${q.title}` });
}

/* ───────────── night and dawn ───────────── */

export function nightfall(w: World) {
  emit(w, 'night', { x: 0, z: 0 });
  // Some nights everybody is quick enough.
  w.toll = nextRandom(w) < 0.5 ? 1 : 0; drill(w);
  if (w.wave || day(w) < 1 || openQuests(w).some((q) => q.kind === 'defend')) return;
  // Someone with a grudge does not wait to see how safe the village is.
  const grudge = w.echoes.find((e) => e.kind === 'grudge' && e.due <= w.time), roll = nextRandom(w);
  if (!grudge && (w.opened.truce !== undefined || roll > 0.14 + (100 - w.village.safety) / 220)) return;
  if (grudge) w.echoes = w.echoes.filter((e) => e !== grudge);
  const farm = makeMap(w.seed).places.farm, giver = living(w).find((a) => a.job === 'farmer') ?? living(w)[0];
  const n = Math.min(6, 2 + Math.floor(w.chapter / 4) + (nextRandom(w) < 0.35 ? 1 : 0)) + Math.max(0, w.players.length - 1) + (grudge ? 1 : 0);
  const lead = grudge ? grudge.name || 'Somebody you were rude to' : undefined;
  if (grudge?.who) w.actors = w.actors.filter((a) => a.id !== grudge.who || a.dead || a.side !== 'bandit');
  w.raidDay = day(w); w.coming = { at: w.time + 0.1, n, ...(lead ? { lead } : {}) };
  w.quests.push({ id: w.nextId++, kind: 'defend', title: lead && grudge!.name ? `${lead} is coming back` : 'Raid on the farms', brief: 'Raiders are coming for the harvest. Stop them before dawn.', giver: giver?.id ?? '', target: '', spot: { ...farm }, need: n, have: 0, reward: 30 * w.chapter, due: day(w) + 1, state: 'open', ai: false });
  emit(w, 'raid', farm, { text: lead && grudge!.name ? `${lead} is on the road with friends, and remembers you!` : 'Torches on the road! Raiders will be at the farms by dark.' });
  w.rev++;
}

/** The torches arrive. What carries them depends on how far the story has gone. */
export function raidArrives(w: World) {
  const c = w.coming; if (!c) return;
  delete w.coming;
  const m = makeMap(w.seed), level = chapterLevel(w), far = LANDS[w.chapter - 4];
  // Bandits will not raid a village that belongs to someone they are afraid of. Wolves have never heard of you.
  const tame = w.players.length > 0 && w.players.every((p) => rankOf(p, 'dread') >= 2);
  const from = w.chapter < 3 && !tame ? m.places.camp : far ? m.places[far.beyond === 'farm' ? 'camp' : far.beyond] : w.chapter < 3 ? m.places.forest : m.places.ruins;
  const l = Math.hypot(from.x, from.z), at = { x: (from.x / l) * 40, z: (from.z / l) * 40 };
  const kinds: Kind[] = w.chapter < 3 ? [tame ? 'wolf' : 'bandit'] : far ? [far.mobs[0], far.mobs[0], far.mobs[1]] : ['hollow'];
  for (let i = 0; i < c.n; i++) {
    const a = grow(spawn(w, c.lead && !i ? 'hunter' : pick(w, kinds), at, 4), level, c.lead && !i ? 1.6 : w.chapter < 3 ? 0.8 : 0.7);
    a.raid = true; a.side = a.side === 'village' ? 'bandit' : a.side;
    if (c.lead && !i) { a.elite = true; a.name = c.lead; a.purse = w.players.length ? Math.round(Math.max(...w.players.map((p) => priceOn({ ...p, wanted: 2 })))) : 0; }
  }
  emit(w, 'raid', at, { text: 'The raiders are here!' }); w.rev++;
}

/** Whatever is left of last night's raid gets settled: the guards fight who they can, and the rest run off with loot. */
function settleRaid(w: World) {
  if (w.wave) return;
  const raiders = w.actors.filter((a) => a.raid && !a.dead);
  const q = w.quests.find((x) => x.kind === 'defend' && x.state === 'open');
  const guards = living(w).filter((a) => a.job === 'guard' && a.state !== 'held' && !a.with);
  const has = (id: string) => w.built.includes(id);
  const odds = 0.45 + (has('tower') ? 0.2 : 0) + (has('brazier') ? 0.2 : 0) + (has('yard') ? 0.1 : 0);
  for (const g of guards) if (raiders.length && nextRandom(w) < odds) kill(w, raiders.pop()!, g.id);
  if (!raiders.length) { if (q) completeQuest(w, q); return; }
  const harm = Math.min(4, raiders.length) * (has('palisade') ? 0.5 : 1);
  shift(w, 'food', -5 * harm); shift(w, 'safety', -4 * harm); shift(w, 'morale', -3 * harm);
  note(w, `Raiders got away with food from the farms.`, 'bad');
  const m = makeMap(w.seed);
  const standing = m.buildings.map((b, i) => [b, i] as const).filter(([b, i]) => (b.kind === 'house' || b.kind === 'barn') && !w.burnt.includes(i));
  if (!has('palisade') && standing.length && nextRandom(w) < 0.2) { const [b, i] = pick(w, standing); w.burnt.push(i); shift(w, 'morale', -5); note(w, `The raiders burned ${b.kind === 'barn' ? 'the barn' : 'a house'} to the ground.`, 'bad'); }
  if (guards.length && !w.toll && nextRandom(w) < 0.14) { const g = pick(w, guards); note(w, `${g.name} fell holding the farms.`, 'bad'); kill(w, g, raiders[0].id); }
  // The dead crumble at first light. The living slink home.
  for (const r of raiders) { r.raid = false; if (r.kind !== 'bandit' || r.elite) w.actors.splice(w.actors.indexOf(r), 1); else { r.x = r.tx = m.places.camp.x + range(w, -5, 5); r.z = r.tz = m.places.camp.z + range(w, -5, 5); } }
  if (q) failQuest(w, q);
}

/** Where food, safety and morale are heading: who is working, what stands, and how bad things are out there. */
export function outlook(w: World): Village {
  const folk = living(w), n = (j: Job) => folk.filter((a) => a.job === j && a.state !== 'held' && !a.with).length;
  const bandits = w.actors.filter((a) => !a.dead && a.side === 'bandit' && a.pack === undefined && !a.outlaw).length;
  const has = (id: string) => w.built.includes(id), dread = 1.6 * Math.min(12, w.chapter - 1);
  const store = n('farmer') * 6 + (n('trader') && w.village.safety > 35 ? 6 : 0) + (has('granary') ? 5 : 0) + (has('market') ? 5 : 0);
  const food = 55 * store / Math.max(1, folk.length * 2 + dread / 3);
  const safety = 32 + n('guard') * 9 + n('smith') * 4 + n('woodcutter') * 2 + ['palisade', 'tower', 'brazier', 'yard'].filter(has).length * 5 - bandits * 1.5 - dread;
  const morale = 46 + (w.village.food - 50) * 0.35 + (w.village.safety - 50) * 0.4 + (n('healer') ? 6 : 0) + (has('infirmary') ? 4 : 0) - dread / 4;
  const fit = (v: number) => Math.round(clamp(v, 4, 88));
  return { food: fit(food), safety: fit(safety), morale: fit(morale) };
}
/** What you have done for the village wears off over a few days, and so does what has been done to it. */
function economy(w: World) {
  const to = outlook(w);
  for (const k of ['food', 'safety', 'morale'] as const) w.village[k] = Math.round((w.village[k] + (to[k] - w.village[k]) * 0.35) * 10) / 10;
}

export function newDay(w: World) {
  const today = day(w), heard = new Set(w.chronicle), was = { ...w.village };
  settleRaid(w);
  for (const q of openQuests(w)) if (w.time >= q.due) failQuest(w, q);
  for (const a of living(w)) {
    if (a.dead || a.side !== 'village' || a.state === 'held') continue;
    // Whoever is out with you has had their day already, and it has brought you closer.
    if (a.with) { feel(a, a.with, 4); continue; }
    const planned = w.plans[a.id];
    perform(w, a, planned && validPlan(w, a, planned) ? planned : scriptedPlan(w, a));
    a.hp = Math.min(a.max, a.hp + 30); a.provoked = false;
  }
  // By morning the guards have calmed down, and so have the bandits.
  for (const a of w.actors) if (a.kind !== 'hunter') { if (a.provoked) a.provoked = false; delete a.stand; }
  w.plans = {};
  economy(w); drill(w); dawnEchoes(w);

  if (w.village.morale > 50 && living(w).length < 12 && today % 3 === 0) newcomer(w);
  resettle(w); staffCamp(w); dawnDues(w);
  fillBoard(w, true);
  for (const [k, t] of Object.entries(w.opened)) if (t <= w.time) delete w.opened[k];
  // The camp draws new blood whether or not anyone is watching.
  if (today % 2 === 0 && w.actors.filter((a) => !a.dead && a.kind === 'bandit').length < 5) spawn(w, 'bandit', makeMap(w.seed).places.camp, 6);
  // The long dead stay dead. Beasts and nameless bandits are cleared away.
  w.actors = w.actors.filter((a) => !a.dead || !!a.persona);

  let open = openQuests(w).filter((q) => q.kind !== 'defend').length;
  // One passing mission at a time, so it never drowns out the story.
  for (const idea of w.ideas) if (open < 1 && validIdea(w, idea)) { addQuest(w, idea, true); open++; }
  w.ideas = [];
  while (open < 1) { const idea = scriptedIdea(w); if (!idea) break; addQuest(w, idea, false); open++; }

  dawnChoice(w);
  // What anyone would tell you over breakfast: the worst of it first, and never more than four things.
  const news = w.chronicle.filter((e) => !heard.has(e)), rank = { bad: 0, good: 1, info: 2 };
  const told = [...news].sort((a, b) => rank[a.tone] - rank[b.tone]).slice(0, 4), moved = (k: keyof Village) => { const d = Math.round(w.village[k]) - Math.round(was[k]); return `${k} ${Math.round(w.village[k])}${d ? ` (${d > 0 ? '+' : ''}${d})` : ''}`; };
  emit(w, 'dawn', { x: 0, z: 0 }, { text: [`Day ${today + 1}`, `Village: ${moved('food')}, ${moved('safety')}, ${moved('morale')}`, ...news.filter((e) => told.includes(e)).map((e) => `${e.tone}|${e.text}`)].join('\n') });
  w.rev++;
}
