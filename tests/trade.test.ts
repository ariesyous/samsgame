/** Selling quickly without selling the wrong thing, and knowing who in town does what. */
import { describe, expect, it } from 'vitest';
import { Guest, Host } from '../src/net/coop';
import { BAG_SIZE, makeItem, UNIQUES } from '../src/sim/items';
import { LANDS } from '../src/sim/lands';
import { atBuyer, command } from '../src/sim/orders';
import { give, isSpare, priceOf, treasure } from '../src/sim/rpg';
import { parse, serialize } from '../src/sim/save';
import { type Item, JOBS, living, NO_INPUT, type Player, type Point, type World } from '../src/sim/types';
import { addPlayer, createWorld, useTarget } from '../src/sim/world';
import { servicesAt, SERVICES, tradeOf, TRADES } from '../src/ui/folk';
import { bagHtml, noPicks, sellHtml, shopHtml, ticked } from '../src/ui/panels';

const stand = (p: Point, at: Point) => { p.x = at.x; p.z = at.z; };
const FAR_OFF = { x: 60, z: 60 };
const put = (w: World, p: Player, tier: number, rarity = 1, slot: Item['slot'] = 'armour') => { const i = makeItem(w, w.nextId++, { slot, tier, rarity }); p.bag.push(i); return i; };
/** Someone in tier 5 gear, with two things they have outgrown, one that is better and a named treasure. */
function packed() {
  const w = createWorld('EMB2-7KQ4M'), p = addPlayer(w, 0, 'Ash');
  p.gear.armour = makeItem(w, w.nextId++, { slot: 'armour', tier: 5, rarity: 2 }); p.gear.weapon = makeItem(w, w.nextId++, { slot: 'weapon', type: 'sword', tier: 5, rarity: 2 });
  const old = put(w, p, 2), older = put(w, p, 1, 3), better = put(w, p, 7, 2);
  treasure(w, p, firstTreasure());
  const named = p.bag.find((i) => i.unique)!;
  const trader = living(w).find((a) => a.job === 'trader')!, smith = living(w).find((a) => a.job === 'smith')!;
  stand(p, trader);
  return { w, p, old, older, better, named, trader, smith };
}
const firstTreasure = () => Object.keys(UNIQUES).find((k) => UNIQUES[k].slot === 'armour' || UNIQUES[k].slot === 'weapon')!;
const ids = (list: Item[]) => list.map((i) => i.id).join(',');

describe('selling in one go', () => {
  it('ticks what you have outgrown, and never an upgrade, a treasure or an empty slot’s first thing', () => {
    const { w, p, old, older } = packed();
    const charm = put(w, p, 0, 0, 'charm');
    expect(ticked(p, noPicks()).map((i) => i.id).sort()).toEqual([old.id, older.id].sort());
    expect(p.gear.charm).toBeNull(); expect(isSpare(p, charm)).toBe(false);
  });
  it('sells them all with one order, for what each would have fetched', () => {
    const { w, p, old, older, better, named } = packed(), worth = priceOf(w, old) + priceOf(w, older), had = p.coin;
    command(w, p, { c: 'sell', id: ids(ticked(p, noPicks())) });
    expect(p.coin).toBe(had + worth); expect(p.bag).toEqual([better, named]);
    expect(w.events.filter((e) => e.k === 'coin').map((e) => e.text)).toEqual([`Sold 2 things for ${worth} coin`]);
  });
  it('gives the last sale back for the same coin, once', () => {
    const { w, p, old, older } = packed(), had = p.coin, bag = [...p.bag];
    command(w, p, { c: 'sell', id: ids([old, older]) });
    // What the price is now makes no difference to what is owed.
    w.built.push('harbour');
    command(w, p, { c: 'unsell', id: '' });
    expect(p.coin).toBe(had); expect(p.bag.map((i) => i.id).sort()).toEqual(bag.map((i) => i.id).sort());
    command(w, p, { c: 'unsell', id: '' });
    expect(p.coin).toBe(had); expect(p.bag).toHaveLength(bag.length);
  });
  it('will not take a sale back without the coin or the room', () => {
    const { w, p, old } = packed();
    command(w, p, { c: 'sell', id: String(old.id) });
    const coin = p.coin; p.coin = 0;
    command(w, p, { c: 'unsell', id: '' }); expect(p.bag).not.toContain(old);
    p.coin = coin; while (p.bag.length < BAG_SIZE) put(w, p, 1);
    command(w, p, { c: 'unsell', id: '' }); expect(p.bag).toHaveLength(BAG_SIZE); expect(p.coin).toBe(coin);
  });
  it('needs a trader or a smith beside you, and there is one at every waystation', () => {
    const { w, p, old, smith } = packed();
    stand(p, FAR_OFF); command(w, p, { c: 'sell', id: String(old.id) }); expect(p.bag).toContain(old);
    stand(p, smith); command(w, p, { c: 'sell', id: String(old.id) }); expect(p.bag).not.toContain(old);
    LANDS.forEach((land, i) => {
      const keeper = w.actors.find((a) => a.land === i && (a.job === 'trader' || a.job === 'smith'));
      expect(keeper, land.name).toBeTruthy();
      stand(p, keeper!); expect(atBuyer(w, p), land.name).toBe(true);
    });
  });
  it('sells nothing it was not asked to, whatever is sent', () => {
    const { w, p } = packed(), n = p.bag.length, coin = p.coin;
    for (const id of ['', 'all', '-1', 'NaN,NaN', '999999', String(p.gear.weapon!.id)]) command(w, p, { c: 'sell', id });
    expect(p.bag).toHaveLength(n); expect(p.coin).toBe(coin); expect(p.gear.weapon).toBeTruthy();
  });
});

describe('breaking down the plain ones', () => {
  it('can only be pressed when it would do something', () => {
    const { w, p } = packed(), greyed = () => /data-cmd="junk" disabled/.test(bagHtml(w, p, noPicks()));
    p.bag = []; expect(greyed()).toBe(true);
    // A Fine thing that beats what you wear is spared, so there is still nothing to press for.
    const better = put(w, p, 9, 1); expect(greyed()).toBe(true);
    const plain = put(w, p, 1, 0); expect(greyed()).toBe(false);
    command(w, p, { c: 'junk', id: '' });
    expect(p.bag).toContain(better); expect(p.bag).not.toContain(plain); expect(greyed()).toBe(true);
  });
});

describe('keeping a thing', () => {
  it('leaves it out of every sale and breaking down, until you say otherwise', () => {
    const { w, p } = packed(), plain = put(w, p, 1, 0);
    command(w, p, { c: 'keep', id: `${plain.id}:1` });
    expect(ticked(p, { ...noPicks(), also: [plain.id] })).not.toContain(plain);
    command(w, p, { c: 'junk', id: '' }); expect(p.bag).toContain(plain);
    // A full bag breaks down something else to make room.
    while (p.bag.length < BAG_SIZE) put(w, p, 3, 2);
    give(w, p, makeItem(w, w.nextId++, { slot: 'armour', tier: 4, rarity: 2 }));
    expect(p.bag).toHaveLength(BAG_SIZE); expect(p.bag).toContain(plain);
    const back = parse(serialize(w))!; expect(back.players[0].bag.find((i) => i.id === plain.id)!.keep).toBe(true);
    command(w, p, { c: 'keep', id: `${plain.id}:0` }); expect(ticked(p, noPicks())).toContain(plain);
  });
  it('still makes room when everything already in the bag is kept', () => {
    const { w, p } = packed(); while (p.bag.length < BAG_SIZE) put(w, p, 3, 2);
    for (const i of p.bag) i.keep = true;
    give(w, p, makeItem(w, w.nextId++, { slot: 'armour', tier: 9, rarity: 2 }));
    expect(p.bag).toHaveLength(BAG_SIZE); expect(p.bag.every((i) => i.keep)).toBe(true);
  });
});

describe('the counter', () => {
  it('names the number and the price, and offers the last sale back', () => {
    const { w, p, old, older, better } = packed(), sum = priceOf(w, old) + priceOf(w, older);
    expect(sellHtml(w, p, noPicks())).toContain(`Sell 2 things for ${sum} coin`);
    expect(sellHtml(w, p, { ...noPicks(), also: [better.id] })).toContain(`Sell 3 things for ${sum + priceOf(w, better)} coin`);
    expect(sellHtml(w, p, noPicks())).not.toContain('Undo');
    command(w, p, { c: 'sell', id: ids([old, older]) });
    expect(sellHtml(w, p, noPicks())).toContain(`Undo last sale (2 things, ${sum} coin)`);
    stand(p, FAR_OFF); expect(sellHtml(w, p, noPicks())).toContain('Step closer');
  });
  it('says why nothing can be bought with a full bag', () => {
    const { w, p } = packed(); p.coin = 1e6;
    expect(shopHtml(w, p)).not.toContain('bag is full');
    while (p.bag.length < BAG_SIZE) put(w, p, 1);
    expect(shopHtml(w, p)).toContain('Your bag is full. Sell something first.');
  });
  it('works for a friend who is visiting, and is not sent many times a second', () => {
    const w = createWorld('EMB2-7KQ4M'); addPlayer(w, 0, 'Ash');
    const host = new Host(w, 'a'), toGuest: string[] = [], toHost: string[] = [];
    const guest = new Guest({ send: (t) => toHost.push(t) }, 'a', 'Bo'), wire = { send: (t: string) => toGuest.push(t) }, sent: string[] = [];
    const flush = () => { for (const t of toHost.splice(0)) host.hear(1, wire, t); for (const t of toGuest.splice(0)) { sent.push(t); guest.hear(t); } };
    flush();
    const bo = w.players[1], coin = bo.coin;
    bo.gear.armour = makeItem(w, w.nextId++, { slot: 'armour', tier: 5, rarity: 2 });
    const old = put(w, bo, 2), kept = put(w, bo, 1), price = priceOf(w, old);
    stand(bo, living(w).find((a) => a.job === 'trader')!);
    guest.command('keep', `${kept.id}:1`); guest.command('sell', String(old.id)); flush();
    expect(bo.coin).toBe(coin + price); expect(bo.bag).toEqual([kept]);
    for (let i = 0; i < 40; i++) { host.tick(NO_INPUT); flush(); }
    const mine = guest.world!.players.find((p) => p.slot === 1)!;
    expect(mine.bag.map((i) => i.keep)).toEqual([true]); expect(mine.sold?.coin).toBe(price);
    for (const t of sent.filter((x) => x.startsWith('{"k":"snap"'))) expect(t).not.toContain('"sold"');
  });
});

describe('who does what', () => {
  it('has words for every trade, and a sign for the three who do something for you', () => {
    for (const j of JOBS) expect(TRADES[j].does.length).toBeGreaterThan(5);
    expect([...SERVICES].sort()).toEqual(['healer', 'smith', 'trader']);
    expect(new Set(SERVICES.map((j) => TRADES[j].sign!.path)).size).toBe(3);
  });
  it('points out all three in the village, and someone at each waystation', () => {
    const w = createWorld('EMB2-7KQ4M');
    expect(servicesAt(w, undefined)).toEqual(SERVICES);
    LANDS.forEach((land, i) => expect(servicesAt(w, i).length, land.name).toBeGreaterThan(0));
  });
  it('takes the sign down for the dead, the captive and those you have turned on', () => {
    const w = createWorld('EMB2-7KQ4M'), trader = living(w).find((a) => a.job === 'trader')!;
    expect(tradeOf(trader)?.name).toBe('Trader');
    for (const change of [{ dead: true }, { state: 'held' as const }, { provoked: true }, { side: 'bandit' as const }]) {
      expect(tradeOf({ ...trader, ...change })).toBeNull();
    }
    expect(w.actors.filter((a) => !a.persona).every((a) => tradeOf(a) === null)).toBe(true);
    trader.dead = true; expect(servicesAt(w, undefined)).toEqual(SERVICES.filter((j) => j !== 'trader'));
  });
  it('says someone’s trade before you speak to them', () => {
    const { w, p, trader } = packed(); w.quests = [];
    w.actors = w.actors.filter((a) => a === trader); stand(p, { x: trader.x + 1, z: trader.z });
    expect(useTarget(w, p)?.label).toBe(`Talk to ${trader.name} the trader`);
  });
});
