/**
 * The one gate for anything that does not come from the simulation itself: what a model suggests and what a player
 * picks in a conversation. Nothing here trusts its input, so bad or hostile text can do no more than be ignored.
 */
import { goHome, setOut } from './company';
import { choose } from './choices';
import { startDeep } from './deep';
import { makeMap } from './gen';
import { emit, feel, nameOf, note, openQuests, playerKey, remember, validIdea, validPlan } from './life';
import { alarm, atPeace, campOpen, demand } from './paths';
import { acceptQuest, brew, build, buy, buyDraught, craft, deliverBounty, dropBounty, equip, handIn, reforge, salvage, salvageJunk, sell, setKeep, takeBounty, takePerk, taleOf, temper, unsell } from './rpg';
import { LANDS } from './lands';
import { FEARED_LINES, LANDS_NEWS, NEWCOMER_LINES, OUTLAW_LINES } from './stories';
import { byId, clamp, dist, type Player, type Point, QUEST_KINDS, type QuestKind, SLOTS, type Slot, type Verb, WEAPON_TYPES, type WeaponType, type World } from './types';
import { ringBell, travel } from './world';

/** Plain single-line text, trimmed to size. */
export function clean(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, 12) : []);

/** What AI folk mean to do at dawn. Returns how many were accepted. */
export function applyPlans(w: World, raw: unknown): number {
  let n = 0;
  for (const r of list(raw)) {
    const a = byId(w, String(r.id));
    const plan = { verb: String(r.verb) as Verb, target: clean(r.target, 24), say: clean(r.say, 120) };
    if (!a?.ai || !validPlan(w, a, plan)) continue;
    w.plans[a.id] = plan; n++;
    if (plan.say) { a.say = plan.say; a.sayT = 14; }
  }
  return n;
}

/** Missions the Director proposes, held until dawn. */
export function applyIdeas(w: World, raw: unknown): number {
  let n = 0;
  for (const r of list(raw)) {
    const idea = { kind: String(r.kind) as QuestKind, giver: String(r.giver), target: clean(r.target, 24), title: clean(r.title, 48), brief: clean(r.brief, 220) };
    if (idea.kind === 'hunt' || idea.kind === 'retrieve') idea.target = '';
    if (!QUEST_KINDS.includes(idea.kind) || !idea.title || !idea.brief || !validIdea(w, idea) || w.ideas.length >= 2) continue;
    w.ideas.push(idea); n++;
  }
  return n;
}

export const TALK_ACTIONS = ['none', 'give_coin', 'warm_to_village'] as const;
export interface TalkResult { reply: string; delta: number; action: (typeof TALK_ACTIONS)[number] }

/** What a villager made of a conversation. */
export function applyTalk(w: World, p: Player, id: string, said: string, raw: unknown): TalkResult | null {
  const a = byId(w, id);
  if (!a || a.dead || a.kind !== 'villager' || !raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const out: TalkResult = {
    reply: clean(r.reply, 320),
    delta: Math.round(clamp(Number(r.delta) || 0, -10, 10)),
    action: TALK_ACTIONS.includes(r.action as TalkResult['action']) ? (r.action as TalkResult['action']) : 'none',
  };
  if (!out.reply) return null;
  feel(a, playerKey(p), out.delta);
  const words = clean(said, 120);
  if (words) remember(a, `${p.name} told me: "${words}"`);
  // A gift needs real affection, and only comes once.
  if (out.action === 'give_coin' && (a.rel[playerKey(p)] ?? 0) >= 40 && !a.memory.some((m) => m.startsWith(`I gave ${p.name}`))) {
    p.coin += 10; remember(a, `I gave ${p.name} ten coin.`); emit(w, 'coin', p, { slot: p.slot });
  } else if (out.action === 'warm_to_village' && out.delta > 0) a.virtue = Math.min(100, a.virtue + 4);
  else out.action = 'none';
  a.say = out.reply.slice(0, 90); a.sayT = 6;
  w.rev++;
  return out;
}

/* Where you have to be standing for the things that need someone else. */
const within = (p: Point, at: Point, r = 6.5) => dist(p, at) < r;
const beside = (w: World, p: Point & { dread?: number }, job: string) => w.actors.some((a) => a.job === job && !a.dead && !a.downT && (a.side === 'village' ? !a.provoked : atPeace(a, p)) && within(p, a));
export const atSmith = (w: World, p: Point & { dread?: number }) => within(p, makeMap(w.seed).places.smithy) || beside(w, p, 'smith');
export const atTrader = (w: World, p: Point & { dread?: number }) => beside(w, p, 'trader');
/** Traders and smiths both pay for gear, so there is someone to sell to at every waystation. */
export const atBuyer = (w: World, p: Point & { dread?: number }) => atTrader(w, p) || beside(w, p, 'smith');
/** The board at the camp, which has work of another sort on it. */
export const atCamp = (w: World, p: Point) => campOpen(w) && within(p, makeMap(w.seed).places.camp, 11);
export const atBoard = (w: World, p: Point) => atCamp(w, p) || within(p, { x: 0, z: 0 }) || makeMap(w.seed).stations.some((s) => within(p, s.at, 14));

/** Everything a player can do from a panel. A friend's game sends these too, so none of it is taken on trust. */
export const COMMANDS = ['greet', 'provoke', 'accept', 'hand', 'craft', 'brew', 'build', 'perk', 'bell', 'equip', 'salvage', 'junk', 'sell', 'unsell', 'keep', 'temper', 'buy', 'draught', 'travel', 'focus', 'take', 'drop', 'deliver', 'reforge', 'deep', 'join', 'part', 'demand', 'choose'] as const;
export interface Command { c: (typeof COMMANDS)[number]; id: string }

export function command(w: World, p: Player, raw: unknown) {
  if (!raw || typeof raw !== 'object' || p.downT > 0) return;
  const { c, id } = raw as Record<string, unknown>;
  if (typeof c !== 'string' || typeof id !== 'string') return;
  if (c === 'perk') return takePerk(w, p, id);
  const close = (at: Point) => within(p, at);
  const by = (job: string) => beside(w, p, job);
  const smith = () => atSmith(w, p);
  const trader = () => atTrader(w, p);
  const board = () => atBoard(w, p);
  // Your own bag is yours to sort anywhere.
  if (c === 'equip') { equip(w, p, Number(id)); return; }
  if (c === 'salvage') { salvage(w, p, Number(id)); return; }
  if (c === 'junk') return salvageJunk(w, p);
  if (c === 'keep') { const [which, on] = id.split(':'); setKeep(w, p, Number(which), on === '1'); return; }
  if (c === 'sell') { if (atBuyer(w, p)) sell(w, p, id.split(',').map(Number)); return; }
  if (c === 'unsell') { if (atBuyer(w, p)) unsell(w, p); return; }
  if (c === 'temper') { if (smith()) temper(w, p, Number(id)); return; }
  if (c === 'reforge') { if (smith()) reforge(w, p, Number(id)); return; }
  if (c === 'deep') { startDeep(w, p, Number(id)); return; }
  if (c === 'buy') { if (trader()) buy(w, p, Number(id)); return; }
  if (c === 'draught') { if (trader()) buyDraught(w, p); return; }
  if (c === 'travel') { travel(w, p, id); return; }
  if (c === 'focus') { p.focus = byId(w, id) ? id : ''; return; }
  if (c === 'take') { if (board()) takeBounty(w, Number(id)); return; }
  if (c === 'drop') { dropBounty(w, Number(id)); return; }
  if (c === 'deliver') { if (board()) deliverBounty(w, p, Number(id)); return; }
  if (c === 'craft') {
    const [slot, tier, type] = id.split(':');
    if (SLOTS.includes(slot as Slot) && Number.isInteger(Number(tier)) && (type === undefined || WEAPON_TYPES.includes(type as WeaponType)) && smith()) craft(w, p, slot as Slot, Number(tier), type as WeaponType | undefined);
    return;
  }
  if (c === 'brew') { if (close({ x: 0, z: 0 }) || by('healer')) brew(w, p); return; }
  if (c === 'build') { if (close({ x: 0, z: 0 })) build(w, p, id); return; }
  if (c === 'choose') { if (close({ x: 0, z: 0 })) choose(w, p, id); return; }
  if (c === 'bell') { if (close({ x: 0, z: 0 })) ringBell(w); return; }
  const a = byId(w, id);
  if (!a || a.dead || a.kind !== 'villager' || (a.side !== 'village' && !atPeace(a, p) && a.with !== playerKey(p)) || a.state === 'held' || !close(a)) return;
  if (a.downT) return;
  if (c === 'greet') {
    const mark = `Spoke with ${p.name}.`;
    if (!a.memory.includes(mark)) { remember(a, mark); feel(a, playerKey(p), 3); w.rev++; }
  } else if (c === 'accept') acceptQuest(w, p, a);
  else if (c === 'hand') handIn(w, p, a);
  else if (c === 'demand') demand(w, p, a);
  else if (c === 'join') setOut(w, p, a);
  else if (c === 'part') { if (a.with === playerKey(p)) { goHome(w, a); note(w, `${a.name} went home.`); } }
  else if (c === 'provoke' && a.land === undefined) {
    // Drawing steel on a neighbour. Deliberate, so swords never hit friends by accident.
    goHome(w, a); a.provoked = true; p.focus = a.id; feel(a, playerKey(p), -60); if (a.side === 'village') alarm(w, a);
    note(w, `${p.name} drew steel on ${nameOf(w, a.id)}.`, 'bad');
    emit(w, 'toast', p, { slot: p.slot, text: `You drew steel on ${a.name}.` });
  }
}

const hashId = (id: string) => [...id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) >>> 0;

/**
 * What a villager says when no model is speaking for them. `turn` counts how many times you have asked,
 * so they work through what is on their mind instead of repeating themselves.
 */
export function smalltalk(w: World, p: Player, id: string, turn = 0, extra: string[] = []): string {
  const a = byId(w, id);
  if (!a) return '';
  const warmth = a.rel[playerKey(p)] ?? 0;
  if (a.outlaw) return OUTLAW_LINES[(hashId(a.id) + turn) % OUTLAW_LINES.length];
  // Somebody who has taken from them, or worse, gets every courtesy there is.
  if (warmth < -10 && p.dread >= 6) return FEARED_LINES[(hashId(a.id) + turn) % FEARED_LINES.length];
  if (warmth < -25) return ['I have nothing to say to you.', 'Keep walking.', 'You have some nerve.'][turn % 3];
  const tale = taleOf(a), lines: string[] = [];
  if (tale) lines.push(tale.hello);
  else lines.push(NEWCOMER_LINES[hashId(a.id) % NEWCOMER_LINES.length]);
  const q = openQuests(w).find((x) => x.giver === a.id);
  if (q) lines.push(`Please, ${q.brief.charAt(0).toLowerCase()}${q.brief.slice(1)}`);
  if (tale && a.land !== undefined) {
    // Those at a waystation speak of what lives at the end of their land, until it no longer does.
    if (w.slain[LANDS[a.land].boss] !== undefined) lines.push(tale.news[3]);
  } else if (tale) lines.push(w.chapter >= 4 ? LANDS_NEWS[clamp(w.chapter - 4, 0, LANDS_NEWS.length - 1)] : tale.news[clamp(w.chapter, 1, 4) - 1]);
  const { food, safety, morale } = w.village;
  if (food < 30) lines.push('The store is nearly bare. I am trying not to think about winter.');
  if (safety < 35) lines.push('I bar my door at night now. Those raiders get bolder.');
  if (morale < 35) lines.push('People are talking about leaving. Some mean it.');
  if (warmth > 40) lines.push(`Good to see you, ${p.name}. Sit with me a while.`);
  if (tale) lines.push(...tale.chat);
  else lines.push(...[1, 2, 3].map((k) => NEWCOMER_LINES[(hashId(a.id) + k) % NEWCOMER_LINES.length]));
  lines.push(...extra);
  const last = [...a.memory].reverse().find((t) => !t.startsWith('Spoke with'));
  if (last) lines.push(`Something on my mind: ${last}`);
  if (morale > 70) lines.push('There is a good feeling about the place lately.');
  return lines[turn % lines.length];
}
