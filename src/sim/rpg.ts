/**
 * What makes it a game: the campaign and its next step, experience and perks, the bag, the forge,
 * the village works, and each villager's own quest.
 */
import { makeMap } from './gen';
import { emit, feel, note, playerKey, remember } from './life';
import { nextRandom } from './rng';
import { type Tale, TALES, type Task } from './stories';
import { type Actor, BOSSES, byId, dist, type Kind, type Mats, type Node, type Player, type Point, RES, type Res, type World } from './types';

/* ───────────── gear ───────────── */

export const WEAPONS = [
  { name: 'Rusty sword', damage: 12 }, { name: 'Oakbound blade', damage: 19 }, { name: 'Iron blade', damage: 29 }, { name: 'Emberblade', damage: 42 },
];
export const ARMOURS = [{ name: 'Travel clothes', hp: 0 }, { name: 'Hide coat', hp: 35 }, { name: 'Iron mail', hp: 75 }, { name: 'Warded mail', hp: 125 }];
type Cost = Partial<Mats>;
export const WEAPON_COST: Cost[] = [{}, { wood: 18, pelt: 6 }, { iron: 18, wood: 16 }, { shard: 18, iron: 14 }];
export const ARMOUR_COST: Cost[] = [{}, { pelt: 10, wood: 6 }, { iron: 16, pelt: 12 }, { shard: 14, iron: 14 }];
export const POTION_COST: Cost = { herb: 3 };
export const MAX_POTIONS = 6;

export const RES_NAMES: Record<Res, string> = { wood: 'wood', stone: 'stone', iron: 'iron', herb: 'herbs', pelt: 'pelts', shard: 'ember shards' };
export const costText = (c: Cost, have?: Mats) => (Object.entries(c) as [Res, number][]).map(([r, n]) => (have ? `${RES_NAMES[r]} ${Math.min(n, have[r])}/${n}` : `${n} ${RES_NAMES[r]}`)).join(', ');
export const canPay = (p: Player, c: Cost) => (Object.entries(c) as [Res, number][]).every(([r, n]) => p.mats[r] >= n);
const pay = (p: Player, c: Cost) => { for (const [r, n] of Object.entries(c) as [Res, number][]) p.mats[r] -= n; };

export interface Work { name: string; text: string; cost: Cost; from: number }
export const WORKS: Record<string, Work> = {
  palisade: { name: 'Palisade', text: 'Sharpened stakes ring the village. Raiders crossing them are slowed and hurt.', cost: { wood: 30 }, from: 1 },
  granary: { name: 'Granary', text: 'Food keeps. The store fills a little every day.', cost: { wood: 20, stone: 14 }, from: 1 },
  tower: { name: 'Watchtower', text: 'An archer shoots at anything that raids.', cost: { wood: 24, stone: 24 }, from: 2 },
  yard: { name: 'Training yard', text: 'Guards grow tougher and hit harder.', cost: { wood: 20, iron: 12 }, from: 2 },
  brazier: { name: 'Ward braziers', text: 'Cold fire at the edge of the village burns whatever raids it.', cost: { stone: 30, shard: 10 }, from: 3 },
};

/* ───────────── perks ───────────── */

export interface Perk { name: string; text: string; max: number; /** Only given by a villager, never offered. */ charm?: boolean }
export const PERKS: Record<string, Perk> = {
  edge: { name: 'Keen Edge', text: 'Your blows do 15% more.', max: 4 },
  vigour: { name: 'Hale', text: '25 more health.', max: 4 },
  swift: { name: 'Fleet', text: 'Move 8% faster.', max: 2 },
  frenzy: { name: 'Quick Hands', text: 'Swing 12% faster.', max: 3 },
  nimble: { name: 'Nimble', text: 'Dodge again much sooner.', max: 2 },
  leech: { name: 'Second Wind', text: 'Each kill gives back 6 health.', max: 3 },
  cleave: { name: 'Wide Swing', text: 'Your strikes reach further and wider.', max: 2 },
  spin: { name: 'Whirlwind', text: 'Every third strike hits all around you.', max: 1 },
  burn: { name: 'Ember Burst', text: 'Every third strike bursts, hurting all nearby.', max: 2 },
  gatherer: { name: 'Forager', text: 'One more from every strike on wood, stone and the rest.', max: 2 },
  scholar: { name: 'Quick Study', text: '20% more experience.', max: 2 },
  apothecary: { name: 'Herbwise', text: 'Potions heal half as much again.', max: 2 },
  warden: { name: 'Captain', text: 'Villagers and towers hit 40% harder.', max: 2 },
  stone: { name: 'Stoneskin', text: 'Take 10% less harm.', max: 3 },
  song: { name: 'Marching Song', text: 'Move 12% faster.', max: 1, charm: true },
};
export const count = (p: Player, id: string) => p.perks.filter((x) => x === id).length;
export const maxHp = (p: Player) => 100 + ARMOURS[p.armour].hp + 25 * count(p, 'vigour');
export const damageOf = (p: Player) => WEAPONS[p.weapon].damage * (1 + 0.15 * count(p, 'edge'));
export const speedOf = (p: Player) => 6.6 * (1 + 0.08 * count(p, 'swift') + 0.12 * count(p, 'song')) * (p.weakT > 0 ? 0.8 : 1);
export const wardenOf = (w: World) => 1 + 0.4 * w.players.reduce((n, p) => Math.max(n, count(p, 'warden')), 0);
export const xpNeeded = (level: number) => 50 + level * 40;

function refit(p: Player) { const max = maxHp(p); if (max > p.max) p.hp += max - p.max; p.max = max; p.hp = Math.min(p.hp, max); }

function offer(w: World, p: Player) {
  if (p.offer.length || !p.pending) return;
  const pool = Object.keys(PERKS).filter((id) => !PERKS[id].charm && count(p, id) < PERKS[id].max);
  while (p.offer.length < 3 && pool.length) p.offer.push(pool.splice(Math.floor(nextRandom(w) * pool.length), 1)[0]);
  if (!p.offer.length) p.pending = 0;
}
export function takePerk(w: World, p: Player, id: string) {
  if (!p.offer.includes(id)) return;
  p.perks.push(id); p.offer = []; p.pending--; refit(p); offer(w, p); w.rev++;
}
export function gainXp(w: World, p: Player, n: number) {
  p.xp += Math.round(n * (1 + 0.2 * count(p, 'scholar')));
  while (p.xp >= xpNeeded(p.level)) {
    p.xp -= xpNeeded(p.level); p.level++; p.pending++;
    refit(p); p.hp = p.max; emit(w, 'level', p, { slot: p.slot, text: `Level ${p.level}! Choose a perk.` }); w.rev++;
  }
  offer(w, p);
}

export function craft(w: World, p: Player, slot: 'weapon' | 'armour') {
  const next = p[slot] + 1, cost = (slot === 'weapon' ? WEAPON_COST : ARMOUR_COST)[next];
  if (!cost || next > w.chapter || !canPay(p, cost)) return false;
  pay(p, cost); p[slot] = next; refit(p);
  const name = (slot === 'weapon' ? WEAPONS : ARMOURS)[next].name;
  emit(w, 'craft', p, { slot: p.slot, text: `You now have: ${name}` }); w.rev++;
  return true;
}
export function brew(w: World, p: Player) {
  if (p.potions >= MAX_POTIONS || !canPay(p, POTION_COST)) return false;
  pay(p, POTION_COST); p.potions++; emit(w, 'craft', p, { slot: p.slot, text: 'Healing draught brewed' }); w.rev++;
  return true;
}
export function build(w: World, p: Player, id: string) {
  const work = WORKS[id];
  if (!work || w.built.includes(id) || w.chapter < work.from || !canPay(p, work.cost)) return false;
  pay(p, work.cost); w.built.push(id); w.rev++;
  note(w, `${p.name} raised the ${work.name.toLowerCase()}.`, 'good');
  emit(w, 'craft', p, { text: `${work.name} built` });
  for (const q of w.players) gainXp(w, q, 30);
  if (id === 'yard') for (const a of w.actors) if (a.job === 'guard' && !a.dead) { a.max += 50; a.hp += 50; }
  return true;
}
export function drink(w: World, p: Player) {
  if (p.potions <= 0 || p.potionT > 0 || p.hp >= p.max || p.downT > 0) return;
  p.potions--; p.potionT = 1.5;
  p.hp = Math.min(p.max, p.hp + Math.round((45 + p.max * 0.2) * (1 + 0.5 * count(p, 'apothecary'))));
  emit(w, 'drink', p, { slot: p.slot });
}

/* ───────────── the campaign ───────────── */

export type Step =
  | { k: 'forge'; title: string; hint: string }
  | { k: 'weapon' | 'armour'; tier: number; title: string; hint: string }
  | { k: 'work'; id: string; title: string; hint: string }
  | { k: 'bell'; title: string; hint: string }
  | { k: 'favours'; n: number; title: string; hint: string }
  | { k: 'boss'; boss: Kind; title: string; hint: string };

export const CHAPTERS: { name: string; intro: string; steps: Step[] }[] = [
  {
    name: 'The Howling Wood', intro: 'Something huge leads the wolves. Arm yourself, fence the village, and go after it.',
    steps: [
      { k: 'forge', title: 'Visit the forge', hint: 'The smith is in the village. Follow the gold arrow.' },
      { k: 'weapon', tier: 1, title: 'Forge a better blade', hint: 'Strike fallen timber for wood. Wolves leave pelts.' },
      { k: 'favours', n: 2, title: 'Earn the village’s trust', hint: 'Do two favours. Look for a villager with a ! above them.' },
      { k: 'work', id: 'palisade', title: 'Raise a palisade', hint: 'Gather wood, then use the hearth.' },
      { k: 'boss', boss: 'greyjaw', title: 'Hunt Old Greyjaw', hint: 'Deep in the forest. Dodge when it charges.' },
    ],
  },
  {
    name: 'The Chief’s Due', intro: 'With the great wolf gone, the bandits grow bold. The quarry holds iron, if you can take it.',
    steps: [
      { k: 'weapon', tier: 2, title: 'Forge an iron blade', hint: 'Mine iron at the quarry. Watch for archers.' },
      { k: 'work', id: 'tower', title: 'Build a watchtower', hint: 'Wood and stone, then use the hearth.' },
      { k: 'favours', n: 5, title: 'Rally the village', hint: 'Help your neighbours. Five favours done in all.' },
      { k: 'armour', tier: 2, title: 'Forge iron mail', hint: 'Iron and pelts, at the forge.' },
      { k: 'boss', boss: 'chief', title: 'Cross the river and end the chief', hint: 'When the ground marks, get clear.' },
    ],
  },
  {
    name: 'What Sleeps Below', intro: 'The chief was digging in the ruins. The sealed door stands open, and the dead are walking out.',
    steps: [
      { k: 'weapon', tier: 3, title: 'Forge the Emberblade', hint: 'Ember shards lie in the ruins, and in the dead.' },
      { k: 'favours', n: 8, title: 'Leave no debts', hint: 'Settle what you can before the night. Eight favours in all.' },
      { k: 'bell', title: 'Hold the long night', hint: 'When you are ready, ring the bell at the hearth.' },
      { k: 'boss', boss: 'king', title: 'Put the Hollow King to rest', hint: 'He waits in the ruins. Watch the ground.' },
    ],
  },
];
export const currentStep = (w: World): Step | null => CHAPTERS[w.chapter - 1]?.steps[w.step] ?? null;

/** How many villager quests have been finished, whoever did them. */
export const favoursDone = (w: World) => Object.values(w.stories).reduce((n, st) => n + (st.stage >> 1), 0);
/** Those with something to ask or to be handed, so the arrow can point at them. */
const waiting = (w: World, p: Player) => w.actors.filter((a) => { const q = questOf(w, a, p); return q && q.state !== 'doing'; });

export function nextStep(w: World) {
  const chapter = CHAPTERS[w.chapter - 1];
  if (!chapter) return;
  const was = chapter.steps[w.step];
  w.step++; w.rev++;
  for (const p of w.players) gainXp(w, p, 40);
  if (w.step < chapter.steps.length) { emit(w, 'goal', { x: 0, z: 0 }, { text: `Done: ${was.title}` }); return; }
  w.chapter++; w.step = 0;
  note(w, `${chapter.name} is over.`, 'good');
  if (w.chapter > CHAPTERS.length) { note(w, 'The Hollow King is at rest. Emberwick is saved.', 'good'); emit(w, 'won', { x: 0, z: 0 }); }
  else emit(w, 'chapter', { x: 0, z: 0 }, { text: `Chapter ${w.chapter}: ${CHAPTERS[w.chapter - 1].name}` });
}

/** Tick off whatever the players have managed. */
export function progress(w: World) {
  const s = currentStep(w);
  if (!s) return;
  if (s.k === 'forge') { const at = makeMap(w.seed).places.smithy; if (w.players.some((p) => dist(p, at) < 4)) nextStep(w); }
  else if ((s.k === 'weapon' || s.k === 'armour') && w.players.some((p) => p[s.k] >= s.tier)) nextStep(w);
  else if (s.k === 'work' && w.built.includes(s.id)) nextStep(w);
  // If the dead or departed have left too few favours to do, do not hold the story up.
  else if (s.k === 'favours' && (favoursDone(w) >= s.n || (w.players.length > 0 && !w.actors.some((a) => w.players.some((p) => questOf(w, a, p)))))) nextStep(w);
  else if (s.k === 'boss' && w.actors.some((a) => a.kind === s.boss && a.dead)) nextStep(w);
}

/** Where the next step wants you, for the gold arrow. */
export function stepSpot(w: World, p: Player): Point | null {
  const s = currentStep(w), m = makeMap(w.seed);
  if (!s) return null;
  if (s.k === 'forge') return m.places.smithy;
  if (s.k === 'favours') {
    const near = waiting(w, p).sort((a, b) => Number(questOf(w, b, p)!.state === 'ready') - Number(questOf(w, a, p)!.state === 'ready') || dist(a, p) - dist(b, p));
    if (near[0]?.id && questOf(w, near[0], p)!.state === 'ready') return near[0];
    // Otherwise whatever a favour in hand still needs.
    for (const a of w.actors) {
      const q = questOf(w, a, p); if (q?.state !== 'doing') continue;
      const t = q.part.task, st = w.stories[a.id];
      if (t.k === 'fetch') return st.at ?? a;
      if (t.k === 'hunt') return w.actors.find((o) => !o.dead && !o.raid && (o.kind === t.foe || (t.foe === 'bandit' && o.kind === 'archer'))) ?? m.places[t.foe === 'bandit' ? 'camp' : t.foe === 'hollow' ? 'ruins' : 'forest'];
      if (t.res === 'pelt') return w.actors.find((o) => !o.dead && !o.raid && (o.kind === 'wolf' || o.kind === 'dire')) ?? m.places.forest;
      const node = w.nodes.filter((n) => n.kind === t.res && nodeOpen(w, n)).sort((x, y) => dist(x, p) - dist(y, p))[0];
      if (node) return node;
    }
    return near[0] ?? null;
  }
  if (s.k === 'bell') return w.actors.find((a) => a.raid && !a.dead) ?? m.places.hearth;
  if (s.k === 'boss') return w.actors.find((a) => a.kind === s.boss && !a.dead) ?? bossSpot(w, s.boss);
  const cost = s.k === 'work' ? WORKS[s.id].cost : (s.k === 'weapon' ? WEAPON_COST : ARMOUR_COST)[s.tier];
  const short = (Object.entries(cost) as [Res, number][]).find(([r, n]) => p.mats[r] < n)?.[0];
  if (!short) return s.k === 'work' ? m.places.hearth : m.places.smithy;
  const nearest = <T extends Point>(list: T[]) => [...list].sort((a, b) => dist(a, p) - dist(b, p))[0] ?? null;
  if (short === 'pelt') return nearest(w.actors.filter((a) => (a.kind === 'wolf' || a.kind === 'dire') && !a.dead && !a.raid)) ?? m.places.forest;
  return nearest(w.nodes.filter((n) => n.kind === short && n.left > 0)) ?? (short === 'shard' ? m.places.ruins : short === 'iron' ? m.places.quarry : m.places.forest);
}
export function bossSpot(w: World, boss: Kind): Point {
  const m = makeMap(w.seed);
  if (boss === 'greyjaw') return { x: m.places.forest.x * 1.18, z: m.places.forest.z * 1.18 };
  return boss === 'chief' ? m.places.camp : { x: m.places.ruins.x * 0.93, z: m.places.ruins.z * 0.93 };
}

/* ───────────── what can be struck ───────────── */

const NODE_YIELD: Record<Node['kind'], number> = { wood: 5, stone: 5, iron: 4, herb: 3, shard: 3 };
export const nodeOpen = (w: World, n: Node) => n.left > 0 && (n.kind !== 'iron' || w.chapter >= 2) && (n.kind !== 'shard' || w.chapter >= 3);

export function strikeNode(w: World, p: Player, n: Node) {
  const got = Math.min(n.left, 1 + count(p, 'gatherer'));
  n.left -= got; p.mats[n.kind] += got; gainXp(w, p, got);
  if (!n.left) n.back = w.time + 0.3;
  emit(w, 'gather', n, { slot: p.slot, n: got, text: `+${got} ${RES_NAMES[n.kind]}` }); w.rev++;
}
export function regrow(w: World) {
  for (const n of w.nodes) if (!n.left && w.time >= n.back) { n.left = NODE_YIELD[n.kind]; w.rev++; }
}
export function makeNodes(w: World) {
  const m = makeMap(w.seed);
  w.nodes = m.nodes.map((n, i) => ({ id: i + 1, kind: n.kind, x: n.x, z: n.z, left: NODE_YIELD[n.kind], back: 0 }));
}

/* ───────────── villagers’ own quests ───────────── */

export const taleOf = (a: Actor): Tale | undefined => (a.story === undefined ? undefined : TALES[a.story]);
const FOE_NAMES = { wolf: 'wolves', dire: 'black wolves', bandit: 'bandits', hollow: 'hollows' };
export function taskText(t: Task, have: number): string {
  if (t.k === 'bring') return `Bring ${t.n} ${RES_NAMES[t.res]} (${Math.min(have, t.n)}/${t.n})`;
  if (t.k === 'hunt') return `Defeat ${t.n} ${FOE_NAMES[t.foe]} (${Math.min(have, t.n)}/${t.n})`;
  const place = { forest: 'the forest', quarry: 'the quarry', ruins: 'the ruins', camp: 'the bandit camp', farm: 'the farms' }[t.place];
  return have ? `Take ${t.item} back` : `Find ${t.item} at ${place}`;
}

/** Where this villager's quest stands for this player. */
export function questOf(w: World, a: Actor, p: Player) {
  const tale = taleOf(a), st = w.stories[a.id];
  if (!tale || a.dead || a.side !== 'village') return null;
  const stage = st?.stage ?? 0, part = tale.parts[stage >> 1];
  if (!part) return null;
  if (stage % 2 === 0) return w.chapter >= part.from ? { part, tale, state: 'offer' as const, have: 0 } : null;
  const t = part.task;
  const have = t.k === 'bring' ? p.mats[t.res] : t.k === 'fetch' ? (st.carrier === undefined ? 0 : 1) : st.have;
  const ready = t.k === 'bring' ? have >= t.n : t.k === 'hunt' ? have >= t.n : st.carrier === p.slot;
  return { part, tale, state: ready ? ('ready' as const) : ('doing' as const), have };
}

export function acceptQuest(w: World, p: Player, a: Actor) {
  const q = questOf(w, a, p);
  if (q?.state !== 'offer') return;
  const st = (w.stories[a.id] ??= { stage: 0, have: 0 });
  st.stage++; st.have = 0; delete st.carrier; delete st.at;
  if (q.part.task.k === 'fetch') {
    const m = makeMap(w.seed), c = m.places[q.part.task.place], off = q.part.task.place === 'farm' ? 11 : 6;
    st.at = { x: c.x + (nextRandom(w) - 0.5) * off, z: c.z + (nextRandom(w) - 0.5) * off };
  }
  emit(w, 'quest', a, { text: taskText(q.part.task, 0), slot: p.slot }); w.rev++;
}

export function handIn(w: World, p: Player, a: Actor) {
  const q = questOf(w, a, p);
  if (q?.state !== 'ready') return;
  const st = w.stories[a.id];
  if (q.part.task.k === 'bring') p.mats[q.part.task.res] -= q.part.task.n;
  st.stage++; delete st.carrier; delete st.at; w.rev++;
  feel(a, playerKey(p), 30); remember(a, `${p.name} did what I asked.`);
  for (const o of w.players) { gainXp(w, o, 60); o.coin += 10; }
  w.village.morale = Math.min(100, w.village.morale + 4);
  emit(w, 'done', a, { text: `${a.name}: quest complete` });
  if (st.stage < q.tale.parts.length * 2) return;
  const r = q.tale.reward;
  // Friends share the reward, so no one has to race for it.
  for (const o of w.players) {
    o.coin += r.coin ?? 0; o.potions = Math.min(MAX_POTIONS, o.potions + (r.potions ?? 0));
    if (r.perk) { o.perks.push(r.perk); refit(o); }
  }
  note(w, `${p.name} saw ${a.name}'s troubles to an end.`, 'good');
  emit(w, 'goal', a, { text: `Reward: ${r.text}` });
}

export function countKill(w: World, kind: Kind) {
  for (const [id, st] of Object.entries(w.stories)) {
    if (st.stage % 2 === 0) continue;
    const a = byId(w, id), task = a && taleOf(a)?.parts[st.stage >> 1]?.task;
    if (task?.k === 'hunt' && (task.foe === kind || (task.foe === 'bandit' && kind === 'archer') || (task.foe === 'wolf' && kind === 'dire'))) { st.have++; w.rev++; }
  }
}

export const XP: Partial<Record<Kind, number>> = { wolf: 9, dire: 18, bandit: 14, archer: 14, hollow: 22, greyjaw: 200, chief: 320, king: 500 };
export const COIN: Partial<Record<Kind, number>> = { wolf: 2, dire: 5, bandit: 6, archer: 6, hollow: 8, greyjaw: 60, chief: 120, king: 300 };
export const isBoss = (k: Kind) => BOSSES.includes(k);
export const towerSpot = (w: World): Point => { const f = makeMap(w.seed).places.farm; return { x: f.x * 0.6 - f.z * 0.16, z: f.z * 0.6 + f.x * 0.16 }; };
export const emptyBag = (p: Player) => RES.every((r) => !p.mats[r]);
