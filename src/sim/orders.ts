/**
 * The one gate for anything that does not come from the simulation itself: what a model suggests and what a player
 * picks in a conversation. Nothing here trusts its input, so bad or hostile text can do no more than be ignored.
 */
import { emit, feel, nameOf, note, openQuests, playerKey, remember, validIdea, validPlan } from './life';
import { byId, clamp, dist, type Player, QUEST_KINDS, type QuestKind, type Verb, type World } from './types';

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

export type Choice = 'greet' | 'blade' | 'vigour' | 'provoke';
export const CHOICES: Choice[] = ['greet', 'blade', 'vigour', 'provoke'];
export const bladeCost = (p: Player) => 30 * (p.blade + 1);
export const vigourCost = (p: Player) => 30 * (p.vigour + 1);
export const MAX_UPGRADE = 4;

/** Something a player picks from a conversation. */
export function choose(w: World, p: Player, id: string, choice: Choice) {
  const a = byId(w, id);
  if (!a || a.dead || a.side !== 'village' || p.downT > 0 || dist(a, p) > 6) return;
  if (choice === 'greet') {
    const mark = `Spoke with ${p.name} on day ${Math.floor(w.time) + 1}.`;
    if (!a.memory.includes(mark)) { remember(a, mark); feel(a, playerKey(p), 3); w.rev++; }
  } else if (choice === 'blade' && a.job === 'smith' && p.blade < MAX_UPGRADE && p.coin >= bladeCost(p)) {
    p.coin -= bladeCost(p); p.blade++; feel(a, playerKey(p), 4); emit(w, 'coin', p, { slot: p.slot, text: 'Your blade is keener.' }); w.rev++;
  } else if (choice === 'vigour' && a.job === 'healer' && p.vigour < MAX_UPGRADE && p.coin >= vigourCost(p)) {
    p.coin -= vigourCost(p); p.vigour++; p.max += 20; p.hp = p.max; feel(a, playerKey(p), 4); emit(w, 'coin', p, { slot: p.slot, text: 'You feel hardier.' }); w.rev++;
  } else if (choice === 'provoke') {
    // Drawing steel on a neighbour. Deliberate, so swords never hit friends by accident.
    a.provoked = true; feel(a, playerKey(p), -60);
    note(w, `${p.name} drew steel on ${nameOf(w, a.id)}.`, 'bad');
  }
}

/** What a villager says when no model is speaking for them. */
export function smalltalk(w: World, p: Player, id: string, extra: string[] = []): string {
  const a = byId(w, id);
  if (!a) return '';
  const warmth = a.rel[playerKey(p)] ?? 0;
  const lines: string[] = [];
  if (warmth < -25) lines.push('I have nothing to say to you.', 'Keep walking.');
  else {
    const q = openQuests(w).find((x) => x.giver === a.id);
    if (q) lines.push(`Please, ${q.brief.charAt(0).toLowerCase()}${q.brief.slice(1)}`);
    const { food, safety, morale } = w.village;
    if (food < 30) lines.push('The store is nearly bare. I am trying not to think about winter.');
    if (safety < 35) lines.push('I bar my door at night now. Those bandits get bolder.');
    if (morale < 35) lines.push('People are talking about leaving. Some mean it.');
    if (morale > 70) lines.push('There is a good feeling about the place lately.');
    const last = a.memory[a.memory.length - 1];
    if (last && !last.startsWith('Spoke with')) lines.push(`Something on my mind: ${last}`);
    if (a.persona) lines.push(`You want to know what I want? ${a.persona.want[0].toUpperCase()}${a.persona.want.slice(1)}.`, `If I am honest, what keeps me up is ${a.persona.fear}.`);
    if (warmth > 40) lines.push(`Good to see you, ${p.name}. Sit with me a while.`);
    lines.push(...extra);
    if (!lines.length) lines.push('Fair weather for the work.');
  }
  return lines[Math.floor(Math.random() * lines.length)];
}
