/** What people say when they walk with you. The founders each have words of their own, by their place in `TALES`. */
import type { Job } from './types';

export interface RoadTalk {
  /** On setting out. */
  join: string;
  /** Now and then, when nothing is trying to kill you. */
  road: string[];
  /** When you get them back on their feet, and when they do it for you. */
  saved: string; saves: string;
}

export const ROAD: RoadTalk[] = [
  {
    join: 'Let me bank the stove. There. Lead on, and do not dawdle.',
    road: ['This soil is wasted on wolves.', 'He would have liked this road. He would have complained the whole way, but he would have liked it.', 'You walk like someone who skipped breakfast.', 'I brought seed. You never know where you will end up.'],
    saved: 'I thought I saw him. He told me to get up and stop fussing.', saves: 'Up. I have buried one already and I did not care for it.',
  },
  {
    join: 'An adventure! I shall need a new string. Never mind, I shall need a new song.',
    road: ['What rhymes with “certain death”? Do not say “bad breath”.', 'If anyone asks, I was at the front for this part.', 'I am humming so they hear us coming. Is that wrong?', 'Verse nine is all walking. Nobody will sing verse nine.'],
    saved: 'That was nearly a very short ballad.', saves: 'Get up! You cannot die in the second verse!',
  },
  {
    join: 'Good. I was going out there anyway. Now I have a witness.',
    road: ['Tracks. Two days old. Pity.', 'You hear that? Nothing. I hate nothing.', 'I named the fork. I am not telling you what.', 'You are all right. Do not make it a conversation.'],
    saved: 'Forty-one sheep, and it would have been a farmer. Hah.', saves: 'No. You do not get to stop. Up.',
  },
  {
    join: 'Me? Are you sure? Oh. All right. I will bring honey.',
    road: ['Sorry. I trod on your heel. Sorry.', 'There are wild hives up here. They sound cross. Good for them.', 'I am still frightened. I am just frightened further from home.', 'If I hum, it is not for the bees this time.'],
    saved: 'I am sorry. I am so sorry. Thank you. Sorry.', saves: 'Please get up. Please. There. Oh, there you are.',
  },
  {
    join: 'I have an axe, a bad knee and all afternoon.',
    road: ['Good stand of timber, that. Leave it be.', 'My knees knew about this hill before I did.', 'Whoever cut this road cut it lazy.', 'You have a sawyer’s patience, I will give you that.'],
    saved: 'Felled like a birch. Do not tell the young ones.', saves: 'Up you come. Mind your back. Lift with the legs.',
  },
  {
    join: 'You want me where you can see me. Clever. Fine.',
    road: ['Three ways out of this place. Four, if you can climb.', 'I know who made that cairn. We should not touch it.', 'You have not once asked where I learned to walk this quietly.', 'It is odd, being on this side of a road.'],
    saved: 'You came back. People do not usually come back.', saves: 'On your feet. I am not carrying your story home by myself.',
  },
  {
    join: 'One more march. Stay left of me. My right is slower than it was.',
    road: ['Eat when you stop. You will forget otherwise, and then you will be stupid.', 'I marched this road with ninety. Do not ask.', 'Watch the shoulders, not the blade.', 'Quiet. I like quiet. I never trust it, but I like it.'],
    saved: 'Not today, then. Fine. I had made my peace, too.', saves: 'I have carried better men further. Up.',
  },
  {
    join: 'With you? Out there? Yes. That was my outside voice, was it not? Yes!',
    road: ['I am guarding your back. It is a very reassuring back.', 'Did you hear a twig? I was the twig.', 'My helmet has turned round. Carry on. I can see through the ear.', 'I have not screamed once since the bridge. Has anyone noticed?'],
    saved: 'I was brave for a bit there. Did you see it? Tell me you saw it.', saves: 'I have you! I have you! I have no idea what I am doing, but I have you!',
  },
  {
    join: 'I swore an oath once. I will walk this one instead.',
    road: ['My order had a word for nights like this. It was not a polite word.', 'Do not thank me yet.', 'I used to count the steps to the door. Now I count yours.', 'You leave your left side open. I have been standing in it.'],
    saved: 'I left my post once. You did not leave yours.', saves: 'Rise. That is not a request, and I outrank you.',
  },
  {
    join: 'Travelling costs extra. For you, the first mile is free.',
    road: ['Do you know what this would fetch across the river? Neither do they.', 'I have priced everything you are wearing. Habit.', 'Never haggle with a man who is standing on a bridge.', 'I am not lost. I am early.'],
    saved: 'I saw my accounts flash before me. They balanced. Horrible.', saves: 'Up, up! You are my best customer, and nearly my only one!',
  },
  {
    join: 'Good. I am tired of only seeing the results.',
    road: ['Do not eat that. Or do, and tell me what happens.', 'Your pulse is up. Splendid. That is how we know.', 'I have a jar for that. I have a jar for most things.', 'Fascinating. No, keep walking. It is fascinating from here too.'],
    saved: 'Interesting. One does see a light. I must write that down.', saves: 'I am not losing this one. Breathe. Again. Good.',
  },
  {
    join: 'Somebody has to watch how you treat that blade. Hammer is packed. Off we go!',
    road: ['Hear that rattle? Third buckle. I will see to it when we stop.', 'Whoever forged those bars wants a talking to.', 'I hit things for a living. This is only a change of angle.', 'Good stone hereabouts. Terrible company.'],
    saved: 'Dented, not broken. I can work with dented.', saves: 'Up! I have put too many hours into that armour to leave it here!',
  },
];

/** For those who came later and have no story written down. */
export const ROAD_JOB: Record<Job, RoadTalk> = {
  farmer: { join: 'The turnips can mind themselves.', road: ['Never been this far. It is mostly weather, is it not?', 'I packed bread. I packed a lot of bread.', 'Back home this would be a field by now.'], saved: 'Thought I was compost.', saves: 'Come on, up you get, like a calf.' },
  woodcutter: { join: 'Let me get my good axe.', road: ['You could build a decent barn out of that.', 'I like it out here. Nobody asks for shelves.', 'If it comes at us, I will take the legs.'], saved: 'Timber, eh? Hah. Ow.', saves: 'Easy. On three. Three.' },
  guard: { join: 'Beats standing at a gate.', road: ['Stay close to me and they will come at me first. That is the plan. It is not a good plan.', 'I count four places I would hide. Do you?', 'My boots were not made for this. Neither was I.'], saved: 'I owe you a watch. I owe you all the watches.', saves: 'You are not dying on my watch. It looks bad.' },
  trader: { join: 'Half of whatever we find. A third. A tenth? Fine, for the walk.', road: ['They say there is money in caves. They never say whose.', 'I could sell this view.', 'That one had a purse. I heard it jingle.'], saved: 'Put it on my account.', saves: 'I do not give refunds. Up!' },
  healer: { join: 'I will bring the big bag.', road: ['Drink some water. No, water.', 'You favour that ankle. Do not argue.', 'I would sooner do this before than after.'], saved: 'Physician, et cetera.', saves: 'Look at me. Good. How many fingers? Close enough.' },
  smith: { join: 'The fire can wait. It is good at that.', road: ['Listen to it ring when you hit them. Lovely.', 'Tin. All of it. They should be ashamed.', 'Show me the edge on that. Hm. Hm!'], saved: 'Hammered flat, that is all.', saves: 'You are not finished until I say you are finished.' },
};
/** For the people from the camp. */
export const ROAD_OUTLAW: RoadTalk = {
  join: 'Finally. I was starting to whittle.',
  road: ['We should charge people for using this road. Did we use to charge people for using this road?', 'I know a shortcut. It is not shorter, but nobody will see us.', 'You ever just take a thing because it is Tuesday?', 'My mother thinks I am in cheese.', 'I could have been a smith. Too much standing still.', 'If we split up, I get the pack. That is only fair.'],
  saved: 'You came back. Nobody comes back. I will have to rethink some things.', saves: 'Not dying on my watch, boss. I would never hear the end of it.',
};
/** Said by anyone, once, on first walking into each of the lands with you. */
export const ROAD_LANDS = [
  'That is not mist between the trees. Do not touch it. Do not touch any of it.',
  'The ground just moved. Tell me that was me.',
  'I can see my own words. They look cold.',
  'It smells like the inside of a kettle.',
  'All these stones have names on them. Do not read them out.',
  'Oh. Oh, look at the colour of it. I did not know there was this much orange.',
  'Eleven ships. Who loses eleven ships?',
  'I would like it noted that the sky is throwing things at us.',
  'Somebody left it all running. Who would leave it running?',
  'Do not look up. I looked up.',
];
/** Said as something with a name comes into view. */
export const ROAD_BOSS = ['That is a great deal bigger than you said.', 'Right. Which end do I hit?', 'If this goes badly, I want it known it was your idea.', 'I am still here. I want you to remember that I am still here.'];
