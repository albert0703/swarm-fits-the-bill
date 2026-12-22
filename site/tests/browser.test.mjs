// The bars of the page's spec that need a browser: P1 (the calculation), P2 (the replay of a log), P3 (the log
// stays), P4 (the picture), P6 (opened from a folder) and P7 (the keyboard). They drive an installed Edge, Chrome
// or Chromium (cdp.mjs) and are skipped, with a line that says so, when none is found.
//   SITE_LOGS  paths of main logs of real sessions for P2, separated by `;`
//   SITE_DIR   a folder to test in place of site/
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DESIGNS, MODEL_PRICE, SETUP_IDS, computeDesigns } from '../../calc-core.mjs';
import { PRICES } from '../src/replay-core.mjs';          // the price table only: the counting below is this file's own
import { findBrowser, launch, sleep } from './cdp.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SITE = process.env.SITE_DIR ? resolve(process.env.SITE_DIR) : join(ROOT, 'site');
const PAGE = pathToFileURL(join(SITE, 'index.html')).href;
const SKIP = findBrowser() ? false : 'no Edge, Chrome or Chromium found (set SITE_BROWSER to its path)';
if (SKIP) console.log(`browser tests skipped: ${SKIP}`);

// What two of the data-total values count, where page-interface.md says "totals of the log shown".
// 'all': over the files given, the main log and its agents' logs. 'main': the main log alone.
const COMPACTIONS_OF = 'all';
const AGENT_CALLS_OF = 'all';

// ---- the page ----

async function onPage(run, { url = PAGE, before, limit } = {}) {
  const browser = await launch({ limit });
  try {
    if (before) await browser.beforeScripts(before);
    await browser.viewport(1440, 900);
    await browser.open(url);
    await browser.waitFor('document.body?.dataset.ready === "true"', { timeout: 60_000 })
      .catch(() => assert.fail(`no body[data-ready="true"] after 60 s; console: ${browser.errors.join(' | ') || 'no error'}`));
    await run(browser);
  } finally {
    await browser.close();
  }
}

/** Runs check until it returns no complaint, for a page that updates a moment after an event. */
async function eventually(check, timeout = 30_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const wrong = await check();
    if (!wrong.length) return;
    if (Date.now() > until) assert.fail(wrong.join('\n'));
    await sleep(50);
  }
}

const near = (text, expected) => text !== null && text !== undefined && text !== ''
  && Math.abs(Number(text) - expected) <= 1e-9 * Math.abs(expected);

// ---- logs written by the test ----

let clock = Date.parse('2026-02-03T08:00:00Z');
const stamp = () => new Date(clock += 7000).toISOString();

/** A reply of the model: usage is [input, written for 5 minutes, written for an hour, read from the cache, output]. */
function reply(id, [input, write5m, write1h, read, output], { model = 'claude-opus-5-6', content = [{ type: 'text', text: 'ok' }], ...rest } = {}) {
  return {
    type: 'assistant', timestamp: stamp(), ...rest,
    message: {
      id, model, role: 'assistant', content,
      usage: {
        input_tokens: input, cache_creation_input_tokens: write5m + write1h, cache_read_input_tokens: read, output_tokens: output,
        cache_creation: { ephemeral_5m_input_tokens: write5m, ephemeral_1h_input_tokens: write1h },
      },
    },
  };
}
const human = (text, rest = {}) => ({ type: 'user', timestamp: stamp(), origin: { kind: 'human' }, ...rest, message: { role: 'user', content: text } });
const agentStart = (id, type = 'general-purpose', description = 'a piece') => ({ type: 'tool_use', id, name: 'Agent', input: { subagent_type: type, description, prompt: description } });
const agentStarted = (toolUse, agentId, rest = {}) => ({
  type: 'user', timestamp: stamp(), ...rest,
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolUse, content: 'started' }] },
  toolUseResult: { status: 'async_launched', agentId },
});
const boundary = (rest = {}) => ({ type: 'system', subtype: 'compact_boundary', timestamp: stamp(), ...rest, compactMetadata: { trigger: 'auto', preTokens: 30000, postTokens: 12000 } });

/** Writes <name>.jsonl and <name>/subagents/<path>.jsonl in a new temp folder; returns the paths, the main log first.
 *  Each line gets the sessionId of its session, the main log's name, as Claude Code writes it. */
function writeSession(t, name, main, agents) {
  const dir = mkdtempSync(join(tmpdir(), 'site-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (path, records) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, records.map((record) => JSON.stringify({ sessionId: name, ...record })).join('\n') + '\n');
    return path;
  };
  return [write(join(dir, `${name}.jsonl`), main),
    ...Object.entries(agents).map(([path, records]) => write(join(dir, name, 'subagents', `${path}.jsonl`), records))];
}

/** A main log that starts two agents, and the logs of the two. */
function smallSession(t) {
  const side = (agentId) => ({ isSidechain: true, agentId });
  return writeSession(t, '11111111-2222-3333-4444-555555555555', [
    human('Add a limit to the server'),
    reply('m1', [3000, 0, 20000, 0, 10]),                 // one reply on three lines: its last usage counts
    reply('m1', [3000, 0, 20000, 0, 900], { content: [agentStart('t1')] }),
    reply('m1', [3000, 0, 20000, 0, 900], { content: [agentStart('t2')] }),
    agentStarted('t1', 'a1'),
    agentStarted('t2', 'a2'),
    reply('s1', [5000, 0, 0, 0, 5000], { model: '<synthetic>' }),
    reply('z1', [0, 0, 0, 0, 0]),
    reply('m2', [4, 1500, 0, 23000, 700]),
    boundary(),
    reply('m3', [6, 0, 9000, 12000, 1100]),
    reply('m4', [2, 800, 0, 21006, 450]),
  ], {
    'agent-a1': [reply('a1r1', [5, 11000, 0, 0, 300], side('a1')), reply('a1r2', [2, 2500, 0, 11005, 600], side('a1'))],
    'more/agent-a2': [reply('a2r1', [4, 9000, 0, 3000, 250], side('a2')), reply('a2r2', [1, 700, 0, 12004, 80], side('a2'))],
  });
}

// ---- a count of its own over the files, with nothing of log-core.mjs ----

const FREE = { input: 0, output: 0, read: 0 };
function priceFor(model, context) {
  const m = /(opus|fable|mythos|sonnet|haiku)-(\d)(?:-(\d{1,2}))?(?!\d)/.exec(model);
  if (!m) return FREE;
  const family = m[1] === 'mythos' ? 'Fable' : m[1][0].toUpperCase() + m[1].slice(1);
  const name = `${family} ${m[2]}${m[3] && m[3] !== '0' ? `.${m[3]}` : ''}`;
  if (name === 'Haiku 5.5' && context > 100000) return { input: 0.5, output: 2.5, read: 0.05 };
  return PRICES[name] ?? FREE;
}

function countLogs(paths) {
  const replies = new Map();                 // message id -> the model and the last usage of the reply
  const compactions = { main: 0, all: 0 };
  const agentCalls = { main: new Set(), all: new Set() };
  for (const [index, path] of paths.entries()) {
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      let o;
      try { o = JSON.parse(line); } catch { continue; }
      if (o.type === 'system' && o.subtype === 'compact_boundary') {
        compactions.all += 1;
        if (index === 0) compactions.main += 1;
      }
      const m = o.message;
      if (o.type !== 'assistant' || !m || m.model === '<synthetic>') continue;
      for (const block of Array.isArray(m.content) ? m.content : []) {
        if (block.type !== 'tool_use' || (block.name !== 'Agent' && block.name !== 'Task')) continue;
        agentCalls.all.add(block.id);
        if (index === 0) agentCalls.main.add(block.id);
      }
      if (m.usage) replies.set(m.id ?? o.uuid, { model: m.model ?? '', usage: m.usage });
    }
  }
  const s = { calls: 0, sent: 0, fresh: 0, cacheWrite: 0, cacheRead: 0, output: 0, compactions: compactions[COMPACTIONS_OF], agentCalls: agentCalls[AGENT_CALLS_OF].size, cost: 0 };
  for (const { model, usage } of replies.values()) {
    const fresh = usage.input_tokens ?? 0, write = usage.cache_creation_input_tokens ?? 0, read = usage.cache_read_input_tokens ?? 0;
    const output = usage.output_tokens ?? 0, hour = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const sent = fresh + write + read;
    if (sent + output === 0) continue;
    s.calls += 1; s.sent += sent; s.fresh += fresh; s.cacheWrite += write; s.cacheRead += read; s.output += output;
    const p = priceFor(model, sent);
    s.cost += (fresh * p.input + (write - hour) * 1.25 * p.input + hour * 2 * p.input + read * p.read + output * p.output) / 1e6;
  }
  return s;
}

// ---- loading a log ----

// Records the times of the frames, and when body[data-loading] is gone again, from before the files are chosen.
const WATCH_LOAD = `new Promise((started) => {
  const L = window.__load = { start: null, end: null, seen: false, frames: [] };
  document.querySelector('#log-file').addEventListener('change', () => { L.start ??= performance.now(); }, { capture: true });
  new MutationObserver(() => {
    L.seen = true;
    L.end = document.body.hasAttribute('data-loading') ? null : performance.now();
  }).observe(document.body, { attributes: true, attributeFilter: ['data-loading'] });
  const tick = () => {
    L.frames.push(performance.now());
    if (L.frames.length === 2) started(true);
    if (L.end === null || performance.now() < L.end + 2500) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})`;

/** Chooses the files in #log-file and waits for the page to have read them. */
async function load(browser, paths) {
  await browser.evaluate(WATCH_LOAD);
  await browser.setFiles('#log-file', paths);
  const why = async () => `#log-error: "${await browser.evaluate('document.querySelector("#log-error")?.textContent ?? ""')}"; console: ${browser.errors.join(' | ') || 'no error'}`;
  await browser.waitFor('window.__load.seen', { timeout: 60_000 })
    .catch(async () => assert.fail(`body never had data-loading after the files were chosen; ${await why()}`));
  await browser.waitFor('window.__load.end !== null', { timeout: 300_000, interval: 100 })
    .catch(async () => assert.fail(`body still has data-loading; ${await why()}`));
}

/** The longest time between two frames while the page read, and in the 2 s after. */
async function frameGaps(browser) {
  await sleep(2600);
  return browser.evaluate(`(() => {
    const { start, end, frames } = window.__load;
    let during = 0, after = 0;
    for (let i = 1; i < frames.length; i++) {
      const from = frames[i - 1], to = frames[i], gap = to - from;
      if (to > start && from < end) during = Math.max(during, gap);
      else if (from >= end && from < end + 2000) after = Math.max(after, gap);
    }
    return { during: Math.round(during), after: Math.round(after), took: Math.round(end - start) };
  })()`);
}

const readTotals = (browser) => browser.evaluate(
  `Object.fromEntries([...document.querySelectorAll('[data-total]')].map((e) => [e.dataset.total, e.getAttribute('data-value')]))`);

function compareTotals(shown, expected) {
  return Object.entries(expected)
    .filter(([name, value]) => (name === 'cost' ? !near(shown[name], value) : shown[name] === undefined || shown[name] === '' || Number(shown[name]) !== value))
    .map(([name, value]) => `data-total="${name}": the page has ${shown[name]}, the files hold ${value}`);
}

const missingShown = (browser) => browser.evaluate(`(() => {
  const e = document.querySelector('#missing');
  return e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' ? e.getAttribute('data-value') : null;
})()`);

/**
 * Loads the files, then checks the totals. The gaps between frames are printed, and checked when SITE_LOGS is set: they are a
 * measure of a quiet PC, and a machine that runs other tests beside this one breaks them with a page that is right.
 */
async function replayOf(label, paths, expected) {
  await onPage(async (browser) => {
    await load(browser, paths);
    const gaps = await frameGaps(browser);
    console.log(`P2 ${label}: ${paths.length} files read in ${gaps.took} ms; longest frame gap ${gaps.during} ms while reading, ${gaps.after} ms in the 2 s after`);
    await eventually(async () => compareTotals(await readTotals(browser), expected));
    if (!REAL_LOGS.length) return;
    assert.ok(gaps.during <= 1000, `a gap of ${gaps.during} ms between two frames while the log was read (at most 1000)`);
    assert.ok(gaps.after <= 100, `a gap of ${gaps.after} ms between two frames after the log was read (at most 100)`);
  }, { limit: 600_000 });
}

// ---- P1 ----

const RESULTS = ['tokens', 'tokensAsRight', 'time', 'humanLoad', 'accuracy', 'tokensUsd', 'humanUsd', 'bill'];
const OF_SETUP = ['tokensUsd', 'time', 'humanLoad', 'accuracy'];
// pay in USD an hour; size as the exponent of 10, in million tokens; a and b are #mix-a and #mix-b in percent;
// designs by their place in DESIGNS.
const SETTINGS = [
  { pay: 40, size: 0.7, a: 60, b: 80, designs: [] },
  { pay: 10, size: 0, a: 0, b: 0, designs: [] },
  { pay: 200, size: 4, a: 100, b: 100, designs: DESIGNS.map((_, i) => i) },
  { pay: 75, size: 3, a: 25, b: 90, designs: [0] },
  { pay: 33, size: 1.25, a: 50, b: 50, designs: [1, 2] },
  { pay: 120, size: 2.5, a: 0, b: 100, designs: [3, 4] },
  { pay: 61, size: 3.6, a: 33, b: 66, designs: [0, 2, 4] },
];

/** Sets the ranges and the switches, and returns what the page's controls hold then. */
const applySetting = (browser, setting) => browser.evaluate(`(() => {
  const s = ${JSON.stringify(setting)}, ids = ${JSON.stringify(DESIGNS.map((d) => d.id))};
  const find = (selector) => { const e = document.querySelector(selector); if (!e) throw new Error('no element ' + selector); return e; };
  const set = (selector, value) => { const e = find(selector); e.value = String(value); e.dispatchEvent(new Event('input', { bubbles: true })); };
  set('#pay', s.pay); set('#size', s.size); set('#mix-b', s.b); set('#mix-a', s.a); set('#mix-b', s.b);
  const on = [];
  ids.forEach((id, i) => {
    const box = find('input[data-design="' + id + '"]');
    if (box.checked !== s.designs.includes(i)) box.click();
    if (box.checked) on.push(id);
  });
  const value = (selector) => Number(find(selector).value);
  return { pay: value('#pay'), size: value('#size'), a: value('#mix-a'), b: value('#mix-b'), on };
})()`);

function calculate(pay, size, price) {
  const run = spawnSync(process.execPath, [join(ROOT, 'calculate.mjs'), '--json', '--pay', String(pay), '--size', `${size}M`, '--price', String(price)], { encoding: 'utf8' });
  assert.equal(run.status, 0, `calculate.mjs: ${run.stderr}`);
  return JSON.parse(run.stdout);
}

test('P1: the figures equal calculate.mjs and computeDesigns', { skip: SKIP, timeout: 300_000 }, async () => {
  await onPage(async (browser) => {
    for (const setting of SETTINGS) {
      const at = await applySetting(browser, setting);
      assert.deepEqual(at.on, DESIGNS.filter((_, i) => setting.designs.includes(i)).map((d) => d.id), 'the switches that are on');
      const price = (at.a * MODEL_PRICE.opus + (at.b - at.a) * MODEL_PRICE.fable + (100 - at.b) * MODEL_PRICE.sonnet) / 100;
      const size = 10 ** at.size;
      const script = calculate(at.pay, size, price);
      const designs = computeDesigns({ on: at.on, size, pay: at.pay, price });
      const expected = [
        ...RESULTS.map((key) => [`[data-result="${key}"]`, designs.result[key]]),
        ...RESULTS.map((key) => [`[data-plain="${key}"]`, designs.plain[key]]),
        ...SETUP_IDS.flatMap((id) => OF_SETUP.map((key) => [`[data-setup="${id}"][data-field="${key}"]`, script.setups[id][key]])),
        ...script.questions.map((q) => [`[data-question="${q.id}"]`, q.risk, q.answer]),
      ];
      await eventually(async () => {
        const shown = await browser.evaluate(`${JSON.stringify(expected.map(([selector]) => selector))}.map((selector) => {
          const e = document.querySelector(selector);
          return e ? [e.getAttribute('data-value'), e.getAttribute('data-answer')] : null;
        })`);
        return expected.flatMap(([selector, value, answer], i) => {
          const where = `at pay ${at.pay}, size ${size}M, price ${price}, designs ${at.on.join('+') || 'none'}: ${selector}`;
          if (!shown[i]) return [`${where} is not on the page`];
          const wrong = [];
          if (!near(shown[i][0], value)) wrong.push(`${where} has data-value ${shown[i][0]}, expected ${value}`);
          if (answer !== undefined && shown[i][1] !== answer) wrong.push(`${where} has data-answer ${shown[i][1]}, expected ${answer}`);
          return wrong;
        });
      });
    }
  });
});

test('P1: each of tokens, time, humanLoad and accuracy moves for some design',
  { skip: SKIP, timeout: 300_000 }, async () => {
    await onPage(async (browser) => {
      const moved = new Set();
      for (let i = 0; i < DESIGNS.length; i++) {
        await applySetting(browser, { ...SETTINGS[0], designs: [i] });
        await sleep(200);
        const pairs = await browser.evaluate(`['tokens', 'time', 'humanLoad', 'accuracy'].map((key) => [key,
          Number(document.querySelector('[data-plain="' + key + '"]').dataset.value),
          Number(document.querySelector('[data-result="' + key + '"]').dataset.value)])`);
        for (const [key, plain, result] of pairs) if (Math.abs(result - plain) > 1e-9 * Math.abs(plain)) moved.add(key);
      }
      assert.deepEqual(['tokens', 'time', 'humanLoad', 'accuracy'].filter((key) => !moved.has(key)), [], 'results that no design moves');
    });
  });

// ---- P2 ----

const REAL_LOGS = (process.env.SITE_LOGS ?? '').split(';').map((path) => path.trim()).filter(Boolean);

function withAgentLogs(mainLog) {
  const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : entry.name.endsWith('.jsonl') ? [path] : [];
  }) : []);
  return [mainLog, ...walk(join(mainLog.replace(/\.jsonl$/, ''), 'subagents'))];
}

test('P2: the replay of a log: totals, missing agents, cost and frame gaps', { skip: SKIP, timeout: 900_000 }, async (t) => {
  await t.test('a small session and its two agents', async (t) => {
    const paths = smallSession(t);
    // By hand, over the 8 replies that count: m1 to m4 and two of each agent.
    const byHand = {
      calls: 8,
      fresh: 3000 + 4 + 6 + 2 + 5 + 2 + 4 + 1,
      cacheWrite: 20000 + 1500 + 9000 + 800 + 11000 + 2500 + 9000 + 700,
      cacheRead: 23000 + 12000 + 21006 + 11005 + 3000 + 12004,
      output: 900 + 700 + 1100 + 450 + 300 + 600 + 250 + 80,
      compactions: 1,
      agentCalls: 2,
    };
    byHand.sent = byHand.fresh + byHand.cacheWrite + byHand.cacheRead;
    // claude-opus-5-6, USD per million tokens: input 4, written for 5 minutes 5, for an hour 8, read 0.20, output 20.
    const hour = 20000 + 9000;
    byHand.cost = (byHand.fresh * 4 + (byHand.cacheWrite - hour) * 5 + hour * 8 + byHand.cacheRead * 0.2 + byHand.output * 20) / 1e6;
    const counted = countLogs(paths);
    assert.ok(Math.abs(counted.cost - byHand.cost) < 1e-12, `the count of this file gives ${counted.cost}, by hand ${byHand.cost}`);
    assert.deepEqual({ ...counted, cost: 0 }, { ...byHand, cost: 0 }, 'the count of this file against the numbers by hand');
    await replayOf('small session', paths, byHand);
    await onPage(async (browser) => {
      await load(browser, paths);
      await eventually(async () => {
        const shown = await missingShown(browser);
        return shown === null || Number(shown) === 0 ? [] : [`#missing shows ${shown} with both agents' logs given`];
      });
    });
  });

  await t.test('the main log alone says how many logs are missing', async (t) => {
    const [main] = smallSession(t);
    await onPage(async (browser) => {
      await load(browser, [main]);
      await eventually(async () => {
        const shown = await missingShown(browser);
        return shown === '2' ? [] : [`#missing ${shown === null ? 'is not shown' : `has data-value ${shown}`}, expected shown with 2`];
      });
    });
  });

  for (const [i, main] of REAL_LOGS.entries()) {
    await t.test(`real session ${i + 1} of ${REAL_LOGS.length}`, async () => {
      assert.ok(existsSync(main), 'SITE_LOGS names a file that is not there');
      const paths = withAgentLogs(main);
      await replayOf(`${basename(main).slice(0, 8)} (${paths.length - 1} agents' logs)`, paths, countLogs(paths));
    });
  }
  if (!REAL_LOGS.length) {
    const note = 'SITE_LOGS is not set: P2 ran on the small session of the test only';
    t.diagnostic(note);
    console.log(note);
  }
});

// ---- P3 ----

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

async function serve(t) {
  const hits = [];
  const server = createServer((request, response) => {
    hits.push(`${request.method} ${request.url}`);
    let path = resolve(SITE, '.' + decodeURIComponent(new URL(request.url, 'http://local').pathname));
    if (path === SITE) path = join(SITE, 'index.html');
    if (!path.startsWith(SITE + sep) || !existsSync(path)) { response.writeHead(404).end(); return; }
    try {
      const body = readFileSync(path);
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { url: `http://127.0.0.1:${server.address().port}/index.html`, hits };
}

test('P3: the log stays in the browser: no request from the choice of the file to the saved picture', { skip: SKIP, timeout: 300_000 }, async (t) => {
  const { url, hits } = await serve(t);
  const paths = smallSession(t);
  await onPage(async (browser) => {
    await sleep(500);                                        // what the page loads by itself is over
    const mark = { requests: browser.requests.length, hits: hits.length, downloads: browser.downloads.length };
    await load(browser, paths);
    await browser.evaluate(`(() => {                        // the replay from its first reply to its last
      const head = document.querySelector('#playhead');
      if (!head) throw new Error('no element #playhead');
      for (const at of [head.min || 0, head.max]) {
        head.value = at;
        for (const type of ['input', 'change']) head.dispatchEvent(new Event(type, { bubbles: true }));
      }
    })()`);
    await browser.waitFor('document.querySelector(\'#replay[data-ended="true"]\') !== null', { timeout: 60_000 });
    await browser.evaluate(`(() => {
      const save = document.querySelector('#save');
      if (!save) throw new Error('no element #save');
      save.scrollIntoView();
      save.click();
    })()`);
    const until = Date.now() + 10_000;
    while (browser.downloads.length === mark.downloads && Date.now() < until) await sleep(100);
    assert.ok(browser.downloads.length > mark.downloads, 'a click on #save saved no file');
    await sleep(1000);                                       // for a request sent late
    const left = browser.requests.slice(mark.requests).filter((request) => !/^(blob|data):/.test(request.url));
    assert.deepEqual(left.map((request) => `${request.method} ${request.url.slice(0, 200)}`), [], 'requests after the log was chosen');
    assert.deepEqual(hits.slice(mark.hits), [], 'what the server got after the log was chosen');
    assert.deepEqual(browser.popups, [], 'windows the page opened');
  }, { url });
});

// ---- P4 ----

// Every marker starts with zqx, which no word of the page's own does.
function markedSession(t) {
  const rest = { cwd: '/zqxfolder', gitBranch: 'zqxbranch', uuid: 'zqxuuid' };
  const side = { ...rest, isSidechain: true, agentId: 'azqxagent' };
  const model = 'claude-opus-5-6-zqxmodel';
  const tool = (id, name, input) => ({ type: 'tool_use', id, name, input });
  const main = [human('zqxmsg please do the zqxmsg', rest)];
  const uses = [
    tool('u1', 'ZqxTool', { file_path: '/zqxfolder/zqxfile.ts' }),
    tool('u2', 'Read', { file_path: '/zqxfolder/zqxread.md' }),
    tool('u3', 'Bash', { command: 'zqxcommand --zqxflag', description: 'zqxdescription' }),
    agentStart('u4', 'zqxtype', 'zqxagentdescription'),
  ];
  let context = 40000;
  for (let i = 0; i < 24; i++) {
    const use = uses[i % uses.length];
    main.push(reply(`m${i}`, [2, 14000, 0, context - 14002, 900], { model, content: [{ type: 'text', text: 'zqxreply' }, use], ...rest }));
    if (use.name === 'Agent') main.push(agentStarted(use.id, 'azqxagent', rest));
    else main.push({ type: 'user', timestamp: stamp(), ...rest, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: use.id, content: 'zqxresult' }] }, toolUseResult: { stdout: 'zqxresult' } });
    if (i === 20) {                                          // a compaction, after contexts over 250k
      main.push(boundary(rest), { type: 'user', timestamp: stamp(), isCompactSummary: true, ...rest, message: { role: 'user', content: 'zqxsummary' } });
      context = 40000;
    } else context += 14900;
  }
  return writeSession(t, 'zqxsessionid', main, {                // the session id is the main log's name
    'agent-azqxagent': [human('zqxdispatch', side), reply('g1', [2, 30000, 0, 0, 500], { model: 'zqxunknownmodel-9', ...side }),
      reply('g2', [2, 900, 0, 30000, 400], { model, content: [uses[0]], ...side })],
  });
}

// Keeps the strings drawn on a canvas, and where a new drawing of a canvas starts (a new width, or a rectangle over all of it).
const RECORD_CANVAS = `(() => {
  const drawn = window.__drawn = [];
  const wrap = (proto, name, before) => {
    const original = proto[name];
    proto[name] = function (...args) { before.apply(this, args); return original.apply(this, args); };
  };
  for (const context of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
    if (!context) continue;
    for (const name of ['fillText', 'strokeText']) wrap(context.prototype, name, function (text) { drawn.push({ canvas: this.canvas, text: String(text) }); });
    for (const name of ['fillRect', 'clearRect']) wrap(context.prototype, name, function (x, y, w, h) {
      if (x <= 0 && y <= 0 && w >= this.canvas.width && h >= this.canvas.height) drawn.push({ canvas: this.canvas, start: true });
    });
  }
  const width = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width');
  Object.defineProperty(HTMLCanvasElement.prototype, 'width', { ...width, set(value) { drawn.push({ canvas: this, start: true }); width.set.call(this, value); } });
})();`;

test('P4: the picture holds no word of the log', { skip: SKIP, timeout: 300_000 }, async (t) => {
  const paths = markedSession(t);
  const expected = countLogs(paths);
  await onPage(async (browser) => {
    const before = await browser.evaluate('window.__drawn.length');
    await load(browser, paths);
    await eventually(async () => compareTotals(await readTotals(browser), { calls: expected.calls }));   // the log was read
    await browser.evaluate(`document.querySelector('#receipt')?.scrollIntoView()`);
    await browser.waitFor(`window.__drawn.slice(${before}).some((d) => d.canvas.id === 'receipt' && !d.start)`, { timeout: 60_000 })
      .catch(() => assert.fail('no string was drawn on #receipt after the log was read'));
    await sleep(500);
    const picture = await browser.evaluate(`(() => {
      const mine = window.__drawn.filter((d) => d.canvas === document.querySelector('#receipt'));
      let last = [], fresh = false;
      for (const d of mine) { if (d.start) fresh = true; else { if (fresh) { last = []; fresh = false; } last.push(d.text); } }
      return { all: mine.filter((d) => !d.start).map((d) => d.text), last, said: [...window.Swarm.receiptText()] };
    })()`);
    assert.deepEqual(picture.all.filter((text) => /zqx/i.test(text)), [], 'strings of the log on the picture');
    assert.ok(picture.last.length >= 5, `only ${picture.last.length} strings on the picture`);
    assert.deepEqual(picture.said, picture.last, 'Swarm.receiptText() against the strings drawn on #receipt');
  }, { before: RECORD_CANVAS });
});

// ---- P6 ----

test('P6: opened from a folder, the page draws with no console error', { skip: SKIP, timeout: 300_000 }, async () => {
  await onPage(async (browser) => {
    await sleep(1000);
    assert.deepEqual(browser.errors, [], 'console errors');
  });
});

// ---- P7 ----

async function tabTo(browser, selector) {
  for (let i = 0; i < 300; i++) {
    await browser.press('Tab');
    if (await browser.evaluate(`document.activeElement?.matches(${JSON.stringify(selector)}) ?? false`)) return;
  }
  assert.fail(`300 presses of Tab do not reach ${selector}`);
}

/** Tabs to a range and moves it by one arrow key. */
async function moveByKeys(browser, selector) {
  await tabTo(browser, selector);
  const state = () => browser.evaluate('(() => { const e = document.activeElement; return { value: Number(e.value), min: Number(e.min || 0) }; })()');
  const before = await state();
  const key = before.value > before.min ? 'ArrowLeft' : 'ArrowRight';
  await browser.press(key);
  const after = await state();
  assert.ok(key === 'ArrowLeft' ? after.value < before.value : after.value > before.value, `${key} on ${selector} took it from ${before.value} to ${after.value}`);
}

const dataValue = (browser, selector) => browser.evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute('data-value') ?? null`);

test('P7: Tab, the arrows and Space reach and change pay, a design, the limit and the playhead', { skip: SKIP, timeout: 300_000 }, async (t) => {
  const paths = smallSession(t);
  await onPage(async (browser) => {
    await load(browser, paths);
    await sleep(300);
    await browser.evaluate('document.activeElement?.blur(); scrollTo(0, 0)');

    const bill = await dataValue(browser, '[data-plain="bill"]');
    await moveByKeys(browser, '#pay');
    await eventually(async () => (await dataValue(browser, '[data-plain="bill"]') === bill ? ['[data-plain="bill"] stays after #pay moved'] : []));

    await tabTo(browser, 'input[data-design]');
    const box = () => browser.evaluate('({ id: document.activeElement.dataset.design, on: document.activeElement.checked })');
    const was = await box();
    const tokens = await dataValue(browser, '[data-result="tokens"]');
    await browser.press('Space');
    const is = await box();
    assert.equal(is.on, !was.on, `Space on the switch of ${was.id}`);
    const { plain, result } = computeDesigns({ on: [was.id] });
    if (plain.tokens !== result.tokens) {
      await eventually(async () => (await dataValue(browser, '[data-result="tokens"]') === tokens ? [`[data-result="tokens"] stays after the switch of ${was.id}`] : []));
    }

    await moveByKeys(browser, '#limit');
    await moveByKeys(browser, '#playhead');
  });
});
