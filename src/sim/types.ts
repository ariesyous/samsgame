/** Everything about a world is plain data, so it can be saved, sent to a friend and tested without graphics. */

/** Seconds per simulation step, and seconds in one in-game day. */
export const TICK = 1 / 30;
export const DAY = 360;
export const MAX_PLAYERS = 4;
export const RADIUS = 92;

export const Btn = { Attack: 1, Dodge: 2, Use: 4 } as const;
export interface Input { mx: number; mz: number; buttons: number }
export const NO_INPUT: Input = { mx: 0, mz: 0, buttons: 0 };

export interface Point { x: number; z: number }

export type Side = 'village' | 'bandit' | 'wild';
export type Kind = 'villager' | 'bandit' | 'wolf' | 'chief';
export const JOBS = ['farmer', 'woodcutter', 'guard', 'trader', 'healer', 'smith'] as const;
export type Job = (typeof JOBS)[number];

export interface Persona { traits: string[]; backstory: string; want: string; fear: string }

export interface Actor extends Point {
  id: string; name: string; kind: Kind; side: Side;
  job?: Job;
  /** AI folk are the ones a model may speak and plan for. Without a model they act on scripts like anyone else. */
  ai: boolean;
  persona?: Persona;
  facing: number;
  hp: number; max: number;
  dead: boolean;
  /** Seconds since death, for the fall and for clearing away wild things. */
  deadT: number;
  state: 'idle' | 'walk' | 'windup' | 'recover' | 'held';
  t: number; hurtT: number;
  /** Where they are wandering to. */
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
}

export interface Player extends Point {
  slot: number; name: string;
  facing: number; hp: number; max: number;
  atkT: number; atkCd: number; chain: number; chainT: number; struck: boolean;
  dodgeT: number; dodgeCd: number; dx: number; dz: number;
  hurtT: number; invuln: number; weakT: number;
  /** Above 0 while lying on the ground, waiting for a friend or for death. */
  downT: number; reviveT: number;
  coin: number; blade: number; vigour: number;
  /** Id of the mission item being carried, or 0. */
  item: number;
  pack: (Point & { coin: number }) | null;
  prev: number;
  moving: boolean;
}

export interface Village { food: number; safety: number; morale: number }

export const QUEST_KINDS = ['hunt', 'rescue', 'retrieve', 'bounty', 'defend'] as const;
export type QuestKind = (typeof QUEST_KINDS)[number];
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
}
export interface QuestIdea { kind: QuestKind; giver: string; target: string; title: string; brief: string }

export const VERBS = ['work', 'befriend', 'quarrel', 'gift', 'help', 'steal', 'patrol', 'feast', 'rumor', 'attack', 'desert'] as const;
export type Verb = (typeof VERBS)[number];
export interface Plan { verb: Verb; target: string; say: string }

export interface Entry { day: number; text: string; tone: 'good' | 'bad' | 'info' }

export type EvKind = 'swing' | 'hit' | 'hurt' | 'dodge' | 'die' | 'coin' | 'quest' | 'done' | 'fail' | 'dawn' | 'night' | 'raid' | 'down' | 'revive' | 'say' | 'toast' | 'over';
export interface Ev extends Point { k: EvKind; text?: string; slot?: number; id?: string }

export interface World {
  v: 1;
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
  /** Ticks up whenever something slow-changing does, so co-op only resends it then. */
  rev: number;
  over: boolean;
  wolfT: number; raidDay: number; duskDay: number;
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
