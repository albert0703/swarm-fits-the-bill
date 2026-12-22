// page.js: what index.html does. The numbers come from Swarm (site.js): the calculation of calc-core.mjs and the log
// that is shown. Nothing here asks the network for anything.
(() => {
'use strict';
const S = globalThis.Swarm;
const { el, tokens, usd, minutes, percent, count, sheet, bars, onPaint, colour } = S;
const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const k = (n) => `${Math.round(n / 1000)}k`;
const put = (node, value, text) => { node.dataset.value = String(value); node.textContent = text; };

S.header();

// ---- The bill ----

const START = { pay: 40, size: 1000 };   // USD an hour; million tokens of work: the values the script starts with
const order = { pay: $('pay'), size: $('size') };
// compute() gives minutes; the bill reads them in hours.
const hours = (m) => { const h = m / 60; return `${(h < 10 ? Number(h.toFixed(1)) : Math.round(h)).toLocaleString('en-US')} h`; };
const WORDS = { humanLoad: hours, time: hours, accuracy: (x) => percent(x), bill: usd, humanUsd: usd, tokensUsd: usd };
// The bars of the bill, each so that less is better, the rows in which this skill is ahead first.
const BARS = [['Your time', (r) => r.humanLoad, 'you'], ['Start to end', (r) => r.time], ['Wrong', (r) => 1 - r.accuracy], ['Tokens, USD', (r) => r.tokensUsd]];

const hash = location.hash.includes('&') ? new URLSearchParams(location.hash.slice(location.hash.indexOf('&') + 1)) : null;
order.pay.value = hash?.get('pay') ?? START.pay;
order.size.value = Math.log10(Number(hash?.get('size')) || START.size);

function readOrder() {
  let size = 10 ** Number(order.size.value);
  if (Math.abs(size / START.size - 1) < 1e-3) size = START.size;
  return { pay: Number(order.pay.value), size };
}

const round = (x) => (x >= 10 && x < 100 ? `$${Math.round(x)}` : usd(x));   // no cents in a sentence
// What this skill trades against no skill: the hours and the user's time large, then how much is right and what
// the tokens cost. The sum is a row of the table and stands in no sentence: it rests on a guess (GUESS in calc-core.mjs).
function tradeSays(was, now) {
  const differ = (f) => WORDS[f](was[f]) !== WORDS[f](now[f]), of = (f, less, more) => (differ(f) ? `${hours(Math.abs(was[f] - now[f]))} ${now[f] < was[f] ? less : more}.` : '');
  const large = [of('time', 'sooner', 'later'), of('humanLoad', 'of your time back', 'more of your time')].filter(Boolean), dollars = now.tokensUsd - was.tokensUsd;
  return [large.length ? large : ['As long as today.'], [
    differ('accuracy') ? `${percent(now.accuracy)} of the result is right in place of ${percent(was.accuracy)}.` : `As much of the result is right: ${percent(now.accuracy)}.`,
    differ('tokensUsd') ? `The tokens cost ${round(Math.abs(dollars))} ${dollars > 0 ? 'more' : 'less'}.` : 'The tokens cost the same.'].join(' ')];
}

function drawBill() {
  const { pay, size } = readOrder(), full = S.compute({ pay, size }), { noskill, skill } = full.setups;
  $('pay-out').textContent = `$${pay} an hour`;
  $('size-out').textContent = `${tokens(size * 1e6)} tokens`;
  $('size-more').textContent = `That counts the job done once, in short sessions. The bill adds longer history, reviews and work done again. With agent-swarm ${count(Math.max(1, skill.sessions))} agents do all of it.`;
  order.pay.setAttribute('aria-valuetext', $('pay-out').textContent);
  order.size.setAttribute('aria-valuetext', $('size-out').textContent);

  for (const cell of document.querySelectorAll('#bill [data-setup]')) {
    const { setup, field } = cell.dataset, value = full.setups[setup][field];
    put(cell, value, WORDS[field](value));
  }
  const [large, small] = tradeSays(noskill, skill);
  $('verdict').replaceChildren(...large.map((t) => el('span', {}, `${t} `))); $('verdict-more').textContent = small;
  $('pair').replaceChildren(...BARS.map(([name, of, kind = '']) => {
    const was = of(noskill), now = of(skill), bar = (x, c) => { const i = el('i', { class: c }); i.style.width = `${x / Math.max(was, now, 1e-9) * 100}%`; return i; };
    return el('div', {}, el('span', {}, name), el('b', {}, bar(was, 'was'), bar(now, kind)));
  }));
}
$('order').addEventListener('input', drawBill);
$('order').addEventListener('submit', (e) => e.preventDefault());

async function copyText(text, button) {
  const was = (button.dataset.label ??= button.textContent); // the label of the first click, not "Copied"
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch {
    const t = el('textarea', { class: 'sr' }); t.value = text; document.body.append(t); t.select();
    button.textContent = document.execCommand('copy') ? 'Copied' : 'Your browser refused the copy'; t.remove();
  }
  setTimeout(() => { button.textContent = was; }, 1800);
}
$('copy-link').addEventListener('click', (e) => {
  const o = readOrder(), q = new URLSearchParams({ pay: o.pay, size: Number(o.size.toPrecision(4)) });
  copyText(`${location.href.split('#')[0]}#bill&${q}`, e.target);
});
drawBill();
if (hash) document.getElementById(location.hash.slice(1).split('&')[0])?.scrollIntoView();

// ---- A session ----

let A = null, H = null;                                  // the analysis, the replay at the limit
let line = null, held = false, head = 0, playing = 0, chartScale = null;
let limit = 250000, shown = '';                          // shown: the name of the session on the page

// Running sums at each reply of the main session; an agent's replies count from the time they were sent.
function timeline(a, lists, end, reread = 0) {
  const n = a.main.length, sums = { cost: new Float64Array(n), sent: new Float64Array(n), again: new Float64Array(n), lit: lists.slice(1).map(() => new Int32Array(n)) };
  const at = lists.map(() => 0), run = { cost: 0, sent: 0, again: 0 };
  for (let i = 0; i < n; i++) {
    const t = a.main[i].t ?? 0;
    lists.forEach((list, j) => {
      const real = j ? a.agents[j - 1] : a.main;
      const go = j ? () => at[j] < list.length && (i === n - 1 || (real[at[j]].t ?? 0) <= t) : () => at[j] <= i;
      while (go()) { const r = list[at[j]++]; run.cost += r.cost; run.sent += r.context; run.again += r.again; }
      if (j) sums.lit[j - 1][i] = at[j];
    });
    sums.cost[i] = run.cost; sums.sent[i] = run.sent; sums.again[i] = run.again;
  }
  // The replies that hand over at the added cuts.
  sums.cost[n - 1] = end; sums.sent[n - 1] += reread; sums.again[n - 1] += reread;
  return sums;
}

// Puts a session on the page; false when the log holds no reply, and the page then keeps the one it has.
function show(session, agents, name, sample) {
  const a = S.analyse(session, agents);
  if (!a.main.length) { $('log-error').textContent = 'No reply of a model stands in this file. A session is a .jsonl under ~/.claude/projects.'; return false; }
  A = a; shown = name; stop(); held = false; $('hold').checked = false;
  $('log-error').textContent = '';
  $('log-name').textContent = name; $('log-name').dataset.sample = String(sample);
  $('log-badge').hidden = !sample; $('back').hidden = sample;
  // The words on what the sample is hold for the session in sample.mjs: a new draw needs them read again.
  $('log-badge').textContent = sample ? `The author's own session, run with this plugin and shown without its text: ${count(a.main.length)} replies of the main session, ${count(a.totals.calls)} with its ${count(a.agents.length)} agents, ${count(a.compactionCount)} compactions, ${hours(a.minutes)}, ${usd(a.totals.cost)} at list price.` : '';
  const m = $('missing');
  m.hidden = !a.missing; m.dataset.value = String(a.missing);
  m.textContent = a.missing ? `The tokens of ${count(a.missing)} agent${a.missing > 1 ? 's are' : ' is'} missing here, and they can be most of what was sent. This session started them, and their logs lie in another folder: the one with the session's name, beside its file, under subagents. Open the project's folder, or drop the file and that folder together.` : '';
  H = S.hold(A, limit);
  $('hold-label').textContent = `Play it held at ${k(limit)}`;
  drawSession();
  setHead(a.main.length - 1);
  return true;
}

function drawSession() {
  const a = A, t = a.totals;
  line = timeline(a, [a.main, ...a.agents], t.cost);
  $('playhead').max = String(a.main.length - 1);
  $('key-agents').hidden = $('agents').hidden = !a.agents.length;
  $('key-agents').textContent = `below: ${count(a.agents.length)} agent${a.agents.length === 1 ? '' : 's'} side by side, on a scale of their own`;
}

const EVENT = (a, i) => {
  const r = a.main[i], now = held ? H.list[i] : r;
  const c = held && now.begins ? `A new session takes over with ${k(now.context)}. ` : now.context < (held ? H.list : a.main)[i - 1]?.context && r.starts ? `A compaction: the context fell to ${k(now.context)}. ` : '';
  const tool = r.tools.map((x) => [x.name, x.target].filter(Boolean).join(' ')).slice(0, 2).join('; ');
  return `${c}Reply ${count(i + 1)} of ${count(a.main.length)}${a.agents.length ? ', its agents\' own not counted' : ''}: ${tokens(now.context)} sent to add ${tokens(now.fresh)}, ${usd(now.cost)}. ${tool ? `It called ${tool}${r.tools.length > 2 ? ` and ${r.tools.length - 2} more` : ''}.` : ''}`;
};

function setHead(i) {
  if (!A) return;
  const a = A, last = a.main.length - 1;
  head = Math.max(0, Math.min(last, Math.round(i)));
  const list = held ? H.list : a.main;
  $('playhead').value = String(head);
  $('playhead').setAttribute('aria-valuetext', `Reply ${head + 1} of ${last + 1}`);
  $('replay').dataset.ended = String(head === last);
  $('c-cost').textContent = usd(line.cost[head]); $('c-sent').textContent = tokens(line.sent[head]);
  $('key-cut').textContent = held ? 'a new session, or a compaction' : 'a compaction';
  $('c-sent-label').textContent = held ? `tokens sent so far, held at ${k(limit)}` : 'tokens sent so far';
  $('c-again').textContent = percent(line.sent[head] ? line.again[head] / line.sent[head] : 0);
  $('c-context').textContent = tokens(list[head].context);
  $('c-time').textContent = minutes(((a.main[head].t ?? 0) - (a.main[0].t ?? 0)) / 60000);
  $('ticker').textContent = EVENT(a, head);
  drawChart();
}

function drawChart() {
  if (!A || !line) return;
  const a = A, { g, w, h, dpr } = sheet($('chart')), max = Math.max(...a.main.map((r) => r.context), 1) * 1.06, box = { x: 0, y: 0, w, h, max, slots: a.main.length, dpr };
  chartScale = bars(g, a.main, { ...box, lit: held ? 0 : head + 1 });
  if (held) bars(g, H.list.slice(0, head + 1), box);
  g.fillStyle = colour('new');
  (held ? H.list : a.main).forEach((r, i) => { if (i && i <= head && (held ? r.begins || (a.main[i].starts && !r.begins && r.context < H.list[i - 1].context) : r.starts)) g.fillRect(Math.round(chartScale.xOf(i - 0.5)) - 1, 0, 1.5, h); });
  if (limit < max && held) {
    const y = h - limit / max * h;
    g.strokeStyle = colour('ink-2'); g.setLineDash([5, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]);
  }
  g.font = `13px ${colour('text')}`; g.textBaseline = 'top'; g.fillStyle = colour('ink-2'); g.textAlign = 'left';
  g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = colour('paper'); // so that no compaction mark runs through it
  g.strokeText(k(max / 1.06), 2, 0); g.fillText(k(max / 1.06), 2, 0);
  if (!a.agents.length) return;
  const s = sheet($('agents')), shown = a.agents.map((l, j) => ({ l, j })).filter((x) => x.l.length).sort((p, q) => (p.l[0].t ?? 0) - (q.l[0].t ?? 0));
  const n = shown.reduce((m, x) => m + x.l.length, 0), gap = Math.min(8, s.w * 0.25 / shown.length), room = s.w - gap * (shown.length - 1);
  const top = Math.max(...shown.map((x) => x.l.reduce((m, r) => Math.max(m, r.context), 0)));
  let x = 0;
  for (const { l, j } of shown) {
    const width = Math.max(1 / s.dpr, l.length / n * room);
    bars(s.g, held ? H.each[j + 1].list : l, { x, y: 0, w: width, h: s.h, max: top, lit: line.lit[j][head], dpr: s.dpr });
    x += width + gap;
  }
}

function stop() { cancelAnimationFrame(playing); playing = 0; $('play').textContent = 'Play'; }
function play() {
  if (playing) { stop(); return; }
  const last = A.main.length - 1, from = head >= last ? 0 : head, time = Math.min(16000, 5000 + last * 30) * (last - from) / Math.max(1, last), t0 = performance.now();
  $('play').textContent = 'Pause';
  const step = (t) => {
    const p = Math.min(1, (t - t0) / time);
    setHead(from + (last - from) * p);
    if (p < 1) playing = requestAnimationFrame(step); else stop();
  };
  playing = requestAnimationFrame(step);
}
$('play').addEventListener('click', play);
$('playhead').addEventListener('input', (e) => { stop(); setHead(Number(e.target.value)); });
$('hold').addEventListener('change', (e) => {
  held = e.target.checked;
  line = held ? timeline(A, H.each.map((h) => h.list), H.cost, H.reread) : timeline(A, [A.main, ...A.agents], A.totals.cost);
  setHead(head);
});
$('chart').addEventListener('pointerdown', (e) => { stop(); setHead(chartScale.at(e.offsetX)); });
$('chart').addEventListener('pointermove', (e) => {
  if (!A || !chartScale) return;
  const i = chartScale.at(e.offsetX), r = (held ? H.list : A.main)[i], tip = $('tip'), w = $('chart').clientWidth;
  if (!r) return;
  tip.hidden = false;
  tip.replaceChildren(el('b', {}, `Reply ${count(i + 1)}: ${usd(r.cost)}`), `${tokens(r.context)} sent, ${tokens(r.fresh)} of it new. ${tokens(r.output)} written.`);
  const x = chartScale.xOf(i);
  tip.style.left = `${Math.max(0, Math.min(w - tip.offsetWidth, x + 14 + tip.offsetWidth > w ? x - tip.offsetWidth - 14 : x + 14))}px`;
  tip.style.top = '12px';
});
$('chart').addEventListener('pointerleave', () => { $('tip').hidden = true; });
onPaint($('chart'), drawChart);

// ---- Files ----

// Reads a log a piece at a time and lets the page draw in between.
async function read(file, targets, on) {
  const reader = S.createReader({ targets }), stream = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  let rest = [], since = performance.now();
  for (;;) {
    const { done, value } = await stream.read();
    if (done) break;
    on(value.length);
    let from = 0, nl;
    while ((nl = value.indexOf('\n', from)) >= 0) {
      const part = value.slice(from, nl);
      if (rest.length) { rest.push(part); reader.push(rest.join('')); rest = []; } else if (part) reader.push(part);
      from = nl + 1;
      if (performance.now() - since > 30) { await new Promise((go) => { setTimeout(go); }); since = performance.now(); }
    }
    if (from < value.length) rest.push(value.slice(from));
  }
  if (rest.length) reader.push(rest.join(''));
  return reader.done();
}

// Files as sessions: a main log <id>.jsonl, and its agents' logs, which name their session by their folder or by sessionId.
async function group(files) {
  const by = new Map(), of = (id) => { if (!by.has(id)) by.set(id, { id, main: null, agents: [] }); return by.get(id); };
  for (const { file, path } of files) {
    const base = path.split(/[\\/]/).pop();
    if (!base.endsWith('.jsonl') || !file.size) continue;
    const folder = /([^\\/]+)[\\/]subagents[\\/]/.exec(path)?.[1];
    if (folder) of(folder).agents.push(file);
    else if (/^agent-/.test(base)) of(/"sessionId":"([^"]+)"/.exec(await file.slice(0, 200000).text())?.[1] ?? 'unknown').agents.push(file);
    else of(base.slice(0, -6)).main = file;
  }
  for (const s of by.values()) {
    if (!s.main) s.main = s.agents.sort((a, b) => b.size - a.size).shift();
    s.size = s.main.size + s.agents.reduce((n, f) => n + f.size, 0);
  }
  return [...by.values()].sort((a, b) => b.size - a.size);
}

const agentsOf = (n) => (n ? `${count(n)} agent${n === 1 ? '' : 's'}` : 'no agent');
let turn = 0;
async function open(s) {
  const mine = ++turn, body = document.body, mb = (n) => (n / 1e6).toFixed(n < 1e7 ? 1 : 0);
  body.dataset.loading = 'true'; $('log-error').textContent = ''; stop();
  let read1 = 0, told = 0;
  const on = (n) => { read1 += n; if (performance.now() - told > 120) { told = performance.now(); $('log-name').textContent = `Reading ${mb(read1)} of ${mb(s.size)} MB`; } };
  try {
    const main = await read(s.main, true, on), agents = [];
    for (const f of s.agents) { if (mine !== turn) return; const a = await read(f, false, on); if (a.calls.length) agents.push(a); }
    if (mine !== turn) return;
    if (!show(main, agents, s.main.name + (agents.length ? ` with ${agentsOf(agents.length)}` : ''), false)) toError();
  } catch (e) {
    $('log-error').textContent = `This file could not be read: ${e.message}`; toError();
  } finally { if (mine === turn) { delete body.dataset.loading; $('log-name').textContent = shown; } }
}
const toError = () => $('log-error').scrollIntoView({ block: 'center' });
async function take(files) {
  if (!files.length) return;
  document.body.dataset.loading = 'true';
  const sessions = await group(files);
  if (!sessions.length) { delete document.body.dataset.loading; $('log-error').textContent = 'There is no .jsonl with text in there. A session is a .jsonl under ~/.claude/projects.'; toError(); return; }
  const pick = $('sessions');
  $('session-pick').hidden = sessions.length < 2;
  pick.replaceChildren(...sessions.slice(0, 200).map((s, i) => el('option', { value: i }, `${new Date(s.main.lastModified).toLocaleDateString('en-CA')}, ${s.size < 1e5 ? `${Math.ceil(s.size / 1e3)} KB` : `${(s.size / 1e6).toFixed(1)} MB`}, ${agentsOf(s.agents.length)} (${s.main.name.slice(0, 8)})`)));
  pick.onchange = () => open(sessions[Number(pick.value)]);
  $('log').scrollIntoView();
  await open(sessions[0]);
}
for (const id of ['log-file', 'log-folder']) $(id).addEventListener('change', (e) => { const f = [...e.target.files].map((file) => ({ file, path: file.webkitRelativePath || file.name })); e.target.value = ''; take(f); });

async function inside(entry, path = '') {
  if (entry.isFile) return [{ path: path + entry.name, file: await new Promise((ok, no) => { entry.file(ok, no); }) }];
  const dir = entry.createReader(), out = [];
  for (;;) {
    const list = await new Promise((ok, no) => { dir.readEntries(ok, no); });
    if (!list.length) return out;
    for (const e of list) out.push(...await inside(e, `${path}${entry.name}/`));
  }
}
let over = 0;
const withFiles = (e) => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', (e) => { if (withFiles(e)) { over++; $('drop').hidden = false; } });
addEventListener('dragleave', (e) => { if (withFiles(e) && --over <= 0) { over = 0; $('drop').hidden = true; } });
addEventListener('dragover', (e) => { if (withFiles(e)) e.preventDefault(); });
addEventListener('drop', async (e) => {
  if (!withFiles(e)) return;
  e.preventDefault(); over = 0; $('drop').hidden = true;
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean), plain = [...e.dataTransfer.files];
  take(entries.length ? (await Promise.all(entries.map((x) => inside(x)))).flat() : plain.map((file) => ({ file, path: file.name })));
});

function sample() {
  turn++;
  const s = S.sampleSession();
  $('session-pick').hidden = true;
  show(s.main, s.agents, s.name, true);
}
$('back').addEventListener('click', () => { delete document.body.dataset.loading; sample(); });
// A command can hand sessions over: it copies site/ to a folder of its own, writes sessions.js there, which sets
// SwarmSessions = [{ name, main, agents }] (each session through Swarm.bare()), and puts its script tag in the place of
// the comment "sessions" in index.html. The page then opens with the first of them; with #log&agent=<n> it opens with the
// agent at place n (from 0) of the first one's list.
const given = [...globalThis.SwarmSessions ?? []], one = hash?.has('agent') ? given[0]?.agents?.[Number(hash.get('agent'))] : null;
if (one) given.unshift({ name: `${given[0].name}: one of its agents, by itself`, main: one, agents: [] });
function hand(s) { turn++; show(s.main, s.agents ?? [], s.name, false); $('back').hidden = true; }
if (given.length) {
  $('session-pick').hidden = given.length < 2;
  $('sessions').replaceChildren(...given.map((s, i) => el('option', { value: i }, s.name)));
  $('sessions').onchange = (e) => hand(given[Number(e.target.value)]);
  hand(given[0]);
  if (!location.hash) $('log').scrollIntoView();
} else sample();
// The first time the replay comes into view it plays once.
if (!still && 'IntersectionObserver' in globalThis) {
  const seen = new IntersectionObserver((e) => {
    if (!e.some((x) => x.isIntersecting)) return;
    seen.disconnect();
    if ($('log-name').dataset.sample === 'true' && !playing) play();
  }, { threshold: 0.6 });
  seen.observe($('chart'));
}
document.body.dataset.ready = 'true';
})();
