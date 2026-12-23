/**
 * The twelve people who start every world. Each has a voice, a past and something they need from you.
 * The seed decides their names, and which of the same trade lives where.
 */
import type { Job, Res } from './types';

export type Task =
  | { k: 'bring'; res: Res; n: number }
  | { k: 'hunt'; foe: 'wolf' | 'bandit' | 'hollow' | 'dire'; n: number }
  | { k: 'fetch'; place: 'forest' | 'quarry' | 'ruins' | 'camp' | 'farm'; item: string };

export interface Part { ask: string; task: Task; remind: string; thanks: string; /** The chapter you must reach first. */ from: number }
export interface Tale {
  job: Job;
  /** Which names suit them, where their story says he or she. */
  g?: 'f' | 'm';
  traits: [string, string]; backstory: string; want: string; fear: string;
  hello: string;
  chat: string[];
  /** What they have to say about the trouble of each chapter. */
  news: [string, string, string, string];
  parts: Part[];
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
