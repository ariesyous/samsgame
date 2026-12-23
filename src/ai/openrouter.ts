/**
 * The player's own OpenRouter account, joined with one-click sign-in (PKCE). There is no server of ours: the browser
 * talks to OpenRouter directly. The key lasts for this tab unless the player asks to be remembered, and it never
 * goes into a save or to a friend.
 */
const KEY = 'ew.key', VERIFIER = 'ew.verifier', REMEMBER = 'ew.remember', PREF = 'ew.ai';
const BASE = 'https://openrouter.ai';

export const MODELS = [
  { id: 'anthropic/claude-haiku-5.5', name: 'Claude Haiku 5.5', effort: 'none' },
  { id: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', effort: 'none' },
  { id: 'google/gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', effort: 'minimal' },
] as const;

export interface Prefs { model: string; cap: number }
export function prefs(): Prefs {
  let p: Partial<Prefs> = {};
  try { p = JSON.parse(localStorage.getItem(PREF) ?? '{}'); } catch { /* defaults */ }
  return { model: MODELS.some((m) => m.id === p.model) ? p.model! : MODELS[0].id, cap: Number(p.cap) > 0 ? Number(p.cap) : 0.25 };
}
export const setPrefs = (p: Partial<Prefs>) => localStorage.setItem(PREF, JSON.stringify({ ...prefs(), ...p }));

export const key = () => sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
export const signedIn = () => !!key();
export const remembered = () => localStorage.getItem(REMEMBER) === '1';
export function setRemember(on: boolean) {
  const k = key();
  localStorage.setItem(REMEMBER, on ? '1' : '0');
  if (on && k) localStorage.setItem(KEY, k); else localStorage.removeItem(KEY);
  if (k) sessionStorage.setItem(KEY, k);
}
export function signOut() { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); }

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Leave for OpenRouter's sign-in page. It offers a spending limit and an end date, which the player can change. */
export async function signIn() {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(VERIFIER, verifier);
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const q = new URLSearchParams({ callback_url: location.origin + location.pathname, code_challenge: challenge, code_challenge_method: 'S256', limit: '2', expiration: '30-days', key_label: 'Emberwick' });
  location.assign(`${BASE}/auth?${q}`);
}

/** On the way back from signing in: trade the code for a key. Returns a message if something went wrong. */
export async function finishSignIn(): Promise<string | null> {
  const url = new URL(location.href), code = url.searchParams.get('code'), verifier = sessionStorage.getItem(VERIFIER);
  if (!code || !verifier) return null;
  url.searchParams.delete('code');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
  sessionStorage.removeItem(VERIFIER);
  try {
    const r = await fetch(`${BASE}/api/v1/auth/keys`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }) });
    const body = await r.json();
    if (!r.ok || typeof body.key !== 'string') return 'OpenRouter did not accept that sign-in. Please try again.';
    sessionStorage.setItem(KEY, body.key);
    if (remembered()) localStorage.setItem(KEY, body.key);
    return null;
  } catch { return 'Could not reach OpenRouter. Please try again.'; }
}

/** What this visit has cost, and why the AI last went quiet. */
export const spend = { dollars: 0, calls: 0, trouble: '' };
const recent: number[] = [];
export const MAX_PER_HOUR = 90;

export function mayCall(now = Date.now()) {
  while (recent.length && now - recent[0] > 3600e3) recent.shift();
  if (!signedIn()) return false;
  if (spend.dollars >= prefs().cap) { spend.trouble = 'This visit has reached your spending cap.'; return false; }
  if (recent.length >= MAX_PER_HOUR) { spend.trouble = 'Too many calls this hour. The AI is resting.'; return false; }
  return true;
}

export type Ask = (system: string, user: string, name: string, schema: object, maxTokens: number) => Promise<unknown>;

/** Ask for an answer in a given shape. Returns null on any failure: the game carries on with its scripts. */
export const ask: Ask = async (system, user, name, schema, maxTokens) => {
  if (!mayCall()) return null;
  recent.push(Date.now());
  const model = MODELS.find((m) => m.id === prefs().model)!;
  try {
    const r = await fetch(`${BASE}/api/v1/chat/completions`, {
      method: 'POST', signal: AbortSignal.timeout(25000),
      headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', 'X-Title': 'Emberwick' },
      body: JSON.stringify({
        model: model.id, max_tokens: maxTokens, reasoning: { effort: model.effort }, usage: { include: true },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
        provider: { require_parameters: true },
      }),
    });
    const body = await r.json();
    if (!r.ok) {
      spend.trouble = r.status === 401 ? 'Your sign-in has expired.' : r.status === 402 ? 'Your OpenRouter account or key is out of credit.' : `OpenRouter said: ${String(body?.error?.message ?? r.status).slice(0, 120)}`;
      if (r.status === 401) signOut();
      return null;
    }
    spend.calls++; spend.dollars += Number(body.usage?.cost) || 0; spend.trouble = '';
    return JSON.parse(body.choices[0].message.content);
  } catch { spend.trouble = 'The AI did not answer.'; return null; }
};
