// page.js: what index.html does. The numbers come from Swarm (site.js): the calculation of calc-core.mjs and the log
// that is shown. Nothing here asks the network for anything.
(() => {
'use strict';
const S = globalThis.Swarm;
const { el, tokens, usd, minutes, percent, count, sheet, bars, onPaint, colour } = S;
const $ = (id) => document.getElementById(id);
const all = (sel) => [...document.querySelectorAll(sel)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const k = (n) => `${Math.round(n / 1000)}k`;
const change = (now, was) => (was ? now / was - 1 : 0);
const signed = (x, d = 0) => (Math.abs(x) < 0.5 / 100 / 10 ** d ? '0%' : `${x > 0 ? '+' : '\u2212'}${(Math.abs(x) * 100).toFixed(d)}%`);
const put = (node, value, text) => { node.dataset.value = String(value); node.textContent = text; };

S.header('home');

// ---- The first screen: one session, a reply at a time ----

// A session made of DATA.TEXT of start text and replies that add 3.5k each; the README's table gives the score in MRCR.
const HERO = { start: S.DATA.TEXT * 1000, grow: 3500, max: 512000, one: 256000, right: S.README_RIGHT.map(([c, r]) => [c * 1000, Math.round(r * 100)]) };
const heroList = Array.from({ length: Math.round((HERO.max - HERO.start) / HERO.grow) }, (_, i) => ({ context: HERO.start + (i + 1) * HERO.grow, fresh: i ? HERO.grow : HERO.start + HERO.grow }));
const repliesTo = (ctx) => Math.max(2, Math.round((ctx - HERO.start) / HERO.grow));
const sentBy = (n, parts) => { let s = 0; const per = n / parts; for (let i = 0; i < n; i++) s += HERO.start + ((i % per) + 1) * HERO.grow; return s; };
const heroOne = sentBy(repliesTo(HERO.one), 1);
let heroEnd = HERO.max, heroParts = 1, heroScale = null;

function rightAt(ctx) {
  const at = HERO.right, on = at.find(([c]) => Math.abs(c - ctx) <= 6000);
  if (on) return `Opus 5: ${on[1]}% right in a memory test`;
  if (ctx < at[0][0]) return 'shorter than the memory test went';
  const i = at.findIndex(([c]) => c > ctx);
  return `Opus 5: ${at[i][1]}% to ${at[i - 1][1]}% right in a memory test`;
}

function drawHero() {
  const c = $('hero'), { g, w, h, dpr } = sheet(c), n = repliesTo(heroEnd), per = n / heroParts;
  const box = { x: 0, y: h * 0.17, w, h: h * 0.83, max: HERO.max, slots: heroList.length, dpr };
  heroScale = bars(g, heroList, { ...box, lit: heroParts === 1 ? n : 0 });
  if (heroParts > 1) {
    bars(g, Array.from({ length: n }, (_, i) => ({ context: HERO.start + ((i % per) + 1) * HERO.grow, fresh: i % per < 1 ? HERO.start + HERO.grow : HERO.grow })), box);
  }
  const sent = sentBy(n, heroParts), times = sent / heroOne, end = HERO.start + per * HERO.grow;
  $('hero-times').textContent = `${times < 0.95 ? times.toFixed(2).replace(/0$/, '') : times.toFixed(1).replace('.0', '')}\u00d7`;
  $('hero-of').textContent = heroParts === 1 ? `the tokens at ${k(heroEnd)}, with a session to 256k as 1\u00d7` : `the tokens in ${heroParts} sessions, with one to 256k as 1\u00d7`;
  $('hero-right').textContent = rightAt(end);
  const tag = $('hero-tag'), narrow = matchMedia('(max-width: 860px)').matches;
  tag.classList.remove('after');
  // The tag stands left of the last bar; right of it, low and wide, where it would hide most of the bars it speaks of.
  let tw = tag.offsetWidth, th = tag.offsetHeight;
  const last = heroScale.xOf(n - 1), after = last < 2 * tw + 12 && last + tw + 28 < w;
  tag.classList.toggle('after', after);
  if (after) { tw = tag.offsetWidth; th = tag.offsetHeight; }
  const top = box.y + box.h * (1 - (heroParts === 1 ? end : HERO.start + n * HERO.grow) / HERO.max);
  let x = after ? last + 20 : Math.max(8, Math.min(w - tw - 12, last - tw - 12));
  let y = narrow ? -Math.max(0, Math.min(h - th, h - top - th)) : after ? h - th - 8 : Math.max(0, Math.min(h - th, top - 14));
  if (after && !narrow) { // clear of the button above it
    const stage = c.getBoundingClientRect(), button = document.querySelector('.start a').getBoundingClientRect();
    if (y < button.bottom - stage.top + 10) x = Math.max(x, button.right - stage.left + 16);
  }
  tag.style.transform = `translate(${x}px, ${y}px)`;
  $('length').setAttribute('aria-valuetext', `${k(heroEnd)} tokens of context`);
  $('hero-says').textContent = heroParts === 1
    ? `${n} replies up to a context of ${k(heroEnd)} send ${tokens(sent)} tokens. ${percent(1 - (HERO.start + n * HERO.grow) / sent)} of that is history the model had seen before.`
    : `The same ${n} replies in ${heroParts} sessions, each up to ${k(end)}, send ${tokens(sent)} tokens. In one session they send ${tokens(sentBy(n, 1))}. Handing the work over costs some of that back: the bill below counts it.`;
}
$('hero-note').textContent = `1\u00d7 is a session that grows to 256k. Claude Code with nothing changed compacts near ${k(S.STOCK)} (its docs, 2026-12-22); 512k takes a window set to 1M. Each session here starts with ${k(HERO.start)} of text and adds ${tokens(HERO.grow)} per reply. Handing the work from one session to the next and reviewing it are not counted here; the bill below counts them. These are tokens: history from the cache costs less per token than new text, which is why your own session below shows dollars beside them.`;
$('hero-marks').append(...[...HERO.right.map(([c, right]) => [c, `${right}% in the test`]), [S.STOCK, 'Claude Code compacts here', 'stock']].sort((a, b) => a[0] - b[0]).map(([c, says, kind = '']) => {
  const s = el('span', { class: kind }, el('b', {}, k(c)), says);
  s.style.left = `${(c / 1000 - 40) / (512 - 40) * 100}%`;
  return s;
}));
$('length').addEventListener('input', (e) => { heroEnd = Number(e.target.value) * 1000; cancelAnimationFrame(heroRun); drawHero(); });
$('split').addEventListener('change', (e) => { heroParts = Number(e.target.value); drawHero(); });
let heroRun = 0;
for (const type of ['pointerdown', 'pointermove']) $('hero').addEventListener(type, (e) => {
  if (!heroScale || (type === 'pointermove' && !e.buttons) || e.pointerType === 'touch') return;
  cancelAnimationFrame(heroRun);
  heroEnd = Math.max(40000, heroList[heroScale.at(e.offsetX)].context);
  $('length').value = heroEnd / 1000;
  drawHero();
});
onPaint($('hero'), drawHero);
if (!still && !document.hidden) {
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / 1700), e = 1 - (1 - p) ** 3;
    heroEnd = 40000 + (HERO.max - 40000) * e;
    $('length').value = heroEnd / 1000;
    drawHero();
    if (p < 1) heroRun = requestAnimationFrame(step); else heroEnd = HERO.max;
  };
  heroRun = requestAnimationFrame(step);
}

// ---- The bill ----

const DEFAULT = S.computeDesigns();
const share = S.GUESS.SHARE;
const order = { pay: $('pay'), size: $('size'), a: $('mix-a'), b: $('mix-b') };
const WORDS = {
  tokens: (x) => tokens(x * 1e6), tokensAsRight: (x) => (Number.isFinite(x) ? tokens(x * 1e6) : 'no end'), time: minutes, humanLoad: minutes, accuracy: (x) => percent(x), tokensUsd: usd, humanUsd: usd, bill: usd,
};
// The four results of the README, each so that less is better: the bars of the bill.
const FOUR = [['Tokens, USD', (r) => r.tokensUsd], ['Start to end', (r) => r.time], ['Your time', (r) => r.humanLoad, 'you'], ['Wrong', (r) => 1 - r.accuracy]];
const OF_SETUP = ['tokensUsd', 'time', 'humanLoad', 'accuracy'];
const OUR_NAME = { noskill: 'Today', skill: 'agent-swarm' };   // a visitor does not know "this skill"
// What each design does, after the README's five.
const DOES = {
  division: 'The work is cut into pieces that fit a session of 250k, and other sessions review them.',
  selfManaging: 'The session routes the work itself; you trigger no command per stage.',
  compaction: 'The summary carries what is new; the plan and the rules stay in their files.',
  direction: 'The direction is settled with you and checked before work is built on it.',
  planFiles: 'The plan is kept in files while the work goes on, so another session can take over.',
};
const LINKS = S.LINKS ?? [];   // { from, to, text }: what `to` loses with `from` out; `to` is a design or 'human'
const RISK = { guess: 'Let it guess', 'ask-present': 'Ask, if you are there', 'ask-interrupt': 'Interrupt you' };

$('designs').append(...S.DESIGNS.map((d) => el('label', { class: 'design' },
  el('input', { type: 'checkbox', 'data-design': d.id, checked: true, role: 'switch' }),
  el('span', {}, el('b', {}, `${d.number}. ${d.name}`), el('small', {}, DOES[d.id] ?? ''), el('small', { class: 'loses', 'data-loses': d.id })))));

// The designs hold one another up: an arc per link, from the design that holds to the one that is held. With a design
// out its arcs break, each design it held says what it loses, and the design itself says what you lose.
const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
function drawLinks(on) {
  const rows = new Map(S.DESIGNS.map((d) => [d.id, document.querySelector(`[data-design="${d.id}"]`).closest('.design')]));
  for (const d of S.DESIGNS) {
    const row = rows.get(d.id), up = on.includes(d.id), lost = LINKS.filter((l) => l.to === d.id && !on.includes(l.from));
    row.classList.toggle('out', !up); row.classList.toggle('weak', up && lost.length > 0);
    document.querySelector(`[data-loses="${d.id}"]`).replaceChildren(...(up ? lost : LINKS.filter((l) => l.from === d.id && l.to === 'human')).map((l) => el('span', { 'data-from': l.from, class: l.to === 'human' ? 'you' : '' }, l.text)));
  }
  const at = (id) => rows.get(id).offsetTop + 26, ns = 'http://www.w3.org/2000/svg';
  const shape = (name, a) => { const e = document.createElementNS(ns, name); for (const [key, v] of Object.entries(a)) e.setAttribute(key, v); return e; };
  const wide = $('links').clientWidth, order = S.DESIGNS.map((d) => d.id), far = order.length - 1;
  // One arc per pair, with a dot at each design that is held in it: two designs can hold each other, or one the other twice.
  const pairs = new Map();
  for (const l of LINKS) if (rows.has(l.from) && rows.has(l.to)) { const id = [l.from, l.to].sort().join(' '); pairs.set(id, [...pairs.get(id) ?? [], l]); }
  $('links').replaceChildren(...[...pairs.values()].flatMap((links) => {
    const [{ from, to }] = links, y1 = at(from), y2 = at(to), reach = (0.3 + 0.7 * Math.abs(order.indexOf(from) - order.indexOf(to)) / far) * wide * 1.24;
    const state = (l) => (on.includes(l.from) && on.includes(l.to) ? '' : on.includes(l.to) ? 'broken' : 'gone'), states = links.map(state);
    return [shape('path', { d: `M4 ${y1} C${reach} ${y1}, ${reach} ${y2}, 4 ${y2}`, class: states.includes('broken') ? 'broken' : states[0] }),
      ...links.map((l) => shape('circle', { cx: 5, cy: at(l.to), r: 4, class: state(l) }))];
  }));
}
new ResizeObserver(() => drawLinks(readOrder().on)).observe($('designs'));

const hash = location.hash.includes('&') ? new URLSearchParams(location.hash.slice(location.hash.indexOf('&') + 1)) : null;
order.size.min = Math.log10(DEFAULT.size);   // the smallest job is the module's own: less is no job for a swarm
order.pay.value = hash?.get('pay') ?? DEFAULT.pay;
order.size.value = Math.log10(Number(hash?.get('size')) || DEFAULT.size);
order.a.value = hash?.get('opus') ?? share.opus * 100;
order.b.value = Number(order.a.value) + Number(hash?.get('fable') ?? share.fable * 100);
if (hash?.has('on')) for (const i of all('[data-design]')) i.checked = hash.get('on').split('.').includes(i.dataset.design);

function readOrder() {
  const a = Number(order.a.value) / 100, b = Number(order.b.value) / 100;
  const mix = { opus: a, fable: b - a, sonnet: 1 - b };
  // The module's own price for its own mix, so that the page and the script start from one number.
  const own = Object.keys(share).every((m) => Math.abs(mix[m] - share[m]) < 0.0006);
  const price = own ? S.modelPrice() : mix.opus * S.MODEL_PRICE.opus + mix.fable * S.MODEL_PRICE.fable + mix.sonnet * S.MODEL_PRICE.sonnet;
  let size = 10 ** Number(order.size.value);
  if (Math.abs(size / DEFAULT.size - 1) < 1e-3) size = DEFAULT.size;
  return { pay: Number(order.pay.value), size, price, mix, on: all('[data-design]').filter((i) => i.checked).map((i) => i.dataset.design) };
}

// The trade of leaving designs out, from the module's figures: the bill, and of the other results the one that gets worse
// the most, with a second one when it gets worse by a fifth or more.
const WORSE = {
  accuracy: [(now, was) => (1 - now) / (1 - was), (now, was) => `${now} of the result is right in place of ${was}`],
  time: [(now, was) => now / was, (now, was) => `it is done after ${now} in place of ${was}`],
  humanLoad: [(now, was) => now / was, (now, was) => `it takes ${now} of your time in place of ${was}`],
};
const round = (x) => (x >= 10 && x < 100 ? `$${Math.round(x)}` : usd(x));   // no cents in a sentence
function lossSays(out, now, five, held) {
  const names = (list) => `design${list.length > 1 ? 's' : ''} ${listed(list.map((d) => String(d.number)))}`, you = LINKS.some((l) => l.to === 'human' && out.some((d) => d.id === l.from));
  const who = [you ? 'you' : '', held.length ? names(held) : ''].filter(Boolean).join(' and '), more = now.bill - five.bill, same = Math.abs(more) < 0.005;
  const bill = same ? 'costs the same' : more > 0 ? `costs ${round(more)} more` : `is ${round(-more)} cheaper`;
  const [worst, next] = Object.entries(WORSE).map(([f, [by, says]]) => ({ by: by(now[f], five[f]), at: WORDS[f](now[f]), was: WORDS[f](five[f]), says })).filter((p) => p.by > 1 && p.at !== p.was).sort((x, y) => y.by - x.by);
  const says = [worst, next].filter((p) => p && (p === worst || p.by >= 1.2)).map((p) => p.says(p.at, p.was)), but = more < 0 && !same;
  const tail = worst ? `, ${but ? `but ${says.join(' and ')}` : says.length > 1 ? `${says[0]}, and ${says[1]}` : `and ${says[0]}`}.` : more > 0 && !same ? '.' : ', and nothing on this bill gets worse.';
  return `Without ${names(out)} the job ${bill}${tail}${who ? ` ${who[0].toUpperCase()}${who.slice(1)} lose${!you && held.length === 1 ? 's' : ''} with ${out.length > 1 ? 'them' : 'it'}.` : ''}`;
}

// What the designs that are on trade against today: the hours and the user's time large, then how much is right and what
// the tokens cost. The total is a row of the table and stands in no sentence: it rests on a guess (GUESS in calc-core.mjs).
function tradeSays(was, now) {
  const differ = (f) => WORDS[f](was[f]) !== WORDS[f](now[f]), of = (f, less, more) => (differ(f) ? `${minutes(Math.abs(was[f] - now[f]))} ${now[f] < was[f] ? less : more}.` : '');
  const large = [of('time', 'sooner', 'later'), of('humanLoad', 'of your time back', 'more of your time')].filter(Boolean), dollars = now.tokensUsd - was.tokensUsd;
  return [large.length ? large : ['As long as today.'], [
    differ('accuracy') ? `${percent(now.accuracy)} of the result is right in place of ${percent(was.accuracy)}.` : `As much of the result is right: ${percent(now.accuracy)}.`,
    differ('tokensUsd') ? `The tokens cost ${round(Math.abs(dollars))} ${dollars > 0 ? 'more' : 'less'}.` : 'The tokens cost the same.'].join(' ')];
}

function drawBill() {
  const o = readOrder(), { pay, size, price } = o;
  const r = S.computeDesigns({ on: o.on, size, pay, price }), full = S.compute({ size, pay, price });
  $('pay-out').textContent = `$${pay} an hour`;
  $('size-out').textContent = `${tokens(size * 1e6)} tokens`;
  $('size-more').textContent = `${tokens(size * 1e6 * S.JOB_CONTENT / S.DESIGN_SIZE)} tokens of text, sent again with the replies that follow it: ${tokens(size * 1e6)} when it is done once, in short sessions. The bill adds longer history, reviews and work done again. With the five designs ${count(Math.max(1, full.setups.skill.sessions))} agents do all of it.`;
  order.size.setAttribute('aria-valuetext', $('size-out').textContent);
  const parts = [['Opus', o.mix.opus], ['Fable', o.mix.fable], ['Sonnet', o.mix.sonnet]];
  $('mix-out').textContent = parts.map(([n, x]) => `${n} ${Math.round(x * 100)}%`).join(', ');
  for (const [n, x] of parts) $(`mix-${n.toLowerCase()}`).style.flex = `${x} 1 0`;
  for (const [n] of parts) { const i = $(`mix-${n.toLowerCase()}`); i.textContent = n; if (i.scrollWidth > i.clientWidth) i.textContent = ''; } // a name with no room goes; the line above holds it
  const said = (i) => `${parts[i][0]} ${Math.round(parts[i][1] * 100)}%`;
  order.pay.setAttribute('aria-valuetext', $('pay-out').textContent);
  order.a.setAttribute('aria-valuetext', `${said(0)}, ${said(1)}`); order.b.setAttribute('aria-valuetext', `${said(1)}, ${said(2)}`);

  for (const [field, words] of Object.entries(WORDS)) {
    put(document.querySelector(`[data-plain="${field}"]`), r.plain[field], words(r.plain[field]));
    put(document.querySelector(`[data-result="${field}"]`), r.result[field], words(r.result[field]));
  }
  drawLinks(o.on);
  // What the job loses with the designs that are out, in one figure: against the five together, never against none.
  const out = S.DESIGNS.filter((d) => !o.on.includes(d.id)), five = S.computeDesigns({ on: S.DESIGNS.map((d) => d.id), size, pay, price }).result;
  const lost = r.result.bill - five.bill, held = S.DESIGNS.filter((d) => LINKS.some((l) => l.to === d.id && o.on.includes(d.id) && !o.on.includes(l.from)));
  put($('loss'), lost, !out.length ? 'The five are set together: one holds up another. Take one out and see what goes with it.' : lossSays(out, r.result, five, held));
  $('loss').classList.toggle('on', out.length > 0);
  $('slip-with').textContent = o.on.length === 5 ? 'All five' : o.on.length ? `${o.on.length} on` : 'None on';
  const [large, small] = o.on.length ? tradeSays(r.plain, r.result) : [['Switch a design on.'], ''];
  $('verdict').replaceChildren(...large.map((t) => el('span', {}, `${t} `))); $('verdict-more').textContent = small;
  $('pair').replaceChildren(...FOUR.map(([name, of, kind = '']) => {
    const was = of(r.plain), now = of(r.result), bar = (x, c) => { const i = el('i', { class: c }); i.style.width = `${x / Math.max(was, now, 1e-9) * 100}%`; return i; };
    return el('div', {}, el('span', {}, name), el('b', {}, bar(was, 'was'), bar(now, kind)));
  }));

  $('ask-note').textContent = `By your pay: an answer you give while you are there costs ${usd(full.answer.present)} of your time, one that pulls you out of other work ${usd(full.answer.interrupt)}. A question is worth it when a wrong guess risks more. A piece is the part of the job that one session does.`;
  $('questions').replaceChildren(...full.questions.map((q) => el('tr', {},
    el('td', {}, S.QUESTIONS.find((x) => x.id === q.id).label),
    el('td', { 'data-question': q.id, 'data-value': q.risk, 'data-answer': q.answer }, usd(q.risk)),
    el('td', {}, RISK[q.answer]))));
  $('setups').replaceChildren(...S.SETUP_IDS.map((id) => el('tr', {}, el('th', { scope: 'row' }, OUR_NAME[id] ?? S.SETUP_NAMES[id]),
    ...OF_SETUP.map((f) => el('td', { 'data-setup': id, 'data-field': f, 'data-value': full.setups[id][f] }, WORDS[f](full.setups[id][f]))))));
}
order.a.addEventListener('input', () => { if (Number(order.b.value) < Number(order.a.value)) order.b.value = order.a.value; });
order.b.addEventListener('input', () => { if (Number(order.a.value) > Number(order.b.value)) order.a.value = order.b.value; });
$('order').addEventListener('input', drawBill);
$('order').addEventListener('submit', (e) => e.preventDefault());
const FIGURE = { tokens: 'tokens', time: 'time', humanLoad: 'your time', accuracy: 'accuracy' };
$('whys').append(...S.DESIGNS.flatMap((d) => {
  const why = Array.isArray(d.why) ? d.why : [d.why];
  const lines = why.filter(Boolean).map((w) => (typeof w === 'string' ? w : [w.factor, w.text ?? w.why].filter(Boolean).join(': ')));
  const readme = Object.entries(d.figures ?? {}).filter(([, v]) => v !== null).map(([f, v]) => `${FIGURE[f] ?? f} ${typeof v === 'number' ? `${v > 0 ? '+' : '\u2212'}${Math.abs(v)}%` : v}`).join(', ');
  return [el('h4', {}, `${d.number}. ${d.name}`), ...(lines.length ? lines : [`The README's figure: ${readme}.`]).map((t) => el('p', {}, t))];
}), el('p', {}, 'The equation, the measured values and the guesses: ', el('a', { href: `${S.REPO}/blob/main/CALCULATION.md` }, 'CALCULATION.md'), '.'));

async function copyText(text, button) {
  const was = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch {
    const t = el('textarea', { class: 'sr' }); t.value = text; document.body.append(t); t.select();
    button.textContent = document.execCommand('copy') ? 'Copied' : 'Your browser refused the copy'; t.remove();
  }
  setTimeout(() => { button.textContent = was; }, 1800);
}
$('copy-link').addEventListener('click', (e) => {
  const o = readOrder(), q = new URLSearchParams({ pay: o.pay, size: Number(o.size.toPrecision(4)), opus: Number((o.mix.opus * 100).toFixed(1)), fable: Number((o.mix.fable * 100).toFixed(1)), on: o.on.join('.') });
  copyText(`${location.href.split('#')[0]}#bill&${q}`, e.target);
});
$('copy-commands').addEventListener('click', (e) => copyText($('commands').textContent, e.target));
drawBill();
if (hash) document.getElementById(location.hash.slice(1).split('&')[0])?.scrollIntoView();

// ---- A session ----

let A = null, H = null, C = null;                        // the analysis, the replay at the limit, the curve
let line = null, held = false, head = 0, playing = 0, chartScale = null, drawn = [];
let limit = Number($('limit').value) * 1000, shown = '';   // shown: the name of the session on the page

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
  A = a; shown = name; C = S.curve(a); stop(); held = false; $('hold').checked = false;
  $('log-error').textContent = '';
  $('log-name').textContent = name; $('log-name').dataset.sample = String(sample);
  $('log-badge').hidden = !sample; $('back').hidden = sample;
  const m = $('missing');
  m.hidden = !a.missing; m.dataset.value = String(a.missing);
  m.textContent = a.missing ? `The tokens of ${count(a.missing)} agent${a.missing > 1 ? 's are' : ' is'} missing here, and they can be most of what was sent. This session started them, and their logs lie in another folder: the one with the session's name, beside its file, under subagents. Open the project's folder, or drop the file and that folder together.` : '';
  drawLimit();
  drawSession();
  drawn = S.drawReceipt($('receipt'), S.receiptData(a, { madeUp: sample }));
  setHead(a.main.length - 1);
  return true;
}

const SMALL = 250000;   // a session with no agent and no compaction up to here fits in one session of the README's: no job for a swarm
function drawLimit() {
  if (!A) return;
  H = S.hold(A, limit);
  const a = A, was = a.totals, none = a.unpriced && was.cost === 0, saved = was.cost - H.cost;
  $('limit').setAttribute('aria-valuetext', `${k(limit)} tokens`);
  $('b-now').textContent = tokens(was.sent);
  const mainTop = a.main.reduce((m, r) => Math.max(m, r.context), 0);
  $('b-now-more').textContent = `tokens, in ${count(was.calls)} repl${was.calls === 1 ? 'y' : 'ies'}${a.agents.length ? `, its ${a.agents.length === 1 ? 'agent' : `${count(a.agents.length)} agents`} counted` : ''}. ${none ? '' : `${usd(was.cost)} at list price. `}Longest context ${k(was.top)}${mainTop < was.top ? `, in an agent; ${k(mainTop)} in the session itself` : ''}.`;
  $('b-held-label').textContent = `Held at ${k(limit)} a session`;
  put(document.querySelector('[data-held="sent"]'), H.sent, tokens(H.sent));
  const more = el('span', { 'data-held': 'sessions', 'data-value': H.extra }, H.extra > 0 ? `, in ${count(H.extra)} more session${H.extra > 1 ? 's' : ''}. ` : '. ');
  $('b-held-more').replaceChildren(`tokens (${signed(change(H.sent, was.sent))})`, more, el('span', { 'data-held': 'cost', 'data-value': H.cost }, none ? '' : `${usd(H.cost)} at list price.`));
  const short = H.passed === 0, small = !a.compactionCount && !a.agentCallCount && !a.agents.length && was.top <= SMALL;
  const dollars = none ? 'Its model has no price in the list of this page.'
    : saved > was.cost * 0.005 ? `At list price those are ${usd(saved)} of ${usd(was.cost)}, since history from the cache is cheap.`
      : saved < -was.cost * 0.005 ? `At list price they cost ${usd(-saved)} more: a new start stores its texts again.` : 'At list price the two cost the same.';
  const says = small ? 'One session did this job, with no agent and no compaction. A job of this size needs no swarm: the five designs are for the job that outlasts a session.'
    : short ? `You already stay under it: no session here ran past ${k(H.mark)}, so a limit of ${k(limit)} changes nothing.`
      : `${H.saved > 0.005 ? `Shorter sessions send ${tokens(was.sent - H.sent)} fewer tokens (${percent(H.saved)}).` : H.saved < -0.005 ? `Sessions this short send ${tokens(H.sent - was.sent)} more tokens (${percent(-H.saved)}): each starts by reading its texts again.` : 'The same tokens go out.'} ${dollars}`;
  // Why a limit has little to cut here: the log's sessions compact near it by themselves.
  const near = a.compactionCount > 0 && a.compactedAt !== null && a.compactedAt <= limit * 1.2 && saved < was.cost * 0.05 && H.saved < 0.05;
  const stock = $('log-name').dataset.sample === 'true';
  $('b-little').hidden = none || small || !(near || stock);
  $('b-little').textContent = stock ? `This made-up session compacts near ${k(S.STOCK)}, where Claude Code does it with nothing changed (its docs, 2026-12-22).` : near ? `Your sessions already compact near ${k(a.compactedAt)} (the median of ${count(a.compactionCount)}), so a limit of ${k(limit)} has little left to cut.` : '';
  $('b-says').textContent = says;
  $('hold-label').textContent = `Play it held at ${k(limit)}`;
  $('b-how').replaceChildren(...[
    `Each reply is priced by its kinds of tokens at Anthropic's list price for its model: read from the cache, stored in it, new, written.`,
    `The replay keeps what each reply added in your log. A session that ran past ${H.mark > limit ? `the limit by more than a tenth is cut where it would pass the limit: your sessions compact near it by themselves, so a smaller step past it is no long session` : 'the limit is cut where it would pass it'}. The new one starts with ${k(a.start.start)}, ${a.start.fromLog ? `what the replies of this log${a.agents.length ? ' and its agents\' logs' : ''} had right after a compaction, by the median` : 'the first context of this log, which had no compaction'}, or with its own first context where that is larger.`,
    `A cut your log did not have costs one more reply, which reads the whole session and writes ${tokens(S.HANDOVER)} tokens for the next one (the author's guess). Both figures count it.`,
    `Not counted: files an agent opens again after a cut, the reviews that a divided job gets, and work a long session gets wrong. The first two make short sessions dearer, the third makes long ones dearer. The bill above counts all three.`,
    // The receipt of the last days judges a log by the compactions of all their sessions; this page has one.
    was.top > limit && was.top <= limit * 1.1 ? 'The longest context here lies within a tenth past the limit. Whether that counts as long goes by where the sessions compact by themselves. This page sees one session; the receipt over several days sees them all, so it can answer the other way.' : '',
  ].filter(Boolean).map((t) => el('li', {}, t)));
  drawCurve();
  if (held) { line = timeline(A, H.each.map((h) => h.list), H.cost, H.reread); setHead(head); }
}

// Two lines on one scale: the share of today's tokens, and of today's dollars, at each limit.
function drawCurve() {
  if (!C) return;
  const { g, w, h } = sheet($('curve')), pad = 10, right = w - pad, top = 22, foot = h - 6, max = 1.5;
  const x = (l) => pad + (l - 100000) / 400000 * (right - pad), y = (v) => foot - Math.min(max, v) / max * (foot - top);
  g.font = `13px ${colour('text')}`; g.textBaseline = 'alphabetic';
  g.strokeStyle = colour('rule-2'); g.lineWidth = 1; g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(pad, y(1)); g.lineTo(right, y(1)); g.stroke(); g.setLineDash([]);
  g.fillStyle = colour('ink-2'); g.textAlign = 'right'; g.fillText('as it was', right, y(1) - 7);
  const priced = A.totals.cost > 0;
  const path = (f, c) => {
    g.strokeStyle = c; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath();
    let open = false;
    for (const p of C.points) { const v = f(p); if (v > max) { open = false; continue; } if (open) g.lineTo(x(p.limit), y(v)); else g.moveTo(x(p.limit), y(v)); open = true; }
    g.stroke();
  };
  const cost = (p) => p.cost / A.totals.cost, sent = (p) => p.sent / A.totals.sent;
  path(sent, colour('hist')); if (priced) path(cost, colour('new'));
  g.textAlign = 'left'; g.fillStyle = colour('ink');
  const near = C.points[4], name = (t, X, Y) => { g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = colour('paper'); g.strokeText(t, X, Y); g.fillText(t, X, Y); };
  name('tokens', x(near.limit) + 8, Math.min(foot - 4, y(sent(near)) + 22));
  if (priced) { const p = C.points.find((q) => cost(q) < 1.32 && q.limit >= 130000) ?? near; name('dollars', x(p.limit) + 8, Math.max(top + 4, y(Math.max(1, cost(p))) - 9)); }
  g.strokeStyle = colour('ink'); g.lineWidth = 1; g.beginPath(); g.moveTo(x(limit), top - 14); g.lineTo(x(limit), foot); g.stroke();
  const dot = (v, c) => { if (v > max) return; g.beginPath(); g.arc(x(limit), y(v), 5.5, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = colour('paper'); g.stroke(); };
  dot(H.sent / A.totals.sent, colour('hist')); if (priced) dot(H.cost / A.totals.cost, colour('new'));
  g.fillStyle = colour('ink'); g.font = `600 14px ${colour('text')}`;
  g.textAlign = limit > 400000 ? 'right' : 'left'; g.fillText(k(limit), x(limit) + (limit > 400000 ? -8 : 8), top - 4);
}

function drawSession() {
  const a = A, t = a.totals;
  // The one thing of the five that a log does show: a session that worked from a summary of a summary.
  const most = Math.max(...[a.main, ...a.agents].map((list) => list.filter((r) => r.starts && r.again > 0).length));
  $('log-again').hidden = most < 2;
  $('log-again').textContent = most < 2 ? '' : `One session here compacted ${count(most)} times. Past the first, it worked from a summary of a summary.`;
  line = timeline(a, [a.main, ...a.agents], t.cost);
  $('playhead').max = String(a.main.length - 1);
  $('key-agents').hidden = $('agents').hidden = !a.agents.length;
  $('key-agents').textContent = `below: ${count(a.agents.length)} agent${a.agents.length === 1 ? '' : 's'} side by side, on a scale of their own`;
  const kinds = [['read', 'History, read from the cache', t.again - t.cold], ['cold', 'History, stored again after the cache went cold', t.cold], ['fresh', 'New text, stored for the next replies', t.fresh], ['output', 'Written by the model', t.output]];
  $('seg').replaceChildren(...kinds.map(([id]) => { const i = el('i', { class: `k-${id}` }); i.style.flex = `${t.cost ? t.usd[id] / t.cost * 100 : 1} 1 0`; return i; }));
  $('money').replaceChildren(...kinds.map(([id, name, n]) => el('tr', {}, el('td', {}, el('i', { class: `dot k-${id}` }), name), el('td', {}, tokens(n)), el('td', {}, usd(t.usd[id])))));
  $('money-note').textContent = [
    t.coldTimes ? `The cache went cold ${count(t.coldTimes)} time${t.coldTimes > 1 ? 's' : ''}: after a pause, or with another model, the history is stored again at the price of new text.` : '',
    a.unpriced ? 'A model of this log is not in the price list of this page; its replies count as $0.' : '',
    `Models: ${a.models.join(', ') || 'none in the price list'}.`].filter(Boolean).join(' ');
  $('carried').replaceChildren(...(a.carried.length ? a.carried.map((r) => el('li', {}, el('b', {}, [r.tool, r.target].filter(Boolean).join(' ') + (r.more ? ` and ${r.more} more` : '')), el('span', { class: 'num' }, usd(r.cost)),
    el('small', {}, `${tokens(r.tokens)} tokens${r.reads > 1 ? ` in ${r.reads} calls` : ''}, sent as ${tokens(r.total)}`))) : [el('li', {}, a.main.some((r) => r.tools.length) ? 'Nothing: no tool brought in text here.' : 'This session came without the names of its tools. Open its log to see them.')]));
  const totals = [['calls', 'Replies', t.calls], ['sent', 'Tokens sent', t.sent], ['fresh', 'of them new, with no cache', a.raw.input], ['cacheWrite', 'of them stored in the cache', a.raw.cacheWrite], ['cacheRead', 'of them read from the cache, the start of a session included', a.raw.cacheRead],
    ['output', 'Tokens written', t.output], ['compactions', 'Compactions', a.compactionCount], ['agentCalls', 'Agent calls', a.agentCallCount], ['cost', 'Cost at list price, USD', t.cost]];
  $('totals').replaceChildren(...totals.map(([id, name, v]) => el('tr', {}, el('td', {}, name), el('td', { 'data-total': id, 'data-value': v }, id === 'cost' ? v.toFixed(4) : count(v)))),
    ...[['Minutes from the first line to the last', minutes(a.minutes)], ['Messages you wrote, and the sittings they fall into', `${count(a.humanMessages)}, ${count(a.sittings)}`], ['Whether the work was right', 'a log does not say']].map(([n, v]) => el('tr', {}, el('td', {}, n), el('td', {}, v))));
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
  g.fillText(k(max / 1.06), 2, 0);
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
$('limit').addEventListener('input', (e) => { limit = Number(e.target.value) * 1000; drawLimit(); });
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
onPaint($('chart'), drawChart); onPaint($('curve'), drawCurve);

// ---- The picture ----

S.receiptText = () => [...drawn];
const picture = () => new Promise((done) => $('receipt').toBlob(done, 'image/png'));
const fileName = 'claude-code-receipt.png';
$('save').addEventListener('click', async () => {
  const url = URL.createObjectURL(await picture()), a = el('a', { href: url, download: fileName });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  $('share-says').textContent = `Saved as ${fileName}.`;
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture() })]); $('share-says').textContent = 'The picture is on your clipboard.'; } catch { $('share-says').textContent = 'Your browser refused the copy. Save the picture instead.'; }
});
if (navigator.canShare?.({ files: [new File([], fileName, { type: 'image/png' })] })) {
  $('send').hidden = false;
  $('send').addEventListener('click', async () => {
    try { await navigator.share({ files: [new File([await picture()], fileName, { type: 'image/png' })], text: S.REPO }); } catch { /* the visitor closed it */ }
  });
}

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
  const s = S.sampleLogs();
  $('session-pick').hidden = true;
  show(S.readSession(s.main, { targets: true }), s.agents.map((l) => S.readSession(l)), s.name, true);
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
