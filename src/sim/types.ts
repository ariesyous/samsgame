/** Everything about a world is plain data, so it can be saved, sent to a friend and tested without graphics. */

/** Seconds per simulation step, and seconds in one in-game day. */
export const TICK = 1 / 30;
export const DAY = 360;
export const MAX_PLAYERS = 4;
export const RADIUS = 92;

export const Btn = { Attack: 1, Dodge: 2, Use: 4, Potion: 8 } as const;
export interface Input { mx: number; mz: number; buttons: number }
export const NO_INPUT: Input = { mx: 0, mz: 0, buttons: 0 };

export interface Point { x: number; z: number }

export type Side = 'village' | 'bandit' | 'wild';
export type Kind = 'villager' | 'wolf' | 'dire' | 'bandit' | 'archer' | 'hollow' | 'greyjaw' | 'chief' | 'king';
export const BOSSES: Kind[] = ['greyjaw', 'chief', 'king'];
export const JOBS = ['farmer', 'woodcutter', 'guard', 'trader', 'healer', 'smith'] as const;
export type Job = (typeof JOBS)[number];

export const RES = ['wood', 'stone', 'iron', 'herb', 'pelt', 'shard'] as const;
export type Res = (typeof RES)[number];
export type Mats = Record<Res, number>;
export const noMats = (): Mats => ({ wood: 0, stone: 0, iron: 0, herb: 0, pelt: 0, shard: 0 });

export interface Persona { traits: string[]; backstory: string; want: string; fear: string }

export interface Actor extends Point {
  id: string; name: string; kind: Kind; side: Side;
  job?: Job;
  /** AI folk are the ones a model may speak and plan for. Without a model they act on scripts like anyone else. */
  ai: boolean;
  persona?: Persona;
  /** Which written story is theirs. Newcomers have none. */
  story?: number;
  facing: number;
  hp: number; max: number;
  dead: boolean;
  /** Seconds since death, for the fall and for clearing away wild things. */
  deadT: number;
  state: 'idle' | 'walk' | 'windup' | 'recover' | 'held' | 'charge';
  t: number; hurtT: number;
  /** Where they are wandering to, or where a blow is aimed. */
  tx: number; tz: number;
  home: Point; post: Point;
  /** How they feel about others, -100 to 100. Players are "p:Name". */
  rel: Record<string, number>;
  memory: string[];
  /** -100 wicked to 100 saintly. Moves with their deeds. */
  virtue: number;
  say: string; sayT: number;
  /** Part of tonight's raid. */
  raid?: boolean;
  /** A villager a player has picked a fight with, so blades can touch them. */
  provoked?: boolean;
  /** Bosses: what they are about to do, how long until they may again, and how often they have called for help. */
  act?: 'swing' | 'slam' | 'charge' | 'volley'; cd?: number; called?: number;
}

export interface Player extends Point {
  slot: number; name: string;
  facing: number; hp: number; max: number;
  atkT: number; atkCd: number; chain: number; chainT: number; struck: boolean;
  dodgeT: number; dodgeCd: number; dx: number; dz: number;
  hurtT: number; invuln: number; weakT: number; potionT: number;
  /** Above 0 while lying on the ground, waiting for a friend or for death. */
  downT: number; reviveT: number;
  coin: number; weapon: number; armour: number; potions: number; mats: Mats;
  xp: number; level: number;
  /** Perks and charms owned, one entry each time taken. */
  perks: string[];
  /** Three perks to choose between, and how many more choices are waiting. */
  offer: string[]; pending: number;
  pack: (Point & { coin: number; mats: Mats }) | null;
  prev: number;
  moving: boolean;
}

export interface Village { food: number; safety: number; morale: number }

export const QUEST_KINDS = ['hunt', 'rescue', 'retrieve', 'bounty', 'defend'] as const;
export type QuestKind = (typeof QUEST_KINDS)[number];
/** A passing mission: a raid, or one the Director has written. */
export interface Quest {
  id: number; kind: QuestKind; title: string; brief: string;
  giver: string;
  /** Who is held or hunted. */
  target: string;
  spot: Point;
  need: number; have: number; reward: number;
  /** World time, in days, by which it must be done. */
  due: number;
  state: 'open' | 'done' | 'failed';
  ai: boolean;
  /** Who is carrying the lost thing, by player slot. */
  carrier?: number;
}
export interface QuestIdea { kind: QuestKind; giver: string; target: string; title: string; brief: string }

export const VERBS = ['work', 'befriend', 'quarrel', 'gift', 'help', 'steal', 'patrol', 'feast', 'rumor', 'attack', 'desert'] as const;
export type Verb = (typeof VERBS)[number];
export interface Plan { verb: Verb; target: string; say: string }

export interface Entry { day: number; text: string; tone: 'good' | 'bad' | 'info' }

/** Something that can be struck for materials. It comes back a while after it is used up. */
export interface Node extends Point { id: number; kind: 'wood' | 'stone' | 'iron' | 'herb' | 'shard'; left: number; back: number }
/** A patch of ground about to be hit: stand clear. `fx,fz` is where an arrow flies from. */
export interface Zone extends Point { r: number; t: number; dur: number; damage: number; kind: 'slam' | 'arrow'; fx: number; fz: number; side: Side; by: string }
/** Where each villager's own quest has got to: 0 to ask, 1 doing, 2 to ask again, 3 doing, 4 finished. */
export interface Story { stage: number; have: number; at?: Point; carrier?: number }

export type EvKind = 'swing' | 'hit' | 'hurt' | 'dodge' | 'die' | 'coin' | 'quest' | 'done' | 'fail' | 'dawn' | 'night' | 'raid' | 'down' | 'revive' | 'say' | 'toast' | 'over'
  | 'gather' | 'level' | 'goal' | 'chapter' | 'boss' | 'arrow' | 'slam' | 'craft' | 'drink' | 'won';
export interface Ev extends Point { k: EvKind; text?: string; slot?: number; id?: string; n?: number; fx?: number; fz?: number }

export interface World {
  v: 2;
  seed: string;
  rng: number;
  /** Days since the world began. 1.25 is mid-morning on the first day. */
  time: number;
  nextId: number;
  actors: Actor[];
  players: Player[];
  /** Those who have left, so a friend who comes back keeps what they had. */
  absent: Player[];
  village: Village;
  quests: Quest[];
  chronicle: Entry[];
  /** What AI folk mean to do at the next dawn, and missions the Director has waiting. */
  plans: Record<string, Plan>;
  ideas: QuestIdea[];
  /** Indexes of buildings that have burned down, for good. */
  burnt: number[];
  /** The campaign: chapter 1 to 3, then 4 once it is won, and the step within the chapter. */
  chapter: number; step: number;
  nodes: Node[];
  zones: Zone[];
  /** Defences and works the players have raised. */
  built: string[];
  /** Villager id to how far their story has gone. */
  stories: Record<string, Story>;
  /** The long night: which wave is coming at the village, and how long until the next. */
  wave: number; waveT: number;
  /** Ticks up whenever something slow-changing does, so co-op only resends it then. */
  rev: number;
  over: boolean;
  spawnT: number; towerT: number; raidDay: number; duskDay: number;
  /** What just happened. Cleared every step. */
  events: Ev[];
}

export const day = (w: World) => Math.floor(w.time);
/** 0 at dawn, 0.5 around dusk, then night. */
export const hour = (w: World) => w.time - Math.floor(w.time);
export const isNight = (w: World) => hour(w) > 0.68;
export const living = (w: World) => w.actors.filter((a) => !a.dead && a.side === 'village');
export const byId = (w: World, id: string) => w.actors.find((a) => a.id === id);
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
