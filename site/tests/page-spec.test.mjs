// The one page at the launch link: SPEC-12.md R1 to R10, R13, R15 and R16, its bars B3, B4 and B7, and the names of
// page-names.md (1 calc-core.mjs, 2 the first block as a check reads it, 3 the replay, 5 the sample). A title names the
// one it checks. The figures of the first block and of the replay are held to SPEC-16's function (calc-design.md 4.1 and
// 4.2), imported from calc-core.mjs, and the replay's sides are built from it as replay-idea.md (P1, P4, P8) says.
// The browser tests drive an installed Edge, Chrome or Chromium (cdp.mjs) and are skipped, with a line that says
// so, when none is found.
//   SITE_DIR   the folder of the page, else site/. calc-core.mjs is the one in that folder's parent.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findBrowser, launch, sleep } from './cdp.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SITE = process.env.SITE_DIR ? resolve(process.env.SITE_DIR) : join(ROOT, 'site');
const PAGE = pathToFileURL(join(SITE, 'index.html')).href;
const SKIP = findBrowser() ? false : 'no Edge, Chrome or Chromium found (set SITE_BROWSER to its path)';
if (SKIP) console.log(`browser tests skipped: ${SKIP}`);

// Imported inside the tests that need them: a file or an export that is not there fails those tests and no others.
const load = (...path) => import(pathToFileURL(join(SITE, ...path)).href);
const calc = () => load('..', 'calc-core.mjs');
const sampleModule = () => load('src', 'sample.mjs');
const replayCore = () => load('src', 'replay-core.mjs');

/** One of the function's exports, or the failure that says it is not there. */
async function exported(name) {
  const value = (await calc())[name];
  assert.equal(typeof value, 'function', `calc-core.mjs exports no ${name}() (SPEC-16's function)`);
  return value;
}

const SETUPS = ['noskill', 'light', 'heavy', 'skill'];                       // the four columns, in their order
const FIELDS = ['bill', 'tokensUsd', 'time', 'humanLoad', 'rightAtCheckin'];
const DESIGN_IDS = ['division', 'selfManaging', 'compaction', 'direction', 'planFiles'];
const ALL_ON = Object.fromEntries(DESIGN_IDS.map((id) => [id, true]));

// ---- the page ----

/** Runs in the page: whether a visitor can see the element. */
function isVisible(el) {
  if (!el) return false;
  const box = el.getBoundingClientRect();
  return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true })
    && box.width > 0 && box.height > 0 && box.right + scrollX > 0 && box.bottom + scrollY > 0;
}

let started;      // one browser for the file
let neverReady;   // why the page did not come up, so that the later tests do not wait for it again
after(async () => { await (await started?.catch(() => null))?.close(); });

/** The page, freshly opened in a window of 1440x900, after it has drawn. */
async function openPage() {
  started ??= launch({ limit: 900_000 }).then(async (browser) => {
    await browser.viewport(1440, 900);
    await browser.beforeScripts(`window.__visible = ${isVisible};`);
    return browser;
  });
  const browser = await started;
  if (neverReady) assert.fail(neverReady);
  await browser.open('about:blank');
  browser.errors.length = 0;
  await browser.open(PAGE);
  await browser.waitFor('document.body?.dataset.ready === "true"', { timeout: 20_000 }).catch(() => {
    neverReady = `no body[data-ready="true"] 20 s after ${PAGE} was opened; console: ${browser.errors.join(' | ') || 'no error'}`;
    assert.fail(neverReady);
  });
  return browser;
}

/** The page at an address of its own, a hash or a copy of its folder. */
async function openAt(browser, url) {
  await browser.open('about:blank');
  browser.errors.length = 0;
  await browser.open(url);
  await browser.waitFor('document.body?.dataset.ready === "true"', { timeout: 20_000 })
    .catch(() => assert.fail(`no body[data-ready="true"] 20 s after ${url} was opened; console: ${browser.errors.join(' | ') || 'no error'}`));
}

const inPage = (browser, run, ...args) => browser.evaluate(`(${run})(...${JSON.stringify(args)})`);

/** Runs check until it returns no complaint, for a page that updates a moment after an event. */
async function eventually(check, timeout = 15_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const wrong = await check();
    if (!wrong.length) return;
    if (Date.now() > until) assert.fail(wrong.slice(0, 12).join('\n'));
    await sleep(100);
  }
}

/** Sets a range or a number input and fires what a visitor's drag fires; returns the value it then holds. 'max' is its last. */
async function setRange(browser, selector, value) {
  const held = await inPage(browser, (selector, value) => {
    const input = document.querySelector(selector);
    if (!input) return null;
    input.value = value === 'max' ? input.max : String(value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return input.value;
  }, selector, value);
  assert.notEqual(held, null, `no ${selector} on the page`);
  return held;
}

/** Sets a checkbox to `on` by a click, as a visitor does. */
async function setCheck(browser, selector, on) {
  const held = await inPage(browser, (selector, on) => {
    const input = document.querySelector(selector);
    if (!input) return null;
    if (input.checked !== on) input.click();
    return input.checked;
  }, selector, on);
  assert.equal(held, on, `no checkbox ${selector}, or a click does not switch it`);
}

/** The selectors of the list that the page lacks. */
const lacking = (browser, selectors) => inPage(browser, (selectors) => selectors.filter((selector) => !document.querySelector(selector)), selectors);

/** The selectors of the list that the page holds, with their counts. */
const present = (browser, selectors) => inPage(browser, (selectors) => selectors.flatMap((selector) => {
  const count = document.querySelectorAll(selector).length;
  return count ? [`${selector}: ${count}`] : [];
}), selectors);

const near = (text, expected) => text !== null && text !== undefined && text !== ''
  && Math.abs(Number(text) - expected) <= 1e-9 * Math.max(1, Math.abs(expected));
const squash = (text) => String(text).replace(/\s+/g, ' ').trim().toLowerCase();

// ---- the first block: #slip ----

const readSlip = (browser) => inPage(browser, () => [...document.querySelectorAll('#slip [data-setup][data-field]')].map((el) => {
  const box = el.getBoundingClientRect();
  return { setup: el.dataset.setup, field: el.dataset.field, value: el.getAttribute('data-value'), text: el.innerText.replace(/\s+/g, ' ').trim(),
    visible: window.__visible(el), top: box.top, bottom: box.bottom, left: box.left, right: box.right };
}));

/** What of the twenty cells is missing, doubled or not what the rows of bills() give. */
function wrongSlip(cells, rows) {
  const wrong = [];
  for (const setup of SETUPS) {
    const row = rows[setup];
    for (const field of FIELDS) {
      const found = cells.filter((cell) => cell.setup === setup && cell.field === field);
      const where = `#slip [data-setup="${setup}"][data-field="${field}"]`;
      if (found.length !== 1) wrong.push(`${where}: ${found.length} elements, not 1`);
      else if (row.state === 'ok') {
        if (!near(found[0].value, row[field])) wrong.push(`${where}: data-value ${found[0].value}, bills() gives ${row[field]}`);
      } else {
        if (found[0].value !== null) wrong.push(`${where}: data-value ${found[0].value} on a row whose state is ${row.state}`);
        if (!row.why || !squash(found[0].text).includes(squash(row.why))) wrong.push(`${where}: "${found[0].text}" does not print the row's reason "${row.why}"`);
      }
    }
  }
  return wrong;
}

/** The data-state of the elements that stand for one column of #slip: named by data-setup, holding its cells alone, or lying over it. */
const columnStates = (browser, setup) => inPage(browser, (setup) => {
  const all = [...document.querySelectorAll('#slip [data-setup][data-field]')];
  const cells = all.filter((cell) => cell.dataset.setup === setup);
  const others = all.filter((cell) => cell.dataset.setup !== setup);
  if (!cells.length) return [];
  const mid = (el) => { const box = el.getBoundingClientRect(); return (box.left + box.right) / 2; };
  const x = mid(cells[0]);
  return [...document.querySelectorAll('#slip [data-state]')].filter((el) => {
    if (el.dataset.setup) return el.dataset.setup === setup;
    if (cells.some((cell) => el.contains(cell))) return !others.some((cell) => el.contains(cell));
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.left <= x && x <= box.right && !others.some((cell) => box.left <= mid(cell) && mid(cell) <= box.right);
  }).map((el) => el.dataset.state);
}, setup);

/** The columns with no figure that do not carry their row's state in data-state. */
async function wrongStates(browser, rows) {
  const wrong = [];
  for (const setup of SETUPS.filter((id) => rows[id].state !== 'ok')) {
    const states = await columnStates(browser, setup);
    if (!states.length || states.some((state) => state !== rows[setup].state)) wrong.push(`the column of ${setup} carries data-state [${states}], not "${rows[setup].state}"`);
  }
  return wrong;
}

/** The twenty cells of #slip by their selectors. */
const CELLS = SETUPS.flatMap((setup) => FIELDS.map((field) => `#slip [data-setup="${setup}"][data-field="${field}"]`));
/** What a handed log's figures are read from. */
const SIDES = ['#hero', '#rows [data-row]', 'details#r-log #r-bill [data-side]'];

const rowsAt = async (job = {}) => (await exported('bills'))({ work: 5, there: true, pay: 40, ...job }).setups;

/** The hours a cell's text says, or null when the text gives no number of hours. */
function hoursIn(text) {
  const clean = text.replace(/(\d),(?=\d{3})/g, '$1');
  if (/\b(days?|weeks?)\b/i.test(clean)) return null;
  const both = /(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\s*(\d+)\s*m/i.exec(clean);
  if (both) return Number(both[1]) + Number(both[2]) / 60;
  if (/\d\s*(m\b|min)/i.test(clean)) return null;   // a figure in minutes
  const number = /(\d+(?:\.\d+)?)\s*(k\b)?/i.exec(clean);
  return number ? Number(number[1]) * (number[2] ? 1000 : 1) : null;
}

/** The first number of a cell's text, "1,234" and "1.2k" read as 1234 and 1200; null with no number. */
function numberIn(text) {
  const number = /(\d+(?:\.\d+)?)\s*(k\b)?/i.exec(text.replace(/(\d),(?=\d{3})/g, '$1'));
  return number ? Number(number[1]) * (number[2] ? 1000 : 1) : null;
}

// ---- logs written by the test ----

/**
 * A main log with these contexts, a reply a minute with a typed message before every fifth and a compaction where the
 * context drops, written as Claude Code writes one, and the same session in the form replay-core reads. `calls` agent
 * calls of the type `type` stand on the first reply.
 */
function madeLog(t, { contexts, output = 500, model = 'claude-opus-5-6', type = null, calls = 0, pause = 0, id = '99999999-8888-7777-6666-555555555555' }) {
  const name = id;
  const folder = mkdtempSync(join(tmpdir(), 'site-spec-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const start = Date.parse('2026-02-03T08:00:00Z');
  let lines = 0, gap = 0;                                         // `pause` minutes with no line, before the middle reply
  const form = { start, end: start, model, compactions: [], agentCalls: [], humanMessages: [], calls: [] };
  const records = [];
  const push = (record) => {
    const at = start + lines++ * 60_000 + gap;
    records.push({ sessionId: name, timestamp: new Date(at).toISOString(), ...record });
    form.end = at;
    return at;
  };
  contexts.forEach((context, i) => {
    if (i === Math.floor(contexts.length / 2)) gap = pause * 60_000;
    if (i && context < contexts[i - 1]) {
      const cut = { trigger: 'auto', preTokens: contexts[i - 1], postTokens: 20_000 };
      form.compactions.push({ t: push({ type: 'system', subtype: 'compact_boundary', compactMetadata: cut }), before: cut.preTokens, after: cut.postTokens, trigger: cut.trigger });
    }
    if (i % 5 === 0) form.humanMessages.push({ t: push({ type: 'user', origin: { kind: 'human' }, message: { role: 'user', content: 'Go on' } }) });
    const read = i && context > contexts[i - 1] ? contexts[i - 1] : 0;
    const write = context - read - 5;
    const tools = i === 0 ? Array.from({ length: calls }, (_, k) => ({ type: 'tool_use', id: `use-${k}`, name: 'Agent', input: { subagent_type: type, description: 'a piece', prompt: 'a piece' } })) : [];
    const at = push({ type: 'assistant', message: {
      id: `m${i}`, model, role: 'assistant', content: tools.length ? tools : [{ type: 'text', text: 'ok' }], usage: {
        input_tokens: 5, cache_creation_input_tokens: write, cache_read_input_tokens: read, output_tokens: output,
        cache_creation: { ephemeral_5m_input_tokens: write, ephemeral_1h_input_tokens: 0 },
      } } });
    for (const tool of tools) form.agentCalls.push({ t: at, type, description: 'a piece', id: tool.id, agentId: null });
    form.calls.push({ t: at, model, context, fresh: 5, cacheWrite: write, cacheWrite1h: 0, cacheRead: read, output, tools: [] });
  });
  const path = join(folder, `${name}.jsonl`);
  writeFileSync(path, `${records.map((record) => JSON.stringify(record)).join('\n')}\n`);
  return { path, form, replies: contexts.length };
}

const cycles = (n, steps) => Array.from({ length: n }, () => steps).flat();
const UNDER = [30_000, 90_000, 150_000, 210_000, 245_000];     // one stretch between two compactions, under 250k
const OVER = [120_000, 240_000, 360_000, 480_000, 600_000];    // one that runs far past it

/** Under 250k, some 5M of content by contentOf() (some 2M to 3M of work), no agent call. */
const plainLog = (t, more = {}) => madeLog(t, { contexts: cycles(24, UNDER), ...more });

/** A session of 7 replies whose context passes 250k and compacts by itself, written as Claude Code writes a log. */
function longLog(t) {
  const name = '99999999-8888-7777-6666-555555555555';
  const folder = mkdtempSync(join(tmpdir(), 'site-spec-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  let clock = Date.parse('2026-02-03T08:00:00Z');
  const at = () => new Date(clock += 60_000).toISOString();
  const reply = (id, read, write, output) => ({
    type: 'assistant', timestamp: at(),
    message: { id, model: 'claude-opus-5-6', role: 'assistant', content: [{ type: 'text', text: 'ok' }], usage: {
      input_tokens: 5, cache_creation_input_tokens: write, cache_read_input_tokens: read, output_tokens: output,
      cache_creation: { ephemeral_5m_input_tokens: write, ephemeral_1h_input_tokens: 0 },
    } },
  });
  const records = [
    { type: 'user', timestamp: at(), origin: { kind: 'human' }, message: { role: 'user', content: 'Add a limit to the server' } },
    reply('m1', 0, 60000, 900), reply('m2', 60000, 70000, 800), reply('m3', 130000, 80000, 700),
    reply('m4', 210000, 90000, 600), reply('m5', 300000, 20000, 500),
    { type: 'system', subtype: 'compact_boundary', timestamp: at(), compactMetadata: { trigger: 'auto', preTokens: 320000, postTokens: 20000 } },
    reply('m6', 0, 30000, 400), reply('m7', 30000, 10000, 300),
  ];
  const path = join(folder, `${name}.jsonl`);
  writeFileSync(path, `${records.map((record) => JSON.stringify({ sessionId: name, ...record })).join('\n')}\n`);
  return path;
}

/**
 * The page of a copy of its folder with these sessions handed to it by sessions.js, as the command of page-names.md,
 * section 7, writes it: each {form, agents, name, day, bytes}, the largest first. `script` runs after them, before the
 * page's own scripts.
 */
async function handPage(t, browser, sessions, script = '') {
  const { bare } = await replayCore();
  const list = sessions.map(({ form, agents = [], name, ...given }, n) => ({ name: name ?? (n ? 'Your session' : 'Your largest session'),
    main: bare(form), agents: agents.map((one) => bare(one)), day: '2026-02-03', bytes: 1_000_000 - n,
    ...('day' in given ? { day: given.day } : {}), ...('bytes' in given ? { bytes: given.bytes } : {}) }));
  await openAt(browser, pageWith(t, list, script));
}

/** What the page says of the session the card shows. */
const shownSession = (browser) => inPage(browser, () => ({
  sample: document.querySelector('#log-name')?.getAttribute('data-sample') ?? null,
  name: document.querySelector('#log-name')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
  loading: document.body.hasAttribute('data-loading'),
  calls: document.querySelector('[data-total="calls"]')?.getAttribute('data-value') ?? null,
  error: document.querySelector('#log-error')?.textContent.trim() ?? null,
}));

/** Waits until the card shows a given session of `calls` replies. */
const showsLog = (browser, calls) => eventually(async () => {
  const seen = await shownSession(browser);
  return seen.sample === 'false' && !seen.loading && seen.calls === String(calls) ? []
    : [`the page does not show the log of ${calls} replies: ${JSON.stringify(seen)}`];
});

/** Hands a made log to the page, with the logs of its agents, and waits until the card shows it: its replies, not the sample. */
async function giveLog(t, browser, log) {
  await handPage(t, browser, [{ form: log.form, agents: log.agents }]);
  await showsLog(browser, log.replies);
}

// ---- the replay ----

const readReplay = (browser) => inPage(browser, () => {
  const replay = document.querySelector('#replay');
  const one = (el) => el && { value: el.getAttribute('data-value'), text: el.textContent.replace(/\s+/g, ' ').trim() };
  return {
    state: replay?.getAttribute('data-state') ?? null,
    side: replay?.getAttribute('data-side') ?? null,
    hero: one(document.querySelector('#hero')),
    kicker: one(document.querySelector('#kicker'))?.text ?? null,
    rows: [...document.querySelectorAll('#rows [data-row][data-col]')].map((el) => ({ row: el.dataset.row, col: el.dataset.col, ...one(el) })),
    bill: [...document.querySelectorAll('details#r-log #r-bill [data-side][data-field]')].map((el) => ({ side: el.dataset.side, field: el.dataset.field,
      value: el.getAttribute('data-value') })),
  };
});

/** The value of #r-bill's one cell of a side and a field; undefined when there is not one. */
const billCell = (seen, side, field) => {
  const found = seen.bill.filter((cell) => cell.side === side && cell.field === field);
  return found.length === 1 ? found[0].value : undefined;
};

/** The sums of dollars and the lengths of time a text of the card prints, as P writes them: "$1,234", "45 min", "1 h 56", "120 h". */
const moneyIn = (text) => [...String(text).matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)/g)].map((match) => Number(match[1].replace(/,/g, '')));
const minutesIn = (text) => [...String(text).matchAll(/(?<![\d.,])(\d[\d,]*)\s*h\b(?:\s*(\d{1,2})\b)?|(\d+)\s*min\b/g)]
  .map((match) => (match[3] !== undefined ? Number(match[3]) : 60 * Number(match[1].replace(/,/g, '')) + Number(match[2] ?? 0)));
const closeMoney = (printed, value) => Math.abs(printed - Math.abs(value)) <= (Number.isInteger(printed) ? 0.5 : 0.005) + 1e-9;
const closeMinutes = (printed, value) => Math.abs(printed - Math.abs(value)) <= (Math.abs(value) >= 5970 ? 30 : 0.5) + 1e-9;
const holdsMoney = (text, value) => moneyIn(text).some((printed) => closeMoney(printed, value));
const holdsMinutes = (text, value) => minutesIn(text).some((printed) => closeMinutes(printed, value));

/**
 * What the card shows of a session: compare() (page-names.md section 4) of the log on its own clock, the log held at 250k,
 * the function's two rows for the log's job, the pay and the side it ran on. `lists` {} is contentOf() without its two
 * lists; `figures: false` is for a session the calculation gives no saving.
 */
async function replayExpected(form, agents = [], { pay = 40, there: set, lists, figures = true } = {}) {
  const contentOf = await exported('contentOf'), workOf = await exported('workOf'), bills = await exported('bills');
  const core = await replayCore();
  const a = core.analyse(form, agents);
  const clock = core.workingMinutes(a, 15);
  const there = set ?? core.sittingsSpan(a) / clock >= 0.5;
  const side = core.ranWithSkill(a) ? 'skill' : 'noskill';
  // page-names.md, the rows of contentOf() and of its two lists: a session's start and what follows a compaction are no
  // content of the job, each taken off at most as large as the log holds it. `lists` {} is the call without the lists.
  const { starts, afters } = lists ?? { starts: a.startFresh, afters: a.afterFresh };
  // A list that is not there is left out of the call by its name: contentOf() refuses an argument it does not know.
  const content = contentOf({ fresh: a.totals.fresh, sessions: 1 + agents.length, compactions: a.compactionCount, ...(starts && { starts }), ...(afters && { afters }) });
  assert.notEqual(content, null, 'control: the session holds content for the function');
  const work = workOf(content, side, there);
  const rows = bills({ work, there, pay }).setups;
  const held = core.hold(a, 250_000);
  const out = core.compare({ log: { cost: a.totals.cost, sent: a.totals.sent, minutes: clock }, held, ran: rows[side],
    other: rows[side === 'skill' ? 'noskill' : 'skill'], pay, ranWith: side, unpriced: a.unpriced });
  if (figures) assert.equal(out.state, 'ok', 'control: the function has a figure at this session\'s job');
  return { a, out, side, there, work, rows, clock, cost: a.totals.cost, heldCost: held.cost, ran: out.ran, other: out.other, saved: out.saved };
}

/** What replayExpected() gives for the page's own sample. */
async function sampleExpected(options) {
  const session = (await sampleModule()).sampleSession();
  return replayExpected(session.main, Object.values(session.agents), options);
}

const ROWS = ['tokensUsd', 'time', 'humanLoad'], COLUMNS = ['without', 'with', 'saved'];

/** compare()'s figure for one cell of #rows, or null. With no saving, the column of the side the log ran on holds the log's own (P :262). */
function cellValue({ out, side }, row, col) {
  if (col === 'saved') return out.saved?.[row] ?? null;
  const own = (col === 'with') === (side === 'skill');
  return out[col === 'with' ? 'withThem' : 'without']?.[row] ?? (own ? out.ran?.[row] : null) ?? null;
}

/** What the nine cells of #rows lack of compare()'s figures: the full number in data-value, the figure printed, "–" with none. */
function wrongRows(seen, expected) {
  const wrong = [];
  for (const row of ROWS) {
    for (const col of COLUMNS) {
      const where = `#rows [data-row="${row}"][data-col="${col}"]`;
      const found = seen.rows.filter((cell) => cell.row === row && cell.col === col);
      if (found.length !== 1) { wrong.push(`${where}: ${found.length} elements, not 1`); continue; }
      const [{ value: held, text }] = found, value = cellValue(expected, row, col);
      if (value === null) {
        if (held !== null || text !== '–') wrong.push(`${where}: data-value ${held}, "${text}", where compare() gives no figure`);
        continue;
      }
      if (!near(held, value)) wrong.push(`${where}: data-value ${held}, compare() gives ${value}`);
      if (!(row === 'tokensUsd' ? holdsMoney : holdsMinutes)(text, value)) wrong.push(`${where}: prints "${text}" for ${value}`);
      if (col === 'saved' && !(value >= 0 ? /^[−-]/ : /^\+/).test(text)) wrong.push(`${where}: "${text}" for ${value}: P writes what comes off with "−", what is added with "+"`);
    }
  }
  return wrong;
}

/** #kicker by case (page-names.md section 3). */
const KICKERS = {
  did: 'The skill saved this session', could: 'The skill could save this session', more: 'By the calculation the skill costs this session more:',
  unpriced: 'A model of this session has no list price.', outside: 'This session is outside the jobs the page calculates.',
};

/** What #kicker and #hero lack: the saving on the bill, without a sign, or "–" and the reason. */
function wrongHero(seen, { out, side }) {
  const bill = out.saved?.bill ?? null;
  const kicker = bill === null ? KICKERS[out.state] : bill < 0 ? KICKERS.more : side === 'skill' ? KICKERS.did : KICKERS.could;
  if (!seen.hero) return ['no #hero'];
  const { value, text } = seen.hero;
  const wrong = seen.kicker === kicker ? [] : [`#kicker "${seen.kicker}", not "${kicker}"`];
  if (bill === null) {
    if (value !== null || text !== '–') wrong.push(`#hero: data-value ${value}, "${text}", where there is no saving on the bill`);
  } else {
    if (!near(value, bill)) wrong.push(`#hero: data-value ${value}, compare() saves ${bill} on the bill`);
    if (!/^\$/.test(text) || !holdsMoney(text, bill)) wrong.push(`#hero prints "${text}", not $${Math.abs(bill).toFixed(2)} without a sign`);
  }
  return wrong;
}

/** What of #replay, #kicker, #hero, #rows and #r-bill is not what replayExpected() gives. */
async function wrongReplay(browser, expected) {
  const seen = await readReplay(browser);
  const wrong = [];
  if (seen.state !== expected.out.state) wrong.push(`#replay data-state="${seen.state}", not "${expected.out.state}"`);
  if (seen.side !== expected.side) wrong.push(`#replay data-side="${seen.side}", not "${expected.side}"`);
  wrong.push(...wrongHero(seen, expected), ...wrongRows(seen, expected));
  for (const side of ['ran', 'other']) {
    for (const field of ['tokensUsd', 'time', 'humanLoad', 'rightAtCheckin', 'bill']) {
      const shown = billCell(seen, side, field), value = expected.out[side][field];
      if (!near(shown, value)) wrong.push(`#r-bill [data-side="${side}"][data-field="${field}"]: data-value ${shown}, expected ${value}`);
    }
  }
  return wrong;
}

/** Shows #how, hidden as the page opens, by a click on its link. */
async function openHow(browser) {
  assert.deepEqual(await lacking(browser, ['a.how', '#how']), [], 'the link "How this is counted" and its panel');
  const shown = () => inPage(browser, () => window.__visible(document.querySelector('#how')));
  if (!await shown()) await inPage(browser, () => document.querySelector('a.how').click());
  await eventually(async () => (await shown() ? [] : ['a click on a.how does not show #how']));
}

/** The counts of tokens a text prints: "61,000", "61k" and "0.061M" are each read as 61000. */
const countsIn = (text) => [...text.replace(/(\d),(?=\d{3})/g, '$1').matchAll(/(\d+(?:\.\d+)?)\s?(k|M)?\b/g)]
  .map((m) => Number(m[1]) * (m[2] === 'k' ? 1e3 : m[2] === 'M' ? 1e6 : 1));

/**
 * What #r-limit lacks of the row of page-names.md for the session `a`, by what hold() finds on it. Where it passes no
 * reply: the line stands with data-passed="0" and begins "The 250k limit saves nothing" ("saves nothing more" where the
 * mark lies over the limit), holds "$0" and no other sum, has no "where its count starts" and not the mark's number,
 * which stands in a folded part of the replay, and names a largest context as that where it gives one; with
 * data-state="ok" it says after its reason that the figures above are the five designs', and with another state it does
 * not. Where it passes
 * one or more, the line holds the limit's part in USD at list price in data-value, a saving above 0 and a cost under
 * it, and says the part in tokens.
 */
async function wrongLimit(browser, a) {
  const { hold } = await replayCore();
  const held = hold(a, 250_000);
  await openHow(browser);
  const line = await inPage(browser, () => {
    const el = document.querySelector('#r-limit');
    if (!el) return null;
    const all = [el, ...el.querySelectorAll('*')];
    const attribute = (name) => all.map((one) => one.getAttribute(name)).filter((value) => value !== null);
    const texts = [];
    for (const fold of document.querySelectorAll('#how details')) {
      for (const walk = document.createTreeWalker(fold, NodeFilter.SHOW_TEXT); walk.nextNode();) texts.push(walk.currentNode.textContent);
    }
    const state = document.querySelector('#replay')?.getAttribute('data-state') ?? null;
    return { state, visible: window.__visible(el), text: el.innerText.replace(/\s+/g, ' ').trim(), folded: texts.join(' '), passed: attribute('data-passed'), values: attribute('data-value') };
  });
  if (!line) return ['no #r-limit'];
  const wrong = line.visible ? [] : ['#r-limit is hidden'];
  if (held.passed === 0) {
    if (!line.passed.length || line.passed.some((value) => value !== '0')) wrong.push(`#r-limit data-passed [${line.passed}], not "0"`);
    if (line.values.some((value) => Number(value) !== 0)) wrong.push(`#r-limit holds a data-value [${line.values}] where hold() passes no reply`);
    const over = held.mark > 250_000;                        // the session compacted by itself near the limit
    const opening = `The 250k limit saves nothing${over ? ' more' : ''}`;
    if (!line.text.startsWith(opening)) wrong.push(`#r-limit does not begin "${opening}": "${line.text}"`);
    if (!over && line.text.startsWith('The 250k limit saves nothing more')) wrong.push(`#r-limit says "nothing more" where the mark is the limit: "${line.text}"`);
    if (!/\$0(?:\.00)?(?!\d|\.\d)/.test(line.text)) wrong.push(`#r-limit does not hold "$0": "${line.text}"`);
    if ([...line.text.matchAll(/\$\s?(\d+(?:[.,]\d+)*)/g)].some((sum) => Number(sum[1].replace(/,/g, '')) !== 0)) wrong.push(`#r-limit prints a sum other than $0 where hold() passes no reply: "${line.text}"`);
    if (/where its count starts/i.test(line.text)) wrong.push(`#r-limit still says "where its count starts": "${line.text}"`);
    const isMark = (count) => Math.abs(count - held.mark) <= 500;
    if (over && countsIn(line.text).some(isMark)) wrong.push(`#r-limit holds the mark's number, ${held.mark}: "${line.text}"`);
    if (over && !countsIn(line.folded).some(isMark)) wrong.push(`no folded part of the replay holds the mark, ${held.mark}`);
    const theirs = line.text.search(/figures above are the five designs/i);       // said where the counts above are a saving
    if (line.state === 'ok') {
      if (theirs < 0 || theirs < Math.max(line.text.indexOf('$0'), line.text.search(/largest context/i))) wrong.push(`#r-limit does not say after its reason that the figures above are the five designs': "${line.text}"`);
    } else if (theirs >= 0) wrong.push(`#r-limit calls the figures above the five designs' with data-state="${line.state}", where they are the log's own: "${line.text}"`);
    const givesTop = countsIn(line.text).some((count) => Math.abs(count - 250_000) > 500 && Math.abs(count - a.totals.top) <= 0.01 * a.totals.top);
    if (givesTop && !/largest context/i.test(line.text)) wrong.push(`#r-limit gives ${a.totals.top} and does not call it the largest context: "${line.text}"`);
  } else {
    if (line.passed.includes('0')) wrong.push(`#r-limit data-passed="0" where hold() passes ${held.passed}`);
    const usd = a.totals.cost - held.cost;
    if (!line.values.length || line.values.some((value) => !near(value, usd))) wrong.push(`#r-limit data-value [${line.values}], the limit's part is ${usd} USD`);
    const tokens = Math.abs(a.totals.sent - held.sent);   // rounded for the eye: to 5%, or to a tenth of a million
    if (!countsIn(line.text).some((count) => Math.abs(count - tokens) <= Math.max(50_000, 0.05 * tokens))) wrong.push(`#r-limit does not say the limit's part in tokens, ${tokens}: "${line.text}"`);
  }
  return wrong;
}

/** The sample as analyse() reads it. */
async function sampleRead() {
  const { analyse } = await replayCore();
  const session = (await sampleModule()).sampleSession();
  return analyse(session.main, Object.values(session.agents));
}

/** The page with a made log handed to it, after the page's own count of its cost matched the test's. */
async function openWith(t, log) {
  const browser = await openPage();
  await giveLog(t, browser, log);
  const cost = await inPage(browser, () => document.querySelector('[data-total="cost"]')?.getAttribute('data-value') ?? null);
  const { analyse } = await replayCore();
  const wanted = analyse(log.form).totals.cost;
  assert.ok(near(cost, wanted), `control: [data-total="cost"] ${cost}, analyse() of the same session gives ${wanted}`);
  return browser;
}

// ---- R1, R2 ----

test('R1: no element of the page links to run/, and the page\'s folder holds no run/', { skip: SKIP }, async () => {
  const browser = await openPage();
  const links = await inPage(browser, () => {
    const folder = new URL('.', location.href).pathname;
    const found = [];
    for (const el of document.querySelectorAll('*')) {
      for (const name of ['href', 'xlink:href', 'src', 'action', 'formaction', 'data']) {
        const value = el.getAttribute(name);
        if (value === null) continue;
        let url;
        try { url = new URL(value, location.href); } catch { continue; }
        const beside = url.protocol === location.protocol && url.pathname.startsWith(folder) && /^run(\/|$)/.test(url.pathname.slice(folder.length));
        if (beside || /affordable-agent-swarm\/run(\/|$)/.test(url.pathname)) found.push(`<${el.tagName.toLowerCase()} ${name}="${value}">`);
      }
    }
    return found;
  });
  assert.deepEqual([...links, ...(existsSync(join(SITE, 'run')) ? ['the folder run/ is there'] : [])], [], 'the second page, or a link to it, is there');
});

test('R2: the page is section#bill, then section#log with the replay, and no section stands under section#log', { skip: SKIP }, async () => {
  const browser = await openPage();
  const seen = await inPage(browser, () => {
    const log = document.querySelector('section#log');
    return {
      main: [...document.querySelectorAll('main > section')].map((section) => section.id),
      under: [...document.querySelectorAll('section')].filter((section) => log && !log.contains(section)
        && log.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).map((section) => section.id || section.className),
      lacks: ['#h-log', '#way-line', '#log-name[data-sample]', '#pick', '#sessions', '#log-error', '#replay']
        .filter((selector) => !log?.querySelector(selector)),
    };
  });
  assert.deepEqual(seen, { main: ['bill', 'log'], under: [], lacks: [] });
});

test('page-names 2: at 1440x900 #pay lies in the first 900 px of the page', { skip: SKIP }, async () => {
  const browser = await openPage();
  const bottom = await inPage(browser, () => {
    const el = document.querySelector('#pay');
    return window.__visible(el) ? el.getBoundingClientRect().bottom + scrollY : null;
  });
  assert.notEqual(bottom, null, '#pay is not visible');
  assert.ok(bottom <= 900, `#pay ends at ${bottom} px, past 900`);
});

test('page-names 2: #questions holds [data-question] in the first block, and #whys is folded there', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#bill #questions [data-question]', '#bill #whys']), [], 'not in the first block');
  const folded = await inPage(browser, () => {
    const el = document.querySelector('#whys');
    const details = el.closest('details') ?? el.querySelector('details');
    if (details) return !details.open;
    return Boolean(el.querySelector('[aria-expanded="false"]') ?? document.querySelector('[aria-controls="whys"][aria-expanded="false"]'));
  });
  assert.equal(folded, true, '#whys is not folded');
});

// ---- R3, R7: the bill ----

test('R7 (bar B7): the block opens at pay 40 and a job of 5M with him there: #pay, #work and #there', { skip: SKIP }, async () => {
  const browser = await openPage();
  const seen = await inPage(browser, () => ['#pay', '#work', '#there'].map((selector) => {
    const input = document.querySelector(selector);
    if (!input || !input.closest('section#bill')) return null;
    return input.type === 'checkbox' ? { type: input.type, checked: input.checked } : { type: input.type, min: input.min, max: input.max, value: input.value };
  }));
  assert.deepEqual(seen, [
    { type: 'range', min: '10', max: '200', value: '40' },
    { type: 'number', min: '0.2', max: '50', value: '5' },
    { type: 'checkbox', checked: true },
  ]);
  assert.equal(await inPage(browser, () => document.querySelector('#work').step), '0.1', '#work step');
  assert.deepEqual(await present(browser, ['#size', '#mix-a', '#mix-b']), [], 'controls that are gone');
});

test('R7 (bar B7): at pay 40 and the 5M job the cells of #slip hold in data-value what bills() gives', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, CELLS), [], 'no cell of the bill');
  const rows = await rowsAt();
  assert.deepEqual(wrongSlip(await readSlip(browser), rows), []);
  assert.deepEqual(await wrongStates(browser, rows), []);
});

test('R3, R8: #slip has a column for each of no skill, light, heavy and this skill, in that order, and a row for each of the five figures', { skip: SKIP }, async () => {
  const browser = await openPage();
  const cells = await readSlip(browser);
  assert.equal(cells.length, 20, 'the number of cells');
  const of = (setup, field) => cells.filter((cell) => cell.setup === setup && cell.field === field);
  for (const setup of SETUPS) for (const field of FIELDS) assert.equal(of(setup, field).length, 1, `${setup} ${field}`);
  const mid = (cell, a, b) => (cell[a] + cell[b]) / 2;
  for (const field of FIELDS) {
    const row = SETUPS.map((setup) => of(setup, field)[0]);
    row.slice(1).forEach((cell, i) => {
      assert.ok(mid(cell, 'left', 'right') > row[i].right, `${field}: the column of ${cell.setup} does not stand right of ${row[i].setup}`);
      assert.ok(Math.min(cell.bottom, row[i].bottom) > Math.max(cell.top, row[i].top), `${field}: ${cell.setup} and ${row[i].setup} are not in one row`);
    });
  }
  for (const setup of SETUPS) {
    const column = cells.filter((cell) => cell.setup === setup);
    assert.equal(new Set(column.map((cell) => Math.round(cell.top))).size, 5, `${setup}: the five figures are not in five rows`);
  }
  const words = squash(await inPage(browser, () => document.querySelector('#bill').innerText));
  assert.deepEqual(['no skill', 'light skill', 'heavy skill', 'this skill', 'right at a check-in'].filter((name) => !words.includes(name)), [], 'column names and the label of rightAtCheckin that #bill does not say');
});

test('R3: each figure of an ok column is visible, rounded from its data-value, with the job\'s time and his time in hours', { skip: SKIP }, async () => {
  const browser = await openPage();
  const cells = await readSlip(browser);
  assert.equal(cells.length, 20, 'the number of cells');
  assert.deepEqual(cells.filter((cell) => !cell.visible).map((cell) => `${cell.setup} ${cell.field}`), [], 'cells that are not visible');
  const valued = cells.filter((cell) => cell.value !== null);
  assert.ok(valued.some((cell) => cell.setup === 'noskill') && valued.some((cell) => cell.setup === 'skill'), 'control: no skill and this skill have figures');
  const wrong = [];
  for (const cell of valued) {
    const value = Number(cell.value);
    const time = cell.field === 'time' || cell.field === 'humanLoad';
    const share = cell.field === 'rightAtCheckin';
    const said = time ? hoursIn(cell.text) : numberIn(cell.text);
    const wanted = time ? value / 60 : share ? value * 100 : value;
    const off = time ? Math.max(0.5, 0.05 * wanted) : share ? 1 : Math.max(1, 0.02 * wanted);
    if (said === null || Math.abs(said - wanted) > off) wrong.push(`${cell.setup} ${cell.field}: the text is "${cell.text}", the figure is ${wanted.toFixed(2)}${time ? ' hours' : share ? ' percent' : ' USD'}`);
  }
  assert.deepEqual(wrong, []);
});

test('R7: the cells follow #pay, #work and #there', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#pay', '#work', '#there', '#slip [data-setup][data-field]']), []);
  const atOpening = await rowsAt(), dearer = await rowsAt({ pay: 100 });
  const bigger = await rowsAt({ pay: 100, work: 16 }), away = await rowsAt({ pay: 100, work: 16, there: false });
  assert.notEqual(dearer.noskill.bill, atOpening.noskill.bill, 'control: the pay moves the bill');
  assert.notEqual(bigger.noskill.bill, dearer.noskill.bill, 'control: the job moves the bill');
  assert.notEqual(away.noskill.bill, bigger.noskill.bill, 'control: his being there moves the bill');
  await setRange(browser, '#pay', 100);
  await eventually(async () => wrongSlip(await readSlip(browser), dearer));
  await setRange(browser, '#work', 16);
  await eventually(async () => wrongSlip(await readSlip(browser), bigger));
  await setCheck(browser, '#there', false);
  await eventually(async () => wrongSlip(await readSlip(browser), away));
});

test('R3, R7: a job the function has no figure for leaves the cells with no data-value, the row\'s reason and data-state on each column', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#work', '#slip [data-setup][data-field]']), []);
  const rows = await rowsAt({ work: 0.1 });
  assert.deepEqual(SETUPS.map((setup) => rows[setup].state).filter((state) => state === 'ok'), [], 'control: no row is ok at 0.1M');
  await setRange(browser, '#work', 0.1);
  await eventually(async () => [...wrongSlip(await readSlip(browser), rows), ...await wrongStates(browser, rows)]);
});

test('R7: the bill\'s cells are the largest figures of the first block', { skip: SKIP }, async () => {
  const browser = await openPage();
  const sizes = await inPage(browser, () => {
    const found = { bill: [], cells: [], other: [] };
    const block = document.querySelector('section#bill');
    if (!block) return found;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!/\d/.test(node.data) || el instanceof SVGElement || el.closest('option, script, style') || !window.__visible(el)) continue;
      const cell = el.closest('#slip [data-setup][data-field]');
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (cell?.dataset.field === 'bill') { if (cell.hasAttribute('data-value')) found.bill.push({ size, setup: cell.dataset.setup }); }
      else found[cell ? 'cells' : 'other'].push({ size, text: node.data.trim().slice(0, 60) });
    }
    return found;
  });
  assert.ok(sizes.bill.length >= 2, `the bill's cells with a figure: ${sizes.bill.length}`);
  const least = Math.min(...sizes.bill.map((found) => found.size));
  assert.deepEqual(sizes.cells.filter((found) => found.size >= least), [], `figures of other rows as large as the bill (${least} px)`);
  assert.deepEqual(sizes.other.filter((found) => found.size > least), [], `figures of the block larger than the bill (${least} px)`);
});

test('R7, page-names 2: the block has no verdict, no pair and no lead, no panel beside the table and no sentence with npx, and outside #slip it shows no sum of money but the pay\'s', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#slip', '#designs input[data-design]']), [], 'control: the block is there');
  assert.deepEqual(await present(browser, ['#bill .lead', '#verdict', '#verdict-more', '#pair', '.pairkey', '#bill .says']), [], 'on the page');
  const words = await wordsInView(browser);
  assert.deepEqual(words.filter((group) => !group.inSlip && /\$/.test(group.text)).map((group) => group.text), ['$40 an hour'], 'the sums of money in view outside #slip');
  assert.doesNotMatch(await inPage(browser, () => document.querySelector('section#bill').textContent), /\bnpx\b/i);
});

// ---- R4: the designs ----

test('R4, page-names 2: the five switches stand in the left column, under the job, one under another in the order of the designs, all on, each labelled by its number and name and no more, under the legend; #links and #loss are with them', { skip: SKIP }, async () => {
  const { DESIGNS } = await calc();
  const browser = await openPage();
  const seen = await inPage(browser, () => {
    const box = (selector) => { const el = document.querySelector(selector); if (!el) return null; const { top, bottom, left, right } = el.getBoundingClientRect(); return { top, bottom, left, right }; };
    const inputs = [...document.querySelectorAll('section#bill #designs input[data-design]')];
    const words = (el) => el.innerText.replace(/\s+/g, ' ').trim();
    return {
      switches: inputs.map((el) => {
        const { top, bottom, left, right } = el.getBoundingClientRect();
        return { id: el.dataset.design, type: el.type, checked: el.checked, label: [...el.labels].map(words).join(' '), top, bottom, left, right };
      }),
      legends: [...new Set(inputs.map((el) => { const legend = el.closest('fieldset')?.querySelector(':scope > legend'); return legend ? words(legend) : null; }))],
      there: box('#there'), slip: box('#slip'), links: box('section#bill #links'), loss: box('section#bill #loss'),
    };
  });
  assert.deepEqual(seen.switches.map(({ id, type, checked }) => ({ id, type, checked })), DESIGN_IDS.map((id) => ({ id, type: 'checkbox', checked: true })), 'the switches of #designs');
  assert.deepEqual(seen.switches.map((one) => one.label), DESIGNS.map((design) => `${design.number}. ${design.name}`), 'the labels of the switches');
  assert.deepEqual(seen.legends, ['The five designs of agent-swarm. Take one out.'], 'the legend over the switches');
  assert.deepEqual(['there', 'slip', 'links', 'loss'].filter((name) => !seen[name]), [], 'not there');
  seen.switches.forEach((one, i) => {
    const before = i ? seen.switches[i - 1].bottom : seen.there.bottom;
    assert.ok(one.top >= before - 1, `switch ${i + 1} starts at ${one.top}, above the end of what stands before it (${before})`);
    assert.ok(Math.abs(one.left - seen.switches[0].left) <= 2, `switch ${i + 1} does not stand under switch 1`);
    assert.ok(one.right <= seen.slip.left, `switch ${i + 1} is not left of #slip`);
  });
  assert.ok(seen.links.left >= Math.max(...seen.switches.map((one) => one.right)) && seen.links.right <= seen.slip.left, `#links is not at the right of the switches' column: ${JSON.stringify(seen.links)}`);
  assert.ok(seen.loss.right <= seen.slip.left, '#loss is not in the column of the switches');
});

for (const [i, id] of DESIGN_IDS.entries()) {
  test(`R4 (bar B7): design ${i + 1} (${id}) off moves this skill's cells to what bills() gives, and on again moves them back`, { skip: SKIP }, async () => {
    const browser = await openPage();
    assert.deepEqual(await lacking(browser, [`#designs input[data-design="${id}"]`, '#slip [data-setup][data-field]']), []);
    const on = await rowsAt(), off = await rowsAt({ designs: { ...ALL_ON, [id]: false } });
    assert.ok(FIELDS.some((field) => off.skill[field] !== on.skill[field]), `control: design ${i + 1} off moves a figure of the function`);
    await setCheck(browser, `#designs input[data-design="${id}"]`, false);
    await eventually(async () => wrongSlip(await readSlip(browser), off));
    await setCheck(browser, `#designs input[data-design="${id}"]`, true);
    await eventually(async () => wrongSlip(await readSlip(browser), on));
  });
}

test('R4, R7, page-names 2: #loss says with the five on that they are set together, and with designs out what that costs this skill: data-value its bill less the bill with the five on, then the sum and his time in words, more, less or the same', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#loss', '#designs input[data-design]', '#pay', '#work']), []);
  await eventually(async () => { const said = await shownText(browser, '#loss'); return said === LOSS_ON ? [] : [`with the five on #loss says "${said}"`]; });
  // [designs out, the job in M, pay]: at the opening job, and at 0.2M where the function gives each other sign
  const cases = [[[5], 5, 40], [[1], 5, 40], [[1, 3, 4], 5, 40], [[1], 0.2, 10], [[4], 0.2, 10], [[3], 0.2, 10], [[1], 0.2, 44], [[4], 0.2, 12]];
  const costs = [];
  for (const [out, work, pay] of cases) {
    const designs = { ...ALL_ON, ...Object.fromEntries(out.map((number) => [DESIGN_IDS[number - 1], false])) };
    const on = (await rowsAt({ work, pay })).skill, off = (await rowsAt({ work, pay, designs })).skill;
    costs.push({ out, work, pay, bill: off.bill - on.bill, you: off.humanLoad - on.humanLoad });
  }
  const signs = (field, same) => [...new Set(costs.map((cost) => (Math.abs(cost[field]) < same ? 'same' : cost[field] > 0 ? 'more' : 'less')))].sort();
  assert.deepEqual([signs('bill', 0.005), signs('you', 0.5)], [['less', 'more', 'same'], ['less', 'more', 'same']], 'control: the cases give each sign of the bill and of his time');
  for (const cost of costs) {
    await setRange(browser, '#pay', cost.pay);
    await setRange(browser, '#work', cost.work);
    for (const [i, id] of DESIGN_IDS.entries()) await setCheck(browser, `#designs input[data-design="${id}"]`, !cost.out.includes(i + 1));
    await eventually(async () => wrongLoss(await inPage(browser, () => {
      const el = document.querySelector('#loss');
      return { value: el.getAttribute('data-value'), text: el.innerText.replace(/\s+/g, ' ').trim() };
    }), cost));
  }
  const none = (await rowsAt({ work: 0.1, designs: { ...ALL_ON, planFiles: false } })).skill;
  assert.notEqual(none.state, 'ok', 'control: no figure at 0.1M');
  for (const [i, id] of DESIGN_IDS.entries()) await setCheck(browser, `#designs input[data-design="${id}"]`, i !== 4);
  await setRange(browser, '#work', 0.1);
  await eventually(async () => { const said = await shownText(browser, '#loss'); return squash(said) === squash(none.why) ? [] : [`at a job with no figure #loss says "${said}", the row's reason is "${none.why}"`]; });
});

test('R4, page-names 2: [data-plain], [data-result], #setups and #slip-with are not on the page', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#designs input[data-design]']), [], 'control: #designs holds its switches');
  assert.deepEqual(await present(browser, ['[data-plain]', '[data-result]', '#setups', '#slip-with']), [], 'on the page');
});

test('page-names 1: DESIGNS is the five designs { id, number, name, figure } in order', async () => {
  const { DESIGNS } = await calc();
  assert.deepEqual(DESIGNS.map((design) => [design.id, design.number]), DESIGN_IDS.map((id, i) => [id, i + 1]));
  for (const design of DESIGNS) assert.deepEqual(['name', 'figure'].filter((key) => typeof design[key] !== 'string' || !design[key]), [], `${design.id} lacks`);
});

test('page-names 1: DESIGNS[i].figure is the README\'s result line', async () => {
  const lines = readFileSync(join(ROOT, 'README.md'), 'utf8').split(/\r?\n/);
  const results = lines.flatMap((line, i) => /^\*\*[1-5]\. /.test(line) ? [lines.slice(i + 1).find((next) => next.trim()).replaceAll('**', '').trim()] : []);
  assert.equal(results.length, 5, 'the README has five designs');
  const { DESIGNS } = await calc();
  assert.deepEqual(DESIGNS.map((design) => design.figure), results);
});

test('page-names 1: calc-core.mjs exports no computeDesigns, DESIGN_SIZE or JOB_CONTENT', async () => {
  const module = await calc();
  assert.deepEqual(['computeDesigns', 'DESIGN_SIZE', 'JOB_CONTENT'].filter((name) => name in module), []);
});

test('page-names 1 (calc-design.md 4.1): calc-core.mjs exports the names of the function and those that stay', async () => {
  const module = await calc();
  const names = ['bill', 'bills', 'termOf', 'workOf', 'keyOf', 'designsOf', 'cell', 'unsourced', 'refuse', 'rule', 'R_JOBS', 'RANGE',
    'ONE_SESSION_SIZES', 'DESIGN_IDS', 'SETUP_IDS', 'COLUMNS', 'PICKS', 'RFIG', 'F_PLAN', 'hourOf', 'questionsOf', 'REDONE', 'modelPrice',
    'QUESTIONS', 'DESIGNS', 'GUESS', 'DATA', 'A_MIN', 'SETUP_NAMES'];
  assert.deepEqual(names.filter((name) => !(name in module)), [], 'exports that are not there');
});

// ---- R16: the words around the figures ----

test('R16: the title, the description, the link\'s preview and #h-bill are there and say neither "Context is the price" nor "done two ways", and the block has no lead', { skip: SKIP }, async () => {
  const browser = await openPage();
  const words = await inPage(browser, () => {
    const meta = (selector) => document.querySelector(selector)?.getAttribute('content') ?? '';
    return [
      ['title', document.title],
      ['meta description', meta('meta[name="description"]')],
      ['og:title', meta('meta[property="og:title"]')],
      ['og:description', meta('meta[property="og:description"]')],
      ['og:image:alt', meta('meta[property="og:image:alt"]')],
      ['#h-bill', document.querySelector('#h-bill')?.textContent ?? ''],
    ];
  });
  assert.deepEqual(words.filter(([, text]) => !text.trim()).map(([where]) => where), [], 'not there, or empty');
  assert.deepEqual(words.filter(([, text]) => /context is the price|done two ways/.test(squash(text))), [], 'the old words');
  assert.deepEqual(await present(browser, ['#bill .lead']), [], 'the lead of the block');
});

// ---- R9, page-names 3: the replay's card ----

const WAY = 'Your own sessions: install the plugin, then type /agent-swarm:replay in Claude Code.';
const INSTALL = 'https://github.com/albert0703/affordable-agent-swarm#install';
/** What #way-line says, links and holds, and whether it is in view. */
const wayLine = (browser) => inPage(browser, () => {
  const line = document.querySelector('#way-line');
  return line && { text: line.innerText.replace(/\s+/g, ' ').trim(), links: [...line.querySelectorAll('a')].map((a) => [a.textContent.trim(), a.getAttribute('href')]),
    code: [...line.querySelectorAll('code')].map((el) => el.textContent.trim()), controls: document.querySelectorAll('#way-line button, #way-line input, #way-line select, button#way-line').length,
    shown: window.__visible(line) };
});

test('page-names 3: h2#h-log asks in two lines with no lead, and #way-line is the one way to one\'s own sessions, a line and no control, with the plugin\'s link and the command in code, the same at 1440 and at 390 wide', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['section#log h2#h-log', 'section#log #way-line']), []);
  const seen = await inPage(browser, () => {
    const heading = document.querySelector('#h-log');
    const range = document.createRange();
    range.selectNodeContents(heading);
    return {
      heading: heading.innerText.replace(/\s+/g, ' ').trim().toLowerCase(),        // P's style sets its letters in capitals
      lines: new Set([...range.getClientRects()].filter((box) => box.width > 1).map((box) => Math.round(box.top))).size,
      lead: document.querySelectorAll('#log .lead').length,
      error: document.querySelector('#log-error')?.getAttribute('role') ?? null,
    };
  });
  assert.deepEqual(seen, { heading: 'how much can you save if you use this skill?', lines: 2, lead: 0, error: 'alert' });
  const wanted = { text: WAY, links: [['install the plugin', INSTALL]], code: ['/agent-swarm:replay'], controls: 0, shown: true };
  assert.deepEqual(await wayLine(browser), wanted, 'at 1440 wide');
  try {
    await browser.viewport(390, 844);
    await openPage();
    assert.deepEqual(await wayLine(browser), wanted, 'at 390 wide');
  } finally {
    await browser.viewport(1440, 900);
  }
});

test('page-names 3 #way-line: hidden with sessions handed to the page', { skip: SKIP }, async (t) => {
  const log = madeLog(t, { contexts: cycles(4, UNDER) });
  const browser = await openPage();
  assert.equal((await wayLine(browser))?.shown, true, 'control: #way-line is in view as the page opens with no session handed');
  await giveLog(t, browser, log);
  assert.equal((await wayLine(browser))?.shown ?? false, false, '#way-line with a session handed');
});

test('page-names 3, not on the page since piece 12.67: no #open, no #folder, no #drop, no input for a file and no #sum-go', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#way-line', '#all', '#log-error']), [], 'control: the card is there');
  assert.deepEqual(await present(browser, ['#open', '#folder', '#drop', 'input[type="file"]', '#sum-go']), [], 'on the page');
});

test('page-names 3: the card holds its parts in P\'s order, the two figures side by side and the rows beside the graph at 1440 wide, at 390 the second figure under the first and the rows over the graph with nothing wider than the screen', { skip: SKIP }, async (t) => {
  const sessions = fourSessions(t);
  const PARTS = ['#log-name', '#kicker', '#hero', '#all', '#graph', '#plot', '#rows', 'a.how', '#play', '#playhead', '#readout', '#key'];
  const browser = await openPage();
  const read = () => inPage(browser, (parts) => {
    const replay = document.querySelector('#replay');
    const found = parts.map((selector) => replay?.querySelector(selector) ?? null);
    const disordered = [];
    found.forEach((el, i) => { const next = found[i + 1]; if (el && next && !el.contains(next) && !(el.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING)) disordered.push(`${parts[i + 1]} stands before ${parts[i]}`); });
    const box = (selector) => { const b = document.querySelector(selector)?.getBoundingClientRect(); return b && { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
    return { lacks: parts.filter((_, i) => !found[i]), disordered, hero: box('#hero'), all: box('#all'), graph: box('#graph'), rows: box('#rows'), wide: document.documentElement.scrollWidth };
  }, PARTS);
  try {
    await giveSessions(t, browser, sessions);   // #all is hidden until sessions are handed
    const wide = await read();
    assert.deepEqual([wide.lacks, wide.disordered], [[], []], 'the parts inside #replay and their order');
    assert.ok(wide.hero.right <= wide.all.left + 1 && wide.all.top < wide.hero.bottom, `1440: #all is not at the right of #hero: ${JSON.stringify([wide.hero, wide.all])}`);
    assert.ok(wide.graph.right <= wide.rows.left + 1 && wide.rows.top < wide.graph.bottom, `1440: #rows is not beside the graph: ${JSON.stringify([wide.graph, wide.rows])}`);
    await browser.viewport(390, 844);
    await openPage();
    await giveSessions(t, browser, sessions);
    const narrow = await read();
    assert.ok(narrow.hero.bottom <= narrow.all.top + 1, `390: #all is not under #hero: ${JSON.stringify([narrow.hero, narrow.all])}`);
    assert.ok(narrow.rows.bottom <= narrow.graph.top + 1, `390: #rows is not over the graph, as P has it: ${JSON.stringify([narrow.graph, narrow.rows])}`);
    assert.ok(narrow.wide <= 390, `390: the page is ${narrow.wide} px wide`);
  } finally {
    await browser.viewport(1440, 900);
  }
});

test('page-names 3, "Inside #how": the link a.how, hidden #how and a second click; #how moves into view, stands under the play row and holds #r-how, #r-limit, #r-etc and details#r-log in their order', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#replay a.how', '#how']), []);
  const read = () => inPage(browser, () => {
    const link = document.querySelector('a.how'), how = document.querySelector('#how');
    return { words: link.textContent.trim(), controls: link.getAttribute('aria-controls'), expanded: link.getAttribute('aria-expanded'), shown: window.__visible(how),
      inView: how.innerText.trim() !== '' && window.__visible(how), top: how.getBoundingClientRect().top, under: how.getBoundingClientRect().top - document.querySelector('#playhead').getBoundingClientRect().bottom, height: innerHeight };
  });
  const closed = await read();
  assert.deepEqual([closed.words, closed.controls, closed.expanded, closed.shown], ['How this is counted', 'how', 'false', false], 'as the page opens');
  const click = () => inPage(browser, () => { document.querySelector('a.how').scrollIntoView({ block: 'end', behavior: 'instant' }); document.querySelector('a.how').click(); });
  await click();
  await eventually(async () => {
    const open = await read();
    const wrong = open.shown && open.expanded === 'true' ? [] : [`after a click: #how shown ${open.shown}, aria-expanded ${open.expanded}`];
    if (open.shown && !(open.top > -5 && open.top < open.height - 100)) wrong.push(`the click did not move to #how: its top is at ${open.top} of ${open.height} px`);
    if (open.shown && open.under < -1) wrong.push(`#how does not stand under the play row: ${open.under} px`);
    return wrong;
  });
  const inside = await inPage(browser, () => {
    const how = document.querySelector('#how');
    const order = ['#r-how', '#r-limit', '#r-etc', 'details#r-log'].map((selector) => how.querySelector(selector));
    return {
      lacks: ['#r-how #r-how-text', '#r-how #r-there', '#r-how #r-how-link', '#r-limit', '#r-etc', 'details#r-log #r-bill', 'details#r-log #totals', 'details#r-log #r-log-note'].filter((selector) => !how.querySelector(selector)),
      ordered: order.every((el, i) => el && (!i || order[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)),
      folded: how.querySelector('details#r-log')?.open ?? null,
      there: window.__visible(document.querySelector('#r-there')),
    };
  });
  assert.deepEqual(inside, { lacks: [], ordered: true, folded: false, there: false }, 'on the sample; #r-there is for a given log');
  await click();
  await eventually(async () => {
    const again = await read();
    return !again.shown && again.expanded === 'false' ? [] : [`after a second click: #how shown ${again.shown}, aria-expanded ${again.expanded}`];
  });
});

test('page-names 3 #kicker, #hero: on the sample, which ran with the skill, the card says so and holds saved.bill of compare()', { skip: SKIP }, async () => {
  const browser = await openPage();
  const expected = await sampleExpected();
  assert.equal(expected.side, 'skill', 'control: the sample ran with this skill');
  const seen = await readReplay(browser);
  assert.deepEqual([seen.state, seen.side, ...wrongHero(seen, expected)], ['ok', 'skill']);
});

test('page-names 3 #rows: the head "This session", "Without", "With", "Saved", the rows "Tokens", "The job\'s time", "Your time", and each cell compare()\'s figure in data-value and in print', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['table#rows, #rows']), []);
  const words = await inPage(browser, () => {
    const text = (el) => el.textContent.replace(/\s+/g, ' ').trim().replaceAll('’', "'");
    return [...document.querySelectorAll('#rows tr')].map((row) => (row.querySelector('[data-col]') ? [text(row.cells[0])] : [...row.cells].map(text)));
  });
  assert.deepEqual(words, [['This session', 'Without', 'With', 'Saved'], ['Tokens'], ['The job\'s time'], ['Your time']]);
  assert.deepEqual(wrongRows(await readReplay(browser), await sampleExpected()), []);
});

test('R9, page-names 3: #r-bill holds the two sides and #totals the nine counts, each with data-value', { skip: SKIP }, async () => {
  const browser = await openPage();
  const { bill } = await readReplay(browser);
  const wrong = [];
  for (const side of ['ran', 'other']) {
    for (const field of ['tokensUsd', 'sent', 'time', 'humanLoad', 'rightAtCheckin', 'bill']) {
      const found = bill.filter((cell) => cell.side === side && cell.field === field);
      if (found.length !== 1) wrong.push(`#r-bill ${side} ${field}: ${found.length} elements, not 1`);
      else if (field !== 'sent' && !Number.isFinite(Number(found[0].value ?? 'none'))) wrong.push(`#r-bill ${side} ${field}: data-value ${found[0].value}`);
    }
  }
  const totals = await inPage(browser, (keys) => keys.filter((key) => {
    const found = document.querySelectorAll(`#how details#r-log #totals [data-total="${key}"]`);
    return found.length !== 1 || !Number.isFinite(Number(found[0].getAttribute('data-value') ?? 'none'));
  }), ['calls', 'sent', 'fresh', 'cacheWrite', 'cacheRead', 'output', 'compactions', 'agentCalls', 'cost']);
  assert.deepEqual([...wrong, ...totals.map((key) => `#totals [data-total="${key}"] is not there once with a data-value in #how`)], []);
});

test('R9, page-names 3: what #rows says is saved is its "Without" less its "With", and #hero is the bill of the side without the designs less that of the side with them, as #r-bill has the two', { skip: SKIP }, async () => {
  const browser = await openPage();
  const seen = await readReplay(browser);
  assert.equal(seen.side, 'skill', 'the sample ran with this skill');
  const cell = (row, col) => Number(seen.rows.find((one) => one.row === row && one.col === col)?.value ?? NaN);
  const wrong = [];
  for (const row of ROWS) if (!near(cell(row, 'saved'), cell(row, 'without') - cell(row, 'with'))) wrong.push(`${row}: saved ${cell(row, 'saved')}, without less with is ${cell(row, 'without') - cell(row, 'with')}`);
  const difference = Number(billCell(seen, 'other', 'bill') ?? NaN) - Number(billCell(seen, 'ran', 'bill') ?? NaN);
  if (!near(seen.hero?.value, difference)) wrong.push(`#hero: data-value ${seen.hero?.value}, #r-bill gives ${difference}`);
  assert.deepEqual(wrong, []);
});

test('R9: the sample\'s figures are its own log on the side it ran on, and the function\'s ratio for the side without the designs', { skip: SKIP }, async () => {
  const browser = await openPage();
  const expected = await sampleExpected();
  assert.equal(expected.side, 'skill', 'control: the sample ran with this skill');
  assert.deepEqual(await wrongReplay(browser, expected), []);
});

test('R9: the replay sets the five designs on, whatever the first block\'s switches say', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#designs input[data-design="planFiles"]', '#hero[data-value]', '#rows [data-row]']), []);
  const before = await readReplay(browser);
  for (const id of DESIGN_IDS) await setCheck(browser, `#designs input[data-design="${id}"]`, false);
  await sleep(500);
  assert.deepEqual(await readReplay(browser), before, '#replay moved with a switch of the first block');
});

/** What the card says of the playhead. */
const readHead = (browser) => inPage(browser, () => {
  const text = (selector) => document.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
  const range = document.querySelector('#playhead');
  return { min: range?.min, max: range?.max, value: Number(range?.value), said: range?.getAttribute('aria-valuetext') ?? null, readout: text('#readout'),
    usd: text('#k-usd'), agents: text('#k-agents'), typed: text('#k-typed'), ended: document.querySelector('#replay')?.getAttribute('data-ended') ?? null,
    play: text('#play'), plot: text('#plot'), hero: [text('#hero'), document.querySelector('#hero')?.getAttribute('data-value') ?? null],
    rows: [...document.querySelectorAll('#rows [data-row]')].map((el) => [el.textContent, el.getAttribute('data-value')]) };
});

test('page-names 3 #playhead: 0 to 1000 over the session\'s clock, with #readout, aria-valuetext, #k-usd, #k-agents and #k-typed counting up to the head, while #hero, the rows and the graph\'s figures stand still', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#replay #playhead', '#readout', '#k-usd', '#k-agents', '#k-typed']), []);
  const { clock, a, cost } = await sampleExpected();
  const typed = a.humanMessages, agents = Object.keys((await sampleModule()).sampleSession().agents).length;
  assert.equal(typeof typed, 'number', 'control: analyse() counts the typed messages');
  const at = [];
  for (const head of [0, 500, 1000]) {
    await setRange(browser, '#playhead', head);
    await sleep(300);
    at.push(await readHead(browser));
  }
  const [start, middle, end] = at;
  assert.deepEqual([end.min, end.max], ['0', '1000']);
  const wrong = [];
  const near1 = (minutes, wanted) => minutes !== undefined && Math.abs(minutes - wanted) <= 1;
  for (const [name, seen, share] of [['start', start, 0], ['middle', middle, 0.5]]) {
    const [head, whole] = seen.readout.split(' of ');
    if (!near1(minutesIn(head)[0], share * clock) || !near1(minutesIn(whole)[0], clock)) wrong.push(`${name}: #readout "${seen.readout}", with the head at ${(share * clock).toFixed(1)} of ${clock.toFixed(1)} min`);
    if (seen.said !== seen.readout) wrong.push(`${name}: aria-valuetext "${seen.said}", #readout "${seen.readout}"`);
  }
  if (end.readout.includes(' of ') || !near1(minutesIn(end.readout)[0], clock)) wrong.push(`end: #readout "${end.readout}" is not the clock alone, ${clock.toFixed(1)} min`);
  if (minutesIn(end.said).length !== 2 || !minutesIn(end.said).every((minutes) => near1(minutes, clock))) wrong.push(`end: aria-valuetext "${end.said}"`);
  if (moneyIn(end.usd).length !== 1 || !holdsMoney(end.usd, cost)) wrong.push(`end: #k-usd "${end.usd}", the log's tokens cost ${cost}`);
  const sofar = moneyIn(middle.usd);
  if (!(sofar.length === 2 && sofar[0] > 0 && sofar[0] < sofar[1] && moneyIn(start.usd)[0] < sofar[0])) wrong.push(`#k-usd does not count up: "${start.usd}", "${middle.usd}", "${end.usd}"`);
  for (const [name, key, whole] of [['#k-agents', 'agents', agents], ['#k-typed', 'typed', typed]]) {
    const counts = at.map((seen) => (seen[key].match(/\d+/g) ?? []).map(Number));
    if (counts[2].length !== 1 || counts[2][0] !== whole) wrong.push(`end: ${name} "${end[key]}", the sample has ${whole}`);
    if (!(counts[0].length === 2 && counts[1].length === 2 && counts[0][1] === whole && counts[1][1] === whole && counts[0][0] <= counts[1][0] && counts[1][0] <= whole)) wrong.push(`${name} does not count up to ${whole}: "${start[key]}", "${middle[key]}"`);
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual([start.hero, start.rows, start.plot], [end.hero, end.rows, end.plot], '#hero, the rows and the graph\'s words between the start and the end');
  assert.deepEqual([middle.hero, middle.rows, middle.plot], [end.hero, end.rows, end.plot], 'the same between the middle and the end');
});

test('page-names 3 #play: the sample plays by itself when the block comes into view and "Play" and "Pause" start and stop it; with motion reduced it stands at its end', { skip: SKIP }, async () => {
  const browser = await openPage();
  const intoView = () => inPage(browser, () => document.querySelector('#replay').scrollIntoView({ block: 'center', behavior: 'instant' }));
  const reduce = (value) => browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  try {
    await reduce('reduce');
    await openPage();
    assert.deepEqual(await lacking(browser, ['#replay #play', '#replay #playhead']), []);
    await intoView();
    await sleep(700);
    const still = await readHead(browser);
    assert.deepEqual([still.ended, still.value, still.play], ['true', 1000, 'Play'], 'with motion reduced');
    await reduce('no-preference');
    await openPage();
    await intoView();
    await eventually(async () => {
      const seen = await readHead(browser);
      return seen.play === 'Pause' && seen.ended === 'false' ? [] : [`the sample does not play when it comes into view: ${JSON.stringify([seen.play, seen.ended, seen.value])}`];
    }, 5_000);
    await eventually(async () => {
      const seen = await readHead(browser);
      return seen.play === 'Play' && seen.ended === 'true' && seen.value === 1000 ? [] : [`the play does not end at the session's end: ${JSON.stringify([seen.play, seen.ended, seen.value])}`];
    }, 30_000);
    const click = () => inPage(browser, () => document.querySelector('#play').click());
    await click();
    await sleep(600);
    const playing = await readHead(browser);
    assert.deepEqual([playing.play, playing.ended], ['Pause', 'false'], 'after "Play" at the end it plays from the start');
    await click();
    const stopped = await readHead(browser);
    await sleep(500);
    const later = await readHead(browser);
    assert.deepEqual([stopped.play, later.value], ['Play', stopped.value], 'after "Pause" the head stays');
    assert.ok(stopped.value > 0 && stopped.value < 1000, `control: stopped on the way, at ${stopped.value}`);
  } finally {
    await reduce('no-preference');
  }
});

/** What in #replay draws one thing per reply: a canvas, or a long run of like elements. The graph's one path is no such run. */
const drawings = (browser) => inPage(browser, () => {
  const replay = document.querySelector('#replay');
  if (!replay) return ['no #replay'];
  const found = [];
  if (replay.querySelector('canvas')) found.push('a canvas');
  for (const el of [replay, ...replay.querySelectorAll('*')]) {
    if (el.matches('select, datalist, optgroup')) continue;
    const tags = {};
    for (const child of el.children) if (child.getClientRects().length) tags[child.tagName] = (tags[child.tagName] ?? 0) + 1;
    for (const [tag, count] of Object.entries(tags)) if (count >= 30) found.push(`${count} <${tag.toLowerCase()}> in ${el.id || el.className || el.tagName}`);
  }
  return found;
});

test('R9: #replay holds no canvas and no element per reply, on the sample and on a handed log of 60 replies', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#replay #plot']), []);
  assert.deepEqual(await drawings(browser), [], 'on the sample');
  const log = madeLog(t, { contexts: cycles(12, UNDER) });
  await giveLog(t, browser, log);
  await setRange(browser, '#playhead', 'max');
  await sleep(300);
  assert.deepEqual(await drawings(browser), [], 'on the handed log');
});

test('page-names 3: what left the page is not on it: the old card, the old way in, the prototype\'s own box, and the hash\'s side and theme do nothing', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#replay #play', '#hero']), [], 'control: the new card is there');
  assert.deepEqual(await present(browser, ['aside.proto', '#flip', '#log .lead', '.phone', '.give', '#log-folder', '#log-file', '[for="log-file"]', '[for="log-folder"]',
    '#back', '#session-pick', '#missing', '#r-verdict', '#r-saved', '.count', '#ticker', '#chart', '#agents', '.counters', '#c-sent', '#c-sent-label', '#c-again',
    '#c-context', '#c-cost', '#c-time', '#hold', '#log-badge', '#replay canvas', '#receipt', '[data-held]', '#b-held-label', '#b-says', '#curve', '#limit']), [], 'on the page');
  assert.deepEqual(await inPage(browser, () => [...document.querySelectorAll('#log .note')].map((el) => el.textContent.trim()).filter((text) => /\.claude|jsonl/i.test(text))), [], 'the note on where sessions lie');
  const look = () => inPage(browser, () => [document.querySelector('#replay').getAttribute('data-side'), getComputedStyle(document.body).backgroundColor,
    document.documentElement.getAttribute('data-theme')]);
  const plain = await look();
  assert.equal(plain[0], 'skill', 'control: the sample\'s side');
  for (const hash of ['#side=noskill', '#log&side=noskill', '#theme=dark', '#log&theme=dark']) {
    await openAt(browser, `${PAGE}${hash}`);
    assert.deepEqual(await look(), plain, `with the hash ${hash}`);
  }
});

test('R9: #r-how names the job\'s work and whether he was there, and links to the first block', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#how #r-how [data-job="work"]', '#how #r-how [data-job="there"]']), []);
  const links = await inPage(browser, () => [...document.querySelectorAll('#r-how a[href^="#"]')].filter((a) => {
    const id = a.getAttribute('href').slice(1);
    return id === '' || id === 'top' || Boolean(document.getElementById(id)?.closest('section#bill'));
  }).length);
  assert.ok(links >= 1, 'no link from #r-how to the first block');
});

test('R9, page-names #r-limit at 0: a dropped log that ran without the skill is set against the five designs, and follows #pay and #r-there', { skip: SKIP }, async (t) => {
  const log = plainLog(t);
  const browser = await openWith(t, log);
  assert.deepEqual(await lacking(browser, [...SIDES, '#r-how input#r-there', '#r-limit']), []);
  const expected = await replayExpected(log.form);
  assert.deepEqual([expected.side, expected.there], ['noskill', true], 'control: the made log ran without the skill, with him there');
  assert.ok(near(String(expected.heldCost), expected.cost), 'control: the log stays under the limit');
  await eventually(() => wrongReplay(browser, expected));
  assert.deepEqual(await wrongLimit(browser, (await replayCore()).analyse(log.form)), [], 'the limit\'s line on a log under the limit');
  await setRange(browser, '#pay', 100);
  await eventually(async () => wrongReplay(browser, await replayExpected(log.form, [], { pay: 100 })));
  await setCheck(browser, '#r-how input#r-there', false);
  await eventually(async () => wrongReplay(browser, await replayExpected(log.form, [], { pay: 100, there: false })));
});

test('R9: a dropped log without the skill that ran past 250k is held at 250k before the function\'s ratio', { skip: SKIP }, async (t) => {
  const log = madeLog(t, { contexts: cycles(6, OVER) });
  const browser = await openWith(t, log);
  assert.deepEqual(await lacking(browser, [...SIDES, '#r-limit']), []);
  const expected = await replayExpected(log.form);
  // The limit's part can go either way: history not sent again, less what the new sessions' starts cost.
  assert.ok(Math.abs(expected.heldCost - expected.cost) > 0.05 * expected.cost, `control: the limit moves the log's ${expected.cost} to ${expected.heldCost}`);
  await eventually(() => wrongReplay(browser, expected));
  const a = (await replayCore()).analyse(log.form);
  assert.ok((await replayCore()).hold(a, 250_000).passed > 0, 'control: the made log ran past the limit');
  assert.deepEqual(await wrongLimit(browser, a), [], 'the limit\'s line on a log past the limit');
});

test('R9, page-names #r-limit at 0: a dropped log that ran with the skill has data-side="skill", its figures against no skill, and the limit\'s line with data-passed="0" when no log passed the limit', { skip: SKIP }, async (t) => {
  const log = plainLog(t, { type: 'agent-swarm:agent-swarm-helper', calls: 2 });
  const browser = await openWith(t, log);
  assert.deepEqual(await lacking(browser, SIDES), []);
  const expected = await replayExpected(log.form);
  assert.equal(expected.side, 'skill', 'control: both agent calls are this plugin\'s');
  await eventually(() => wrongReplay(browser, expected));
  const a = (await replayCore()).analyse(log.form);
  assert.equal((await replayCore()).hold(a, 250_000).passed, 0, 'control: no log of the made session ran past the limit');
  assert.deepEqual(await wrongLimit(browser, a), [], 'the limit\'s line on a skill session under the limit');
});

test('R9, page-names 3: where the designs cost more than they save, as on a short session, #kicker says the skill costs more, #hero prints the amount with no sign over a data-value under 0', { skip: SKIP }, async (t) => {
  assert.deepEqual(await lacking(await openPage(), ['#hero', '#kicker']), []);
  let log, expected;
  for (const stretches of [2, 3, 4, 5]) {   // 0.4M to 1.1M of content
    log = madeLog(t, { contexts: cycles(stretches, UNDER) });
    expected = await replayExpected(log.form);
    if (expected.saved.bill < -0.01) break;
  }
  assert.ok(expected.saved.bill < -0.01, 'control: the function gives a short session on which the designs cost more (calc-design.md section 5, 0.2M there)');
  const browser = await openWith(t, log);
  await eventually(() => wrongReplay(browser, expected));
});

test('R9, page-names 3: a session too small for the function has data-state="outside", #hero "–" with its reason, and in #rows the log\'s own tokens and time and no other figure', { skip: SKIP }, async (t) => {
  const log = madeLog(t, { contexts: [3_000, 5_000] });
  const browser = await openPage();
  await giveLog(t, browser, log);
  const expected = await replayExpected(log.form, [], { figures: false });
  assert.deepEqual([expected.out.state, expected.side], ['outside', 'noskill'], 'control: the function has no figure for this job');
  assert.deepEqual([cellValue(expected, 'tokensUsd', 'without'), cellValue(expected, 'time', 'without'), cellValue(expected, 'time', 'with')], [expected.cost, expected.clock, null], 'control: compare() gives the log\'s own side');
  await eventually(async () => {
    const seen = await readReplay(browser);
    return [...(seen.state === 'outside' ? [] : [`#replay data-state="${seen.state}", not "outside"`]), ...wrongHero(seen, expected), ...wrongRows(seen, expected)];
  });
});

test('R9, page-names 3: a log with a model of no list price has data-state="unpriced", #hero "–" with its reason, "–" for the tokens, figures for the job\'s time and his, no $0.00 and no limit\'s line; the graph draws no dollars', { skip: SKIP }, async (t) => {
  const log = plainLog(t, { model: 'claude-zeta-9-1' });
  const browser = await openPage();
  await giveLog(t, browser, log);
  const expected = await replayExpected(log.form, [], { figures: false });
  assert.equal(expected.out.state, 'unpriced', 'control: compare() has no price');
  assert.deepEqual(ROWS.map((row) => COLUMNS.map((col) => cellValue(expected, row, col) !== null)), [[false, false, false], [true, true, true], [true, true, true]], 'control: what compare() gives without a price');
  await eventually(async () => {
    const seen = await readReplay(browser);
    return [...(seen.state === 'unpriced' ? [] : [`#replay data-state="${seen.state}", not "unpriced"`]), ...wrongHero(seen, expected), ...wrongRows(seen, expected)];
  });
  assert.doesNotMatch(await inPage(browser, () => document.querySelector('#replay').innerText), /\$\s?0\.00/, 'a sum of $0.00');
  const graph = await inPage(browser, () => ({
    words: [...document.querySelectorAll('#plot text')].map((el) => el.textContent.replace(/\s+/g, ' ').trim()).join(' | '), label: document.querySelector('#plot').getAttribute('aria-label') ?? '',
    paths: [...document.querySelectorAll('#plot polyline, #plot polygon, #plot path')].filter((el) => ((el.getAttribute('points') ?? el.getAttribute('d') ?? '').match(/-?\d+(\.\d+)?/g)?.length ?? 0) >= 2 * 20).length,
    lines: document.querySelectorAll('#plot line, #plot .typed').length, key: document.querySelector('#key')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
  }));
  assert.ok(!graph.words.includes('$') && !graph.label.includes('$'), `dollars in the graph: "${graph.words}", aria-label "${graph.label}"`);
  assert.equal(graph.paths, 0, 'a path of the session\'s replies is drawn with no dollars to draw it by');
  assert.ok(holdsMinutes(graph.label, expected.clock), `aria-label "${graph.label}" does not give the clock, ${expected.clock} min`);
  assert.ok(minutesIn(graph.words).length + (graph.words.match(/\d+\s*h\b/g)?.length ?? 0) > 0, `the graph draws no clock: "${graph.words}"`);
  assert.ok(graph.lines >= expected.a.humanMessages, `the graph draws ${graph.lines} lines for ${expected.a.humanMessages} typed messages`);
  assert.match(graph.key, /no list price/i, '#key does not say that the tokens have no list price');
  await openHow(browser);
  assert.equal(await inPage(browser, () => window.__visible(document.querySelector('#r-limit'))), false, '#r-limit is visible');
});

/** The graph: its words, its label and the number of points of its longest drawn line. */
const readPlot = (browser) => inPage(browser, () => {
  const plot = document.querySelector('#plot');
  if (!plot) return null;
  const points = [...plot.querySelectorAll('polyline, polygon, path')].map((el) => Math.floor(((el.getAttribute('points') ?? el.getAttribute('d') ?? '').match(/-?\d+(\.\d+)?/g)?.length ?? 0) / 2));
  return { tag: plot.tagName.toLowerCase(), role: plot.getAttribute('role'), label: plot.getAttribute('aria-label') ?? '', points: Math.max(0, ...points),
    words: [...plot.querySelectorAll('text')].map((el) => el.textContent.replace(/\s+/g, ' ').trim()).join(' | ') };
});

/** What the graph of a priced session lacks: the two sides' figures, the two gaps, the label. `other` is the side it did not run on. */
function wrongPlot(plot, expected) {
  if (!plot) return ['no #plot'];
  const { out, side, cost, clock } = expected;
  const wrong = plot.tag === 'svg' && plot.role === 'img' ? [] : [`#plot is a <${plot.tag}> with role ${plot.role}`];
  const sides = out.state === 'ok' ? [[cost, clock], [out.other.tokensUsd, out.other.time]] : [[cost, clock]];
  for (const [usd, minutes] of sides) {
    for (const [where, text] of [['the aria-label', plot.label], ['the graph\'s words', plot.words]]) {
      if (!holdsMoney(text, usd) || !holdsMinutes(text, minutes)) wrong.push(`${where} lacks a side's $${usd.toFixed(2)} and ${minutes.toFixed(1)} min: "${text}"`);
    }
  }
  const named = side === 'skill' ? 'Without the skill' : 'With the skill';
  if (out.state !== 'ok') {
    if (/with(out)? the skill/i.test(`${plot.words} ${plot.label}`)) wrong.push(`a second side is drawn with data-state ${out.state}: "${plot.words}"`);
    return wrong;
  }
  if (!plot.words.includes('This session') || !plot.words.includes(named)) wrong.push(`the boxes are not named "This session" and "${named}": "${plot.words}"`);
  const without = side === 'skill' ? out.other : out.ran, withThem = side === 'skill' ? out.ran : out.other;
  if (withThem.time <= without.time && withThem.tokensUsd <= without.tokensUsd) {   // one box within the other: the two gaps
    const gaps = plot.words.split(' | ').filter((word) => /^[−-]/.test(word));
    if (!gaps.some((word) => holdsMoney(word, out.saved.tokensUsd))) wrong.push(`no gap gives the saved tokens, $${out.saved.tokensUsd.toFixed(2)}: ${JSON.stringify(gaps)}`);
    if (!gaps.some((word) => holdsMinutes(word, out.saved.time))) wrong.push(`no gap gives the saved time, ${out.saved.time.toFixed(1)} min: ${JSON.stringify(gaps)}`);
  }
  return wrong;
}

test('page-names 3 #plot: an svg with one point per reply, the box of each side with its figures and the two gaps, and an aria-label with the two sides\' figures, on the sample and on a log without the skill', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  const sample = await sampleExpected();
  const { out } = sample;
  assert.ok(out.ran.time <= out.other.time && out.ran.tokensUsd <= out.other.tokensUsd, 'control: the sample\'s box lies within the other side\'s, so there are two gaps');
  assert.deepEqual(wrongPlot(await readPlot(browser), sample), [], 'on the sample');
  assert.match(await shownText(browser, '#key'), /without the skill, as calculated/i, '#key on the sample');
  const log = madeLog(t, { contexts: cycles(4, UNDER) });        // 20 replies a minute apart: a point of its own for each
  const expected = await replayExpected(log.form);
  await giveLog(t, browser, log);
  const plot = await readPlot(browser);
  assert.deepEqual(wrongPlot(plot, expected), [], 'on a dropped log without the skill');
  assert.ok(plot.points >= log.replies && plot.points <= log.replies + 2, `the session's path has ${plot.points} points for ${log.replies} replies`);
  const key = await shownText(browser, '#key');
  assert.match(key, /with the skill, as calculated/i, '#key on a log without the skill');
  assert.match(key, /past where the skill ends the job/i, '#key on a log without the skill whose job ends sooner with it');
});

test('page-names 3 #plot: across is the session\'s clock without its pauses of 15 minutes or more, and a session outside the calculation has its own box alone', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  const paused = plainLog(t, { pause: 90 });
  const expected = await replayExpected(paused.form);
  assert.ok(expected.a.minutes - expected.clock >= 89, `control: the pause is off the clock: ${expected.a.minutes} min from first line to last, ${expected.clock} without it`);
  await giveLog(t, browser, paused);
  const plot = await readPlot(browser);
  assert.deepEqual(wrongPlot(plot, expected), [], 'on the log with a pause');
  assert.ok(!holdsMinutes(`${plot.label} ${plot.words}`, expected.a.minutes), `the graph gives the whole span with the pause, ${expected.a.minutes} min: "${plot.label}"`);
  const name = (await shownSession(browser)).name;
  assert.ok(holdsMinutes(name, expected.clock), `#log-name "${name}" does not give the clock without the pause, ${expected.clock} min`);
  const small = madeLog(t, { contexts: [3_000, 5_000] });
  await openPage();
  await giveLog(t, browser, small);
  assert.deepEqual(wrongPlot(await readPlot(browser), await replayExpected(small.form, [], { figures: false })), [], 'on the session outside');
});

test('page-names 3 #tip: under the pointer the graph gives the minute and the dollars so far, and drops them when the pointer leaves', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#graph #plot', '#graph #tip']), []);
  const { clock, cost } = await sampleExpected();
  const shown = () => inPage(browser, () => window.__visible(document.querySelector('#tip')));
  assert.equal(await shown(), false, '#tip before the pointer is on the graph');
  const at = await inPage(browser, () => {
    document.querySelector('#plot').scrollIntoView({ block: 'center', behavior: 'instant' });
    const points = (el) => (el.getAttribute('points') ?? el.getAttribute('d') ?? '').match(/-?\d+(\.\d+)?/g)?.length ?? 0;
    const path = [...document.querySelectorAll('#plot polyline, #plot path')].sort((a, b) => points(b) - points(a))[0];
    const box = path.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
  await eventually(async () => (await shown() ? [] : ['#tip is not shown with the pointer on the session\'s path']), 3_000);
  const tip = await shownText(browser, '#tip');
  const [usd] = moneyIn(tip), [minutes] = minutesIn(tip);
  assert.ok(minutes > 0 && minutes < clock && usd > 0 && usd <= cost + 0.005, `#tip "${tip}", halfway along a session of ${clock.toFixed(1)} min and $${cost.toFixed(2)}`);
  await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  await eventually(async () => (await shown() ? ['#tip stays with the pointer off the graph'] : []), 3_000);
});

// ---- R5 and page-names 3 (R6): the player and its sample ----

test('R5, page-names 2: the page as it opens plays the sample, #log-name has data-sample="true"', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.equal(await inPage(browser, () => document.querySelector('#log-name')?.getAttribute('data-sample') ?? null), 'true');
});

test('R5: the page as it opens and with the replay at its end shows no "made up" and no "made-up"', { skip: SKIP }, async () => {
  const browser = await openPage();
  const said = () => inPage(browser, () => document.body.innerText.match(/.{0,40}made[\s\u2010\u2011-]+up.{0,40}/gi) ?? []);
  assert.deepEqual(await said(), [], 'at the opening');
  await setRange(browser, '#playhead', 'max');
  await sleep(300);
  assert.deepEqual(await said(), [], 'with the replay at its end');
});

test('R5, page-names 3: site/make-sample.mjs is there and states its seed at its top', () => {
  const path = join(SITE, 'make-sample.mjs');
  assert.ok(existsSync(path), `no ${path}`);
  assert.match(readFileSync(path, 'utf8').split(/\r?\n/).slice(0, 60).join('\n'), /seed[^\n]*\d/i, 'no seed in its first 60 lines');
});

test('page-names 3: sample.mjs exports STOCK, 367000, and sampleSession(), and no sampleLogs()', async () => {
  const module = await sampleModule();
  assert.equal(typeof module.sampleSession, 'function', 'no sampleSession()');
  assert.equal(module.STOCK, 367000);
  assert.ok(!('sampleLogs' in module), 'sampleLogs() is still exported');
});

/** The sample and its logs: the main one, then the agents'. */
async function sample() {
  const module = await sampleModule();
  assert.equal(typeof module.sampleSession, 'function', 'sample.mjs exports no sampleSession()');
  const session = module.sampleSession();
  return { session, logs: [session.main, ...Object.values(session.agents)] };
}

test('page-names 3: sampleSession() returns { name, main, agents }, each log in the form bare() returns, main.start at 1000', async () => {
  const { session, logs } = await sample();
  const { bare } = await replayCore();
  assert.deepEqual(Object.keys(session).sort(), ['agents', 'main', 'name']);
  assert.equal(session.main.start, 1000);
  assert.ok(session.main.calls.length > 0, 'the main log holds no reply');
  const plain = (value) => JSON.parse(JSON.stringify(value));
  logs.forEach((log, i) => assert.deepEqual(plain(log), plain(bare(log)), `log ${i} (0 is main) is not what bare() makes of it`));
});

test('page-names 3: a string of the sample is a model\'s name as bare() writes it (not "unknown"), auto, manual, yes or the name', async () => {
  const { session } = await sample();
  const { bare } = await replayCore();
  const isModel = (name) => name !== 'unknown' && bare({ start: 1000, end: 1000, compactions: [], agentCalls: [], humanMessages: [],
    calls: [{ t: 1000, model: name, context: 1, fresh: 0, cacheWrite: 1, cacheWrite1h: 0, cacheRead: 0, output: 1, tools: [] }] }).calls[0].model === name;
  assert.ok(isModel('opus-5-6') && !isModel('claude-opus-5-6') && !isModel('unknown') && !isModel('a word'), 'control: what counts as a model\'s name');
  const wrong = [];
  const walk = (value, path) => {
    if (typeof value === 'string') {
      const fine = path.endsWith('.model') ? isModel(value) : path === 'name' || ['auto', 'manual', 'yes', session.name].includes(value);
      if (!fine) wrong.push(`${path}: "${value.slice(0, 60)}"`);
    } else if (value && typeof value === 'object') {
      for (const [key, held] of Object.entries(value)) {
        if (/[\\/]|[0-9a-f]{8}/i.test(key)) wrong.push(`${path}: the key "${key}" is a path or an id`);
        walk(held, path ? `${path}.${key}` : key);
      }
    }
  };
  walk(session, '');
  assert.deepEqual(wrong.slice(0, 10), [], `${wrong.length} strings or keys that the sample may not hold, the first ten`);
});

test('page-names 3: the sample\'s name is words with no path separator and no run of 8 hex characters', async () => {
  const { name } = (await sample()).session;
  assert.equal(typeof name, 'string');
  assert.ok(name.trim(), 'the name is empty');
  assert.doesNotMatch(name, /[\\/]/, 'a path separator');
  assert.doesNotMatch(name, /[0-9a-f]{8}/i, 'a run of 8 hex characters, as in a session id');
});

test('page-names 3: no time of the sample is a clock time: each t, start and end is from 1000 up, and no number reaches 1e11', async () => {
  const { session } = await sample();
  const wrong = [];
  const walk = (value, path, key) => {
    if (typeof value === 'number') {
      if (value >= 1e11 || (['t', 'start', 'end'].includes(key) && value < 1000)) wrong.push(`${path}: ${value}`);
    } else if (value && typeof value === 'object') {
      for (const [name, held] of Object.entries(value)) walk(held, path ? `${path}.${name}` : name, name);
    }
  };
  walk(session, '', '');
  assert.equal(session.main.start, 1000);
  assert.deepEqual(wrong.slice(0, 10), [], `${wrong.length} numbers that are no shifted time, the first ten`);
});

// ---- R10, R13, R15 ----

test('R10 (bar B4): a handed session leaves the browser by no request', { skip: SKIP }, async (t) => {
  const log = madeLog(t, { contexts: cycles(6, OVER) });
  const browser = await openPage();
  assert.ok(browser.requests.some((request) => request.url === PAGE), 'control: the browser\'s requests are recorded, the page\'s own among them');
  browser.requests.length = 0;
  await giveLog(t, browser, log);
  await setRange(browser, '#playhead', 'max');
  await sleep(500);
  assert.ok(browser.requests.some((request) => request.url.endsWith('/sessions.js')), 'control: the handed session\'s file is among the requests');
  assert.deepEqual(browser.requests.filter((request) => !/^(file|data|blob):/i.test(request.url)), []);
});

test('R10 (bar B4): index.html holds the rule connect-src \'none\'; form-action \'none\' on 1 line', () => {
  const lines = readFileSync(join(SITE, 'index.html'), 'utf8').split(/\r?\n/);
  assert.equal(lines.filter((line) => line.includes("connect-src 'none'; form-action 'none'")).length, 1);
});

/** The text of the page, hidden parts and attribute values included, without its scripts and styles. */
const pageText = (browser) => inPage(browser, () => {
  const copy = document.documentElement.cloneNode(true);
  for (const el of copy.querySelectorAll('script, style')) el.remove();
  const attributes = [...copy.querySelectorAll('*')].flatMap((el) => [...el.attributes].map((attribute) => attribute.value));
  return `${copy.textContent}\n${attributes.join('\n')}`.replace(/\s+/g, ' ');
});

test('R13: the page\'s text holds no npx', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual((await pageText(browser)).match(/.{0,60}\bnpx\b.{0,60}/gi) ?? [], []);
});

test('R15: the page\'s text holds no "sets the 250k limit" and no "sets 280k"', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual((await pageText(browser)).match(/.{0,60}sets (the 250k limit|280k).{0,60}/gi) ?? [], []);
});

// ---- R9, page-names 3: data-ended, and the unit of sent (after the tests above, whose numbers stand) ----

test('R9, page-names 3: #replay data-ended is "true" with the playhead at the session\'s end, else "false"', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#replay #playhead']), []);
  assert.equal(await inPage(browser, () => document.querySelector('#playhead').max), '1000', 'control: the playhead runs to 1000');
  const ended = () => inPage(browser, () => document.querySelector('#replay').getAttribute('data-ended'));
  for (const [head, wanted] of [[0, 'false'], [500, 'false'], [1000, 'true'], [999, 'false'], [1000, 'true'], [0, 'false']]) {
    await setRange(browser, '#playhead', head);
    await eventually(async () => {
      const seen = await ended();
      return seen === wanted ? [] : [`data-ended="${seen}" with the playhead at ${head}, not "${wanted}"`];
    });
  }
});

/** What #r-bill lacks of `sent` for the session `a`: its own tokens sent, in million, on the side it ran on; none on the other. */
async function wrongSent(browser, a) {
  const { ranWithSkill } = await replayCore();
  const seen = await readReplay(browser);
  const wrong = [];
  const own = billCell(seen, 'ran', 'sent');
  if (!near(own, a.totals.sent / 1e6)) wrong.push(`#r-bill ran sent: data-value ${own}, the log sent ${a.totals.sent / 1e6}M (ran with the skill: ${ranWithSkill(a)})`);
  const other = billCell(seen, 'other', 'sent');   // a row has no count of tokens, so this side has no figure
  if (other === undefined || Number.isFinite(parseFloat(other ?? ''))) wrong.push(`#r-bill other sent: ${other === undefined ? 'not one cell' : `data-value ${other}`}, where compare() gives none`);
  return wrong;
}

test('R9, page-names 3: #r-bill\'s sent is in million tokens, the log\'s own on the side it ran on, and no figure on the other', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['details#r-log #r-bill [data-side="ran"][data-field="sent"]']), []);
  const rows = await rowsAt();
  assert.deepEqual([rows.noskill.tokens, rows.skill.tokens], [null, null], 'control: a row of the function has no count of tokens');
  const sample = await sampleRead();
  await eventually(() => wrongSent(browser, sample));
  const log = madeLog(t, { contexts: cycles(6, OVER) });   // past the limit: the side it ran on is not the held log
  const { analyse, hold } = await replayCore();
  const a = analyse(log.form);
  assert.notEqual(hold(a, 250_000).sent, a.totals.sent, 'control: the limit moves what this log sends');
  await giveLog(t, browser, log);
  await eventually(() => wrongSent(browser, a));
});

// ---- page-names 1, contentOf's two lists: sessions that start small (after the tests above, whose numbers stand) ----

/**
 * A main log and the logs of its agents, written as Claude Code writes them, and the same sessions in the form
 * replay-core reads. A session is a list of its replies, each [tokens written to the cache, tokens read from it], with
 * 'cut' where a compaction stands; a reply's context is the two and 5 more. The sessions run one after another, the
 * main session first and then the agents in the order given, a record a minute; the main session starts the agents on
 * its first reply and holds a typed message before every fifth of its replies. `refused` more calls on that reply
 * start no agent.
 */
function madeSessions(t, { main, agents = [], type = 'general-purpose', refused = 0 }) {
  const name = '99999999-8888-7777-6666-555555555555';
  const folder = mkdtempSync(join(tmpdir(), 'site-spec-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const model = 'claude-opus-5-6';
  const paths = [];
  let clock = Date.parse('2026-02-03T08:00:00Z');
  const made = (items, agent) => {
    const form = { start: 0, end: 0, model, compactions: [], agentCalls: [], humanMessages: [], calls: [] };
    const records = [];
    const push = (record) => {
      clock += 60_000;
      records.push({ sessionId: name, timestamp: new Date(clock).toISOString(), ...(agent ? { isSidechain: true, agentId: agent } : {}), ...record });
      form.start ||= clock;
      form.end = clock;
      return clock;
    };
    for (const item of items) {
      if (item === 'cut') {
        const cut = { trigger: 'auto', preTokens: form.calls.at(-1)?.context ?? 0, postTokens: 20_000 };
        form.compactions.push({ t: push({ type: 'system', subtype: 'compact_boundary', compactMetadata: cut }), before: cut.preTokens, after: cut.postTokens, trigger: cut.trigger });
        continue;
      }
      const [write, read] = item, i = form.calls.length;
      if (!agent && i % 5 === 0) form.humanMessages.push({ t: push({ type: 'user', origin: { kind: 'human' }, message: { role: 'user', content: 'Go on' } }) });
      const uses = !agent && i === 0 ? Array.from({ length: agents.length + refused }, (_, k) => ({ type: 'tool_use', id: `use-${k}`, name: 'Agent', input: { subagent_type: type, description: 'a piece', prompt: 'a piece' } })) : [];
      const at = push({ type: 'assistant', message: {
        id: `${agent ?? 'main'}-${i}`, model, role: 'assistant', content: uses.length ? uses : [{ type: 'text', text: 'ok' }], usage: {
          input_tokens: 5, cache_creation_input_tokens: write, cache_read_input_tokens: read, output_tokens: 500,
          cache_creation: { ephemeral_5m_input_tokens: write, ephemeral_1h_input_tokens: 0 },
        } } });
      form.calls.push({ t: at, model, context: 5 + write + read, fresh: 5, cacheWrite: write, cacheWrite1h: 0, cacheRead: read, output: 500, tools: [] });
      uses.forEach((use, k) => {
        const agentId = k < agents.length ? `a${k}` : null;
        const result = { type: 'tool_result', tool_use_id: use.id, content: agentId ? 'started' : 'refused', ...(agentId ? {} : { is_error: true }) };
        push({ type: 'user', message: { role: 'user', content: [result] }, ...(agentId ? { toolUseResult: { status: 'async_launched', agentId } } : {}) });
        form.agentCalls.push({ t: at, type, description: 'a piece', id: use.id, agentId });
      });
    }
    const path = agent ? join(folder, name, 'subagents', `agent-${agent}.jsonl`) : join(folder, `${name}.jsonl`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${records.map((record) => JSON.stringify(record)).join('\n')}\n`);
    paths.push(path);
    return form;
  };
  const form = made(main);
  const forms = agents.map((items, k) => made(items, `a${k}`));
  return { paths, form, agents: forms, replies: [form, ...forms].reduce((sum, one) => sum + one.calls.length, 0) };
}

/** A first reply and `n` more, each `step` tokens over the context before it. */
const grown = ([write, read], step, n) => [[write, read], ...Array.from({ length: n }, (_, k) => [step, write + read + k * step])];

/**
 * Sessions for analyse()'s two lists. In the main session: a start of 20,005; after the first compaction a reply with
 * 30,005 not read from the cache, over AFTER_COMPACTION_TOKENS; after two compactions one reply, with 14,005 of its
 * context of 29,005 not read from the cache; a last compaction with no reply after it. Of the agents, the first has a
 * compaction before its first reply of 12,005 and one before its second, with 9,005 not read; the second starts later,
 * over START_TOKENS.
 */
const listed = (t) => madeSessions(t, {
  main: [[4_000, 16_000], [40_000, 20_000], 'cut', [30_000, 10_000], [20_000, 40_000], 'cut', 'cut', [14_000, 15_000], [5_000, 29_000], 'cut'],
  agents: [['cut', [12_000, 0], 'cut', [9_000, 1_000]], [[50_000, 0], [1_000, 50_000]]],
});

test('page-names 1, contentOf\'s two lists: analyse() gives startFresh, the first context of each session that has a reply, the main session first and the agents as they are handed in', async (t) => {
  const { analyse } = await replayCore();
  const { form, agents: [early, late] } = listed(t);
  const none = { start: form.start, end: form.end, model: form.model, compactions: [], agentCalls: [], humanMessages: [], calls: [] };
  assert.deepEqual(analyse(form, [late, none, early]).startFresh, [20_005, 50_005, 12_005]);
  assert.deepEqual(analyse(form).startFresh, [20_005], 'with no agent handed in');
});

test('page-names 1, contentOf\'s two lists: analyse() gives afterFresh, what the first reply after a compaction did not read from the cache, where that reply is not its session\'s first', async (t) => {
  const { analyse } = await replayCore();
  const { form, agents: [early, late] } = listed(t);
  const a = analyse(form, [late, early]);
  assert.equal(a.compactionCount, 6, 'control: the made sessions hold 4 compactions and 2');
  // The main session's two come before the agent's in time and in the order the sessions are handed in.
  assert.deepEqual(a.afterFresh, [30_005, 14_005, 9_005]);
  assert.deepEqual(analyse(late).afterFresh, [], 'on a session with no compaction');
});

test('page-names 1, contentOf\'s two lists, on the sample: analyse() gives them and the sample\'s job is the same with them as without (pins the sample\'s figures: none of its starts and none of its replies after a compaction is under the size)', async () => {
  const { analyse, replies } = await replayCore();
  const contentOf = await exported('contentOf');
  const sample = (await sampleModule()).sampleSession();
  const sessions = [sample.main, ...Object.values(sample.agents)];
  const a = analyse(sample.main, Object.values(sample.agents));
  const per = sessions.map((one) => replies(one));
  const sorted = (list) => list && [...list].sort((x, y) => x - y);
  assert.deepEqual(a.startFresh, per.map((list) => list[0].fresh), 'startFresh');
  assert.deepEqual(sorted(a.afterFresh), sorted(per.flatMap((list) => list.filter((reply, i) => i > 0 && reply.starts).map((reply) => reply.fresh))), 'afterFresh');
  const whole = { fresh: a.totals.fresh, sessions: sessions.length, compactions: a.compactionCount };
  assert.equal(contentOf({ ...whole, starts: a.startFresh, afters: a.afterFresh }), contentOf(whole), 'the sample\'s job moved');
});

/**
 * Gives the made logs to the page. It must not bill the job of the call without the two lists, and must bill the job of
 * the call with them (`lists`, the made logs' own by hand).
 */
async function billedByTheLists(t, log, lists) {
  const browser = await openPage();
  await giveLog(t, browser, log);
  const without = await replayExpected(log.form, log.agents, { lists: {} });
  let shown;
  await eventually(async () => {
    shown = (await readReplay(browser)).hero?.value;
    return shown ? [] : ['#hero holds no saving'];
  });
  assert.ok(!near(shown, without.saved.bill), `the page bills the job of the call without the lists: saved bill ${shown} USD`);
  const billed = await replayExpected(log.form, log.agents, { lists });
  await eventually(() => wrongReplay(browser, billed));
}

test('page-names 1, contentOf\'s two lists: a dropped log whose sessions start under START_TOKENS is billed at the job with each start as large as the log holds it', { skip: SKIP }, async (t) => {
  // The main session starts at 20,005 and grows to 220,005; 12 agents start at 12,005 and grow to 152,005. No compaction.
  // Content without the lists: 2,044,065 - 13 x 37,292 = 1,559,269. With them: 2,044,065 - 20,005 - 12 x 12,005 = 1,880,000.
  // Difference: (37,292 - 20,005) + 12 x (37,292 - 12,005) = 320,731 tokens, 0.32M of content.
  // With the function of this tree the saved bill is 25.94 USD with the lists and 23.93 USD without.
  const log = madeSessions(t, { main: grown([4_000, 16_000], 40_000, 5), agents: Array(12).fill(grown([12_000, 0], 35_000, 4)), type: 'agent-swarm:agent-swarm-helper' });
  const a = (await replayCore()).analyse(log.form, log.agents);
  assert.equal(a.totals.fresh, 2_044_065, 'control: the made logs hold these tokens');
  await billedByTheLists(t, log, { starts: [20_005, ...Array(12).fill(12_005)], afters: [] });
});

test('page-names 1, contentOf\'s two lists: a dropped log with replies after a compaction under AFTER_COMPACTION_TOKENS is billed at the job with each as large as the log holds it', { skip: SKIP }, async (t) => {
  // One session that starts at 60,005, over START_TOKENS, and grows to 200,005. 8 times: a compaction, a reply of
  // context 31,005 of which 25,000 are read from the cache (6,005 not read), and growth to 200,005 again.
  // Content without the lists: 1,600,045 - 37,292 - 8 x 27,904 = 1,339,521. With them: 1,600,045 - 37,292 - 8 x 6,005 =
  // 1,514,713. Difference: 8 x (27,904 - 6,005) = 175,192 tokens, 0.18M of content.
  // With the function of this tree the saved bill is 2.93 USD with the lists and 4.38 USD without.
  const log = madeSessions(t, { main: [[60_000, 0], [140_000, 60_000], ...Array(8).fill(['cut', [6_000, 25_000], [169_000, 31_000]]).flat(1)] });
  const a = (await replayCore()).analyse(log.form);
  assert.equal(a.totals.fresh, 1_600_045, 'control: the made log holds these tokens');
  await billedByTheLists(t, log, { starts: [60_005], afters: Array(8).fill(6_005) });
});

// ---- page-names: the limit's line at 0, and what is the log's and what is the calculation's (after the tests above) ----

/** A made log that hold() passes nothing of, on the page; `over` is whether its mark lies over the limit, `state` what the replay has to say of it. */
async function limitAtZero(t, contexts, over, state) {
  const log = madeLog(t, { contexts });
  const { analyse, hold } = await replayCore();
  const a = analyse(log.form), held = hold(a, 250_000);
  assert.deepEqual([held.passed, held.mark > 250_000], [0, over], `control: no reply past the mark, ${held.mark}`);
  const browser = await openWith(t, log);
  assert.equal((await readReplay(browser)).state, state, 'control: the replay\'s state on the made log');
  assert.deepEqual(await wrongLimit(browser, a), []);
}

test('page-names #r-limit at 0: a dropped log that compacted by itself over the limit, with no reply past the mark, is told the limit saves nothing more, and that the figures above are the designs\'', { skip: SKIP },
  (t) => limitAtZero(t, cycles(3, [30_000, 90_000, 150_000, 210_000, 265_000]), true, 'ok'));

test('page-names #r-limit at 0: a dropped log with no figure for its job, whose mark is the limit, is told the limit saves nothing, not nothing more, and nothing of figures of the designs', { skip: SKIP },
  (t) => limitAtZero(t, [30_000, 90_000, 150_000, 200_000], false, 'outside'));

test('page-names #r-limit at 0: a dropped log with a saving, whose mark is the limit, is told the limit saves nothing and that the figures above are the designs\'', { skip: SKIP },
  (t) => limitAtZero(t, cycles(24, [30_000, 90_000, 150_000, 200_000]), false, 'ok'));

/** The part of a small line, between its arrows, that names a side. */
const partOf = (line, side) => line.split('→').find((part) => new RegExp(`\\b${side}\\b`, 'i').test(part)) ?? '';

/** The figure that stands beside the words that name a side: the first after them in their part, else the last before. */
function figureBeside(line, side, figure) {
  const part = partOf(line, side), at = part.search(new RegExp(`\\b${side}\\b`, 'i'));
  if (at < 0) return null;
  return new RegExp(figure).exec(part.slice(at)) ?? [...part.slice(0, at).matchAll(new RegExp(figure, 'g'))].at(-1) ?? null;
}

const DOLLARS = /\$\s?(\d+(?:[.,]\d+)*)/, PERCENT = /(\d+(?:\.\d+)?)\s?%/;
/** A length of time a text prints: "45 min", "45 minutes", "1.2 h", "1 h 12 min". */
const DURATION = /(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\b(?:\s*(\d+)\s*m(?:in(?:utes?|s)?)?\b)?|(\d+(?:\.\d+)?)\s*min(?:utes?|s)?\b/g;
/** Whether a DURATION a text prints is `minutes`, to the rounding of its unit (a figure in hours has one decimal or none). */
function shows(match, minutes) {
  const [, hours, more, alone] = match, shown = alone !== undefined ? Number(alone) : 60 * Number(hours) + Number(more ?? 0);
  return Math.abs(shown - Math.abs(minutes)) <= (alone !== undefined || more !== undefined ? 1 : Math.max(3.1, 0.01 * Math.abs(minutes)));
}

const shownText = (browser, selector) => inPage(browser, (selector) => document.querySelector(selector)?.innerText.replace(/\s+/g, ' ').trim() ?? '', selector);

/** The sample and a dropped log that ran without the skill, each with what replayExpected() gives for its sides. */
async function bothSides(t, check) {
  const { analyse } = await replayCore();
  const session = (await sampleModule()).sampleSession();
  const log = plainLog(t);
  for (const [name, form, agents] of [['the sample, which ran with the skill', session.main, Object.values(session.agents)], ['a dropped log that ran without it', log.form, []]]) {
    const expected = await replayExpected(form, agents);
    const withThem = expected.side === 'skill' ? expected.ran : expected.other;
    const without = expected.side === 'skill' ? expected.other : expected.ran;
    const browser = await openPage();
    if (form === log.form) await giveLog(t, browser, log);
    await check(browser, { name, side: expected.side, withThem, without, cost: analyse(form, agents).totals.cost });
  }
}

test('page-names #r-etc: it holds the share right of the two sides beside "without them" and "with them", no "as it ran", and no minutes of his', { skip: SKIP }, async (t) => {
  await bothSides(t, async (browser, { name, withThem, without }) => {
    await openHow(browser);
    await eventually(async () => {
      const text = await shownText(browser, '#r-etc');
      const wrong = /as it ran/i.test(text) ? [`${name}: #r-etc holds "as it ran": "${text}"`] : [];
      const rights = text.split(/(?<=[.!?])\s+/).find((sentence) => PERCENT.test(sentence)) ?? '';
      for (const [side, one] of [['without them', without], ['with them', withThem]]) {
        const share = figureBeside(rights, side, PERCENT);
        if (!share || Math.abs(Number(share[1]) - 100 * one.rightAtCheckin) > 0.6) wrong.push(`${name}: the share right beside "${side}" is ${share?.[0] ?? 'not there'}, not ${(100 * one.rightAtCheckin).toFixed(1)}%: "${text}"`);
      }
      const his = [without.humanLoad, withThem.humanLoad, without.humanLoad - withThem.humanLoad];
      const held = [...text.matchAll(DURATION)].filter((match) => his.some((minutes) => shows(match, minutes)));
      if (held.length) wrong.push(`${name}: #r-etc holds minutes of his (${held.map((match) => match[0]).join(', ')}): "${text}"`);
      return wrong;
    });
  });
});

test('page-names, the replay\'s words: the folded table heads the log\'s side "With the five designs" or "Without the five designs", not "As it ran"', { skip: SKIP }, async (t) => {
  await bothSides(t, async (browser, { name, side }) => {
    const heading = side === 'skill' ? 'With the five designs' : 'Without the five designs';
    await eventually(async () => {
      const table = await inPage(browser, () => {
        const cell = document.querySelector('#r-bill [data-side="ran"]')?.closest('td, th');
        const table = cell?.closest('table');
        return table && { head: table.rows[0].cells[cell.cellIndex]?.textContent.replace(/\s+/g, ' ').trim() ?? '', all: table.textContent.replace(/\s+/g, ' ') };
      });
      if (!table) return [`${name}: #r-bill has no table with a cell of the log's side`];
      const wrong = table.head.toLowerCase() === heading.toLowerCase() ? [] : [`${name}: the column of the log's side is headed "${table.head}", not "${heading}"`];
      if (/as it ran/i.test(table.all)) wrong.push(`${name}: the table still holds "As it ran"`);
      return wrong;
    });
  });
});

/**
 * The line of section#log, outside the folded log, that names the session's agent calls, at the session's end, and
 * #k-agents' count of agents there.
 */
async function callsLine(browser) {
  await setRange(browser, '#playhead', 'max');
  const { lines, agents } = await inPage(browser, () => {
    const holders = [...document.querySelectorAll('section#log *')].filter((el) => !el.closest('#r-log, script, style') && [...el.childNodes].some((node) => node.nodeType === 3 && /agent calls?/i.test(node.textContent)));
    return { lines: [...new Set(holders.map((el) => el.closest('p, li, div, summary, td') ?? el))].map((el) => el.textContent.replace(/\s+/g, ' ').trim()), agents: document.querySelector('#k-agents')?.textContent ?? '' };
  });
  return { text: lines.join(' '), agents: Number(/(\d+) agents?\b/i.exec(agents)?.[1]) };
}

const COUNT_WORDS = ['no', 'one', 'two', 'three'];
/**
 * The number a sentence of the line gives at `phrase`: with `after` the first behind it, else (and failing that) the last
 * before it. "of the 3 calls", with 3 = `whole`, is the number counted from, not the answer. null with no such number.
 */
function countAt(text, phrase, whole, after) {
  const sentence = text.split(/(?<=[.!?])\s+/).find((one) => one.toLowerCase().includes(phrase));
  if (sentence === undefined) return null;
  const total = `(?:${whole}|${COUNT_WORDS[whole]})`;
  const from = new RegExp(`\\bof\\s+(?:(?:the|its|these|those)\\s+)?${total}\\b(?:\\s+(?:agent\\s+)?(?:calls?|agents?))?|\\b${total}\\s+agent\\s+calls?\\b`, 'gi');
  const numbers = (piece) => [...piece.replace(from, ' ').matchAll(/(?<![\d.])\b(\d+|none|no|one|two|three)\b(?![\d.]*\d)/gi)]
    .map(([, number]) => /\d/.test(number) ? Number(number) : number.toLowerCase() === 'none' ? 0 : COUNT_WORDS.indexOf(number.toLowerCase()));
  const at = sentence.toLowerCase().indexOf(phrase);
  return (after ? numbers(sentence.slice(at + phrase.length))[0] : undefined) ?? numbers(sentence.slice(0, at)).at(-1) ?? null;
}

/** A dropped log of the main session with `agents` agents and `refused` more calls that start none; the logs of `logs` of the agents are given. */
async function openCalls(t, { agents = 2, refused = 0, logs }) {
  const log = madeSessions(t, { main: grown([4_000, 16_000], 40_000, 5), agents: Array(agents).fill(grown([12_000, 0], 35_000, 4)), refused });
  const browser = await openPage();
  const given = log.agents.slice(0, logs);
  await giveLog(t, browser, { form: log.form, agents: given, replies: [log.form, ...given].reduce((sum, one) => sum + one.calls.length, 0) });
  return browser;
}

test('page-names, the replay\'s words: where the agent calls named are more than #k-agents\' count, the line says how many of them started an agent, in "started an agent", and holds no "left a log" (the sample\'s 2 of 3; a dropped log\'s 2 of 3 with 1 log given)', { skip: SKIP }, async (t) => {
  // 3 calls, of which 1 starts no agent: on the sample every agent's log is there, on the dropped log one of the two.
  for (const [name, open] of [['the sample', openPage], ['a dropped log', () => openCalls(t, { refused: 1, logs: 1 })]]) {
    const browser = await open();             // one browser serves the pages: open each when its turn comes
    await eventually(async () => {
      const { text, agents } = await callsLine(browser);
      if (agents !== 2 || !/agent calls?/i.test(text)) return [`control: ${name}: #k-agents counts ${agents} agents, and the line of the calls is "${text}"`];
      const wrong = countAt(text, 'started an agent', 3, false) === 2 ? [] : [`${name}: the line does not say that 2 of the 3 calls "started an agent": "${text}"`];
      if (/left a log/i.test(text)) wrong.push(`${name}: the line holds "left a log": "${text}"`);
      return wrong;
    });
  }
});

test('page-names, the replay\'s words: no sentence of #r-limit starts with a count of logs in lower case', { skip: SKIP }, async (t) => {
  const skill = { type: 'agent-swarm:agent-swarm-helper' };
  const one = madeLog(t, { contexts: cycles(6, OVER), ...skill, calls: 2 });   // one log, past the limit
  const some = madeSessions(t, { main: grown([4_000, 16_000], 40_000, 3), agents: Array(2).fill(grown([60_000, 0], 100_000, 4)), ...skill });   // 2 of 3 logs past it
  for (const [name, log] of [['one log', one], ['two of three logs', some]]) {
    const browser = await openPage();
    await giveLog(t, browser, log);
    await openHow(browser);
    await eventually(async () => {
      const text = await shownText(browser, '#r-limit');
      if (!/\blogs?\b/i.test(text)) return [`control: ${name}: #r-limit counts no log: "${text}"`];
      const low = text.split(/(?<=[.!?])\s+/).filter((sentence) => /^\p{Ll}/u.test(sentence));
      return low.length ? [`${name}: a sentence of #r-limit starts in lower case: "${low.join('" "')}"`] : [];
    });
  }
});

/** The text the page shows with every fold open: its lines and the words of its attributes that a visitor is given. */
const openText = (browser) => inPage(browser, () => {
  for (const fold of document.querySelectorAll('details')) fold.open = true;
  const given = [...document.querySelectorAll('[title], [aria-label], [alt]')].map((el) => ['title', 'aria-label', 'alt'].map((name) => el.getAttribute(name) ?? '').join(' '));
  return `${document.body.innerText}\n${given.join('\n')}`.replace(/\s+/g, ' ');
});

test('page-names, the page\'s words for the share right: no text the page shows, #how shown, holds "what you asked for", with design 5 on and switched off', { skip: SKIP }, async () => {
  const browser = await openPage();
  for (const on of [true, false]) {
    await setCheck(browser, '[data-design="planFiles"]', on);
    await openHow(browser);
    const text = await openText(browser);
    const how = await inPage(browser, () => document.querySelector('#how').innerText.replace(/\s+/g, ' ').trim());
    assert.ok(/check-in/i.test(how) && text.includes(how) && /before you correct it/i.test(text), `control: the row's small line on the share and the panel #how are in the text read: "${how.slice(0, 120)}"`);
    assert.deepEqual(text.match(/.{0,80}what you asked for.{0,40}/gi) ?? [], [], `with design 5 ${on ? 'on' : 'off'}`);
  }
});

/** Words of the two paragraphs the footer held, one piece or more per sentence. */
const FOOT_WORDS = ['List prices', 'A Claude plan bills in another way', 'web searches cost extra', 'A check-in is a look', 'content is right at that look',
  'The content is what the session holds of the work', 'A compaction loses part of it', 'written in one pass', '162 compactions', 'With nobody looking',
  'The next summary is written from the last one', 'not a measured rate', 'What a plan file holds is read again', 'once in 30 minutes', 'Work that is wrong for another reason', 'in the bill as tokens'];
const footWordsIn = (text) => FOOT_WORDS.filter((words) => text.toLowerCase().includes(words.toLowerCase()));

test('page-names, the page\'s words for the share right: the page holds no footer, and no text of its two paragraphs stands in another place, with the folds opened and #how shown', { skip: SKIP }, async () => {
  const browser = await openPage();
  await openHow(browser);
  const text = await openText(browser);
  assert.deepEqual([await present(browser, ['footer']), footWordsIn(text)], [[], []], '[the footer elements, the words of its paragraphs that the page shows]');
  await inPage(browser, (words) => document.querySelector('#how').append(Object.assign(document.createElement('p'), { textContent: words })), FOOT_WORDS.join('. '));
  assert.deepEqual(footWordsIn(await openText(browser)), FOOT_WORDS, 'control: the same lookup finds those words when #how holds them');
});

test('page-names 2: the small line of the row "Right at a check-in" is "before you correct it"', { skip: SKIP }, async () => {
  const browser = await openPage();
  const small = await inPage(browser, () => document.querySelector('#slip [data-field="rightAtCheckin"]')?.closest('tr')?.querySelector('th small')?.innerText.replace(/\s+/g, ' ').trim() ?? null);
  assert.equal(small, 'before you correct it');
});

// ---- page-names #rows: his time (after the tests above) ----

test('page-names #rows, his time: on a short session where the designs take more of his time than they give back, "Your time" saved is under 0 in data-value and printed with "+"', { skip: SKIP }, async (t) => {
  const log = madeLog(t, { contexts: cycles(2, UNDER) });
  const expected = await replayExpected(log.form);
  assert.ok(expected.saved.humanLoad < -0.5, `control: the function gives this session more of his time with the designs, ${expected.saved.humanLoad} min saved`);
  const browser = await openWith(t, log);
  await eventually(async () => wrongRows(await readReplay(browser), expected));
});

test('page-names #rows, his time: "Your time" of a dropped log follows #r-there', { skip: SKIP }, async (t) => {
  const log = plainLog(t);
  const there = await replayExpected(log.form), away = await replayExpected(log.form, [], { there: false });
  assert.ok(Math.abs(there.saved.humanLoad - away.saved.humanLoad) > 0.5, `control: his time saved differs with him there (${there.saved.humanLoad} min) and away (${away.saved.humanLoad} min)`);
  const browser = await openWith(t, log);
  await eventually(async () => wrongRows(await readReplay(browser), there));
  await openHow(browser);
  await setCheck(browser, '#r-how input#r-there', false);
  await eventually(async () => wrongRows(await readReplay(browser), away));
});

test('page-names, the replay\'s words: where the page was given the log of fewer agents than the calls started, the line of the calls says of how many, in "was given the log", and that the others\' tokens are "not counted"; with each agent\'s log it holds neither phrase', { skip: SKIP }, async (t) => {
  // [the case, how its page opens, the agents started, the logs of agents the page was given]
  const cases = [
    ['1 call of 3 starts none, 1 log of the 2 agents', () => openCalls(t, { refused: 1, logs: 1 }), 2, 1],
    ['each of the 2 calls starts an agent, as many as #k-agents counts, 1 log', () => openCalls(t, { logs: 1 }), 2, 1],
    ['the main log alone: each of its 3 calls starts an agent, no agent\'s log', () => openCalls(t, { agents: 3, logs: 0 }), 3, 0],
    ['the sample: 1 call of 3 starts none, each agent\'s log there', openPage, 2, 2],
    ['each of the 2 calls starts an agent, both logs', () => openCalls(t, { logs: 2 }), 2, 2],
  ];
  for (const [name, open, started, given] of cases) {
    const browser = await open();
    await eventually(async () => {
      const { text, agents } = await callsLine(browser);
      if (agents !== started || !/agent calls?/i.test(text)) return [`control: ${name}: #k-agents counts ${agents} agents, and the line of the calls is "${text}"`];
      const wrong = [];
      if (given < started) {
        if (countAt(text, 'was given the log', started, true) !== given) wrong.push(`${name}: the line does not say that the page "was given the log" of ${given}: "${text}"`);
        if (!/not counted/i.test(text)) wrong.push(`${name}: the line does not say that the others' tokens are "not counted": "${text}"`);
      } else {
        for (const phrase of [/was given the log/i, /not counted/i]) if (phrase.test(text)) wrong.push(`${name}: the line holds "${phrase.source}": "${text}"`);
      }
      if (/left a log/i.test(text)) wrong.push(`${name}: the line holds "left a log": "${text}"`);
      return wrong;
    });
  }
});

/** A made log without the skill whose job is one of the calculation's own runs (1M): neither side is read off a line. */
async function logOnARun(t) {
  const contexts = cycles(9, UNDER);
  const { work, there } = await replayExpected(madeLog(t, { contexts }).form);
  contexts[contexts.length - 1] += Math.round((1 - work) / (await exported('workOf'))(1, 'noskill', there) * 1e6);   // the last reply's context, to 1M of work
  return madeLog(t, { contexts });
}

/** The sample, or a dropped log, on a page of its own; #r-how's shown text goes to `check` until it finds nothing wrong. */
async function onHow(t, log, check) {
  const browser = await openPage();
  if (log) await giveLog(t, browser, log);
  await openHow(browser);
  await eventually(async () => check(await shownText(browser, '#r-how'), browser));
}

test('page-names, a side read off a line: #r-log-note in the fold holds one [data-note="line"] sentence with the two sizes and no "run", and #r-how says nothing of the line, its sentences on the mark being those of a job under the rows; a job on a run has no such element', { skip: SKIP }, async (t) => {
  const session = (await sampleModule()).sampleSession();
  const plain = plainLog(t), onRun = await logOnARun(t);
  // [the case, the log to drop (none: the sample), what replayExpected() reads it as, the two sizes of its line]
  const cases = [
    ['the sample', null, await replayExpected(session.main, Object.values(session.agents)), [0.82, 1]],
    ['a dropped log without the skill', plain, await replayExpected(plain.form), [2, 3]],
    ['a dropped log whose job is one of the runs', onRun, await replayExpected(onRun.form), null],
  ];
  for (const [name, log, expected, sizes] of cases) {
    assert.deepEqual(['noskill', 'skill'].map((id) => expected.rows[id].lineBetween ?? null), [sizes, null], `control: ${name}: the line of each side's row, at ${expected.work}M of work`);
    await onHow(t, log, async (how, browser) => {
      if (!/the job in it/i.test(how)) return [`control: ${name}: #r-how does not say how it is counted: "${how}"`];
      const notes = await inPage(browser, () => [...document.querySelectorAll('[data-note="line"]')].map((el) => ({ folded: Boolean(el.closest('details#r-log #r-log-note')), text: el.textContent.replace(/\s+/g, ' ').trim() })));
      const wrong = [/runs of one session/i, /\bits runs\b/i, /\bis read off\b/i, /straight line/i].filter((words) => words.test(how)).map((words) => `${name}: #r-how holds "${words.source.replaceAll('\\b', '')}": "${how}"`);
      const under = await markSentences('below', 'the author', false);                 // the sample's job is under the rows
      if (name === 'the sample' && !holdsText(how, under)) wrong.push(`${name}: #r-how does not hold "${under}": "${how}"`);
      if (notes.length !== (sizes ? 1 : 0)) return [...wrong, `${name}: ${notes.length} [data-note="line"], not ${sizes ? 1 : 0}`];
      if (!sizes) return wrong;
      const [{ folded, text }] = notes;
      if (!folded) wrong.push(`${name}: [data-note="line"] does not stand in #r-log-note of the fold`);
      for (const size of sizes) if (!new RegExp(`(?<![\\d.])${String(size).replace('.', '\\.')}M\\b`).test(text)) wrong.push(`${name}: the note does not give ${size}M: "${text}"`);
      if (/\bruns?\b/i.test(text)) wrong.push(`${name}: the note holds "run": "${text}"`);
      if (!/\bcalculation\b/i.test(text)) wrong.push(`${name}: the note does not name the calculation: "${text}"`);
      if (text.split(/(?<=[.!?])\s+/).length !== 1) wrong.push(`${name}: the note is not one sentence: "${text}"`);
      return wrong;
    });
  }
});

test('page-names, how it is counted: where #r-how names the job\'s tokens of work, it says they are "counted once, without the history sent again"', { skip: SKIP }, async (t) => {
  const cases = [['the sample', null], ['a dropped log without the skill', plainLog(t)], ['a dropped log too small for a figure', madeLog(t, { contexts: [3_000, 5_000] })]];
  for (const [name, log] of cases) {
    await onHow(t, log, (how) => {
      if (!/tokens of work/i.test(how)) return [`control: ${name}: #r-how names no tokens of work: "${how}"`];
      return /counted once, without the history sent again/i.test(how) ? [] : [`${name}: #r-how does not say what the work is: "${how}"`];
    });
  }
});

test('page-names, how it is counted: the sentence on the side that did not run says the log\'s own figure is multiplied by a "ratio", of the calculation\'s two sides', { skip: SKIP }, async (t) => {
  for (const [name, log] of [['the sample', null], ['a dropped log without the skill', plainLog(t)]]) {
    await onHow(t, log, (how) => {
      if (!/calculation/i.test(how)) return [`control: ${name}: #r-how does not speak of the calculation: "${how}"`];
      const said = how.split(/(?<=[.!?])\s+/).filter((sentence) => /\bratio\b/i.test(sentence)).join(' ');
      return /calculation/i.test(said) && /\bsides?\b/i.test(said) ? [] : [`${name}: no sentence of #r-how gives a "ratio" of the calculation's two sides: "${how}"`];
    });
  }
});

/** The two sentences of page-names.md:53 on a job under ("below") or over ("above") the rows of `who`, there or away. */
async function markSentences(mark, who, there) {
  const works = Object.values((await calc()).R_JOBS).filter((job) => job.there === there).map((job) => job.work);
  const [size, ran, scaled] = mark === 'below' ? [Math.min(...works), 'from', 'down'] : [Math.max(...works), 'up to', 'up'];
  return `This job is ${mark === 'below' ? 'smaller' : 'larger'} than the jobs the calculation ran with ${who} ${there ? 'there' : 'away'} (${ran} ${size}M). `
    + `Each of this session's savings above rests in part on the ${size}M job's figures, scaled ${scaled} to this job's size, and in part on figures worked out at this job's size.`;
}
const holdsText = (shown, wanted) => shown.replaceAll('’', "'").includes(wanted);

/** A dropped log whose job stands at `mark` with him there and away: #r-how holds the sentences of each, by #r-there. */
async function holdsMark(t, contexts, mark) {
  const log = madeLog(t, { contexts });
  for (const there of [true, false]) {
    const { rows, work } = await replayExpected(log.form, [], { there });
    assert.deepEqual([rows.noskill.mark, rows.skill.mark], [mark, mark], `control: the rows' mark at ${work}M of work, there: ${there}`);
  }
  const browser = await openPage();
  await giveLog(t, browser, log);
  await openHow(browser);
  for (const there of [true, false]) {
    await setCheck(browser, '#r-how input#r-there', there);
    const wanted = await markSentences(mark, 'you', there);
    await eventually(async () => {
      const how = await shownText(browser, '#r-how');
      return holdsText(how, wanted) ? [] : [`with you ${there ? 'there' : 'away'}: #r-how does not hold "${wanted}": "${how}"`];
    });
  }
}

test('page-names, how it is counted: a job over the calculation\'s rows is said to be larger than the jobs it ran, up to the largest of that kind (5M with you there, 16M away), whose figures each saving rests on in part, scaled up', { skip: SKIP },
  (t) => holdsMark(t, cycles(260, UNDER), 'above'));

test('page-names, how it is counted: a dropped log\'s job under the calculation\'s rows is said to be smaller than the jobs it ran, from the smallest of that kind (1M with you there, 5M away), whose figures each saving rests on in part, scaled down', { skip: SKIP },
  (t) => holdsMark(t, cycles(3, UNDER), 'below'));

test('page-names, how it is counted: #r-how holds no "extend the", no "figure of a run" and no "take the largest job\'s", on a job under the rows, over them, between them, on one of the runs and too small for a figure', { skip: SKIP }, async (t) => {
  // [the case, the log to drop (none: the sample), whether he was there (null: as the page finds it)]
  const under = madeLog(t, { contexts: cycles(3, UNDER) }), over = madeLog(t, { contexts: cycles(260, UNDER) }), mid = madeLog(t, { contexts: cycles(96, UNDER) });
  const cases = [
    ['the sample', null, null], ['a log under the rows, there', under, true], ['the same, away', under, false],
    ['a log over the rows, there', over, true], ['the same, away', over, false], ['a log between the rows, away', mid, false],
    ['the same log, over the rows there', mid, true], ['a log between the rows, there', plainLog(t), true],
    ['a log of 48 stretches', madeLog(t, { contexts: cycles(48, UNDER) }), true], ['a log with a pause of 90 minutes', plainLog(t, { pause: 90 }), null],
    ['a log on one of the runs', await logOnARun(t), true], ['a log too small for a figure', madeLog(t, { contexts: [3_000, 5_000] }), null],
  ];
  for (const [name, log, there] of cases) {
    await onHow(t, log, async (how, browser) => {
      if (there !== null) await setCheck(browser, '#r-how input#r-there', there);
      const now = await shownText(browser, '#r-how');
      if (!/the job in it/i.test(now)) return [`control: ${name}: #r-how does not say how it is counted: "${now}"`];
      return [/extend the/i, /figure of a run/i, /take the largest job['’]s/i].filter((words) => words.test(now)).map((words) => `${name}: #r-how holds "${words.source}": "${now}"`);
    });
  }
});

// ---- page-names 2: the first block's rows and its words in view (SPEC-12 R17, B11) ----

const LOSS_ON = 'The five are set together: one holds up another.';
const wordsOf = (said) => said.replaceAll('’', "'").split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));

/** The block's words in view as the rows of page-names.md section 2 give them, one string per row's piece. */
async function blockWords() {
  const { DESIGNS } = await calc();
  return ['Set your pay. See the bill.', 'Your pay', '$40 an hour', 'The job, million tokens', 'You are there while it runs',
    'The five designs of agent-swarm. Take one out.', ...DESIGNS.map((design) => `${design.number}. ${design.name}`), LOSS_ON,
    'The bill', 'No skill', 'Light skill', 'Heavy skill', 'This skill', 'The bill, USD', 'tokens and your time', 'Tokens, USD', 'The job takes',
    'Your time', 'Right at a check-in', 'before you correct it', 'Copy a link to this bill',
    'What each design moves, and why', 'An agent has a question. Should it ask you?'];
}

/**
 * The text a visitor sees in section#bill: its folds closed (a fold's summary counts), the cells of #slip left out. One
 * entry per element, an element's own text being its text nodes and those of the marks of emphasis and links in it.
 */
const wordsInView = (browser) => inPage(browser, () => {
  const block = document.querySelector('section#bill');
  const inline = new Set(['A', 'ABBR', 'B', 'CODE', 'EM', 'I', 'MARK', 'SPAN', 'STRONG', 'SUB', 'SUP', 'U']);
  const groups = new Map();
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.data.trim() || el.closest('script, style, option, title, [data-setup][data-field]') || !window.__visible(el)) continue;
    let out = false;
    for (let up = el; up && up !== block; up = up.parentElement) {
      if (up.parentElement?.tagName === 'DETAILS' && !up.parentElement.open && up.tagName !== 'SUMMARY') out = true;
      const box = up.getBoundingClientRect();
      if ((box.width <= 1 || box.height <= 1) && getComputedStyle(up).overflow !== 'visible') out = true;   // text for a screen reader
    }
    if (el.tagName === 'DETAILS' && !el.open) out = true;
    if (out) continue;
    let own = el;
    while (inline.has(own.tagName) && own.parentElement !== block) own = own.parentElement;
    groups.set(own, `${groups.get(own) ?? ''}${node.data}`);
  }
  return [...groups].map(([el, text]) => ({ text: text.replace(/\s+/g, ' ').trim(), tag: el.tagName.toLowerCase(),
    inSlip: Boolean(el.closest('#slip')), inTable: Boolean(el.closest('#slip table')) }));
});

/** The words the groups show beyond the strings wanted, and the wanted words they lack, each counted as often as it stands. */
function wordDiff(groups, wanted) {
  const left = new Map();
  for (const word of wanted.flatMap(wordsOf)) left.set(word, (left.get(word) ?? 0) + 1);
  const extra = [];
  for (const group of groups) for (const word of wordsOf(group.text)) {
    if (left.get(word) > 0) left.set(word, left.get(word) - 1);
    else extra.push(`${word} (in "${group.text.slice(0, 70)}")`);
  }
  return { extra, missing: [...left].flatMap(([word, count]) => Array(count).fill(word)) };
}

/** What of #loss is not the form of page-names.md for the designs out, at the bill's and his time's differences. */
function wrongLoss({ value, text: said }, { out, bill, you }) {
  const names = out.length === 1 ? `design ${out[0]}` : `designs ${out.slice(0, -1).join(', ')} and ${out.at(-1)}`;
  const sum = Math.abs(bill) < 0.005 ? 'the same bill' : `\\$(?<usd>[\\d,]+(?:\\.\\d+)?) ${bill > 0 ? 'more' : 'less'}`;
  const time = Math.abs(you) < 0.5 ? 'the same of your time' : `(?<time>\\d+(?:\\.\\d+)? h(?: \\d+ min)?|\\d+ min) ${you > 0 ? 'more' : 'less'} of your time`;
  const found = new RegExp(`^Without ${names}: ${sum}, ${time}\\.$` + '').exec(said);
  const at = `designs ${out} out, bill ${bill.toFixed(4)} USD, his time ${you.toFixed(2)} min`;
  const wrong = near(value, bill) ? [] : [`${at}: #loss has data-value ${value}`];
  if (!found) return [...wrong, `${at}: #loss says "${said}"`];
  const usd = found.groups?.usd, stretch = found.groups?.time;
  if (usd && Math.abs(Number(usd.replaceAll(',', '')) - Math.abs(bill)) > Math.max(0.5, 0.02 * Math.abs(bill))) wrong.push(`${at}: #loss says $${usd}`);
  if (stretch) {
    const [, hours, more, minutes] = /^(?:(\d+(?:\.\d+)?) h(?: (\d+) min)?|(\d+) min)$/.exec(stretch);
    const read = minutes ? Number(minutes) : 60 * Number(hours) + Number(more ?? 0);
    if (Math.abs(read - Math.abs(you)) > Math.max(0.5, 0.05 * Math.abs(you))) wrong.push(`${at}: #loss says ${stretch}`);
  }
  return wrong;
}

/**
 * The boxes of the first block's parts, in page coordinates. "pay" is the pay's field: #pay with its label and #pay-out.
 * "block" is the switches' block with #loss: the fieldset of the switches, #designs and #loss, taken together.
 */
const blockBoxes = (browser) => inPage(browser, () => {
  const el = (selector) => document.querySelector(`section#bill ${selector}`);
  const box = (...nodes) => {
    const rects = nodes.filter(Boolean).map((node) => node.getBoundingClientRect()).filter((rect) => rect.width > 0 && rect.height > 0);
    return rects.length ? { top: Math.min(...rects.map((r) => r.top)) + scrollY, bottom: Math.max(...rects.map((r) => r.bottom)) + scrollY,
      left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)) } : null;
  };
  const fold = (selector) => box(el(selector)?.closest('details') ?? el(selector));
  const switches = [...document.querySelectorAll('section#bill #designs input[data-design]')];
  const pay = el('#pay'), out = el('#pay-out');
  return {
    heading: box(el('#h-bill')), work: box(el('#work')), there: box(el('#there')), first: box(switches[0]), last: box(switches.at(-1)),
    pay: pay && out && pay.labels.length && box(out) ? box(pay, out, ...pay.labels) : null,
    block: box(switches[0]?.closest('fieldset'), el('#designs'), el('#loss')),
    slip: box(el('#slip')), copy: box(el('#copy-link')), whys: fold('#whys'), questions: fold('#questions'),
  };
});

/** Fails on the first name of the order whose box does not start under the end of the one before it. */
function assertUnder(boxes, order, at) {
  for (const [i, name] of order.entries()) {
    if (i) assert.ok(boxes[name].top >= boxes[order[i - 1]].bottom - 1, `${at}: ${name} starts at ${boxes[name].top}, not under ${order[i - 1]}, which ends at ${boxes[order[i - 1]].bottom}`);
  }
}

test('page-names 2: at 1440 wide the job and the switches stand at the left under the heading, and at the right the pay\'s field, its top level with the heading\'s (3 px), #slip under it and #copy-link under that, the two folds under both; at 390 one column: heading, job, switches, pay, #slip, #copy-link, folds', { skip: SKIP }, async () => {
  const browser = await openPage();
  const words = await inPage(browser, () => ['#h-bill', '#copy-link'].map((selector) => document.querySelector(`section#bill ${selector}`)?.textContent.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(words, ['Set your pay. See the bill.', 'Copy a link to this bill']);
  assert.deepEqual(await present(browser, ['#bill .lead']), [], 'the lead of the block');
  const wide = await blockBoxes(browser);
  assert.deepEqual(Object.keys(wide).filter((name) => !wide[name]), [], 'not there');
  const left = ['heading', 'work', 'there', 'first', 'last'], right = ['pay', 'slip', 'copy'];
  assert.ok(wide.pay.left >= wide.slip.left - 2 && wide.pay.right <= wide.slip.right + 2, `the pay's field is not in the column of #slip: ${JSON.stringify(wide.pay)}, #slip ${JSON.stringify(wide.slip)}`);
  assert.deepEqual(left.filter((name) => wide[name].right > Math.min(...right.map((one) => wide[one].left))), [], 'not left of the right column');
  assert.ok(Math.abs(wide.pay.top - wide.heading.top) <= 3, `the pay's field starts at ${wide.pay.top}, the heading at ${wide.heading.top}`);
  assertUnder(wide, ['heading', 'work', 'there', 'first'], 'at 1440');
  assertUnder(wide, right, 'at 1440');
  assert.ok(wide.copy.left >= wide.slip.left - 2 && wide.copy.right <= wide.slip.right + 2, '#copy-link does not stand under #slip');
  assert.ok(wide.last.bottom <= 900, `the switches end at ${wide.last.bottom} px, past 900`);
  for (const name of ['whys', 'questions']) {
    assert.ok(wide[name].top >= Math.max(wide.block.bottom, wide.copy.bottom) - 1, `${name} does not stand under both columns`);
    assert.ok(Math.abs(wide[name].left - wide.heading.left) <= 4 && Math.abs(wide[name].right - wide.slip.right) <= 4, `${name} is not at the block's width: ${JSON.stringify(wide[name])}`);
  }
  await browser.viewport(390, 844);
  try {
    await openPage();
    const narrow = await blockBoxes(browser);
    assert.deepEqual(Object.keys(narrow).filter((name) => !narrow[name]), [], 'not there at 390');
    assertUnder(narrow, ['heading', 'work', 'there', 'first', 'last', 'pay', 'slip', 'copy', 'whys', 'questions'], 'at 390');
  } finally {
    await browser.viewport(1440, 900);
  }
});

test('bar B11: as the page opens the block has 120 words in view at most, and no element over 10 of its own', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  const groups = await wordsInView(browser);
  const count = groups.flatMap((group) => wordsOf(group.text)).length;
  t.diagnostic(`words in view: ${count}`);
  assert.deepEqual({ over120: count > 120 ? count : 0, over10: groups.filter((group) => wordsOf(group.text).length > 10).map((group) => group.text) },
    { over120: 0, over10: [] }, `${count} words in view`);
});

test('R17, page-names 2: as the page opens the block\'s words in view are the rows\' words, word for word, and no others', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(wordDiff(await wordsInView(browser), await blockWords()), { extra: [], missing: [] });
});

test('R17, bar B11, page-names 2: with design 5 off the block says no sentence more: #loss takes 12 words at most, the switch shows it by its look, "out", and no other word comes into view', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  const looks = () => inPage(browser, () => [...document.querySelectorAll('#designs input[data-design]')].map((input) => {
    const own = [input, ...input.labels];
    for (let up = input.parentElement; up && up.querySelectorAll('input[data-design]').length === 1; up = up.parentElement) own.push(up);
    return ['out', 'weak'].filter((name) => own.some((el) => el.classList.contains(name)));
  }));
  assert.deepEqual(await looks(), [[], [], [], [], []], 'the looks with the five on');
  const opening = await wordsInView(browser);
  await setCheck(browser, '#designs input[data-design="planFiles"]', false);
  await eventually(async () => { const said = await shownText(browser, '#loss'); return said.startsWith('Without') ? [] : [`#loss says "${said}"`]; });
  const said = await shownText(browser, '#loss');
  t.diagnostic(`#loss: ${wordsOf(said).length} words, "${said}"`);
  assert.ok(wordsOf(said).length <= 12, `#loss has ${wordsOf(said).length} words with design 5 off: "${said}"`);
  assert.ok((await looks())[4].includes('out'), 'design 5 does not show "out"');
  // the block's words are those it opened with, #loss's line in the place of the one it had
  const wanted = opening.map((group) => (group.text === LOSS_ON ? said : group.text));
  assert.ok(wanted.includes(said), `no element of the opening block says "${LOSS_ON}"`);
  assert.deepEqual(wordDiff(await wordsInView(browser), wanted), { extra: [], missing: [] });
});

test('page-names 2: #pay is "Your pay" with "$40 an hour", #work is "The job, million tokens", #there is "You are there while it runs", and there is no #work-more', { skip: SKIP }, async () => {
  const browser = await openPage();
  const labels = await inPage(browser, () => ['#pay', '#work', '#there'].map((selector) => [...(document.querySelector(selector)?.labels ?? [])]
    .map((label) => label.innerText).join(' ').replace(/\s+/g, ' ').trim()));
  assert.ok(labels[0].startsWith('Your pay'), `#pay is labelled "${labels[0]}"`);
  assert.deepEqual(labels.slice(1), ['The job, million tokens', 'You are there while it runs'], 'the labels of #work and #there');
  assert.deepEqual(await present(browser, ['#work-more']), [], '#work-more is on the page');
  const outputs = async () => (await wordsInView(browser)).map((group) => group.text).filter((said) => / an hour$/.test(said));
  assert.deepEqual(await outputs(), ['$40 an hour']);
  await setRange(browser, '#pay', 100);
  await eventually(async () => { const said = await outputs(); return said.join() === '$100 an hour' ? [] : [`#pay's output is "${said}" at 100`]; });
});

test('page-names 2: #slip\'s words are its title "The bill" with no line under it, the four column heads with no small line, the five row names with two small lines, and no other small', { skip: SKIP }, async () => {
  const browser = await openPage();
  const seen = await inPage(browser, (fields) => {
    const table = document.querySelector('#slip table');
    if (!table) return null;
    const words = (said) => said.replace(/\s+/g, ' ').trim();
    return {
      heads: [...table.querySelectorAll('th')].filter((th) => !th.closest('tr').querySelector('[data-setup][data-field]')).map((th) => words(th.innerText)).filter(Boolean),
      rows: fields.map((field) => {
        const head = table.querySelector(`[data-field="${field}"]`)?.closest('tr')?.querySelector('th');
        if (!head) return null;
        const name = head.cloneNode(true);
        for (const small of name.querySelectorAll('small')) small.remove();
        return [words(name.textContent), [...head.querySelectorAll('small')].map((small) => words(small.innerText)).join(' | ')];
      }),
      smalls: [...table.querySelectorAll('small')].filter(window.__visible).map((small) => words(small.innerText)),
    };
  }, FIELDS);
  assert.notEqual(seen, null, 'no table in #slip');
  assert.deepEqual(seen.heads, ['No skill', 'Light skill', 'Heavy skill', 'This skill'], 'the column heads');
  assert.deepEqual(seen.rows, [['The bill, USD', 'tokens and your time'], ['Tokens, USD', ''], ['The job takes', ''], ['Your time', ''], ['Right at a check-in', 'before you correct it']], 'the row names');
  assert.deepEqual(seen.smalls, ['tokens and your time', 'before you correct it'], 'the small lines of the table');
  assert.deepEqual((await wordsInView(browser)).filter((group) => group.inSlip && !group.inTable).map((group) => group.text), ['The bill'], 'what #slip says outside its table');
});

test('page-names 2: details#counted is not on the page, nor what it held: no fold in #slip, no #slip-note, no [data-note] in section#bill, and the page\'s words hold no "not measured" and no "partly guesses"', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#slip table']), [], 'control: #slip has its table');
  assert.deepEqual(await present(browser, ['#counted', '#slip details', '#slip summary', '#slip-note', 'section#bill [data-note]']), [], 'on the page');
  // every word of the page: folds closed or open, hidden text, the head's title and metas, the attributes a visitor is read
  const said = await inPage(browser, () => {
    const body = document.body.cloneNode(true);
    for (const el of body.querySelectorAll('script, style')) el.remove();
    const attributes = [...body.querySelectorAll('[title], [alt], [aria-label]')].flatMap((el) => ['title', 'alt', 'aria-label'].map((name) => el.getAttribute(name)));
    const metas = [...document.querySelectorAll('meta[content]')].map((meta) => meta.getAttribute('content'));
    return [document.title, ...metas, ...attributes, body.textContent].filter(Boolean).join(' ').replace(/\s+/g, ' ');
  });
  assert.ok(said.includes('Set your pay. See the bill.'), 'control: the words of the page are in the text read');
  assert.deepEqual(said.match(/.{0,60}(not measured|partly guesses).{0,40}/gi) ?? [], [], 'the words of the fold');
});

test('page-names 2: the block shows no line of the fold that is out: at jobs where a row has a mark or a line between two sizes, or over 5M, section#bill holds no #slip-note, no [data-note] and none of the words of those lines, in #whys or elsewhere', { skip: SKIP }, async () => {
  const browser = await openPage();
  // [the job in M, he is there]: each had a line of its own, and the four together had the three kinds
  const jobs = [[16, false], [16, true], [0.5, true], [8, false]];
  const facts = [];
  for (const [work, there] of jobs) {
    const rows = await rowsAt({ work, there });
    const sizes = [...new Set(Object.values(rows).flatMap((row) => row.lineBetween ?? []))];
    facts.push({ work, there, rows, sizes, kinds: [...(sizes.length ? ['line'] : []), ...(Object.values(rows).some((row) => row.mark === 'below' || row.mark === 'above') ? ['mark'] : []), ...(work > 5 ? ['one-session'] : [])] });
  }
  assert.deepEqual(facts.map((fact) => fact.kinds), [['one-session'], ['mark', 'one-session'], ['line', 'mark'], ['line', 'one-session']], 'control: the facts of the rows at these jobs');
  const lines = { mark: /counted on the nearest counted job/i, line: /between two counted runs|lies on the line/i, 'one-session': /one session doing the whole job/i };
  const wrong = [];
  for (const { work, there, rows, sizes } of facts) {
    await setRange(browser, '#work', work);
    await setCheck(browser, '#there', there);
    await eventually(async () => wrongSlip(await readSlip(browser), rows));      // the page has drawn this job
    const seen = await inPage(browser, () => {
      const block = document.querySelector('section#bill');
      const copy = block.cloneNode(true);
      for (const cell of copy.querySelectorAll('[data-setup][data-field]')) cell.remove();
      return { held: ['#slip-note', '[data-note]'].filter((selector) => block.querySelector(selector)), said: copy.textContent.replace(/\s+/g, ' ').replaceAll('’', "'") };
    });
    const at = `at ${work}M, there: ${there}`;
    for (const selector of seen.held) wrong.push(`${at}: section#bill holds ${selector}`);
    for (const [kind, words] of Object.entries(lines)) if (words.test(seen.said)) wrong.push(`${at}: section#bill has the words of the ${kind} line`);
    // the two sizes of a line under 1M, "440k" or "0.44M", stand in no other text of the block
    for (const size of sizes.filter((one) => one < 1)) if (countsIn(seen.said).some((count) => Math.abs(count - size * 1e6) <= size * 1e4)) wrong.push(`${at}: section#bill names the size ${size}M`);
  }
  assert.deepEqual(wrong, [], 'what is left of the fold');
});

test('page-names 2: a switch\'s line stands in #whys and not beside the switch: per design the five differences of this skill\'s column with that design off, in data-value, at the block\'s job and pay', { skip: SKIP }, async () => {
  const browser = await openPage();
  const read = () => inPage(browser, () => [...document.querySelectorAll('[data-line] [data-field]')].map((el) => ({
    id: el.closest('[data-line]').dataset.line, field: el.dataset.field, value: el.getAttribute('data-value'),
    place: el.closest('#whys') ? 'whys' : el.closest('#designs, form#order') ? 'beside the switch' : 'elsewhere' })));
  for (const [work, there, pay] of [[5, true, 40], [16, false, 100]]) {
    const on = (await rowsAt({ work, there, pay })).skill;
    const offs = [];
    for (const id of DESIGN_IDS) offs.push((await rowsAt({ work, there, pay, designs: { ...ALL_ON, [id]: false } })).skill);
    await setRange(browser, '#pay', pay);
    await setRange(browser, '#work', work);
    await setCheck(browser, '#there', there);
    await eventually(async () => {
      const seen = await read();
      const wrong = seen.filter((one) => one.place !== 'whys').map((one) => `${one.id} ${one.field} stands ${one.place}, not in #whys`);
      for (const [i, id] of DESIGN_IDS.entries()) for (const field of FIELDS) {
        const found = seen.filter((one) => one.id === id && one.field === field);
        const wanted = offs[i][field] - on[field];
        if (found.length !== 1) wrong.push(`[data-line="${id}"] [data-field="${field}"]: ${found.length} elements, not 1`);
        else if (!near(found[0].value, wanted)) wrong.push(`${id} ${field} at ${work}M, pay ${pay}: data-value ${found[0].value}, the difference of bills() is ${wanted}`);
      }
      return wrong;
    });
  }
});

test('page-names 2: #whys is folded as "What each design moves, and why", says "A design\'s first line", and holds per design its heading, its line with the five names, what it loses, its own figure and the README\'s line, in that order', { skip: SKIP }, async () => {
  const { DESIGNS } = await calc();
  const browser = await openPage();
  const seen = await inPage(browser, (designs) => {
    const whys = document.querySelector('section#bill #whys');
    const fold = whys?.closest('details') ?? whys?.querySelector('details');
    if (!fold) return null;
    const words = (said) => said.replace(/\s+/g, ' ').replaceAll('’', "'").trim();
    const open = fold.open;
    fold.open = true;
    const all = [...fold.querySelectorAll('*')];
    const at = (el) => (el ? all.indexOf(el) : -1);
    const headings = designs.map((design) => [...fold.querySelectorAll('h2, h3, h4, h5, h6, dt')].find((el) => el.textContent.includes(design.name)) ?? null);
    return {
      open, summary: words(fold.querySelector(':scope > summary')?.textContent ?? ''), first: words(fold.querySelector('p')?.textContent ?? ''),
      designs: designs.map((design, i) => {
        const line = fold.querySelector(`[data-line="${design.id}"]`), loses = fold.querySelector(`[data-loses="${design.id}"]`);
        const own = loses && [...fold.querySelectorAll('[data-own]')].find((el) => loses.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
        let part = '';
        if (headings[i]) {
          const range = document.createRange();
          range.setStartBefore(headings[i]);
          if (headings[i + 1]) range.setEndBefore(headings[i + 1]); else range.setEndAfter(fold.lastChild);
          part = words(range.toString());
        }
        return { places: [at(headings[i]), at(line), at(loses), at(own)], next: headings[i + 1] ? at(headings[i + 1]) : all.length,
          names: line ? words(line.textContent).toLowerCase() : '', readme: part.includes(words(design.figure)) };
      }),
    };
  }, DESIGNS);
  assert.notEqual(seen, null, 'no fold at #whys');
  assert.deepEqual([seen.open, seen.summary], [false, 'What each design moves, and why']);
  assert.ok(seen.first.includes("A design's first line") && !/a switch's line/i.test(seen.first), `the first paragraph says "${seen.first}"`);
  for (const [i, design] of seen.designs.entries()) {
    const [heading, line, loses, own] = design.places;
    assert.ok(heading >= 0 && heading < line && line < loses && loses < own && own < design.next, `design ${i + 1}: heading, line, what it loses, own figure stand at ${design.places} of the fold, the next heading at ${design.next}`);
    assert.deepEqual(['bill', 'tokens', 'job takes', 'your time', 'right at check-in'].filter((name) => !design.names.includes(name)), [], `design ${i + 1}: names its line lacks, "${design.names}"`);
    // a README line with the words "what you asked for" stands in no text the page shows (page-names.md, piece 12.25)
    if (!/what you asked for/i.test(DESIGNS[i].figure)) assert.ok(design.readme, `design ${i + 1}: its part lacks the README's line`);
  }
});

test('page-names 2: at 1440x900 as the page opens, the left column\'s last box, the switches\' block with #loss, and #copy-link end within 60 px of each other', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  const { block, copy } = await blockBoxes(browser);
  assert.ok(block && copy, 'no switches\' block, or no #copy-link');
  const said = `the left column ends at ${block.bottom} px, #copy-link at ${copy.bottom} px`;
  t.diagnostic(said);
  assert.ok(Math.abs(block.bottom - copy.bottom) <= 60, said);
});

// ---- page-names 3: the session's line, the ways in, the folder's sessions together, the one pay and the page's hooks ----

test('page-names 3 #log-name: the sample\'s line is "A real session" with its clock, its replies and its agents, and no part of the page prints sample.mjs\'s name', { skip: SKIP }, async () => {
  const { clock, a } = await sampleExpected();
  const session = (await sampleModule()).sampleSession();
  const agents = Object.keys(session.agents).length;
  const browser = await openPage();
  const line = await shownText(browser, '#log-name');
  assert.ok(line.startsWith('A real session · ') && holdsMinutes(line, clock), `the line is "${line}", for a clock of ${clock.toFixed(1)} min`);
  assert.deepEqual(line.split(' · ').slice(2), [`${a.totals.calls} replies`, `${agents} agents`], `the line is "${line}"`);
  const text = await pageText(browser);
  assert.deepEqual([/seeded draw/i.test(text), text.includes(session.name)], [false, false], 'sample.mjs\'s name on the page');
});

test('page-names 3 #log-name: a handed session\'s line begins with its name and gives its clock, its replies and its agents', { skip: SKIP }, async (t) => {
  const log = madeSessions(t, { main: grown([4_000, 16_000], 2_000, 399), agents: Array(2).fill(grown([12_000, 0], 35_000, 4)) });
  const expected = await replayExpected(log.form, log.agents, { figures: false });
  const browser = await openPage();
  await giveLog(t, browser, log);
  const line = await shownText(browser, '#log-name');
  assert.ok(line.startsWith('Your largest session') && holdsMinutes(line, expected.clock), `the line is "${line}", for a clock of ${expected.clock.toFixed(1)} min`);
  assert.deepEqual(line.split(' · ').slice(-2), [`${log.replies} replies`, '2 agents'], `the line is "${line}"`);
});

/** A session's id that is its own: eight of one digit and so on. */
const idOf = (n) => `${String(n % 10).repeat(8)}-0000-4000-8000-${String(n).padStart(12, '0')}`;

/**
 * Four sessions, the largest first: one without the skill, one that ran with it, one without it that passed
 * 250k, and one too small for a figure. Each was last written on its own day.
 */
function fourSessions(t) {
  const made = [
    ['03-05', { contexts: cycles(24, UNDER) }],
    ['02-01', { contexts: cycles(12, UNDER), type: 'agent-swarm:agent-swarm-helper', calls: 2 }],
    ['02-10', { contexts: cycles(6, OVER) }],
    ['02-20', { contexts: [3_000, 5_000] }],
  ];
  return made.map(([day, more], n) => ({ id: idOf(n + 1), day: `2026-${day}`, bytes: (4 - n) * 1_000_000, ...madeLog(t, { id: idOf(n + 1), ...more }) }));
}

/** The four sessions' results at a pay, and the second figure's sums as P :583-599 makes them. */
async function together(sessions, pay = 40) {
  const each = [];
  for (const one of sessions) each.push(await replayExpected(one.form, one.agents ?? [], { pay, figures: false }));
  const counted = each.filter((x) => x.out.state === 'ok' && x.saved.bill !== null);
  const could = counted.filter((x) => x.side === 'noskill'), did = counted.filter((x) => x.side === 'skill');
  const sum = (list, field) => list.reduce((total, x) => total + x.saved[field], 0);
  return { each, could, did, out: each.length - counted.length, figure: sum(could, 'bill'), usd: sum(could, 'tokensUsd'), time: sum(could, 'time'), his: sum(could, 'humanLoad'), ran: sum(did, 'bill') };
}

/** Whether #all has the attribute hidden, and which of it and its parts is in view. */
const allBox = (browser) => inPage(browser, () => ({ hidden: document.querySelector('#all').hasAttribute('hidden'),
  seen: ['#all', '#all-kicker', '#all-hero', '#all-p', '#all-line'].filter((selector) => window.__visible(document.querySelector(selector))) }));

const readAll = (browser) => inPage(browser, () => {
  const text = (selector) => document.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
  return { state: document.querySelector('#all')?.getAttribute('data-state') ?? null, hero: text('#all-hero'),
    value: document.querySelector('#all-hero')?.getAttribute('data-value') ?? null, kicker: text('#all-kicker'), line: text('#all-line'),
    sentence: window.__visible(document.querySelector('#all-p')),
    pick: window.__visible(document.querySelector('#pick')),
    options: [...document.querySelectorAll('#sessions option')].map((o) => ({ id: o.getAttribute('data-id'), side: o.getAttribute('data-side'), state: o.getAttribute('data-state'), bill: o.getAttribute('data-bill'), text: o.textContent.replace(/\s+/g, ' ').trim() })) };
});

/** Hands sessions to the page and waits until the second figure has counted them: #all data-state done. */
async function giveSessions(t, browser, sessions, script) {
  await handPage(t, browser, sessions, script);
  await eventually(async () => {
    const seen = await readAll(browser);
    return seen.state === 'done' ? [] : [`#all data-state="${seen.state}", not "done": ${seen.line}`];
  }, 30_000);
}

/** In the page from before its own scripts: each change of #all's data-state, and whether #play ever read "Pause". */
const WATCH = `window.__all = []; window.__played = false;
new MutationObserver((records) => {
  window.__played ||= document.querySelector('#play')?.textContent.trim() === 'Pause';
  for (const r of records) if (r.type === 'attributes' && r.target.id === 'all') window.__all.push([r.oldValue, r.target.getAttribute('data-state'), r.target.hasAttribute('hidden')]);
}).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-state'], attributeOldValue: true });`;

/** Waits until the card, brought into view, has played by itself. */
async function plays(browser) {
  await inPage(browser, () => document.querySelector('#replay').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await eventually(async () => (await inPage(browser, () => window.__played === true) ? [] : ['the first handed session does not play with no click']));
}

test('page-names 3 #all: hidden with nothing in view at "none"; handed sessions are then counted with no click, "reading" to "done", while the first plays, into the savings of those that ran without the skill, with a line on the days, on those that ran with it and on the one too small to count', { skip: SKIP }, async (t) => {
  const sessions = fourSessions(t);
  const expected = await together(sessions);
  assert.deepEqual(expected.each.map((x) => [x.out.state, x.side]), [['ok', 'noskill'], ['ok', 'skill'], ['ok', 'noskill'], ['outside', 'noskill']], 'control: the four made sessions');
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#all', '#all-kicker', '#all-hero', '#all-p', '#all-line']), []);
  const before = await readAll(browser);
  assert.deepEqual([before.state, before.hero, before.value, before.sentence, before.pick], ['none', '–', null, false, false], 'with no session handed');
  assert.deepEqual(await allBox(browser), { hidden: true, seen: [] }, 'at "none" #all has hidden, and its kicker, its dash and its line are not in view');
  await giveSessions(t, browser, sessions, WATCH);
  await plays(browser);
  const seen = await readAll(browser);
  const changes = await inPage(browser, () => window.__all);
  assert.deepEqual([...new Set([...changes.map(([old]) => old), seen.state])].filter((state) => state !== null && state !== 'none'), ['reading', 'done'], 'the states of #all');
  assert.deepEqual(changes.filter(([, state, hidden]) => state !== 'none' && hidden), [], 'from "reading" on #all has no hidden: [state before, state, hidden] at each change');
  assert.deepEqual(await allBox(browser), { hidden: false, seen: ['#all', '#all-kicker', '#all-hero', '#all-p', '#all-line'] }, 'when done');
  assert.ok(near(seen.value, expected.figure), `#all-hero data-value ${seen.value}, the two without the skill save ${expected.figure}`);
  assert.ok(holdsMoney(seen.hero, expected.figure), `#all-hero prints "${seen.hero}" for ${expected.figure}`);
  assert.equal(seen.kicker, expected.figure < 0 ? 'By the calculation the skill costs 2 of your 4 sessions more:' : 'In 2 of your 4 sessions the skill could save');
  assert.ok(seen.sentence, 'the line stands');
  const line = seen.line.replaceAll('’', "'");
  assert.ok(line.includes('2026-02-01 to 2026-03-05'), `the line does not name the days: "${line}"`);
  assert.ok(/1 session ran with it/.test(line) && holdsMoney(line, expected.ran), `the line on the session that ran with the skill, $${expected.ran.toFixed(2)}: "${line}"`);
  assert.ok(line.includes('1 session is too small to count.'), `the line on the session outside: "${line}"`);
  assert.ok(holdsMoney(line, expected.usd) && holdsMinutes(line, expected.time) && holdsMinutes(line, expected.his),
    `the line's sums of those without the skill: tokens $${expected.usd.toFixed(2)}, time ${expected.time.toFixed(1)} min, his ${expected.his.toFixed(1)} min: "${line}"`);
});

test('page-names 3 #all: of handed sessions none of which has a figure it is shown at "done", with "–" and no data-value', { skip: SKIP }, async (t) => {
  const sessions = [[3_000, 5_000], [2_000, 4_000]].map((contexts, n) => ({ id: idOf(n + 1), ...madeLog(t, { id: idOf(n + 1), contexts }) }));
  const expected = await together(sessions);
  assert.deepEqual(expected.each.map((x) => x.out.state), ['outside', 'outside'], 'control: the two made sessions');
  const browser = await openPage();
  await giveSessions(t, browser, sessions);
  const seen = await readAll(browser), box = await allBox(browser);
  assert.deepEqual([seen.hero, seen.value, box.hidden, box.seen.includes('#all'), box.seen.includes('#all-hero')], ['–', null, false, true, true], `#all at "done": ${JSON.stringify(box)}`);
});

test('page-names 3 #pick, #sessions: the handed sessions in their order, with data-id (the place from 0), data-side, data-state and data-bill, the first one shown and played, and a picked one shown in its place', { skip: SKIP }, async (t) => {
  const sessions = fourSessions(t);
  sessions[2].agents = madeSessions(t, { main: [[1_000, 2_000]], agents: [grown([12_000, 0], 35_000, 4), grown([12_000, 0], 40_000, 3)] }).agents;
  const expected = await together(sessions);
  const browser = await openPage();
  await giveSessions(t, browser, sessions, WATCH);
  await showsLog(browser, sessions[0].replies);
  await plays(browser);
  const seen = await readAll(browser);
  assert.equal(seen.pick, true, '#pick with four sessions');
  assert.deepEqual(seen.options.map((o) => [o.id, o.side, o.state]), sessions.map((one, n) => [String(n), expected.each[n].side, expected.each[n].out.state]), 'the options');
  seen.options.forEach((option, n) => {
    const bill = expected.each[n].saved?.bill ?? null;
    if (bill === null) assert.equal(option.bill, '', `data-bill of option ${n}, a session with no saving`);
    else assert.ok(/^-?\d+(\.\d{1,2})?$/.test(option.bill) && Math.abs(Number(option.bill) - bill) <= 0.005 + 1e-9, `data-bill of option ${n} is "${option.bill}", the saving is ${bill}`);
  });
  const of = ['Largest: 2026-03-05, 4.0 MB, 0 agents', '2026-02-01, 3.0 MB, 0 agents', '2026-02-10, 2.0 MB, 2 agents', '2026-02-20, 1.0 MB, 0 agents'];
  assert.deepEqual(seen.options.map((o, n) => o.text.slice(0, of[n].length)), of, 'the day, the size and the agents of each option');
  seen.options.forEach((option, n) => {
    const bill = expected.each[n].saved?.bill ?? null;
    if (bill === null) return;
    assert.ok(bill > 0, `control: session ${n + 1} saves on the bill: ${bill}`);
    const figure = option.text.slice(of[n].length);
    assert.ok(new RegExp(`^ · ${expected.each[n].side === 'skill' ? 'saved' : 'could save'} \\$[\\d,.]+$`).test(figure) && holdsMoney(figure, bill), `option ${n} ends "${figure}", it saves ${bill}`);
  });
  await eventually(() => wrongReplay(browser, expected.each[0]));
  await inPage(browser, () => {
    const pick = document.querySelector('#sessions');
    pick.value = pick.options[1].value;
    pick.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await showsLog(browser, sessions[1].replies);
  await eventually(() => wrongReplay(browser, expected.each[1]));
});

test('page-names 3, the hooks: of 201 handed sessions #sessions holds the 200 largest', { skip: SKIP }, async (t) => {
  const sessions = Array.from({ length: 201 }, (_, n) => ({ name: `Made session ${n + 1}.`, day: undefined, bytes: undefined, ...madeLog(t, { id: idOf(n + 1), contexts: [30_000, 90_000] }) }));
  const browser = await openPage();
  await handPage(t, browser, sessions);
  await eventually(async () => {
    const texts = (await readAll(browser)).options.map((o) => o.text);
    const last = texts.some((words) => words.includes(sessions[200].name)), first = texts.some((words) => words.includes(sessions[0].name));
    return texts.length === 200 && first && !last ? [] : [`#sessions has ${texts.length} options, the largest among them: ${first}, the smallest: ${last}`];
  }, 30_000);
});

test('page-names 3, #pick and the hooks: a handed session with no day or no bytes shows its name in their place, with no date, no size and no "undefined", "NaN" or "Invalid Date"', { skip: SKIP }, async (t) => {
  const lacks = [{ day: undefined, bytes: undefined }, { day: undefined, bytes: undefined }, { bytes: undefined }, { day: undefined }];     // the last two lack one of the two
  const sessions = fourSessions(t).map((one, n) => ({ ...one, name: `Made session ${n + 1}`, ...lacks[n] }));
  const browser = await openPage();
  await giveSessions(t, browser, sessions);
  await showsLog(browser, sessions[0].replies);
  const seen = await readAll(browser), name = (await shownSession(browser)).name;
  assert.ok(name.includes(sessions[0].name) && seen.options.every((o, n) => o.text.includes(sessions[n].name)) && seen.options.length === 4,
    `control: the names are in the words read: "${name}", ${JSON.stringify(seen.options.map((o) => o.text))}`);
  const wrong = [name, ...seen.options.map((o) => o.text)].filter((words) => /undefined|NaN|Invalid Date|\bnull\b|\d{4}-\d\d-\d\d|\d ?[kKMG]B\b/.test(words));
  assert.deepEqual([wrong, /undefined|NaN|Invalid Date|\bnull\b/.test(seen.line)], [[], false], `[the names with a date, a size or a word of no value; one of those words in #all-line "${seen.line}"]`);
});

test('page-names 3 #log-pay: the card\'s pay, 10 to 200 in steps of 1, is the first block\'s: each follows the other, a change draws both blocks and the second figure, and a value outside changes nothing and gives way on leaving', { skip: SKIP }, async (t) => {
  const sessions = fourSessions(t);
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#log-pay', '#pay']), []);
  const field = () => inPage(browser, () => {
    const card = document.querySelector('#log-pay');
    return { type: card.type, min: card.min, max: card.max, step: card.step, card: card.value, first: document.querySelector('#pay').value,
      inside: Boolean(card.closest('#replay')), bill: document.querySelector('#slip [data-setup="skill"][data-field="bill"]')?.getAttribute('data-value') ?? null };
  });
  const opened = await field();
  assert.deepEqual([opened.type, opened.min, opened.max, opened.step, opened.card, opened.first, opened.inside], ['number', '10', '200', '1', '40', '40', true]);
  await giveSessions(t, browser, sessions);
  await showsLog(browser, sessions[0].replies);
  const atPay = async (pay, who) => {
    const expected = await together(sessions, pay), rows = await rowsAt({ pay });
    await eventually(async () => {
      const [seen, all, replay] = [await field(), await readAll(browser), await wrongReplay(browser, expected.each[0])];
      const wrong = [...replay];
      if (seen.card !== String(pay) || seen.first !== String(pay)) wrong.push(`${who}: #log-pay ${seen.card}, #pay ${seen.first}, not ${pay}`);
      if (!near(seen.bill, rows.skill.bill)) wrong.push(`${who}: the first block's bill of this skill is ${seen.bill}, at pay ${pay} it is ${rows.skill.bill}`);
      if (!near(all.value, expected.figure)) wrong.push(`${who}: #all-hero ${all.value}, at pay ${pay} it is ${expected.figure}`);
      return wrong;
    });
  };
  await setRange(browser, '#log-pay', 100);
  await atPay(100, 'after #log-pay');
  await setRange(browser, '#pay', 60);
  await atPay(60, 'after #pay');
  for (const outside of ['5', '500']) {
    await inPage(browser, () => { const card = document.querySelector('#log-pay'); card.focus(); card.select(); });
    await browser.send('Input.insertText', { text: outside });
    await sleep(300);
    const typed = await field(), all = await readAll(browser);
    assert.deepEqual([typed.card, typed.first], [outside, '60'], `with ${outside} in the field`);
    assert.ok(near(typed.bill, (await rowsAt({ pay: 60 })).skill.bill) && near(all.value, (await together(sessions, 60)).figure), `a figure moved with ${outside} in the field`);
    await browser.press('Tab');
    await atPay(60, `on leaving the field with ${outside}`);
  }
});

/** Fires a drag of made files over the page, and with `drop` the drop. */
const drag = (browser, files, drop) => inPage(browser, (files, drop) => {
  const data = new DataTransfer();
  for (const [name, text] of files) data.items.add(new File([text], name));
  for (const type of drop ? ['drop'] : ['dragenter', 'dragover']) document.body.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }));
}, files, drop);

test('page-names 3, not on the page since piece 12.67: a log dropped on the page is not taken: the sample stays and #all stays "none"', { skip: SKIP }, async (t) => {
  const [one] = fourSessions(t);
  const files = [[`${one.id}.jsonl`, readFileSync(one.path, 'utf8')]];
  const browser = await openPage();
  await inPage(browser, () => {
    window.__dropped = null;
    document.addEventListener('drop', (event) => { window.__dropped = event.dataTransfer.files.length; }, true);
  });
  await drag(browser, files, false);
  await drag(browser, files, true);
  await sleep(1_500);
  const seen = await shownSession(browser), all = await readAll(browser);
  assert.deepEqual([await inPage(browser, () => window.__dropped), seen.sample, all.state, seen.error], [1, 'true', 'none', ''],
    '[the files the drop reached the page with (control), #log-name data-sample, #all data-state, #log-error]');
});

const errorSays = (browser, words) => eventually(async () => {
  const text = await shownText(browser, '#log-error');
  return words.test(text) ? [] : [`#log-error says "${text}", not ${words}`];
});

test('page-names 3 #log-error: role="alert", empty as the page opens and with a handed session that has replies, and P\'s sentence for a handed session with no reply of a model', { skip: SKIP }, async (t) => {
  const [full, other] = fourSessions(t), silent = { ...other, form: { ...other.form, calls: [] } };
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#log-error[role="alert"]']), []);
  assert.equal(await shownText(browser, '#log-error'), '', '#log-error as the page opens');
  await handPage(t, browser, [full, silent]);
  await showsLog(browser, full.replies);
  assert.equal(await shownText(browser, '#log-error'), '', '#log-error with a session that has replies');
  await inPage(browser, () => {
    const pick = document.querySelector('#sessions');
    pick.value = pick.options[1].value;
    pick.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await errorSays(browser, /No reply of a model stands in this session\./);
});

test('page-names 3 #log-error: an error of the page\'s own script is not written into it', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#log-error', '#way-line']), [], 'control: the card is there');
  await inPage(browser, () => {
    setTimeout(() => { throw new Error('made by the test'); }, 0);
    setTimeout(() => { Promise.reject(new Error('made by the test')); }, 0);
  });
  await sleep(500);
  assert.equal(await shownText(browser, '#log-error'), '');
  assert.ok(browser.errors.some((error) => error.includes('made by the test')), 'control: the error was raised in the page');
});

/** A copy of the page's folder whose index.html loads a sessions.js, in the place of its comment `sessions`, that sets SwarmSessions. */
function pageWith(t, sessions, script = '') {
  const folder = mkdtempSync(join(tmpdir(), 'site-spec-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(SITE, folder, { recursive: true, filter: (path) => path !== join(SITE, 'tests') });
  const index = readFileSync(join(folder, 'index.html'), 'utf8');
  assert.equal(index.split('<!-- sessions -->').length, 2, 'index.html holds the comment "sessions" once');
  writeFileSync(join(folder, 'index.html'), index.replace('<!-- sessions -->', '<script src="sessions.js"></script>'));
  writeFileSync(join(folder, 'sessions.js'), `SwarmSessions = ${JSON.stringify(sessions)};\n${script}\n`);
  return pathToFileURL(join(folder, 'index.html')).href;
}

/** Two made sessions as sessions.js holds them, each log through bare(). The first has two agents. */
async function twoHooked(t) {
  const { bare } = await replayCore();
  const first = madeSessions(t, { main: grown([4_000, 16_000], 40_000, 9), agents: [grown([12_000, 0], 35_000, 4), grown([12_000, 0], 40_000, 29)] });
  const second = madeLog(t, { contexts: cycles(6, OVER) });
  return [{ name: 'The first made session', main: bare(first.form), agents: first.agents.map((form) => bare(form)) },
    { name: 'The second made session', main: bare(second.form), agents: [] }];
}

test('page-names 3, the hooks: with a sessions.js that sets SwarmSessions the page opens with the first of them, not its sample, and #sessions lists them by name, #pick hidden for one', { skip: SKIP }, async (t) => {
  const [first, second] = await twoHooked(t);
  const expected = [await replayExpected(first.main, first.agents, { figures: false }), await replayExpected(second.main, [], { figures: false })];
  const browser = await openPage();
  await openAt(browser, pageWith(t, [first, second]));
  const seen = await shownSession(browser), all = await readAll(browser);
  assert.ok(seen.sample === 'false' && seen.name.includes(first.name), `#log-name data-sample=${seen.sample}: "${seen.name}"`);
  assert.equal(all.pick, true, '#pick with two sessions');
  assert.deepEqual(all.options.map((o) => [first.name, second.name].find((name) => o.text.includes(name)) ?? o.text), [first.name, second.name], 'the options of #sessions');
  await eventually(async () => wrongHero(await readReplay(browser), expected[0]));
  await inPage(browser, () => {
    const pick = document.querySelector('#sessions');
    pick.value = pick.options[1].value;
    pick.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await eventually(async () => {
    const name = (await shownSession(browser)).name;
    return [...(name.includes(second.name) ? [] : [`#log-name after the pick: "${name}"`]), ...wrongHero(await readReplay(browser), expected[1])];
  });
  await openAt(browser, pageWith(t, [second]));
  assert.equal((await readAll(browser)).pick, false, '#pick with one session');
});

test('page-names 3, the hooks: the hash #log&agent=1 opens with the second agent of the first session, as a session by itself, named after it', { skip: SKIP }, async (t) => {
  const [first, second] = await twoHooked(t);
  const agent = first.agents[1];
  const expected = await replayExpected(agent, [], { figures: false });
  const browser = await openPage();
  await openAt(browser, `${pageWith(t, [first, second])}#log&agent=1`);
  const name = (await shownSession(browser)).name;
  assert.ok(name.startsWith(`${first.name}: one of its agents, by itself`), `#log-name: "${name}"`);
  assert.ok(name.split(' · ').includes(`${agent.calls.length} replies`), `#log-name does not give the agent's ${agent.calls.length} replies: "${name}"`);
  await eventually(async () => wrongHero(await readReplay(browser), expected));
});

test('page-names 3, the hooks: the hash #log&frame=<0 to 1> holds the card still at that share of the session\'s clock, and it does not play by itself', { skip: SKIP }, async () => {
  const browser = await openPage();
  for (const [frame, head, ended] of [['0.5', 500, 'false'], ['0', 0, 'false'], ['1', 1000, 'true']]) {
    await openAt(browser, `${PAGE}#log&frame=${frame}`);
    assert.deepEqual(await lacking(browser, ['#replay #playhead', '#play']), []);
    await inPage(browser, () => document.querySelector('#replay').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await sleep(900);
    const seen = await readHead(browser);
    assert.deepEqual([seen.value, seen.ended, seen.play], [head, ended, 'Play'], `#log&frame=${frame}`);
  }
});

test('page-names 3 #all-kicker: for handed sessions that ran with the skill, "In 2 of your 2 sessions the skill saved", their savings added, and the line "They ran with the skill."', { skip: SKIP }, async (t) => {
  const skill = { type: 'agent-swarm:agent-swarm-helper', calls: 2 };
  const sessions = [24, 12].map((stretches, n) => ({ id: idOf(n + 1), ...madeLog(t, { id: idOf(n + 1), contexts: cycles(stretches, UNDER), ...skill }) }));
  const expected = await together(sessions);
  assert.deepEqual(expected.each.map((x) => [x.out.state, x.side, x.saved.bill > 0]), [['ok', 'skill', true], ['ok', 'skill', true]], 'control: the two made sessions');
  const browser = await openPage();
  await giveSessions(t, browser, sessions);
  const seen = await readAll(browser);
  assert.equal(seen.kicker, 'In 2 of your 2 sessions the skill saved');
  assert.ok(near(seen.value, expected.ran) && holdsMoney(seen.hero, expected.ran), `#all-hero "${seen.hero}", data-value ${seen.value}, the two save ${expected.ran}`);
  assert.match(seen.line, /They ran with the skill\./);
  assert.doesNotMatch(seen.line, /ran without the skill|not counted|too small|too large|list price/, seen.line);
});

test('page-names 3 #all-kicker: where the sessions together cost more with the skill, "By the calculation the skill costs 2 of your 2 sessions more:", #all-hero with no sign over a data-value under 0', { skip: SKIP }, async (t) => {
  const sessions = [2, 2].map((stretches, n) => ({ id: idOf(n + 1), ...madeLog(t, { id: idOf(n + 1), contexts: cycles(stretches, UNDER) }) }));
  const expected = await together(sessions);
  assert.deepEqual(expected.each.map((x) => [x.out.state, x.side]), [['ok', 'noskill'], ['ok', 'noskill']], 'control: the two made sessions');
  assert.ok(expected.figure < -0.01, `control: together they cost more with the skill: ${expected.figure}`);
  const browser = await openPage();
  await giveSessions(t, browser, sessions);
  const seen = await readAll(browser);
  assert.equal(seen.kicker, 'By the calculation the skill costs 2 of your 2 sessions more:');
  assert.ok(near(seen.value, expected.figure), `#all-hero data-value ${seen.value}, the two give ${expected.figure}`);
  assert.ok(/^\$/.test(seen.hero) && holdsMoney(seen.hero, expected.figure), `#all-hero prints "${seen.hero}" for ${expected.figure}`);
});

/** The handed sessions, and #all-line once the second figure has counted them; `states` and their work are the controls. */
async function allLine(t, sessions, states) {
  const each = [];
  for (const one of sessions) each.push(await replayExpected(one.form, [], { figures: false }));
  assert.deepEqual(each.map((x) => x.out.state), states, 'control: the made sessions');
  const browser = await openPage();
  await giveSessions(t, browser, sessions);
  return { each, line: (await readAll(browser)).line.replaceAll('’', "'") };
}

test('page-names 3 #all-line: the handed sessions with no figure are told by cause, "2 sessions are too small to count." and "1 session has no list price.", with no sentence for a cause with no session and without P\'s one sentence', { skip: SKIP }, async (t) => {
  const small = [[3_000, 5_000], [2_000, 4_000]].map((contexts, n) => ({ id: idOf(n + 2), ...madeLog(t, { id: idOf(n + 2), contexts }) }));
  const { each, line } = await allLine(t, [fourSessions(t)[0], ...small, plainLog(t, { model: 'claude-zeta-9-1' })], ['ok', 'outside', 'outside', 'unpriced']);
  assert.ok(each[1].work < 0.2 && each[2].work < 0.2, `control: under 0.2M of work: ${each[1].work}M, ${each[2].work}M`);
  assert.ok(line.includes('2 sessions are too small to count.') && line.includes('1 session has no list price.'), `#all-line: "${line}"`);
  assert.doesNotMatch(line, /too large|\b0 sessions|not counted|outside the jobs/, `#all-line: "${line}"`);
});

test('page-names 3 #all-line: handed sessions over 50M of work are told as "2 sessions are too large to count.", and one as "1 session is too large to count.", with no sentence on the other causes', { skip: SKIP }, async (t) => {
  const big = [2, 3].map((n) => ({ id: idOf(n), ...madeLog(t, { id: idOf(n), contexts: cycles(400, OVER) }) }));
  const { each, line } = await allLine(t, [fourSessions(t)[0], ...big], ['ok', 'outside', 'outside']);
  assert.ok(each[1].work > 50 && each[2].work > 50, `control: over 50M of work: ${each[1].work}M, ${each[2].work}M`);
  assert.ok(line.includes('2 sessions are too large to count.'), `#all-line: "${line}"`);
  assert.doesNotMatch(line, /too small|list price|\b0 sessions|not counted|outside the jobs/, `#all-line: "${line}"`);
  const one = await allLine(t, [fourSessions(t)[0], big[0]], ['ok', 'outside']);
  assert.ok(one.line.includes('1 session is too large to count.'), `#all-line with one: "${one.line}"`);
});

// ---- two cases a user's own sessions bring to the page (R9, page-names 3) ----

test('page-names 3 #kicker, #hero, #rows: a handed session that saves under 0 on the bill is said to cost more, #hero with no sign over a data-value under 0, and the two sides in #rows and #r-bill are compare()\'s', { skip: SKIP }, async (t) => {
  const log = madeLog(t, { contexts: cycles(2, UNDER) });
  const expected = await replayExpected(log.form);
  assert.deepEqual([expected.out.state, expected.side], ['ok', 'noskill'], 'control: the made session');
  assert.ok(expected.saved.bill < -0.005, `control: the made session costs more with the skill: ${expected.saved.bill}`);
  const browser = await openPage();
  await giveLog(t, browser, log);
  await eventually(() => wrongReplay(browser, expected));
  await openHow(browser);
  const printed = await inPage(browser, () => ['#kicker', '#hero', ...[...document.querySelectorAll('#rows [data-row][data-col]')].map((el) => `#rows [data-row="${el.dataset.row}"][data-col="${el.dataset.col}"]`),
    '#r-bill [data-side="ran"][data-field="bill"]', '#r-bill [data-side="other"][data-field="bill"]'].map((selector) => `${selector.replace(/data-/g, '')} "${document.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim()}"`));
  t.diagnostic(`printed for a saving of ${expected.saved.bill} on the bill: ${printed.join('; ')}`);
});

test('page-names 3: of handed sessions, one of a model with no list price has data-state="unpriced" and no data-bill, the sum says it has no list price, and picked, it shows the reason, "–" for #hero and the tokens, figures for the job\'s time and his, and no #r-limit', { skip: SKIP }, async (t) => {
  const priced = { ...fourSessions(t)[0], name: 'Made session 1' };
  const unpriced = { ...plainLog(t, { model: 'claude-zeta-9-1' }), name: 'Made session 2', day: '2026-02-01', bytes: 1_000 };
  const expected = [await replayExpected(priced.form), await replayExpected(unpriced.form, [], { figures: false })];
  assert.equal(expected[1].out.state, 'unpriced', 'control: compare() has no price');
  const browser = await openPage();
  await giveSessions(t, browser, [priced, unpriced]);
  await showsLog(browser, priced.replies);
  await openHow(browser);
  const limit = () => inPage(browser, () => window.__visible(document.querySelector('#r-limit')));
  await eventually(async () => (await limit() ? [] : ['control: #r-limit is not shown for the session with a price']));
  const all = await readAll(browser);
  assert.deepEqual([all.options[1]?.state, all.options[1]?.bill], ['unpriced', ''], 'the option of the session with no price: data-state, data-bill');
  assert.ok(near(all.value, expected[0].saved.bill), `#all-hero data-value ${all.value}, the one session with a price saves ${expected[0].saved.bill}`);
  assert.match(all.line, /(?<![\d,])1 session has no list price\./, '#all-line');
  assert.doesNotMatch(all.line, /too small|too large|not counted/, '#all-line');
  await inPage(browser, () => {
    const pick = document.querySelector('#sessions');
    pick.value = pick.options[1].value;
    pick.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await showsLog(browser, unpriced.replies);
  await eventually(async () => {
    const seen = await readReplay(browser);
    return [...(seen.state === 'unpriced' ? [] : [`#replay data-state="${seen.state}", not "unpriced"`]), ...wrongHero(seen, expected[1]), ...wrongRows(seen, expected[1]),
      ...(await limit() ? ['#r-limit is shown for a session with no price'] : [])];
  });
  assert.doesNotMatch(await inPage(browser, () => document.querySelector('#replay').innerText), /\$\s?0\.00/, 'a sum of $0.00');
});

// ---- a handed session the page cannot count (page-names 3, the rows of #log-error and #all) ----

const CANNOT = 'This session cannot be counted.';
/** What #all-line may not hold for a session with no reply or one the page cannot count, and what no figure prints. */
const NO_SENTENCE = /too small|too large|list price|not counted|cannot be counted|NaN|Infinity|undefined/;

/** The made sessions of piece 12.71 (plan\\e75e4dc2\\src\\12.71\\), as SwarmSessions holds one: their numbers do not fit together. */
const reply = (t, more) => ({ t, model: 'opus-5-6', context: 2000000, fresh: 10, cacheWrite: 0, cacheRead: 0, output: 1, cacheWrite1h: 0, ...more });
const uncounted = (name, main) => ({ name, main: { ...main, compactions: [], agentCalls: [], humanMessages: [] }, agents: [] });
const MADE = [
  ['a reply whose context is under its cacheRead',
    uncounted('Made: a context under its cacheRead', { start: 1000, end: 2000, calls: [reply(1000, { context: 10 }), reply(2000, { context: 10, fresh: 0, cacheRead: 1000 })] })],
  ['times that are no numbers',
    uncounted('Made: times that are no numbers', { start: 'x', end: 'y', calls: [reply('x'), reply('y', { context: 4000000, fresh: 0, cacheRead: 2000000 })] })],
  ['an output with no finite sum',
    uncounted('Made: an output with no sum', { start: 1000, end: 2000, calls: [reply(1000, { output: 1e308 }), reply(2000, { context: 4000000, fresh: 0, cacheRead: 2000000, output: 1e308 })] })],
];

/** A browser of its own on a page, ended after 30 s: a made session can hang its tab, which the other tests do not share. */
async function ownPage(t, url) {
  const browser = await launch({ limit: 30_000 });
  t.after(() => browser.close());
  await browser.viewport(1440, 900);
  await browser.beforeScripts(`window.__visible = ${isVisible};`);
  await openAt(browser, url);
  return browser;
}

/** The made session at `place` among two that have a figure, as sessions.js holds them, and what the page owes the two. */
async function around(t, made, place) {
  const { bare } = await replayCore();
  const [a, , b] = fourSessions(t);
  const list = [a, b].map((one, n) => ({ name: `Made good session ${n + 1}`, main: bare(one.form), agents: [], day: one.day, bytes: one.bytes }));
  list.splice(place, 0, made);
  const both = await together([a, b]);
  assert.equal(both.could.length, 2, 'control: the two others have a figure');
  return { a, b, list, expected: [await replayExpected(a.form), await replayExpected(b.form)], figure: both.figure };
}

/** What the page lacks of: the two others counted to "done", no figure and no sentence for the third, at `place`. */
async function wrongSum(browser, figure, place) {
  const seen = await readAll(browser);
  const wrong = [];
  if (seen.state !== 'done') wrong.push(`#all data-state="${seen.state}", not "done": "${seen.line}"`);
  if (!near(seen.value, figure) || !holdsMoney(seen.hero ?? '', figure)) wrong.push(`#all-hero "${seen.hero}", data-value ${seen.value}, the two others save ${figure}`);
  if (NO_SENTENCE.test(seen.line)) wrong.push(`#all-line: "${seen.line}"`);
  if (seen.options.length !== 3 || ![null, ''].includes(seen.options[place]?.bill)) wrong.push(`${seen.options.length} options, the third's data-bill "${seen.options[place]?.bill}"`);
  return wrong;
}

const pickAt = (browser, place) => inPage(browser, (place) => {
  const pick = document.querySelector('#sessions');
  pick.value = pick.options[place].value;
  pick.dispatchEvent(new Event('change', { bubbles: true }));
}, place);

for (const [what, made] of MADE) {
  test(`page-names 3 #log-error, #all: a handed session with ${what}, first of three: the second opens in its place, and the count goes past it to "done"`, { skip: SKIP }, async (t) => {
    const { a, list, expected, figure } = await around(t, made, 0);
    const browser = await ownPage(t, pageWith(t, list));
    await showsLog(browser, a.replies);
    await eventually(async () => [...await wrongReplay(browser, expected[0]), ...await wrongSum(browser, figure, 0)]);
    const error = await shownText(browser, '#log-error');
    assert.ok(['', CANNOT].includes(error), `#log-error: "${error}"`);
  });

  test(`page-names 3 #log-error: a handed session with ${what}, picked in #sessions: the page keeps the session it has and says "This session cannot be counted.", and the next pick shows that one`, { skip: SKIP }, async (t) => {
    const { a, b, list, expected, figure } = await around(t, made, 1);
    const browser = await ownPage(t, pageWith(t, list));
    await showsLog(browser, a.replies);
    await eventually(() => wrongSum(browser, figure, 1));
    const name = (await shownSession(browser)).name;
    await pickAt(browser, 1);
    await errorSays(browser, /^This session cannot be counted\.$/);
    await sleep(500);
    const kept = await shownSession(browser);
    assert.deepEqual([kept.sample, kept.name, kept.calls], ['false', name, String(a.replies)], '[data-sample, #log-name, the replies] after the pick');
    assert.deepEqual([...await wrongReplay(browser, expected[0]), ...wrongPlot(await readPlot(browser), expected[0])], [], 'the session the page had');
    await pickAt(browser, 2);
    await showsLog(browser, b.replies);
    await eventually(() => wrongReplay(browser, expected[1]));
  });

  test(`page-names 3 #log-error, #all: a handed session with ${what}, alone: the page shows its sample and says "This session cannot be counted."`, { skip: SKIP }, async (t) => {
    const sample = await sampleExpected();
    const browser = await ownPage(t, pageWith(t, [made]));
    await eventually(async () => {
      const seen = await shownSession(browser), all = await readAll(browser);
      const wrong = await wrongReplay(browser, sample);
      if (seen.sample !== 'true' || !seen.name.startsWith('A real session')) wrong.push(`#log-name data-sample=${seen.sample}: "${seen.name}"`);
      if (seen.error !== CANNOT) wrong.push(`#log-error: "${seen.error}"`);
      if (all.state !== 'done' || all.value !== null) wrong.push(`#all data-state="${all.state}", data-value ${all.value}`);
      return wrong;
    });
    assert.deepEqual(await inPage(browser, () => document.body.innerText.match(/.{0,40}(NaN|Infinity).{0,40}/g) ?? []), [], 'in view');
  });
}

test('page-names 3 #all: a handed session with no reply of a model has no figure and no sentence in #all-line, and the count goes past it to "done"', { skip: SKIP }, async (t) => {
  const [a, other, b] = fourSessions(t), silent = { ...other, form: { ...other.form, calls: [] } };
  const both = await together([a, b]);
  const browser = await openPage();
  await handPage(t, browser, [a, silent, b]);
  await eventually(() => wrongSum(browser, both.figure, 1));
  await openPage();
  await giveSessions(t, browser, [a, fourSessions(t)[3], b]);
  assert.match((await readAll(browser)).line, NO_SENTENCE, 'control: the same lookup finds the sentence of a third session that is too small to count');
});
