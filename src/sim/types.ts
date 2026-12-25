/** Everything about a world is plain data, so it can be saved, sent to a friend and tested without graphics. */

/** Seconds per simulation step, and seconds in one in-game day. */
export const TICK = 1 / 30;
export const DAY = 360;
export const MAX_PLAYERS = 4;
/** The valley the story starts in. World seeds lay it out exactly as they always have. */
export const VALLEY = 92;
/** The edge of the ring of five lands around the valley, where the first mountains stand. */
export const RADIUS = 250;
/**
 * The far lands: a round country behind each lair, reached by one pass through the mountains.
 * All but `r`, its size, are distances from the hearth.
 */
export const FAR = { gate: 251, inner: 266, station: 304, centre: 360, lair: 418, r: 94, pass: 6.5 } as const;
/** The outermost mountains. */
export const EDGE = 470;

export const Btn = { Attack: 1, Dodge: 2, Use: 4, Potion: 8, Skill1: 16, Skill2: 32, Skill3: 64, Skill4: 128, Skill5: 256 } as const;
export const ALL_BUTTONS = 511;
export interface Input { mx: number; mz: number; buttons: number }
export const NO_INPUT: Input = { mx: 0, mz: 0, buttons: 0 };

export interface Point { x: number; z: number }

export type Side = 'village' | 'bandit' | 'wild';
export const BOSSES = ['greyjaw', 'chief', 'king', 'broodmother', 'miremother', 'giant', 'drake', 'regent', 'hart', 'wreckback', 'roc', 'colossus', 'unlit'] as const;
export type BossKind = (typeof BOSSES)[number];
export type MobKind =
  | 'wolf' | 'dire' | 'bandit' | 'archer' | 'hollow'
  | 'boar' | 'spider' | 'bogling' | 'spitter' | 'frostwolf' | 'yeti' | 'wisp' | 'imp' | 'cinder' | 'revenant' | 'shade'
  | 'stag' | 'lion' | 'crab' | 'siren' | 'drowned' | 'harpy' | 'golem' | 'wasp' | 'sentry' | 'voidling' | 'seer' | 'titan' | 'hunter';
export type Kind = 'villager' | MobKind | BossKind;

export const JOBS = ['farmer', 'woodcutter', 'guard', 'trader', 'healer', 'smith'] as const;
export type Job = (typeof JOBS)[number];

export const RES = ['wood', 'stone', 'iron', 'herb', 'pelt', 'shard', 'silk', 'scale', 'frost', 'obsidian', 'bone', 'amber', 'coral', 'storm', 'brass', 'star'] as const;
export type Res = (typeof RES)[number];
export type Mats = Record<Res, number>;
export const noMats = () => Object.fromEntries(RES.map((r) => [r, 0])) as Mats;

export const SLOTS = ['weapon', 'helm', 'armour', 'charm'] as const;
export type Slot = (typeof SLOTS)[number];
export const WEAPON_TYPES = ['sword', 'axe', 'spear', 'hammer', 'daggers'] as const;
export type WeaponType = (typeof WEAPON_TYPES)[number];
export const AFFIXES = ['might', 'life', 'crit', 'haste', 'swift', 'leech', 'focus', 'luck'] as const;
export type Affix = (typeof AFFIXES)[number];
/** One thing you can carry and wear. */
export interface Item {
  id: number; slot: Slot;
  /** Weapons only. */
  type?: WeaponType;
  /** 0 to 13, roughly the chapter it belongs to. */
  tier: number;
  /** 0 common, 1 fine, 2 rare, 3 epic, 4 legendary. */
  rarity: number;
  /** Times tempered at a forge. */
  plus: number;
  affix: [Affix, number][];
  /** Which named treasure this is, if it is one. */
  unique?: string;
  /** Marked by its owner to be kept, so it is never sold or broken down along with the rest. */
  keep?: boolean;
  /** Whose it was. What someone who walked with you leaves behind. */
  of?: string;
}
export type Gear = Record<Slot, Item | null>;

export interface Persona { traits: string[]; backstory: string; want: string; fear: string }

export interface Actor extends Point {
  id: string; name: string; kind: Kind; side: Side;
  job?: Job;
  /** AI folk are the ones a model may speak and plan for. Without a model they act on scripts like anyone else. */
  ai: boolean;
  persona?: Persona;
  /** Which written story is theirs. Newcomers have none. */
  story?: number;
  /** Set for folk who live at a waystation out in one of the lands. The waystone keeps them safe. */
  land?: number;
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
  /** Bosses and big brutes: what they are about to do, how long until they may again, and how often they have called for help. */
  act?: 'swing' | 'slam' | 'charge' | 'volley'; cd?: number; called?: number;
  /** Monsters that live together, so they can be named as a group and wake each other. */
  pack?: number;
  /** A bigger, meaner one of its kind. */
  elite?: boolean;
  /** The bounty that is paid for this one. */
  bounty?: number;
  /** Above 0 while this one has been roused and looks further for its foe. */
  angry?: number;
  /** One that has grown past its kind: the level it stands at, and how much harder it hits for it. */
  lvl?: number; might?: number;
  /** Came up through the door in the ruins. It wants the heroes and nobody else. */
  deep?: boolean;
  /** The player they are walking with, as "p:Name", and the health they had before they set out. */
  with?: string; base?: number;
  /** Seconds left in which someone who walks with you can still be got up, how far along that is, and who put them down. */
  downT?: number; reviveT?: number; felled?: string;
  /** Who their next blow is for. */
  aim?: string;
  /** World time when they last got you back on your feet. */
  saved?: number;
  /** Seconds until they next have something to say on the road, and how much of it they have said. */
  hushT?: number; told?: number;
  /** Here for one fight only, and going home after it. */
  aid?: boolean;
  /** Has paid up at least once. While `stand` is set they are fighting that player over it, and will give in rather than die. */
  robbed?: boolean; stand?: string;
  /** One of the people from over the river, and whether they keep the camp running. */
  outlaw?: boolean; crew?: boolean;
  /** The player this hunter was paid to find, as "p:Name", and the coin that goes with the one who leads them. */
  hunts?: string; purse?: number;
  /** What they are there for, in something the story has staged. */
  part?: 'caller' | 'pins' | 'ward' | 'siege';
  /** On fire: for how long, how much of it a second, and whose doing it was. */
  fireT?: number; fireD?: number; fireBy?: string;
  /** Seconds for which its armour is cracked, so everything hurts it more. */
  crackT?: number;
}

export interface Player extends Point {
  slot: number; name: string;
  facing: number; hp: number; max: number;
  atkT: number; atkCd: number; chain: number; chainT: number; struck: boolean;
  dodgeT: number; dodgeCd: number; dx: number; dz: number;
  hurtT: number; invuln: number; weakT: number; potionT: number;
  /** How near you are to your weapon's great stroke, out of 100, and how long the next blow is sure to tell. */
  edge: number; riposteT: number;
  /** Harm a ward will still take for you, and how long it lasts. */
  shield: number; shieldT: number;
  /** On the open road with no foe about, on a horse from the stables. */
  riding: boolean;
  /** World time when the stars may next catch you as you fall. */
  graceAt: number;
  /** Above 0 while lying on the ground, waiting for a friend or for death. */
  downT: number; reviveT: number;
  coin: number; potions: number; mats: Mats;
  gear: Gear; bag: Item[];
  /** What went in the last sale and what it fetched, in case you want it back. */
  sold?: { items: Item[]; coin: number };
  xp: number; level: number;
  /** Perks and charms owned, one entry each time taken. */
  perks: string[];
  /** Three perks to choose between, and how many more choices are waiting. */
  offer: string[]; pending: number;
  /** Seconds until each skill is ready, and how long the current one is still carrying you. */
  cds: number[]; leapT: number;
  /** The foe you have picked out, if any. */
  focus: string;
  /** What people make of you: good done, and fear earned. The ranks of each that have paid out, like "trust2". */
  trust: number; dread: number; claimed: string[];
  /** How badly somebody wants you caught. At 3, hunters set out. */
  wanted: number;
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

/** A posting on the board by the hearth. There are always more. */
export interface Bounty {
  id: number; kind: 'cull' | 'elite' | 'gather' | 'shake' | 'raid';
  /** From the board at the bandit camp. */
  camp?: boolean;
  title: string;
  foe?: MobKind; res?: Res;
  /** For a named beast: where it lurks and what it is called. */
  spot?: Point; name?: string;
  need: number; have: number;
  coin: number; xp: number; tier: number; rarity: number;
  taken: boolean;
}

export const VERBS = ['work', 'befriend', 'quarrel', 'gift', 'help', 'steal', 'patrol', 'feast', 'rumor', 'attack', 'desert'] as const;
export type Verb = (typeof VERBS)[number];
export interface Plan { verb: Verb; target: string; say: string }

export interface Entry { day: number; text: string; tone: 'good' | 'bad' | 'info' }

export type NodeKind = Exclude<Res, 'pelt'>;
/** Something that can be struck for materials. It comes back a while after it is used up. */
export interface Node extends Point { id: number; kind: NodeKind; left: number; back: number }
/** A patch of ground about to be hit: stand clear. `fx,fz` is where an arrow flies from. What is 'sky' falls out of it, and what the land does is 'land'. */
export interface Zone extends Point { r: number; t: number; dur: number; damage: number; kind: 'slam' | 'arrow' | 'bolt' | 'sky' | 'land' | 'dawn'; fx: number; fz: number; side: Side; by: string }
/** Something the village is waiting for you to settle, and who it is about. */
export interface Choice { kind: string; who: string[]; until: number }
/** Something you settled that is not done with you yet. `by` is "p:Name". */
export interface Echo { kind: 'mended' | 'grudge' | 'cache' | 'thanks' | 'named' | 'trained'; who: string; name: string; by: string; due: number }
/** Something the story is staging: who it is about and where, how far on it is, and how long until the next thing. `gate` is what is left of it, out of 100. */
export interface Scene { k: 'shout' | 'walk' | 'hold'; who?: string; land?: number; n: number; t: number; gate?: number }
/** Where each villager's own quest has got to: 0 to ask, 1 doing, 2 to ask again, 3 doing, and so on. */
export interface Story { stage: number; have: number; at?: Point; carrier?: number }

export type EvKind = 'swing' | 'hit' | 'hurt' | 'dodge' | 'die' | 'coin' | 'quest' | 'done' | 'fail' | 'dawn' | 'night' | 'raid' | 'down' | 'revive' | 'say' | 'toast'
  | 'lamp' | 'ward' | 'deep' | 'gather' | 'level' | 'goal' | 'chapter' | 'boss' | 'arrow' | 'slam' | 'craft' | 'drink' | 'won' | 'loot' | 'skill' | 'way' | 'travel' | 'mend' | 'rank' | 'perfect' | 'art';
export interface Ev extends Point { k: EvKind; text?: string; slot?: number; id?: string; n?: number; fx?: number; fz?: number; crit?: boolean }

/** A trip down through the door in the ruins. Each depth is a few waves, then something large. */
export interface Deep {
  /** The deepest anyone here has cleared. */
  best: number;
  /** The depth being fought now, or 0. */
  now: number;
  wave: number; waveT: number;
  /** What is odd about it this time. */
  twist: Twist;
}
export const TWISTS = ['none', 'swift', 'crowded', 'broken', 'champions'] as const;
export type Twist = (typeof TWISTS)[number];

export interface World {
  v: 4;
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
  /** The campaign: the chapter, and the step within it. Past the last chapter the world simply goes on. */
  chapter: number; step: number;
  /** Foes brought down towards the current step. */
  tally: number;
  nodes: Node[];
  zones: Zone[];
  /** Defences and works the players have raised. */
  built: string[];
  /** Villager id to how far their story has gone. */
  stories: Record<string, Story>;
  /** The long night: which wave is coming at the village, and how long until the next. */
  wave: number; waveT: number;
  /** Waystones that have been woken. */
  ways: string[];
  bounties: Bounty[];
  /** Lamps lit in the far lands, by their place on the map. */
  lit: number[];
  deep: Deep;
  /** Seconds until a far land does its worst again. */
  skyT: number;
  /** Chest index, and merchant's goods already bought, to the time they come back. */
  opened: Record<string, number>;
  /** Boss to the world time it last fell, so its echo can rise. */
  slain: Partial<Record<BossKind, number>>;
  /** Camp index to the world time it fills again. */
  camps: Record<number, number>;
  scene?: Scene;
  /** Ticks up whenever something slow-changing does, so co-op only resends it then. */
  rev: number;
  spawnT: number; towerT: number; raidDay: number; duskDay: number;
  /** What has been done that the story takes in place of favours: 'home', or a land's number. */
  deeds: Record<string, number>;
  /** What the village is asking, what you last told it, and what has yet to come of it. */
  choice?: Choice; settled?: { title: string; text: string }; echoes: Echo[];
  /** Raiders seen at dusk, and when they reach the farms. `lead` is somebody with a grudge. */
  coming?: { at: number; n: number; lead?: string };
  /** How many the raiders have killed tonight. */
  toll: number;
  /** Whoever sits in the chief's old chair, as "p:Name". The camp is open while someone does. */
  seat?: string;
  /** Set once when an older save is brought into a bigger world, or into one where people take sides. */
  grew?: boolean; stirred?: boolean;
  /** What just happened. Cleared every step. */
  events: Ev[];
}

export const day = (w: World) => Math.floor(w.time);
/** 0 at dawn, 0.5 around dusk, then night. */
export const hour = (w: World) => w.time - Math.floor(w.time);
export const isNight = (w: World) => hour(w) > 0.68;
/** The people of Emberwick itself. Waystation folk out in the lands are not counted among them. */
export const living = (w: World) => w.actors.filter((a) => !a.dead && a.side === 'village' && a.kind === 'villager' && a.land === undefined && a.part !== 'ward');
export const byId = (w: World, id: string) => w.actors.find((a) => a.id === id);
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const isBoss = (k: Kind): k is BossKind => (BOSSES as readonly Kind[]).includes(k);
