import { deepest } from '../src/sim/deep';
import { forgeCost, isUpgrade } from '../src/sim/items';
import { makeMap } from '../src/sim/gen';
import { command } from '../src/sim/orders';
import { canPay, currentStep, forgeTier, maxPotions, nodeOpen, POTION_COST, questOf, signpost, smithSpot, stepSpot, taleOf, WORKS } from '../src/sim/rpg';
import { Btn, byId, dist, type Input, NO_INPUT, type Point, SLOTS, type World } from '../src/sim/types';
import { canTravel, hostileToPlayer, route, useTarget, waystones } from '../src/sim/world';

/** What the bot remembers between steps, so it can get itself unstuck. */
const memory = new WeakMap<World, Map<number, { at: Point; since: number; turn: number; detour: number }>>();
/** So that two copies of a world can be played alike from here on. */
export const forget = (w: World) => memory.delete(w);

/**
 * A plain-minded player: fights what is close, steps out of red ground, gathers what the next step needs,
 * forges and builds as soon as it can, wears the better thing, and goes after each boss.
 * No cleverer than a person in a hurry.
 */
export function bot(w: World, n: number, slot = 0): Input {
  const p = w.players.find((q) => q.slot === slot)!, m = makeMap(w.seed);
  if (p.downT > 0) return NO_INPUT;
  let buttons = 0;
  if (p.offer.length) command(w, p, { c: 'perk', id: p.offer[0] });
  if (n % 30 === 0) {
    for (const i of [...p.bag]) if (isUpgrade(p.gear, i)) command(w, p, { c: 'equip', id: String(i.id) });
    command(w, p, { c: 'junk', id: '' });
  }
  const tier = forgeTier(w);
  const wanting = SLOTS.filter((s) => (p.gear[s]?.tier ?? 0) < tier && (s === 'weapon' || s === 'armour'));
  const affordable = wanting.filter((s) => canPay(p, forgeCost(s, tier)));
  if (n % 15 === 0) for (const s of affordable) command(w, p, { c: 'craft', id: s === 'weapon' ? `weapon:${tier}:sword` : `${s}:${tier}` });
  if (Math.hypot(p.x, p.z) < 6) {
    for (const id of Object.keys(WORKS)) command(w, p, { c: 'build', id });
    while (p.potions < 4 && canPay(p, POTION_COST)) command(w, p, { c: 'brew', id: '' });
    command(w, p, { c: 'bell', id: '' });
  }
  // Take every favour offered and hand it in when ready. Buy draughts where they are sold.
  for (const a of w.actors) {
    if (a.dead || !a.persona || dist(a, p) > 4) continue;
    const q = questOf(w, a, p);
    if (q?.state === 'offer') command(w, p, { c: 'accept', id: a.id });
    else if (q?.state === 'ready') command(w, p, { c: 'hand', id: a.id });
    if ((a.job === 'trader' || taleOf(a)?.shop) && p.potions < Math.min(5, maxPotions(w)) && n % 20 === 0) command(w, p, { c: 'draught', id: '' });
  }
  if (p.hp < p.max * 0.5 && p.potions && n % 10 < 3) buttons |= Btn.Potion;

  const foes = w.actors.filter((a) => hostileToPlayer(a) && !a.provoked && dist(a, p) < 10).sort((a, b) => dist(a, p) - dist(b, p));
  const step = currentStep(w);
  const boss = step?.k === 'boss' ? w.actors.find((a) => a.kind === step.boss && !a.dead && dist(a, p) < 24) : undefined;
  const foe = boss ?? foes[0];
  if (step?.k === 'deep' && !w.deep.now) command(w, p, { c: 'deep', id: String(deepest(w)) });
  let goal: Point | null = foe ?? stepSpot(w, p);
  // Anything affordable is worth a visit to a forge.
  if (!foe) {
    if (affordable.length) goal = smithSpot(w, p);
    else if (p.pack && dist(p.pack, p) < 90) goal = p.pack;
    else if (step?.k === 'boss') {
      // Stock up on draughts before a big fight.
      if (p.potions < 3 && canPay(p, POTION_COST)) goal = { x: 0, z: 2.5 };
      else if (p.potions < 3 && p.coin >= 15) goal = w.actors.find((a) => !a.dead && a.job === 'trader' && a.land === undefined && a.side === 'village') ?? goal;
      else if (p.potions < 2) goal = w.nodes.filter((o) => o.kind === 'herb' && nodeOpen(w, o)).sort((a, b) => dist(a, p) - dist(b, p))[0] ?? goal;
    }
  }
  const u = useTarget(w, p);
  if (u && ['pack', 'take', 'give', 'free', 'item', 'chest', 'lamp'].includes(u.kind) && n % 10 < 5) buttons |= Btn.Use;
  const node = w.nodes.find((o) => nodeOpen(w, o) && dist(o, p) < 2.4);
  if ((foe && dist(foe, p) < (foe === boss ? 4.4 : 3.4)) || node) buttons |= Btn.Attack;
  if (foe && dist(foe, p) < 9 && n % 20 < 3) buttons |= [Btn.Skill1, Btn.Skill2, Btn.Skill3, Btn.Skill4, Btn.Skill5][Math.floor(n / 20) % 5];

  const danger = w.zones.find((z) => z.side !== 'village' && z.damage && dist(z, p) < z.r + 0.6);
  if (danger) {
    const dx = p.x - danger.x, dz = p.z - danger.z, d = Math.hypot(dx, dz) || 1;
    if (danger.dur - danger.t < 0.25 && n % 6 < 3) buttons |= Btn.Dodge;
    return { mx: dx / d, mz: dz / d, buttons };
  }
  if (foe && (foe.state === 'charge' || (foe.state === 'windup' && dist(foe, p) < 3.5)) && n % 12 < 3) buttons |= Btn.Dodge;
  if (!goal) return { ...NO_INPUT, buttons };
  if (foe && goal === foe && dist(foe, p) < 1.9) return { ...NO_INPUT, buttons };

  // Far to go, and a waystone lands us closer.
  if (!foe && n % 30 === 0 && canTravel(w, p)) {
    const stone = waystones(m).filter((s) => w.ways.includes(s.key)).sort((a, b) => dist(a, goal!) - dist(b, goal!))[0];
    if (stone && dist(stone, goal) + 45 < dist(p, goal)) command(w, p, { c: 'travel', id: stone.key });
  }

  let mine = memory.get(w);
  if (!mine) memory.set(w, (mine = new Map()));
  let s = mine.get(slot);
  if (!s) mine.set(slot, (s = { at: { x: p.x, z: p.z }, since: n, turn: 1, detour: 0 }));
  if (n - s.since >= 45) {
    if (dist(s.at, p) < 2 && dist(goal, p) > 2.5) { s.detour = n + 45; s.turn = -s.turn; }
    s.at = { x: p.x, z: p.z }; s.since = n;
  }
  const via = route(m, p, foe ? goal : signpost(m, p, goal)), dx = via.x - p.x, dz = via.z - p.z, d = Math.hypot(dx, dz);
  if (d < 1.4 && dist(p, goal) < 1.4) return { ...NO_INPUT, buttons };
  if (n < s.detour) return { mx: (-dz / d) * s.turn + (dx / d) * 0.3, mz: (dx / d) * s.turn + (dz / d) * 0.3, buttons };
  return { mx: dx / d, mz: dz / d, buttons };
}
export { byId };
