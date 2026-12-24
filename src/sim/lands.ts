/**
 * The lands outside the valley. Five lie in a ring around it, each beyond one of the valley's landmarks.
 * Behind each of those, through a pass in the mountains, is a far land. All ten have a waystation with a
 * waystone, camps of their own monsters, their own materials, and something old at the far end.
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
  tree: 'thorn' | 'willow' | 'snowpine' | 'charred' | 'dead' | 'maple' | 'palm' | 'crag' | 'pipe' | 'crystal';
  /** Haze and light while you are there. */
  fog: [number, number, number]; tint: [number, number, number];
  /** What drifts in the air. */
  mote: { color: number; fall: number };
  mobs: MobKind[];
  nodes: NodeKind[];
  boss: BossKind;
  /** Only the far lands have these. A far land's id is five more than that of the land it lies behind. */
  far?: Far;
}
export interface Far {
  /** What the place itself does to you now and then, and what it says first. */
  hazard: 'stampede' | 'geysers' | 'lightning' | 'steam' | 'stars'; warn: string;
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

  {
    id: 5, key: 'gold', name: 'The Amberwold', station: 'Harrowmere', level: 38, chapter: 9, beyond: 'forest',
    blurb: 'Grass to the shoulder, and it is always the last week of autumn.',
    ground: 0xc79f4c, patch: 0xb07f38, road: 0x94744e, trunk: 0x5a3c2c, leaf: [0xd06a2a, 0xe09a36, 0xb2452a], rock: 0xa08c74, tree: 'maple',
    fog: [0.93, 0.78, 0.55], tint: [1.06, 0.98, 0.86], mote: { color: 0xffa040, fall: 0.8 },
    mobs: ['stag', 'lion'], nodes: ['amber', 'wood', 'herb', 'bone'], boss: 'hart',
    far: { hazard: 'stampede', warn: 'The ground is drumming. The herd is coming through!' },
  },
  {
    id: 6, key: 'glass', name: 'The Glass Shore', station: 'Gullhaven', level: 42, chapter: 10, beyond: 'farm',
    blurb: 'White sand, warm pools, and wrecks that did not sink by themselves.',
    ground: 0xe4d9ba, patch: 0x6cc6c0, road: 0xc0ae88, trunk: 0x8a6a4c, leaf: [0x3fa892, 0x60bfa2, 0x2f8a86], rock: 0xc6d0cc, tree: 'palm',
    fog: [0.72, 0.89, 0.92], tint: [0.98, 1.03, 1.04], mote: { color: 0xffffff, fall: -0.15 },
    mobs: ['drowned', 'siren', 'crab'], nodes: ['coral', 'stone', 'scale', 'herb'], boss: 'wreckback',
    far: { hazard: 'geysers', warn: 'The pools are boiling. Get out of the ring!' },
  },
  {
    id: 7, key: 'storm', name: 'Stormcrag', station: 'Kitesrest', level: 46, chapter: 11, beyond: 'quarry',
    blurb: 'The weather was born up here and never moved out.',
    ground: 0x66727f, patch: 0x515c6c, road: 0x8f929c, trunk: 0x3c3e4c, leaf: [0x46607a, 0x5b7a90, 0x384e68], rock: 0x7c879c, tree: 'crag',
    fog: [0.42, 0.48, 0.60], tint: [0.88, 0.94, 1.08], mote: { color: 0xaad4ff, fall: 6 },
    mobs: ['harpy', 'golem'], nodes: ['storm', 'iron', 'stone', 'frost'], boss: 'roc',
    far: { hazard: 'lightning', warn: 'Your hair is standing up. Move!' },
  },
  {
    id: 8, key: 'brass', name: 'The Brassworks', station: 'Cogwell', level: 50, chapter: 12, beyond: 'camp',
    blurb: 'Nobody is left to give the orders, and it is still following them.',
    ground: 0x86674a, patch: 0x4c8272, road: 0x665850, trunk: 0xb07a3c, leaf: [0x58a48c, 0xc08a44, 0x3f7a6c], rock: 0xa87844, tree: 'pipe',
    fog: [0.70, 0.60, 0.45], tint: [1.05, 0.97, 0.86], mote: { color: 0xffe0a0, fall: -0.8 },
    mobs: ['wasp', 'sentry'], nodes: ['brass', 'iron', 'obsidian', 'stone'], boss: 'colossus',
    far: { hazard: 'steam', warn: 'The valves are opening. Watch the vents!' },
  },
  {
    id: 9, key: 'star', name: 'Starfall', station: 'The Orrery', level: 54, chapter: 13, beyond: 'ruins',
    blurb: 'The sky has been coming down here a piece at a time.',
    ground: 0x44386a, patch: 0x5c4686, road: 0x7a6c9a, trunk: 0x8f7fc8, leaf: [0x7fe0e8, 0xc49aff, 0xff9ad0], rock: 0x5e508c, tree: 'crystal',
    fog: [0.24, 0.18, 0.40], tint: [0.94, 0.90, 1.16], mote: { color: 0xfff2b0, fall: 0.5 },
    mobs: ['voidling', 'seer', 'titan'], nodes: ['star', 'shard', 'bone', 'herb'], boss: 'unlit',
    far: { hazard: 'stars', warn: 'Something bright is falling. Several somethings.' },
  },
];
/** The ring of five around the valley, and the five beyond it. */
export const RING = LANDS.filter((l) => !l.far);
export const FARLANDS = LANDS.filter((l) => l.far);
