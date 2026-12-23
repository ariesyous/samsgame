/** Worlds are kept in the browser's database, and can be written out to a file to share or keep. */
import type { World } from './types';

export const serialize = (w: World) => JSON.stringify({ ...w, events: [] });

/** Returns null for anything that is not a world this version can read. */
export function parse(text: string): World | null {
  try {
    const w = JSON.parse(text) as World;
    const ok = w && w.v === 2 && typeof w.seed === 'string' && /^EMB2-[A-Z0-9]{5}$/.test(w.seed) && Number.isFinite(w.time) && Number.isFinite(w.rng) && Array.isArray(w.actors) && w.actors.every((a) => a && typeof a.id === 'string' && Number.isFinite(a.x) && Number.isFinite(a.z) && a.rel && Array.isArray(a.memory)) &&
      Array.isArray(w.players) && w.players.every((p) => p && p.mats && Array.isArray(p.perks)) && Array.isArray(w.quests) && Array.isArray(w.chronicle) && !!w.village && Array.isArray(w.burnt) &&
      Number.isFinite(w.chapter) && Number.isFinite(w.step) && Array.isArray(w.nodes) && Array.isArray(w.zones) && Array.isArray(w.built) && !!w.stories;
    if (!ok) return null;
    w.events = []; w.plans ??= {}; w.ideas ??= []; w.absent ??= [];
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
