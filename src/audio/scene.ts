/** Which music and ambience suit where you are. No sound here, so it can be tested. */
import { landAt, makeMap } from '../sim/gen';
import { dist, isBoss, isNight, type Kind, type Point, type World } from '../sim/types';
import type { Name } from './list';

export interface Scene {
  music: Name;
  amb: Name | null;
  /** How loud the nearest hearth crackles, 0 to 1. */
  fire: number;
}

const LAND = {
  thorn: ['music-thorn', 'amb-thorn'], mire: ['music-mire', 'amb-mire'], frost: ['music-frost', 'amb-frost'],
  cinder: ['music-cinder', 'amb-cinder'], barrow: ['music-barrow', 'amb-barrow'],
  // The far lands carry on the tune of the land in front of them, under a different sky.
  gold: ['music-thorn', 'amb-day'], glass: ['music-mire', 'amb-mire'], storm: ['music-frost', 'amb-frost'],
  brass: ['music-cinder', 'amb-cinder'], star: ['music-barrow', 'amb-night'],
} as const satisfies Record<string, readonly [Name, Name]>;

export const TITLE: Scene = { music: 'music-title', amb: 'amb-day', fire: 0 };

export function sceneFor(w: World, me: Point, fighting: boolean): Scene {
  const m = makeMap(w.seed), land = landAt(m, me.x, me.z), night = isNight(w);
  const key = land?.land.key as keyof typeof LAND | undefined;
  const [music, amb] = key ? LAND[key] : night ? (['music-night', 'amb-night'] as const) : (['music-village', 'amb-day'] as const);
  const fireAt = Math.min(dist(me, { x: 0, z: 0 }), ...m.stations.map((s) => dist(me, s.at)));
  const boss = w.actors.some((a) => !a.dead && isBoss(a.kind) && dist(a, me) < 30);
  return { music: boss ? 'music-boss' : fighting ? 'music-combat' : music, amb, fire: Math.max(0, Math.min(1, (16 - fireAt) / 13)) };
}

/** What a falling creature sounds like. */
export function deathOf(kind: Kind): Name {
  const one = (...list: Kind[]) => list.includes(kind);
  if (one('hollow', 'revenant', 'shade', 'drowned', 'sentry', 'wasp', 'seer')) return 'die-bones';
  if (isBoss(kind) || one('yeti', 'golem', 'titan')) return 'die-big';
  if (one('wolf', 'dire', 'boar', 'frostwolf', 'stag', 'lion', 'harpy')) return 'die-beast';
  if (one('bandit', 'archer', 'villager', 'siren', 'hunter')) return 'die-man';
  return 'die-crawler';
}
