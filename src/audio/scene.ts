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
  if (kind === 'hollow' || kind === 'revenant' || kind === 'shade') return 'die-bones';
  if (isBoss(kind) || kind === 'yeti') return 'die-big';
  if (kind === 'wolf' || kind === 'dire' || kind === 'boar' || kind === 'frostwolf') return 'die-beast';
  if (kind === 'bandit' || kind === 'archer' || kind === 'villager') return 'die-man';
  return 'die-crawler';
}
