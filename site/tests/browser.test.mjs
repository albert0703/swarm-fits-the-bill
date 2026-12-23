// The bars of the page's spec that need a browser: P1 (the calculation), P2 (the replay of a handed session), P3 (handed
// sessions stay), P6 (opened from a folder) and P7 (the keyboard). They drive an installed Edge, Chrome
// or Chromium (cdp.mjs) and are skipped, with a line that says so, when none is found.
//   SITE_LOGS  paths of main logs of real sessions for P2, separated by `;`
//   SITE_DIR   a folder to test in place of site/
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PRICES, bare } from '../src/replay-core.mjs';    // the price table and bare(): the counting below is this file's own
import { bills } from '../../calc-core.mjs';              // the function the bill prints
import { createReader } from '../../log-core.mjs';        // for sessions.js, as the command reads the logs
import { findBrowser, launch, sleep } from './cdp.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SITE = process.env.SITE_DIR ? resolve(process.env.SITE_DIR) : join(ROOT, 'site');
const PAGE = pathToFileURL(join(SITE, 'index.html')).href;
const SKIP = findBrowser() ? false : 'no Edge, Chrome or Chromium found (set SITE_BROWSER to its path)';
if (SKIP) console.log(`browser tests skipped: ${SKIP}`);

// What two of the counts of countLogs() are over.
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
    let cut = false;                         // a compaction stands before the next reply of this log
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      let o;
      try { o = JSON.parse(line); } catch { continue; }
      if (o.type === 'system' && o.subtype === 'compact_boundary') {
        cut = true;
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
      if (!m.usage) continue;
      const id = m.id ?? o.uuid, known = replies.get(id), u = m.usage;
      replies.set(id, { model: m.model ?? '', usage: u, log: index, starts: known ? known.starts : cut });
      if (!known && (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.output_tokens ?? 0) > 0) cut = false;
    }
  }
  const s = { calls: 0, sent: 0, fresh: 0, cacheWrite: 0, cacheRead: 0, output: 0, compactions: compactions[COMPACTIONS_OF], agentCalls: agentCalls[AGENT_CALLS_OF].size, cost: 0 };
  // fresh: what a reply sends that its log has not sent before. All of a log's first reply; after a compaction what was not
  // read from the cache; else what is over the context before it, or over what was read from the cache.
  let log = -1, before = 0;
  for (const { model, usage, log: of, starts } of replies.values()) {
    const input = usage.input_tokens ?? 0, write = usage.cache_creation_input_tokens ?? 0, read = usage.cache_read_input_tokens ?? 0;
    const output = usage.output_tokens ?? 0, hour = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const sent = input + write + read;
    if (sent + output === 0) continue;
    const again = of !== log ? 0 : starts ? read : Math.max(Math.min(sent, before), read);
    log = of; before = sent;
    s.calls += 1; s.sent += sent; s.fresh += sent - again; s.cacheWrite += write; s.cacheRead += read; s.output += output;
    const p = priceFor(model, sent);
    s.cost += (input * p.input + (write - hour) * 1.25 * p.input + hour * 2 * p.input + read * p.read + output * p.output) / 1e6;
  }
  return s;
}

// ---- handing a session to the page ----

/** A session as sessions.js holds it: its logs through the reader and bare(), as the command does. The main log first. */
async function handed([main, ...rest], name) {
  const read = async (path, targets) => {
    const reader = createReader({ targets });
    for await (const line of createInterface({ input: createReadStream(path, 'utf8'), crlfDelay: Infinity })) if (line) reader.push(line);
    return bare(reader.done());
  };
  const agents = [];
  for (const path of rest) { const agent = await read(path, false); if (agent.calls.length) agents.push(agent); }
  return { name, main: await read(main, true), agents };
}

/** A copy of the page's folder whose index.html loads a sessions.js that sets SwarmSessions. */
function pageWith(t, sessions) {
  const folder = mkdtempSync(join(tmpdir(), 'site-test-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(SITE, folder, { recursive: true, filter: (path) => path !== join(SITE, 'tests') });
  const index = readFileSync(join(folder, 'index.html'), 'utf8');
  assert.equal(index.split('<!-- sessions -->').length, 2, 'index.html holds the comment "sessions" once');
  writeFileSync(join(folder, 'index.html'), index.replace('<!-- sessions -->', '<script src="sessions.js"></script>'));
  writeFileSync(join(folder, 'sessions.js'), `SwarmSessions = ${JSON.stringify(sessions)};\n`);
  return { folder, url: pathToFileURL(join(folder, 'index.html')).href };
}

// Records the times of the frames, and when the page has counted the sessions, from before the page's own scripts run.
const WATCH_COUNT = `(() => {
  const L = window.__count = { end: null, frames: [] };
  const tick = () => {
    L.frames.push(performance.now());
    if (L.end === null && document.querySelector('#all')?.dataset.state === 'done') L.end = performance.now();
    if (L.end === null || performance.now() < L.end + 2500) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;

/** Waits for the page to have counted the sessions handed to it. */
async function whenCounted(browser) {
  const why = async () => `#all: "${await browser.evaluate('document.querySelector("#all")?.dataset.state ?? ""')}"; #log-error: "${await browser.evaluate('document.querySelector("#log-error")?.textContent ?? ""')}"; console: ${browser.errors.join(' | ') || 'no error'}`;
  await browser.waitFor('document.querySelector("#all")?.dataset.state === "done"', { timeout: 300_000, interval: 100 })
    .catch(async () => assert.fail(`the sessions are not counted; ${await why()}`));
}

/** The longest time between two frames while the page counted, and in the 2 s after. */
async function frameGaps(browser) {
  await sleep(2600);
  return browser.evaluate(`(() => {
    const { end, frames } = window.__count;
    let during = 0, after = 0;
    for (let i = 1; i < frames.length; i++) {
      const from = frames[i - 1], to = frames[i], gap = to - from;
      if (from < end) during = Math.max(during, gap);
      else if (from < end + 2000) after = Math.max(after, gap);
    }
    return { during: Math.round(during), after: Math.round(after), took: Math.round(end) };
  })()`);
}

/** The nine totals of the log on the page, in the replay's folded part. */
const readTotals = (browser) => browser.evaluate(
  `Object.fromEntries([...document.querySelectorAll('details#r-log #totals [data-total]')].map((e) => [e.dataset.total, e.getAttribute('data-value')]))`);

function compareTotals(shown, expected) {
  return Object.entries(expected)
    .filter(([name, value]) => (name === 'cost' ? !near(shown[name], value) : shown[name] === undefined || shown[name] === '' || Number(shown[name]) !== value))
    .map(([name, value]) => `data-total="${name}": the page has ${shown[name]}, the files hold ${value}`);
}

const textOf = (browser, selector) => browser.evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`);

/**
 * Opens the page with the session handed to it, then checks the totals. The gaps between frames are printed, and checked
 * when SITE_LOGS is set: they are a measure of a quiet PC, and a machine that runs other tests beside this one breaks them
 * with a page that is right.
 */
async function replayOf(t, label, paths, expected) {
  const { url } = pageWith(t, [await handed(paths, 'Your largest session')]);
  await onPage(async (browser) => {
    await whenCounted(browser);
    const gaps = await frameGaps(browser);
    console.log(`P2 ${label}: ${paths.length} logs on the page and counted ${gaps.took} ms after it opens; longest frame gap ${gaps.during} ms until then, ${gaps.after} ms in the 2 s after`);
    await eventually(async () => compareTotals(await readTotals(browser), expected));
    if (!REAL_LOGS.length) return;
    assert.ok(gaps.during <= 1000, `a gap of ${gaps.during} ms between two frames while the session was counted (at most 1000)`);
    assert.ok(gaps.after <= 100, `a gap of ${gaps.after} ms between two frames after the session was counted (at most 100)`);
  }, { url, before: WATCH_COUNT, limit: 600_000 });
}

// ---- P1 ----

// The four columns of the bill, and its rows in their order.
const BILL_SETUPS = ['noskill', 'light', 'heavy', 'skill'];
const BILL_FIELDS = ['bill', 'tokensUsd', 'time', 'humanLoad', 'rightAtCheckin'];
const cell = (setup, field) => `#slip [data-setup="${setup}"][data-field="${field}"]`;
// pay in USD an hour; work in million tokens; off: the design that is switched off.
const SETTINGS = [
  { pay: 40, work: 5, there: true },
  { pay: 10, work: 0.2, there: true },
  { pay: 200, work: 16, there: false },
  { pay: 75, work: 1, there: false },
  { pay: 33, work: 50, there: true },
  { pay: 120, work: 5, there: true, off: 'compaction' },
];

/** Sets the pay, the job, whether he is there and the switches, as a visitor does. */
const applySetting = (browser, setting) => browser.evaluate(`(() => {
  const s = ${JSON.stringify(setting)};
  const find = (selector) => { const e = document.querySelector(selector); if (!e) throw new Error('no element ' + selector); return e; };
  const set = (selector, value) => { const e = find(selector); e.value = String(value); e.dispatchEvent(new Event('input', { bubbles: true })); };
  const check = (selector, on) => { const e = find(selector); if (e.checked !== on) e.click(); };
  set('#pay', s.pay); set('#work', s.work); check('#there', s.there);
  for (const i of document.querySelectorAll('#designs input[data-design]')) check('#designs input[data-design="' + i.dataset.design + '"]', i.dataset.design !== s.off);
})()`);

test('P1: the bill equals the function', { skip: SKIP, timeout: 300_000 }, async () => {
  await onPage(async (browser) => {
    assert.deepEqual(await browser.evaluate(`[...document.querySelectorAll('#slip td[data-setup]')].map((e) => [e.dataset.setup, e.dataset.field])`),
      BILL_FIELDS.flatMap((field) => BILL_SETUPS.map((setup) => [setup, field])), 'the cells of the bill, row by row');
    for (const setting of SETTINGS) {
      await applySetting(browser, setting);
      const { setups } = bills({ work: setting.work, there: setting.there, pay: setting.pay, designs: setting.off ? { [setting.off]: false } : {} });
      const expected = BILL_SETUPS.flatMap((id) => BILL_FIELDS.map((key) => [cell(id, key), setups[id], key]));
      await eventually(async () => {
        const shown = await browser.evaluate(`${JSON.stringify(expected.map(([selector]) => selector))}.map((selector) => {
          const e = document.querySelector(selector);
          return e ? [e.getAttribute('data-value'), e.textContent] : null;
        })`);
        return expected.flatMap(([selector, row, key], i) => {
          const where = `at ${JSON.stringify(setting)}: ${selector}`;
          if (!shown[i]) return [`${where} is not on the page`];
          if (row.state !== 'ok') return shown[i][0] === null && shown[i][1] === row.why ? [] : [`${where} reads "${shown[i][1]}" (data-value ${shown[i][0]}), expected the reason "${row.why}"`];
          const wrong = [];
          if (!near(shown[i][0], row[key])) wrong.push(`${where} has data-value ${shown[i][0]}, expected ${row[key]}`);
          if (/data-field="(time|humanLoad)"/.test(selector) && !/^[\d,.]+ h$/.test(shown[i][1])) wrong.push(`${where} reads "${shown[i][1]}", expected hours`);
          return wrong;
        });
      });
    }
  });
});

test('P1: the bill\'s columns of no skill and this skill differ', { skip: SKIP, timeout: 300_000 }, async () => {
  await onPage(async (browser) => {
    for (const field of BILL_FIELDS) {
      const [was, now] = [await dataValue(browser, cell('noskill', field)), await dataValue(browser, cell('skill', field))];
      assert.notEqual(was, now, `${field}: this skill shows what no skill shows`);
    }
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

test('P2: the replay of a log: totals, missing agents, a compaction and frame gaps', { skip: SKIP, timeout: 900_000 }, async (t) => {
  await t.test('a small session and its two agents', async (t) => {
    const paths = smallSession(t);
    // By hand, over the 8 replies that count: m1 to m4 and two of each agent.
    const input = 3000 + 4 + 6 + 2 + 5 + 2 + 4 + 1;
    const byHand = {
      calls: 8,
      // What was sent for the first time: m1 whole, m2 over m1, m3 what was not read after the compaction, m4 over m3; each
      // agent's first reply whole and its second over the first.
      fresh: 23000 + 1504 + 9006 + 802 + 11005 + 2502 + 12004 + 701,
      cacheWrite: 20000 + 1500 + 9000 + 800 + 11000 + 2500 + 9000 + 700,
      cacheRead: 23000 + 12000 + 21006 + 11005 + 3000 + 12004,
      output: 900 + 700 + 1100 + 450 + 300 + 600 + 250 + 80,
      compactions: 1,
      agentCalls: 2,
    };
    byHand.sent = input + byHand.cacheWrite + byHand.cacheRead;
    // claude-opus-5-6, USD per million tokens: input 4, written for 5 minutes 5, for an hour 8, read 0.20, output 20.
    const hour = 20000 + 9000;
    byHand.cost = (input * 4 + (byHand.cacheWrite - hour) * 5 + hour * 8 + byHand.cacheRead * 0.2 + byHand.output * 20) / 1e6;
    const counted = countLogs(paths);
    assert.ok(Math.abs(counted.cost - byHand.cost) < 1e-12, `the count of this file gives ${counted.cost}, by hand ${byHand.cost}`);
    assert.deepEqual({ ...counted, cost: 0 }, { ...byHand, cost: 0 }, 'the count of this file against the numbers by hand');
    await replayOf(t, 'small session', paths, byHand);
    const { url } = pageWith(t, [await handed(paths, 'Your largest session')]);
    await onPage(async (browser) => {
      await eventually(async () => {
        const says = await textOf(browser, '#r-how-text');
        return says.includes('was given the log') ? [`with both agents' logs given, #r-how-text reads "${says}"`] : [];
      });
      // The session's line holds its counts, and the key holds them up to the playhead: at the end, the whole log's.
      const at = (place) => browser.evaluate(`(() => {
        const head = document.querySelector('#playhead');
        head.value = ${JSON.stringify(place)} === 'max' ? head.max : ${JSON.stringify(place)};
        head.dispatchEvent(new Event('input', { bubbles: true }));
        return ['#readout', '#k-usd', '#k-agents', '#k-typed'].map((s) => document.querySelector(s).textContent).join(' | ');
      })()`);
      const atEnd = `| $${byHand.cost.toFixed(2)} of tokens | 2 agents started | 1 message typed`;
      await eventually(async () => {
        const says = await at('max');
        return says.endsWith(atEnd) ? [] : [`at the end the card reads "${says}", expected it to end "${atEnd}"`];
      });
      await eventually(async () => {
        const says = await at(0);
        return says.startsWith('0 min of ') && says.includes(` of $${byHand.cost.toFixed(2)} of tokens`) ? [] : [`at the start the card reads "${says}"`];
      });
      await eventually(async () => {
        const says = await textOf(browser, '#log-name');
        return says.endsWith(' · 8 replies · 2 agents') ? [] : [`#log-name reads "${says}"`];
      });
    }, { url });
  });

  await t.test('the main log alone says that its agents\' logs are missing', async (t) => {
    const [main] = smallSession(t);
    const { url } = pageWith(t, [await handed([main], 'Your largest session')]);
    await onPage(async (browser) => {
      await eventually(async () => {
        const says = await textOf(browser, '#r-how-text');
        return says.includes('was given the log of none of the agents started') ? [] : [`#r-how-text reads "${says}"`];
      });
    }, { url });
  });

  for (const [i, main] of REAL_LOGS.entries()) {
    await t.test(`real session ${i + 1} of ${REAL_LOGS.length}`, async (t) => {
      assert.ok(existsSync(main), 'SITE_LOGS names a file that is not there');
      const paths = withAgentLogs(main);
      await replayOf(t, `${basename(main).slice(0, 8)} (${paths.length - 1} agents' logs)`, paths, countLogs(paths));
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

async function serve(t, folder) {
  const hits = [];
  const server = createServer((request, response) => {
    hits.push(`${request.method} ${request.url}`);
    let path = resolve(folder, '.' + decodeURIComponent(new URL(request.url, 'http://local').pathname));
    if (path === folder) path = join(folder, 'index.html');
    if (!path.startsWith(folder + sep) || !existsSync(path)) { response.writeHead(404).end(); return; }
    try {
      const body = readFileSync(path);
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { url: `http://127.0.0.1:${server.address().port}/index.html`, hits };
}

test('P3: handed sessions stay in the browser: the page asks for its own files, then sends no request from the count to the end of each replay', { skip: SKIP, timeout: 300_000 }, async (t) => {
  const paths = smallSession(t);
  const { folder } = pageWith(t, [await handed(paths, 'Your largest session'), await handed([paths[0]], 'Your session')]);
  const { url, hits } = await serve(t, folder);
  await onPage(async (browser) => {
    await whenCounted(browser);
    await sleep(500);                                        // what the page loads by itself is over
    const elsewhere = browser.requests.filter((request) => !/^(blob|data):/.test(request.url) && !request.url.startsWith(new URL(url).origin));
    assert.deepEqual(elsewhere.map((request) => `${request.method} ${request.url.slice(0, 200)}`), [], 'requests to another place');
    const mark = { requests: browser.requests.length, hits: hits.length };
    const toTheEnd = async () => {                           // the replay from its first reply to its last
      await browser.evaluate(`(() => {
        const head = document.querySelector('#playhead');
        if (!head) throw new Error('no element #playhead');
        for (const at of [head.min || 0, head.max]) {
          head.value = at;
          for (const type of ['input', 'change']) head.dispatchEvent(new Event(type, { bubbles: true }));
        }
      })()`);
      await browser.waitFor('document.querySelector(\'#replay[data-ended="true"]\') !== null', { timeout: 60_000 });
    };
    await toTheEnd();
    await browser.evaluate(`(() => {                         // then the second session is picked
      const select = document.querySelector('#sessions');
      select.value = '1';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await browser.waitFor('document.querySelector("#log-name").textContent.startsWith("Your session · ")', { timeout: 60_000 })
      .catch(() => assert.fail('the second session was not played'));
    await toTheEnd();
    await sleep(1000);                                       // for a request sent late
    const left = browser.requests.slice(mark.requests).filter((request) => !/^(blob|data):/.test(request.url));
    assert.deepEqual(left.map((request) => `${request.method} ${request.url.slice(0, 200)}`), [], 'requests after the sessions were counted');
    assert.deepEqual(hits.slice(mark.hits), [], 'what the server got after the sessions were counted');
    assert.deepEqual(browser.popups, [], 'windows the page opened');
  }, { url });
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

test('P7: Tab, the arrows and Space reach and change pay, the size of the job, Play and the playhead', { skip: SKIP, timeout: 300_000 }, async (t) => {
  const { url } = pageWith(t, [await handed(smallSession(t), 'Your largest session')]);
  await onPage(async (browser) => {
    await whenCounted(browser);
    await browser.waitFor('document.querySelector("#play").textContent === "Play"', { timeout: 60_000 });   // a given session plays by itself
    await sleep(300);
    await browser.evaluate('document.activeElement?.blur(); scrollTo(0, 0)');

    // In the order Tab takes them on the page. A walk that wraps the whole page loses the driver's next arrow press.
    const paid = await dataValue(browser, cell('skill', 'tokensUsd'));
    await tabTo(browser, '#work');                           // a number: the up arrow adds its step
    await browser.press('ArrowUp');
    assert.equal(await browser.evaluate('document.querySelector("#work").value'), '5.1', 'ArrowUp on #work');
    await eventually(async () => (await dataValue(browser, cell('skill', 'tokensUsd')) === paid ? ['the tokens stay after #work moved'] : []));

    await tabTo(browser, '#there');
    const there = await dataValue(browser, cell('skill', 'bill'));
    await browser.press('Space');
    await eventually(async () => (await dataValue(browser, cell('skill', 'bill')) === there ? ['the bill stays after Space on #there'] : []));

    await tabTo(browser, '#designs input[data-design="division"]');
    const designs = await dataValue(browser, cell('skill', 'bill'));
    await browser.press('Space');
    await eventually(async () => (await dataValue(browser, cell('skill', 'bill')) === designs ? ['the bill stays after Space on the first switch'] : []));

    const bill = await dataValue(browser, cell('skill', 'bill'));
    await moveByKeys(browser, '#pay');
    await eventually(async () => (await dataValue(browser, cell('skill', 'bill')) === bill ? ['the bill stays after #pay moved'] : []));

    assert.equal(await browser.evaluate('document.querySelector("#hold")'), null, 'the page has no switch for a held replay');
    const button = () => browser.evaluate('document.querySelector("#play").textContent');
    await tabTo(browser, '#play');
    await browser.press('Space');
    await eventually(async () => (await button() === 'Pause' ? [] : ['Space on #play does not start the replay']));
    await browser.press('Space');
    await eventually(async () => (await button() === 'Play' ? [] : ['Space on #play does not stop the replay']));
    await moveByKeys(browser, '#playhead');
  }, { url });
});
