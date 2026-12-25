/**
 * What is inside the bag, the forge, the shop and the bounty board. Each returns plain HTML; buttons carry
 * `data-cmd` and `data-id`, which the HUD turns into commands, or `data-item` and `data-set`, which only change what is shown.
 */
import { AFFIX_TEXT, BAG_SIZE, baseStat, canChange, forgeCost, HANDLING, isUpgrade, itemName, maxPlus, plainItem, RARITY, RARITY_COLOR, reforgeCost, salvageYield, temperCost, TIER_COLOR, UNIQUES } from '../sim/items';
import { ARTS } from '../sim/arts';
import { deepest, depthLevel, depthPay, PRIZES, TWIST_TEXT, twistOf, WAVES } from '../sim/deep';
import { atBoard, atBuyer, atCamp, atSmith, atTrader } from '../sim/orders';
import {
  askOf, BOUNTY_LIMIT, canPay, canReforge, canTemper, canUnsell, costText, DRAUGHT_PRICE, findItem, forgeTier, isSpare, junkOf, maxPotions, PERKS, priceOf, RES_NAMES, wares, xpNeeded,
} from '../sim/rpg';
import { critOf, damageOf, SKILLS, speedOf, swingTime } from '../sim/stats';
import { type Item, type Mats, type Player, RES, type Res, type Slot, SLOTS, WEAPON_TYPES, type WeaponType, type World } from '../sim/types';

export const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Little labels for what you carry: all of it, or only some sorts. */
export const bagLine = (mats: Mats, only?: Set<Res>) => RES.filter((r) => mats[r] && (!only || only.has(r))).map((r) => `<span class="res ${r}">${mats[r]} ${RES_NAMES[r]}</span>`).join('');
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export const SLOT_NAMES: Record<Slot, string> = { weapon: 'Weapon', helm: 'Helm', armour: 'Armour', charm: 'Charm' };

/** What the player has picked out on a panel. */
export interface Picks { item: number; slot: Slot; type: WeaponType; tier: number; depth: number; /** Things to sell that would not have been offered, by id. */ also: number[] }
export const noPicks = (): Picks => ({ item: 0, slot: 'weapon', type: 'sword', tier: 0, depth: 0, also: [] });

/* Little drawings, so a thing can be told apart at a glance. */
const SHAPES: Record<WeaponType | 'helm' | 'armour' | 'charm', string> = {
  sword: '<path d="M19 2h3v3L11 16l-3-3z"/><path d="M5 12l7 7-1.6 1.6-2-1.8L5 22l-3-3 3.2-3.4-1.8-2z"/>',
  axe: '<path d="M4 20l12-14 2 2L6 22z"/><path d="M11 3c4-2 9 0 11 5-1 4-4 6-8 5l1-4-3-3z"/>',
  spear: '<path d="M2 21L15 8l1.5 1.5L3.5 22.5z"/><path d="M23 1l-2 9-4-1-2-2-1-4z"/>',
  hammer: '<path d="M3 20l10-11 2 2L5 22z"/><path d="M11 4l5-3 7 7-3 5z"/>',
  daggers: '<path d="M2 2l4 1 9 9-3 3-9-9z"/><path d="M22 2l-4 1-9 9 3 3 9-9z"/><path d="M13 16l3-3 6 7-2 2zM11 16l-3-3-6 7 2 2z"/>',
  helm: '<path d="M4 14C4 7 7 3 12 3s8 4 8 11v6h-5v-6h-2v6h-2v-6H9v6H4z"/>',
  armour: '<path d="M8 3l4 2 4-2 6 4-2 6-3-1v10H7V12l-3 1-2-6z"/>',
  charm: '<path d="M6 2l6 7 6-7 2 1-6 9a6 6 0 1 1-4 0L4 3z"/>',
};
export const icon = (i: { slot: Slot; type?: WeaponType; tier: number }) =>
  `<svg viewBox="0 0 24 24" fill="${hex(TIER_COLOR[i.tier])}" stroke="#1b1b2f" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true">${SHAPES[i.slot === 'weapon' ? i.type! : i.slot]}</svg>`;

const statName = (slot: Slot) => (slot === 'weapon' ? 'damage' : slot === 'charm' ? '' : 'health');
const affixes = (i: Item) => i.affix.map(([a, n]) => `<li>${esc(AFFIX_TEXT[a](n))}</li>`).join('');

/** What a thing does, against what you wear in its place. */
function diffOf(me: Player, item: Item): string {
  const worn = me.gear[item.slot], diff = worn && worn !== item && item.slot !== 'charm' ? baseStat(item) - baseStat(worn) : 0;
  return diff ? ` <em class="${diff > 0 ? 'good' : 'warn'}">${diff > 0 ? '▲' : '▼'} ${Math.abs(diff)}</em>` : '';
}
const inOrder = (bag: Item[]) => [...bag].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || b.tier - a.tier || b.rarity - a.rarity);

/** One square in the bag. */
const tile = (i: Item, up: boolean, on: boolean, extra = '') =>
  `<button class="item r${i.rarity}${on ? ' on' : ''}" style="--r:${RARITY_COLOR[i.rarity]}" data-item="${i.id}" aria-label="${esc(itemName(i))}">${icon(i)}<small>${i.tier}${i.plus ? '+' + i.plus : ''}</small>${up ? '<u>▲</u>' : ''}${extra}</button>`;

/** Everything about one thing, set against what you wear now. */
function detail(w: World, me: Player, item: Item): string {
  const worn = me.gear[item.slot] === item ? null : me.gear[item.slot];
  const mine = me.gear[item.slot] === item;
  const stat = item.slot === 'charm' ? '' : `<p class="stat"><b>${baseStat(item)}</b> ${statName(item.slot)}${diffOf(me, item)}</p>`;
  const acts: string[] = [];
  if (!mine) acts.push(`<button data-cmd="equip" data-id="${item.id}" class="go">Equip</button>`);
  const most = maxPlus(w.deep.best);
  if (atSmith(w, me) && canChange(item)) {
    const c = reforgeCost(item);
    acts.push(`<button data-cmd="reforge" data-id="${item.id}" ${canReforge(me, item) ? '' : 'disabled'}>Draw new bonuses</button><small class="cost">${c.coin} coin, ${esc(costText(c.mats, me.mats))}</small>`);
  }
  if (atSmith(w, me) && item.plus < most) {
    const c = temperCost(item);
    acts.push(`<button data-cmd="temper" data-id="${item.id}" ${canTemper(w, me, item) ? '' : 'disabled'}>Temper to +${item.plus + 1}</button><small class="cost">${c.coin} coin, ${esc(costText(c.mats, me.mats))}</small>`);
  }
  if (!mine) acts.push(`<button data-cmd="keep" data-id="${item.id}:${item.keep ? 0 : 1}" class="${item.keep ? 'on' : ''}">${item.keep ? 'Kept ✓' : 'Always keep'}</button>`);
  if (!mine && !item.keep) {
    if (atBuyer(w, me)) acts.push(`<button data-cmd="sell" data-id="${item.id}">Sell for ${priceOf(w, item, me)}</button>`);
    acts.push(`<button data-cmd="salvage" data-id="${item.id}" class="danger">Break down (${esc(costText(salvageYield(item)))})</button>`);
  }
  return `<div class="detail" style="--r:${RARITY_COLOR[item.rarity]}">
    <h3>${esc(itemName(item))}</h3><p class="kind">${RARITY[item.rarity]} ${item.slot === 'weapon' ? HANDLING[item.type!].name : SLOT_NAMES[item.slot].toLowerCase()} · tier ${item.tier}${mine ? ' · worn' : ''}</p>
    ${stat}<ul class="affix">${affixes(item)}</ul>
    ${item.slot === 'weapon' ? `<p class="hint">${esc(HANDLING[item.type!].text)} <b>${esc(ARTS[item.type!].name)}</b> ${esc(ARTS[item.type!].text)}.</p>` : ''}${item.of ? `<p class="hint"><i>${esc(item.of)} was carrying this. It is never sold with the rest.</i></p>` : ''}${item.unique ? `<p class="hint"><i>${esc(UNIQUES[item.unique].text)}</i></p>` : ''}
    ${worn ? `<p class="hint">Wearing: ${esc(itemName(worn))}${worn.slot === 'charm' ? '' : ` · ${baseStat(worn)} ${statName(worn.slot)}`}${worn.affix.length ? ` · ${esc(worn.affix.map(([a, n]) => AFFIX_TEXT[a](n)).join(', '))}` : ''}</p>` : ''}
    <div class="row small">${acts.join('')}</div></div>`;
}

export function bagHtml(w: World, me: Player, pick: Picks): string {
  const chosen = findItem(me, pick.item) ?? me.gear.weapon;
  const slots = SLOTS.map((s) => {
    const i = me.gear[s];
    return `<div class="slot">${i ? tile(i, false, i === chosen) : `<span class="item empty"></span>`}<p><small>${SLOT_NAMES[s]}</small><b>${i ? esc(itemName(i)) : 'Nothing yet'}</b></p></div>`;
  }).join('');
  const cells = inOrder(me.bag).map((i) => tile(i, isUpgrade(me.gear, i), i === chosen, i.keep ? '<s>✓</s>' : '')).join('') + '<span class="item empty"></span>'.repeat(Math.max(0, 16 - me.bag.length));
  const perks = [...new Set(me.perks)].map((id) => { const n = me.perks.filter((x) => x === id).length; return `<li><b>${esc(PERKS[id].name)}</b>${n > 1 ? ` ×${n}` : ''}<small>${esc(PERKS[id].text)}</small></li>`; }).join('');
  const skills = SKILLS.map((s) => `<li class="${me.level >= s.level ? '' : 'next'}"><b>${esc(s.name)}</b>${me.level >= s.level ? '' : ` · at level ${s.level}`}<small>${esc(s.text)}</small></li>`).join('');
  return `<div class="card wide bag"><div class="row head"><h2>Bag</h2><span>Level ${me.level} · ${me.xp}/${xpNeeded(me.level)} experience · <b>${me.coin}</b> coin · <b>${me.potions}</b> draughts</span><button data-a="close">Close</button></div>
    <div class="bagwrap">
      <div class="worn">${slots}
        <p class="stats"><span><b>${Math.round(damageOf(me, w))}</b> damage</span><span><b>${me.max}</b> health</span><span><b>${Math.round(critOf(me) * 100)}%</b> critical</span><span><b>${(1 / swingTime(me)).toFixed(2)}×</b> speed</span><span><b>${speedOf(me).toFixed(1)}</b> run</span></p>
      </div>
      <div class="pack"><div class="grid">${cells}</div>
        <div class="row small"><span class="hint">${me.bag.length}/${BAG_SIZE}. ▲ marks an upgrade.${atBuyer(w, me) ? '' : ' Any trader or smith will buy the rest.'}</span>${atBuyer(w, me) ? `<button data-a="sell" class="on" ${me.bag.length ? '' : 'disabled'}>Sell gear</button>` : ''}<button data-cmd="junk" ${junkOf(me).length ? '' : 'disabled'}>Break down the plain ones</button></div>
        ${chosen ? detail(w, me, chosen) : ''}
      </div>
    </div>
    <p class="bagline">${bagLine(me.mats) || 'No materials yet. Strike fallen timber, rocks and herbs.'}</p>
    <ul class="cols"><li class="head">Skills</li>${skills}<li class="head">Perks</li>${perks || '<li><small>You pick one each time you gain a level.</small></li>'}</ul></div>`;
}

/** What can be done where you stand, as tabs along the top, and what is in your purse. */
function counter(w: World, me: Player, on: 'sell' | 'shop' | 'forge'): string {
  const tabs = ([['sell', 'Sell', atBuyer(w, me)], ['shop', 'Buy', atTrader(w, me)], ['forge', 'Forge', atSmith(w, me)]] as const).filter(([key, , here]) => here || key === on);
  return `<div class="row tabs counter">${tabs.map(([key, name]) => `<button data-a="${key}" class="${key === on ? 'on' : ''}">${name}</button>`).join('')}<span><b>${me.coin}</b> coin</span><button data-a="close">Done</button></div>`;
}

/** What is ticked to go: all you have no use for, and whatever else you tapped. */
export const ticked = (me: Player, pick: Picks) => me.bag.filter((i) => !i.keep && (isSpare(me, i) || pick.also.includes(i.id)));

/** Sell the lot in one go. What is no better than what you wear is ticked already. */
export function sellHtml(w: World, me: Player, pick: Picks): string {
  const going = ticked(me, pick), here = atBuyer(w, me), last = me.bag.find((i) => i.id === pick.item), sold = me.sold;
  const lots = inOrder(me.bag).map((i) => {
    const on = going.includes(i);
    return `<div class="lot${on ? ' going' : ''}">${tile(i, isUpgrade(me.gear, i), i === last, on ? '<s>✓</s>' : '')}<small>${i.keep ? 'keep' : priceOf(w, i, me)}</small></div>`;
  }).join('');
  const about = last ? `<p><b class="rare" style="--r:${RARITY_COLOR[last.rarity]}">${esc(itemName(last))}</b> · ${going.includes(last) ? 'to be sold' : last.keep ? 'yours to keep from now on' : 'staying with you'}<br><small>${RARITY[last.rarity]} ${SLOT_NAMES[last.slot].toLowerCase()}${last.slot === 'charm' ? '' : ` · ${baseStat(last)} ${statName(last.slot)}${diffOf(me, last)}`}${last.affix.length ? ` · ${esc(last.affix.map(([a, n]) => AFFIX_TEXT[a](n)).join(', '))}` : ''}</small></p>`
    : '<p>Ticked things are no better than what you wear.<br><small>Tap one to keep it for good, or tap another to sell it too. ▲ marks an upgrade.</small></p>';
  return `<div class="card sell">${counter(w, me, 'sell')}
    ${me.bag.length ? `<div class="about">${about}</div><div class="grid">${lots}</div>` : '<p>Your bag is empty. What foes and chests give you ends up here.</p>'}
    <div class="foot">${me.bag.length ? `<button class="big" data-cmd="sell" data-id="${going.map((i) => i.id).join(',')}" ${going.length && here ? '' : 'disabled'}>${!here ? 'Step closer to a trader or smith' : going.length ? `Sell ${going.length === 1 ? 'one thing' : `${going.length} things`} for ${going.reduce((n, i) => n + priceOf(w, i, me), 0)} coin` : 'Nothing is ticked'}</button>` : ''}
      ${sold && here ? `<button data-cmd="unsell" ${canUnsell(me) ? '' : 'disabled'}>Undo last sale (${sold.items.length === 1 ? esc(itemName(sold.items[0])) : `${sold.items.length} things`}, ${sold.coin} coin)</button>` : ''}</div></div>`;
}

export function forgeHtml(w: World, me: Player, pick: Picks): string {
  const top = forgeTier(w), tier = pick.tier >= 1 && pick.tier <= top ? pick.tier : top, slot = pick.slot;
  const made = plainItem(0, slot, tier, pick.type); made.rarity = 1;
  const cost = forgeCost(slot, tier), worn = me.gear[slot];
  const chips = <T extends string | number>(key: string, list: T[], on: T, text: (v: T) => string) => list.map((v) => `<button data-set="${key}:${v}" class="${v === on ? 'on' : ''}">${text(v)}</button>`).join('');
  const temper = SLOTS.map((s) => {
    const i = me.gear[s];
    if (!i || i.plus >= maxPlus(w.deep.best)) return '';
    const c = temperCost(i);
    return `<div class="craft">${icon(i)}<p><b>${esc(itemName(i))}</b><br><small>${i.tier > top ? 'Beyond this smith, for now.' : `${c.coin} coin · ${esc(costText(c.mats, me.mats))}`}</small></p><button data-cmd="temper" data-id="${i.id}" ${canTemper(w, me, i) ? '' : 'disabled'}>Temper</button></div>`;
  }).join('');
  return `<div class="card forge">${counter(w, me, 'forge')}
    <div class="row small chips">${chips('slot', [...SLOTS], slot, (s) => SLOT_NAMES[s as Slot])}</div>
    ${slot === 'weapon' ? `<div class="row small chips">${chips('type', [...WEAPON_TYPES], pick.type, (t) => HANDLING[t as WeaponType].name)}</div>` : ''}
    <div class="row small chips"><span class="hint">Tier</span>${chips('tier', Array.from({ length: Math.min(6, top) }, (_, i) => top - Math.min(6, top) + 1 + i), tier, (n) => String(n))}</div>
    <div class="craft">${icon(made)}<p><b>${esc(itemName(made))}</b>${slot === 'charm' ? '' : ` · ${baseStat(made)} ${statName(slot)}`}<br>
      <small>${slot === 'weapon' ? `${esc(HANDLING[pick.type].text)} ${esc(ARTS[pick.type].name)} ${esc(ARTS[pick.type].text)}. ` : ''}Comes out Fine, with a bonus of its own.${worn ? ` You wear ${esc(itemName(worn))}${slot === 'charm' ? '' : ` (${baseStat(worn)})`}.` : ''}<br>${esc(costText(cost, me.mats))}</small></p>
      <button data-cmd="craft" data-id="${slot}:${tier}${slot === 'weapon' ? ':' + pick.type : ''}" class="go" ${canPay(me, cost) ? '' : 'disabled'}>Forge</button></div>
    ${temper ? `<h3>Temper what you wear</h3>${temper}` : ''}
    ${w.chapter >= 4 && maxPlus(w.deep.best) < 15 ? `<p class="hint">Things can be tempered to +${maxPlus(w.deep.best)} here. Every fifth depth cleared under the ruins allows one more. To draw new bonuses for a thing, pick it out in your bag while you stand by a smith.</p>` : ''}
    <p class="bagline">${bagLine(me.mats) || 'You have no materials yet.'}</p></div>`;
}

/** The door under the ruins: how deep to go this time, what is odd about it, and what it pays. */
export function belowHtml(w: World, me: Player, pick: Picks): string {
  const most = deepest(w), depth = pick.depth >= 1 && pick.depth <= most ? pick.depth : most;
  const pay = depthPay(w, depth), level = depthLevel(depth), prize = PRIZES[depth], [twist, about] = TWIST_TEXT[twistOf(w, depth)].split(': ');
  const fifth = depth % 5 === 0, step = (n: number) => `<button data-set="depth:${Math.max(1, Math.min(most, depth + n))}" ${depth + n < 1 || depth + n > most ? 'disabled' : ''} aria-label="${n > 0 ? 'Deeper' : 'Less deep'}">${n > 0 ? '+' : '−'}${Math.abs(n)}</button>`;
  return `<div class="card below"><div class="row head"><h2>The door under the ruins</h2><button data-a="close">Not now</button></div>
    <p>${w.deep.best ? `The deepest anyone here has cleared is <b>${w.deep.best}</b>.` : 'Nobody has cleared a depth yet.'} At each one, ${WAVES === 3 ? 'three' : WAVES} waves come up the stairs. Stay near the door until the last of them.</p>
    <div class="row depth">${step(-5)}${step(-1)}<b>Depth ${depth}</b>${step(1)}${step(5)}</div>
    <ul class="affix"><li class="${level > me.level + 3 ? 'warn' : ''}">Foes of level ${level}${level > me.level + 3 ? ', well above yours' : ''}</li>
      ${about ? `<li>${esc(twist)}: ${esc(about)}</li>` : ''}
      ${fifth ? '<li>Something with a name is waiting at the bottom of this one</li>' : ''}
      <li>Pays ${pay.coin} coin, ${pay.xp} experience and ${fifth ? 'two pieces' : 'a piece'} of tier ${pay.tier} gear, rare or better</li>
      ${prize ? `<li>Holds ${esc(UNIQUES[prize].name)}</li>` : ''}
      ${fifth && depth > w.deep.best && maxPlus(depth) > maxPlus(w.deep.best) ? `<li>The first time, lets every forge temper to +${maxPlus(depth)}</li>` : ''}</ul>
    <button class="big" data-a="down" data-depth="${depth}">Go below</button></div>`;
}

export function shopHtml(w: World, me: Player): string {
  const goods = wares(w, me).map((ware, n) => {
    const i = ware.item, up = isUpgrade(me.gear, i);
    return `<div class="craft" style="--r:${RARITY_COLOR[i.rarity]}">${icon(i)}<p><b class="rare">${esc(itemName(i))}</b>${up ? ' <em class="good">▲</em>' : ''}<br><small>${i.slot === 'charm' ? 'Charm' : `${baseStat(i)} ${statName(i.slot)}`}${i.affix.length ? ' · ' + esc(i.affix.map(([a, v]) => AFFIX_TEXT[a](v)).join(', ')) : ''}</small></p>
      <button data-cmd="buy" data-id="${n}" ${ware.sold || me.coin < ware.price || me.bag.length >= BAG_SIZE ? 'disabled' : ''}>${ware.sold ? 'Sold' : `${ware.price} coin`}</button></div>`;
  }).join('');
  return `<div class="card">${counter(w, me, 'shop')}
    ${me.bag.length >= BAG_SIZE ? '<p class="warn">Your bag is full. Sell something first.</p>' : '<p class="hint">New goods each dawn.</p>'}${goods}
    <div class="craft"><p><b>Healing draught</b> · you have ${me.potions}/${maxPotions(w)}</p><button data-cmd="draught" ${me.coin >= askOf(me, DRAUGHT_PRICE) && me.potions < maxPotions(w) ? '' : 'disabled'}>${askOf(me, DRAUGHT_PRICE)} coin</button></div>
    </div>`;
}

/** The postings themselves. They go inside the hearth's card, or a waystation's. */
export function boardHtml(w: World, me: Player): string {
  const taken = w.bounties.filter((b) => b.taken).length, near = atBoard(w, me), camp = atCamp(w, me);
  const row = (b: World['bounties'][number]) => {
    const can = b.kind === 'gather' && me.mats[b.res!] >= b.need;
    const progress = !b.taken ? '' : b.kind === 'cull' || b.kind === 'shake' || b.kind === 'raid' ? ` · ${b.have}/${b.need}` : b.kind === 'gather' ? ` · ${Math.min(b.need, me.mats[b.res!])}/${b.need}` : ' · marked on your map';
    // Once taken, say how it gets finished: only supplies are handed over here.
    const how = !b.taken ? '' : b.kind === 'cull' ? 'Hunt them anywhere they live. It pays by itself on the last one.'
      : b.kind === 'shake' ? 'Talk to anyone and demand tribute. It pays on the last one.'
      : b.kind === 'raid' ? 'They are at the orange cross on your map. It pays when the last guard falls.'
      : b.kind === 'elite' ? 'Hunt it at the orange cross on your map. It pays the moment it falls.'
      : can ? 'You have enough. Hand it over.' : `Gather ${b.need - me.mats[b.res!]} more, then hand it over at any board.`;
    return `<div class="craft ${b.taken ? 'taken' : ''}"><p><b>${esc(b.title)}</b>${progress}<br>${how ? `<small>${esc(how)}</small><br>` : ''}<small>${b.coin} coin · ${b.xp} experience · ${RARITY[b.rarity].toLowerCase()} gear or better</small></p>
      ${!b.taken ? `<button data-cmd="take" data-id="${b.id}" ${near && taken < BOUNTY_LIMIT ? '' : 'disabled'}>Take</button>`
        : `${b.kind === 'gather' ? `<button data-cmd="deliver" data-id="${b.id}" class="go" ${can && near ? '' : 'disabled'}>Hand over</button>` : ''}<button data-cmd="drop" data-id="${b.id}" class="mini">Drop</button>`}</div>`;
  };
  return `<p class="hint">${camp ? `Jobs from the camp: carry up to ${BOUNTY_LIMIT}, along with any bounties. Each one counts as a favour wherever the story asks for one, and adds to your Dread.` : `Bounties: carry up to ${BOUNTY_LIMIT}. They are extra work, not villagers’ favours. New ones go up each dawn.`}</p>${[...w.bounties].filter((b) => b.taken || !!b.camp === camp).sort((a, b) => Number(b.taken) - Number(a.taken)).map(row).join('')}`;
}
