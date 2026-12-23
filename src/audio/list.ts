/**
 * Every sound the game can play from a file, and the words it was made from. `npm run audio`
 * generates them into `files/`. A sound with no file falls back to the synth in `audio.ts`.
 *
 * sfx: one short sound. jingle: a short piece of music. loop: a bed that plays round and round,
 * made as a sound effect. music: the same, made as music.
 */
export type Sort = 'sfx' | 'jingle' | 'loop' | 'music';
export interface Spec {
  sort: Sort;
  /** How long to ask for, or for loops and music how long one turn lasts. */
  seconds: number;
  prompt: string;
  /** Loudness in the game, 1 being full. */
  vol: number;
  /** Takes of the same sound, so it does not repeat exactly. */
  takes?: number;
}

const sfx = (seconds: number, vol: number, prompt: string, takes = 1): Spec => ({ sort: 'sfx', seconds, vol, takes, prompt: `${prompt}. Video game sound effect, close, dry, no music, no voice-over` });
const jingle = (seconds: number, vol: number, prompt: string): Spec => ({ sort: 'jingle', seconds, vol, prompt: `${prompt}. Short fantasy RPG jingle, small folk ensemble, instrumental, ends cleanly` });
const loop = (vol: number, prompt: string): Spec => ({ sort: 'loop', seconds: 25, vol, prompt: `${prompt}. Continuous even background ambience, no music, no speech, no sudden loud events` });
const music = (vol: number, prompt: string): Spec => ({ sort: 'music', seconds: 60, vol, prompt: `${prompt}. Background music for a fantasy role-playing game in the style of a late 1990s console RPG, instrumental, loopable, steady from the first bar, no long intro, no fade out, no vocals` });

export const SOUNDS = {
  // Fighting
  'swing-blade': sfx(0.6, 0.55, 'A single sword swing whooshing through the air', 3),
  'swing-heavy': sfx(0.8, 0.6, 'A single heavy axe swing, deep slow whoosh', 2),
  'swing-quick': sfx(0.5, 0.5, 'A single very fast light dagger swipe', 2),
  hit: sfx(0.5, 0.75, 'A single weapon strike landing on a body, punchy meaty impact', 3),
  crit: sfx(0.8, 0.85, 'A single crushing critical weapon hit, bone crunch with a bright metallic ring', 2),
  hurt: sfx(0.6, 0.7, 'A single short grunt of pain from an adventurer taking a blow', 3),
  dodge: sfx(0.5, 0.5, 'A quick dodge roll, cloth and leather rustle with a soft whoosh', 2),
  arrow: sfx(0.6, 0.5, 'A single arrow flying past and thudding into the ground', 2),
  slam: sfx(1.2, 0.8, 'A giant ground slam, deep earth impact with scattering stones', 2),
  burst: sfx(1, 0.75, 'A fireball bursting, roaring flame impact'),
  'skill-leap': sfx(0.8, 0.7, 'A powerful leaping jump, rising rush of air'),
  'skill-bolt': sfx(0.8, 0.7, 'Casting a fire bolt, crackling magical flame launching'),
  'skill-whirl': sfx(1, 0.7, 'A spinning whirlwind attack, fast circling blade whooshes'),
  boss: sfx(2.2, 0.85, 'An enormous monster roaring a challenge, deep and menacing'),
  'die-beast': sfx(1, 0.6, 'A wolf yelping and falling as it dies', 2),
  'die-man': sfx(0.9, 0.55, 'A bandit groaning and collapsing to the ground'),
  'die-bones': sfx(1.1, 0.6, 'A skeleton collapsing into a clatter of dry bones with a faint ghostly sigh'),
  'die-crawler': sfx(0.9, 0.55, 'A giant insect creature screeching and squelching as it dies'),
  'die-big': sfx(2, 0.8, 'A huge beast groaning and crashing heavily to the ground'),

  // Walking and gathering
  'step-grass': sfx(0.5, 0.16, 'One single soft footstep on grass and earth', 3),
  'step-snow': sfx(0.5, 0.2, 'One single crunchy footstep in deep snow', 3),
  'step-wet': sfx(0.5, 0.18, 'One single squelching footstep in shallow swamp mud', 3),
  'gather-wood': sfx(0.6, 0.65, 'A single axe chop into a tree trunk, woody thunk', 3),
  'gather-stone': sfx(0.6, 0.6, 'A loud hard strike of an iron pickaxe on solid rock, sharp clank then small stones falling', 3),
  'gather-plant': sfx(0.6, 0.5, 'Plucking a leafy herb, soft snap and rustle', 2),
  pickup: sfx(0.5, 0.5, 'Picking up a small item into a leather satchel', 1),

  // Things and places
  coin: sfx(0.7, 0.5, 'A small handful of gold coins clinking into a pouch', 2),
  drink: sfx(1.2, 0.65, 'Uncorking a small bottle and drinking a potion, two gulps'),
  craft: sfx(1.4, 0.65, 'A blacksmith striking an anvil twice, bright ringing metal'),
  loot: sfx(0.9, 0.55, 'A found treasure, soft bright magical chime'),
  'loot-rare': sfx(1.8, 0.65, 'A rare legendary treasure revealed, shimmering rising magical chimes'),
  way: sfx(2.2, 0.65, 'An ancient standing stone awakening, deep hum blooming into a crystal chime'),
  travel: sfx(1.6, 0.65, 'Magical teleportation, rushing swirl of wind and sparkles'),
  raid: sfx(2.5, 0.75, 'A war horn blowing an alarm across a village, two long blasts'),
  click: sfx(0.5, 0.3, 'One sharp clear wooden knock, a menu button being pressed, loud', 1),

  // Moments
  quest: jingle(3, 0.5, 'A hopeful call to adventure on flute and lute, a new quest'),
  goal: jingle(3, 0.5, 'A bright little success phrase on lute and bells, a step completed'),
  done: jingle(4, 0.55, 'A warm triumphant quest complete fanfare'),
  level: jingle(4, 0.6, 'A joyful rising level up fanfare with horns and bells'),
  chapter: jingle(8, 0.65, 'A proud sweeping chapter complete fanfare with horns, strings and drums'),
  fail: jingle(4, 0.55, 'A sad falling phrase on a lone cello, something was lost'),
  down: jingle(4, 0.6, 'A grim sinking phrase with a low drum, the hero has fallen'),
  revive: jingle(3, 0.5, 'A gentle uplifting harp swell, back on your feet'),
  dawn: jingle(5, 0.45, 'A peaceful sunrise phrase on wooden flute'),
  night: jingle(5, 0.45, 'A hushed uneasy dusk phrase on low flute and harp'),

  // Beds of sound
  'amb-day': loop(0.35, 'Sunny countryside village outdoors, gentle breeze in trees, songbirds, distant farm sounds'),
  'amb-night': loop(0.3, 'Quiet night in the countryside, crickets, a distant owl, light wind'),
  'amb-thorn': loop(0.28, 'Deep dense old forest, creaking branches, strange insects, muffled wind'),
  'amb-mire': loop(0.4, 'Swamp, frogs croaking, bubbling black water, buzzing insects'),
  'amb-frost': loop(0.25, 'Freezing mountain snowfield, howling gusting wind'),
  'amb-cinder': loop(0.28, 'Volcanic wasteland, low rumbling, hissing steam vents, crackling embers, hot wind'),
  'amb-barrow': loop(0.28, 'Ancient burial hills, hollow moaning wind, faint distant chimes, desolate'),
  'amb-fire': loop(0.25, 'A loud roaring campfire very close to the microphone, steady flame roar with dense constant crackling'),

  // Music
  'music-title': music(0.5, 'Main title theme: a memorable wistful melody for a small village that remembers, wooden flute, lute, strings and soft hand drum, 90 bpm'),
  'music-village': music(0.35, 'A warm gentle daytime village theme, lute, recorder, light strings, unhurried, 96 bpm'),
  'music-night': music(0.3, 'A quiet nocturne for a village at night, harp, solo clarinet, soft pads, slow, 66 bpm'),
  'music-thorn': music(0.35, 'A mysterious old forest, plucked strings, low woodwinds, marimba, 80 bpm, minor key'),
  'music-mire': music(0.35, 'A murky drowned swamp, bass clarinet, dulcimer, deep slow drones, uneasy, 70 bpm'),
  'music-frost': music(0.35, 'A wide icy snowfield, sparse glassy bells, high sustained strings and a distant french horn, slow, 72 bpm'),
  'music-cinder': music(0.35, 'A scorched volcanic desert, frame drums, low brass, oud, tense and hot, 88 bpm'),
  'music-barrow': music(0.35, 'A haunted land of buried kings, organ drone, solo viola, faint wordless atmosphere, solemn, 60 bpm'),
  // Fights are constant, so this one stays in the background: it should still be welcome the hundredth time.
  'music-combat': music(0.3, 'Understated skirmish theme: soft hand drums, plucked lute and low strings in a gentle steady pulse, mellow wooden flute, restrained and warm, no brass, no horns, no cymbal crashes, no big climaxes, 100 bpm'),
  'music-boss': music(0.5, 'Epic boss battle theme, pounding war drums, heavy low brass, frantic strings, dire and heroic, 150 bpm'),
} satisfies Record<string, Spec>;

export type Name = keyof typeof SOUNDS;
