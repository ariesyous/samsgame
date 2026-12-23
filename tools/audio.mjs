/**
 * Makes the game's sound files with ElevenLabs, from the list in src/audio/list.ts.
 * Needs Node 24, ffmpeg, and ELEVENLABS_API_KEY in the environment or in .env.local.
 *
 *   npm run audio                      make whatever is missing
 *   npm run audio -- --dry-run         say what that would be, and roughly what it costs
 *   npm run audio -- --redo hit coin   ask for new takes of these (costs credits again)
 *   npm run audio -- --only music      only names containing "music"
 *   npm run audio -- --rebuild         remake the files from the saved downloads (free)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOUNDS } from '../src/audio/list.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** What ElevenLabs sent back. Not committed, so a change of trimming costs nothing. */
const RAW = join(root, '.audio-raw');
const OUT = join(root, 'src', 'audio', 'files');
const API = 'https://api.elevenlabs.io/v1';
const RATE = 44100;
/** Loops: the seconds blended from the end back into the start, and repeated either side so MP3 padding cannot open a gap. */
const BLEND = 3, WRAP = 0.5;

const argv = process.argv.slice(2);
const flag = (f) => argv.includes(f);
const after = (f) => { const i = argv.indexOf(f); if (i < 0) return []; const rest = argv.slice(i + 1), end = rest.findIndex((a) => a.startsWith('--')); return end < 0 ? rest : rest.slice(0, end); };
const redo = after('--redo'), only = after('--only');
for (const n of redo) if (!SOUNDS[n]) throw new Error(`No sound called "${n}".`);

const jobs = Object.entries(SOUNDS).flatMap(([name, spec]) => Array.from({ length: spec.takes ?? 1 }, (_, i) => {
  const file = (spec.takes ?? 1) > 1 ? `${name}-${i + 1}` : name;
  return { name, spec, file, raw: join(RAW, `${file}.mp3`), out: join(OUT, `${file}.mp3`) };
})).filter((j) => (!only.length || only.some((o) => j.name.includes(o))) && (!redo.length || redo.includes(j.name)));

const looping = (s) => s.sort === 'loop' || s.sort === 'music';
/** What to ask for: a loop needs spare at both ends, which gets cut away or blended. */
const asked = (s) => (s.sort === 'music' ? s.seconds + BLEND + 8 : s.sort === 'loop' ? Math.min(30, s.seconds + BLEND + 1) : s.seconds);

const fetchList = jobs.filter((j) => redo.length || (!existsSync(j.raw) && (!existsSync(j.out))));
const buildList = jobs.filter((j) => fetchList.includes(j) || (existsSync(j.raw) && (flag('--rebuild') || !existsSync(j.out))));

const secondsOf = (sorts) => fetchList.filter((j) => sorts.includes(j.spec.sort)).reduce((n, j) => n + asked(j.spec), 0);
const effects = secondsOf(['sfx', 'loop']), tunes = secondsOf(['music', 'jingle']);
console.log(`${fetchList.length} to generate: ${Math.round(effects)} s of effects and ${(tunes / 60).toFixed(1)} min of music.`);
console.log(`Roughly ${Math.round((effects * 40 + (tunes / 60) * 900) / 1000)}k credits.`);
if (flag('--dry-run')) process.exit(0);

if (!process.env.ELEVENLABS_API_KEY && existsSync(join(root, '.env.local'))) process.loadEnvFile(join(root, '.env.local'));
const key = process.env.ELEVENLABS_API_KEY?.trim();
if (fetchList.length && !key) { console.error('No key. Put ELEVENLABS_API_KEY=... in .env.local.'); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(path, body) {
  for (let tries = 0; ; tries++) {
    const res = await fetch(`${API}${path}`, body
      ? { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000) }
      : { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(30_000) });
    if (res.ok) return res;
    const text = (await res.text()).slice(0, 600);
    if ((res.status === 429 || res.status >= 500) && tries < 4) { await sleep(3000 * 2 ** tries); continue; }
    throw Object.assign(new Error(`${res.status} ${text}`), { status: res.status });
  }
}

/** Credits used and allowed, if the key may read them. */
const balance = () => ask('/user/subscription').then((r) => r.json()).then((s) => ({ tier: s.tier, used: s.character_count, limit: s.character_limit })).catch(() => null);

async function download(j) {
  const s = j.spec;
  const res = s.sort === 'music' || s.sort === 'jingle'
    ? await ask('/music?output_format=mp3_44100_128', { prompt: s.prompt, music_length_ms: Math.round(Math.max(3, asked(s)) * 1000), force_instrumental: true, model_id: 'music_v2_5' })
    : await ask('/sound-generation?output_format=mp3_44100_128', { text: s.prompt, duration_seconds: asked(s), prompt_influence: s.sort === 'loop' ? 0.4 : 0.6 });
  writeFileSync(j.raw, Buffer.from(await res.arrayBuffer()));
}

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', ...args], { input, maxBuffer: 1 << 29 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.error?.message ?? r.stderr}`);
  return r.stdout;
}

/** The stretch between the quiet way in and the quiet way out, judged against the usual level. */
function steady(pcm, channels, from, to) {
  const size = RATE / 2, levels = [];
  for (let at = from; at + size <= to; at += size) {
    let sum = 0;
    for (let i = at * channels; i < (at + size) * channels; i++) sum += pcm[i] * pcm[i];
    levels.push(Math.sqrt(sum / (size * channels)));
  }
  const usual = [...levels].sort((a, b) => a - b)[levels.length >> 1];
  let a = 0, b = levels.length;
  while (a < b && levels[a] < usual * 0.35) a++;
  while (b > a && levels[b - 1] < usual * 0.35) b--;
  return [from + a * size, from + b * size];
}

/** One-shots are trimmed tight and peak-levelled. Loops are cut, blended end to start and levelled by average. */
function build(j) {
  const s = j.spec, channels = s.sort === 'music' || s.sort === 'jingle' ? 2 : 1;
  const bytes = ffmpeg(['-i', j.raw, '-f', 'f32le', '-ac', String(channels), '-ar', String(RATE), '-']);
  const pcm = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const frames = pcm.length / channels;
  const loud = (i, floor) => { for (let c = 0; c < channels; c++) if (Math.abs(pcm[i * channels + c]) > floor) return true; return false; };
  let from = 0, to = frames;
  const floor = 0.006;
  while (from < to && !loud(from, floor)) from++;
  while (to > from && !loud(to - 1, floor)) to--;
  if (to - from < RATE * 0.02) throw new Error('came back silent');

  let out;
  if (looping(s)) {
    // Music tends to ease in and fade out, which would be heard every time round.
    if (s.sort === 'music') [from, to] = steady(pcm, channels, from, to);
    // The game expects exactly the listed length, so a take that is a little short gives up some of the blend.
    const length = Math.round(s.seconds * RATE);
    const blend = Math.min(BLEND * RATE, to - from - length);
    if (blend < RATE) throw new Error(`too short to loop: ${((to - from) / RATE).toFixed(1)} s`);
    const body = pcm.slice(from * channels, (from + length) * channels);
    for (let i = 0; i < blend; i++) {
      const t = i / blend, up = Math.sin((t * Math.PI) / 2), down = Math.cos((t * Math.PI) / 2);
      for (let c = 0; c < channels; c++) body[i * channels + c] = body[i * channels + c] * up + pcm[(from + length + i) * channels + c] * down;
    }
    const pad = Math.round(WRAP * RATE) * channels;
    out = new Float32Array(body.length + pad * 2);
    out.set(body.subarray(body.length - pad), 0); out.set(body, pad); out.set(body.subarray(0, pad), pad + body.length);
  } else {
    out = pcm.slice(from * channels, to * channels);
    const n = out.length / channels, fadeIn = Math.min(n, RATE * 0.003), fadeOut = Math.min(n, RATE * (s.sort === 'jingle' ? 0.6 : 0.04));
    for (let i = 0; i < n; i++) {
      const g = Math.min(1, i / fadeIn, (n - 1 - i) / fadeOut);
      for (let c = 0; c < channels; c++) out[i * channels + c] *= g;
    }
  }

  let peak = 0, sum = 0;
  for (const v of out) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  const rms = Math.sqrt(sum / out.length);
  const gain = looping(s) ? Math.min(0.89 / peak, 0.13 / rms) : 0.89 / peak;
  for (let i = 0; i < out.length; i++) out[i] *= gain;

  ffmpeg(['-y', '-f', 'f32le', '-ac', String(channels), '-ar', String(RATE), '-i', '-', '-b:a', channels === 2 ? '112k' : '80k', '-map_metadata', '-1', j.out], Buffer.from(out.buffer));
}

mkdirSync(RAW, { recursive: true });
mkdirSync(OUT, { recursive: true });
const before = fetchList.length ? await balance() : null;
if (before) console.log(`Plan "${before.tier}": ${before.limit - before.used} of ${before.limit} credits left.`);

const failed = [];
for (const [i, j] of buildList.entries()) {
  try {
    if (fetchList.includes(j)) await download(j);
    build(j);
    console.log(`[${i + 1}/${buildList.length}] ${j.file}`);
  } catch (e) {
    console.error(`[${i + 1}/${buildList.length}] ${j.file} FAILED: ${e.message}`);
    failed.push(j.file);
    // A bad key or an empty account will not get better by going on.
    if ([401, 402, 403].includes(e.status)) break;
  }
}

const end = before ? await balance() : null;
if (end) console.log(`Used ${end.used - before.used} credits; ${end.limit - end.used} left.`);
if (failed.length) { console.error(`Failed: ${failed.join(', ')}. Run again to retry.`); process.exit(1); }
