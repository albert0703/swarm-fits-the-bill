// The one page at the launch link: SPEC-12.md R1 to R10, R13, R15 and R16, its bars B3, B4 and B7, and the names of
// page-names.md (1 calc-core.mjs, 2 the first block as a check reads it, 3 the replay, 5 the sample). A title names the
// one it checks. The figures of the first block and of the replay are held to SPEC-16's function (calc-design.md 4.1 and
// 4.2), imported from calc-core.mjs, and the replay's sides are built from it as replay-idea.md (P1, P4, P8) says.
// The browser tests drive an installed Edge, Chrome or Chromium (cdp.mjs) and are skipped, with a line that says
// so, when none is found.
//   SITE_DIR   the folder of the page, else site/. calc-core.mjs is the one in that folder's parent.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
/** What a dropped log's figures are read from. */
const SIDES = ['#r-saved .count[data-saved]', 'details#r-log #r-bill [data-side]'];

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

const verdictText = (browser) => inPage(browser, () => ['#verdict', '#verdict-more'].map((selector) => document.querySelector(selector))
  .filter((el) => window.__visible(el)).map((el) => el.innerText).join(' ').replace(/\s+/g, ' ').trim());

/** The figures of money, of hours and of percent a text prints. */
function figuresIn(text) {
  const clean = text.replace(/(\d),(?=\d{3})/g, '$1');
  return {
    percent: [...clean.matchAll(/(\d+(?:\.\d+)?)\s?%/g)].map((m) => Number(m[1])),
    usd: [...clean.matchAll(/\$\s?(\d+(?:\.\d+)?)(\s?k\b)?/gi)].map((m) => Number(m[1]) * (m[2] ? 1000 : 1)),
    hours: [...clean.matchAll(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b(?:\s*(\d+)\s*m)?/gi)].map((m) => Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0)),
  };
}

/**
 * What the verdict lacks of this skill's saving against another column whose row is ok: the bill as a sum of money, the
 * tokens (their price) as a sum or a share, the time as hours or a share.
 */
function wrongVerdict(text, rows) {
  const others = ['noskill', 'light', 'heavy'].filter((setup) => rows[setup].state === 'ok').map((setup) => rows[setup]);
  const saved = (field, per = 1) => others.map((row) => Math.abs(row[field] - rows.skill[field]) / per);
  const share = (field) => others.map((row) => 100 * Math.abs(row[field] - rows.skill[field]) / row[field]);
  const said = figuresIn(text);
  const holds = (figures, wanted, least, part) => wanted.some((value) => figures.some((f) => Math.abs(f - value) <= Math.max(least, part * value)));
  const wrong = [];
  if (!holds(said.usd, saved('bill'), 1, 0.03)) wrong.push(`no saving on the bill (${saved('bill').map((v) => v.toFixed(2))} USD) in "${text}"`);
  if (!holds(said.usd, saved('tokensUsd'), 1, 0.03) && !holds(said.percent, share('tokensUsd'), 1, 0)) {
    wrong.push(`no saving on tokens (${saved('tokensUsd').map((v) => v.toFixed(2))} USD) in "${text}"`);
  }
  if (!/token/i.test(text)) wrong.push(`the word "token" is not in "${text}"`);
  const hours = [...saved('time', 60), ...saved('humanLoad', 60)];
  if (!holds(said.hours, hours, 0.5, 0.05) && !holds(said.percent, [...share('time'), ...share('humanLoad')], 1, 0)) {
    wrong.push(`no saving in time (${hours.map((v) => v.toFixed(1))} hours) in "${text}"`);
  }
  return wrong;
}

// ---- logs written by the test ----

/**
 * A main log with these contexts, a reply a minute with a typed message before every fifth and a compaction where the
 * context drops, written as Claude Code writes one, and the same session in the form replay-core reads. `calls` agent
 * calls of the type `type` stand on the first reply.
 */
function madeLog(t, { contexts, output = 500, model = 'claude-opus-5-6', type = null, calls = 0, pause = 0 }) {
  const name = '99999999-8888-7777-6666-555555555555';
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

/** Gives a log to #log-file, with the logs of its agents if more paths come, and waits until the page shows it: `calls` replies, not the sample. */
async function giveLog(browser, path, calls) {
  await browser.setFiles('#log-file', [path].flat());
  await eventually(async () => {
    const seen = await inPage(browser, () => ({
      sample: document.querySelector('#log-name')?.getAttribute('data-sample') ?? null,
      loading: document.body.hasAttribute('data-loading'),
      calls: document.querySelector('[data-total="calls"]')?.getAttribute('data-value') ?? null,
      error: document.querySelector('#log-error')?.textContent ?? null,
    }));
    return seen.sample !== 'true' && !seen.loading && seen.calls === String(calls) ? []
      : [`the page does not show the log of ${calls} replies: #log-name data-sample=${seen.sample}, [data-total="calls"] ${seen.calls}, data-loading ${seen.loading}, #log-error "${seen.error}"`];
  });
}

const dropLog = (t, browser) => giveLog(browser, longLog(t), 7);

// ---- the replay ----

const readReplay = (browser) => inPage(browser, () => {
  const replay = document.querySelector('#replay');
  return {
    state: replay?.getAttribute('data-state') ?? null,
    ran: replay?.getAttribute('data-ran') ?? null,
    saved: [...document.querySelectorAll('#r-saved .count')].map((el) => ({ k: el.getAttribute('data-saved'), value: el.getAttribute('data-value'),
      text: el.innerText.replace(/\s+/g, ' ').trim(), visible: window.__visible(el) })),
    bill: [...document.querySelectorAll('details#r-log #r-bill [data-side][data-field]')].map((el) => ({ side: el.dataset.side, field: el.dataset.field,
      value: el.getAttribute('data-value') })),
  };
});

/** The value of #r-bill's one cell of a side and a field; undefined when there is not one. */
const billCell = (seen, side, field) => {
  const found = seen.bill.filter((cell) => cell.side === side && cell.field === field);
  return found.length === 1 ? found[0].value : undefined;
};

/**
 * What the replay shows of a session, from replay-idea.md: the log's own is the level of the side it ran on, the function
 * gives how the other side stands to it, his minutes are set on the log's clock (P1), a log without the skill is held at
 * 250k before the ratio (P8), and what is saved is the side without the designs less the side with them.
 */
async function replayExpected(form, agents = [], { pay = 40, there: set, lists } = {}) {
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
  const rows = bills({ work: workOf(content, side, there), there, pay }).setups;
  const ran = rows[side], other = rows[side === 'skill' ? 'noskill' : 'skill'];
  assert.deepEqual([ran.state, other.state], ['ok', 'ok'], 'control: the function has a figure at this session\'s job');
  const level = clock / ran.time;
  const held = core.hold(a, 250_000);
  const base = side === 'noskill' ? held : a.totals;
  const asRan = { tokensUsd: a.totals.cost, time: clock, humanLoad: Math.min(ran.humanLoad * level, clock), rightAtCheckin: ran.rightAtCheckin };
  const against = { tokensUsd: base.cost * other.tokensUsd / ran.tokensUsd, time: clock * other.time / ran.time, humanLoad: other.humanLoad * level, rightAtCheckin: other.rightAtCheckin };
  for (const one of [asRan, against]) one.bill = one.tokensUsd + pay * one.humanLoad / 60;
  const [withThem, without] = side === 'skill' ? [asRan, against] : [against, asRan];
  return { side, there, work: workOf(content, side, there), rows, clock, cost: a.totals.cost, heldCost: held.cost, ran: asRan, other: against,
    saved: { bill: without.bill - withThem.bill, tokens: without.tokensUsd - withThem.tokensUsd, time: without.time - withThem.time } };
}

/** What of #replay, #r-saved and #r-bill is not what replayExpected() gives. */
async function wrongReplay(browser, expected) {
  const seen = await readReplay(browser);
  const wrong = [];
  if (seen.state !== 'ok') wrong.push(`#replay data-state="${seen.state}", not "ok"`);
  if (seen.ran !== expected.side) wrong.push(`#replay data-ran="${seen.ran}", not "${expected.side}"`);
  for (const [k, value] of Object.entries(expected.saved)) {
    const found = seen.saved.filter((count) => count.k === k);
    if (found.length !== 1) wrong.push(`#r-saved .count[data-saved="${k}"]: ${found.length} elements, not 1`);
    else if (!near(found[0].value, value)) wrong.push(`saved ${k}: data-value ${found[0].value}, the two sides give ${value}`);
  }
  for (const side of ['ran', 'other']) {
    for (const [field, value] of Object.entries(expected[side])) {
      const shown = billCell(seen, side, field);
      if (!near(shown, value)) wrong.push(`#r-bill [data-side="${side}"][data-field="${field}"]: data-value ${shown}, expected ${value}`);
    }
  }
  return wrong;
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
  const line = await inPage(browser, () => {
    const el = document.querySelector('#r-limit');
    if (!el) return null;
    const all = [el, ...el.querySelectorAll('*')];
    const attribute = (name) => all.map((one) => one.getAttribute(name)).filter((value) => value !== null);
    const texts = [];
    for (const fold of document.querySelectorAll('#replay details')) {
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

/** The page with a made log dropped on it, after the page's own count of its cost matched the test's. */
async function openWith(t, log) {
  const browser = await openPage();
  await giveLog(browser, log.path, log.replies);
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

test('R2: the page is section#bill, then section#log with the player, and no section stands under section#log', { skip: SKIP }, async () => {
  const browser = await openPage();
  const seen = await inPage(browser, () => {
    const log = document.querySelector('section#log');
    return {
      main: [...document.querySelectorAll('main > section')].map((section) => section.id),
      under: [...document.querySelectorAll('section')].filter((section) => log && !log.contains(section)
        && log.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).map((section) => section.id || section.className),
      lacks: ['#h-log', '.lead', '#log-folder', '#log-file', '#back', '#log-name[data-sample]', '#session-pick', '#sessions', '#log-error', '#missing', '#replay']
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

// ---- R9: the replay ----

const PARTS = ['#r-verdict', '#r-saved', '#r-limit', '#r-etc', '#play', '#playhead', '#ticker', '#r-how', 'details#r-log'];

test('R9, page-names 3: #replay holds its parts in their order, with data-state and data-ran', { skip: SKIP }, async () => {
  const browser = await openPage();
  const seen = await inPage(browser, (parts) => {
    const replay = document.querySelector('#replay');
    const found = parts.map((selector) => replay?.querySelector(selector) ?? null);
    const rank = [0, 1, 2, 3, 4, 4, 4, 5, 6];   // #play, #playhead and #ticker are one group
    const disordered = [];
    found.forEach((el, i) => found.forEach((other, j) => {
      if (el && other && rank[i] < rank[j] && !(el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING)) disordered.push(`${parts[j]} stands before ${parts[i]}`);
    }));
    return { lacks: parts.filter((_, i) => !found[i]), disordered, state: replay?.getAttribute('data-state') ?? null, ran: replay?.getAttribute('data-ran') ?? null,
      folded: replay?.querySelector('details#r-log')?.open ?? null };
  }, PARTS);
  assert.deepEqual(seen, { lacks: [], disordered: [], state: 'ok', ran: 'skill', folded: false }, 'on the sample, which ran with this skill');
});

test('R9, page-names #r-saved: on the sample it holds four visible counts, bill, tokens, his time and the time, in that order, with data-value, and the verdict, the limit\'s line and #r-etc stand', { skip: SKIP }, async () => {
  const browser = await openPage();
  const { saved } = await readReplay(browser);
  assert.deepEqual(saved.map((count) => count.k), ['bill', 'tokens', 'you', 'time'], 'the counts of #r-saved');
  assert.deepEqual(saved.filter((count) => !count.visible || count.value === null || !Number.isFinite(Number(count.value))), [], 'counts with no figure to see');
  const hidden = await inPage(browser, () => ['#r-verdict', '#r-etc'].filter((selector) => {
    const el = document.querySelector(selector);
    return !window.__visible(el) || !el.innerText.trim();
  }));
  assert.deepEqual(hidden, [], 'not visible, or empty');
  assert.deepEqual(await wrongLimit(browser, await sampleRead()), [], 'the limit\'s line on the sample');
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
    const found = document.querySelectorAll(`details#r-log #totals [data-total="${key}"]`);
    return found.length !== 1 || !Number.isFinite(Number(found[0].getAttribute('data-value') ?? 'none'));
  }), ['calls', 'sent', 'fresh', 'cacheWrite', 'cacheRead', 'output', 'compactions', 'agentCalls', 'cost']);
  assert.deepEqual([...wrong, ...totals.map((key) => `#totals [data-total="${key}"] is not there once with a data-value`)], []);
});

test('R9: what #r-saved prints is the side without the designs less the side with them, as #r-bill has the two', { skip: SKIP }, async () => {
  const browser = await openPage();
  const seen = await readReplay(browser);
  assert.equal(seen.ran, 'skill', 'the sample ran with this skill');
  const wrong = [];
  for (const [k, field] of [['bill', 'bill'], ['tokens', 'tokensUsd'], ['you', 'humanLoad'], ['time', 'time']]) {
    const shown = seen.saved.find((count) => count.k === k)?.value ?? null;
    const difference = Number(billCell(seen, 'other', field) ?? NaN) - Number(billCell(seen, 'ran', field) ?? NaN);
    if (!near(shown, difference)) wrong.push(`saved ${k}: data-value ${shown}, #r-bill gives ${difference}`);
  }
  assert.deepEqual(wrong, []);
});

test('R9: the sample\'s figures are its own log on the side it ran on, and the function\'s ratio for the side without the designs', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#r-saved .count[data-saved]', 'details#r-log #r-bill [data-side]']), []);
  const session = (await sampleModule()).sampleSession();
  const expected = await replayExpected(session.main, Object.values(session.agents));
  assert.equal(expected.side, 'skill', 'control: the sample ran with this skill');
  assert.deepEqual(await wrongReplay(browser, expected), []);
});

test('R9: the replay sets the five designs on, whatever the first block\'s switches say', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#designs input[data-design="planFiles"]', '#r-saved .count[data-saved]']), []);
  const before = await readReplay(browser);
  for (const id of DESIGN_IDS) await setCheck(browser, `#designs input[data-design="${id}"]`, false);
  await sleep(500);
  assert.deepEqual(await readReplay(browser), before, '#replay moved with a switch of the first block');
});

test('R9: #playhead counts the minutes of the session\'s clock, and no figure of #r-saved moves as it moves, while #ticker does', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#replay #playhead', '#replay #ticker', '#r-saved .count[data-saved]']), []);
  const { analyse, workingMinutes } = await replayCore();
  const session = (await sampleModule()).sampleSession();
  const clock = workingMinutes(analyse(session.main, Object.values(session.agents)), 15);
  const max = await inPage(browser, () => Number(document.querySelector('#playhead').max));
  assert.ok(Math.abs(max - clock) <= 1, `#playhead max is ${max}, the session's clock ${clock} minutes`);
  const figures = async () => (await readReplay(browser)).saved.map((count) => [count.k, count.value, count.text]);
  const ticker = () => inPage(browser, () => document.querySelector('#ticker').innerText);
  const seen = [];
  for (const head of [0, Math.round(clock / 2), 'max']) {
    await setRange(browser, '#playhead', head);
    await sleep(300);
    seen.push({ figures: await figures(), ticker: await ticker() });
  }
  assert.deepEqual(seen[0].figures, seen[2].figures, '#r-saved between the start and the end');
  assert.deepEqual(seen[1].figures, seen[2].figures, '#r-saved between the middle and the end');
  assert.equal(new Set(seen.map((at) => at.ticker)).size, 3, 'control: #ticker at the start, the middle and the end');
});

/** What in #replay draws one thing per reply: a canvas, a long run of like elements, or one long drawn path. */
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
    if ((el.getAttribute('d') ?? el.getAttribute('points') ?? '').match(/-?\d+(\.\d+)?/g)?.length >= 100) found.push(`a drawn line of many points (${el.tagName})`);
  }
  return found;
});

test('R9: #replay holds no canvas and no bar per reply, on the sample and on a dropped log of 60 replies', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  assert.deepEqual(await drawings(browser), [], 'on the sample');
  const log = madeLog(t, { contexts: cycles(12, UNDER) });
  await giveLog(browser, log.path, log.replies);
  await setRange(browser, '#playhead', 'max');
  await sleep(300);
  assert.deepEqual(await drawings(browser), [], 'on the dropped log');
});

test('R9, page-names 3: #chart, #tip, #agents, the counters, #hold, #log-badge, #receipt and the held figures are not on the page', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#replay #play']), [], 'control: the replay is there');
  assert.deepEqual(await present(browser, ['#chart', '#tip', '#agents', 'ul.key', '.counters', '#c-sent', '#c-sent-label', '#c-again', '#c-context', '#c-cost', '#c-time',
    '#hold', '#log-badge', '#replay canvas', '#receipt', '[data-held]', '#b-held-label', '#b-says', '#curve', '#limit']), [], 'on the page');
});

test('R9: #r-how names the job\'s work and whether he was there, and links to the first block', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['#r-how [data-job="work"]', '#r-how [data-job="there"]']), []);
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

test('R9, page-names #r-limit at 0: a dropped log that ran with the skill has data-ran="skill", its figures against no skill, and the limit\'s line with data-passed="0" when no log passed the limit', { skip: SKIP }, async (t) => {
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

test('R9: where the designs cost more than they save, as on a short session, the figure comes out under 0', { skip: SKIP }, async (t) => {
  assert.deepEqual(await lacking(await openPage(), ['#r-saved .count[data-saved]', '#r-verdict']), []);
  let log, expected;
  for (const stretches of [2, 3, 4, 5]) {   // 0.4M to 1.1M of content
    log = madeLog(t, { contexts: cycles(stretches, UNDER) });
    expected = await replayExpected(log.form);
    if (expected.saved.bill < -0.01) break;
  }
  assert.ok(expected.saved.bill < -0.01, 'control: the function gives a short session on which the designs cost more (calc-design.md section 5, 0.2M there)');
  const browser = await openWith(t, log);
  await eventually(() => wrongReplay(browser, expected));
  assert.ok(await inPage(browser, () => window.__visible(document.querySelector('#r-verdict'))), 'no sentence in #r-verdict');
});

test('R9, page-names 3: a session too small for the function has data-state="outside", and its three counts carry no data-saved', { skip: SKIP }, async (t) => {
  const log = madeLog(t, { contexts: [3_000, 5_000] });
  const browser = await openPage();
  await giveLog(browser, log.path, log.replies);
  const { analyse } = await replayCore();
  const a = analyse(log.form);
  const minutes = (log.form.end - log.form.start) / 60_000;   // no pause in the made log
  await eventually(async () => {
    const seen = await readReplay(browser);
    const wrong = [];
    for (const [what, value] of [['minutes', minutes], ['dollars of tokens', a.totals.cost]]) {
      if (!seen.saved.some((count) => near(count.value, value))) wrong.push(`no count of #r-saved holds the log's own ${what}, ${value}`);
    }
    if (seen.state !== 'outside') wrong.push(`#replay data-state="${seen.state}", not "outside"`);
    if (seen.saved.length !== 3 || seen.saved.some((count) => count.k !== null || !count.visible)) wrong.push(`#r-saved: ${JSON.stringify(seen.saved)}`);
    return wrong;
  });
  assert.ok(await inPage(browser, () => window.__visible(document.querySelector('#r-verdict'))), 'no sentence in #r-verdict');
});

test('R9, page-names #r-saved: a log with a model of no list price has its four counts, "no figure" for the bill and the tokens, his time and the time as figures, and no $0.00', { skip: SKIP }, async (t) => {
  const log = plainLog(t, { model: 'claude-zeta-9-1' });
  const browser = await openPage();
  await giveLog(browser, log.path, log.replies);
  await eventually(async () => {
    const seen = await readReplay(browser);
    const wrong = [];
    if (seen.state !== 'unpriced') wrong.push(`#replay data-state="${seen.state}", not "unpriced"`);
    const order = seen.saved.map((count) => count.k);
    if (order.join() !== 'bill,tokens,you,time') wrong.push(`#r-saved counts [${order}], not [bill,tokens,you,time]`);
    const at = (k) => seen.saved.find((count) => count.k === k);
    for (const name of ['bill', 'tokens']) {
      const count = at(name);
      if (!count || count.value !== null || !/no figure/i.test(count.text)) wrong.push(`#r-saved ${name}: data-value ${count?.value}, "${count?.text}"`);
    }
    // the made log ran without the skill: the side without the designs is the log's own
    const his = Number(billCell(seen, 'ran', 'humanLoad') ?? NaN) - Number(billCell(seen, 'other', 'humanLoad') ?? NaN);
    if (!near(at('you')?.value, his)) wrong.push(`#r-saved you: data-value ${at('you')?.value}, #r-bill gives ${his}`);
    if (!Number.isFinite(Number(at('time')?.value ?? 'none'))) wrong.push(`#r-saved time: data-value ${at('time')?.value}`);
    return wrong;
  });
  assert.equal(await inPage(browser, () => window.__visible(document.querySelector('#r-limit'))), false, '#r-limit is visible');
  assert.doesNotMatch(await inPage(browser, () => document.querySelector('#replay').innerText), /\$\s?0\.00/, 'a sum of $0.00');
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

test('R5: a log a visitor gives to #log-file is played in place of the sample', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  await dropLog(t, browser);
});

test('R5, page-names 3: #log-name shows the name that sampleSession() returns', { skip: SKIP }, async () => {
  const { name } = (await sampleModule()).sampleSession();
  const browser = await openPage();
  const shown = await inPage(browser, () => document.querySelector('#log-name')?.textContent.replace(/\s+/g, ' ') ?? null);
  assert.ok(shown?.includes(name), `#log-name says "${shown}", not "${name}"`);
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

test('R10 (bar B4): a dropped log leaves the browser by no request', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  assert.ok(browser.requests.some((request) => request.url === PAGE), 'control: the browser\'s requests are recorded, the page\'s own among them');
  browser.requests.length = 0;
  // Waits for #log-name alone: nothing the cut took out, and no part of the replay that is built later.
  await browser.setFiles('#log-file', [longLog(t)]);
  await eventually(async () => {
    const seen = await inPage(browser, () => ({ sample: document.querySelector('#log-name')?.getAttribute('data-sample') ?? null,
      loading: document.body.hasAttribute('data-loading'), error: document.querySelector('#log-error')?.textContent.trim() ?? null }));
    return seen.sample !== 'true' && !seen.loading && !seen.error ? [] : [`the log was not read: ${JSON.stringify(seen)}`];
  });
  await setRange(browser, '#playhead', 'max');
  await sleep(500);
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
  const { workingMinutes } = await replayCore();
  const clock = workingMinutes(await sampleRead(), 15);
  const max = await inPage(browser, () => Number(document.querySelector('#playhead').max));
  assert.ok(Math.abs(max - clock) <= 1, `control: the playhead's end is the session's: max ${max}, the clock ${clock} minutes`);
  const ended = () => inPage(browser, () => document.querySelector('#replay').getAttribute('data-ended'));
  for (const [head, wanted] of [[0, 'false'], [Math.round(clock / 2), 'false'], ['max', 'true'], [Math.floor(clock) - 1, 'false'], ['max', 'true'], [0, 'false']]) {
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
  await giveLog(browser, log.path, log.replies);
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
async function billedByTheLists(log, lists) {
  const browser = await openPage();
  await giveLog(browser, log.paths, log.replies);
  const without = await replayExpected(log.form, log.agents, { lists: {} });
  let shown;
  await eventually(async () => {
    shown = (await readReplay(browser)).saved.find((count) => count.k === 'bill')?.value;
    return shown ? [] : ['#r-saved holds no saved bill'];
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
  await billedByTheLists(log, { starts: [20_005, ...Array(12).fill(12_005)], afters: [] });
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
  await billedByTheLists(log, { starts: [60_005], afters: Array(8).fill(6_005) });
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
    if (form === log.form) await giveLog(browser, log.path, log.replies);
    await check(browser, { name, side: expected.side, withThem, without, cost: analyse(form, agents).totals.cost });
  }
}

test('page-names #r-etc: it holds the share right of the two sides beside "without them" and "with them", no "as it ran", and no minutes of his', { skip: SKIP }, async (t) => {
  await bothSides(t, async (browser, { name, withThem, without }) => {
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

test('page-names, the replay\'s words: the bill\'s small line reads "without them" and "with them" and holds no "as it ran", which the lines of tokens and time keep', { skip: SKIP }, async (t) => {
  await bothSides(t, async (browser, { name, withThem, without, cost }) => {
    await eventually(async () => {
      const bill = await shownText(browser, '#r-saved .count[data-saved="bill"]');
      const wrong = /as it ran/i.test(bill) ? [`${name}: the bill's line holds "as it ran": "${bill}"`] : [];
      for (const [side, one] of [['without them', without], ['with them', withThem]]) {
        const sum = figureBeside(bill, side, DOLLARS);
        if (!sum || Math.abs(Number(sum[1].replace(/,/g, '')) - one.bill) > Math.max(1, 0.01 * one.bill)) wrong.push(`${name}: the bill beside "${side}" is ${sum?.[0] ?? 'not there'}, not ${one.bill.toFixed(2)} USD: "${bill}"`);
      }
      for (const k of ['tokens', 'time']) {
        const line = await shownText(browser, `#r-saved .count[data-saved="${k}"]`);
        if (!/as it ran/i.test(line)) wrong.push(`${name}: the line of ${k} no longer says "as it ran": "${line}"`);
      }
      const tokens = await shownText(browser, '#r-saved .count[data-saved="tokens"]');
      const own = figureBeside(tokens, 'as it ran', DOLLARS);
      if (!own || Math.abs(Number(own[1].replace(/,/g, '')) - cost) > Math.max(1, 0.01 * cost)) wrong.push(`${name}: beside "as it ran" the line of tokens has ${own?.[0] ?? 'no sum'}, the log's own cost is ${cost.toFixed(2)} USD: "${tokens}"`);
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
 * The line of #replay, outside its folded log, that names the session's agent calls, at the session's end, and #ticker's
 * count of agents there.
 */
async function callsLine(browser) {
  await setRange(browser, '#playhead', 'max');
  const { lines, ticker } = await inPage(browser, () => {
    const holders = [...document.querySelectorAll('#replay *')].filter((el) => !el.closest('#r-log') && [...el.childNodes].some((node) => node.nodeType === 3 && /agent calls?/i.test(node.textContent)));
    return { lines: [...new Set(holders.map((el) => el.closest('p, li, div, summary, td') ?? el))].map((el) => el.textContent.replace(/\s+/g, ' ').trim()), ticker: document.querySelector('#ticker')?.textContent ?? '' };
  });
  return { text: lines.join(' '), agents: Number(/(\d+) agents?\b/i.exec(ticker)?.[1]) };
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
  await giveLog(browser, log.paths.slice(0, 1 + logs), [log.form, ...log.agents.slice(0, logs)].reduce((sum, one) => sum + one.calls.length, 0));
  return browser;
}

test('page-names, the replay\'s words: where the agent calls named are more than #ticker\'s agents, the line says how many of them started an agent, in "started an agent", and holds no "left a log" (the sample\'s 2 of 3; a dropped log\'s 2 of 3 with 1 log given)', { skip: SKIP }, async (t) => {
  // 3 calls, of which 1 starts no agent: on the sample every agent's log is there, on the dropped log one of the two.
  for (const [name, open] of [['the sample', openPage], ['a dropped log', () => openCalls(t, { refused: 1, logs: 1 })]]) {
    const browser = await open();             // one browser serves the pages: open each when its turn comes
    await eventually(async () => {
      const { text, agents } = await callsLine(browser);
      if (agents !== 2 || !/agent calls?/i.test(text)) return [`control: ${name}: #ticker counts ${agents} agents, and the line of the calls is "${text}"`];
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
  for (const [name, paths, replies] of [['one log', one.path, one.replies], ['two of three logs', some.paths, some.replies]]) {
    const browser = await openPage();
    await giveLog(browser, paths, replies);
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

test('page-names, the page\'s words for the share right: no text the page shows holds "what you asked for", with design 5 on and switched off', { skip: SKIP }, async () => {
  const browser = await openPage();
  for (const on of [true, false]) {
    await setCheck(browser, '[data-design="planFiles"]', on);
    const text = await openText(browser);
    assert.ok(/check-in/i.test(text) && /compaction/i.test(text), 'control: the words on the share are in the text read');
    assert.deepEqual(text.match(/.{0,80}what you asked for.{0,40}/gi) ?? [], [], `with design 5 ${on ? 'on' : 'off'}`);
  }
});

test('page-names, the page\'s words for the share right: the foot\'s paragraph on the share holds the function\'s 85% (GUESS.KEEP) as an "assumption", its 30 minutes (PICKS.interval), "summary" and a sentence on a plan file after a compaction', { skip: SKIP }, async () => {
  const { GUESS, PICKS } = await calc();
  const kept = `${+(100 * GUESS.KEEP).toFixed(4)}%`, look = `${PICKS.interval} minutes`;      // the two typed by hand in the foot
  const browser = await openPage();
  const paragraphs = await inPage(browser, () => [...document.querySelectorAll('footer p')].filter((p) => window.__visible(p)).map((p) => p.innerText.replace(/\s+/g, ' ').trim()));
  const share = paragraphs.filter((text) => /check-in|share/i.test(text));
  assert.ok(share.length, `no paragraph of the foot speaks of the share: ${JSON.stringify(paragraphs)}`);
  const lacks = (text) => [
    ...[kept, 'assumption', look, 'summary'].filter((words) => !new RegExp(`(?<![\\d.])${words.replaceAll('.', '\\.')}`, 'i').test(text)),
    ...(text.split(/(?<=[.!?])\s+/).some((sentence) => /\bplan\b/i.test(sentence) && /compaction/i.test(sentence)) ? [] : ['a sentence on a plan file and a compaction']),
  ];
  assert.ok(share.some((text) => !lacks(text).length), `the foot's paragraph on the share lacks ${JSON.stringify(share.map(lacks))}: ${JSON.stringify(share)}`);
});

test('page-names 2: the small line of the row "Right at a check-in" is "before you correct it"', { skip: SKIP }, async () => {
  const browser = await openPage();
  const small = await inPage(browser, () => document.querySelector('#slip [data-field="rightAtCheckin"]')?.closest('tr')?.querySelector('th small')?.innerText.replace(/\s+/g, ' ').trim() ?? null);
  assert.equal(small, 'before you correct it');
});

// ---- page-names #r-saved: his time is the third of four counts (after the tests above, whose numbers stand) ----

/** His minutes without the designs less with them, from what replayExpected() gives for the two sides. */
const hisSaved = ({ side, ran, other }) => (side === 'skill' ? other.humanLoad - ran.humanLoad : ran.humanLoad - other.humanLoad);

/** What the count of his time lacks of `minutes` in its data-value. */
async function wrongYou(browser, minutes) {
  const counts = (await readReplay(browser)).saved;
  const found = counts.filter((count) => count.k === 'you');
  if (found.length !== 1) return [`#r-saved has ${found.length} counts with data-saved="you", not 1: [${counts.map((count) => count.k)}]`];
  return near(found[0].value, minutes) ? [] : [`the count of his time has data-value ${found[0].value}, the two sides give ${minutes}`];
}

test('page-names #r-saved, his time: the count "you" is his minutes without the designs less those with them, gives both sides as "without them" and "with them" with no "as it ran", and says whose time it is', { skip: SKIP }, async (t) => {
  await bothSides(t, async (browser, { name, withThem, without }) => {
    const saved = without.humanLoad - withThem.humanLoad;
    const whose = name.startsWith('the sample') ? /\bauthor['’]s\b/i : /\byour\b/i;
    await eventually(async () => {
      const wrong = (await wrongYou(browser, saved)).map((what) => `${name}: ${what}`);
      const count = (await readReplay(browser)).saved.find((one) => one.k === 'you');
      if (!count) return wrong;
      const { text, visible } = count;
      if (!visible) wrong.push(`${name}: the count of his time is hidden`);
      if (![...text.matchAll(DURATION)].some((match) => shows(match, saved))) wrong.push(`${name}: the count of his time does not print ${saved.toFixed(1)} min: "${text}"`);
      for (const [side, one] of [['without them', without], ['with them', withThem]]) {
        const beside = figureBeside(text, side, DURATION);
        if (!beside || !shows(beside, one.humanLoad)) wrong.push(`${name}: his time beside "${side}" is ${beside?.[0] ?? 'not there'}, not ${one.humanLoad.toFixed(1)} min: "${text}"`);
      }
      if (/as it ran/i.test(text)) wrong.push(`${name}: the count of his time holds "as it ran": "${text}"`);
      if (!whose.test(text)) wrong.push(`${name}: the count of his time does not say whose time it is (${whose}): "${text}"`);
      return wrong;
    });
  });
});

test('page-names #r-saved, his time: on a short session where the designs take more of his time than they give back, the count "you" has its data-value under 0', { skip: SKIP }, async (t) => {
  const log = madeLog(t, { contexts: cycles(2, UNDER) });
  const minutes = hisSaved(await replayExpected(log.form));
  assert.ok(minutes < -0.5, `control: the function gives this session more of his time with the designs, ${minutes} min saved`);
  const browser = await openWith(t, log);
  await eventually(() => wrongYou(browser, minutes));
});

test('page-names #r-saved, his time: the count "you" of a dropped log follows #r-there', { skip: SKIP }, async (t) => {
  const log = plainLog(t);
  const there = hisSaved(await replayExpected(log.form)), away = hisSaved(await replayExpected(log.form, [], { there: false }));
  assert.ok(Math.abs(there - away) > 0.5, `control: his time saved differs with him there (${there} min) and away (${away} min)`);
  const browser = await openWith(t, log);
  await eventually(() => wrongYou(browser, there));
  await setCheck(browser, '#r-how input#r-there', false);
  await eventually(() => wrongYou(browser, away));
});

test('page-names, the replay\'s words: where the page was given the log of fewer agents than the calls started, the line of the calls says of how many, in "was given the log", and that the others\' tokens are "not counted"; with each agent\'s log it holds neither phrase', { skip: SKIP }, async (t) => {
  // [the case, how its page opens, the agents started, the logs of agents the page was given]
  const cases = [
    ['1 call of 3 starts none, 1 log of the 2 agents', () => openCalls(t, { refused: 1, logs: 1 }), 2, 1],
    ['each of the 2 calls starts an agent, as many as #ticker counts, 1 log', () => openCalls(t, { logs: 1 }), 2, 1],
    ['the main log alone: each of its 3 calls starts an agent, no agent\'s log', () => openCalls(t, { agents: 3, logs: 0 }), 3, 0],
    ['the sample: 1 call of 3 starts none, each agent\'s log there', openPage, 2, 2],
    ['each of the 2 calls starts an agent, both logs', () => openCalls(t, { logs: 2 }), 2, 2],
  ];
  for (const [name, open, started, given] of cases) {
    const browser = await open();
    await eventually(async () => {
      const { text, agents } = await callsLine(browser);
      if (agents !== started || !/agent calls?/i.test(text)) return [`control: ${name}: #ticker counts ${agents} agents, and the line of the calls is "${text}"`];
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
async function onHow(log, check) {
  const browser = await openPage();
  if (log) await giveLog(browser, log.path, log.replies);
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
    await onHow(log, async (how, browser) => {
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
    await onHow(log, (how) => {
      if (!/tokens of work/i.test(how)) return [`control: ${name}: #r-how names no tokens of work: "${how}"`];
      return /counted once, without the history sent again/i.test(how) ? [] : [`${name}: #r-how does not say what the work is: "${how}"`];
    });
  }
});

test('page-names, how it is counted: the sentence on the side that did not run says the log\'s own figure is multiplied by a "ratio", of the calculation\'s two sides', { skip: SKIP }, async (t) => {
  for (const [name, log] of [['the sample', null], ['a dropped log without the skill', plainLog(t)]]) {
    await onHow(log, (how) => {
      if (!/calculation/i.test(how)) return [`control: ${name}: #r-how does not speak of the calculation: "${how}"`];
      const said = how.split(/(?<=[.!?])\s+/).filter((sentence) => /\bratio\b/i.test(sentence)).join(' ');
      return /calculation/i.test(said) && /\bsides?\b/i.test(said) ? [] : [`${name}: no sentence of #r-how gives a "ratio" of the calculation's two sides: "${how}"`];
    });
  }
});

/** A count's large figure and the two sides of its small line as printed, each a match of `pattern`: [figure, before the arrow, after it]. */
function printed(text, pattern) {
  const [left = '', right = ''] = text.split('→');
  const before = [...left.matchAll(pattern)];
  return [before[0], before.length > 1 ? before.at(-1) : undefined, [...right.matchAll(pattern)][0]];
}
const MONEY = /\$\s?(\d[\d,]*(?:\.\d+)?)/g;
const usdOf = (match) => Number(match[1].replace(/,/g, '')), decimalsOf = (match) => (match[1].split('.')[1] ?? '').length;
/** The minutes of a DURATION's match, and the minutes its last digit stands for. */
const minutesOf = ([, hours, more, alone]) => (alone !== undefined ? Number(alone) : 60 * Number(hours) + Number(more ?? 0));
const unitOf = ([, hours, more, alone]) => (alone !== undefined || more !== undefined ? 1 : 60 / 10 ** (hours.split('.')[1] ?? '').length);

/** What the counts of #r-saved and the bill's row of #r-bill lack of one precision. */
async function wrongPrecision(browser) {
  const counts = (await readReplay(browser)).saved;
  const wrong = [];
  if (counts.map((count) => count.k).join() !== 'bill,tokens,you,time') return [`control: the counts of #r-saved are [${counts.map((count) => count.k)}]`];
  for (const { k, text } of counts) {
    const money = k === 'bill' || k === 'tokens';
    const [figure, one, other] = printed(text, money ? MONEY : DURATION);
    if (!figure || !one || !other) { wrong.push(`control: the figure and two sides of ${k} are not found in "${text}"`); continue; }
    if (money && [one, other].some((side) => decimalsOf(side) !== decimalsOf(figure))) wrong.push(`${k}: the sides are not printed at the precision of ${figure[0]}: ${one[0]} and ${other[0]}`);
    const [value, unit] = money ? [usdOf, 10 ** -decimalsOf(figure)] : [minutesOf, unitOf(figure)];
    if (Math.abs(Math.abs(value(one) - value(other)) - value(figure)) > unit + 1e-9) wrong.push(`${k}: ${one[0]} and ${other[0]} differ by more or less than ${figure[0]}`);
  }
  const bill = await inPage(browser, () => [...document.querySelectorAll('details#r-log #r-bill [data-side][data-field="bill"]')].map((el) => el.textContent.trim()));
  const sides = bill.map((text) => [...text.matchAll(MONEY)][0]);
  if (sides.length !== 2 || sides.includes(undefined)) wrong.push(`control: the bill's row of #r-bill is ${JSON.stringify(bill)}`);
  else if (decimalsOf(sides[0]) !== decimalsOf(sides[1])) wrong.push(`the bill's row of #r-bill prints its sides at two precisions: ${bill.join(' and ')}`);
  return wrong;
}

test('page-names #r-saved: the two sides of a count\'s small line are printed at the precision of its large figure, so that they differ by that figure, and #r-bill prints the bill\'s two sides at one precision', { skip: SKIP }, async (t) => {
  const overSide = madeLog(t, { contexts: cycles(48, UNDER) }), overSaving = madeLog(t, { contexts: cycles(96, UNDER) });
  const [side, saving] = [await replayExpected(overSide.form), await replayExpected(overSaving.form)];
  assert.ok(side.saved.bill < 100 && side.ran.bill >= 100 && side.other.bill < 100, `control: one side over 100 USD, the saving and the other side under: ${[side.saved.bill, side.ran.bill, side.other.bill]}`);
  assert.ok(saving.saved.bill >= 100, `control: a saving on the bill of 100 USD or more: ${saving.saved.bill}`);
  for (const [name, log] of [['the sample', null], ['a dropped log without the skill, one side over 100 USD', overSide], ['a dropped log with over 100 USD saved', overSaving]]) {
    const browser = await openPage();
    if (log) await giveLog(browser, log.path, log.replies);
    await eventually(async () => (await wrongPrecision(browser)).map((what) => `${name}: ${what}`));
  }
});

test('page-names #r-saved, the line of time: where the log has pauses of 15 minutes or more it says they are left out "on both sides" and names the whole span from its first line to its last; with no pause it has no word on pauses', { skip: SKIP }, async (t) => {
  const { analyse, workingMinutes } = await replayCore();
  const session = (await sampleModule()).sampleSession();
  const paused = plainLog(t, { pause: 90 }), plain = plainLog(t);
  const cases = [['the sample', null, analyse(session.main, Object.values(session.agents)), true],
    ['a dropped log with a pause of 90 minutes', paused, analyse(paused.form), true], ['a dropped log with no pause', plain, analyse(plain.form), false]];
  for (const [name, log, a, pauses] of cases) {
    assert.equal(a.minutes - workingMinutes(a, 15) >= 15, pauses, `control: ${name}: ${a.minutes} minutes from first line to last, ${workingMinutes(a, 15)} without the pauses`);
    const browser = await openPage();
    if (log) await giveLog(browser, log.path, log.replies);
    await eventually(async () => {
      const line = await shownText(browser, '#r-saved .count[data-saved="time"]');
      if (!line.includes('→')) return [`control: ${name}: the line of time has no two sides: "${line}"`];
      if (!pauses) return /pause|on both sides/i.test(line) ? [`${name}: the line of time speaks of pauses: "${line}"`] : [];
      const wrong = /\bon both sides\b/i.test(line) ? [] : [`${name}: the line of time does not say "on both sides": "${line}"`];
      if (!/\bfirst line\b[^.;]*\blast\b/i.test(line)) wrong.push(`${name}: the line of time does not name the span from its first line to its last: "${line}"`);
      if (![...line.matchAll(DURATION)].some((match) => shows(match, a.minutes))) wrong.push(`${name}: the line of time does not give the whole span, ${a.minutes} min: "${line}"`);
      return wrong;
    });
  }
});

/** The two sentences of page-names.md:53 on a job under ("below") or over ("above") the rows of `who`, there or away. */
async function markSentences(mark, who, there) {
  const works = Object.values((await calc()).R_JOBS).filter((job) => job.there === there).map((job) => job.work);
  const [size, ran, scaled] = mark === 'below' ? [Math.min(...works), 'from', 'down'] : [Math.max(...works), 'up to', 'up'];
  return `This job is ${mark === 'below' ? 'smaller' : 'larger'} than the jobs the calculation ran with ${who} ${there ? 'there' : 'away'} (${ran} ${size}M). `
    + `Each large figure above rests in part on the ${size}M job's figures, scaled ${scaled} to this job's size, and in part on figures worked out at this job's size.`;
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
  await giveLog(browser, log.path, log.replies);
  for (const there of [true, false]) {
    await setCheck(browser, '#r-how input#r-there', there);
    const wanted = await markSentences(mark, 'you', there);
    await eventually(async () => {
      const how = await shownText(browser, '#r-how');
      return holdsText(how, wanted) ? [] : [`with you ${there ? 'there' : 'away'}: #r-how does not hold "${wanted}": "${how}"`];
    });
  }
}

test('page-names, how it is counted: a job over the calculation\'s rows is said to be larger than the jobs it ran, up to the largest of that kind (5M with you there, 16M away), whose figures each large figure rests on in part, scaled up', { skip: SKIP },
  (t) => holdsMark(t, cycles(260, UNDER), 'above'));

test('page-names, how it is counted: a dropped log\'s job under the calculation\'s rows is said to be smaller than the jobs it ran, from the smallest of that kind (1M with you there, 5M away), whose figures each large figure rests on in part, scaled down', { skip: SKIP },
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
    await onHow(log, async (how, browser) => {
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
    'Your time', 'Right at a check-in', 'before you correct it', 'Calculated, not measured', 'Copy a link to this bill',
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
    inSlip: Boolean(el.closest('#slip')), inTable: Boolean(el.closest('#slip table')), inCounted: Boolean(el.closest('#counted')) }));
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

test('page-names 2: the block is W\'s grid: at 1440 wide the heading, the pay, the job and the switches at the left, #slip at the right from the heading\'s top with #copy-link under it, the two folds under both; at 390 one column in that order', { skip: SKIP }, async () => {
  const browser = await openPage();
  const boxes = () => inPage(browser, () => {
    const el = (selector) => document.querySelector(`section#bill ${selector}`);
    const box = (node) => { if (!node) return null; const { top, bottom, left, right } = node.getBoundingClientRect(); return { top: top + scrollY, bottom: bottom + scrollY, left, right }; };
    const fold = (selector) => box(el(selector)?.closest('details') ?? el(selector));
    const switches = [...document.querySelectorAll('section#bill #designs input[data-design]')].map(box);
    return {
      heading: box(el('#h-bill')), pay: box(el('form#order #pay')), work: box(el('form#order #work')), there: box(el('form#order #there')),
      first: switches[0] ?? null, last: switches.at(-1) ?? null, slip: box(el('#slip')), copy: box(el('#copy-link')), whys: fold('#whys'), questions: fold('#questions'),
      words: [el('#h-bill')?.textContent.replace(/\s+/g, ' ').trim(), el('#copy-link')?.textContent.replace(/\s+/g, ' ').trim()],
      leads: document.querySelectorAll('#bill .lead').length,
    };
  });
  const wide = await boxes();
  assert.deepEqual(Object.keys(wide).filter((name) => wide[name] === null), [], 'not there');
  assert.deepEqual(wide.words, ['Set your pay. See the bill.', 'Copy a link to this bill']);
  assert.equal(wide.leads, 0, '#bill .lead');
  const left = ['heading', 'pay', 'work', 'there', 'first', 'last'];
  assert.deepEqual(left.filter((name) => wide[name].right > wide.slip.left), [], 'not left of #slip');
  for (const [i, name] of left.entries()) if (i && i < 5) assert.ok(wide[name].top >= wide[left[i - 1]].bottom - 1, `${name} does not stand under ${left[i - 1]}`);
  assert.ok(Math.abs(wide.slip.top - wide.heading.top) <= 3, `#slip starts at ${wide.slip.top}, the heading at ${wide.heading.top}`);
  assert.ok(wide.copy.top >= wide.slip.bottom - 1 && wide.copy.left >= wide.slip.left - 2 && wide.copy.right <= wide.slip.right + 2, '#copy-link does not stand under #slip');
  assert.ok(wide.last.bottom <= 900, `the switches end at ${wide.last.bottom} px, past 900`);
  for (const name of ['whys', 'questions']) {
    assert.ok(wide[name].top >= Math.max(wide.last.bottom, wide.copy.bottom) - 1, `${name} does not stand under both columns`);
    assert.ok(Math.abs(wide[name].left - wide.heading.left) <= 4 && Math.abs(wide[name].right - wide.slip.right) <= 4, `${name} is not at the block's width: ${JSON.stringify(wide[name])}`);
  }
  await browser.viewport(390, 844);
  try {
    await openPage();
    const narrow = await boxes();
    const order = ['heading', 'pay', 'work', 'there', 'first', 'last', 'slip', 'copy', 'whys', 'questions'];
    for (const [i, name] of order.entries()) if (i) assert.ok(narrow[name].top >= narrow[order[i - 1]].bottom - 1, `at 390: ${name} does not stand under ${order[i - 1]}`);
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
  assert.deepEqual((await wordsInView(browser)).filter((group) => group.inSlip && !group.inTable && !group.inCounted).map((group) => group.text), ['The bill'], 'what #slip says outside its table and its fold');
});

test('page-names 2: details#counted stands in #slip under the table, closed, "Calculated, not measured", with the sentence on the equation, the link "Which ones" and #slip-note in it', { skip: SKIP }, async () => {
  const browser = await openPage();
  const seen = await inPage(browser, () => {
    const fold = document.querySelector('#slip details#counted'), table = document.querySelector('#slip table');
    if (!fold) return null;
    const words = (said) => said.replace(/\s+/g, ' ').trim();
    const link = [...fold.querySelectorAll('a')].find((a) => words(a.textContent) === 'Which ones');
    return { open: fold.open, summary: words(fold.querySelector(':scope > summary')?.textContent ?? ''), said: words(fold.textContent),
      href: link?.getAttribute('href') ?? null, note: Boolean(fold.querySelector('#slip-note')),
      under: Boolean(table) && !table.contains(fold) && Boolean(table.compareDocumentPosition(fold) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  assert.notEqual(seen, null, 'no details#counted in #slip');
  assert.deepEqual([seen.open, seen.summary, seen.note, seen.under], [false, 'Calculated, not measured', true, true], 'open, its summary, #slip-note in it, under the table');
  const sentence = 'This comes from the equation, not from runs side by side, and the columns of no skill, the light skill and the heavy skill are partly guesses.';
  assert.ok(seen.said.includes(sentence), `the fold says "${seen.said}"`);
  assert.match(seen.href ?? '', /CALCULATION\.md#how-a-number-was-picked$/, 'the link "Which ones"');
});

test('page-names 2: #slip-note in details#counted holds one [data-note] line per fact of the rows shown, mark, line and one-session, and is empty when none holds', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await lacking(browser, ['details#counted #slip-note']), [], 'no #slip-note in the fold');
  // [the job in M, he is there]
  const jobs = [[5, true], [16, false], [16, true], [0.5, true], [8, false]];
  const facts = [];
  for (const [work, there] of jobs) {
    const rows = Object.values(await rowsAt({ work, there }));
    const sizes = [...new Set(rows.flatMap((row) => row.lineBetween ?? []))];
    facts.push({ work, there, sizes, kinds: [...(sizes.length ? ['line'] : []), ...(rows.some((row) => row.mark === 'below' || row.mark === 'above') ? ['mark'] : []), ...(work > 5 ? ['one-session'] : [])] });
  }
  assert.deepEqual(facts.map((fact) => fact.kinds), [[], ['one-session'], ['mark', 'one-session'], ['line', 'mark'], ['line', 'one-session']], 'control: the facts of the rows at these jobs');
  for (const { work, there, sizes, kinds } of facts) {
    await setRange(browser, '#work', work);
    await setCheck(browser, '#there', there);
    await eventually(async () => {
      const seen = await inPage(browser, () => {
        const note = document.querySelector('#slip-note');
        return { said: note.textContent.replace(/\s+/g, ' ').trim(), lines: [...note.querySelectorAll('[data-note]')].map((el) => [el.dataset.note, el.textContent.replace(/\s+/g, ' ').trim()]) };
      });
      const at = `at ${work}M, there: ${there}`;
      const has = seen.lines.map(([kind]) => kind).sort();
      if (has.join() !== kinds.join()) return [`${at}: #slip-note has the lines [${has}], not [${kinds}]: "${seen.said}"`];
      if (!kinds.length) return seen.said ? [`${at}: #slip-note is not empty: "${seen.said}"`] : [];
      const line = (kind) => seen.lines.find(([name]) => name === kind)?.[1].replaceAll('’', "'") ?? '';
      const wrong = [];
      if (kinds.includes('mark') && !line('mark').includes("counted on the nearest counted job's figures per 1M")) wrong.push(`${at}: the line of the mark says "${line('mark')}"`);
      // a size in million tokens of work may be printed as "0.44M" or "440k"
      if (kinds.includes('line')) for (const size of sizes) if (!countsIn(line('line')).some((count) => Math.abs(count - size * 1e6) <= size * 1e4)) wrong.push(`${at}: the line of the sizes lacks ${size}M: "${line('line')}"`);
      return wrong;
    });
  }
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
