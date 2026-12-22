// The one page at the launch link: SPEC-12.md R1, R2, R3, R4, R5, R7, R11, R13 and R15, and the names of
// page-names.md (1 calc-core.mjs, 2 the page as a check reads it, 3 the sample). A title names the one it checks.
// The browser tests drive an installed Edge, Chrome or Chromium (cdp.mjs) and are skipped, with a line that says
// so, when none is found.
//   SITE_DIR   the folder of the page, else site/. calc-core.mjs is the one in that folder's parent.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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

const SETUPS = ['noskill', 'skill'];
const FIELDS = ['humanLoad', 'time', 'accuracy', 'bill', 'humanUsd', 'tokensUsd'];   // the order of the rows
const DESIGN_IDS = ['division', 'selfManaging', 'compaction', 'direction', 'planFiles'];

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
  started ??= launch().then(async (browser) => {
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
    if (Date.now() > until) assert.fail(wrong.join('\n'));
    await sleep(100);
  }
}

/** Sets a range and fires what a visitor's drag fires; returns the value the range then holds. 'max' is its last. */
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

// ---- the bill ----

const readCells = (browser) => inPage(browser, () => [...document.querySelectorAll('#bill [data-setup][data-field]')].map((el) => {
  const box = el.getBoundingClientRect();
  return { setup: el.dataset.setup, field: el.dataset.field, value: el.getAttribute('data-value'), text: el.innerText.trim(),
    visible: window.__visible(el), top: box.top, bottom: box.bottom, left: box.left, right: box.right };
}));

const near = (text, expected) => text !== null && text !== ''
  && Math.abs(Number(text) - expected) <= 1e-9 * Math.abs(expected);

/** What of the twelve cells is missing, doubled or not what compute() gives. */
function wrongCells(cells, expected) {
  const wrong = [];
  for (const setup of SETUPS) {
    for (const field of FIELDS) {
      const found = cells.filter((cell) => cell.setup === setup && cell.field === field);
      const where = `#bill [data-setup="${setup}"][data-field="${field}"]`;
      if (found.length !== 1) wrong.push(`${where}: ${found.length} elements, not 1`);
      else if (!near(found[0].value, expected[setup][field])) wrong.push(`${where}: data-value ${found[0].value}, compute() gives ${expected[setup][field]}`);
    }
  }
  return wrong;
}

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

// ---- a visitor's log ----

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

/** Gives the long log to #log-file and waits until the page shows it: 7 replies, not the sample. */
async function dropLog(t, browser) {
  await browser.setFiles('#log-file', [longLog(t)]);
  await eventually(async () => {
    const seen = await inPage(browser, () => ({
      sample: document.querySelector('#log-name')?.getAttribute('data-sample') ?? null,
      loading: document.body.hasAttribute('data-loading'),
      calls: document.querySelector('[data-total="calls"]')?.getAttribute('data-value') ?? null,
      error: document.querySelector('#log-error')?.textContent ?? null,
    }));
    return seen.sample !== 'true' && !seen.loading && seen.calls === '7' ? []
      : [`the page does not show the log of 7 replies: #log-name data-sample=${seen.sample}, [data-total="calls"] ${seen.calls}, data-loading ${seen.loading}, #log-error "${seen.error}"`];
  });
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

test('R2: the first main > section is #bill, and the player stands in the second, directly under it', { skip: SKIP }, async () => {
  const browser = await openPage();
  const wrong = await inPage(browser, () => {
    const [first, second] = document.querySelectorAll('main > section');
    const found = [];
    if (first?.id !== 'bill') found.push(`main > section number 1 is ${first ? `section#${first.id}` : 'not there'}, not section#bill`);
    for (const selector of ['#replay', '#replay #play', '#replay #playhead', '#replay #chart', '#log-name', '#log-folder', '#log-file', '#back']) {
      if (!second?.matches(selector) && !second?.querySelector(selector)) found.push(`main > section number 2 holds no ${selector}`);
    }
    if (first && second && second.getBoundingClientRect().top < first.getBoundingClientRect().bottom - 1) found.push('section number 2 does not stand under section number 1');
    return found;
  });
  assert.deepEqual(wrong, [], 'the order of the sections');
});

test('R2: #designs stands after #replay in the document', { skip: SKIP }, async () => {
  const browser = await openPage();
  const wrong = await inPage(browser, () => {
    const replay = document.querySelector('#replay'), designs = document.querySelector('#designs');
    if (!replay) return 'no #replay';
    if (!designs) return 'no #designs';
    return replay.compareDocumentPosition(designs) === Node.DOCUMENT_POSITION_FOLLOWING ? '' : '#designs does not stand after #replay';
  });
  assert.equal(wrong, '');
});

test('R2, page-names 2: at 1440x900 #pay lies in the first 900 px and the top of #replay in the first 1,800 px', { skip: SKIP }, async () => {
  const browser = await openPage();
  const [pay, replay] = await inPage(browser, () => ['#pay', '#replay'].map((selector) => {
    const el = document.querySelector(selector);
    if (!window.__visible(el)) return null;   // a hidden element has a box at 0, which would be inside every bound
    const box = el.getBoundingClientRect();
    return { top: box.top + scrollY, bottom: box.bottom + scrollY };
  }));
  assert.ok(pay, '#pay is not visible');
  assert.ok(replay, '#replay is not visible');
  assert.ok(pay.bottom <= 900, `#pay ends at ${pay.bottom} px, past 900`);
  assert.ok(replay.top <= 1800, `#replay starts at ${replay.top} px, past 1800`);
});

test('page-names 2: input[data-design], #links, #loss, [data-plain], [data-result], [data-loses], #setups and #whys are not on the page', { skip: SKIP }, async () => {
  const browser = await openPage();
  const found = await inPage(browser, (selectors) => selectors.flatMap((selector) => {
    const count = document.querySelectorAll(selector).length;
    return count ? [`${selector}: ${count}`] : [];
  }), ['input[data-design]', '#links', '#loss', '[data-plain]', '[data-result]', '[data-loses]', '#setups', '#whys']);
  assert.deepEqual(found, [], 'on the page, where page-names.md says they are not');
});

test('page-names 2: #log-error, #missing, [data-total], #receipt, [data-question] and #sessions stay on the page', { skip: SKIP }, async () => {
  const browser = await openPage();
  const missing = await inPage(browser, (selectors) => selectors.filter((selector) => !document.querySelector(selector)),
    ['#log-error', '#missing', '[data-total]', '#receipt', '[data-question]', '#sessions']);
  assert.deepEqual(missing, [], 'not on the page any more');
});

// ---- R3, R7: the bill ----

test('R7 (bar B7): at #pay 40 and #size 3 the twelve cells hold in data-value what compute({ pay: 40, size: 1000 }) gives', { skip: SKIP }, async () => {
  const expected = (await calc()).compute({ pay: 40, size: 1000 }).setups;
  const browser = await openPage();
  assert.deepEqual(wrongCells(await readCells(browser), expected), [], 'the twelve cells');
});

test('R7, page-names 2: #pay is a range from 10 to 200 that opens at 40, #size one from 1 to 4 that opens at 3', { skip: SKIP }, async () => {
  const browser = await openPage();
  const ranges = await inPage(browser, () => ['#pay', '#size'].map((selector) => {
    const input = document.querySelector(selector);
    return input && { type: input.type, min: input.min, max: input.max, value: input.value };
  }));
  assert.deepEqual(ranges, [{ type: 'range', min: '10', max: '200', value: '40' }, { type: 'range', min: '1', max: '4', value: '3' }]);
});

test('R7, page-names 2: two columns, "No skill" and "This skill", with rows humanLoad, time, accuracy, bill, humanUsd, tokensUsd', { skip: SKIP }, async () => {
  const browser = await openPage();
  const cells = await readCells(browser);
  assert.deepEqual([...new Set(cells.map((cell) => cell.setup))].sort(), [...SETUPS], 'the setups the bill has a column of');
  const column = (setup) => cells.filter((cell) => cell.setup === setup);
  for (const setup of SETUPS) {
    assert.deepEqual(column(setup).map((cell) => cell.field), FIELDS, `the fields of ${setup} in the document`);
    column(setup).slice(1).forEach((cell, i) => assert.ok(cell.top > column(setup)[i].top + 1, `${setup}: the row of ${cell.field} does not stand under the row of ${column(setup)[i].field}`));
  }
  column('noskill').forEach((left, i) => {
    const right = column('skill')[i];
    assert.ok(Math.min(left.bottom, right.bottom) > Math.max(left.top, right.top), `${left.field}: the two cells are not in one row`);
    assert.ok(Math.max(left.left, right.left) >= Math.min(left.right, right.right) - 1, `${left.field}: the two cells are not in two columns`);
  });
  const words = (await inPage(browser, () => document.querySelector('#bill').innerText)).toLowerCase().replace(/\s+/g, ' ');
  assert.ok(words.includes('no skill') && words.includes('this skill'), '#bill does not say "No skill" and "This skill"');
});

test('R3: the twelve cells are visible, and the text of humanLoad and time is in hours, for no skill and this skill', { skip: SKIP }, async () => {
  const expected = (await calc()).compute({ pay: 40, size: 1000 }).setups;
  const browser = await openPage();
  const cells = await readCells(browser);
  const wrong = [];
  for (const setup of SETUPS) {
    for (const field of FIELDS) {
      const cell = cells.find((c) => c.setup === setup && c.field === field);
      if (!cell?.visible) { wrong.push(`${setup} ${field}: ${cell ? 'not visible' : 'no cell'}`); continue; }
      if (field !== 'humanLoad' && field !== 'time') continue;
      const hours = expected[setup][field] / 60, said = hoursIn(cell.text);
      // "rounded for the eye": to within half an hour or 5%, which minutes and days are far outside of.
      if (said === null || Math.abs(said - hours) > Math.max(0.5, 0.05 * hours)) wrong.push(`${setup} ${field}: the text is "${cell.text}", the figure is ${hours.toFixed(2)} hours`);
    }
  }
  assert.deepEqual(wrong, [], 'the human\'s time beside the bill');
});

test('R7: the twelve cells follow the sliders, #pay set to 100 and then #size to 2 (a job of 100M)', { skip: SKIP }, async () => {
  const { compute } = await calc();
  const atOpening = compute({ pay: 40, size: 1000 }).setups;
  const dearer = compute({ pay: 100, size: 1000 }).setups;
  const smaller = compute({ pay: 100, size: 100 }).setups;
  assert.notEqual(dearer.noskill.humanUsd, atOpening.noskill.humanUsd, 'control: the pay changes the figures');
  assert.notEqual(smaller.noskill.tokensUsd, dearer.noskill.tokensUsd, 'control: the size changes the figures');
  const browser = await openPage();
  assert.equal(await setRange(browser, '#pay', 100), '100');
  await eventually(async () => wrongCells(await readCells(browser), dearer));
  assert.equal(await setRange(browser, '#size', 2), '2');
  await eventually(async () => wrongCells(await readCells(browser), smaller));
});

// ---- R4: the designs ----

const readRows = (browser) => inPage(browser, () => [...document.querySelectorAll('#designs [data-design]')].map((el) => {
  const figures = el.querySelectorAll('[data-figure]');
  const box = el.getBoundingClientRect();
  return { id: el.dataset.design, figure: figures.length === 1 ? figures[0].textContent.replace(/\s+/g, ' ').trim() : `${figures.length} [data-figure]`,
    percentages: [...new Set(el.textContent.match(/\d+(\.\d+)?\s*%/g))], visible: window.__visible(el) && window.__visible(figures[0]), top: box.top, bottom: box.bottom };
}));

test('R4, page-names 2: #designs holds five [data-design] rows in the order of number, each with DESIGNS[i].figure in its [data-figure]', { skip: SKIP }, async () => {
  const { DESIGNS } = await calc();
  const browser = await openPage();
  const rows = await readRows(browser);
  assert.deepEqual(rows.map((row) => row.id), DESIGN_IDS, 'the rows of #designs');
  assert.deepEqual(rows.map((row) => row.figure), DESIGNS.map((design) => design.figure ?? 'DESIGNS has no figure'), 'the text of each [data-figure]');
  assert.deepEqual(rows.filter((row) => !row.visible).map((row) => row.id), [], 'rows that are not visible');
  rows.slice(1).forEach((row, i) => assert.ok(row.top >= rows[i].bottom - 1, `${row.id} does not stand under ${rows[i].id}`));
});

test('R4, page-names 2: #designs holds no input', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.equal(await inPage(browser, () => document.querySelector('#designs')?.querySelectorAll('input').length ?? 'no #designs'), 0);
});

test('R4: a row of #designs holds no percentage but its own of 27%, 9%, 11% and 40%, and design 5\'s row 31%, 33%, 27%, 70% and 35%', { skip: SKIP }, async () => {
  const browser = await openPage();
  const rows = await readRows(browser);
  assert.deepEqual(rows.map((row) => row.percentages), [['27%'], ['9%'], ['11%'], ['40%'], ['31%', '33%', '27%', '70%', '35%']], 'the percentages of the five rows');
  const all = await inPage(browser, () => [...new Set(document.querySelector('#designs').textContent.match(/\d+(\.\d+)?\s*%/g))]);
  assert.deepEqual(all, ['27%', '9%', '11%', '40%', '31%', '33%', '70%', '35%'], 'the percentages of #designs, what stands outside the rows included');
});

test('R4, page-names 1: DESIGNS[i].figure is the README\'s result line, 27%, 9%, 11% and 40% lower for designs 1 to 4', async () => {
  const lines = readFileSync(join(ROOT, 'README.md'), 'utf8').split(/\r?\n/);
  const results = lines.flatMap((line, i) => /^\*\*[1-5]\. /.test(line) ? [lines.slice(i + 1).find((next) => next.trim()).replaceAll('**', '').trim()] : []);
  assert.equal(results.length, 5, 'the README has five designs');
  const { DESIGNS } = await calc();
  assert.deepEqual(DESIGNS.map((design) => design.figure), results);
  [27, 9, 11, 40].forEach((percent, i) => assert.ok(DESIGNS[i].figure.startsWith(`Token price ${percent}% lower`), `design ${i + 1}: ${DESIGNS[i].figure}`));
});

test('R4, page-names 1: calc-core.mjs exports no computeDesigns, LINKS, DESIGN_SIZE or JOB_CONTENT', async () => {
  const module = await calc();
  assert.deepEqual(['computeDesigns', 'LINKS', 'DESIGN_SIZE', 'JOB_CONTENT'].filter((name) => name in module), []);
});

test('page-names 1: DESIGNS is five rows { id, number, name, figure } with no moves, changes or why', async () => {
  const { DESIGNS } = await calc();
  assert.deepEqual(DESIGNS.map((design) => [design.id, design.number]), DESIGN_IDS.map((id, i) => [id, i + 1]));
  for (const design of DESIGNS) {
    assert.deepEqual(['name', 'figure'].filter((key) => typeof design[key] !== 'string' || !design[key]), [], `${design.id} lacks`);
    assert.deepEqual(['moves', 'changes', 'why'].filter((key) => key in design), [], `${design.id} still holds`);
  }
});

test('page-names 1: the exports that stay are there, and compute() opens at pay 40 and size 1000 with six figures a setup', async () => {
  const module = await calc();
  const stay = ['compute', 'DESIGNS', 'DATA', 'README_RIGHT', 'GUESS', 'MODEL_PRICE', 'modelPrice', 'QUESTIONS', 'questionsOf',
    'SETUP_IDS', 'SETUP_NAMES', 'SETUPS', 'FLAT', 'riseAt', 'evaluate', 'resultOf', 'setupsWith', 'hourOf', 'REDONE'];
  assert.deepEqual(stay.filter((name) => !(name in module)), [], 'exports that are gone');
  const { setups } = module.compute();
  assert.deepEqual(setups, module.compute({ pay: 40, size: 1000 }).setups, 'compute() is not compute({ pay: 40, size: 1000 })');
  for (const setup of ['noskill', 'light', 'heavy', 'skill']) {
    assert.deepEqual(['tokensUsd', 'humanUsd', 'bill', 'humanLoad', 'time', 'accuracy'].filter((field) => !Number.isFinite(setups[setup]?.[field])), [], `${setup} lacks`);
    assert.ok(setups[setup].accuracy >= 0 && setups[setup].accuracy <= 1, `${setup}: accuracy ${setups[setup].accuracy} is not from 0 to 1`);
  }
});

// ---- R5 and page-names 3: the player and its sample ----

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

// ---- R11, R13, R15 ----

/** What of the figure for a session "held at 250k" a visitor can see. */
const heldSeen = (browser) => inPage(browser, () => {
  const found = ['#hold', '[data-held]', '#b-held-label', '#b-says', '#curve', '#limit']
    .filter((selector) => [...document.querySelectorAll(selector)].some(window.__visible));
  const labels = [...(document.querySelector('#hold')?.labels ?? [])];
  return labels.some(window.__visible) ? [...found, 'the label of #hold'] : found;
});

test('R11: #hold, its label, [data-held], #b-held-label, #b-says, #curve and #limit are not visible on the sample', { skip: SKIP }, async () => {
  const browser = await openPage();
  assert.deepEqual(await heldSeen(browser), [], 'visible at the opening');
  await setRange(browser, '#playhead', 'max');
  await sleep(300);
  assert.deepEqual(await heldSeen(browser), [], 'visible with the replay at its end');
});

test('R11: a visitor\'s log that passes 250k brings none of the held figures into view', { skip: SKIP }, async (t) => {
  const browser = await openPage();
  await dropLog(t, browser);
  assert.deepEqual(await heldSeen(browser), [], 'visible after the log was read');
  await setRange(browser, '#playhead', 'max');
  await sleep(300);
  assert.deepEqual(await heldSeen(browser), [], 'visible with the replay at its end');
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
