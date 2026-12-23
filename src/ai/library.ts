/**
 * Keeps what the AI has written, with names swapped for roles, so it can be used again for free.
 * Export the pack and commit it as public/content/pack.json to give every player those missions and lines.
 */
import { clean } from '../sim/orders';
import { openQuests } from '../sim/life';
import { byId, QUEST_KINDS, type QuestIdea, type QuestKind, type World } from '../sim/types';

export interface Pack { version: 1; quests: { kind: QuestKind; title: string; brief: string }[]; lines: string[] }
const STORE = 'ew.pack';
const empty = (): Pack => ({ version: 1, quests: [], lines: [] });

/** Accept only the right shape, from a file or from storage. */
export function readPack(v: unknown): Pack {
  const p = v as Partial<Pack> | null, out = empty();
  if (!p || typeof p !== 'object') return out;
  for (const q of Array.isArray(p.quests) ? p.quests : []) if (QUEST_KINDS.includes(q?.kind) && q.kind !== 'defend') out.quests.push({ kind: q.kind, title: clean(q.title, 48), brief: clean(q.brief, 220) });
  for (const l of Array.isArray(p.lines) ? p.lines : []) if (clean(l, 200)) out.lines.push(clean(l, 200));
  return out;
}

let shipped = empty();
export async function loadShipped() {
  try { shipped = readPack(await (await fetch('./content/pack.json')).json()); } catch { /* the scripts are enough */ }
}
function mine(): Pack { try { return readPack(JSON.parse(localStorage.getItem(STORE) ?? 'null')); } catch { return empty(); } }
export function pack(): Pack {
  const a = shipped, b = mine();
  return { version: 1, quests: [...a.quests, ...b.quests.filter((q) => !a.quests.some((x) => x.title === q.title))], lines: [...new Set([...a.lines, ...b.lines])] };
}
function save(p: Pack) { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* storage is full: skip */ } }

const template = (text: string, giver?: string, target?: string) => {
  let out = text;
  if (giver) out = out.replaceAll(giver, '{giver}');
  if (target) out = out.replaceAll(target, '{target}');
  return out;
};
const fill = (text: string, giver: string, target: string) => text.replaceAll('{giver}', giver).replaceAll('{target}', target);

export function keepQuest(w: World, i: QuestIdea) {
  const p = mine(), giver = byId(w, i.giver)?.name, target = byId(w, i.target)?.name;
  const q = { kind: i.kind, title: template(i.title, giver, target), brief: template(i.brief, giver, target) };
  if (p.quests.some((x) => x.title === q.title)) return;
  p.quests.push(q); if (p.quests.length > 60) p.quests.shift();
  save(p);
}
/** Only lines that mention nobody by name can be said again by anyone. */
export function keepLine(w: World, line: string) {
  if (line.length < 12 || [...w.actors, ...w.players].some((a) => line.includes(a.name))) return;
  const p = mine();
  if (p.lines.includes(line)) return;
  p.lines.push(line); if (p.lines.length > 120) p.lines.shift();
  save(p);
}

/** Swap some of the scripted words on a mission for ones from the pack. */
export function dress(w: World) {
  const written = pack().quests;
  for (const q of openQuests(w)) {
    if (q.ai || q.kind === 'defend') continue;
    const options = written.filter((x) => x.kind === q.kind);
    if (!options.length || q.id % 2) continue;
    const t = options[(q.id >> 1) % options.length], g = byId(w, q.giver)?.name ?? 'Someone', n = byId(w, q.target)?.name ?? '';
    q.title = fill(t.title, g, n).slice(0, 48); q.brief = fill(t.brief, g, n).slice(0, 220); q.ai = true; w.rev++;
  }
}
