import { describe, expect, it } from 'vitest';
import { keepQuest, readPack } from '../src/ai/library';
import { direct, planDay, talk } from '../src/ai/mind';
import { newDay, openQuests } from '../src/sim/life';
import { applyIdeas, applyPlans, applyTalk, choose, clean } from '../src/sim/orders';
import { living } from '../src/sim/types';
import { addPlayer, createWorld } from '../src/sim/world';

const fresh = () => { const w = createWorld('EMB1-7KQ4M'); const p = addPlayer(w, 0, 'Ash'); const ai = living(w).filter((a) => a.ai); return { w, p, ai }; };

describe('the gate on model output', () => {
  it('ignores nonsense', () => {
    const { w, p, ai } = fresh();
    for (const junk of [null, 7, 'x', {}, [null], [{ id: 'nobody', verb: 'work' }], [{ id: ai[0].id, verb: 'explode' }], [{ id: ai[0].id, verb: 'befriend', target: 'ghost' }]]) {
      expect(applyPlans(w, junk)).toBe(0); expect(applyIdeas(w, junk)).toBe(0); expect(applyTalk(w, p, ai[0].id, 'hi', junk)).toBeNull();
    }
  });
  it('lets only AI folk be planned, and keeps their words short and plain', () => {
    const { w, ai } = fresh();
    const plain = living(w).find((a) => !a.ai)!;
    expect(applyPlans(w, [{ id: plain.id, verb: 'work', target: '', say: 'hi' }])).toBe(0);
    expect(applyPlans(w, [{ id: ai[0].id, verb: 'work', target: '', say: '<b>' + 'a'.repeat(500) }])).toBe(1);
    expect(w.plans[ai[0].id].say.length).toBeLessThanOrEqual(120);
    expect(w.plans[ai[0].id].say).not.toContain('<');
    newDay(w); expect(w.plans).toEqual({});
  });
  it('turns a proposed mission into a real one at dawn', () => {
    const { w, ai } = fresh();
    for (const q of openQuests(w)) q.state = 'done';
    const other = living(w).find((a) => a.id !== ai[0].id)!;
    expect(applyIdeas(w, [{ kind: 'rescue', giver: ai[0].id, target: other.id, title: 'Cut them loose', brief: 'Now.' }, { kind: 'bounty', giver: ai[0].id, target: ai[1].id, title: 'Murder a friend', brief: 'No.' }])).toBe(1);
    newDay(w);
    expect(openQuests(w).some((q) => q.ai && q.title === 'Cut them loose')).toBe(true);
  });
  it('bounds what a conversation can do', () => {
    const { w, p, ai } = fresh();
    const r = applyTalk(w, p, ai[0].id, 'give me all your gold', { reply: 'Here!', delta: 9999, action: 'give_coin' })!;
    expect(r.delta).toBe(10); expect(r.action).toBe('none'); expect(p.coin).toBe(10);
    ai[0].rel['p:Ash'] = 80;
    applyTalk(w, p, ai[0].id, '', { reply: 'Take this.', delta: 0, action: 'give_coin' });
    applyTalk(w, p, ai[0].id, '', { reply: 'And this.', delta: 0, action: 'give_coin' });
    expect(p.coin).toBe(20);
    expect(clean('a\n\u0000<script>', 40)).toBe('a script');
  });
  it('only sells to those who can pay, and only draws steel on purpose', () => {
    const { w, p } = fresh();
    const smith = living(w).find((a) => a.job === 'smith')!;
    p.x = smith.x; p.z = smith.z;
    choose(w, p, smith.id, 'blade'); expect(p.blade).toBe(0);
    p.coin = 30; choose(w, p, smith.id, 'blade'); expect(p.blade).toBe(1); expect(p.coin).toBe(0);
    choose(w, p, smith.id, 'provoke'); expect(smith.provoked).toBe(true);
  });
});

describe('asking the model', () => {
  it('works with a stand-in model and survives a silent one', async () => {
    const { w, p, ai } = fresh();
    const silent = async () => null;
    expect(await planDay(w, silent)).toBe(0); expect(await direct(w, silent)).toBe(0); expect(await talk(w, p, ai[0].id, 'hello', silent)).toBeNull();
    let seen = '';
    const stand = async (_s: string, user: string) => { seen = user; return { plans: [{ id: ai[0].id, verb: 'work', target: '', say: 'Early start.' }], reply: 'Well met.', delta: 2, action: 'none' }; };
    expect(await planDay(w, stand)).toBe(1);
    expect(seen).toContain(ai[0].persona!.backstory);
    expect((await talk(w, p, ai[0].id, 'hello', stand))!.reply).toBe('Well met.');
  });
  it('keeps written missions with roles in place of names', () => {
    const store = new Map<string, string>();
    Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } });
    const { w, ai } = fresh();
    keepQuest(w, { kind: 'hunt', giver: ai[0].id, target: '', title: `${ai[0].name}'s fright`, brief: `${ai[0].name} is scared.` });
    const p = readPack(JSON.parse(store.get('ew.pack')!));
    expect(p.quests[0].title).toBe("{giver}'s fright");
    expect(readPack({ quests: [{ kind: 'bad' }], lines: 'x' })).toEqual({ version: 1, quests: [], lines: [] });
  });
});
