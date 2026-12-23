# Emberwick

A free 3D role-playing game that runs in the browser, on computers and phones, alone or with friends. The village of Emberwick remembers what happens in it. Its people work, fall out, steal, help, desert and die whether you watch or not, and the dead stay dead.

## How it plays

You arrive in Emberwick and have about an hour's adventure ahead of you, in three chapters:

1. **The Howling Wood**: arm yourself, fence the village and hunt Old Greyjaw.
2. **The Chief's Due**: mine iron, forge mail and cross the river after the bandit chief.
3. **What Sleeps Below**: forge the Emberblade, ring the bell, survive the long night and end the Hollow King.

The next step is always shown at the top left, with a gold arrow to where it is.

- **Gather** wood, stone, iron, herbs, pelts and ember shards by striking things.
- **Forge** three tiers of blade and armour, **brew** healing draughts, and **build** a palisade, granary, watchtower, training yard and braziers that defend the village.
- **Level up** and pick one of three perks.
- **Help the villagers.** Twelve of them have their own story, voice and favour to ask, marked with a `!`, and each repays it with something useful. The chapters ask you to do some of these.
- **Food, safety and morale** feed each other. Raided farms mean hunger, hunger means theft and desertion, fewer hands mean more raids. When morale is high, newcomers arrive.
- **Death**: villagers die for good, and their quests with them. You wake by the hearth weakened, your coin and materials where you fell, and half a day gone. With friends, one of them can hold Use to get you up first.
- If fewer than three villagers remain, Emberwick falls and that world is over.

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
| Look | Mouse or arrow keys | Right stick | Drag on the right |
| Fight and gather | Left click or J | X or right trigger | Hit |
| Dodge | Space, Shift or right click | B or right bumper | Dodge |
| Talk, pick up, forge, build, revive | E | A | Use |
| Drink a draught | Q | Y | Drink |
| Quests / menu | Tab / Esc | Back / Start | On-screen buttons |

**Graphics** can be High or Low on the title screen. Phones start on Low.

## Saving

The world is saved in your browser every few seconds. **Export save** writes it to a file, which you can keep or send to someone to carry on from.

## Development

```
npm install
npm run dev      # play locally
npm test         # simulation, campaign, co-op and AI-gate tests
npm run build    # type check and build to dist/
```

- `src/sim` is the whole game with no graphics: `gen.ts` (seeds), `world.ts` (walking, fighting and bosses), `rpg.ts` (chapters, gear, perks, works and villager quests), `stories.ts` (the twelve villagers), `life.ts` (deeds, village numbers, missions, raids), `orders.ts` (the gate for player commands and AI).
- `tests/bot.ts` plays the whole campaign, which is how the balance is checked.
- `src/ai` talks to OpenRouter. `src/net` is co-op: only the host simulates. `src/render` draws a small picture and scales it up with hard pixels.

All art is built in code and all sound is synthesised.

## Deployment

Pushing to `main` runs the tests and publishes to GitHub Pages. In the repository settings, set Pages to deploy from **GitHub Actions** first. If the site moves, update `og:url` in `index.html`.
