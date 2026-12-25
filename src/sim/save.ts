/** Worlds are kept in the browser's database, and can be written out to a file to share or keep. */
import { noDeep } from './deep';
import { dryOut, makeMap, makeStationFolk } from './gen';
import { plainItem } from './items';
import { favoursDone, fillBoard, makeNodes } from './rpg';
import { maxHp, SKILLS } from './stats';
import { type BossKind, noMats, type Player, type World } from './types';

export const serialize = (w: World) => JSON.stringify({ ...w, events: [] });

type Old = Player & { weapon?: number; armour?: number };

/**
 * Brings a world from the three-chapter game into the bigger one. Everything that was earned is kept:
 * the forge's tiers become real things to wear, and the new lands appear around the same valley.
 */
function grow(w: World & { over?: boolean }) {
  delete w.over;
  w.tally = 0; w.ways = ['hearth']; w.bounties = []; w.opened = {}; w.slain = {}; w.camps = {};
  for (const p of [...w.players, ...(w.absent ?? [])] as Old[]) {
    const weapon = p.weapon ?? 0, armour = p.armour ?? 0;
    delete p.weapon; delete p.armour;
    p.gear = { weapon: plainItem(w.nextId++, 'weapon', weapon), helm: null, armour: armour ? plainItem(w.nextId++, 'armour', armour) : null, charm: null };
    p.bag = []; p.cds = SKILLS.map(() => 0); p.leapT = 0; p.focus = '';
    p.max = maxHp(p); p.hp = p.max;
  }
  // The old things that were already brought down may stir again.
  const fallen: BossKind[] = (['greyjaw', 'chief', 'king'] as const).slice(0, Math.max(0, w.chapter - 1));
  for (const b of fallen) w.slain[b] = w.time;
  w.actors.push(...makeStationFolk(w.seed, new Set(w.actors.map((a) => a.name))));
}

/** Brings a world with five lands into the one with ten. Whoever had seen everything finds the next chapter waiting. */
function widen(w: World) {
  w.v = 4; w.grew = true; w.lit = []; w.deep = noDeep(); w.skyT = 12;
  for (const p of [...w.players, ...w.absent]) {
    p.mats = { ...noMats(), ...p.mats };
    if (p.pack) p.pack.mats = { ...noMats(), ...p.pack.mats };
    p.cds = SKILLS.map((_, i) => p.cds?.[i] ?? 0);
    p.shield = 0; p.shieldT = 0; p.riding = false; p.graceAt = 0;
  }
  // New things to strike come after the old ones, so those keep their numbers and what is left in them.
  const had = new Map(w.nodes.map((n) => [n.id, n]));
  makeNodes(w);
  w.nodes = w.nodes.map((n) => had.get(n.id) ?? n);
  w.actors.push(...makeStationFolk(w.seed, new Set(w.actors.map((a) => a.name)), true));
  // The board was written for a smaller world. Nobody has taken these, so nobody will miss them.
  fillBoard(w, true);
  for (const p of w.players) { const max = maxHp(p, w); if (p.hp >= p.max) p.hp = max; p.max = max; }
}

/** Returns null for anything that is not a world this version can read. */
export function parse(text: string): World | null {
  try {
    const w = JSON.parse(text) as World;
    const v = (w as { v?: number })?.v;
    const ok = w && (v === 2 || v === 3 || v === 4) && typeof w.seed === 'string' && /^EMB2-[A-Z0-9]{5}$/.test(w.seed) && Number.isFinite(w.time) && Number.isFinite(w.rng) && Array.isArray(w.actors) && w.actors.every((a) => a && typeof a.id === 'string' && Number.isFinite(a.x) && Number.isFinite(a.z) && a.rel && Array.isArray(a.memory)) &&
      Array.isArray(w.players) && w.players.every((p) => p && p.mats && Array.isArray(p.perks) && (v === 2 || (p.gear && Array.isArray(p.bag)))) && Array.isArray(w.quests) && Array.isArray(w.chronicle) && !!w.village && Array.isArray(w.burnt) &&
      Number.isFinite(w.chapter) && Number.isFinite(w.step) && Array.isArray(w.nodes) && Array.isArray(w.zones) && Array.isArray(w.built) && !!w.stories &&
      (v === 2 || (Array.isArray(w.ways) && Array.isArray(w.bounties) && !!w.opened && !!w.slain && !!w.camps)) &&
      (v !== 4 || (Array.isArray(w.lit) && !!w.deep && Number.isFinite(w.deep.best)));
    if (!ok) return null;
    w.events = []; w.plans ??= {}; w.ideas ??= []; w.absent ??= [];
    const m = makeMap(w.seed);
    if (v === 2) grow(w);
    if (v !== 4) widen(w);
    // The story starts a little earlier than it used to.
    if (!w.deeds) { w.stirred = true; if (w.chapter === 1) w.step++; }
    // Before anyone was keeping count, there were only good deeds. They are owed for those.
    w.deeds ??= {}; w.echoes ??= []; w.toll ??= 0;
    for (const p of [...w.players, ...w.absent]) { p.trust ??= Math.min(80, favoursDone(w) * 2 + w.built.length * 2); p.dread ??= 0; p.claimed ??= []; p.wanted ??= 0; p.edge ??= 0; p.riposteT ??= 0; }
    // Where things lie comes from the map, which may have been tidied since this was saved.
    for (const n of w.nodes) { const at = m.nodes[n.id - 1]; if (at) { n.x = at.x; n.z = at.z; } }
    for (const st of Object.values(w.stories)) if (st.at) dryOut(m.river, st.at, 1);
    return w;
  } catch { return null; }
}

function db(): Promise<IDBDatabase> {
  return new Promise((yes, no) => {
    const r = indexedDB.open('emberwick', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('worlds');
    r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error);
  });
}
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((yes, no) => {
    const t = d.transaction('worlds', mode), r = f(t.objectStore('worlds'));
    t.oncomplete = () => { d.close(); yes(r.result); }; t.onerror = () => { d.close(); no(t.error); };
  });
}
export const storeWorld = (w: World) => run('readwrite', (s) => s.put(serialize(w), 'slot')).then(() => true, () => false);
/** The saved world, nothing, or 'old' for one this version can no longer read. */
export const loadWorld = () => run<string | undefined>('readonly', (s) => s.get('slot') as IDBRequest<string | undefined>).then((t): World | 'old' | null => (t ? parse(t) ?? 'old' : null), () => null);
