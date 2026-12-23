/**
 * The twelve people who start every world, and those who keep the waystations beyond it.
 * Each has a voice, a past and something they need from you.
 * The seed decides their names, and which of the same trade lives where.
 */
import type { Job, MobKind, Res } from './types';

export type Task =
  | { k: 'bring'; res: Res; n: number }
  | { k: 'hunt'; foe: MobKind; n: number }
  /** A lost thing: by a landmark in the valley, or out in one of the lands. */
  | { k: 'fetch'; place: 'forest' | 'quarry' | 'ruins' | 'camp' | 'farm' | 'thorn' | 'mire' | 'frost' | 'cinder' | 'barrow'; item: string };

export interface Part {
  ask: string; task: Task; remind: string; thanks: string; /** The chapter you must reach first. */ from: number;
  /** Later troubles pay on the spot, with a piece of gear. */
  gift?: { tier: number; rarity: number; coin: number };
}
export interface Tale {
  job: Job;
  /** Waystation folk: which land they live in. */
  land?: number;
  /** Buys, sells and has the run of a forge. */
  shop?: boolean;
  /** Which names suit them, where their story says he or she. */
  g?: 'f' | 'm';
  traits: [string, string]; backstory: string; want: string; fear: string;
  hello: string;
  chat: string[];
  /** What they have to say about the trouble of each chapter. */
  news: [string, string, string, string];
  parts: Part[];
  /** Paid once, when the first of their troubles are over. */
  reward: { coin?: number; potions?: number; perk?: string; text: string };
}

export const TALES: Tale[] = [
  {
    job: 'farmer', g: 'f', traits: ['patient', 'devout'], want: 'a harvest her husband would have been proud of', fear: 'an empty larder',
    backstory: 'Buried a husband the first winter and has farmed his plot alone since.',
    hello: 'You are new. Wipe your boots, the soil here is not yours yet.',
    chat: ['I talk to the barley. It listens better than my husband ever did, rest him.', 'Rain by the weekend. My knees are never wrong.', 'Eat something. You look like a rake with a sword.', 'Every seed is a small promise. I keep mine.'],
    news: ['Wolves in the wheat again. I found paw prints as wide as my hand.', 'Bandits took a whole cart of turnips. Turnips! Have they no shame?', 'The soil near the ruins has gone cold. Nothing sprouts there.', 'Listen. Birds. I had forgotten how loud they are.'],
    parts: [{ from: 1, ask: 'My husband’s hoe is still out in the far field where he dropped it. I could never bring myself to fetch it.', task: { k: 'fetch', place: 'farm', item: 'the old hoe' }, remind: 'It lies out by the far furrows. Mind the handle, it splinters.', thanks: 'Oh. It still has the shape of his hands. Here, I have been saving these draughts for someone worth it.' }],
    reward: { potions: 3, coin: 20, text: '3 healing draughts' },
  },
  {
    job: 'farmer', traits: ['cheerful', 'curious'], want: 'to write the song this village deserves', fear: 'being forgotten',
    backstory: 'Sold a good cow to buy a bad lute, and regrets nothing.',
    hello: 'A stranger! Do you rhyme? No? Nobody is perfect.',
    chat: ['What rhymes with Emberwick? Besides “ember-thick”. I used that.', 'I played for the cows last night. Two of them stayed.', 'If you die bravely, I promise at least four verses.', 'My turnips are doing poorly. My ballad is doing worse.'],
    news: ['A verse about the great grey wolf. All it needs is someone to beat it.', 'Bandit songs are the worst. No melody, all stabbing.', 'I hear humming from the ruins at night. It is in a minor key.', 'You. You are the chorus. I have decided.'],
    parts: [
      { from: 1, ask: 'I hid my lute in the forest so the wolves would enjoy it instead of my neighbours. Now I want it back.', task: { k: 'fetch', place: 'forest', item: 'a battered lute' }, remind: 'It is among the pines. Follow the smell of regret.', thanks: 'My darling! Three strings! That is more than I left you with.' },
      { from: 2, ask: 'A real song needs a real deed. Thin the bandits, and tell me how it sounded.', task: { k: 'hunt', foe: 'bandit', n: 4 }, remind: 'Four of them. I need four beats to the bar.', thanks: 'Magnificent. Take this: my grandmother swore singing it made her feet light.' },
    ],
    reward: { perk: 'song', coin: 25, text: 'Marching Song: you move faster' },
  },
  {
    job: 'farmer', traits: ['bitter', 'hot-headed'], want: 'every wolf in the valley dead', fear: 'the howling',
    backstory: 'Lost a whole flock in one night and has not slept properly since.',
    hello: 'If you are here to chat, don’t. If you are here to kill wolves, sit down.',
    chat: ['Forty-one sheep. I had names for thirty.', 'People say let it go. People still have sheep.', 'I sharpen this fork every evening. For nothing in particular.', 'You swing like a baker. Again, from the shoulder.'],
    news: ['The big one, the grey one. It looked at me. It remembered me.', 'Bandits are only wolves that complain.', 'Now the dead walk. Fine. Stab them too.', 'Quiet nights. I do not know what to do with my hands.'],
    parts: [
      { from: 1, ask: 'Six wolves. I want six, and I want to hear about each one.', task: { k: 'hunt', foe: 'wolf', n: 6 }, remind: 'The forest. They are not hard to find. That is the problem.', thanks: 'Good. Good. I slept an hour just thinking of it.' },
      { from: 2, ask: 'There are bigger ones deep in the trees now. Black-backed. Kill three.', task: { k: 'hunt', foe: 'dire', n: 3 }, remind: 'Deep forest. Three. Do not get bitten, it is tedious.', thanks: 'I can hear myself think. Here, my father’s trick: hit where it is already bleeding.' },
    ],
    reward: { perk: 'edge', coin: 30, text: 'Old Grudge: you hit harder' },
  },
  {
    job: 'farmer', g: 'f', traits: ['timid', 'generous'], want: 'her bees to survive the year', fear: 'being useless in a fight',
    backstory: 'Kept bees for a lord until his house burned, and saved only the hives.',
    hello: 'Oh! Careful. Not you. The bee. There is a bee on you.',
    chat: ['They can tell when you are frightened. So I hum.', 'I cannot fight. I can make very good honey. It has to count for something.', 'Sorry. I always apologise first, it saves time.', 'The queen is in a mood. We are all being very polite.'],
    news: ['The wolves knocked over a hive. They regretted it, I think.', 'Smoke from the camp makes the bees sleepy and me anxious.', 'My bees will not fly toward the ruins. Not one.', 'They swarmed this morning. The happy kind.'],
    parts: [{ from: 1, ask: 'My bees are sickly. Meadowmoss would mend them, but the meadows are where the teeth are. Could you bring six herbs?', task: { k: 'bring', res: 'herb', n: 6 }, remind: 'The little green tufts with white flowers. No rush. Some rush.', thanks: 'Listen to them! Take this honey. A spoonful does more than any potion.' }],
    reward: { perk: 'apothecary', potions: 2, text: 'Wild Honey: potions heal more' },
  },
  {
    job: 'woodcutter', g: 'm', traits: ['proud', 'loyal'], want: 'to see the old mill turn once more', fear: 'his hands giving out',
    backstory: 'Built half the roofs in Emberwick and remembers what each one cost.',
    hello: 'Mind the grain. Wood has a direction, and so should you.',
    chat: ['A tree takes eighty years. A fool takes it in ten minutes.', 'My knees say retire. My roof-beams say who else would do it?', 'Young ones hit a log like it insulted them. Let the weight do it.', 'I counted rings once till I fell asleep. Good day, that.'],
    news: ['Something big has been scratching the trunks, higher than my head.', 'Palisade stakes should be oak. They never listen to me about oak.', 'The wood from near the ruins will not burn. I do not like it.', 'I might carve something that is not a wall. Imagine.'],
    parts: [
      { from: 1, ask: 'The mill wheel has rotted through. Fetch me twelve good logs and it turns again.', task: { k: 'bring', res: 'wood', n: 12 }, remind: 'Twelve. Strike the fallen timber, not my good pines.', thanks: 'There she goes. Hear that? That is bread, that sound.' },
      { from: 2, ask: 'My best saw went missing up at the quarry. My father’s. Would you look?', task: { k: 'fetch', place: 'quarry', item: 'a long saw' }, remind: 'By the cut stone, where I ate my lunch and lost my senses.', thanks: 'Not a fleck of rust. You will have a sawyer’s back, lad. Stand like this.' },
    ],
    reward: { perk: 'stone', coin: 30, text: 'Sawyer’s Stance: you take less harm' },
  },
  {
    job: 'woodcutter', g: 'f', traits: ['sly', 'lonely'], want: 'to be trusted', fear: 'someone recognising her',
    backstory: 'Grew up in the bandit camp and walked out one night with nothing but an axe.',
    hello: 'You did not see me. All right, you did. What do you want?',
    chat: ['I count exits. Old habit. This village has too many.', 'They think I am quiet because I am shy. Let them.', 'You leave tracks like a cartload of geese.', 'Somebody shared their bread with me today. I did not know what to do.'],
    news: ['The chief keeps a wolf-skin on his chair. He did not kill the wolf.', 'I know how he fights. When he raises both arms, be somewhere else.', 'Even the camp is scared of that door. I was.', 'For once nobody is looking for me.'],
    parts: [
      { from: 1, ask: 'There is a locket. My mother’s. I left it at the camp, under the roots of the fire. I cannot go back.', task: { k: 'fetch', place: 'camp', item: 'a tin locket' }, remind: 'Across the bridge. Go quietly, or go armed.', thanks: 'You opened it? ...No. You did not. Nobody has ever not. Here. I will show you how I moved in the dark.' },
    ],
    reward: { perk: 'nimble', coin: 25, text: 'Night Step: you dodge sooner' },
  },
  {
    job: 'guard', g: 'm', traits: ['brave', 'patient'], want: 'one quiet watch before he dies', fear: 'sending the young ones first',
    backstory: 'Served in the border war and will not say which side.',
    hello: 'State your business. Good. Now state it like you mean it.',
    chat: ['Sleep when you can, eat when you can, run when you must.', 'I have buried better swordsmen than you. Also worse. Be worse and lucky.', 'A wall is just a friend who does not talk.', 'Dodge first. Heroes who trade blows are a short song.'],
    news: ['A wolf that size wants a spear line. We have you instead. Dodge its rush.', 'The chief was a soldier once. It shows. He will call for help when hurt.', 'I fought men. Nobody trained me for this.', 'Stand down? I would not know how.'],
    parts: [
      { from: 1, ask: 'The road needs clearing. Five bandits, and come back with all your fingers.', task: { k: 'hunt', foe: 'bandit', n: 5 }, remind: 'Quarry and camp. Five.', thanks: 'Tidy work. Sit. I will show you how to take a blow.' },
      { from: 2, ask: 'My old mail is past saving, but ten lumps of iron would armour the whole watch.', task: { k: 'bring', res: 'iron', n: 10 }, remind: 'Ore from the quarry. Ten.', thanks: 'They will live through this week because of you. So will you.' },
    ],
    reward: { perk: 'vigour', coin: 35, text: 'Veteran’s Lesson: more health' },
  },
  {
    job: 'guard', traits: ['timid', 'cheerful'], want: 'to be brave just once', fear: 'the dark of the forest',
    backstory: 'Joined the watch for the soup and stayed out of embarrassment.',
    hello: 'Halt! Sorry. Was that too loud? I have been practising.',
    chat: ['I am very good at guarding. Things near the soup.', 'Do you ever hear a noise and agree with it to leave you alone?', 'My helmet is two sizes big. It is for confidence.', 'I stabbed a shadow yesterday. It was mine.'],
    news: ['The grey wolf! I saw it! Mostly I saw the ground.', 'Bandits shout a lot. I find that very unfair, I cannot shout back.', 'Skeletons. Of course. Why would it be kittens.', 'I stood my watch all night. Awake! Ask anyone!'],
    parts: [{ from: 1, ask: 'I dropped my whistle running from the wolves. Without it I cannot call for help, which is my main move.', task: { k: 'fetch', place: 'forest', item: 'a tin whistle' }, remind: 'In the forest. Somewhere I was screaming.', thanks: 'You went in there on purpose? Right. Right! If you can, I can. Back to back from now on.' }],
    reward: { perk: 'warden', coin: 20, text: 'Shoulder to Shoulder: defenders hit harder' },
  },
  {
    job: 'guard', g: 'f', traits: ['proud', 'bitter'], want: 'to be worthy of the oath she broke', fear: 'what waits behind the sealed door',
    backstory: 'Was sworn to keep the door in the ruins shut, and left her post for one night.',
    hello: 'Do not ask where I learned to stand like this.',
    chat: ['An oath is a wall. One gap is enough.', 'The others sleep. I listen.', 'You fight well. Careless, but well.', 'I was someone once. She was insufferable.'],
    news: ['Wolves do not grow that large on mutton. Something is leaking.', 'The chief has been digging by the ruins. That is my fault too.', 'It is open. I will not pretend I do not know why.', 'Shut. Truly shut. I can put my sword down.'],
    parts: [
      { from: 2, ask: 'My order’s blade lies in the quarry where I threw it. I am not fit to fetch it.', task: { k: 'fetch', place: 'quarry', item: 'a sword wrapped in grey cloth' }, remind: 'Under the cut face. Do not unwrap it.', thanks: 'It does not burn my hand. Perhaps there is time yet.' },
      { from: 3, ask: 'The dead are walking out. Put six of them back to rest.', task: { k: 'hunt', foe: 'hollow', n: 6 }, remind: 'The ruins. Six. They were my brothers.', thanks: 'Take the oath from me. The third stroke carries its fire.' },
    ],
    reward: { perk: 'burn', coin: 40, text: 'Warden’s Fire: your third stroke bursts' },
  },
  {
    job: 'trader', traits: ['greedy', 'curious'], want: 'to pay off a man across the river', fear: 'being found out',
    backstory: 'Arrived with a cart of goods and a debt nobody here knows about.',
    hello: 'A customer! I can tell, you have the face of someone about to overpay.',
    chat: ['Everything is for sale. Some things twice.', 'I never cheat friends. I have been careful to have very few.', 'Pelts are up. Honour is down. I trade what moves.', 'Between us: the scales are fine. It is the weights.'],
    news: ['A pelt off that grey brute would set me up for life. Just saying.', 'The chief and I have... no. Never met him. Why?', 'The dead do not buy anything. This is very bad for business.', 'Trade is back. Prices are up. Life is good.'],
    parts: [
      { from: 1, ask: 'Five wolf pelts, no questions, and I will make it worth your while.', task: { k: 'bring', res: 'pelt', n: 5 }, remind: 'Five pelts. Holes reduce the value, by which I mean my gratitude.', thanks: 'Beautiful. Here is your cut, and it is a real cut, I checked twice.' },
      { from: 2, ask: 'All right. There is a ledger at the camp with my name in it. If it were to go missing from there...', task: { k: 'fetch', place: 'camp', item: 'a greasy ledger' }, remind: 'The camp. Do not read page nine.', thanks: 'Free. I am free. I will say this once: you have a better eye than mine. Use it.' },
    ],
    reward: { perk: 'scholar', coin: 90, text: '90 coin and Sharp Eye: more experience' },
  },
  {
    job: 'healer', g: 'f', traits: ['curious', 'devout'], want: 'to understand the sickness in the ground', fear: 'losing a patient she could have saved',
    backstory: 'Studied in the city until she asked one question too many.',
    hello: 'Hold still. No, you are fine. Habit.',
    chat: ['Most wounds want washing and patience. Nobody brings me patience.', 'I write everything down. Including you. “Reckless.”', 'Three leaves to a draught. The hut is always open.', 'If it turns green, come and see me. If it turns blue, run.'],
    news: ['Animals do not swell like that naturally. I want a sample. From a distance.', 'I have stitched four people this week. Please end the chief.', 'The hollows do not bleed. My notes are very upset.', 'For once, an empty sickbed. I do not know what to do with myself.'],
    parts: [
      { from: 1, ask: 'My stores are bare. Eight herbs, and I can treat whoever comes next, which will likely be you.', task: { k: 'bring', res: 'herb', n: 8 }, remind: 'Meadowmoss. Eight.', thanks: 'Perfect. These draughts are yours. Press the flask before you need it, not after.' },
      { from: 3, ask: 'The shards the dead leave behind hum. I need five to learn what drives them.', task: { k: 'bring', res: 'shard', n: 5 }, remind: 'Five ember shards from the ruins.', thanks: 'It is borrowed life. And it can be borrowed back. Let me show you.' },
    ],
    reward: { perk: 'leech', potions: 2, text: 'Borrowed Life: kills heal you' },
  },
  {
    job: 'smith', g: 'm', traits: ['proud', 'cheerful'], want: 'to forge one thing that outlives him', fear: 'fire he cannot control',
    backstory: 'Apprenticed to a master who took every credit, and left to earn his own.',
    hello: 'Ha! Look at that sword. No, do not. It is embarrassing for both of us. Bring me wood and hide.',
    chat: ['The forge is always hot. Use it whether I am here or not.', 'Iron from the quarry, patience from somewhere else.', 'I once made a nail so good they refused to hit it.', 'You bend it, I straighten it. That is our whole relationship.'],
    news: ['Kill that wolf and I will set its tooth in the doorframe.', 'The chief’s axe is mine. I made it. I was not asked politely.', 'Those shards want to be a blade. I can hear them asking.', 'Best thing I ever made, you carried. Do not let it go rusty.'],
    parts: [{ from: 1, ask: 'My forge floor is cracking. Ten good stones and I can bank the fire properly.', task: { k: 'bring', res: 'stone', n: 10 }, remind: 'Ten stones. The quarry, or any big boulder that looks smug.', thanks: 'Now that is a fire! I will let you in on the master’s one good secret: swing wide.' }],
    reward: { perk: 'cleave', coin: 25, text: 'Master’s Swing: a wider, longer strike' },
  },
];

/** For those who arrive later: no quest, but not all the same either. */
export const NEWCOMER_LINES = [
  'I heard this place was worth the walk. My feet disagree.', 'Where I came from, nobody said good morning. It is nice. Strange, but nice.', 'Is it always this lively, or did I pick a week?',
  'I can work. I would rather not fight. I expect I will do both.', 'They told me about the dead staying dead. Some comfort, that.', 'I am still learning who owes whom around here.',
  'Point me at the soup and I will be loyal forever.', 'My last village is ash. Let us not make it two.', 'You are the one they talk about? I expected taller.',
];

/* ───────────── what comes after ───────────── */

const gift = (tier: number, rarity: number, coin: number) => ({ tier, rarity, coin });

/** More troubles for the people of Emberwick, once the lands open. In the same order as the tales above. */
const LATER: Part[][] = [
  [{ from: 4, gift: gift(4, 2, 60), ask: 'The barley wants a new trick. They say spider silk keeps birds off the seed. Ten skeins, if you can stomach it.', task: { k: 'bring', res: 'silk', n: 10 }, remind: 'Silk, from the Thornwood. Ten. Wash your hands after.', thanks: 'Not one crow. He would have laughed. Take this, it has been in the chest too long.' }],
  [{ from: 5, gift: gift(5, 2, 90), ask: 'There is a ballad older than the village, carved on a stone somewhere in Mirefen. I want the rubbing.', task: { k: 'fetch', place: 'mire', item: 'a damp rubbing of a song' }, remind: 'In the fen. Listen for bad rhymes.', thanks: 'Forty verses, and thirty-nine about eels. Magnificent. Here, a patron gave me this. I was her favourite, briefly.' }],
  [{ from: 6, gift: gift(6, 3, 140), ask: 'Rime wolves. My cousin’s flock, up at Highwatch. You know what I want.', task: { k: 'hunt', foe: 'frostwolf', n: 10 }, remind: 'Frostreach. Ten. I will know if you round up.', thanks: 'Ten. I am going to buy a sheep. One. To start.' }],
  [{ from: 4, gift: gift(4, 2, 60), ask: 'Something has been at the hives. Great striped things, tusks on them. I hummed. It did not help.', task: { k: 'hunt', foe: 'boar', n: 8 }, remind: 'Tuskers, in the Thornwood. Please be careful. Sorry.', thanks: 'They can come out now. All forty thousand say thank you.' }],
  [{ from: 7, gift: gift(7, 3, 200), ask: 'I have roofed every house twice. I want to see one that fire cannot take. Obsidian, fourteen pieces.', task: { k: 'bring', res: 'obsidian', n: 14 }, remind: 'The Cinder Waste. Fourteen. Wear boots.', thanks: 'Look at that. My father would not believe it, and he believed in most things.' }],
  [{ from: 5, gift: gift(5, 3, 120), ask: 'Someone from the camp has followed me as far as the fen. They left a ring there for me to find. Bring it before I change my mind.', task: { k: 'fetch', place: 'mire', item: 'a ring knotted in reed' }, remind: 'Mirefen. Do not wear it.', thanks: 'My sister’s. So she got out too. ...You may have this. No, I insist. I am practising.' }],
  [{ from: 6, gift: gift(6, 3, 140), ask: 'One more watch. The brutes up at the pass killed a man I trained. Four of them.', task: { k: 'hunt', foe: 'yeti', n: 4 }, remind: 'Highwatch. Four. When both arms go up, you go away.', thanks: 'He would have liked you. He liked anyone who came back.' }],
  [{ from: 5, gift: gift(5, 2, 90), ask: 'I want to go to the fen. I am not going to the fen. Will you go to the fen? Eight boglings, and I will say I helped.', task: { k: 'hunt', foe: 'bogling', n: 8 }, remind: 'Eight. In my version I got three.', thanks: 'Three! Ha! ...Next time I might actually come. Not might. Might.' }],
  [{ from: 8, gift: gift(8, 3, 320), ask: 'My order did not only guard a door. The barrow guard were my brothers’ brothers. Let ten of them sleep.', task: { k: 'hunt', foe: 'revenant', n: 10 }, remind: 'The Barrowlands. Ten. Speak no names.', thanks: 'Then it is finished, what I left undone. I have not felt this light since I was someone else.' }],
  [{ from: 7, gift: gift(7, 2, 260), ask: 'Glass from the Waste sells in the city for more than this village. Twelve pieces, and we are both rich. One of us richer.', task: { k: 'bring', res: 'obsidian', n: 12 }, remind: 'Twelve. Do not ask what my cut is.', thanks: 'You are a partner now. That means I only cheat you a little.' }],
  [{ from: 6, gift: gift(6, 3, 140), ask: 'There is a moss under the snow that stops fever. I need the frost around it too. Ten crystals.', task: { k: 'bring', res: 'frost', n: 10 }, remind: 'Ten rime crystals, from Frostreach. Keep them cold.', thanks: 'Fever broke before I had the lid off. I am writing a paper. You are in the footnotes.' }],
  [{ from: 8, gift: gift(8, 3, 320), ask: 'One thing left to forge, to outlive me. I need the bones of kings. Sixteen. Ask them nicely.', task: { k: 'bring', res: 'bone', n: 16 }, remind: 'The Barrowlands. Sixteen.', thanks: 'There. They will be using that when nobody remembers my name, and that is exactly right.' }],
];
TALES.forEach((t, i) => t.parts.push(...LATER[i]));

/* ───────────── the waystations ───────────── */

interface Keeper { land: number; job: Job; g: 'f' | 'm'; traits: [string, string]; backstory: string; want: string; fear: string; hello: string; chat: string[]; after: string; parts: Part[]; reward: Tale['reward']; shop?: boolean }
const keeper = ({ after, chat, ...k }: Keeper): Tale => ({ ...k, chat, news: [chat[0], chat[1], chat[2], after] });

TALES.push(...[
  /* Thornrest */
  keeper({ land: 0, job: 'smith', g: 'f', shop: true, traits: ['patient', 'sly'], want: 'a forge that nothing creeps into', fear: 'eight legs', backstory: 'Set up shop in the Thornwood because the rent was nothing, and learned why.',
    hello: 'Customer. Living one, too. Forge is hot, prices are fair, door stays shut.', chat: ['I sleep with a hammer. It has been useful twice.', 'Silk makes a fine lining if you do not think about it.', 'You hear skittering, you tell me. Do not be polite.'], after: 'Since the Broodmother died I have had a full night’s sleep. Horrible. So much time.',
    parts: [{ from: 4, gift: gift(4, 2, 60), ask: 'My bellows are torn. Eight skeins of silk would patch them better than leather.', task: { k: 'bring', res: 'silk', n: 8 }, remind: 'Eight silk. The nests are not shy.', thanks: 'Hear that draw? First one is on the house. Not that one. This one.' }], reward: { coin: 40, potions: 2, text: '40 coin and 2 draughts' } }),
  keeper({ land: 0, job: 'guard', g: 'm', traits: ['brave', 'lonely'], want: 'to find the rest of his patrol', fear: 'finding them', backstory: 'Marched in with eleven others. Has been counting ever since.',
    hello: 'Lower your voice. The webs carry it.', chat: ['Twelve of us. I keep setting out the cups.', 'Boars come straight. Step aside late, not early.', 'She is out past the last web. I have seen the size of the doorway.'], after: 'I took the cups in. One is enough.',
    parts: [
      { from: 4, gift: gift(4, 2, 80), ask: 'The spiders took the road. Take it back. Ten of them.', task: { k: 'hunt', foe: 'spider', n: 10 }, remind: 'Ten. Watch above and below.', thanks: 'The road is a road again. Here, it was our sergeant’s.' },
      { from: 5, gift: gift(5, 3, 120), ask: 'Our standard is still out there, wrapped up like a supper. Bring it home.', task: { k: 'fetch', place: 'thorn', item: 'a silk-bound standard' }, remind: 'Deep in the wood. Cut it free gently.', thanks: 'Still has all its colours. So will I, one day.' },
    ], reward: { perk: 'keen', coin: 40, text: 'Patrol Sense: you strike true more often' } }),
  keeper({ land: 0, job: 'healer', g: 'f', traits: ['curious', 'cheerful'], want: 'to milk a thorn spider', fear: 'running out of jars', backstory: 'Came to study venom and stayed for the variety.',
    hello: 'Oh good, a volunteer! No? A visitor. Also fine.', chat: ['This one is harmless. This one I have not checked.', 'Venom is only medicine with poor manners.', 'The toads over in the fen are next. I have made a list.'], after: 'She left behind more silk than I can use in a life. I will try.',
    parts: [
      { from: 4, gift: gift(4, 2, 60), ask: 'Ten green things from under these trees. They have opinions about poison.', task: { k: 'bring', res: 'herb', n: 10 }, remind: 'Ten herbs.', thanks: 'Splendid. Drink this. It is mostly fine.' },
      { from: 6, gift: gift(6, 3, 140), ask: 'My journal went into the webs with my last assistant. The assistant resigned. The journal did not.', task: { k: 'fetch', place: 'thorn', item: 'a sticky journal' }, remind: 'Somewhere in the wood.', thanks: 'Page forty-one! All is not lost.' },
    ], reward: { perk: 'apothecary', potions: 3, text: 'Antivenom Notes: potions heal more' } }),

  /* Stiltwater */
  keeper({ land: 1, job: 'trader', g: 'm', shop: true, traits: ['greedy', 'cheerful'], want: 'dry socks', fear: 'the water getting higher', backstory: 'Sells eels, rope and anything that floats by.',
    hello: 'Welcome to Stiltwater! Mind the third plank. And the fourth.', chat: ['Everything here is slightly damp and very reasonably priced.', 'Toads spit. Pay attention to where the ground goes dark.', 'Grandmother Mire was here before the water was.'], after: 'Water has dropped a hand. I am selling the mud.',
    parts: [{ from: 5, gift: gift(5, 2, 100), ask: 'A crate of mine went for a swim. Fish it out and we are friends for life, or a week.', task: { k: 'fetch', place: 'mire', item: 'a waterlogged crate' }, remind: 'Out in the fen.', thanks: 'Still sealed! Still smells! Help yourself to the good shelf.' }], reward: { coin: 120, text: '120 coin' } }),
  keeper({ land: 1, job: 'woodcutter', g: 'f', traits: ['bitter', 'loyal'], want: 'her village back above the water', fear: 'forgetting the street names', backstory: 'Was reeve of a village that is now the bottom of a pond.',
    hello: 'You are standing where the chapel roof would be.', chat: ['Mill Lane was there. Baker’s Row, there. Reeds, now.', 'The boglings wear our spoons.', 'She pulls the water up around her like a blanket.'], after: 'I saw a chimney today. Just the top. I cried like a fool.',
    parts: [
      { from: 5, gift: gift(5, 2, 100), ask: 'Twelve boglings. They are living in my kitchen.', task: { k: 'hunt', foe: 'bogling', n: 12 }, remind: 'Twelve.', thanks: 'Quieter. I can almost hear the market.' },
      { from: 6, gift: gift(6, 3, 160), ask: 'The toads foul the wells that are left. Eight of them.', task: { k: 'hunt', foe: 'spitter', n: 8 }, remind: 'The spitting ones. Eight.', thanks: 'Clean water. Take my seal of office. Or what I kept it in.' },
    ], reward: { perk: 'stone', coin: 60, text: 'Fen Grit: you take less harm' } }),
  keeper({ land: 1, job: 'farmer', g: 'm', traits: ['devout', 'timid'], want: 'to hang a bell in the fen', fear: 'what rings back', backstory: 'A lay brother who took a wrong turning eleven years ago.',
    hello: 'Bless you. Are you real? The last three were not.', chat: ['At night there are lights. Do not follow the polite ones.', 'I say my prayers in order, so I notice if one goes missing.', 'She sings. That is the worst of it.'], after: 'The lights have gone home. I rather miss the green one.',
    parts: [
      { from: 5, gift: gift(5, 2, 90), ask: 'The bell clapper sank. I can hear it sometimes. Would you?', task: { k: 'fetch', place: 'mire', item: 'a mossy bell clapper' }, remind: 'Where the water is blackest.', thanks: 'Listen! Oh, that carries.' },
      { from: 7, gift: gift(7, 3, 220), ask: 'Fourteen toad scales would roof a chapel. A small one. Me-sized.', task: { k: 'bring', res: 'scale', n: 14 }, remind: 'Fourteen scales.', thanks: 'A roof. After eleven years, a roof.' },
    ], reward: { perk: 'focus', coin: 50, text: 'Quiet Mind: your skills return sooner' } }),

  /* Highwatch */
  keeper({ land: 2, job: 'smith', g: 'm', shop: true, traits: ['proud', 'patient'], want: 'a fire that stays lit', fear: 'the cold getting into the steel', backstory: 'The only smith who ever asked to be posted up here.',
    hello: 'Shut that wind out. Good. Now, what are we making?', chat: ['Cold iron shatters. Warm it in your coat first.', 'The brutes bring both arms down. Be elsewhere.', 'Hoarfather is not angry. That is how big he is.'], after: 'Spring came up the pass. Did not know it knew the way.',
    parts: [{ from: 6, gift: gift(6, 2, 120), ask: 'Ten stones for a windbreak, or this forge dies tonight.', task: { k: 'bring', res: 'stone', n: 10 }, remind: 'Ten stones.', thanks: 'Now she roars. Here, warm from the anvil.' }], reward: { coin: 60, potions: 2, text: '60 coin and 2 draughts' } }),
  keeper({ land: 2, job: 'guard', g: 'f', traits: ['proud', 'hot-headed'], want: 'the Hoarfather’s beard on her wall', fear: 'going home with nothing', backstory: 'Swore to kill the giant in a tavern, soberly, which is worse.',
    hello: 'You climbed all this way. Either brave or lost. Which?', chat: ['I have fought him three times. Lost three. Learning.', 'Wraiths throw cold where you stand. So do not stand.', 'My mother thinks I sell ribbons.'], after: 'I did not get the beard. I got to see it done. That will do. It will not do.',
    parts: [
      { from: 6, gift: gift(6, 2, 140), ask: 'Prove you can keep up. Twelve rime wolves.', task: { k: 'hunt', foe: 'frostwolf', n: 12 }, remind: 'Twelve.', thanks: 'You will do. Have my spare.' },
      { from: 7, gift: gift(7, 3, 220), ask: 'His brutes. Six of them. Then he has nobody.', task: { k: 'hunt', foe: 'yeti', n: 6 }, remind: 'Six brutes.', thanks: 'Six. I counted them twice to be sure I was not jealous. I am jealous.' },
    ], reward: { perk: 'edge', coin: 60, text: 'Giant’s Bane: you hit harder' } }),
  keeper({ land: 2, job: 'farmer', g: 'f', traits: ['generous', 'curious'], want: 'to grow one turnip in the snow', fear: 'the long dark', backstory: 'Has a glass house, a stubborn streak and no turnips yet.',
    hello: 'Come in quick, you are letting the warm out. All of it. There was not much.', chat: ['I talk to the seeds so they do not give up.', 'Something howls in harmony up here. I did not teach it that.', 'Snow keeps things. Sometimes things that should not be kept.'], after: 'A turnip! Small as a thumb. I have named it.',
    parts: [
      { from: 6, gift: gift(6, 2, 100), ask: 'The frost wraiths chill my glass till it cracks. Eight of them.', task: { k: 'hunt', foe: 'wisp', n: 8 }, remind: 'The floating cold ones.', thanks: 'Not a crack all night.' },
      { from: 7, gift: gift(7, 3, 200), ask: 'My grandmother’s seed tin went down with a sledge. It is out there under the white.', task: { k: 'fetch', place: 'frost', item: 'a frozen seed tin' }, remind: 'Where the snow lies deepest.', thanks: 'They are alive. Seventy years, and they are alive.' },
    ], reward: { perk: 'vigour', coin: 50, text: 'Warm Broth: more health' } }),

  /* Kilnhold */
  keeper({ land: 3, job: 'smith', g: 'f', shop: true, traits: ['cheerful', 'hot-headed'], want: 'to work glass that holds an edge', fear: 'the ground waking again', backstory: 'Figured a volcano was a forge with the roof off.',
    hello: 'Free heat! Best rent in the world. Do not sit on that, it is lava.', chat: ['Obsidian is sharp enough to shave a thought.', 'The knights used to be people. The armour did not notice they stopped.', 'The drake naps in the far crater. Loudly.'], after: 'Cooler already. I may have to light my own fire, like an animal.',
    parts: [{ from: 7, gift: gift(7, 2, 160), ask: 'Twelve lumps of good iron, and I will show you what this heat can do.', task: { k: 'bring', res: 'iron', n: 12 }, remind: 'Twelve iron.', thanks: 'Ha! Folded nine times. Ten. I lost count. Take it!' }], reward: { coin: 90, potions: 2, text: '90 coin and 2 draughts' } }),
  keeper({ land: 3, job: 'healer', g: 'm', traits: ['devout', 'patient'], want: 'to lay the burnt company to rest', fear: 'recognising a helm', backstory: 'Was their chaplain, and was late the day they marched.',
    hello: 'Peace. There is little of it going, but have some.', chat: ['I say their names. Ninety-one of them.', 'Imps are only mischief with a furnace inside.', 'The drake did not hate them. It hardly saw them.'], after: 'Ninety-one, and I reached the end without stopping.',
    parts: [
      { from: 7, gift: gift(7, 2, 160), ask: 'Ten of the burnt company still walk. Stand them down.', task: { k: 'hunt', foe: 'cinder', n: 10 }, remind: 'The ash knights. Ten.', thanks: 'Ten names, crossed with care.' },
      { from: 8, gift: gift(8, 3, 260), ask: 'Their muster roll fell where they did. I would have it whole.', task: { k: 'fetch', place: 'cinder', item: 'a scorched muster roll' }, remind: 'Out on the black ground.', thanks: 'Here is my own name, struck through by the captain. Deserved. Thank you.' },
    ], reward: { perk: 'leech', potions: 3, text: 'Last Rites: kills heal you' } }),
  keeper({ land: 3, job: 'trader', g: 'f', traits: ['sly', 'greedy'], want: 'a drake egg', fear: 'getting what she wants', backstory: 'Followed a rumour here and will not admit it was a bad one.',
    hello: 'You never saw me, and I never offered you anything.', chat: ['Everything here is worth something to somebody unwise.', 'Imps hoard. Imps also explode. Plan accordingly.', 'If there is an egg, it is half mine.'], after: 'No egg. There was shell. Old shell. I am not upset, this is ash in my eye.',
    parts: [
      { from: 7, gift: gift(7, 2, 240), ask: 'The imps have my purse. Fourteen of them, one of them has it.', task: { k: 'hunt', foe: 'imp', n: 14 }, remind: 'Fourteen imps.', thanks: 'Empty. The little swine spent it. Here, take this instead.' },
      { from: 8, gift: gift(8, 3, 400), ask: 'There is a shed scale near the crater as wide as a door. I want it.', task: { k: 'fetch', place: 'cinder', item: 'a great red scale' }, remind: 'Near the deep vents.', thanks: 'Beautiful. I am going to lie to so many people about this.' },
    ], reward: { perk: 'scholar', coin: 150, text: '150 coin and Sharp Eye: more experience' } }),

  /* Last Lantern */
  keeper({ land: 4, job: 'trader', g: 'm', shop: true, traits: ['cheerful', 'devout'], want: 'to keep the lantern lit', fear: 'running out of oil', backstory: 'Fourth keeper of the lantern. Will not discuss the other three.',
    hello: 'Welcome, welcome. Stay inside the light, please, for your own sake and my floors.', chat: ['Buy now. I have a feeling about later.', 'The shades aim for your feet. Keep them moving.', 'The Regent was crowned twice. The second time was nobody’s idea.'], after: 'I slept and the lantern stayed lit by itself. I think that is its way of saying thanks.',
    parts: [{ from: 8, gift: gift(8, 2, 240), ask: 'Oil comes from pressed herbs. Sixteen, and the light lives another year.', task: { k: 'bring', res: 'herb', n: 16 }, remind: 'Sixteen herbs.', thanks: 'Look at it burn. Take something from the back.' }], reward: { coin: 200, potions: 3, text: '200 coin and 3 draughts' } }),
  keeper({ land: 4, job: 'guard', g: 'f', traits: ['loyal', 'bitter'], want: 'to see the Regent unmade', fear: 'kneeling to him', backstory: 'Served the barrow kings for three hundred years and has had enough.',
    hello: 'You are warm. It has been some time.', chat: ['I remember him when he was only unpleasant.', 'They rise because he cannot bear to be alone.', 'Strike while the arms are raised or be gone when they fall.'], after: 'No voice calls me. I find I can simply stand here.',
    parts: [
      { from: 8, gift: gift(8, 3, 300), ask: 'Fourteen of the guard. They would thank you if they could.', task: { k: 'hunt', foe: 'revenant', n: 14 }, remind: 'Fourteen knights.', thanks: 'Fewer to answer him. Take my captain’s token.' },
      { from: 8, gift: gift(8, 4, 500), ask: 'And the shades who whisper for him. Twelve.', task: { k: 'hunt', foe: 'shade', n: 12 }, remind: 'Twelve shades.', thanks: 'Silence. This was my wedding gift. I shall not need it.' },
    ], reward: { perk: 'burn', coin: 80, text: 'Old Oath: your third stroke bursts' } }),
  keeper({ land: 4, job: 'woodcutter', g: 'm', traits: ['curious', 'lonely'], want: 'to read every gravestone', fear: 'reading his own name', backstory: 'A scholar with an axe, because the trees here argue.',
    hello: 'Shh. This one is just getting to the good part.', chat: ['Third dynasty. Terrible spelling.', 'The stones move at night. Only a little. To gossip.', 'Every king here thought he was the last word.'], after: 'I have written the ending. You are in it, spelled correctly.',
    parts: [
      { from: 8, gift: gift(8, 2, 200), ask: 'A tablet was carried off the great mound. Without it the whole chronicle is nonsense.', task: { k: 'fetch', place: 'barrow', item: 'a cracked stone tablet' }, remind: 'Among the far mounds.', thanks: '“Do not open.” Well. That explains a great deal.' },
      { from: 8, gift: gift(8, 3, 300), ask: 'I want samples. Eighteen of the old bones, for comparison.', task: { k: 'bring', res: 'bone', n: 18 }, remind: 'Eighteen.', thanks: 'Three hundred years of kings in one sack. They would be furious.' },
    ], reward: { perk: 'keen', coin: 100, text: 'Epitaphs: you strike true more often' } }),
]);

/** What the villagers have to say once the valley is safe and the lands have opened. By chapter, from the fourth. */
export const LANDS_NEWS = [
  'Did you hear? The road past the trees is open. Thornrest, they call it. Spiders, they also call it.',
  'A trader came up from the fen with wet boots and a strange look.',
  'Snow on the far peaks, and something up there walking around in it.',
  'The wind from past the river tastes of ash.',
  'The old stones beyond the ruins are lit at night. Somebody has to go and ask them to stop.',
  'You have been everywhere. Sit, and tell me which of it was worst.',
];
