/** How each of the old things is announced, the first time you get close enough to regret it. */
import type { BossKind } from '../sim/types';

export const ENTRANCES: Record<BossKind, string> = {
  greyjaw: 'Eleven winters old, and never once hungry',
  chief: 'He counts everything that crosses the river',
  king: 'He was buried with his whole court. It was not enough',
  broodmother: 'Everything in this wood is one of hers',
  miremother: 'She has been waiting since before there was water',
  giant: 'The snow falls because he is walking',
  drake: 'The last of its kind, and it knows whose fault that is',
  regent: 'He never wore the crown. He only ever held it',
  hart: 'Every autumn that ever was, on four legs',
  wreckback: 'Eleven ships, and room for one more',
  roc: 'The storm is only what her wings leave behind',
  colossus: 'Eighty years without a day off',
  unlit: 'It has eaten the stars. You are next brightest',
};
