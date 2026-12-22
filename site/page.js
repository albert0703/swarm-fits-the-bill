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

// The function gives minutes and shares; the bill reads minutes in hours.
const hours = (m) => { const h = m / 60; return `${(h < 10 ? Number(h.toFixed(1)) : Math.round(h)).toLocaleString('en-US')} h`; };
const spell = (m) => (m < 90 ? minutes(m) : hours(m));                       // a stretch of time inside a sentence
const round = (x) => (x >= 10 && x < 100 ? `$${Math.round(x)}` : usd(x));   // no cents in a sentence
const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
// The five figures of a column, in the order of the bill's rows, and their names on a switch's line.
const WORDS = { bill: usd, tokensUsd: usd, time: hours, humanLoad: hours, rightAtCheckin: (x) => percent(x) };
const FIELDS = Object.keys(WORDS);
const LINE = { bill: 'Bill', tokensUsd: 'Tokens', time: 'Job takes', humanLoad: 'Your time', rightAtCheckin: 'Right at check-in' };

// What a design is and what goes without it, after the README's five.
const WHY = {
  division: 'The work is divided so that a session stays within its 250k limit, and pieces run side by side. Without it one session does the whole job by itself.',
  selfManaging: 'The session routes the work to the right part by itself and gives a session what it needs. Without it you type a command for each stage, and the next stage waits for you.',
  compaction: 'A compaction leaves the plan, the rules and the skill in their files and carries what is new. Without it the summary keeps a short, changed copy of them, and work goes on from that copy.',
  direction: 'The direction is settled with you and checked by a second agent before work is built on it. Without it agents can build on a wrong reading of you, and that work is done again.',
  planFiles: 'The plan and spec are kept while the work goes on, so a session after a compaction reads them. Without them a compaction keeps part of what you asked for, and you find the rest missing when you next look.',
};
// The switches' arcs: a design leans on another when, with that one out, switching this one off moves the bill by less.
// The page draws a link only where the function says so at the job on it; `text` is what goes, after the README.
const LINKS = [
  { from: 'compaction', to: 'division', text: 'Divided sessions still compact, and each compaction now keeps a changed copy of the plan.' },
  { from: 'planFiles', to: 'division', text: 'No file holds the plan, so a piece is handed over from memory.' },
  { from: 'division', to: 'planFiles', text: 'With one session there is no hand-over for the files to carry.' },
  { from: 'compaction', to: 'planFiles', text: 'The summary keeps a second copy of the plan beside the file.' },
  { from: 'direction', to: 'planFiles', text: 'The files can hold a wrong reading of you.' },
  { from: 'planFiles', to: 'compaction', text: 'There is no file for the summary to leave the plan to.' },
  { from: 'planFiles', to: 'direction', text: 'What you settled is not written down, and a compaction can lose it.' },
];
// What you lose with a design out, shown when the function says your time goes up.
const YOURS = {
  division: 'One session holds the whole job, and you sit beside it longer.',
  selfManaging: 'You type the command that starts each stage.',
  compaction: 'You give again what a compaction dropped.',
  direction: 'You correct work built on a wrong reading of you.',
  planFiles: 'When you look, more of what you asked for is lost, and you correct it.',
};

const hash = location.hash.includes('&') ? new URLSearchParams(location.hash.slice(location.hash.indexOf('&') + 1)) : null;
const order = { pay: $('pay'), work: $('work'), there: $('there') };
if (hash?.has('pay')) order.pay.value = hash.get('pay');
if (hash?.has('work')) order.work.value = hash.get('work');
if (hash?.has('there')) order.there.checked = hash.get('there') !== '0';
let work = Number(order.work.defaultValue);                                  // the last job typed that the function takes

$('designs').append(...S.DESIGNS.map((d) => el('label', { class: 'design' },
  el('input', { type: 'checkbox', 'data-design': d.id, checked: true, role: 'switch' }),
  el('b', {}, `${d.number}. ${d.name}`),
  el('span', { class: 'lines', 'data-line': d.id }, FIELDS.map((f) => el('span', {}, el('i', {}, LINE[f]), el('em', { 'data-field': f })))),
  el('small', { class: 'loses', 'data-loses': d.id }))));
const switches = [...document.querySelectorAll('#designs input[data-design]')];
if (hash?.has('on')) for (const i of switches) i.checked = hash.get('on').split('.').includes(i.dataset.design);

// What the visitor has set: the pay in USD an hour, the job in million tokens of work, whether he is there, the switches.
function readOrder() {
  const typed = Number(order.work.value);
  if (Number.isFinite(typed) && typed > 0) work = typed;
  return { pay: Number(order.pay.value), work, there: order.there.checked, designs: Object.fromEntries(switches.map((i) => [i.dataset.design, i.checked])) };
}
// This skill's row with these switches; a design that is not named is on.
const skillWith = (o, designs) => S.bill({ work: o.work, there: o.there, pay: o.pay, designs });
const without = (...ids) => Object.fromEntries(ids.map((id) => [id, false]));

// A change in one of the five figures: its sign and its size. The full number stands in data-value.
function signed(field, x) {
  const a = Math.abs(x), time = field === 'time' || field === 'humanLoad', share = field === 'rightAtCheckin';
  if (time ? a < 0.5 : a < 0.005) return 'the same';
  return `${x > 0 ? '+' : '\u2212'}${share ? `${Math.round(a * 100)} pts` : time ? spell(a) : usd(a)}`;
}

// What this skill saves against no skill on the bill, on the price of the tokens, on the job's time and on his; a
// saving under 0 is a cost. The two skills' columns are named when they have figures.
function verdictSays(setups) {
  const { noskill, skill } = setups, bad = [noskill, skill].find((r) => r.state !== 'ok');
  if (bad) return ['No figure for this job.', bad.why];
  const bill = noskill.bill - skill.bill, tok = noskill.tokensUsd - skill.tokensUsd, time = noskill.time - skill.time, you = noskill.humanLoad - skill.humanLoad;
  const large = Math.abs(bill) < 0.005 ? 'This skill’s bill is the same as with no skill.' : bill > 0 ? `This skill saves ${round(bill)} on this bill.` : `This skill costs ${round(-bill)} more on this bill.`;
  const price = Math.abs(tok) < 0.005 ? 'the same' : `${round(Math.abs(tok))} ${tok > 0 ? 'less' : 'more'}`;
  const job =Math.abs(time) < 0.5 ? 'takes as long' : `ends ${spell(Math.abs(time))} ${time > 0 ? 'sooner' : 'later'}`;
  const mine = Math.abs(you) < 0.5 ? 'the same of your time' : `${spell(Math.abs(you))} ${you > 0 ? 'less' : 'more'} of your time`;
  const others = ['light', 'heavy'].filter((id) => setups[id].state === 'ok').map((id) => {
    const more = setups[id].bill - skill.bill;
    return ` Against the ${S.SETUP_NAMES[id].toLowerCase()} the bill is ${round(Math.abs(more))} ${more >= 0 ? 'lower' : 'higher'}.`;
  }).join('');
  return [large, `Against no skill: the tokens cost ${price}, the job ${job}, and it takes ${mine}.${others}`];
}

// Two bars per result, no skill above and this skill below, each so that less is better.
const PAIRS = [['Tokens, USD', (r) => r.tokensUsd], ['Start to end', (r) => r.time], ['Your time', (r) => r.humanLoad, 'you'], ['Wrong at a check-in', (r) => 1 - r.rightAtCheckin]];
function drawPair({ noskill, skill }) {
  const has = noskill.state === 'ok' && skill.state === 'ok';
  $('pair').replaceChildren(...(has ? PAIRS : []).map(([name, of, kind = '']) => {
    const was = of(noskill), now = of(skill), bar = (x, c) => { const i = el('i', { class: c }); i.style.width = `${x / Math.max(was, now, 1e-9) * 100}%`; return i; };
    return el('div', {}, el('span', {}, name), el('b', {}, bar(was, 'was'), bar(now, kind)));
  }));
}

// A line under the table for each fact of the rows shown.
function slipNotes(o, setups) {
  const rows = S.SETUP_IDS.map((id) => ({ name: S.SETUP_NAMES[id], ...setups[id] })).filter((r) => r.state === 'ok');
  const notes = [], marked = rows.filter((r) => r.mark === 'below' || r.mark === 'above').map((r) => r.name);
  if (marked.length) notes.push(['mark', `${listed(marked)}: counted on the nearest counted job’s figures per 1M.`]);
  for (const pair of new Set(rows.filter((r) => r.lineBetween).map((r) => r.lineBetween.join(' ')))) {
    const [low, high] = pair.split(' ').map(Number);
    notes.push(['line', `${listed(rows.filter((r) => r.lineBetween?.join(' ') === pair).map((r) => r.name))}: a side lies on the line between two counted runs, of ${tokens(low * 1e6)} and ${tokens(high * 1e6)} tokens.`]);
  }
  if (o.work > 5 && setups.noskill.state === 'ok') notes.push(['one-session', 'No skill is one session doing the whole job by itself.']);
  return notes.map(([kind, text]) => el('li', { 'data-note': kind }, text));
}

let arcs = [];                                                               // the links that hold at the job on the page
// An arc per pair, with a dot at each design that is held in it. The switches stand in a row, or under one another.
function drawArcs(on) {
  const rows = new Map(switches.map((i) => [i.dataset.design, i.closest('.design')])), web = $('links');
  const across = rows.get('division').offsetTop === rows.get('selfManaging').offsetTop;
  const wide = web.clientWidth, tall = web.clientHeight, ids = S.DESIGN_IDS, ns = 'http://www.w3.org/2000/svg';
  const shape = (name, a) => { const e = document.createElementNS(ns, name); for (const [key, v] of Object.entries(a)) e.setAttribute(key, v); return e; };
  const pairs = new Map();
  for (const l of arcs) { const id = [l.from, l.to].sort().join(' '); pairs.set(id, [...pairs.get(id) ?? [], l]); }
  web.replaceChildren(...[...pairs.values()].flatMap((links) => {
    const [{ from, to }] = links, reach = 0.3 + 0.7 * Math.abs(ids.indexOf(from) - ids.indexOf(to)) / (ids.length - 1);
    const at = (id) => { const r = rows.get(id); return across ? r.offsetLeft + r.offsetWidth / 2 : r.offsetTop + 20; };
    const state = (l) => (on[l.from] && on[l.to] ? '' : on[l.to] ? 'broken' : 'gone'), states = links.map(state);
    const p = at(from), q = at(to), bend = reach * (across ? tall * 1.3 : wide * 1.24);
    return [shape('path', { d: across ? `M${p} 2 C${p} ${bend}, ${q} ${bend}, ${q} 2` : `M4 ${p} C${bend} ${p}, ${bend} ${q}, 4 ${q}`, class: states.includes('broken') ? 'broken' : states[0] }),
      ...links.map((l) => shape('circle', { cx: across ? at(l.to) : 5, cy: across ? 4 : at(l.to), r: 4, class: state(l) }))];
  }));
}

// The switches: each one's line, the arcs, what goes with a design that is out, and what the job loses with them.
function drawDesigns(o) {
  const five = skillWith(o, {}), now = skillWith(o, o.designs), offs = new Map(S.DESIGN_IDS.map((id) => [id, skillWith(o, without(id))]));
  arcs = LINKS.filter(({ from, to }) => {
    const held = offs.get(to), gone = offs.get(from), both = skillWith(o, without(from, to));
    return [five, held, gone, both].every((r) => r.state === 'ok') && both.bill - gone.bill < held.bill - five.bill - 0.5;
  });
  for (const d of S.DESIGNS) {
    const off = offs.get(d.id), has = off.state === 'ok' && five.state === 'ok';
    for (const cell of document.querySelectorAll(`[data-line="${d.id}"] [data-field]`)) {
      const field = cell.dataset.field;
      if (has) put(cell, off[field] - five[field], signed(field, off[field] - five[field]));
      else { delete cell.dataset.value; cell.textContent = 'no figure'; }
    }
    const up = o.designs[d.id], row = document.querySelector(`[data-design="${d.id}"]`).closest('.design');
    const lost = up ? arcs.filter((l) => l.to === d.id && !o.designs[l.from]) : [];
    row.classList.toggle('out', !up); row.classList.toggle('weak', lost.length > 0);
    document.querySelector(`[data-loses="${d.id}"]`).replaceChildren(...lost.map((l) => el('span', { 'data-from': l.from }, l.text)),
      ...(!up && has && off.humanLoad - five.humanLoad > 0.5 ? [el('span', { class: 'you' }, YOURS[d.id])] : []));
  }
  drawArcs(o.designs);

  const out = S.DESIGNS.filter((d) => !o.designs[d.id]), loss = $('loss');
  loss.classList.toggle('on', out.length > 0);
  if (now.state !== 'ok' || five.state !== 'ok') { delete loss.dataset.value; loss.textContent = now.why ?? five.why; return; }
  if (!out.length) { put(loss, 0, 'The five are set together: one holds up another. Take one out and see what goes with it.'); return; }
  const more = now.bill - five.bill, held = S.DESIGNS.filter((d) => arcs.some((l) => l.to === d.id && o.designs[d.id] && !o.designs[l.from]));
  const names = (list) => `design${list.length > 1 ? 's' : ''} ${listed(list.map((d) => String(d.number)))}`;
  const bill = Math.abs(more) < 0.005 ? 'costs the same' : more > 0 ? `costs ${round(more)} more` : `is ${round(-more)} cheaper`;
  const worse = [
    now.time - five.time > 0.5 ? `ends ${spell(now.time - five.time)} later` : '',
    now.humanLoad - five.humanLoad > 0.5 ? `takes ${spell(now.humanLoad - five.humanLoad)} more of your time` : '',
    five.rightAtCheckin - now.rightAtCheckin >= 0.005 ? `is ${percent(now.rightAtCheckin)} right at a check-in in place of ${percent(five.rightAtCheckin)}` : '',
  ].filter(Boolean);
  const costs = !worse.length ? bill : more < -0.005 ? `${bill}, but ${listed(worse)}` : listed([bill, ...worse]);
  const who = held.length ? ` ${names(held).replace('d', 'D')} lose${held.length === 1 ? 's' : ''} with ${out.length > 1 ? 'them' : 'it'}.` : '';
  put(loss, more, `Without ${names(out)} the job ${costs}.${who}`);
}

// What each design moves, and why: its own figures at this job before the check-ins (termOf), and its README line.
function drawWhys(o) {
  $('whys').replaceChildren(
    el('p', {}, 'A switch’s line counts your check-ins: what a design leaves wrong is corrected then, and your time and the work done again stand in it. The figures below are each design’s own, before your check-ins.'),
    ...S.DESIGNS.flatMap((d) => {
      const t = S.termOf({ work: o.work, there: o.there, design: d.id });
      const own = t.state === 'ok' ? `At your job, without it: tokens ${signed('tokensUsd', t.change.tokensUsd)}, the job’s time ${signed('time', t.change.time)}, your time ${signed('humanLoad', t.change.humanLoad)}.` : t.why;
      return [el('h4', {}, `${d.number}. ${d.name}`), el('p', {}, WHY[d.id]), el('p', { 'data-own': d.id }, own),
        // Design 5's line in the README is from an earlier count, so its figures here are the function's alone.
        ...(d.id === 'planFiles' ? [] : [el('p', {}, `In the README, for a job of ${S.R_JOBS.S2t.work}M tokens: ${d.figure}`)])];
    }),
    el('p', {}, 'The equation, the measured values and the guesses: ', el('a', { href: `${S.REPO}/blob/main/CALCULATION.md` }, 'CALCULATION.md'), '.'));
}

const RISK = { guess: 'Let it guess', 'ask-present': 'Ask, if you are there', 'ask-interrupt': 'Interrupt you' };
function drawQuestions(pay) {
  const asked = S.questionsOf(pay, S.modelPrice(), S.GUESS.SWITCH);
  $('ask-note').textContent = `By your pay: an answer you give while you are there costs ${usd(asked.answer.present)} of your time, one that pulls you out of other work ${usd(asked.answer.interrupt)}. A question is worth it when a wrong guess risks more. A piece is the part of the job that one session does.`;
  $('questions').replaceChildren(...asked.questions.map((q) => el('tr', {},
    el('td', {}, S.QUESTIONS.find((x) => x.id === q.id).label),
    el('td', { 'data-question': q.id, 'data-value': q.risk, 'data-answer': q.answer }, usd(q.risk)),
    el('td', {}, RISK[q.answer]))));
}

function drawBill() {
  const o = readOrder(), { setups } = S.bills(o);
  $('pay-out').textContent = `$${o.pay} an hour`;
  order.pay.setAttribute('aria-valuetext', $('pay-out').textContent);
  $('work-more').textContent = `Work counted once, without the history sent again. The figures run from ${S.RANGE[0]}M to ${S.RANGE[1]}M.`;
  for (const cell of document.querySelectorAll('#slip td[data-setup][data-field]')) {
    const row = setups[cell.dataset.setup], field = cell.dataset.field, has = row.state === 'ok';
    cell.classList.toggle('none', !has);
    if (has) put(cell, row[field], WORDS[field](row[field]));
    else { delete cell.dataset.value; cell.textContent = row.why; }
  }
  for (const head of document.querySelectorAll('#slip th[data-setup]')) head.dataset.state = setups[head.dataset.setup].state;
  const [large, small] = verdictSays(setups);
  $('verdict').textContent = large; $('verdict-more').textContent = small;
  drawPair(setups);
  $('slip-note').replaceChildren(...slipNotes(o, setups));
  drawDesigns(o);
  drawWhys(o);
  drawQuestions(o.pay);
}
$('order').addEventListener('input', drawBill);
$('order').addEventListener('submit', (e) => e.preventDefault());
new ResizeObserver(() => drawArcs(readOrder().designs)).observe($('designs'));

async function copyText(text, button) {
  const was = (button.dataset.label ??= button.textContent); // the label of the first click, not "Copied"
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch {
    const t = el('textarea', { class: 'sr' }); t.value = text; document.body.append(t); t.select();
    button.textContent = document.execCommand('copy') ? 'Copied' : 'Your browser refused the copy'; t.remove();
  }
  setTimeout(() => { button.textContent = was; }, 1800);
}
$('copy-link').addEventListener('click', (e) => {
  const o = readOrder(), q = new URLSearchParams({ pay: o.pay, work: o.work, there: o.there ? 1 : 0, on: S.DESIGN_IDS.filter((id) => o.designs[id]).join('.') });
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
