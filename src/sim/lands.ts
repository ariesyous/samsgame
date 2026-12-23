/**
 * The five lands around the valley. Each lies beyond one of the valley's landmarks, has a waystation
 * with a waystone, camps of its own monsters, its own materials, and something old at the far end.
 */
import type { BossKind, MobKind, NodeKind } from './types';

export interface Land {
  id: number; key: string; name: string;
  /** The waystation's name. */
  station: string;
  blurb: string;
  level: number;
  /** The story chapter that sends you there. */
  chapter: number;
  /** The valley landmark it lies beyond. */
  beyond: 'forest' | 'farm' | 'quarry' | 'camp' | 'ruins';
  /** Ground, patches on it, roads, tree trunks and leaves, rocks. */
  ground: number; patch: number; road: number; trunk: number; leaf: number[]; rock: number;
  tree: 'thorn' | 'willow' | 'snowpine' | 'charred' | 'dead';
  /** Haze and light while you are there. */
  fog: [number, number, number]; tint: [number, number, number];
  /** What drifts in the air. */
  mote: { color: number; fall: number };
  mobs: MobKind[];
  nodes: NodeKind[];
  boss: BossKind;
}

export const LANDS: Land[] = [
  {
    id: 0, key: 'thorn', name: 'The Thornwood', station: 'Thornrest', level: 12, chapter: 4, beyond: 'forest',
    blurb: 'Old trees, close-set, strung with silk.',
    ground: 0x4a6b3c, patch: 0x3c5a34, road: 0x8a7450, trunk: 0x3e2c28, leaf: [0x2b4f36, 0x3b6238, 0x52633a], rock: 0x6c7068, tree: 'thorn',
    fog: [0.55, 0.68, 0.55], tint: [0.9, 1, 0.9], mote: { color: 0xd6f08a, fall: 0.4 },
    mobs: ['boar', 'spider'], nodes: ['silk', 'wood', 'herb', 'iron'], boss: 'broodmother',
  },
  {
    id: 1, key: 'mire', name: 'Mirefen', station: 'Stiltwater', level: 16, chapter: 5, beyond: 'farm',
    blurb: 'Black water, reeds and things that wait in both.',
    ground: 0x5d6b47, patch: 0x3f5a52, road: 0x7c6a4a, trunk: 0x514636, leaf: [0x6d8a4c, 0x7f8f52, 0x5a7a50], rock: 0x6f756a, tree: 'willow',
    fog: [0.62, 0.70, 0.62], tint: [0.92, 0.98, 0.9], mote: { color: 0xbfe8c0, fall: -0.2 },
    mobs: ['bogling', 'spitter'], nodes: ['scale', 'herb', 'wood', 'silk'], boss: 'miremother',
  },
  {
    id: 2, key: 'frost', name: 'Frostreach', station: 'Highwatch', level: 20, chapter: 6, beyond: 'quarry',
    blurb: 'Snow to the knee and a wind that names you.',
    ground: 0xdde6ee, patch: 0xc3d3e4, road: 0xa9a49c, trunk: 0x4f3c34, leaf: [0x3f6a68, 0x537f7a, 0xe6eef4], rock: 0x8b95a8, tree: 'snowpine',
    fog: [0.82, 0.88, 0.96], tint: [0.94, 0.98, 1.06], mote: { color: 0xffffff, fall: 1.6 },
    mobs: ['frostwolf', 'wisp', 'yeti'], nodes: ['frost', 'stone', 'iron', 'wood'], boss: 'giant',
  },
  {
    id: 3, key: 'cinder', name: 'The Cinder Waste', station: 'Kilnhold', level: 25, chapter: 7, beyond: 'camp',
    blurb: 'Where something slept hot for a very long time.',
    ground: 0x4c4044, patch: 0x362c34, road: 0x6a5a50, trunk: 0x24181c, leaf: [0x2e2026, 0x3a262a, 0xd8622a], rock: 0x3a3440, tree: 'charred',
    fog: [0.56, 0.32, 0.28], tint: [1.08, 0.88, 0.82], mote: { color: 0xff8a3a, fall: -0.9 },
    mobs: ['imp', 'cinder'], nodes: ['obsidian', 'iron', 'stone', 'shard'], boss: 'drake',
  },
  {
    id: 4, key: 'barrow', name: 'The Barrowlands', station: 'Last Lantern', level: 30, chapter: 8, beyond: 'ruins',
    blurb: 'Kings were buried here. Not all of them agreed to it.',
    ground: 0x6b6a72, patch: 0x565466, road: 0x8a8478, trunk: 0x6a6470, leaf: [0x8a8494, 0x6f6a80, 0x9a94a4], rock: 0x9a9aa8, tree: 'dead',
    fog: [0.46, 0.42, 0.60], tint: [0.88, 0.86, 1.04], mote: { color: 0xb48aff, fall: -0.4 },
    mobs: ['revenant', 'shade'], nodes: ['bone', 'shard', 'herb', 'stone'], boss: 'regent',
  },
];
