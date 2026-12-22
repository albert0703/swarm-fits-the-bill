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
  planFiles: 'The plan and spec are kept while the work goes on, so a session after a compaction reads them. Without them a compaction keeps only part of the session’s content (what was asked, found, decided and shared), and you find the rest lost or wrong when you next look.',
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
  planFiles: 'When you look, more of the session’s content is lost or wrong, and you correct it.',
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

// The size the played log is also held at; a stretch this long with nothing in the log is out of its clock (minutes);
// a saving this close to 0, of a dollar and of a minute, is printed as no difference.
const LIMIT = 250000, PAUSE = 15, SAME_USD = 0.005, SAME_MINUTES = 0.5;
let H = null;                                            // the session on the page
let head = 0, playing = 0, shown = '';                   // head: a minute of its clock; shown: its name

// What the page prints of a log: its job for the calculation, the two sides and what stands between them. The one place
// the page makes them. a: analyse() of the log. set: whether the person was there, when the visitor has said it; else
// it is read from the messages typed.
function replayOf(a, pay, set) {
  const side = S.ranWithSkill(a) ? 'skill' : 'noskill';
  const clock = S.workingMinutes(a, PAUSE);
  const there = set ?? S.sittingsSpan(a) / clock >= 0.5;
  // Million tokens the log's sessions took in, less what their starts and compactions put there; null: none is left.
  const content = S.contentOf({ fresh: a.totals.fresh, sessions: 1 + a.agents.length, compactions: a.compactionCount, starts: a.startFresh, afters: a.afterFresh });
  const work = content === null ? null : S.workOf(content, side, there);  // null: no job, and so no row
  // A row the calculation throws on is one with no figure yet.
  const row = (setup) => {
    if (work === null) return null;
    try { return S.bill({ work, there, pay, setup }); } catch (e) { console.warn(e); return { setup, state: 'open' }; }
  };
  const rows = [row(side), row(side === 'skill' ? 'noskill' : 'skill')];
  const held = S.hold(a, LIMIT);
  const result = S.compare({ log: { cost: a.totals.cost, minutes: clock, sent: a.totals.sent / 1e6 }, held: { cost: held.cost, sent: held.sent / 1e6 },
    ran: rows[0], other: rows[1], pay, ranWith: side, unpriced: a.unpriced });
  return { ...result, side, there, clock, work, rows, hold: held };
}

// A log with a model of no list price, or with no dollar in it, has no bill.
const priced = (a) => !a.unpriced && a.totals.cost > 0;

// The figures of the replay as a visitor reads them. A saving under 0 is said by its words and its colour, so these
// drop the sign. null: the side has no such figure.
const said = (format) => (x) => (x === null ? 'no figure' : format(x));
const money = said((x) => `$${Math.abs(x) >= 100 ? count(Math.abs(x)) : Math.abs(x).toFixed(2)}`);
const lasting = said((m) => (Math.abs(m) < 90 ? `${Math.round(Math.abs(m))} min` : `${(Math.abs(m) / 60).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`));
const millions = (n) => (n === null ? 'no count' : tokens(Math.abs(n) * 1e6));             // n: million tokens; 8k, 1.6M, 812M
const right = said((x) => `${x > 0.995 ? (Math.floor(x * 1000) / 10).toFixed(1) : Math.round(x * 100)}%`);   // a share under 1 does not print as 100
const signedUsd = said((x) => `${x <= -SAME_USD ? '-' : ''}${money(x)}`);
// The two sides in a small line are printed as finely as the large figure over them: cents where money() gives that
// figure cents, and minutes where lasting() gives it minutes.
const moneyAs = (figure) => said((x) => `$${Math.abs(x).toLocaleString('en-US', Math.abs(figure) < 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`);
const lastingAs = (figure) => (figure !== null && Math.abs(figure) < 90 ? said((m) => `${Math.round(Math.abs(m))} min`) : lasting);
const sign = (x, same = SAME_USD) => (x === null ? null : Math.abs(x) < same ? 0 : Math.sign(x));
const word = (way, saved, lost, same) => (way > 0 ? saved : way < 0 ? lost : same);
const many = (n, one, more = `${one}s`) => `${count(n)} ${n === 1 ? one : more}`;
const bold = (text) => el('b', {}, text);

// Who the page speaks of: the sample is the author's session, any other log the visitor's own.
const whose = (sample) => (sample
  ? { Your: 'The author\'s', your: 'the author\'s', you: 'the author', correct: 'he corrects' }
  : { Your: 'Your', your: 'your', you: 'you', correct: 'you correct' });

// The job in words: its size, and whether the person was there. note: what stands after a size in tokens of work.
function jobSays(R, w, note = '') {
  const size = R.work === null ? 'no work to count' : R.work < 0.01 ? 'under 0.01M tokens of work' : `about ${R.work.toFixed(R.work < 1 ? 2 : 1)}M tokens of work`;
  const work = el('span', { 'data-job': 'work', 'data-value': R.work }, size);
  const there = el('span', { 'data-job': 'there', 'data-value': String(R.there) }, R.there ? `${w.you} there` : `${w.you} away for most of it`);
  return [work, `${R.work === null ? '' : note} with `, there];
}

// The sentence over the large figures: what is set against what, that it is a calculation, and which way it goes.
function drawVerdict(R, a, w) {
  const unpriced = priced(a) ? '' : 'No bill: a model of this log has no list price on this page. ';
  let parts;
  if (R.state === 'open') parts = [bold(`${unpriced}The page has no figure for this job yet.`), ' As it ran:'];
  else if (R.state === 'outside') {
    if (R.work === null || R.work < S.RANGE[0]) {
      const holds = R.work === null ? ['no more than what its starts and compactions put in its context'] : jobSays(R, w).map((x) => x.textContent ?? x);
      parts = [bold(`${unpriced}The page's calculation has no figure for a job this small.`), ' This session holds ', ...holds,
        `, and the calculation starts at ${S.RANGE[0]}M. To see a saving, open a larger session: of a folder, the largest plays first. This one, as it ran:`];
    } else if (R.work > S.RANGE[1]) {
      parts = [bold(`${unpriced}The page's calculation has no figure for a job this large.`), ' This session holds ', ...jobSays(R, w).map((x) => x.textContent ?? x), '. As it ran:'];
    } else parts = [bold(`${unpriced}The page's calculation has no figure for this log.`), ' As it ran:'];
  } else {
    const way = R.saved.bill === null ? sign(R.saved.time, SAME_MINUTES) : sign(R.saved.bill);
    if (R.side === 'skill') {
      parts = [unpriced ? bold(unpriced) : '', `By the page's calculation the five designs ${way > 0 ? 'saved' : way < 0 ? 'cost' : 'made no difference'}:`];
    } else {
      // What the page reads is which agents ran, not whether the skill was there. A log with no reply past the limit's
      // mark is not said to have been held at it.
      const agents = a.ownAgentCalls ? 'Under half of this session\'s agent calls were this skill\'s. ' : 'No agent of this skill ran in this session. ';
      const limit = R.hold.passed ? ` and a ${k(LIMIT)} limit` : '';
      parts = [bold(unpriced || agents),
        `With the five designs${limit}, by the page's calculation, it would have ${way > 0 ? 'saved you' : way < 0 ? 'cost you more' : 'cost you the same'}:`];
    }
  }
  if (a.missing) parts.unshift(`The bill here is too low by what ${many(a.missing, 'agent')} sent, whose logs are missing. `);
  $('r-verdict').replaceChildren(...parts);
}

// The two sides of a figure that is not read from the log alone, without the designs first. x: the other side's, y: the
// log's side's; side: the log's. The page writes "as it ran" only beside a figure a log holds.
const bothSides = (side, x, y) => (side === 'skill' ? `without them ${x} → with them ${y}` : `without them ${y} → with them ${x}`);

// One large figure. saving: it is a saving, and carries data-saved; without it the figure is the log's own.
function figure(id, value, format, what, sides, saving) {
  const kind = value === null ? ' none' : saving && sign(value, id === 'bill' || id === 'tokens' ? SAME_USD : SAME_MINUTES) < 0 ? ' more' : '';
  return el('div', { class: `count${kind}`, 'data-saved': saving ? id : null, 'data-value': value },
    el('b', {}, value === null ? 'no figure' : format(value)), el('span', { class: 'what' }, what), el('span', { class: 'sides' }, sides));
}

// The large figures: what is saved on the bill, on tokens, of the person's time and on the job's time. With no saving to
// print there are three, the log's own: a log holds no minutes of the person's. They stand while the session plays.
function drawSaved(R, a, w, pay) {
  const whole = a.times.length > 1 ? (a.times.at(-1) - a.times[0]) / 60000 : 0;
  const paused = whole - R.clock >= 0.5;
  if (R.state === 'outside' || R.state === 'open') {
    $('r-saved').replaceChildren(
      figure('bill', priced(a) ? a.totals.cost : null, money, 'of tokens, at list price', 'the log\'s own'),
      figure('tokens', a.totals.sent / 1e6, millions, 'tokens sent', 'the log\'s own'),
      figure('time', R.clock, lasting, 'from its first line to its last', paused ? `the log's own, pauses of ${PAUSE} minutes or more out` : 'the log\'s own'));
    return;
  }
  const { saved, ran, other } = R, ranWith = R.side === 'skill';
  const pair = (x, y) => (ranWith ? `without them ${x} → as it ran ${y}` : `as it ran ${y} → with them ${x}`);   // x: the other side, y: as it ran
  const sent = (side) => `${moneyAs(saved.tokensUsd)(side.tokensUsd)}${side.sent === null ? '' : ` for ${millions(side.sent)} tokens`}`;
  const billed = moneyAs(saved.bill), jobs = lastingAs(saved.time), mine = lastingAs(saved.humanLoad);
  // On a short session the two sides of the person's time can read the same while the figure over them says more or
  // less: then each has a tenth of a minute.
  const alike = saved.humanLoad !== null && sign(saved.humanLoad, SAME_MINUTES) !== 0 && mine(other.humanLoad) === mine(ran.humanLoad);
  const his = alike ? (m) => `${m.toFixed(1)} min` : mine;
  $('r-saved').replaceChildren(
    figure('bill', saved.bill, money, saved.bill === null ? 'the bill: no list price for a model of this log'
      : `${word(sign(saved.bill), ranWith ? 'saved on the bill' : 'less on the bill', 'more on the bill', 'no difference on the bill')}: tokens and ${w.your} time at $${pay} an hour`,
      saved.bill === null ? '' : bothSides(R.side, billed(other.bill), billed(ran.bill)), true),
    figure('tokens', saved.tokensUsd, money, saved.tokensUsd === null ? 'tokens: no list price for a model of this log'
      : `${word(sign(saved.tokensUsd), ranWith ? 'saved on tokens' : 'less for tokens', 'more for tokens', 'no difference for tokens')}, at list price`,
      saved.tokensUsd === null ? `as it ran ${millions(ran.sent)} tokens` : pair(sent(other), sent(ran)), true),
    figure('you', saved.humanLoad, lasting, saved.humanLoad === null ? `${w.your} time: no figure for this job`
      : word(sign(saved.humanLoad, SAME_MINUTES), `less of ${w.your} time`, `more of ${w.your} time`, `no difference in ${w.your} time`),
      saved.humanLoad === null ? '' : bothSides(R.side, his(other.humanLoad), his(ran.humanLoad)), true),
    figure('time', saved.time, lasting, word(sign(saved.time, SAME_MINUTES), 'sooner done', 'longer on the job', 'no difference in time'),
      `${pair(jobs(other.time), jobs(ran.time))}${paused ? `; pauses of ${PAUSE} minutes or more are left out on both sides: ${lasting(whole - R.clock)} of the log's ${lasting(whole)} from its first line to its last` : ''}`, true));
}

// The 250k limit's part, as hold() counts it on the log, for a session of either side: in the savings on tokens and on the
// bill for a log that ran without the skill, and past them for one that ran with it. hold() counts the history not sent again less what
// the new sessions' starts cost, and no accuracy. Where no log ran past the mark there is no part, and the line says
// that the limit saves nothing and why, with data-passed="0": the mark lies over the limit for logs that compacted by
// themselves near it, and is the limit else. data-value: the part in USD at list price, under 0 when it costs.
function drawLimit(R, a) {
  const hold = R.hold, lim = R.limit, without = R.side === 'noskill', figures = R.state === 'ok', line = $('r-limit');
  let text = '';
  if (priced(a) && !hold.passed) {
    text = hold.mark > LIMIT
      ? `The ${k(LIMIT)} limit saves nothing more: $0. This session already ran at that limit, compacting by itself near it.`
      : `The ${k(LIMIT)} limit saves nothing: $0. No reply of this session${hold.each.length > 1 ? ' or its agents' : ''} ran past it; its largest context was ${k(a.totals.top)}.`;
    // Said where the large figures are a saving; a reader took the limit for one of the designs.
    if (figures) text += ' The figures above are the five designs\'.';
  } else if (priced(a)) {
    const tokensLess = `${millions(lim.sent)} ${lim.sent < 0 ? 'more' : 'fewer'} tokens sent`;
    const usdLess = `${money(lim.usd)} ${sign(lim.usd) < 0 ? 'more' : 'less'} at list price`;
    const one = hold.each.length === 1;
    const logs = one ? 'its one log' : `${hold.passed} of its ${count(hold.each.length)} logs, its own and its agents',`;
    const measure = 'That is the history a call does not send again, less what starting a new session costs: what a smaller context does for the accuracy of the work is not counted in it.';
    if (!without) text = `${logs[0].toUpperCase()}${logs.slice(1)} still ran past ${k(hold.mark)}. Held at ${k(LIMIT)} ${one ? 'it sends' : 'they send'} ${millions(lim.sent)} ${lim.sent < 0 ? 'more' : 'fewer'} tokens, ${usdLess}. ${measure} It is not in the figures above.`;
    else if (figures) text = `Of this, the ${k(LIMIT)} limit alone: ${tokensLess} and ${usdLess} (${logs} ran past ${k(hold.mark)}). ${measure} The five designs: ${money(R.saved.designsUsd)} ${sign(R.saved.designsUsd) < 0 ? 'more' : 'less'}. The time is the designs' alone: holding a session at ${k(LIMIT)} moves no clock in a log.`;
    else text = `Held at ${k(LIMIT)} alone: ${tokensLess} and ${usdLess}. ${measure}`;
  }
  line.textContent = text; line.hidden = !text;
  delete line.dataset.value; delete line.dataset.passed;
  if (text && hold.passed) line.dataset.value = String(lim.usd);
  else if (text) line.dataset.passed = '0';
}

// The share right at a check-in on the two sides, and what it and the person's time above stand on: both are the
// calculation's, on this session's clock. The minutes themselves stand among the large figures.
function drawEtc(R, a, w) {
  if (R.state === 'outside' || R.state === 'open') {
    $('r-etc').replaceChildren(bold(`${w.Your} time and the share right`), `: no figure for this job. The log holds ${many(a.humanMessages, 'typed message')}.`);
    return;
  }
  const { ran, other } = R;
  const known = ran.rightAtCheckin !== null && other.rightAtCheckin !== null;
  $('r-etc').replaceChildren(bold(`Right at a check-in, before ${w.correct}`), `: ${known ? bothSides(R.side, right(other.rightAtCheckin), right(ran.rightAtCheckin)) : 'no figure for this job'}. `
    + `${known ? `This share and ${w.your} time above are` : `${w.Your} time above is`} the page's calculation, set on this session's clock; a log holds the messages ${w.you} typed (${count(a.humanMessages)}) and not ${w.your} minutes.`);
}

// How it is counted, in one paragraph.
function drawHow(R, a, w) {
  const figures = R.state === 'ok' || R.state === 'unpriced';
  // The line under Play counts the agents started. Where that is not the count of calls, the sentence says how many of
  // the calls started an agent. Where a log names the agents it started and some of their logs are not among those
  // given, it also says of how many the page was given the log. A log that names none gets no such clause: which of
  // its calls started an agent is not known.
  const started = H.marks.agents.length;
  const began = a.agentCallCount === started ? '' : `; ${count(started)} of the ${count(a.agentCallCount)} calls started an agent`;
  const given = started - a.missing;
  const lacking = H.marks.named && a.missing
    ? `; the page was given the log of ${given ? count(given) : 'none'} of the agents started, and ${given ? 'the tokens of the rest' : 'their tokens'} are not counted` : '';
  const calls = !a.agentCallCount ? 'it called no agent' : `${count(a.ownAgentCalls)} of its ${many(a.agentCallCount, 'agent call')} ${a.ownAgentCalls === 1 ? 'is' : 'are'} this skill's${began}${lacking}`;
  // The card gives the tokens sent beside the job's tokens of work, so what work is stands where the paragraph names it.
  const once = ' (counted once, without the history sent again)';
  if (!figures) $('r-how-text').replaceChildren('The job in it: ', ...jobSays(R, w, once), `; ${calls}.`);
  else {
    // The sizes of the jobs the calculation ran with the person there, or away: the two kinds differ, so the sentence
    // says which jobs it means. A job under or over them has the nearest job's figures per 1M of work and, beside
    // them, figures worked out at its own size (calc-core.mjs sumsOf), so the sentence says both.
    const sizes = Object.values(S.R_JOBS).filter((job) => job.there === R.there).map((job) => job.work);
    const outside = (than, named, size, way) => ` This job is ${than} than the jobs the calculation ran with ${w.you} ${R.there ? 'there' : 'away'} (${named} ${size}M). Each large figure above rests in part on the ${size}M job's figures, scaled ${way} to this job's size, and in part on figures worked out at this job's size.`;
    const mark = R.mark === 'above' ? outside('larger', 'up to', Math.max(...sizes), 'up')
      : R.mark === 'below' ? outside('smaller', 'from', Math.min(...sizes), 'down') : '';
    $('r-how-text').replaceChildren(`How this is counted.${mark} `
      + `As it ran: ${priced(a) ? 'the dollars of tokens and the clock are' : 'the clock is'} the log's own (${calls}). The job in it: `, ...jobSays(R, w, once),
    `. The other side is ${R.side === 'skill' ? 'the log\'s own figure' : `the log, held at ${k(LIMIT)},`} multiplied by the ratio of the calculation's two sides on a job of that size (the side that did not run over the side that did), with the five designs on. ${w.Your} time and the share right are the calculation's.`);
  }
  $('r-how-link').hidden = !figures;
}

// The folded part: the two sides row by row, and the log's own counts.
function drawLog(R, a, w) {
  if (R.state === 'ok' || R.state === 'unpriced') {
    const rows = [['Tokens, at list price', 'tokensUsd', moneyAs(R.saved.tokensUsd)], ['Tokens sent', 'sent', millions], ['The job\'s time', 'time', lasting], [`${w.Your} time`, 'humanLoad', lasting],
      ['Right at a check-in', 'rightAtCheckin', right], ['The bill', 'bill', moneyAs(R.saved.bill)]];
    const body = el('tbody', {}, rows.map(([name, field, format]) => el('tr', {}, el('th', {}, name),
      ['ran', 'other'].map((side) => el('td', { 'data-side': side, 'data-field': field, 'data-value': R[side][field] }, format(R[side][field]))))));
    if (R.limit.inSum && R.hold.passed) {
      body.append(el('tr', {}, el('th', {}, `Of the saving, the ${k(LIMIT)} limit`), el('td', {}, `${millions(R.limit.sent)} tokens`), el('td', {}, signedUsd(R.limit.usd))),
        el('tr', {}, el('th', {}, 'Of the saving, the five designs'), el('td', {}, 'no count'), el('td', {}, signedUsd(R.saved.designsUsd))));
    }
    // Each column is headed by its side: the log's holds figures of the calculation too.
    const logs = R.side === 'skill' ? 'With the five designs' : 'Without the five designs';
    const against = R.side === 'skill' ? 'Without the five designs' : `With the five designs${R.hold.passed ? ` and ${k(LIMIT)}` : ''}`;
    $('r-bill').replaceChildren(el('thead', {}, el('tr', {}, el('td'), el('th', {}, logs), el('th', {}, against))), body);
  } else $('r-bill').replaceChildren();

  const totals = [['calls', 'Replies', a.totals.calls], ['sent', 'Tokens sent', a.totals.sent], ['fresh', 'of them new, sent by the session for the first time', a.totals.fresh], ['cacheWrite', 'of them stored in the cache', a.raw.cacheWrite],
    ['cacheRead', 'of them read from the cache, the start of a session included', a.raw.cacheRead], ['output', 'Tokens written', a.totals.output], ['compactions', 'Compactions', a.compactionCount],
    ['agentCalls', 'Agent calls', a.agentCallCount], ['cost', 'Cost at list price, USD', priced(a) ? a.totals.cost : null]];
  const whole = a.times.length > 1 ? (a.times.at(-1) - a.times[0]) / 60000 : 0;
  $('totals').replaceChildren(el('tbody', {},
    totals.map(([id, name, v]) => el('tr', {}, el('td', {}, name), el('td', { 'data-total': id, 'data-value': v }, v === null ? 'no figure' : id === 'cost' ? v.toFixed(4) : count(v)))),
    [['Minutes from the first line to the last', whole.toFixed(1)], [`Of them in pauses of ${PAUSE} minutes or more, left out of the clock`, (whole - R.clock).toFixed(1)],
      ['Messages typed, and the sittings they fall into', `${count(a.humanMessages)}, ${count(a.sittings)}`], ['Whether the work was right', 'a log does not say'],
      [`The context a log must pass before the ${k(LIMIT)} limit is counted on it`, k(R.hold.mark)]]
      .map(([name, v]) => el('tr', {}, el('td', {}, name), el('td', {}, v)))));
  // A row with lineBetween takes one session's tokens and clock between the calculation's figures at two sizes, one
  // under the job's and one over it (calc-core.mjs sumsOf): one part of a side, so it stands here and not in r-how.
  const lines = R.state === 'ok' || R.state === 'unpriced' ? R.rows.filter((row) => row.lineBetween) : [];
  $('r-log-note').replaceChildren([`Models: ${a.models.join(', ') || 'none in the price list'}.`,
    a.unpriced ? 'A model of this log is not in the price list of this page, so its replies have no price here and the page prints no bill.' : ''].filter(Boolean).join(' '),
  ...lines.flatMap((row) => [' ', el('span', { 'data-note': 'line' }, `In the calculation's side ${row.setup === 'skill' ? 'with' : 'without'} the designs, the tokens and the clock of one session doing the job alone are taken between the calculation's figures at ${row.lineBetween[0]}M and ${row.lineBetween[1]}M of work.`)]));
}

// Draws the replay again: after a new session, a change of the pay, or of whether the person was there.
function draw() {
  const { a, sample } = H, pay = Number($('pay').value), R = replayOf(a, pay, H.there), w = whose(sample);
  $('replay').dataset.state = R.state; $('replay').dataset.ran = R.side;
  $('r-there-label').hidden = sample; $('r-there').checked = R.there;
  drawVerdict(R, a, w); drawSaved(R, a, w, pay); drawLimit(R, a); drawEtc(R, a, w); drawHow(R, a, w); drawLog(R, a, w);
}

// Where each reply, agent call and typed message of a session stands on its clock: the minutes since its first line, the
// long pauses left out. A line with no time counts at the end. logs: the main session and its agents', as read.
// The agents started: the agent calls that name their log; a session whose calls name none counts its calls.
function meter(a, logs) {
  const calls = logs.flatMap((log) => log.agentCalls), named = calls.filter((c) => c.agentId);
  const at = new Map();
  let minute = 0;
  a.times.forEach((t, i) => {
    if (i && t - a.times[i - 1] < PAUSE * 60000) minute += (t - a.times[i - 1]) / 60000;
    at.set(t, minute);
  });
  const of = (t) => at.get(t) ?? Infinity;
  return { replies: [a.main, ...a.agents].flat().map((r) => ({ at: of(r.t), usd: r.cost })), agents: (named.length ? named : calls).map((c) => of(c.t)), named: named.length, typed: a.typed.map(of) };
}

// The session's counts at a minute of its clock.
function setHead(minute) {
  if (!H) return;
  const { a, marks, clock } = H, range = $('playhead'), end = Number(range.max);
  head = Math.max(0, Math.min(end, Math.round(minute)));
  range.value = String(head);
  range.setAttribute('aria-valuetext', `Minute ${head} of ${end}`);
  $('replay').dataset.ended = String(head === end);
  if (head === end) {
    $('ticker').textContent = `The session, ${lasting(clock)}: ${many(a.totals.calls, 'reply', 'replies')}, ${many(marks.agents.length, 'agent')}, ${priced(a) ? `${money(a.totals.cost)} of tokens` : 'no list price for its tokens'}, ${many(a.humanMessages, 'message')} typed.`;
    return;
  }
  const done = marks.replies.filter((r) => r.at <= head), agents = marks.agents.filter((x) => x <= head).length, typed = marks.typed.filter((x) => x <= head).length;
  $('ticker').textContent = `${lasting(head)} of ${lasting(clock)}: ${count(done.length)} of ${many(a.totals.calls, 'reply', 'replies')}, ${count(agents)} of ${many(marks.agents.length, 'agent')} started, `
    + `${priced(a) ? `${money(done.reduce((n, r) => n + r.usd, 0))} of ${money(a.totals.cost)} spent on tokens` : 'no list price for its tokens'}, ${count(typed)} of ${many(a.humanMessages, 'message')} typed.`;
}

// Puts a session on the page; false when the log holds no reply, and the page then keeps the one it has.
function show(session, agents, name, sample) {
  const a = S.analyse(session, agents);
  if (!a.main.length) { $('log-error').textContent = 'No reply of a model stands in this file. A session is a .jsonl under ~/.claude/projects.'; return false; }
  const clock = S.workingMinutes(a, PAUSE);
  H = { a, sample, clock, marks: meter(a, [session, ...agents]), there: undefined }; shown = name; stop();
  $('log-error').textContent = '';
  $('log-name').textContent = name; $('log-name').dataset.sample = String(sample);
  $('back').hidden = sample;
  const m = $('missing');
  m.hidden = !a.missing; m.dataset.value = String(a.missing);
  m.textContent = a.missing ? `The tokens of ${count(a.missing)} agent${a.missing > 1 ? 's are' : ' is'} missing here, and they can be most of what was sent. This session started them, and their logs lie in another folder: the one with the session's name, beside its file, under subagents. Open the project's folder, or drop the file and that folder together.` : '';
  draw();
  $('playhead').max = String(Math.max(1, Math.round(clock)));
  setHead(Infinity);
  return true;
}

function stop() { cancelAnimationFrame(playing); playing = 0; $('play').textContent = 'Play'; }
function play() {
  if (playing) { stop(); return; }
  const end = Number($('playhead').max), from = head >= end ? 0 : head, time = Math.min(16000, 5000 + end * 30) * (end - from) / end, t0 = performance.now();
  $('play').textContent = 'Pause';
  const step = (t) => {
    const p = Math.min(1, (t - t0) / time);
    setHead(from + (end - from) * p);
    if (p < 1) playing = requestAnimationFrame(step); else stop();
  };
  playing = requestAnimationFrame(step);
}
$('play').addEventListener('click', play);
$('playhead').addEventListener('input', (e) => { stop(); setHead(Number(e.target.value)); });
$('pay').addEventListener('input', () => { if (H) draw(); });
$('r-there').addEventListener('change', (e) => { H.there = e.target.checked; draw(); });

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
  }, { threshold: 0.5 });
  seen.observe($('replay'));
}
document.body.dataset.ready = 'true';
})();
