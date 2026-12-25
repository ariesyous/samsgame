# Emberwick

A free 3D role-playing game that runs in the browser, on computers and phones, alone or with friends. The village of Emberwick remembers what happens in it. Its people work, fall out, steal, help, desert and die whether you watch or not, and the dead stay dead.

## How it plays

You arrive in Emberwick and work through thirteen chapters. The first three happen in the valley around the village. The next five each open a land in the ring around it, and the last five open a far land behind each of those, through a pass at the back of the old boss's lair. Every land has its own waystation, people, monsters and boss.

| Chapter | Where | Ends with |
|---|---|---|
| 1. The Howling Wood | the valley | Old Greyjaw |
| 2. The Chief's Due | the valley | the bandit chief |
| 3. What Sleeps Below | the valley | the Hollow King |
| 4. Silk and Thorn | the Thornwood | the Broodmother |
| 5. The Drowned Parish | Mirefen | Grandmother Mire |
| 6. The Hoarfather | Frostreach | Hrimgar the Hoarfather |
| 7. Ash on the Wind | the Cinder Waste | Vyrakka, the Ash Drake |
| 8. The Pale Crown | the Barrowlands | the Pale Regent |
| 9. The Last Week of Autumn | the Amberwold | the Hart King |
| 10. Eleven Ships | the Glass Shore | Old Wreckback |
| 11. Mother of Weather | Stormcrag | Skarnhild, the Storm Roc |
| 12. The Last Shift | the Brassworks | the Foreman |
| 13. The Unlit | Starfall | the Unlit |

The story finishing does not end the world. The village goes on, bounties keep coming, each boss returns as a stronger echo two days after it falls, and the stairs under the ruins have no bottom. The next thing to do is always shown at the top left, with a gold arrow to where it is, whether or not there is a chapter left.

- **Fight.** Your weapon is a blade, axe, spear, maul or daggers, and each swings differently. Dodge just as a blow lands and your next hit is a sure critical. Blows and perfect dodges fill the blue bar, and when it is full your next third stroke is that weapon's own great one. Five skills open at levels 3, 6, 10, 20 and 42: Leap Strike, Ember Bolt, Whirlwind, Hearth Ward and Dawnfall. A gold ring marks who you are fighting, red rings mark the rest of their pack, and the top of the screen names them.
- **Gear up.** Weapon, helm, armour and charm, in five rarities, all shown on your hero. There is a tier for every land. Find it, buy it, or forge it from what you gather, then temper it up to +5, or further once you have been deep enough. A smith can also draw new bonuses for a thing you like. The **bag** holds 30 things to wear, sell or break down.
- **Go below.** From chapter 4 the door in the ruins opens on stairs with no last step. Pick a depth, see what is odd about it and what it pays, and hold the door against three waves. Every fifth depth has something with a name at the bottom, and lets every forge temper one step further, up to +15.
- **Mind the land.** The far lands have weather of their own: stampedes, geysers, lightning, steam and falling stars. It marks the ground first, and it never takes the last of your health. **Old lamps**, five to a land, make everyone 1% stronger for good and calm the land around them.
- **Explore.** The **map** shows the whole world. Walk up to a waystone to wake it, then travel there from anywhere. Look out for chests.
- **Take bounties** from a board at any hearth or waystation, three at a time.
- **Gather** by striking things, **brew** healing draughts, and **build** works that defend the village or help everyone: with the stables up, you ride wherever the road is quiet.
- **Level up** and pick one of three perks. Every eighth level brings a bigger choice, one that changes how you fight.
- **Walk together.** Anyone who likes you will come along if you ask, one at a time. A guard draws blows, a healer mends you, a smith cracks armour, a woodcutter swings wide, a farmer helps you heal and a trader finds more coin. If they go down you have twelve seconds to hold Use and get them up. If you go down, they can do the same for you.
- **Be trusted, or be feared.** Helping people earns Trust. Robbing them, taking tribute and worse earns Dread. They are kept apart, so you can have both, and each has five ranks that pay: gifts, prices, stronger friends and neighbours who join your big fights on one side; tribute, cheap goods, a bandit camp of your own and a crew on the other. Tribute and jobs from the camp count wherever the story asks for favours. No way of playing is the wrong one.
- **Sell up.** Any trader or smith buys gear. The counter lays out your bag with whatever you have outgrown already ticked, and one button sells the lot. Tap a thing to keep it for good, and undo the last sale if you change your mind.
- **Know who is who.** Traders, smiths and healers have a sign over their heads, and the same signs are on the maps and beside each waystone.
- **Help people.** Villagers and waystation folk have their own stories and favours, marked with a `!`.
- **Settle things.** Some mornings the village has something to ask at the hearth: a thief, a feud, strangers at the gate, a wedding. Every answer pays in its own way, and some come back days later.
- **Food, safety and morale** settle at a level that depends on who is working, what is built and how far the story has gone. Raided farms mean hunger, hunger means theft and desertion, fewer hands mean more raids. When morale is high, newcomers arrive. Raids grow with the story, show themselves at dusk and come after dark, with a button to take you straight home. A small card each morning says what happened overnight.
- **Death**: villagers die for good, and their quests with them. You wake by the hearth or a waystone, weakened. A friend, or whoever walks with you, can get you up first.
- The village never ends. If fewer than three villagers remain, newcomers move into the empty houses. If you emptied them yourself, outlaws who like your work do.

A **world seed** such as `EMB2-7KQ4M` fixes the valley, who lives where, their names and how they feel about each other. Friends using the same code get the same start.

## AI folk (optional)

The whole game works without this. With it, four villagers can speak and plan for themselves, and a Director writes extra missions from what has happened. Choose **AI folk** and sign in with [OpenRouter](https://openrouter.ai). You pay for your own use from your own credit. With the default model this should be a few cents an hour.

- The sign-in page offers a $2 limit and a 30-day end date for the key. The game also stops at a spending cap you set.
- The key stays in the tab unless you tick **Remember me**. Then it is kept in this browser's storage, which every site under the same domain can read. It never goes into a save or to a friend.
- In co-op only the host needs this.
- The model only suggests. `src/sim/orders.ts` checks every answer against what is possible before anything changes, so without it, or when it talks nonsense, the villagers follow their scripts.
- **Export AI pack** downloads the missions and lines it has written, with names swapped for roles. Commit the file as `public/content/pack.json` and every player gets them free.

## Playing together

Open the menu, choose **Play with friends** and send the code or link. Up to four can play. The host's browser runs the world, so it lasts only while the host has the game open. PeerJS's free public service introduces the browsers, which then connect directly, so players can see each other's internet address. Some school, office and mobile networks block this. Everyone needs the same version.

## Controls

| | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Move | WASD | Left stick | Left thumb |
| Look | Drag with either mouse button, or arrow keys | Right stick | Drag on the right |
| Zoom | Scroll wheel | | |
| Fight and gather | Left click or J | X or right trigger | Hit |
| Mark a foe | Click it | | Tap it |
| Skills | 1 to 5 | Left bumper, right bumper, left trigger, D-pad left, D-pad right | Leap, Bolt, Whirl, Ward, Dawn |
| Dodge | Space, Shift or right click | B | Dodge |
| Talk, pick up, forge, build, revive | E | A | Use |
| Drink a draught | Q | Y | Drink |
| Map | M | D-pad up | Map, or tap the little map |
| Bag | B or I | D-pad down | Bag |
| Quests / menu | Tab / Esc | Back / Start | On-screen buttons |

A click keeps the mouse inside the game, so it cannot wander onto another screen; Esc lets it out. Set **Mouse: free** in the menu to turn that off.

**Graphics** can be High or Low on the title screen. Phones start on Low. **Screen shake** can be turned off in the menu, and starts off if your device asks for less motion.

## Saving

The world is saved in your browser every few seconds. **Export save** writes it to a file, which you can keep or send to someone to carry on from. Saves from the three-chapter and eight-chapter versions carry over, hero and village included, and pick up at the next chapter. Heroes from before Trust and Dread are owed their bigger perks at once.

## Development

```
npm install
npm run dev      # play locally
npm test         # simulation, campaign, co-op and AI-gate tests
npm run build    # type check and build to dist/
```

- `src/sim` is the whole game with no graphics: `gen.ts` (seeds and the map), `lands.ts` (the ring of five lands and the five far ones), `hazards.ts` (weather, and the marks bosses put on the ground), `deep.ts` (the stairs under the ruins), `foes.ts` (monsters and bosses), `items.ts` (gear), `stats.ts` (skills and what gear adds up to), `world.ts` (walking, fighting and bosses), `rpg.ts` (chapters, perks, works, bounties and villager quests), `stories.ts` (the villagers), `life.ts` (deeds, village numbers, missions, raids), `company.ts` (whoever walks with you), `road.ts` (what they say on the way), `paths.ts` (Trust and Dread, tribute and the bandit camp), `choices.ts` (what the village asks), `arts.ts` (perfect dodges and great strokes), `scenes.ts` (the opening, escorts and sieges), `orders.ts` (the gate for player commands and AI).
- `tests/bot.ts` plays the whole campaign, kindly or cruelly, which is how the balance is checked. Each campaign has a test file of its own so that they run side by side. `tests/saves` holds worlds from the eight-chapter version, to prove they still open.
- `src/ai` talks to OpenRouter. `src/net` is co-op: only the host simulates. `src/render` draws a small picture and scales it up with hard pixels.

All art is built in code.

### Sound

The menu has a volume slider each for music and for effects, which includes ambience and jingles.

Music, ambience and effects are generated with [ElevenLabs](https://elevenlabs.io) from the descriptions in `src/audio/list.ts` and kept in `src/audio/files`. A sound with no file is synthesised in code instead. To make new ones, put `ELEVENLABS_API_KEY=...` in `.env.local` (never committed), install [ffmpeg](https://ffmpeg.org) and run:

```
npm run audio -- --dry-run         # what is missing, and roughly what it costs
npm run audio                      # make what is missing
npm run audio -- --redo hit coin   # ask for new takes
```

This needs Node 24. Music through the API needs a paid ElevenLabs plan.

## Deployment

Pushing to `main` runs the tests and publishes to GitHub Pages. In the repository settings, set Pages to deploy from **GitHub Actions** first. If the site moves, update `og:url` in `index.html`.
