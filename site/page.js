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
  el('b', {}, `${d.number}. ${d.name}`))));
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

// The four sums stand in one size: the sheet's, or a smaller one where the longest of them is wider than its column.
// That size goes into --sum, which the headings and the other large words of the block are held to (page.css).
function fitSums() {
  const sums = [...document.querySelectorAll('#slip .sum td')];
  for (const cell of sums) cell.style.fontSize = '';
  const figures = sums.filter((cell) => !cell.classList.contains('none')), range = document.createRange();
  const part = Math.min(1, ...figures.map((cell) => {
    range.selectNodeContents(cell);
    return (cell.clientWidth - parseFloat(getComputedStyle(cell).paddingLeft)) / range.getBoundingClientRect().width;
  }));
  if (part < 1) for (const cell of figures) cell.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(cell).fontSize) * part)}px`;
  if (figures.length) $('bill').style.setProperty('--sum', getComputedStyle(figures[0]).fontSize);
  else $('bill').style.removeProperty('--sum');
}

let arcs = [];                                                               // the links that hold at the job on the page
// An arc per pair at the right of the switches, with a dot at each design that is held in it.
function drawArcs(on) {
  const rows = new Map(switches.map((i) => [i.dataset.design, i.closest('.design')])), web = $('links');
  const wide = web.clientWidth, ids = S.DESIGN_IDS, ns = 'http://www.w3.org/2000/svg';
  const shape = (name, a) => { const e = document.createElementNS(ns, name); for (const [key, v] of Object.entries(a)) e.setAttribute(key, v); return e; };
  const pairs = new Map();
  for (const l of arcs) { const id = [l.from, l.to].sort().join(' '); pairs.set(id, [...pairs.get(id) ?? [], l]); }
  web.replaceChildren(...[...pairs.values()].flatMap((links) => {
    const [{ from, to }] = links, reach = 0.3 + 0.7 * Math.abs(ids.indexOf(from) - ids.indexOf(to)) / (ids.length - 1);
    const at = (id) => { const r = rows.get(id); return r.offsetTop + r.offsetHeight / 2; };
    const state = (l) => (on[l.from] && on[l.to] ? '' : on[l.to] ? 'broken' : 'gone'), states = links.map(state);
    const p = at(from), q = at(to), bend = reach * wide * 1.24;
    return [shape('path', { d: `M4 ${p} C${bend} ${p}, ${bend} ${q}, 4 ${q}`, class: states.includes('broken') ? 'broken' : states[0] }),
      ...links.map((l) => shape('circle', { cx: 5, cy: at(l.to), r: 4, class: state(l) }))];
  }));
}

// The switches: the arcs, which designs are out or held by one that is out, and what the job loses with them.
// Returns the rows the fold shows: this skill's with the five on, and with each design off.
function drawDesigns(o) {
  const five = skillWith(o, {}), now = skillWith(o, o.designs), offs = new Map(S.DESIGN_IDS.map((id) => [id, skillWith(o, without(id))]));
  arcs = LINKS.filter(({ from, to }) => {
    const held = offs.get(to), gone = offs.get(from), both = skillWith(o, without(from, to));
    return [five, held, gone, both].every((r) => r.state === 'ok') && both.bill - gone.bill < held.bill - five.bill - 0.5;
  });
  for (const i of switches) {
    const row = i.closest('.design');
    row.classList.toggle('out', !i.checked); row.classList.toggle('weak', lostBy(i.dataset.design, o).length > 0);
  }
  drawArcs(o.designs);

  const out = S.DESIGNS.filter((d) => !o.designs[d.id]), loss = $('loss');
  loss.classList.toggle('on', out.length > 0);
  if (now.state !== 'ok' || five.state !== 'ok') { delete loss.dataset.value; loss.textContent = now.why ?? five.why; }
  else if (!out.length) put(loss, 0, 'The five are set together: one holds up another.');
  else {
    const more = now.bill - five.bill, mine = now.humanLoad - five.humanLoad;
    const sum = Math.abs(more) < 0.005 ? 'the same bill' : `${round(Math.abs(more))} ${more > 0 ? 'more' : 'less'}`;
    const time = Math.abs(mine) < 0.5 ? 'the same of your time' : `${spell(Math.abs(mine))} ${mine > 0 ? 'more' : 'less'} of your time`;
    put(loss, more, `Without design${out.length > 1 ? 's' : ''} ${listed(out.map((d) => String(d.number)))}: ${sum}, ${time}.`);
  }
  return { five, offs };
}
// The links by which a design that is on loses with another one out.
const lostBy = (id, o) => (o.designs[id] ? arcs.filter((l) => l.to === id && !o.designs[l.from]) : []);

// What each design moves, and why: what its switch moves on the bill, what goes with it, its own figures at this job
// before the check-ins (termOf), and its README line.
function drawWhys(o, { five, offs }) {
  $('whys').replaceChildren(
    el('p', {}, 'A design’s first line counts your check-ins: what a design leaves wrong is corrected then, and your time and the work done again stand in it. The figures below are each design’s own, before your check-ins.'),
    ...S.DESIGNS.flatMap((d) => {
      const off = offs.get(d.id), has = off.state === 'ok' && five.state === 'ok';
      const line = el('p', { class: 'lines', 'data-line': d.id }, FIELDS.map((f) => {
        const figure = el('em', { 'data-field': f });
        if (has) put(figure, off[f] - five[f], signed(f, off[f] - five[f])); else figure.textContent = 'no figure';
        return el('span', {}, el('i', {}, LINE[f]), figure);
      }));
      const loses = el('p', { class: 'loses', 'data-loses': d.id }, lostBy(d.id, o).map((l) => el('span', { 'data-from': l.from }, l.text)),
        !o.designs[d.id] && has && off.humanLoad - five.humanLoad > 0.5 ? [el('span', { class: 'you' }, YOURS[d.id])] : []);
      const t = S.termOf({ work: o.work, there: o.there, design: d.id });
      const own = t.state === 'ok' ? `At your job, without it: tokens ${signed('tokensUsd', t.change.tokensUsd)}, the job’s time ${signed('time', t.change.time)}, your time ${signed('humanLoad', t.change.humanLoad)}.` : t.why;
      return [el('h4', {}, `${d.number}. ${d.name}`), line, loses, el('p', {}, WHY[d.id]), el('p', { 'data-own': d.id }, own),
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
  for (const cell of document.querySelectorAll('#slip td[data-setup][data-field]')) {
    const row = setups[cell.dataset.setup], field = cell.dataset.field, has = row.state === 'ok';
    cell.classList.toggle('none', !has);
    if (has) put(cell, row[field], WORDS[field](row[field]));
    else { delete cell.dataset.value; cell.textContent = row.why; }
  }
  for (const head of document.querySelectorAll('#slip th[data-setup]')) head.dataset.state = setups[head.dataset.setup].state;
  fitSums();
  drawWhys(o, drawDesigns(o));
  drawQuestions(o.pay);
}
$('bill').addEventListener('input', drawBill);                                // the pay stands outside the form
$('order').addEventListener('submit', (e) => e.preventDefault());
new ResizeObserver(() => drawArcs(readOrder().designs)).observe($('designs'));
// The sums are sized again when the sheet's width changes.
let sheetWidth = 0;
new ResizeObserver(([entry]) => {
  if (entry.contentRect.width === sheetWidth) return;
  sheetWidth = entry.contentRect.width;
  requestAnimationFrame(fitSums);
}).observe($('slip'));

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
// a sum this close to 0 dollars is printed as no difference.
const LIMIT = 250000, PAUSE = 15, SAME_USD = 0.005;
// #log&frame=<0 to 1> in the hash: the card stands at that share of its session's clock, for a picture, and no session
// plays by itself, as with motion reduced.
const frame = hash?.has('frame') ? Number(hash.get('frame')) : null, quiet = still || frame !== null;
let H = null, G = null;                                  // H: the session on the page; G: the graph's scales as last drawn
let head = 0, playing = 0;                               // head: a minute of its clock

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

// The figures of the sentences and the table under "How this is counted". A saving under 0 is said by its words, so
// these drop the sign. null: the side has no such figure.
const said = (format) => (x) => (x === null ? 'no figure' : format(x));
const money = said((x) => `$${Math.abs(x) >= 100 ? count(Math.abs(x)) : Math.abs(x).toFixed(2)}`);
const lasting = said((m) => (Math.abs(m) < 90 ? `${Math.round(Math.abs(m))} min` : `${(Math.abs(m) / 60).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`));
const millions = (n) => (n === null ? 'no count' : tokens(Math.abs(n) * 1e6));             // n: million tokens; 8k, 1.6M, 812M
const right = said((x) => `${x > 0.995 ? (Math.floor(x * 1000) / 10).toFixed(1) : Math.round(x * 100)}%`);   // a share under 1 does not print as 100
const signedUsd = said((x) => `${x <= -SAME_USD ? '-' : ''}${money(x)}`);
// The two sides of a row of the table are printed as finely as its saving: cents where money() gives the saving cents.
const moneyAs = (figure) => said((x) => `$${Math.abs(x).toLocaleString('en-US', Math.abs(figure) < 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`);
const sign = (x) => (x === null ? null : Math.abs(x) < SAME_USD ? 0 : Math.sign(x));
const many = (n, one, more = `${one}s`) => `${count(n)} ${n === 1 ? one : more}`;
const bold = (text) => el('b', {}, text);

// The card's figures. dollars(true) writes whole dollars, dollars(false) dollars and cents; cardUsd() picks by the
// figure: whole from $1,000 on. A session's own dollars of tokens are written one way, H.usd, at the rows, the graph
// and the key: by the larger of its two sides. null: no figure, a dash.
const dollars = (whole) => (x) => (x === null || x === undefined ? '–' : whole ? `$${Math.round(Math.abs(x)).toLocaleString('en-US')}` : `$${Math.abs(x).toFixed(2)}`);
const cardUsd = (x) => dollars(Math.abs(x ?? 0) >= 1000)(x);
function dur(m) {
  if (m === null || m === undefined) return '–';
  m = Math.abs(m);
  if (m < 59.5) return `${Math.round(m)} min`;
  if (m >= 5970) return `${Math.round(m / 60).toLocaleString('en-US')} h`;
  let h = Math.floor(m / 60), r = Math.round(m - h * 60);
  if (r === 60) { h++; r = 0; }
  return `${h} h ${String(r).padStart(2, '0')}`;
}
// What the skill takes off reads with a minus, what it adds with a plus. off(): the same for a figure in running text,
// kept on one line by a word joiner after the sign and no-break spaces inside.
const less = (x, f) => (x === null || x === undefined ? '–' : `${x >= 0 ? '−' : '+'}${f(x)}`);
const off = (x, f) => less(x, f).replace(/^([−+])/, '$1\u2060').replace(/ /g, '\u00a0');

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

// The two sides of a figure that is not read from the log alone, without the designs first. x: the other side's, y: the
// log's side's; side: the log's. The page writes "as it ran" only beside a figure a log holds.
const bothSides = (side, x, y) => (side === 'skill' ? `without them ${x} → with them ${y}` : `without them ${y} → with them ${x}`);

// The card's large figure: the saving on the session's bill, as compare() gives it. Under 0 the words say that the skill
// costs more, and the figure is printed with no sign. With no saving to print, a dash and why.
function drawHero(R) {
  const has = R.state === 'ok' && R.saved.bill !== null, hero = $('hero');
  $('kicker').textContent = has
    ? R.saved.bill < 0 ? 'By the calculation the skill costs this session more:' : R.side === 'skill' ? 'The skill saved this session' : 'The skill could save this session'
    : R.state === 'unpriced' ? 'A model of this session has no list price.' : 'This session is outside the jobs the page calculates.';
  if (has) put(hero, R.saved.bill, cardUsd(R.saved.bill));
  else { delete hero.dataset.value; hero.textContent = '–'; }
  hero.classList.toggle('none', !has);
}

// The three rows beside the graph: each side's dollars of tokens, job's time and your time, and what the skill takes off.
// In a state with no saving compare() names no side "with" or "without": the side the log ran on shows the log's own
// figures and the other side a dash.
const ROWS = [['Tokens', 'tokensUsd'], ['The job\'s time', 'time'], ['Your time', 'humanLoad']];
function drawRows(R) {
  const ran = R.side === 'skill' ? 'withThem' : 'without';
  const sideOf = (which, key) => R[which]?.[key] ?? (which === ran ? R.ran[key] : null);
  const cell = (key, col, value, text) => el('td', { 'data-row': key, 'data-col': col, 'data-value': value, class: col === 'saved' ? 'less' : null }, text);
  $('rows').tBodies[0].replaceChildren(...ROWS.map(([name, key]) => {
    const format = key === 'tokensUsd' ? H.usd : dur, without = sideOf('without', key), withThem = sideOf('withThem', key), saved = R.saved?.[key] ?? null;
    return el('tr', {}, el('th', { scope: 'row' }, name), cell(key, 'without', without, format(without)), cell(key, 'with', withThem, format(withThem)),
      cell(key, 'saved', saved, less(saved, format)));
  }));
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
    // Said where the card's figures are a saving; a reader took the limit for one of the designs.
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
// calculation's, on this session's clock. The minutes themselves stand in the card's rows.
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
  // The session's line and the key count the agents started. Where that is not the count of calls, the sentence says how
  // many of the calls started an agent. Where a log names the agents it started and some of their logs are not among those
  // given, it also says of how many the page was given the log. A log that names none gets no such clause: which of
  // its calls started an agent is not known.
  const started = H.marks.agents.length;
  const began = a.agentCallCount === started ? '' : `; ${count(started)} of the ${count(a.agentCallCount)} calls started an agent`;
  const given = started - a.missing;
  const lacking = H.marks.named && a.missing
    ? `; the page was given the log of ${given ? count(given) : 'none'} of the agents started, and ${given ? 'the tokens of the rest' : 'their tokens'} are not counted` : '';
  const calls = !a.agentCallCount ? 'it called no agent' : `${count(a.ownAgentCalls)} of its ${many(a.agentCallCount, 'agent call')} ${a.ownAgentCalls === 1 ? 'is' : 'are'} this skill's${began}${lacking}`;
  // The folded table gives the tokens sent, many times the job's tokens of work, so what work is stands where the
  // paragraph names it.
  const once = ' (counted once, without the history sent again)';
  if (!figures) $('r-how-text').replaceChildren('The job in it: ', ...jobSays(R, w, once), `; ${calls}.`);
  else {
    // The sizes of the jobs the calculation ran with the person there, or away: the two kinds differ, so the sentence
    // says which jobs it means. A job under or over them has the nearest job's figures per 1M of work and, beside
    // them, figures worked out at its own size (calc-core.mjs sumsOf), so the sentence says both.
    const sizes = Object.values(S.R_JOBS).filter((job) => job.there === R.there).map((job) => job.work);
    const outside = (than, named, size, way) => ` This job is ${than} than the jobs the calculation ran with ${w.you} ${R.there ? 'there' : 'away'} (${named} ${size}M). Each of this session's savings above rests in part on the ${size}M job's figures, scaled ${way} to this job's size, and in part on figures worked out at this job's size.`;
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

// The session's line: its name, its clock, its replies, its agents.
const nameLine = () => `${H.name} · ${dur(H.clock)} · ${many(H.a.totals.calls, 'reply', 'replies')} · ${many(H.marks.agents.length, 'agent')}`;

// Draws the card again: after a new session, a change of the pay, or of whether the person was there.
function draw() {
  const { a, sample } = H, pay = Number($('pay').value), R = replayOf(a, pay, H.there), w = whose(sample);
  H.R = R;
  H.usd = dollars(Math.max(a.totals.cost, R.other?.tokensUsd ?? 0) >= 1000);
  $('replay').dataset.state = R.state; $('replay').dataset.side = R.side;
  $('log-name').textContent = nameLine();
  $('r-there-label').hidden = sample; $('r-there').checked = R.there;
  drawHero(R); drawRows(R); drawLimit(R, a); drawEtc(R, a, w); drawHow(R, a, w); drawLog(R, a, w);
  plot(); setHead(head);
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

// ---- The graph ----

const NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [key, v] of Object.entries(attrs)) e.setAttribute(key, v);
  e.append(...kids);
  return e;
}
// A round step that puts about n lines up to max.
const tickStep = (max, n) => { const raw = max / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
// A label of the clock, and the clock's step over a line `span` px long: the smallest that puts 7 labels or fewer with
// room between two of them.
const clockTick = (v) => (v % 60 === 0 ? `${v / 60} h` : v < 60 ? `${v} min` : `${Math.floor(v / 60)} h ${v % 60}`);
const clockStep = (max, span) => [5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720, 1440, 2880, 4320, 7200, 14400].find((x) => {
  if (max / x > 7) return false;
  let widest = 0;
  for (let t = x; t <= max; t += x) widest = Math.max(widest, clockTick(t).length);
  return x / max * span >= widest * 7.3 + 6;
}) ?? 28800;
// The dollars of tokens so far at a minute of the clock.
function spent(t) {
  const { xs, ys } = H;
  let lo = 0, hi = xs.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (xs[mid] <= t) lo = mid; else hi = mid - 1; }
  return ys[lo];
}

// The graph and its key: the session's clock across and its dollars of tokens up, a box per side from the corner, and
// the two gaps between the boxes. A session with no list price has its clock, its agents and the typed messages, and no
// dollar.
function plot() {
  const svg = $('plot'), W = svg.clientWidth || 720, Hh = svg.clientHeight || 430;
  const { R, a, clock, xs, ys, marks } = H, has = priced(a);
  // The two sides as corners. own: the log's. other: the calculation's, or none.
  const own = { t: clock, usd: a.totals.cost, mine: true };
  const other = R.state === 'ok' && R.other.time !== null && R.other.tokensUsd !== null ? { t: R.other.time, usd: R.other.tokensUsd, mine: false } : null;
  const withS = R.side === 'skill' ? own : other, without = R.side === 'skill' ? other : own;
  const nested = Boolean(other) && withS.t <= without.t && withS.usd <= without.usd;
  const maxT = Math.max(own.t, other?.t ?? 0) || 1, maxU = has ? Math.max(own.usd, other?.usd ?? 0) : 1;
  // The larger box is the one with the longer clock; a box's label is its name and its two figures.
  const big = other && other.t > own.t ? other : own, small = other ? (big === own ? other : own) : null;
  const name = (c) => (c.mine ? 'This session' : c === withS ? 'With the skill' : 'Without the skill');
  const figures = (c) => `${dur(c.t)} · ${H.usd(c.usd)}`;
  const capW = (c) => name(c).length * 7.3, valW = (c) => figures(c).length * 7.7;   // a label's two widths, from its type's width per letter
  // The dollar lines' labels, written before the margins: the left margin holds the widest of them.
  const du = tickStep(maxU, 4), dollarLines = [];
  if (has) for (let u = du; u <= maxU * 1.0001; u += du) dollarLines.push([u, du >= 1 ? `$${u.toLocaleString('en-US')}` : `$${u.toFixed(2)}`]);
  const m = { l: Math.max(50, Math.max(0, ...dollarLines.map(([, text]) => text.length)) * 7.3 + 14), r: nested ? 90 : 18, t: 30, b: nested ? 64 : 34 };
  // The larger box's label stands over its top edge in one line, or in two where one line is wider than the graph.
  const stacked = capW(big) + 10 + valW(big) > W - m.r - 2;
  if (stacked) m.t = 48;
  const x0 = m.l, x1 = W - m.r, y0 = m.t, y1 = Hh - m.b;
  const X = (t) => x0 + t / maxT * (x1 - x0), Y = (u) => y1 - u / maxU * (y1 - y0);
  G = { X, Y, x0, x1, y0, y1, maxT, W };
  svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
  const out = [];

  // The grid: dollars across, the clock's labels under the base line.
  const lines = dollarLines.map(([u]) => Y(u));
  for (const [u, text] of dollarLines) out.push(svgEl('line', { class: 'gl', x1: x0, x2: x1, y1: Y(u), y2: Y(u) }), svgEl('text', { x: x0 - 8, y: Y(u) + 4, 'text-anchor': 'end' }, text));
  const dt = clockStep(maxT, x1 - x0);
  for (let t = dt; t <= maxT * 1.0001; t += dt) out.push(svgEl('text', { x: X(t), y: y1 + 24, 'text-anchor': 'middle' }, clockTick(t)));
  out.push(svgEl('line', { class: 'base', x1: x0, x2: x1, y1, y2: y1 }));

  // What comes off: the larger box less the smaller one.
  if (nested) out.push(svgEl('path', { class: 'wash', d: `M${x0},${Y(without.usd)}H${X(without.t)}V${y1}H${X(withS.t)}V${Y(withS.usd)}H${x0}Z` }));
  if (has) {
    // A side's corner: the log's own as a hairline, the calculation's as a dashed line, with its name and its two figures.
    const corner = (c) => svgEl('path', { class: c.mine ? 'own' : 'ref', d: `M${x0},${Y(c.usd)}H${X(c.t)}V${y1}` });
    // The larger box is named over its top edge, where no path runs.
    const bx = X(big.t), by = Y(big.usd) - 9;
    out.push(corner(big), stacked
      ? svgEl('g', {}, svgEl('text', { class: 'cap', x: bx, y: by - 18, 'text-anchor': 'end' }, name(big)), svgEl('text', { class: 'val', x: bx, y: by, 'text-anchor': 'end' }, figures(big)))
      : svgEl('text', { x: bx, y: by, 'text-anchor': 'end' }, svgEl('tspan', { class: 'cap' }, name(big)), svgEl('tspan', { class: 'val', dx: 10 }, figures(big))));
    if (small) {
      // The smaller box is named at its corner, in two lines 34 px high. A place is free when no dollar line and no stretch
      // of the path crosses the label there. The places, in the order they are tried: right of the corner, close under the
      // level of its top edge, then close over it, then further off on either side; then inside the box, at its top left.
      const sx = X(small.t), sy = Y(small.usd), w = Math.max(capW(small), valW(small)) + 6;
      const free = (x, y) => {
        const top = y - 11, bottom = y + 23;
        if (top < Y(big.usd) + 2 || bottom > y1 - 2 || lines.some((gy) => gy > top && gy < bottom)) return false;
        for (let px = x - 4; px <= x + w + 4; px += 4) {
          const t = (px - x0) / (x1 - x0) * maxT, py = t >= 0 && t <= clock ? Y(spent(t)) : null;
          if (py !== null && py > top - 4 && py < bottom + 4) return false;
        }
        return true;
      };
      const right = bx - sx >= w + 14, inside = sx - x0 >= w + 14, near = [0, 4, 8, 12], far = [16, 20, 24, 28, 32, 36, 40, 44, 48], spots = [];
      if (right) spots.push(...near.map((d) => [sx + 10, sy + 20 + d]), ...near.map((d) => [sx + 10, sy - 30 - d]), ...far.map((d) => [sx + 10, sy + 20 + d]), ...far.map((d) => [sx + 10, sy - 30 - d]));
      if (inside) spots.push(...near.map((d) => [x0 + 10, sy + 20 + d]), ...far.map((d) => [x0 + 10, sy + 20 + d]));
      const [x, y] = spots.find(([px, py]) => free(px, py)) ?? [right || !inside ? sx + 10 : x0 + 10, sy + 20];
      out.push(corner(small), svgEl('text', { class: 'cap', x, y }, name(small)), svgEl('text', { class: 'val', x, y: y + 18 }, figures(small)));
    }
  }

  // The session, drawn under the playhead: its path, the agents it started, the messages typed.
  const run = svgEl('g', { 'clip-path': 'url(#reveal)' });
  if (has) {
    // One point per half pixel of the clock: the last reply that falls there.
    const dots = [];
    let last = null;
    for (let i = 0; i < xs.length; i++) {
      const px = Math.round(X(xs[i]) * 2) / 2, at = `${px},${Y(ys[i]).toFixed(1)}`;
      if (px === last) dots[dots.length - 1] = at; else { dots.push(at); last = px; }
    }
    const points = dots.join(' ');
    run.append(svgEl('polyline', { class: 'path', points }));
    if (nested && R.side === 'noskill') {
      run.append(svgEl('g', { 'clip-path': 'url(#outside)' }, svgEl('polyline', { class: 'path over', points })));
      out.push(svgEl('clipPath', { id: 'outside' }, svgEl('rect', { x: X(withS.t), y: 0, width: W, height: Hh }), svgEl('rect', { x: 0, y: 0, width: X(withS.t), height: Y(withS.usd) })));
    }
  }
  const radius = marks.agents.length > 60 ? 2.5 : 4;
  for (const t of marks.typed) run.append(svgEl('line', { class: 'typed', x1: X(t), x2: X(t), y1: y1 + 3, y2: y1 + 10 }));
  for (const t of marks.agents) run.append(svgEl('circle', { class: 'agent', cx: X(t), cy: has ? Y(spent(t)) : y1, r: radius }));
  out.push(svgEl('clipPath', { id: 'reveal' }, svgEl('rect', { id: 'reveal-rect', x: 0, y: 0, width: W, height: Hh })), run);

  // The two gaps between the corners, each with the figure the rows give it.
  if (nested) {
    const xa = X(withS.t), xb = X(without.t), ya = Y(without.usd), yb = Y(withS.usd), ty = y1 + 42, ux = xb + 14;
    out.push(svgEl('g', { class: 'dims' },
      svgEl('line', { x1: xa, x2: xb, y1: ty, y2: ty }), svgEl('line', { x1: xa, x2: xa, y1: ty - 4, y2: ty + 4 }), svgEl('line', { x1: xb, x2: xb, y1: ty - 4, y2: ty + 4 }),
      svgEl('text', { x: Math.max(x0 + 34, Math.min(W - 44, (xa + xb) / 2)), y: ty + 18, 'text-anchor': 'middle' }, less(R.saved.time, dur)),
      svgEl('line', { x1: ux, x2: ux, y1: ya, y2: yb }), svgEl('line', { x1: ux - 4, x2: ux + 4, y1: ya, y2: ya }), svgEl('line', { x1: ux - 4, x2: ux + 4, y1: yb, y2: yb }),
      svgEl('text', { x: ux + 9, y: (ya + yb) / 2 + 5 }, less(R.saved.tokensUsd, H.usd))));
  }
  out.push(svgEl('g', { class: 'head' }, svgEl('line', { id: 'head-line', x1: 0, x2: 0, y1: y0, y2: y1 }), svgEl('circle', { id: 'head-dot', cx: 0, cy: 0, r: 5 })),
    svgEl('g', { class: 'hover', id: 'hover', visibility: 'hidden' }, svgEl('line', { id: 'hover-line', x1: 0, x2: 0, y1: y0, y2: y1 }), svgEl('circle', { id: 'hover-dot', cx: 0, cy: 0, r: 5 })));
  svg.replaceChildren(...out);
  svg.setAttribute('aria-label', has
    ? `The session's dollars of tokens over its clock: ${cardUsd(own.usd)} in ${dur(own.t)}.${other ? ` ${name(other)}, by the page's calculation: ${cardUsd(other.usd)} in ${dur(other.t)}.` : ''}`
    : `The session's clock: ${dur(own.t)}. A model of this session has no list price, so no dollars are drawn.`);

  // The key names the marks drawn; its first three items carry the session's counts up to the playhead (setHead()).
  const key = [[has ? 'k-path' : null, '', 'k-usd'], ['k-agent', '', 'k-agents'], ['k-typed', '', 'k-typed']];
  if (other) key.push(['k-ref', R.side === 'skill' ? 'without the skill, as calculated' : 'with the skill, as calculated']);
  if (nested && R.side === 'noskill') key.push(['k-over', 'past where the skill ends the job']);
  $('key').replaceChildren(...key.map(([cls, text, id]) => el('li', {}, cls && el('i', { class: cls }), el('span', { id }, text))));
}

// The session's counts at a minute of its clock, and the graph drawn up to it.
function setHead(minute) {
  if (!H || !G) return;
  const { clock, a, marks } = H;
  head = Math.max(0, Math.min(clock, minute));
  const ended = head >= clock, x = G.X(head), usd = spent(head), has = priced(a), so = (n, all) => (ended ? '' : `${n} of `) + all;
  $('replay').dataset.ended = String(ended);
  $('reveal-rect').setAttribute('width', ended ? G.W : x + 1);   // no stretch of the path ahead of the playhead
  $('head-line').setAttribute('x1', x); $('head-line').setAttribute('x2', x);
  $('head-dot').setAttribute('cx', x); $('head-dot').setAttribute('cy', has ? G.Y(usd) : G.y1);
  const range = $('playhead');
  range.value = String(ended ? 1000 : Math.round(head / clock * 1000));
  range.setAttribute('aria-valuetext', `${dur(head)} of ${dur(clock)}`);
  $('readout').textContent = ended ? dur(clock) : `${dur(head)} of ${dur(clock)}`;
  $('k-usd').textContent = has ? `${so(H.usd(usd), H.usd(a.totals.cost))} of tokens` : 'no list price for its tokens';
  $('k-agents').textContent = `${so(marks.agents.filter((t) => t <= head).length, many(marks.agents.length, 'agent'))} started`;
  $('k-typed').textContent = `${so(marks.typed.filter((t) => t <= head).length, many(a.humanMessages, 'message'))} typed`;
}

// A session's analysis, or null with no reply of a model. It throws where the page cannot count the session, since its
// numbers do not fit together: a step of the count fails, or a time or a figure of it is no number. A session is put on
// the page or counted only after this.
function analysed(session, agents, there) {
  const a = S.analyse(session, agents);
  if (!a.main.length) return null;
  const R = replayOf(a, Number($('pay').value), there);
  const figures = [...a.times, a.totals.sent, a.totals.fresh, a.totals.output, a.totals.cost, a.raw.cacheWrite, a.raw.cacheRead, ...Object.values(R.saved ?? {}).filter((v) => v !== null)];
  if (!figures.every(Number.isFinite)) throw new RangeError('a figure of this session is no number');
  return a;
}

// Puts a session on the page, at its end; false when the log holds no reply or the page cannot count it, and the page
// then keeps the one it has. x: the handed session; none for the sample.
function show(session, agents, name, sample, x) {
  let a;
  try { a = analysed(session, agents, x?.there); } catch (e) { console.warn(e); $('log-error').textContent = 'This session cannot be counted.'; return false; }
  if (!a) { $('log-error').textContent = 'No reply of a model stands in this session.'; return false; }
  const clock = S.workingMinutes(a, PAUSE), met = meter(a, [session, ...agents]), at = (t) => Math.min(clock, t);
  // The path: after each reply, in the order of the clock, the dollars of tokens so far.
  const xs = [0], ys = [0];
  let total = 0;
  for (const r of met.replies.map((r) => ({ at: at(r.at), usd: r.usd })).sort((p, q) => p.at - q.at)) { total += r.usd; xs.push(r.at); ys.push(total); }
  H = { a, sample, clock, name, x, there: x?.there, marks: { ...met, agents: met.agents.map(at), typed: met.typed.map(at) }, xs, ys };
  $('log-error').textContent = '';
  $('log-name').dataset.sample = String(sample);
  stop(); head = clock; draw();
  return true;
}

function stop() { cancelAnimationFrame(playing); playing = 0; $('play').textContent = 'Play'; }
function play() {
  if (playing) { stop(); return; }
  const end = H.clock;
  if (!(end > 0)) return;                                      // a log of one moment has nothing to play
  const from = head >= end ? 0 : head, time = Math.min(12000, 4500 + end * 20) * (end - from) / end, t0 = performance.now();
  $('play').textContent = 'Pause';
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / time);
    setHead(from + (end - from) * p);
    if (p < 1) playing = requestAnimationFrame(tick); else stop();
  };
  playing = requestAnimationFrame(tick);
}
$('play').addEventListener('click', play);
$('playhead').addEventListener('input', (e) => { stop(); setHead(Number(e.target.value) / 1000 * H.clock); });
new ResizeObserver(() => { if (H) { plot(); setHead(head); } }).observe($('graph'));

// Under the pointer: the minute and the dollars so far.
$('plot').addEventListener('pointermove', (e) => {
  if (!H || !G) return;
  const box = $('plot').getBoundingClientRect(), px = e.clientX - box.left, t = (px - G.x0) / (G.x1 - G.x0) * G.maxT;
  if (t < 0 || t > H.clock) { $('hover').setAttribute('visibility', 'hidden'); $('tip').hidden = true; return; }
  const has = priced(H.a), usd = spent(t), y = has ? G.Y(usd) : G.y1, tip = $('tip');
  $('hover').setAttribute('visibility', 'visible');
  $('hover-line').setAttribute('x1', px); $('hover-line').setAttribute('x2', px);
  $('hover-dot').setAttribute('cx', px); $('hover-dot').setAttribute('cy', y);
  tip.textContent = has ? `${dur(t)} · ${H.usd(usd)}` : dur(t); tip.hidden = false;
  tip.style.left = `${Math.min(px + 12, box.width - tip.offsetWidth - 4)}px`; tip.style.top = `${Math.max(0, y - 38)}px`;
});
$('plot').addEventListener('pointerleave', () => { if (H) $('hover').setAttribute('visibility', 'hidden'); $('tip').hidden = true; });

// The page has one pay, #pay of the first block, and the card's #log-pay follows it and sets it. A change of either draws
// both blocks, and the second figure with no session analysed again.
function payMoved() {
  if (H) draw();
  if (sessions.length) { sessions.forEach((x) => { if (x.a !== undefined) judge(x); }); tell(); }
}
$('log-pay').value = $('pay').value;
$('pay').addEventListener('input', () => { $('log-pay').value = $('pay').value; payMoved(); });
$('log-pay').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  if (!(v >= Number($('pay').min) && v <= Number($('pay').max))) return;   // nothing until the field holds a pay inside
  $('pay').value = String(v); drawBill(); payMoved();
});
$('log-pay').addEventListener('blur', () => { $('log-pay').value = $('pay').value; });
$('r-there').addEventListener('change', (e) => {
  H.there = e.target.checked;
  // Said of a handed session, it holds for that session's row and for the sum too.
  if (H.x) { H.x.there = H.there; judge(H.x); tell(); }
  draw();
});

// "How this is counted" shows the panel under the play row and moves to it, and hides it again.
document.querySelector('#replay a.how').addEventListener('click', (e) => {
  e.preventDefault();
  const how = $('how'), opens = how.hidden;
  how.hidden = !opens; e.currentTarget.setAttribute('aria-expanded', String(opens));
  if (opens) how.scrollIntoView({ block: 'nearest' });
});

// ---- The sessions handed to the page ----
// The command /agent-swarm:replay writes sessions.js into its own copy of the site and puts its script tag in the place of
// the comment "sessions" in index.html: SwarmSessions = [{ name, main, agents, day, bytes }], largest first, main and
// each of agents through Swarm.bare(). day and bytes may be absent. With no such file the page shows its sample.
// x.a: the session's analysis, undefined until it is counted, null with no reply of a model. x.R: its result at the pay
// on the page. x.told: its own figure in words.
const sessions = [...globalThis.SwarmSessions ?? []].map((s) => ({ name: s.name, main: s.main, agents: s.agents ?? [], day: s.day, bytes: s.bytes }));

const mb = (n) => (n < 1e5 ? `${Math.ceil(n / 1e3)} KB` : n < 1e7 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e6).toLocaleString('en-US')} MB`);
// A session's row in the select: its day, its size, its agents and, once counted, its own figure. With no day or size in
// the file, its name alone.
const rowText = (x) => (x.day && x.bytes !== undefined
  ? `${x === sessions[0] ? 'Largest: ' : ''}${x.day}, ${mb(x.bytes)}, ${many(x.agents.length, 'agent')}${x.told ? ` · ${x.told}` : ''}` : x.name);

// ---- The second figure: the handed sessions together ----
// The page counts them with no click, largest first, and lets the browser draw in between.
const counted = (R) => R !== null && R.state === 'ok' && R.saved.bill !== null;
// A session's result at the pay on the page, and its own figure at its row of the select.
function judge(x) {
  const R = x.R = x.a ? replayOf(x.a, Number($('pay').value), x.there) : null, ok = counted(R);
  x.told = !ok ? 'not counted' : R.saved.bill < 0 ? `${cardUsd(R.saved.bill)} more with the skill` : `${R.side === 'noskill' ? 'could save' : 'saved'} ${cardUsd(R.saved.bill)}`;
  const o = x.option;
  if (o) { o.textContent = rowText(x); o.dataset.side = R?.side ?? ''; o.dataset.state = R?.state ?? 'none'; o.dataset.bill = ok ? R.saved.bill.toFixed(2) : ''; }
}
// Why a session has no figure, by the state of its result: 'small' and 'large' for one outside the jobs the calculation
// takes, under them or with no work to count, and over them; 'price'; null for another reason.
const cause = (R) => (R?.state === 'outside' ? (R.work > S.RANGE[1] ? 'large' : 'small') : R?.state === 'unpriced' ? 'price' : null);
// The sentence of each cause, for one session and for more.
const UNTOLD = { small: ['is too small to count', 'are too small to count'], large: ['is too large to count', 'are too large to count'], price: ['has no list price', 'have no list price'] };
// The figure and its line, from the sessions counted so far.
function tell() {
  const could = { n: 0, bill: 0, usd: 0, time: 0, his: 0 }, did = { n: 0, bill: 0 }, out = { small: 0, large: 0, price: 0 };
  let seen = 0;
  for (const x of sessions) {
    if (x.a === undefined) continue;
    seen++;
    const R = x.R ?? null;
    if (counted(R) && R.side === 'noskill') { could.n++; could.bill += R.saved.bill; could.usd += R.saved.tokensUsd; could.time += R.saved.time; could.his += R.saved.humanLoad ?? 0; }
    else if (counted(R)) { did.n++; did.bill += R.saved.bill; }
    else if (cause(R)) out[cause(R)]++;
  }
  // The kicker names the sessions the figure is of: those that ran without the skill, or with none of those, those that
  // ran with it.
  const N = many(sessions.length, 'session'), figure = could.n ? could.bill : did.n ? did.bill : null, of = `${could.n || did.n} of your ${N}`;
  $('all-kicker').textContent = figure === null ? `Your ${N} together` : figure < 0 ? `By the calculation the skill costs ${of} more:` : could.n ? `In ${of} the skill could save` : `In ${of} the skill saved`;
  const all = $('all-hero');
  if (figure === null) { delete all.dataset.value; all.textContent = '–'; } else put(all, figure, cardUsd(figure));
  all.classList.toggle('none', figure === null);
  const days = sessions.map((x) => x.day).filter(Boolean).sort();
  $('all-line').textContent = [
    seen < sessions.length ? `Reading: ${seen} of ${N}.` : '',
    days.length ? `Last used ${days[0]} to ${days.at(-1)}.` : '',
    could.n ? `They ran without the skill: tokens ${off(could.usd, cardUsd)}, the job's time ${off(could.time, dur)}, your time ${off(could.his, dur)}.` : '',
    did.n && could.n ? `${many(did.n, 'session')} ran with it and saved ${cardUsd(did.bill)}.` : did.n ? 'They ran with the skill.' : '',
    ...Object.entries(out).filter(([, n]) => n).map(([why, n]) => `${many(n, 'session')} ${UNTOLD[why][n === 1 ? 0 : 1]}.`),
  ].filter(Boolean).join(' ');
  $('all-p').hidden = false;
}
async function countAll() {
  $('all').dataset.state = 'reading'; $('all').hidden = false; tell();
  let since = -Infinity;                                     // the browser draws before the first is counted
  for (const x of sessions) {
    if (performance.now() - since > 30) { tell(); await new Promise((go) => { setTimeout(go); }); since = performance.now(); }
    if (x.a === undefined) {                                 // not so for the session on the page
      // A session the page cannot count has no figure, as one with no reply, and the others are still counted.
      try { x.a = analysed(x.main, x.agents, x.there); } catch (e) { console.warn(e); x.a = null; }
    }
    judge(x);
  }
  $('all').dataset.state = 'done'; tell();
}

// ---- The session on the page ----
function sample() {
  const s = S.sampleSession();
  show(s.main, s.agents, 'A real session', true);
}
// Puts a handed session on the page and plays it from its start; false when show() does not take it.
function open(x) {
  if (!show(x.main, x.agents, x.name, false, x)) return false;
  if (x.a === undefined) x.a = H.a;                          // kept for the count, which does not analyse it again
  if (!quiet) { head = 0; play(); }
  return true;
}
// With #log&agent=<n> the page opens with the agent at place n (from 0) of the first one's agents, as a session by
// itself; it is a part of the first one, and is not counted a second time.
const one = hash?.has('agent') ? sessions[0]?.agents[Number(hash.get('agent'))] : null;
const choices = [...(one ? [{ name: `${sessions[0].name}: one of its agents, by itself`, main: one, agents: [] }] : []), ...sessions.slice(0, 200)];
if (choices.length) {
  $('way-line').hidden = true;
  $('pick').hidden = choices.length < 2;
  $('sessions').replaceChildren(...choices.map((x, i) => (x.option = el('option', { value: i, 'data-id': i }, rowText(x)))));
  $('sessions').onchange = (e) => open(choices[Number(e.target.value)]);
  // The first that show() takes opens. With none, the page shows its sample beside the sentence on the last one tried.
  const first = choices.findIndex((x) => open(x));
  if (first < 0) { const why = $('log-error').textContent; sample(); $('log-error').textContent = why; }
  else $('sessions').value = String(first);
  if (!location.hash) $('log').scrollIntoView();
} else sample();
if (frame !== null && H) { $('replay').classList.add('frozen'); setHead(frame * H.clock); }
// The first time half of the graph is in view, the sample plays once.
if (!quiet && 'IntersectionObserver' in globalThis) {
  const seen = new IntersectionObserver((e) => {
    if (!e.some((x) => x.isIntersecting)) return;
    seen.disconnect();
    if ($('log-name').dataset.sample === 'true' && !playing) play();
  }, { threshold: 0.5 });
  seen.observe($('graph'));
}
if (sessions.length) countAll();
document.body.dataset.ready = 'true';
})();
