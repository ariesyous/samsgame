import { openQuests } from '../src/sim/life';
import { byId, Btn, dist, type Input, NO_INPUT, type World } from '../src/sim/types';
import { hostileToPlayer, useTarget } from '../src/sim/world';

/** A plain-minded player: fights what is near, and walks to whatever the first mission wants. */
export function bot(w: World, n: number, slot = 0): Input {
  const p = w.players.find((q) => q.slot === slot)!;
  let buttons = 0;
  const foe = w.actors.filter((a) => hostileToPlayer(a) && dist(a, p) < 12).sort((a, b) => dist(a, p) - dist(b, p))[0];
  let goal: { x: number; z: number } | undefined = foe;
  if (!goal) {
    const q = openQuests(w)[0];
    if (q?.kind === 'hunt') goal = w.actors.filter((a) => a.kind === 'wolf' && !a.dead).sort((a, b) => dist(a, p) - dist(b, p))[0];
    else if (q?.kind === 'retrieve') goal = p.item === q.id ? byId(w, q.giver) : q.spot;
    else if (q) goal = byId(w, q.target) ?? w.actors.find((a) => a.raid && !a.dead) ?? q.spot;
  }
  const u = useTarget(w, p);
  if (u && u.kind !== 'talk' && n % 10 < 5) buttons |= Btn.Use;
  if (foe && dist(foe, p) < 2.6) buttons |= Btn.Attack;
  if (foe && foe.state === 'windup' && n % 20 < 3) buttons |= Btn.Dodge;
  if (!goal) return { ...NO_INPUT, buttons };
  const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz);
  return d < 1.6 ? { ...NO_INPUT, buttons } : { mx: dx / d, mz: dz / d, buttons };
}
