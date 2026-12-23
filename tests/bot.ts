import { makeMap } from '../src/sim/gen';
import { command } from '../src/sim/orders';
import { ARMOUR_COST, canPay, currentStep, nodeOpen, POTION_COST, questOf, stepSpot, WEAPON_COST, WORKS } from '../src/sim/rpg';
import { Btn, dist, type Input, NO_INPUT, type Point, type World } from '../src/sim/types';
import { hostileToPlayer, route, useTarget } from '../src/sim/world';

/** What the bot remembers between steps, so it can get itself unstuck. */
const memory = new WeakMap<World, Map<number, { at: Point; since: number; turn: number; detour: number }>>();

/**
 * A plain-minded player: fights what is close, steps out of red ground, gathers what the next step needs,
 * forges and builds as soon as it can, and goes after each boss. No cleverer than a person in a hurry.
 */
export function bot(w: World, n: number, slot = 0): Input {
  const p = w.players.find((q) => q.slot === slot)!, m = makeMap(w.seed);
  if (p.downT > 0) return NO_INPUT;
  let buttons = 0;
  if (p.offer.length) command(w, p, { c: 'perk', id: p.offer[0] });
  if (dist(p, m.places.smithy) < 5) for (const id of ['weapon', 'armour']) command(w, p, { c: 'craft', id });
  if (Math.hypot(p.x, p.z) < 6) {
    for (const id of Object.keys(WORKS)) command(w, p, { c: 'build', id });
    while (p.potions < 4 && canPay(p, POTION_COST)) command(w, p, { c: 'brew', id: '' });
    command(w, p, { c: 'bell', id: '' });
  }
  // Take every favour offered and hand it in when ready.
  for (const a of w.actors) {
    if (a.dead || !a.persona || dist(a, p) > 4) continue;
    const q = questOf(w, a, p);
    if (q?.state === 'offer') command(w, p, { c: 'accept', id: a.id });
    else if (q?.state === 'ready') command(w, p, { c: 'hand', id: a.id });
  }
  if (p.hp < p.max * 0.45 && p.potions && n % 10 < 3) buttons |= Btn.Potion;

  const foes = w.actors.filter((a) => hostileToPlayer(a) && !a.provoked && dist(a, p) < 9).sort((a, b) => dist(a, p) - dist(b, p));
  const foe = foes[0];
  let goal: Point | null = foe ?? stepSpot(w, p);
  const step = currentStep(w);
  // Anything affordable is worth going home for.
  if (!foe) {
    if (WEAPON_COST[p.weapon + 1] && p.weapon < w.chapter && canPay(p, WEAPON_COST[p.weapon + 1])) goal = m.places.smithy;
    else if (ARMOUR_COST[p.armour + 1] && p.armour < w.chapter && canPay(p, ARMOUR_COST[p.armour + 1])) goal = m.places.smithy;
    else if (p.pack && dist(p.pack, p) < 80) goal = p.pack;
    else if (step?.k === 'boss') {
      // Stock up on draughts before a big fight.
      if (p.potions < 2) goal = canPay(p, POTION_COST) ? { x: 0, z: 2.5 } : (w.nodes.filter((o) => o.kind === 'herb' && nodeOpen(w, o)).sort((a, b) => dist(a, p) - dist(b, p))[0] ?? goal);
      else if (p.hp < p.max * 0.8) goal = { x: 0, z: 2.5 };
    }
  }
  const u = useTarget(w, p);
  if (u && (u.kind === 'pack' || u.kind === 'take' || u.kind === 'give' || u.kind === 'free' || u.kind === 'item') && n % 10 < 5) buttons |= Btn.Use;
  const node = w.nodes.find((o) => nodeOpen(w, o) && dist(o, p) < 2.4);
  if ((foe && dist(foe, p) < 3.4) || node) buttons |= Btn.Attack;

  const danger = w.zones.find((z) => z.side !== 'village' && z.damage && dist(z, p) < z.r + 0.6);
  if (danger) {
    const dx = p.x - danger.x, dz = p.z - danger.z, d = Math.hypot(dx, dz) || 1;
    if (danger.dur - danger.t < 0.25 && n % 6 < 3) buttons |= Btn.Dodge;
    return { mx: dx / d, mz: dz / d, buttons };
  }
  if (foe && (foe.state === 'charge' || (foe.state === 'windup' && dist(foe, p) < 3.5)) && n % 12 < 3) buttons |= Btn.Dodge;
  if (!goal) return { ...NO_INPUT, buttons };
  if (foe && goal === foe && dist(foe, p) < 1.9) return { ...NO_INPUT, buttons };

  let mine = memory.get(w);
  if (!mine) memory.set(w, (mine = new Map()));
  let s = mine.get(slot);
  if (!s) mine.set(slot, (s = { at: { x: p.x, z: p.z }, since: n, turn: 1, detour: 0 }));
  if (n - s.since >= 30) {
    if (dist(s.at, p) < 1.2 && dist(goal, p) > 2.5) { s.detour = n + 30; s.turn = -s.turn; }
    s.at = { x: p.x, z: p.z }; s.since = n;
  }
  const via = route(m, p, goal), dx = via.x - p.x, dz = via.z - p.z, d = Math.hypot(dx, dz);
  if (d < 1.4 && via === goal) return { ...NO_INPUT, buttons };
  if (n < s.detour) return { mx: (-dz / d) * s.turn + (dx / d) * 0.3, mz: (dx / d) * s.turn + (dz / d) * 0.3, buttons };
  return { mx: dx / d, mz: dz / d, buttons };
}
