// Tests for ./calculate.mjs, the interactive script that computes with the equation of the README.
//
// The surface the tests call (the options `node calculate.mjs --help` lists, and the output CALCULATION.md shows), run at the repository's root
// with `node calculate.mjs`:
//   no flag      prompt `Your pay, USD an hour [40]: `, one line of stdin (an empty line or the end of the input is 40); a line that is no
//                number above 0 prints `A number above 0, please.` and the prompt again; the third such line ends the run with exit 2.
//   --pay <n>  --size <n>{M|B}  --price <n>  --switch <n> (0 to 120, the minutes of one switch of context of the user; 5 by default)
//   --set <setup>.<factor>=<n> (repeatable)  --by pay|size  --json  --numbers
//   --check <file>  --update <file>  --help
//   An argument error: one line on stderr that names it, exit 2, nothing on stdout.
//
// The expected values are not copied from the script. The model below is this file's own code for the formula of the equation in numbers
// (the block between "model begin" and "model end"), and the formats below it are this file's reading of how the script prints a token
// count, a USD amount, a time and a ratio. A number in a test is the model's. The JSON numbers are held to 1e-6 relative; a text line is
// held word for word, with the runs of spaces made one (the count of spaces between two cells is not held), and the blank lines are not held.
//
// Where they run: the script is run from this file's folder (the root), with the stdin of a run either given or left open and never
// closed, so that a script that reads stdin where it must not waits there and the run is killed after 20 s. A test that writes a file
// writes it in a temp folder, which is removed when the file ends. The test named "the page is not made yet" reads CALCULATION.md of the
// root and fails until that page holds regions of the script's output.
// Run: node --test calculate.test.mjs  (at the root)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(ROOT, 'calculate.mjs');
const PROMPT = 'Your pay, USD an hour [40]: ';
const BAD_LINE = 'A number above 0, please.';
const SETUP_IDS = ['noskill', 'light', 'heavy', 'skill'];
const SETUP_NAMES = ['No skill', 'Light skill', 'Heavy skill', 'This skill'];
const SETUP_KEYS = ['work', 'reviews', 'redo', 'tokens', 'tokensUsd', 'humanMinutes', 'humanUsd', 'bill', 'ratio', 'runMinutes', 'time', 'humanLoad', 'accuracy', 'redoRate', 'tokensAsRight'];

// ---- model begin: the formula --------------------------------------------------------------------------------------------

const JOB_TOKENS = 2456.05;
const AGENTS = 212;
const PIECES = 142;
const REVIEWS = 70;
const WORK_TOKENS = JOB_TOKENS - REVIEWS * 8.51;     // the jobs' tokens less their reviews
const REVIEW_SIZE = 8.51 / (WORK_TOKENS / PIECES);   // a review against a piece with its share of the main session
const REDO_SIZE = { A: 552.62 / 78, B: 52.64 / 9, C: 348.42 / 15, D: 136.76 / 6 };
const EARLY = 20.25 / 10;                            // a wrong reading of the user found before agents built on it
const ALL_D = 16;
const ANSWER_MIN = 186.6 / 64; // a: FOCUS / INTERACTIONS
const SESSION = 10.10;
const SESSION_MIN = 20.4;
const AT_ONCE = 7.53;
const AGENT_SHARE = 0.872;
const PER_AGENT = JOB_TOKENS / AGENTS;               // an agent session with its share of the main session
const REPLIES = 59.9;
const TEXT = 38;
const CONTEXT = 171;
const RUN = JOB_TOKENS / 74.69;                      // tokens run per token of content
const OWN = 1 - 0.112 - 0.034 - 0.004 - 0.020;       // the share of the content that is the work's own
const AGAIN = (0.112 + 0.034 + 0.004) / OWN;
const PLAN = 0.020 / OWN;
const SWITCH = 7.5; // the default of --switch, minutes of one switch of context of the user
const WAIT = 0.25;
// USD per million tokens: Opus, Fable, Sonnet at the jobs' mix, and the part of it that is history read from the cache
const mix = (o, f, x, sonnet) => 0.115 * f + sonnet * x + (1 - 0.115 - sonnet) * o;
const PRICE = mix(0.5735, 1.8543, 0.2755, 0.105);
/** A compaction reads the history once more and writes 4k tokens: million tokens of that, per million tokens the content is run. */
const summaryShare = (s) => s.compactions * (s.full + 4) / 1000 / RUN;
/** USD per million tokens run: the history at the cache's price, the content at the rest, the summaries, and what a session starts again with after one. */
const usdPerToken = (s, history) => {
  const read = mix(0.1909, 0.1811, 0.0952, s.sonnet);
  const usd = RUN * (history + summaryShare(s)) * read + RUN * (mix(0.5735, 1.8543, 0.2755, s.sonnet) - read)
    + s.compactions * 0.004 * (mix(20, 40, 10, s.sonnet) - read) + (s.compactions - 162 / 74.69) * 0.077 * (mix(5, 10, 2.5, s.sonnet) - read);
  return usd / (RUN * (history + summaryShare(s)));
};
const REDONE = (1 + REVIEWS / PIECES * REVIEW_SIZE) / (1 - (552.62 + 52.64 + 348.42 + 136.76 + 20.25) / WORK_TOKENS - 1.04 / JOB_TOKENS); // a token of redone work, with its reviews and its own redo
const NO_REVIEW = PIECES / (PIECES - REVIEWS);       // all the pieces, per piece that had no review in the jobs
const SKILL = {
  reviews: REVIEWS / PIECES, reviewSize: REVIEW_SIZE, text: 38, again: AGAIN, plan: PLAN, context: 171, full: 261, compactions: 162 / 74.69, drift: 1.04 / 162,
  atOnce: 7.53, sonnet: 0.105, A: 78, B: 9, C: 15, D: 6, errs: 1, interactions: 7 / 212, steering: 4 / 212, questions: 53 / 212, perSitting: 64 / 6,
};
const DEFAULTS = {
  noskill: {
    reviews: 0, reviewSize: REVIEW_SIZE, text: 38, again: 0.063 / 0.937, plan: 0, context: 215, full: 367, compactions: 44 / 17.46, drift: 0.45 * 0.275,
    atOnce: 1, sonnet: 0, A: 5 * NO_REVIEW, B: 0, C: 15 * NO_REVIEW, D: 16, errs: 1.018, interactions: 2 * PER_AGENT / (638.9 / 24), steering: 0, questions: 0, perSitting: 2,
  },
  light: {
    ...SKILL, reviews: 0.1, text: 43, plan: 0, drift: 0.45 * 0.275, atOnce: 1, sonnet: 0,
    A: 5 * NO_REVIEW * 0.9 + 73 * 0.1 * PIECES / REVIEWS, B: 13.5, C: 15 * NO_REVIEW * 0.9, D: 11, interactions: 0.5, steering: 0, questions: 0, perSitting: 2,
  },
  heavy: { ...SKILL, reviews: 2, text: 48, drift: 0.45 * 0.275, sonnet: 0, A: 73 * PIECES / REVIEWS, B: 13.5, C: 15 / 4, D: 6 },
  skill: SKILL,
};
const MADE = 73 * PIECES / REVIEWS;                  // the faults of all the pieces, had each of them met a reviewer
const SAMPLE = { details: 94, wrong: 31, choices: 16 }; // 12 agents of the 142 that did a piece
const LEVELS = [
  // the minutes until a detail is found are not lost: no other work was built on it
  { id: 'detail', p: SAMPLE.wrong / SAMPLE.details, size: 552.62 / (SAMPLE.wrong / 12 * PIECES), late: 0, human: false },
  { id: 'choice', p: 15 / Math.round(SAMPLE.choices / 12 * PIECES), size: 348.42 / 15, late: 54.5, human: false },
  { id: 'direction', p: 9 / 33, size: 136.76 / 6, late: 137.4, human: true },
];

/** W in millions of tokens, pay in USD an hour, price in USD per million tokens, sw in minutes (--switch), set = { 'noskill.D': 2 }.
 *  `flaw` is for the tests that show a case separates the right formula from a wrong one: it leaves one part of the formula out. */
function model({ W = 1000, pay = 40, price = PRICE, sw = SWITCH, set = {}, flaw = {} } = {}) {
  const sets = {};
  for (const id of SETUP_IDS) sets[id] = { ...DEFAULTS[id] };
  for (const [key, v] of Object.entries(set)) {
    const [id, factor] = key.split('.');
    sets[id][factor] = v;
  }
  const capped = (size) => (flaw.noCaps ? size : Math.min(size, W));
  const setups = {};
  for (const id of SETUP_IDS) {
    const s = sets[id];
    const history = s.context / CONTEXT * (1 + (s.text - TEXT) * REPLIES / (SESSION * 1000));
    const work = W * (1 + s.again + s.plan) / (1 + AGAIN + PLAN) * (history + summaryShare(s)) / (1 + summaryShare(SKILL));
    const reviews = work * s.reviews * s.reviewSize;
    const rate = (s.errs * (s.A * capped(REDO_SIZE.A) + s.C * capped(REDO_SIZE.C)) + s.B * capped(REDO_SIZE.B) + s.D * capped(REDO_SIZE.D)
      + Math.max(0, ALL_D - s.D) * capped(EARLY)) / WORK_TOKENS + s.compactions * capped(s.drift) * CONTEXT / (RUN * s.context);
    // the redone work is a job of its own: its redo is redone at the same rate, and so on; summed here term by term
    const run = (r) => {
      let sum = 0;
      if (r >= 0.99) return Infinity; // over a hundred times the first pass: no end
      for (let term = work + reviews; term > 1e-13 * (work + reviews); term *= r) { sum += term; if (flaw.redoOnce && sum > work + reviews) break; }
      return sum;
    };
    const tokens = run(rate);
    // the faults nobody found stay in the result; mended until as few are left as with this skill, they are redone work too
    const left = (x) => Math.max(0, MADE - x.A - x.C) * x.errs * capped(REDO_SIZE.A) / WORK_TOKENS;
    const tokensAsRight = run(rate + Math.max(0, left(s) - left(sets.skill)));
    const redo = tokens - work - reviews;
    const n = tokens / PER_AGENT;
    const together = Math.min(s.atOnce, Math.max(1, n));
    const runMinutes = tokens * (together > 1 ? AGENT_SHARE : 1) / (SESSION / SESSION_MIN) / together;
    // the next piece waits for the user, who serves the sessions that wait one at a time
    const service = n * s.interactions * (sw / s.perSitting + ANSWER_MIN);
    const time = Math.max(service, runMinutes + service / together);
    const inter = Math.max(1, n * (s.interactions + s.steering + s.questions));
    const sittings = Math.max(1, inter / s.perSitting);
    const extra = flaw.noExtra ? 0 : Math.max(0, n * (s.D - sets.skill.D) / AGENTS);
    const raw = (sw === 0 ? 0 : sittings * sw) + inter * ANSWER_MIN + extra * (sw + ANSWER_MIN);
    const capRun = flaw.noRunCap ? raw : Math.min(raw, time + sw);
    const humanMinutes = flaw.noFloor ? capRun : Math.max(sw + ANSWER_MIN, capRun);
    const tokensUsd = price * usdPerToken(s, history) / usdPerToken(SKILL, 1) * tokens;
    const humanUsd = pay * humanMinutes / 60;
    setups[id] = { work, reviews, redo, tokens, tokensUsd, humanMinutes, humanUsd, bill: tokensUsd + humanUsd, ratio: 0, runMinutes, time, humanLoad: humanMinutes, accuracy: 1 - left(s), redoRate: rate, tokensAsRight, usdAsRight: tokensUsd / tokens * tokensAsRight };
  }
  for (const id of SETUP_IDS) setups[id].ratio = setups[id].bill / setups.skill.bill;
  const hourTokens = pay / price;
  const present = ANSWER_MIN * pay / 60;
  const interrupt = (sw + ANSWER_MIN) * pay / 60;
  const questions = LEVELS.map((l) => {
    const redoMin = l.size * REDONE / SESSION * SESSION_MIN / AT_ONCE;
    const risk = l.p * (l.size * REDONE * price + (l.late + redoMin) * WAIT * pay / 60 + (l.human ? interrupt : 0));
    const answer = risk >= interrupt ? 'ask-interrupt' : risk >= present ? 'ask-present' : 'guess';
    return { id: l.id, risk, riskTokens: risk / price, answer };
  });
  return {
    W, pay, price, sw, setups, hourTokens, hourSessions: hourTokens / SESSION,
    answer: { present, interrupt, presentTokens: present / price, interruptTokens: interrupt / price }, questions,
  };
}

/** The pay at which a question's risk meets the cost of an answer that is `slope` USD per pay unit: risk = alpha + beta x pay. */
function breakEven(levelId, slope, { price = PRICE, sw = SWITCH } = {}) {
  const l = LEVELS.find((x) => x.id === levelId);
  const redoMin = l.size * REDONE / SESSION * SESSION_MIN / AT_ONCE;
  const alpha = l.p * l.size * REDONE * price;
  const beta = l.p * ((l.late + redoMin) * WAIT / 60 + (l.human ? (sw + ANSWER_MIN) / 60 : 0));
  return alpha / (slope - beta);
}
const interruptSlope = (sw = SWITCH) => (sw + ANSWER_MIN) / 60;

// ---- model end ---------------------------------------------------------------------------------------------------------------------

// ---- the formats of the text result ----------------------------------------------------------------------------------------------------

const comma = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function fmtTokens(x) {
  if (x === 0) return '0';
  if (x < 10) return `${x.toFixed(1)}M`;
  if (x < 1000) return `${Math.round(x)}M`;
  if (x < 10000) return `${(x / 1000).toFixed(1)}B`;
  return `${Math.round(x / 1000)}B`;
}
function fmtUsd(x) {
  if (x < 10) return x.toFixed(1);
  if (x < 100) return String(Math.round(x));
  if (x < 10000) return comma(Math.round(x));
  if (x < 1e6) return `${Math.round(x / 1000)}k`;
  return `${(x / 1e6).toFixed(2)}M`;
}
const fmtTime = (m) => (m >= 120 ? `${Math.round(m / 60)} h` : `${Math.round(m)} min`);
const usd2 = (x) => x.toFixed(2);
const ANSWER_WORDS = { guess: 'guess', 'ask-present': 'ask when you are there', 'ask-interrupt': 'ask, also by an interruption' };
const LEVEL_LABELS = ['A detail that one piece rests on (A)', 'A choice that pieces share (C)', 'The direction of the job or step (D)'];

/** The nonblank lines of the text result for a model run, as a test compares them: runs of spaces made one. */
function expectedLines(m) {
  const row = (label, f) => ` ${label} ${SETUP_IDS.map((id) => f(m.setups[id])).join(' ')}`;
  const lines = [
    `The equation in USD: your pay ${m.pay} USD an hour, a token ${m.price.toFixed(3)} USD per million.`,
    '1. Your time in tokens',
    ` An hour of you costs what ${fmtTokens(m.hourTokens)} tokens cost: ${m.hourSessions.toFixed(1)} agent sessions.`,
    `2. A job of ${fmtTokens(m.W)} tokens of work, under four setups`,
    ` ${SETUP_NAMES.join(' ')}`,
    row('Work, tokens', (s) => fmtTokens(s.work)),
    row('Reviews, tokens', (s) => fmtTokens(s.reviews)),
    row('Redo (work done again), tokens', (s) => fmtTokens(s.redo)),
    row('Tokens, USD', (s) => fmtUsd(s.tokensUsd)),
    row('Your time', (s) => fmtTime(s.humanMinutes)),
    row('Your time, USD', (s) => fmtUsd(s.humanUsd)),
    row('The bill, USD', (s) => fmtUsd(s.bill)),
    row('Against this skill', (s) => `x${s.ratio.toFixed(2)}`),
    row('Right in the result', (s) => `${Math.round(s.accuracy * 100)}%`),
    row('The job takes', (s) => fmtTime(s.time)),
    '3. When a question to you pays',
    // the cost of an answer is one sentence on two lines, the second beginning `and ` (as CALCULATION.md shows it)
    ` Your answer costs ${usd2(m.answer.present)} USD when you are there (${fmtTokens(m.answer.presentTokens)} tokens),`,
    ` and ${usd2(m.answer.interrupt)} USD when it interrupts you (${fmtTokens(m.answer.interruptTokens)} tokens).`,
    ' A guess risks So',
    ...m.questions.map((q, i) => ` ${LEVEL_LABELS[i]} ${usd2(q.risk)} USD (${fmtTokens(q.riskTokens)} tokens) ${ANSWER_WORDS[q.answer]}`),
    'What each design does: node calculate.mjs --designs all',
    'How a number was picked: CALCULATION.md, or node calculate.mjs --numbers',
  ];
  return lines;
}

const collapse = (s) => s.replace(/ {2,}/g, ' ').replace(/ +$/, '');
const nonblank = (text) => text.split('\n').map(collapse).filter((l) => l.trim() !== '');
const resultPart = (stdout) => {
  const at = stdout.indexOf('The equation in USD:');
  assert.ok(at >= 0, `no line "The equation in USD: ..." in stdout: ${JSON.stringify(stdout.slice(0, 300))}`);
  return stdout.slice(at);
};

// ---- the runs ------------------------------------------------------------------------------------------------------------------------

const temps = [];
after(() => {
  for (const d of temps) rmSync(d, { recursive: true, force: true });
  for (const d of temps) assert.equal(existsSync(d), false, `the temp folder ${d} is gone`);
});
const tempDir = () => {
  const d = mkdtempSync(join(tmpdir(), 'calc-test-'));
  temps.push(d);
  return d;
};

/** Runs `node calculate.mjs <args>`. With `input` undefined the stdin pipe stays open and is never written or closed. */
function run(args, { input, cwd = ROOT, timeoutMs = 120_000 } = {}) {   // long: with other suites beside it, 20 s went by before the end of a run was seen
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    const err = [];
    let timedOut = false;
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => err.push(d));
    child.stdin.on('error', () => {});
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
    if (input !== undefined) child.stdin.end(input);
    child.on('close', (status) => {
      clearTimeout(timer);
      const stdoutBuf = Buffer.concat(out);
      const stderrBuf = Buffer.concat(err);
      resolve({ status, timedOut, stdoutBuf, stderrBuf, stdout: stdoutBuf.toString('utf8'), stderr: stderrBuf.toString('utf8'), args });
    });
  });
}
const shown = (r) => `\n  args: ${r.args.join(' ')}\n  exit: ${r.status}${r.timedOut ? ' (killed at the time limit: it waits for stdin or does not end)' : ''}\n  stdout: ${JSON.stringify(r.stdout.slice(0, 400))}\n  stderr: ${JSON.stringify(r.stderr.slice(0, 400))}`;
function ok(r) {
  assert.ok(!r.timedOut, `the run did not end: ${shown(r)}`);
  assert.equal(r.status, 0, `exit 0 expected: ${shown(r)}`);
  return r;
}
async function runOk(args, opts) { return ok(await run(args, opts)); }
async function json(args, opts) {
  const r = await runOk(args, opts);
  try { return JSON.parse(r.stdout); } catch (e) { assert.fail(`stdout is no JSON (${e.message}): ${shown(r)}`); }
  return undefined;
}

/** A test that fails first on the missing script. */
function t(name, fn) {
  test(name, async (ctx) => {
    assert.ok(existsSync(SCRIPT), 'calculate.mjs is not at the root of the repository');
    await fn(ctx);
  });
}

const tol = (e) => 1e-6 * Math.abs(e) + 1e-9;
function near(actual, expected, what) {
  assert.equal(typeof actual, 'number', `${what}: a number expected, got ${JSON.stringify(actual)}`);
  assert.ok(Math.abs(actual - expected) <= tol(expected), `${what}: ${actual} is not ${expected} (within 1e-6 relative)`);
}
const relDiff = (a, b) => Math.abs(a - b) / Math.abs(b);

/** The JSON of `--json` against the model, in full. */
function checkJson(j, m, what) {
  near(j.pay, m.pay, `${what} pay`);
  near(j.price, m.price, `${what} price`);
  near(j.switch, m.sw, `${what} switch (minutes)`);
  near(j.size, m.W, `${what} size (millions of tokens)`);
  near(j.hour?.tokens, m.hourTokens, `${what} hour.tokens`);
  near(j.hour?.sessions, m.hourSessions, `${what} hour.sessions`);
  for (const id of SETUP_IDS) {
    for (const k of SETUP_KEYS) near(j.setups?.[id]?.[k], m.setups[id][k], `${what} setups.${id}.${k}`);
  }
  for (const k of ['present', 'interrupt', 'presentTokens', 'interruptTokens']) near(j.answer?.[k], m.answer[k], `${what} answer.${k}`);
  assert.equal(j.questions?.length, 3, `${what}: three questions`);
  m.questions.forEach((q, i) => {
    assert.equal(j.questions[i].id, q.id, `${what} question ${i} id`);
    near(j.questions[i].risk, q.risk, `${what} questions[${i}].risk`);
    near(j.questions[i].riskTokens, q.riskTokens, `${what} questions[${i}].riskTokens`);
    assert.equal(j.questions[i].answer, q.answer, `${what} questions[${i}].answer`);
  });
}
function checkBills(bills, rowModel, what) {
  for (const id of SETUP_IDS) near(bills?.[id], rowModel.setups[id].bill, `${what} bills.${id}`);
}
const setArgs = (set) => Object.entries(set).flatMap(([k, v]) => ['--set', `${k}=${v}`]);

function assertAscii(buf, what) {
  const at = [...buf].findIndex((b) => b > 127);
  assert.equal(at, -1, `${what}: byte ${at} is above 127`);
  assert.equal(buf.includes(13), false, `${what}: it holds a CR byte; the line ends are \\n`);
}

// ---- 1. the bills, at the pays, the sizes and the price (JSON, held to the model) -------------------------------------------------

t('JSON, 1B at pay 40: the four setups, the hour of the user, the answer and the three questions', async () => {
  const j = await json(['--json', '--pay', '40']);
  checkJson(j, model({ W: 1000, pay: 40 }), '1B pay 40');
});

t('JSON, 1B at pay 60: the bills move with the pay and the questions with them', async () => {
  const j = await json(['--json', '--pay', '60', '--size', '1B']);
  const m60 = model({ W: 1000, pay: 60 });
  checkJson(j, m60, '1B pay 60');
  const m40 = model({ W: 1000, pay: 40 });
  assert.ok(relDiff(m60.setups.skill.bill, m40.setups.skill.bill) > 0.02 && relDiff(m60.setups.light.bill, m40.setups.light.bill) > 0.05, 'the two pays give other bills (a check of this test)');
});

t('JSON, the default size is 1B and the pay of --json without --pay is 40, with no prompt and no read of stdin', async () => {
  const j = await json(['--json']);
  checkJson(j, model({ W: 1000, pay: 40 }), 'default');
});

t('JSON, 10M at pay 40: a job under 22M caps the redo of a late D and of a C, and the human floor shows', async () => {
  const j = await json(['--json', '--pay', '40', '--size', '10M']);
  const m = model({ W: 10, pay: 40 });
  checkJson(j, m, '10M pay 40');
  // the case separates the capped redo from the uncapped one: a check of this test
  assert.ok(relDiff(model({ W: 10, flaw: { noCaps: true } }).setups.noskill.tokens, m.setups.noskill.tokens) > 0.05, 'a cap changes the tokens at 10M');
});

t('JSON, sizes under 22M (3M, 15M) and the size 1M: redo capped at the size of the job, human minutes at the floor of a switch and an answer where the sessions start themselves', async () => {
  for (const [label, W] of [['3M', 3], ['15M', 15], ['1M', 1]]) {
    const j = await json(['--json', '--pay', '40', '--size', label]);
    const m = model({ W, pay: 40 });
    checkJson(j, m, `${label} pay 40`);
    assert.ok(relDiff(model({ W, flaw: { noCaps: true } }).setups.skill.tokens, m.setups.skill.tokens) > 0.01, `a cap changes the tokens at ${label}`);
  }
  // 1M: the floor, one switch and one answer (186.6 / 64). Where the job stands still for the user, it lasts a moment longer, and so may he.
  const j1 = await json(['--json', '--pay', '40', '--size', '1M']);
  for (const id of ['heavy', 'skill']) near(j1.setups[id].humanMinutes, SWITCH + 186.6 / 64, `1M ${id} humanMinutes at the floor`);
  for (const id of ['noskill', 'light']) assert.ok(j1.setups[id].humanMinutes >= SWITCH + 186.6 / 64 && j1.setups[id].humanMinutes < SWITCH + 186.6 / 64 + 1, `1M ${id}: ${j1.setups[id].humanMinutes}`);
  assert.ok(model({ W: 1, flaw: { noFloor: true } }).setups.skill.humanMinutes < SWITCH + 186.6 / 64, 'without the floor the minutes are lower at 1M (a check of this test)');
});

t('JSON, the human minutes stop at the end of the job plus one switch: with many messages an agent session, at 1B, at 100M and with --switch 20', async () => {
  const cases = [
    { id: 'heavy', args: ['--size', '1B', '--set', 'heavy.interactions=5'], o: { set: { 'heavy.interactions': 5 } }, sw: SWITCH, minGain: 0.05 },
    { id: 'skill', args: ['--size', '100M', '--set', 'skill.interactions=5'], o: { W: 100, set: { 'skill.interactions': 5 } }, sw: SWITCH, minGain: 0.02 },
    { id: 'skill', args: ['--size', '1B', '--switch', '20', '--set', 'skill.interactions=5'], o: { sw: 20, set: { 'skill.interactions': 5 } }, sw: 20, minGain: 0.05 },
    { id: 'noskill', args: ['--size', '1B', '--set', 'noskill.atOnce=7'], o: { set: { 'noskill.atOnce': 7 } }, sw: SWITCH, minGain: 0.05 },
  ];
  for (const { id, args, o, sw, minGain } of cases) {
    const j = await json(['--json', '--pay', '40', ...args]);
    const m = model({ W: 1000, pay: 40, ...o });
    const label = `${id} with ${args.join(' ')}`;
    assert.ok(Math.abs(m.setups[id].humanMinutes - (m.setups[id].time + sw)) < 1e-9, `in the model the job's end caps ${label} (a check of this test)`);
    assert.ok(model({ W: 1000, ...o, flaw: { noRunCap: true } }).setups[id].humanMinutes > m.setups[id].humanMinutes * (1 + minGain), `without the cap ${label} has more minutes (a check of this test)`);
    near(j.setups[id].humanMinutes - j.setups[id].time, sw, `humanMinutes less time is the switch (${sw} minutes) for ${label}`);
    near(j.setups[id].humanMinutes, m.setups[id].humanMinutes, `humanMinutes for ${label}`);
    near(j.setups[id].humanUsd, m.setups[id].humanUsd, `humanUsd for ${label}`);
  }
});

t('--price replaces the price: the bills, the hour of the user in tokens and the risk of a question follow it', async () => {
  for (const price of [2, 0.25]) {
    const j = await json(['--json', '--pay', '40', '--price', String(price)]);
    const m = model({ W: 1000, pay: 40, price });
    checkJson(j, m, `price ${price}`);
    near(j.price, price, 'the price echoed');
    near(j.hour.tokens, 40 / price, 'tokens of an hour = pay / price');
  }
  const base = model({ W: 1000, pay: 40 });
  const dear = model({ W: 1000, pay: 40, price: 2 });
  assert.ok(relDiff(dear.setups.skill.bill, base.setups.skill.bill) > 0.1 && relDiff(dear.questions[2].risk, base.questions[2].risk) > 0.1, 'the price moves the bills and the risk (a check of this test)');
});

t('the size takes M or B in either case: 250m, 2.5b and 1000B are 250, 2500 and 1000000 millions', async () => {
  for (const [arg, W] of [['250m', 250], ['250M', 250], ['2.5b', 2500], ['2.5B', 2500], ['1000B', 1e6], ['1M', 1]]) {
    const j = await json(['--json', '--pay', '40', '--size', arg]);
    near(j.size, W, `--size ${arg}`);
    checkJson(j, model({ W, pay: 40 }), `--size ${arg}`);
  }
});

// ---- 2. --set ------------------------------------------------------------------------------------------------------------------

t('--set noskill.D=10: the bill of noskill falls, and the extra term of the others (late D above this skill\'s) is whole', async () => {
  const set = { 'noskill.D': 10 };
  const j = await json(['--json', '--pay', '40', ...setArgs(set)]);
  const m = model({ W: 1000, pay: 40, set });
  checkJson(j, m, 'noskill.D=10');
  const base = model({ W: 1000, pay: 40 });
  assert.ok(relDiff(m.setups.noskill.bill, base.setups.noskill.bill) > 0.05, 'noskill.D moves its bill (a check of this test)');
  const noExtra = model({ W: 1000, pay: 40, set, flaw: { noExtra: true } });
  assert.ok(relDiff(noExtra.setups.noskill.humanMinutes, m.setups.noskill.humanMinutes) > 0.01 && relDiff(noExtra.setups.noskill.bill, m.setups.noskill.bill) > 0.004,
    'the extra term of noskill shows in its minutes and in its bill at 1B (a check of this test)');
});

t('--set heavy.reviewSize=0.25: the reviews of heavy shrink with the size of a review and no other setup moves', async () => {
  const set = { 'heavy.reviewSize': 0.25 };
  const j = await json(['--json', '--pay', '40', ...setArgs(set)]);
  const m = model({ W: 1000, pay: 40, set });
  checkJson(j, m, 'heavy.reviewSize=0.25');
  const base = model({ W: 1000, pay: 40 });
  near(j.setups.heavy.reviews, base.setups.heavy.reviews * 0.25 / REVIEW_SIZE, 'heavy reviews shrink by the ratio of the two sizes');
  for (const id of ['noskill', 'light']) near(j.setups[id].bill, base.setups[id].bill, `${id} bill is as without --set`);
  assert.ok(relDiff(m.setups.heavy.bill, base.setups.heavy.bill) > 0.05, 'reviewSize moves the heavy bill (a check of this test)');
});

t('--set skill.D=12: the skill\'s own redo moves, and the extra term of the other setups (their D less this skill\'s) moves with it', async () => {
  const set = { 'skill.D': 12 };
  const j = await json(['--json', '--pay', '40', ...setArgs(set)]);
  const m = model({ W: 1000, pay: 40, set });
  checkJson(j, m, 'skill.D=12');
  const base = model({ W: 1000, pay: 40 });
  assert.ok(relDiff(m.setups.skill.bill, base.setups.skill.bill) > 0.02, 'skill.D moves the skill bill (a check of this test)');
  // noskill's D (16) is above the skill's D, so its extra term is what skill.D=12 shortens: its human minutes fall with no change in its own factors
  assert.ok(m.setups.noskill.humanMinutes < base.setups.noskill.humanMinutes, 'the extra term of noskill falls when skill.D rises (a check of this test)');
  near(j.setups.noskill.humanMinutes, m.setups.noskill.humanMinutes, 'noskill humanMinutes follow skill.D');
  assert.ok(relDiff(model({ W: 1000, pay: 40, set: { 'skill.D': 12 }, flaw: { noExtra: true } }).setups.noskill.humanMinutes, m.setups.noskill.humanMinutes) > 0.01, 'a script that leaves out the extra term differs here (a check of this test)');
});

t('--set sets each of the eighteen factors, on a setup of its own, and a given value of 0 is taken', async () => {
  const cases = [
    { 'noskill.reviews': 0.5 }, { 'light.reviewSize': 2 }, { 'heavy.text': 60 }, { 'skill.A': 50 }, { 'noskill.B': 8 },
    { 'light.C': 2 }, { 'heavy.D': 3 }, { 'heavy.interactions': 1.5 }, { 'light.perSitting': 4 },
    { 'noskill.D': 0 }, { 'light.text': 0 }, { 'noskill.again': 0.3 }, { 'light.plan': 0.1 }, { 'heavy.context': 250 }, { 'noskill.full': 900 }, { 'skill.compactions': 6 }, { 'noskill.drift': 0.5 },
    { 'light.atOnce': 4 }, { 'noskill.sonnet': 0.3 }, { 'heavy.questions': 0.1 }, { 'skill.drift': 0 }, { 'skill.sonnet': 0 },
  ];
  for (const set of cases) {
    const j = await json(['--json', '--pay', '40', ...setArgs(set)]);
    checkJson(j, model({ W: 1000, pay: 40, set }), `--set ${Object.keys(set)[0]}=${Object.values(set)[0]}`);
  }
});

t('--set given several times: each applies, two on one setup and one on another', async () => {
  const set = { 'noskill.D': 2, 'noskill.A': 1, 'heavy.text': 22, 'skill.perSitting': 3 };
  const j = await json(['--json', '--pay', '60', '--size', '250M', ...setArgs(set)]);
  checkJson(j, model({ W: 250, pay: 60, set }), 'four --set');
});

// ---- 3. the questions ------------------------------------------------------------------------------------------------------------

t('a question answers by its pay: at 40 USD an hour a detail is a guess, a shared choice waits until you are there and the direction interrupts; at 5 the three interrupt', async () => {
  const expected = {
    5: ['ask-interrupt', 'ask-interrupt', 'ask-interrupt'],
    40: ['guess', 'ask-present', 'ask-interrupt'],
    120: ['guess', 'ask-present', 'ask-interrupt'],
    300: ['guess', 'guess', 'ask-interrupt'],
  };
  for (const pay of [5, 40, 120, 300]) {
    const m = model({ pay });
    assert.deepEqual(m.questions.map((q) => q.answer), expected[pay], `the model's answers at pay ${pay} (a check of this test)`);
    const j = await json(['--json', '--pay', String(pay)]);
    checkJson(j, m, `pay ${pay}`);
    assert.deepEqual(j.questions.map((q) => q.answer), expected[pay], `answers at pay ${pay}`);
  }
});

t('--switch 20 moves the answers: a detail interrupts at pay 2, waits at pay 5 and the direction at 300; at 40 the three stand as they do by default', async () => {
  const expected = {
    2: ['ask-interrupt', 'ask-interrupt', 'ask-interrupt'],
    5: ['ask-present', 'ask-interrupt', 'ask-interrupt'],
    40: ['guess', 'ask-present', 'ask-interrupt'],
    300: ['guess', 'guess', 'ask-present'],
  };
  for (const pay of [2, 5, 40, 300]) {
    const m = model({ pay, sw: 20 });
    assert.deepEqual(m.questions.map((q) => q.answer), expected[pay], `the model's answers at pay ${pay} and switch 20 (a check of this test)`);
    const j = await json(['--json', '--pay', String(pay), '--switch', '20']);
    checkJson(j, m, `pay ${pay} switch 20`);
    assert.deepEqual(j.questions.map((q) => q.answer), expected[pay], `answers at pay ${pay} and switch 20`);
  }
  assert.notDeepEqual(model({ pay: 5 }).questions.map((q) => q.answer), expected[5], 'the default switch gives another answer at pay 5 (a check of this test)');
});

t('a question changes its answer at the break-even pay, not before: a detail and a choice (interrupt against present), and the three with --switch 20', async () => {
  const cases = [
    ['detail', interruptSlope(SWITCH), 'ask-interrupt', 'ask-present', 0, SWITCH],
    ['choice', interruptSlope(SWITCH), 'ask-interrupt', 'ask-present', 1, SWITCH],
    ['detail', interruptSlope(20), 'ask-interrupt', 'ask-present', 0, 20],
    ['choice', interruptSlope(20), 'ask-interrupt', 'ask-present', 1, 20],
    ['direction', interruptSlope(20), 'ask-interrupt', 'ask-present', 2, 20],
    ['detail', ANSWER_MIN / 60, 'ask-present', 'guess', 0, SWITCH],
    ['choice', ANSWER_MIN / 60, 'ask-present', 'guess', 1, SWITCH],
  ];
  for (const [id, slope, below, above, idx, sw] of cases) {
    const pay = breakEven(id, slope, { sw });
    assert.ok(pay > 0 && Number.isFinite(pay), `the break-even of ${id} at switch ${sw} is a pay (a check of this test)`);
    for (const [factor, want] of [[0.98, below], [1.02, above]]) {
      const p = pay * factor;
      const j = await json(['--json', '--pay', String(p), ...(sw === SWITCH ? [] : ['--switch', String(sw)])]);
      assert.equal(j.questions[idx].id, id);
      assert.equal(j.questions[idx].answer, want, `${id} at pay ${p} and switch ${sw} (break-even ${pay})`);
      near(j.questions[idx].risk, model({ pay: p, sw }).questions[idx].risk, `${id} risk at pay ${p}`);
    }
  }
});

t('a question does not change with the size of the job or with a setup: its risk is the same at 1M, 1B and under --set', async () => {
  const base = await json(['--json', '--pay', '50']);
  const small = await json(['--json', '--pay', '50', '--size', '1M', '--set', 'noskill.D=5', '--set', 'skill.A=1']);
  const m = model({ pay: 50 });
  checkJson(base, m, 'pay 50');
  assert.deepEqual(small.questions, base.questions, 'the questions at 1M under --set are those of 1B');
  near(small.answer.present, m.answer.present, 'answer.present at 1M');
});

t('the answer block: what an answer costs when the user is there and when it interrupts him, in USD and in tokens', async () => {
  const j = await json(['--json', '--pay', '75', '--price', '1.5']);
  const m = model({ pay: 75, price: 1.5 });
  near(j.answer.present, m.answer.present, 'answer.present');
  near(j.answer.interrupt, m.answer.interrupt, 'answer.interrupt');
  near(j.answer.presentTokens, m.answer.present / 1.5, 'answer.presentTokens');
  near(j.answer.interruptTokens, m.answer.interrupt / 1.5, 'answer.interruptTokens');
});

// ---- 4. --by -----------------------------------------------------------------------------------------------------------------

const PAYS = [30, 40, 50, 60, 70, 80, 90, 100];
const SIZES = [1, 10, 100, 1000, 10000, 100000, 1000000];
const SIZE_LABELS = { 1: ['1M', '1.0M'], 10: ['10M'], 100: ['100M'], 1000: ['1B', '1.0B'], 10000: ['10B'], 100000: ['100B'], 1000000: ['1000B'] };

t('--by pay --json: one row per pay from 30 to 100, the hour of the user in tokens, the four bills; the default size is 1B', async () => {
  const j = await json(['--by', 'pay', '--json']);
  assert.equal(j.by, 'pay');
  near(j.size, 1000, 'size');
  near(j.price, PRICE, 'price');
  assert.deepEqual(j.rows.map((r) => r.pay), PAYS);
  for (const r of j.rows) {
    near(r.hourTokens, r.pay / PRICE, `hourTokens at pay ${r.pay}`);
    checkBills(r.bills, model({ W: 1000, pay: r.pay }), `pay ${r.pay}`);
  }
});

t('--by pay --json with --size, --price and --set: the three move the rows', async () => {
  const set = { 'noskill.D': 2 };
  const j = await json(['--by', 'pay', '--json', '--size', '50M', '--price', '2', ...setArgs(set)]);
  near(j.size, 50, 'size');
  near(j.price, 2, 'price');
  for (const r of j.rows) {
    near(r.hourTokens, r.pay / 2, `hourTokens at pay ${r.pay}`);
    checkBills(r.bills, model({ W: 50, pay: r.pay, price: 2, set }), `pay ${r.pay}`);
  }
});

t('--by size --json: one row per size from 1M to 1000B at the given pay, 40 when no pay is given', async () => {
  const j = await json(['--by', 'size', '--json']);
  assert.equal(j.by, 'size');
  near(j.pay, 40, 'pay');
  near(j.price, PRICE, 'price');
  assert.deepEqual(j.rows.map((r) => r.size), SIZES);
  for (const r of j.rows) checkBills(r.bills, model({ W: r.size, pay: 40 }), `size ${r.size}`);
  const j60 = await json(['--by', 'size', '--json', '--pay', '60', '--price', '1.2']);
  near(j60.pay, 60, 'pay');
  near(j60.price, 1.2, 'price');
  for (const r of j60.rows) checkBills(r.bills, model({ W: r.size, pay: 60, price: 1.2 }), `size ${r.size} pay 60`);
});

/** The lines of a --by table: title, header and rows, with the tokens of the pay rows. */
function byTable(stdout) {
  const lines = nonblank(stdout);
  return { title: lines[0], header: lines[1], rows: lines.slice(2), count: lines.length };
}
/** A row holds `parts` as whole words, in order, after its first word. */
function holdsInOrder(row, parts, what) {
  const words = row.split(/[\s()]+/).filter(Boolean);
  let at = 1;
  for (const p of parts) {
    const found = words.indexOf(p, at);
    assert.ok(found >= 0, `${what}: "${p}" is not in the row after "${words.slice(0, at).join(' ')}": ${row}`);
    at = found + 1;
  }
  return words;
}
function checkByHeader(header) {
  let at = -1;
  for (const name of SETUP_NAMES) {
    const found = header.indexOf(name, at + 1);
    assert.ok(found > at, `the header names ${name} after the one before: ${header}`);
    at = found;
  }
}

t('--by pay as text: a title line, a header line with the four setups, and a line per pay with the bills, each with its ratio, and the tokens of an hour', async () => {
  const r = await runOk(['--by', 'pay']);
  const table = byTable(r.stdout);
  assert.equal(table.count, 2 + PAYS.length, `one title line, one header line and ${PAYS.length} rows: ${JSON.stringify(nonblank(r.stdout))}`);
  checkByHeader(table.header);
  PAYS.forEach((pay, i) => {
    const m = model({ W: 1000, pay });
    // the text of --by pay holds the ratio beside a bill (`1,553 x1.15`)
    const words = holdsInOrder(table.rows[i], SETUP_IDS.flatMap((id) => [fmtUsd(m.setups[id].bill), `x${m.setups[id].ratio.toFixed(2)}`]), `pay ${pay} bills, each with its ratio`);
    assert.equal(words[0], String(pay), `the row of pay ${pay} starts with the pay`);
    // the row ends with the tokens of an hour by the token rule and then the word `tokens` (`42M tokens`)
    assert.deepEqual(words.slice(-2), [fmtTokens(pay / PRICE), 'tokens'], `the row of pay ${pay} ends with the tokens of an hour and the word tokens`);
  });
});

t('--by size as text: a title line, a header line, and a line per size from 1M to 1000B with the bills at the given pay', async () => {
  const r = await runOk(['--by', 'size', '--pay', '60']);
  const table = byTable(r.stdout);
  assert.equal(table.count, 2 + SIZES.length, `one title line, one header line and ${SIZES.length} rows: ${JSON.stringify(nonblank(r.stdout))}`);
  checkByHeader(table.header);
  SIZES.forEach((W, i) => {
    const m = model({ W, pay: 60 });
    const words = holdsInOrder(table.rows[i], SETUP_IDS.map((id) => fmtUsd(m.setups[id].bill)), `size ${W} bills`);
    assert.ok(SIZE_LABELS[W].includes(words[0]), `the row of size ${W} starts with its size, one of ${SIZE_LABELS[W].join(' ')}: ${table.rows[i]}`);
  });
});

// ---- 5. the text ------------------------------------------------------------------------------------------------------------

t('text, pay 40 at 1B: every line of the text result, with its labels, its order, and its numbers by the formula', async () => {
  const r = await runOk(['--pay', '40']);
  assert.ok(!r.stdout.includes('Your pay, USD an hour'), 'no prompt with --pay');
  assert.deepEqual(nonblank(r.stdout), expectedLines(model({ W: 1000, pay: 40 })));
});

t('text, pay 60 at 1B: the line of the pay, the hour of the user and the questions follow the pay', async () => {
  const r = await runOk(['--pay', '60', '--size', '1B']);
  assert.deepEqual(nonblank(r.stdout), expectedLines(model({ W: 1000, pay: 60 })));
});

t('text, 10M at pay 40 with --price 1.25 and --set: the title names the job size, the first line the price in three decimals, the minutes in "min"', async () => {
  const set = { 'noskill.D': 2, 'heavy.reviewSize': 0.25 };
  const r = await runOk(['--pay', '40', '--size', '10M', '--price', '1.25', ...setArgs(set)]);
  const lines = nonblank(r.stdout);
  assert.deepEqual(lines, expectedLines(model({ W: 10, pay: 40, price: 1.25, set })));
  assert.equal(lines[0], 'The equation in USD: your pay 40 USD an hour, a token 1.250 USD per million.');
  assert.equal(lines[3], '2. A job of 10M tokens of work, under four setups');
});

t('text, 1M: every setup has the human floor of a switch and an answer, "10 min" (7.5 + 186.6 / 64), and the redo is capped at the size of the job', async () => {
  const r = await runOk(['--pay', '40', '--size', '1M']);
  const lines = nonblank(r.stdout);
  assert.deepEqual(lines, expectedLines(model({ W: 1, pay: 40 })));
  assert.equal(fmtTime(SWITCH + 186.6 / 64), '10 min', 'this file\'s floor (a check of this test)');
  assert.equal(lines.find((l) => l.startsWith(' Your time ') && !l.startsWith(' Your time, ')), ' Your time 10 min 10 min 10 min 10 min');
});

t('text, 1000B: the largest size prints with its B and its M of USD', async () => {
  const r = await runOk(['--pay', '40', '--size', '1000B']);
  const lines = nonblank(r.stdout);
  assert.deepEqual(lines, expectedLines(model({ W: 1e6, pay: 40 })));
  assert.ok(lines.some((l) => /^ The bill, USD [\d.]+M /.test(l)), `a bill in M of USD: ${lines.join(' / ')}`);
});

t('tokens print in M below 1000, in B with one decimal below 10000 and in B rounded from there: the hour of the user at 10, 1000 and 10000 and next to them', async () => {
  const cases = [[5, '5.0M'], [9.4, '9.4M'], [10, '10M'], [999, '999M'], [1000, '1.0B'], [1500, '1.5B'], [10000, '10B'], [123456, '123B']];
  for (const [p, want] of cases) {
    assert.equal(fmtTokens(p), want, `this file's rule for ${p} (a check of this test)`);
    const r = await runOk(['--pay', String(p), '--price', '1']);
    const line = nonblank(r.stdout).find((l) => l.startsWith(' An hour of you costs what '));
    assert.ok(line, `no "An hour of you" line: ${shown(r)}`);
    assert.ok(line.startsWith(` An hour of you costs what ${want} tokens cost:`), `${p}M tokens print as ${want}: ${line}`);
  }
  const r = await runOk(['--pay', '10', '--price', '1']);
  assert.ok(nonblank(r.stdout).includes(` An hour of you costs what 10M tokens cost: ${(10 / SESSION).toFixed(1)} agent sessions.`), 'the sessions have one decimal: 1.2');
});

t('the range of a token count is picked before the rounding: 9.96M prints 10.0M, 999.7M prints 1000M, 9996M prints 10.0B', async () => {
  for (const [p, want] of [[9.96, '10.0M'], [999.7, '1000M'], [9996, '10.0B']]) {
    assert.equal(fmtTokens(p), want, `this file's rule for ${p} (a check of this test)`);
    const r = await runOk(['--pay', String(p), '--price', '1']);
    const line = nonblank(r.stdout).find((l) => l.startsWith(' An hour of you costs what '));
    assert.ok(line.startsWith(` An hour of you costs what ${want} tokens cost:`), `${p}M tokens print as ${want}: ${line}`);
  }
});

/** The pay that gives the bill of `id` a target value, at the job's size and the price (the minutes and the tokens do not depend on either). */
function payForBill(target, { W, price, id = 'skill' }) {
  const s = model({ W, pay: 1, price }).setups[id];
  return (target - price * s.tokens) * 60 / s.humanMinutes;
}
const billRow = (lines) => lines.find((l) => l.startsWith(' The bill, USD '));

t('USD prints with one decimal under 10, rounded under 10000 with a comma, in k under a million and in M from there: the bill at 9.94, 10, 100, 1000, 9999, 10000 USD and a million', async () => {
  const cases = [
    [9.94, '9.9'], [10.00001, '10'], [99.4, '99'], [100.2, '100'], [1000.2, '1,000'], [9999.4, '9,999'],
    [10000.4, '10k'], [999400, '999k'], [1000400, '1.00M'], [12345678, '12.35M'],
  ];
  for (const [target, want] of cases) {
    const pay = payForBill(target, { W: 1, price: 1 });
    const m = model({ W: 1, pay, price: 1 });
    assert.equal(fmtUsd(m.setups.skill.bill), want, `this file's rule for a bill of ${target} (a check of this test)`);
    const r = await runOk(['--pay', String(pay), '--size', '1M', '--price', '1']);
    const lines = nonblank(r.stdout);
    assert.equal(billRow(lines), expectedLines(m).find((l) => l.startsWith(' The bill, USD ')), `a bill of ${target} USD reads ${want}`);
    assert.ok(billRow(lines).endsWith(` ${want}`), `the bill of this skill, ${target} USD, ends the row as ${want}: ${billRow(lines)}`);
  }
});

t('the range of a USD amount is picked before the rounding: 9.96 prints 10.0, 99.7 prints 100, 9999.7 prints 10,000, 999700 prints 1000k', async () => {
  for (const [target, want] of [[9.96, '10.0'], [99.7, '100'], [9999.7, '10,000'], [999700, '1000k']]) {
    const pay = payForBill(target, { W: 1, price: 1 });
    const m = model({ W: 1, pay, price: 1 });
    assert.equal(fmtUsd(m.setups.skill.bill), want, `this file's rule for a bill of ${target} (a check of this test)`);
    const r = await runOk(['--pay', String(pay), '--size', '1M', '--price', '1']);
    assert.ok(billRow(nonblank(r.stdout)).endsWith(` ${want}`), `the bill of this skill, ${target} USD, ends the row as ${want}: ${billRow(nonblank(r.stdout))}`);
  }
});

/** The size, in millions, at which the run of the skill is `minutes` (the run grows with the size). */
function sizeForRun(minutes) {
  let lo = 1;
  let hi = 1e6;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (model({ W: mid }).setups.skill.time < minutes) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

t('a time prints in min under 120 minutes and in h from there: the run of the skill at 59, 119, 120 and 121 minutes and beyond', async () => {
  const cases = [[59.4, '59 min'], [119.4, '119 min'], [119.999, '120 min'], [120.001, '2 h'], [120.4, '2 h'], [401, '7 h']];
  for (const [minutes, want] of cases) {
    const W = sizeForRun(minutes);
    assert.ok(W >= 1 && W < 1e6, `a size for ${minutes} minutes (a check of this test)`);
    const m = model({ W, pay: 40 });
    assert.equal(fmtTime(m.setups.skill.time), want, `this file's rule for ${minutes} minutes (a check of this test)`);
    const r = await runOk(['--pay', '40', '--size', `${W}M`]);
    const row = nonblank(r.stdout).find((l) => l.startsWith(' The job takes '));
    assert.equal(row, expectedLines(m).find((l) => l.startsWith(' The job takes ')), `the run at ${minutes} minutes`);
    assert.ok(row.endsWith(` ${want}`), `the run of this skill, ${minutes} minutes, ends the row as ${want}: ${row}`);
  }
});

t('ratios print with two decimals after an x, and this skill is x1.00', async () => {
  const r = await runOk(['--pay', '85', '--size', '250M']);
  const row = nonblank(r.stdout).find((l) => l.startsWith(' Against this skill '));
  assert.match(row, /^ Against this skill x\d+\.\d\d x\d+\.\d\d x\d+\.\d\d x1\.00$/);
  assert.equal(row, expectedLines(model({ W: 250, pay: 85 })).find((l) => l.startsWith(' Against this skill ')));
});

// ---- 6. the prompt -------------------------------------------------------------------------------------------------------------

const countOf = (text, piece) => text.split(piece).length - 1;
function afterPrompts(stdout) {
  const at = stdout.indexOf('The equation in USD:');
  assert.ok(at >= 0, `no result in stdout: ${JSON.stringify(stdout.slice(0, 400))}`);
  return { before: stdout.slice(0, at), result: stdout.slice(at) };
}
const onlyPromptsAndMessages = (before) => before.split(PROMPT).join('').split(BAD_LINE).join('').trim() === '';
// after a pay read from a stdin that is no terminal the script prints a line end, so the result starts on a line of its own
const ownLine = (before) => assert.ok(before.endsWith('\n'), `the result starts on a line of its own, after the prompt line: ${JSON.stringify(before.slice(-60))}`);

t('the prompt, an empty line: the pay is 40', async () => {
  const r = await runOk([], { input: '\n' });
  assert.ok(r.stdout.startsWith(PROMPT), `stdout starts with the prompt: ${JSON.stringify(r.stdout.slice(0, 80))}`);
  const { before, result } = afterPrompts(r.stdout);
  assert.equal(countOf(before, PROMPT), 1, 'one prompt');
  assert.equal(countOf(r.stdout, BAD_LINE), 0, 'no complaint on an empty line');
  assert.ok(onlyPromptsAndMessages(before));
  ownLine(before);
  assert.deepEqual(nonblank(result), expectedLines(model({ W: 1000, pay: 40 })));
});

t('the prompt, the end of the input with no line: the pay is 40', async () => {
  const r = await runOk([], { input: '' });
  assert.ok(r.stdout.startsWith(PROMPT));
  assert.equal(countOf(r.stdout, BAD_LINE), 0, 'no complaint at the end of the input');
  assert.deepEqual(nonblank(afterPrompts(r.stdout).result), expectedLines(model({ W: 1000, pay: 40 })));
});

t('the prompt, a number: the pay is that number, and the second line of stdin is not read', async () => {
  const r = await runOk([], { input: '55\n99\n' });
  assert.ok(r.stdout.startsWith(PROMPT));
  const { before, result } = afterPrompts(r.stdout);
  assert.equal(countOf(before, PROMPT), 1, 'one prompt');
  assert.ok(onlyPromptsAndMessages(before));
  ownLine(before);
  assert.deepEqual(nonblank(result), expectedLines(model({ W: 1000, pay: 55 })));
});

t('the prompt, a bad line and then a number: one complaint, the prompt again, and the number is the pay', async () => {
  const r = await runOk([], { input: 'abc\n55\n' });
  assert.ok(r.stdout.startsWith(PROMPT));
  const { before, result } = afterPrompts(r.stdout);
  assert.equal(countOf(r.stdout, BAD_LINE), 1, 'one complaint, printed on stdout');
  assert.equal(countOf(before, PROMPT), 2, 'the prompt again');
  assert.ok(onlyPromptsAndMessages(before), `only prompts and the complaint before the result: ${JSON.stringify(before)}`);
  ownLine(before);
  assert.deepEqual(nonblank(result), expectedLines(model({ W: 1000, pay: 55 })));
});

t('the prompt, two bad lines (0, then -3) and then a number: two complaints and the number is the pay', async () => {
  const r = await runOk([], { input: '0\n-3\n70\n' });
  const { before, result } = afterPrompts(r.stdout);
  assert.equal(countOf(r.stdout, BAD_LINE), 2, 'two complaints');
  assert.equal(countOf(before, PROMPT), 3, 'three prompts');
  assert.deepEqual(nonblank(result), expectedLines(model({ W: 1000, pay: 70 })));
});

t('the prompt, a bad line and then an empty line: the pay is 40', async () => {
  const r = await runOk([], { input: 'xyz\n\n' });
  assert.equal(countOf(r.stdout, BAD_LINE), 1, 'one complaint');
  assert.deepEqual(nonblank(afterPrompts(r.stdout).result), expectedLines(model({ W: 1000, pay: 40 })));
});

t('the prompt, three bad lines: the third prints the complaint too, then one line on stderr and exit 2; there is no result, and a good line after them is not read', async () => {
  const r = await run([], { input: 'abc\n0\n-5\n55\n' });
  assert.ok(!r.timedOut, `the run did not end: ${shown(r)}`);
  assert.equal(r.status, 2, `exit 2 expected: ${shown(r)}`);
  assert.ok(r.stdout.startsWith(PROMPT), `the prompt was printed: ${shown(r)}`);
  assert.equal(r.stdout.includes('The equation in USD'), false, 'no result');
  assert.equal(countOf(r.stdout, BAD_LINE), 3, `a complaint for each of the three bad lines, on stdout: ${shown(r)}`);
  assert.equal(countOf(r.stdout, PROMPT), 3, 'a prompt before each of the three lines');
  assert.equal(r.stderr.split('\n').filter((l) => l.trim() !== '').length, 1, `one line on stderr: ${JSON.stringify(r.stderr)}`);
});

t('--pay, --json, --by and --numbers print no prompt and do not read stdin (the stdin stays open and the run ends)', async () => {
  for (const args of [['--pay', '40'], ['--json'], ['--by', 'pay'], ['--by', 'size', '--json'], ['--numbers']]) {
    const r = await runOk(args);
    assert.equal(r.stdout.includes('Your pay, USD an hour'), false, `no prompt for ${args.join(' ')}`);
  }
});

// ---- 7. the argument errors ----------------------------------------------------------------------------------------------------

const BAD_CALLS = [
  [['--frobnicate'], ['--frobnicate']],
  [['--pay', '40', '--frobnicate'], ['--frobnicate']],
  [['--pay'], ['--pay']],
  [['--pay', '0'], ['--pay', '0']],
  [['--pay', '-5'], ['--pay', '-5']],
  [['--pay', 'abc'], ['--pay', 'abc']],
  [['--json', '--pay', '0'], ['--pay', '0']],
  [['--size'], ['--size']],
  [['--pay', '40', '--size', '0.9M'], ['--size', '0.9M']],
  [['--pay', '40', '--size', '1001B'], ['--size', '1001B']],
  [['--pay', '40', '--size', '5'], ['--size', '5']],
  [['--pay', '40', '--size', '50K'], ['--size', '50K']],
  [['--pay', '40', '--size', 'abc'], ['--size', 'abc']],
  [['--pay', '40', '--price'], ['--price']],
  [['--pay', '40', '--price', '0'], ['--price', '0']],
  [['--pay', '40', '--price', '-1'], ['--price', '-1']],
  [['--pay', '40', '--price', 'abc'], ['--price', 'abc']],
  [['--pay', '40', '--switch'], ['--switch']],
  [['--pay', '40', '--switch', '-1'], ['--switch', '-1']],
  [['--pay', '40', '--switch', '121'], ['--switch', '121']],
  [['--pay', '40', '--switch', 'abc'], ['--switch', 'abc']],
  [['--json', '--switch', '200'], ['--switch', '200']],
  [['--numbers', '--switch', '-0.5'], ['--switch', '-0.5']],
  [['--by', 'pay', '--switch', 'abc'], ['--switch', 'abc']],
  [['--pay', '40', '--set'], ['--set']],
  [['--pay', '40', '--set', 'noskill.D'], ['noskill.D', '--set']],
  [['--pay', '40', '--set', 'noskill.D='], ['noskill.D=', '--set']],
  [['--pay', '40', '--set', 'nosuchsetup.D=1'], ['nosuchsetup']],
  [['--pay', '40', '--set', 'noskill.nosuchfactor=1'], ['nosuchfactor']],
  [['--pay', '40', '--set', 'heavy.reviewsize=1'], ['reviewsize']],
  [['--pay', '40', '--set', 'noskill.D=-1'], ['noskill.D=-1', '-1', '--set']],
  [['--pay', '40', '--set', 'noskill.D=abc'], ['noskill.D=abc', 'abc', '--set']],
  [['--by'], ['--by']],
  [['--by', 'hour'], ['hour', '--by']],
  [['--check'], ['--check']],
  [['--update'], ['--update']],
  [['--numbers', '--json'], ['--numbers', '--json']], // --numbers with --json or --by is exit 2
  [['--numbers', '--by', 'pay'], ['--numbers', '--by']],
];

t('an argument error: exit 2, one line on stderr that names the fault, and nothing on stdout', async () => {
  for (const [args, names] of BAD_CALLS) {
    const r = await run(args);
    assert.ok(!r.timedOut, `the run did not end (a prompt, or a read of stdin?): ${shown(r)}`);
    assert.equal(r.status, 2, `exit 2 for ${args.join(' ')}: ${shown(r)}`);
    assert.equal(r.stdout, '', `nothing on stdout for ${args.join(' ')}: ${shown(r)}`);
    const lines = r.stderr.split('\n').filter((l) => l.trim() !== '');
    assert.equal(lines.length, 1, `one line on stderr for ${args.join(' ')}: ${JSON.stringify(r.stderr)}`);
    assert.ok(names.some((n) => r.stderr.includes(n)), `the line names the fault (one of ${names.join(' | ')}) for ${args.join(' ')}: ${JSON.stringify(r.stderr)}`);
    assertAscii(r.stderrBuf, `stderr of ${args.join(' ')}`);
  }
});

t('the edges of a range are taken: --size 1M and 1000B, --pay 0.5, --price 0.001, --switch 0 and 120, --set to 0', async () => {
  for (const args of [['--size', '1M'], ['--size', '1000B'], ['--pay', '0.5'], ['--price', '0.001'], ['--switch', '0'], ['--switch', '120'], ['--set', 'noskill.D=0'], ['--set', 'skill.reviews=0']]) {
    const r = await runOk(['--json', '--pay', '40', ...args]);
    JSON.parse(r.stdout);
  }
});

t('--switch takes a number from 0 to 120: 0, 0.5, 7.5, 60 and 120 are taken as given; -1, -0.5, 120.5, 121 and a word are exit 2 with one line on stderr and nothing on stdout', async () => {
  for (const sw of [0, 0.5, 7.5, 60, 120]) {
    const j = await json(['--json', '--pay', '40', '--switch', String(sw)]);
    near(j.switch, sw, `--switch ${sw} is taken as given`);
  }
  for (const bad of ['-1', '-0.5', '120.5', '121', 'abc']) {
    const r = await run(['--json', '--pay', '40', '--switch', bad]);
    assert.ok(!r.timedOut, `the run did not end: ${shown(r)}`);
    assert.equal(r.status, 2, `exit 2 for --switch ${bad}: ${shown(r)}`);
    assert.equal(r.stdout, '', `nothing on stdout for --switch ${bad}: ${shown(r)}`);
    const lines = r.stderr.split('\n').filter((l) => l.trim() !== '');
    assert.equal(lines.length, 1, `one line on stderr for --switch ${bad}: ${JSON.stringify(r.stderr)}`);
    assert.ok(r.stderr.includes('--switch') || r.stderr.includes(bad), `the line names the fault, --switch or ${bad}: ${JSON.stringify(r.stderr)}`);
  }
  const missing = await run(['--json', '--pay', '40', '--switch']);
  assert.equal(missing.status, 2, `exit 2 for --switch with no value: ${shown(missing)}`);
  assert.equal(missing.stdout, '', 'nothing on stdout');
});

// ---- 8. ASCII and line ends ------------------------------------------------------------------------------------------------------

t('no byte above 127 and no CR in what is printed: text, --by in both forms, --json, --numbers, --help and the prompt run', async () => {
  const calls = [
    { args: ['--pay', '40'] }, { args: ['--pay', '75', '--size', '2.5B', '--price', '1.1'] }, { args: ['--by', 'pay'] }, { args: ['--by', 'size'] },
    { args: ['--json'] }, { args: ['--by', 'pay', '--json'] }, { args: ['--numbers'] }, { args: ['--help'] }, { args: [], input: 'abc\n55\n' },
    { args: ['--pay', '40', '--switch', '20'] }, { args: ['--by', 'pay', '--switch', '7.5'] }, { args: ['--numbers', '--switch', '7'] },
  ];
  for (const { args, input } of calls) {
    const r = await runOk(args, { input });
    assert.ok(r.stdout.length > 20, `${args.join(' ') || '(prompt)'} prints its output: ${shown(r)}`);
    assertAscii(r.stdoutBuf, `stdout of ${args.join(' ') || '(prompt)'}`);
    assertAscii(r.stderrBuf, `stderr of ${args.join(' ') || '(prompt)'}`);
  }
  const r = await runOk(['--pay', '40']);
  assert.ok(r.stdout.includes('x1.15') || /x\d\.\d\d/.test(r.stdout), 'a ratio is written with the letter x');
});

// ---- 9. --numbers ------------------------------------------------------------------------------------------------------------

/** The Markdown tables of a text: each a list of rows of trimmed cells; the header and the separator row are told apart. */
function tablesOf(text) {
  const tables = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('|')) {
      const cells = line.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
      if (!cur) { cur = []; tables.push(cur); }
      cur.push(cells);
    } else cur = null;
  }
  return tables.map((rows) => {
    assert.ok(rows.length >= 3 && rows[1].every((c) => /^:?-+:?$/.test(c)), `a table has a header, a separator row and rows: ${JSON.stringify(rows.slice(0, 2))}`);
    return { header: rows[0], rows: rows.slice(2) };
  });
}
const factorRow = (name, scale, slack) => ({ name, scale, slack, values: [name, ...SETUP_IDS.map((id) => DEFAULTS[id][name] * scale)] });
const SETUP_FACTOR_ROWS = [
  factorRow('reviews', 1, 0.006), factorRow('text', 1, 0), factorRow('again', 100, 0.06), factorRow('plan', 100, 0.06), factorRow('context', 1, 0.6), factorRow('full', 1, 0.6),
  factorRow('compactions', 1, 0.006), factorRow('drift', 1, 0.0006), factorRow('atOnce', 1, 0.006), factorRow('sonnet', 100, 0.06),
  factorRow('A', 1, 0.006), factorRow('B', 1, 0.006), factorRow('C', 1, 0.006), factorRow('D', 1, 0.006), factorRow('errs', 1, 0.006),
  factorRow('interactions', 1, 0.006), factorRow('steering', 1, 0.006), factorRow('questions', 1, 0.006), factorRow('perSitting', 1, 0.006),
];
/** A row of the setups table whose four setup cells read as `want`, to the slack of their printing. */
function findFactorRow(table, want, slack) {
  return table.rows.find((cells) => want.every((w, i) => {
    const v = parseFloat(cells[i + 1]);
    return Number.isFinite(v) && Math.abs(v - w) <= slack + 1e-12;
  }));
}

t('--numbers prints three Markdown tables, the first two with a reason in each row and the third with 5 columns (a name and the four setups, no reason column), and needs no pay', async () => {
  const r = await runOk(['--numbers']);
  assert.equal(r.stdout.includes('Your pay, USD an hour'), false, 'no prompt');
  const tables = tablesOf(r.stdout);
  assert.equal(tables.length, 3, `three tables, got ${tables.length}`);
  assert.equal(tables[0].header.length, 3, 'the first table has a name, a value and a reason');
  assert.equal(tables[1].header.length, 3, 'the guesses table has a name, a value and why this value');
  assert.equal(tables[2].header.length, 5, `the setups table has 5 columns: a name and the four setups, got ${JSON.stringify(tables[2].header)}`);
  assert.deepEqual(tables[2].header.slice(1), SETUP_NAMES, 'the setups table names the four setups, and no sixth column follows them');
  for (const [i, tb] of tables.entries()) {
    assert.ok(tb.rows.length >= 1, `table ${i + 1} has rows`);
    for (const cells of tb.rows) {
      assert.equal(cells.length, tb.header.length, `a row of table ${i + 1} has the cells of its header: ${JSON.stringify(cells)}`);
      assert.ok(cells.every((c) => c !== ''), `no empty cell (a name, a value and, in the first two tables, a reason) in table ${i + 1}: ${JSON.stringify(cells)}`);
    }
  }
});

t('--numbers words: the titles What the work is made of, Guesses and The four setups, and the third header of the first table, Why it has this size', async () => {
  const r = await runOk(['--numbers']);
  const lines = r.stdout.split('\n');
  // --numbers prints a title in bold as a line of its own; a title with or without the stars is taken
  const at = ['What the work is made of', 'Guesses', 'The four setups'].map((title) => lines.findIndex((l) => l.replace(/\*/g, '').trim() === title));
  assert.ok(at.every((i) => i >= 0) && at[0] < at[1] && at[1] < at[2], `the three titles, as lines of their own and in this order: ${JSON.stringify(at)}`);
  assert.equal(r.stdout.includes('Measured on that job'), false, 'the first table is no longer titled "Measured on that job"');
  const tables = tablesOf(r.stdout);
  assert.deepEqual(tables[0].header, ['Number', 'Value', 'Why it has this size']);
  assert.deepEqual(tables[1].header, ['Number', 'Value', 'Why this value']);
  assert.deepEqual(tables[2].header[0], 'Number');
  const firstTableLine = lines.findIndex((l) => l.startsWith('|'));
  assert.ok(firstTableLine > at[0] && firstTableLine < at[1], 'the first table stands under its title and before the Guesses');
});

t('--numbers: under the table of the four setups a list "- **<row name>:** <reason>" holds a non-empty reason for each of its 19 rows that has one, in the table\'s order', async () => {
  const r = await runOk(['--numbers']);
  const lines = r.stdout.split('\n');
  const setups = tablesOf(r.stdout)[2];
  assert.equal(setups.rows.length, 20, `the table of the four setups has 20 rows (the one that says what a setup is, and 19 numbers): ${JSON.stringify(setups.rows.map((c) => c[0]))}`);
  const lastTableLine = lines.map((l, i) => (l.startsWith('|') ? i : -1)).filter((i) => i >= 0).pop();
  const items = lines.slice(lastTableLine + 1).filter((l) => l.startsWith('- '));
  const parsed = items.map((l) => /^- \*\*(.+?):\*\* (.*)$/.exec(l));
  assert.ok(parsed.every((m) => m), `every list line reads "- **<name>:** <reason>": ${JSON.stringify(items.filter((l, i) => !parsed[i]))}`);
  assert.equal(parsed.length, 19, `a list line per row that has a reason, 19: ${JSON.stringify(items.map((l) => l.slice(0, 40)))}`);
  assert.deepEqual(parsed.map((m) => m[1]), setups.rows.slice(1).map((c) => c[0]), 'the list names the rows of the table after its first row, in the table\'s order');
  for (const m of parsed) assert.ok(m[2].trim() !== '', `a reason for "${m[1]}"`);
});

t('--numbers prints the values the script computes with: the setups table holds each setup\'s values, and the job\'s measured values are there', async () => {
  const r = await runOk(['--numbers']);
  const setups = tablesOf(r.stdout)[2];
  for (const f of SETUP_FACTOR_ROWS) {
    assert.ok(findFactorRow(setups, f.values.slice(1), f.slack), `a row of the setups table holds ${f.name}: ${f.values.slice(1).join(', ')}; rows: ${JSON.stringify(setups.rows.map((c) => c.slice(0, 5)))}`);
  }
  for (const piece of ['10.1M', '20.4', '7.53', '32.9', '87.2%']) assert.ok(r.stdout.includes(piece), `the measured value ${piece} is in the tables`);
  assert.match(r.stdout, /0\.574/, 'the price of Opus');
  assert.match(r.stdout, /1\.854/, 'the price of Fable');
  assert.match(r.stdout, /0\.276/, 'the price of Sonnet');
});

t('--numbers follows --set: the value in the setups table is the one the script computes with', async () => {
  const set = { 'noskill.D': 7.5, 'light.A': 9, 'heavy.perSitting': 3, 'skill.C': 6 };
  const r = await runOk(['--numbers', ...setArgs(set)]);
  const setups = tablesOf(r.stdout)[2];
  const row = (name, mod) => {
    const f = SETUP_FACTOR_ROWS.find((x) => x.name === name);
    const want = f.values.slice(1);
    return [want, mod(want)];
  };
  const checks = [
    row('D', (w) => [7.5, w[1], w[2], w[3]]),
    row('A', (w) => [w[0], 9, w[2], w[3]]),
    row('perSitting', (w) => [w[0], w[1], 3, w[3]]),
    row('C', (w) => [w[0], w[1], w[2], 6]),
  ];
  for (const [old, now] of checks) {
    assert.ok(findFactorRow(setups, now, 0.006), `the setups table holds the set value: ${now.join(', ')}`);
    assert.equal(findFactorRow(setups, old, 0.006), undefined, `the setups table no longer holds the default row ${old.join(', ')}`);
  }
  // a --set shows in the table of the four setups, and the two other tables do not move with it
  const base = tablesOf((await runOk(['--numbers'])).stdout);
  const now = tablesOf(r.stdout);
  assert.deepEqual(now[0], base[0], 'the measured table does not move with --set');
  assert.deepEqual(now[1], base[1], 'the guesses table does not move with --set');
});

t('--numbers is the same with --pay or without it (it needs no pay), and goes with --size, --price and --set', async () => {
  const a = await runOk(['--numbers']);
  const b = await runOk(['--numbers', '--pay', '70']);
  assert.equal(a.stdout, b.stdout);
  const c = await runOk(['--numbers', '--size', '10M', '--price', '2']);
  const tablesC = tablesOf(c.stdout);
  assert.equal(tablesC.length, 3, 'three tables with --price');
  assert.deepEqual(tablesC, tablesOf(a.stdout), 'the tables are the same with --price (--price adds one paragraph that names the price in use)');
  assert.ok(c.stdout.length > a.stdout.length, 'with --price the output holds one more paragraph');
});

// ---- 10. --help ----------------------------------------------------------------------------------------------------------------

t('--help prints the usage with every flag and exits 0', async () => {
  const r = await runOk(['--help']);
  const out = r.stdout + r.stderr;
  for (const flag of ['--pay', '--size', '--price', '--switch', '--set', '--by', '--designs', '--json', '--numbers', '--check', '--update', '--help']) {
    assert.ok(out.includes(flag), `the usage names ${flag}: ${JSON.stringify(out.slice(0, 300))}`);
  }
  assert.equal(out.includes('Your pay, USD an hour'), false, 'no prompt');
  assert.match(out, /how a number was picked/i, 'the usage points to how a number was picked');
});

// ---- 10b. --switch, the width of a line, the answer on two lines ---------------------------------------------------------------------

t('--switch: the default is 7.5 minutes, in the JSON of the result and in the two forms of --by', async () => {
  const plain = await json(['--json']);
  near(plain.switch, 7.5, 'the switch of the result');
  const byPay = await json(['--by', 'pay', '--json']);
  near(byPay.switch, 7.5, 'the switch of --by pay');
  const bySize = await json(['--by', 'size', '--json']);
  near(bySize.switch, 7.5, 'the switch of --by size');
  assert.ok(Object.keys(plain).includes('switch') && Object.keys(byPay).includes('switch') && Object.keys(bySize).includes('switch'), 'the field is named "switch"');
});

t('--switch <n>: the human\'s time and the cost of an interrupting answer follow the formula, at 0, 7.5, 10, 20 and 120 minutes and at 1M, 10M and 1B', async () => {
  const pay = 60;
  for (const sw of [0, 7.5, 10, 20, 120]) {
    for (const W of [1, 10, 1000]) {
      const j = await json(['--json', '--pay', String(pay), '--size', W === 1000 ? '1B' : `${W}M`, '--switch', String(sw)]);
      const m = model({ W, pay, sw });
      checkJson(j, m, `switch ${sw} at ${W}M`);
      near(j.switch, sw, `the switch echoed for ${sw}`);
      // an answer that interrupts costs a switch more than one that does not: sw minutes of the user's pay
      near(j.answer.interrupt - j.answer.present, sw * pay / 60, `interrupt less present at switch ${sw}`);
      if (W === 1) for (const id of ['heavy', 'skill']) near(j.setups[id].humanMinutes, sw + 186.6 / 64, `${id} humanMinutes at the floor of switch ${sw}`);
    }
  }
  // a switch moves the human's time of a setup that has sittings and extra corrections: the model's minutes differ between two switches
  assert.ok(relDiff(model({ sw: 20 }).setups.skill.humanMinutes, model({ sw: 10 }).setups.skill.humanMinutes) > 0.05, 'the switch changes the minutes of this skill at 1B (a check of this test)');
  assert.ok(relDiff(model({ sw: 20 }).setups.noskill.humanMinutes, model({ sw: 10 }).setups.noskill.humanMinutes) > 0.05, 'and of noskill, which has the extra term (a check of this test)');
});

t('--switch 0 and --switch 120 are taken: a value of 0 is not the default, and --switch goes with --price, --set and --size', async () => {
  for (const sw of [0, 120]) {
    const j = await json(['--json', '--pay', '40', '--switch', String(sw)]);
    near(j.switch, sw, `switch ${sw}`);
    checkJson(j, model({ pay: 40, sw }), `switch ${sw}`);
  }
  const set = { 'noskill.D': 2, 'heavy.interactions': 1 };
  const j = await json(['--json', '--pay', '55', '--size', '250M', '--price', '1.1', '--switch', '12', ...setArgs(set)]);
  checkJson(j, model({ W: 250, pay: 55, price: 1.1, sw: 12, set }), 'switch with --size, --price and --set');
  const r = await runOk(['--pay', '40', '--switch', '0']);
  assert.deepEqual(nonblank(r.stdout), expectedLines(model({ pay: 40, sw: 0 })), 'the text at --switch 0');
});

t('--switch <n> in the text: --pay 40 --switch 20 prints the lines of the text result with the human\'s time and the interrupting answer at 20 minutes', async () => {
  const r = await runOk(['--pay', '40', '--switch', '20']);
  const m = model({ pay: 40, sw: 20 });
  assert.deepEqual(nonblank(r.stdout), expectedLines(m));
  assert.notDeepEqual(expectedLines(m), expectedLines(model({ pay: 40 })), 'the two switches give other lines (a check of this test)');
});

t('--switch in --by pay and --by size: the field "switch" and the bills move with it', async () => {
  const byPay = await json(['--by', 'pay', '--json', '--switch', '20']);
  near(byPay.switch, 20, 'the switch of --by pay');
  for (const r of byPay.rows) checkBills(r.bills, model({ W: 1000, pay: r.pay, sw: 20 }), `pay ${r.pay} at switch 20`);
  const bySize = await json(['--by', 'size', '--json', '--pay', '60', '--switch', '20']);
  near(bySize.switch, 20, 'the switch of --by size');
  for (const r of bySize.rows) checkBills(r.bills, model({ W: r.size, pay: 60, sw: 20 }), `size ${r.size} at switch 20`);
  assert.ok(relDiff(model({ W: 1000, pay: 30, sw: 20 }).setups.noskill.bill, model({ W: 1000, pay: 30 }).setups.noskill.bill) > 0.05, 'a switch of 20 moves the bills (a check of this test)');
});

t('--switch in --by size as text: the bills of the rows follow the switch', async () => {
  const r = await runOk(['--by', 'size', '--pay', '60', '--switch', '20']);
  const table = byTable(r.stdout);
  assert.equal(table.count, 2 + SIZES.length);
  SIZES.forEach((W, i) => {
    holdsInOrder(table.rows[i], SETUP_IDS.map((id) => fmtUsd(model({ W, pay: 60, sw: 20 }).setups[id].bill)), `size ${W} at switch 20`);
  });
});

t('the bills to the dollar at 1B: pay 40, pay 60, and pay 40 with --switch 20; under a pay of 22 USD no skill has the lower bill', async () => {
  const sample = [
    { args: ['--pay', '40'], o: { pay: 40 }, bills: [2860, 2533, 7222, 2468] },
    { args: ['--pay', '60'], o: { pay: 60 }, bills: [3391, 2820, 7523, 2571] },
    { args: ['--pay', '40', '--switch', '20'], o: { pay: 40, sw: 20 }, bills: [3877, 3080, 7417, 2534] },
  ];
  for (const { args, o, bills } of sample) {
    const j = await json(['--json', ...args]);
    const m = model(o);
    SETUP_IDS.forEach((id, i) => {
      assert.ok(Math.abs(m.setups[id].bill - bills[i]) < 0.5, `this file's model reads ${id} as ${bills[i]} at ${args.join(' ')}: ${m.setups[id].bill} (a check of this test)`);
      assert.ok(Math.abs(j.setups[id].bill - bills[i]) < 0.5, `the bill of ${id} at ${args.join(' ')} is ${bills[i]} to the dollar: ${j.setups[id].bill}`);
    });
  }
  const under = await json(['--json', '--pay', '21']);
  assert.ok(under.setups.noskill.bill < under.setups.skill.bill, 'under that pay no skill is the lower bill');
  const over = await json(['--json', '--pay', '22']);
  assert.ok(over.setups.noskill.bill > over.setups.skill.bill, 'above it this skill is');
});

t('CALCULATION.md: the tokens a session has sent when it has grown to 128k and to 512k, against 256k, are the ones its text names', () => {
  const sent = (k) => k * k - 38 * 38;                       // it starts with 38k and grows by the same step per reply
  const text = readFileSync(join(ROOT, 'CALCULATION.md'), 'utf8');
  for (const k of [128, 512]) assert.ok(text.includes(`${(sent(k) / sent(256)).toPrecision(2)} times`), `${k}k: ${sent(k) / sent(256)}`);
});

t('CALCULATION.md: the pays and the count of late readings at which an answer or a bill turns are the ones its text names', () => {
  const text = readFileSync(join(ROOT, 'CALCULATION.md'), 'utf8');
  const turns = (holds) => { for (let pay = 1; pay <= 1000; pay++) if (holds(model({ pay }))) return pay; return null; };
  const detail = (m) => m.questions[0].answer;
  const share = (x) => `${Math.round(x * 100)}%`;
  const { noskill, light, skill } = model({ pay: 40 }).setups;
  let D = ALL_D;
  while (model({ pay: 40, set: { 'noskill.D': D } }).setups.noskill.bill > skill.bill) D--;
  const says = [
    `under ${turns((m) => m.setups.noskill.bill > m.setups.skill.bill)} USD an hour no skill has the lower bill`,
    `Under ${turns((m) => m.setups.light.bill > m.setups.skill.bill)} USD an hour its bill is the lower one, for a result that is right to ${share(light.accuracy)} in place of ${share(skill.accuracy)}`,
    `from ${turns((m) => detail(m) !== 'ask-interrupt')} USD on it is not worth an interruption`,
    `With ${D} in place of ${ALL_D} the two bills are about level`, `--set noskill.D=${D}`,
    `right to ${share(noskill.accuracy)} in place of ${share(skill.accuracy)}:`,
  ];
  for (const words of says) assert.ok(text.includes(words), words);
  const waits = Number(/Under (\d+) USD an hour a detail is worth an answer/.exec(text)[1]);
  assert.deepEqual([detail(model({ pay: waits })), detail(model({ pay: waits + 1 }))], ['ask-present', 'guess'], `a detail at ${waits}`);
});

t('the width of a line: no line of the result at --pay 40 is longer than 96 characters', async () => {
  const r = await runOk(['--pay', '40']);
  const long = r.stdout.split('\n').filter((l) => l.length > 96);
  assert.deepEqual(long.map((l) => `${l.length}: ${l}`), [], 'lines over 96 characters');
  assert.ok(r.stdout.split('\n').some((l) => l.length > 60), 'the result has long lines (a check of this test: it is a table, not a list)');
});

t('the width of a line: no line of --by pay is longer than 96 characters', async () => {
  const r = await runOk(['--by', 'pay']);
  const long = r.stdout.split('\n').filter((l) => l.length > 96);
  assert.deepEqual(long.map((l) => `${l.length}: ${l}`), [], 'lines over 96 characters');
  assert.equal(byTable(r.stdout).count, 2 + PAYS.length, 'the table is there (a check of this test)');
});

t('the width of a line: no line of --by size is longer than 96 characters', async () => {
  for (const args of [['--by', 'size'], ['--by', 'size', '--pay', '60']]) {
    const r = await runOk(args);
    const long = r.stdout.split('\n').filter((l) => l.length > 96);
    assert.deepEqual(long.map((l) => `${l.length}: ${l}`), [], `lines over 96 characters for ${args.join(' ')}`);
    assert.equal(byTable(r.stdout).count, 2 + SIZES.length, 'the table is there (a check of this test)');
  }
});

t('the answer\'s cost is one sentence on two lines: the first holds the answer when you are there and ends with a comma, the second begins "and " with the interrupting answer', async () => {
  for (const [args, o] of [[['--pay', '40'], { pay: 40 }], [['--pay', '85', '--price', '1.5', '--size', '10M'], { pay: 85, price: 1.5, W: 10 }]]) {
    const r = await runOk(args);
    const lines = r.stdout.split('\n').map(collapse);
    const m = model(o);
    const first = lines.findIndex((l) => l.trim().startsWith('Your answer costs'));
    assert.ok(first >= 0, `a line "Your answer costs ..." for ${args.join(' ')}`);
    assert.equal(lines[first].trim(), `Your answer costs ${usd2(m.answer.present)} USD when you are there (${fmtTokens(m.answer.presentTokens)} tokens),`);
    assert.equal(lines[first + 1].trim(), `and ${usd2(m.answer.interrupt)} USD when it interrupts you (${fmtTokens(m.answer.interruptTokens)} tokens).`, 'the next line is the second half of the sentence');
    assert.equal(r.stdout.split('\n').filter((l) => l.includes('when it interrupts you')).length, 1, 'the interrupting answer is on one line');
  }
  // the sample at --pay 40 that CALCULATION.md shows
  const sample = nonblank((await runOk(['--pay', '40'])).stdout);
  assert.ok(sample.includes(' Your answer costs 1.94 USD when you are there (2.8M tokens),'), 'the first line of the sample');
  assert.ok(sample.includes(' and 6.94 USD when it interrupts you (10M tokens).'), 'the second line of the sample');
  assert.ok(sample.includes(' The direction of the job or step (D) 23.11 USD (34M tokens) ask, also by an interruption'), 'the direction row of the sample');
});

t('--numbers --switch <n>: the row "A switch of context of the human" shows the value given (7.5 minutes by default), and the other rows stand', async () => {
  const NAME = 'A switch of context of the human';
  const base = tablesOf((await runOk(['--numbers'])).stdout);
  const baseRow = base[1].rows.find((c) => c[0] === NAME);
  assert.ok(baseRow, `a row "${NAME}" in the guesses table: ${JSON.stringify(base[1].rows.map((c) => c[0]))}`);
  assert.equal(parseFloat(baseRow[1]), 7.5, `the default value is 7.5 minutes: ${baseRow[1]}`);
  assert.match(baseRow[1], /minute/, 'the value is in minutes');
  for (const sw of [7, 7.5, 0, 120]) {
    const r = await runOk(['--numbers', '--switch', String(sw)]);
    const now = tablesOf(r.stdout);
    assert.equal(now.length, 3);
    const row = now[1].rows.find((c) => c[0] === NAME);
    assert.ok(row, `the row "${NAME}" at --switch ${sw}`);
    assert.equal(parseFloat(row[1]), sw, `the row shows ${sw}: ${row[1]}`);
    assert.match(row[1], /minute/, 'the value is in minutes');
    assert.deepEqual(now[0], base[0], 'the first table does not move with --switch');
    assert.deepEqual(now[2], base[2], 'the table of the four setups does not move with --switch');
    assert.deepEqual(now[1].rows.filter((c) => c[0] !== NAME).map((c) => c.slice(0, 2)), base[1].rows.filter((c) => c[0] !== NAME).map((c) => c.slice(0, 2)), 'the other rows of the guesses table stand');
  }
});

t('--update writes a region with --switch, and --check holds it: the region is what node calculate.mjs --pay 40 --switch 20 prints', async () => {
  const file = join(tempDir(), 'switch.md');
  writeFileSync(file, '# P\n\n<!-- calculate: --pay 40 --switch 20 -->\nstale\n<!-- /calculate -->\n\n<!-- calculate: --numbers --switch 7 -->\nstale\n<!-- /calculate -->\n');
  await runOk(['--update', file]);
  const page = readFileSync(file, 'utf8');
  const [a, b] = regionsOf(page).regions;
  const out = (await runOk(['--pay', '40', '--switch', '20'])).stdout.replace(/\n+$/, '').split('\n');
  assert.deepEqual(trimBlank(a.body), ['```', ...out, '```']);
  const num = (await runOk(['--numbers', '--switch', '7'])).stdout.replace(/\n+$/, '').split('\n');
  assert.deepEqual(trimBlank(b.body), trimBlank(num));
  await runOk(['--check', file]);
  writeFileSync(file, page.replace('--switch 20', '--switch 5'));
  const stale = await run(['--check', file]);
  assert.equal(stale.status, 1, `exit 1 when a region's args changed but not its text: ${shown(stale)}`);
});

// ---- 10c. redone work is a job of its own ----------------------------------------------------------------------------------------------

/** --set values that leave this skill one fault: a share `rate` of the work of a 5M job is done again. */
const onlyRate = (rate) => ({
  'skill.reviews': 0, 'skill.B': 0, 'skill.C': 0, 'skill.D': 0, 'skill.drift': 0,
  'skill.A': (rate * WORK_TOKENS - ALL_D * EARLY) / 5,
});

t('a job of 5M with 10% done again comes to 5.56M: the redone work is redone at the same rate, not once', async () => {
  const j = await json(['--json', '--size', '5M', ...setArgs(onlyRate(0.1))]);
  near(j.setups.skill.tokens, 5 / 0.9, 'work and redo');
  near(j.setups.skill.redoRate, 0.1, 'the share done again');
  assert.ok(Math.abs(j.setups.skill.tokens - 5.5) > 0.05, 'a redo counted once would give 5.5M (a check of this test)');
});

t('a job with redo is the job of its work and its redo: tokens, USD, sessions, his time, run time and reviews are those of a larger job that errs less', async () => {
  // the two jobs run the same tokens: one errs more, the other is larger
  const more = { 'skill.A': 91 };
  const less = { 'skill.A': 20 };
  const rate = (set) => model({ W: 1000, set }).setups.skill.redoRate;
  const larger = 1000 * (1 - rate(less)) / (1 - rate(more));
  assert.ok(larger > 1300, 'the second job is much larger (a check of this test)');
  const a = (await json(['--json', '--size', '1000M', ...setArgs(more)])).setups.skill;
  const b = (await json(['--json', '--size', `${larger}M`, ...setArgs(less)])).setups.skill;
  for (const key of ['tokens', 'tokensUsd', 'sessions', 'humanMinutes', 'humanLoad', 'runMinutes', 'time', 'bill']) near(a[key], b[key], `${key} of the job with more redo and of the larger job`);
  near(a.reviews + a.redo, a.tokens - a.work, 'the redo holds the reviews of the redone work');
});

t('a setup that does all its work again has no end: the text says so and does not print a number', async () => {
  const r = await runOk(['--pay', '40', '--set', 'light.A=300']);
  assert.ok(nonblank(r.stdout).some((l) => l.startsWith(' Redo (work done again), tokens') && l.includes('no end')), shown(r));
  assert.equal(/NaN|Infinity/.test(r.stdout), false, 'no NaN and no Infinity');
});

// ---- 10d. --designs --------------------------------------------------------------------------------------------------------------------

const MOVES = {
  division: ['atOnce', 'full', 'compactions', 'context', 'errs', 'again', 'B', 'steering'],
  selfManaging: ['interactions', 'perSitting', 'sonnet'],
  compaction: ['drift'],
  direction: ['D', 'questions'],
  planFiles: ['plan'],
};
// A review stands under the designs it needs: with one of them out it is not there, and what it found is not found.
// share: of the reviews' tokens; found: of the faults they found at their piece.
const CHECKED = [
  { needs: ['division'], share: 509.9 / 595.6, found: 58 / 73 }, { needs: ['division', 'planFiles'], share: 34 / 595.6, found: 4 / 73 },
  { needs: ['planFiles'], share: 22.3 / 595.6, found: 6 / 73 }, { needs: ['direction'], share: 29.4 / 595.6, found: 5 / 73 },
];
const RESULTS = ['tokens', 'tokensAsRight', 'usdAsRight', 'tokensUsd', 'time', 'humanLoad', 'accuracy', 'redoRate', 'bill'];
// A design leans on another: with that one out, some of its values are not this skill's.
const REREAD = 0.034 / (1 - 0.112 - 0.034 - 0.004 - 0.020); // content that another session has read, per token of the work's own
function withDesigns(ids) {
  const v = Object.fromEntries(ids.flatMap((id) => MOVES[id]).map((f) => [f, SKILL[f]]));
  const has = (id) => ids.includes(id);
  const checked = (key) => CHECKED.filter((c) => c.needs.every(has)).reduce((n, c) => n + c[key], 0);
  for (const f of ['reviews', 'A', 'C']) v[f] = DEFAULTS.noskill[f] + (SKILL[f] - DEFAULTS.noskill[f]) * checked(f === 'reviews' ? 'share' : 'found');
  if (!has('division') && has('selfManaging')) v.sonnet = DEFAULTS.noskill.sonnet;                // no agents, no agent on a cheaper model
  if (has('division') && !has('selfManaging')) { v.interactions = 2; v.perSitting = 64 / 6; } // you start each session, read what it brings, and stay beside them
  if (has('division') && !has('planFiles')) v.again += REREAD;                                // the cut is written nowhere: read twice as often
  if (has('compaction') && !has('planFiles')) v.drift = (SKILL.drift + DEFAULTS.noskill.drift) / 2; // half of what it keeps is the plan
  return Object.fromEntries(Object.entries(v).map(([f, x]) => [`noskill.${f}`, x]));
}

t('--designs all --json: the plain job is "No skill", each design is that job with its own factors at this skill\'s values, with a design out the others lose what leans on it, and the five together are "This skill"', async () => {
  for (const [args, o] of [[[], { W: 200, pay: 40 }], [['--size', '1B', '--pay', '70'], { W: 1000, pay: 70 }], [['--size', '10M'], { W: 10, pay: 40 }]]) {
    const j = await json(['--designs', 'all', '--json', ...args]);
    near(j.size, o.W, 'the size');
    const base = model(o).setups;
    for (const k of RESULTS) {
      near(j.plain[k], base.noskill[k], `the plain job's ${k}`);
      near(j.result[k], base.skill[k], `the five together: ${k}`);
    }
    assert.deepEqual(j.designs.map((d) => d.id), Object.keys(MOVES));
    for (const d of j.designs) {
      const out = model({ ...o, set: withDesigns(Object.keys(MOVES).filter((id) => id !== d.id)) }).setups.noskill;
      for (const k of RESULTS) { near(d.without[k], out[k], `the five less ${d.id}: ${k} at ${o.W}M`); near(j.five[k], base.skill[k], `the five: ${k}`); }
      assert.ok(d.why.length === 4 && d.why.every((w) => w.factor && w.text), `${d.id} has a line of logic per result`);
    }
  }
});

t('the five designs, with the reviews, move each factor in which "No skill" and "This skill" differ, and no two move the same one', () => {
  const moved = Object.values(MOVES).flat();
  assert.equal(new Set(moved).size, moved.length, 'no factor is moved twice');
  for (const key of ['share', 'found']) near(CHECKED.reduce((n, c) => n + c[key], 0), 1, `the shares of the reviews: ${key}`);
  const differ = Object.keys(SKILL).filter((f) => SKILL[f] !== DEFAULTS.noskill[f]);
  assert.deepEqual(differ.filter((f) => !moved.includes(f)).sort(), ['A', 'C', 'reviews'], 'the ones no design moves are those of the reviews');
});

t('--designs takes ids and none, with --set and --price; an id it does not know is a wrong call', async () => {
  const two = await json(['--designs', 'direction,compaction', '--json', '--price', '1.1', '--set', 'noskill.D=10']);
  const m = model({ W: 200, price: 1.1, set: { 'noskill.D': 10, ...withDesigns(['direction', 'compaction']) } }).setups.noskill;
  for (const k of RESULTS) near(two.result[k], m[k], `two designs: ${k}`);
  const none = await json(['--designs', 'none', '--json']);
  assert.deepEqual(none.result, none.plain, 'with no design on, the result is the plain job');
  const bad = await run(['--designs', 'nosuch']);
  assert.equal(bad.status, 2, shown(bad));
  assert.ok(bad.stderr.includes('nosuch'), shown(bad));
});

t('--designs all as text: a row for the plain job, one per design and one for the five together, in ASCII and at most 118 characters wide', async () => {
  const r = await runOk(['--designs', 'all']);
  assertAscii(r.stdoutBuf, '--designs');
  const lines = r.stdout.split('\n');
  for (const name of ['No skill', 'The five together', 'Less 1. ', 'Less 2. ', 'Less 3. ', 'Less 4. ', 'Less 5. ']) assert.ok(lines.some((l) => l.trim().startsWith(name)), `a row "${name}"`);
  assert.deepEqual(lines.filter((l) => l.length > 118), []);
  // the percentages of the README's lines: the five with a design against the five without it, not the other way round
  const five = model({ W: 200 }).setups.skill;
  const less = model({ W: 200, set: withDesigns(Object.keys(MOVES).filter((id) => id !== 'direction')) }).setups.noskill;
  const lower = (k) => `${Math.round((1 - five[k] / less[k]) * 100)}% lower`;
  const said = r.stdout.replace(/\s+/g, ' ').split('4. Direction check The five with it, against the five without it: ')[1];
  assert.ok(said.startsWith(`tokens ${lower('tokens')}, until the result is as right ${lower('tokensAsRight')}; USD ${lower('tokensUsd')}, until as right ${lower('usdAsRight')}; time ${lower('time')};`), said.slice(0, 200));
  assert.ok(/Tokens.*USD.*Time.*Your time.*Right.*Again/.test(r.stdout), 'tokens and USD stand in columns of their own');
});

// ---- 11. --check and --update ----------------------------------------------------------------------------------------------------

const OPEN = /^<!-- calculate: (.*) -->$/;
const CLOSE = '<!-- /calculate -->';
/** The regions of a page: their args, their line numbers and the lines between the markers; `outside` is every line not in a region. */
function regionsOf(content) {
  const lines = content.split('\n');
  const regions = [];
  const outside = [];
  for (let i = 0; i < lines.length; i++) {
    const m = OPEN.exec(lines[i]);
    if (!m) { outside.push(lines[i]); continue; }
    let j = i + 1;
    while (j < lines.length && lines[j] !== CLOSE) j++;
    assert.ok(j < lines.length, `a region opened at line ${i + 1} is closed`);
    regions.push({ args: m[1], open: i + 1, body: lines.slice(i + 1, j) });
    outside.push(lines[i], lines[j]);
    i = j;
  }
  return { regions, outside, lines };
}
const trimBlank = (arr) => {
  let a = 0;
  let b = arr.length;
  while (a < b && arr[a] === '') a++;
  while (b > a && arr[b - 1] === '') b--;
  return arr.slice(a, b);
};
const PAGE_BEFORE = [
  '# A page', '', 'Text before the first region.', '',
  '<!-- calculate: --pay 40 -->', 'stale text', '<!-- /calculate -->', '',
  'Text between.', '',
  '<!-- calculate: --numbers -->', 'stale', 'numbers', '<!-- /calculate -->', '',
  '<!-- calculate: --by pay --size 10M -->', '<!-- /calculate -->', '',
  '<!-- calculate: --json --pay 60 -->', '```', '{"stale":true}', '```', '<!-- /calculate -->', '',
  'Text after the last region.', '',
].join('\n');

t('--update rewrites the regions of a file: a fence around the output of a region without --numbers, plain Markdown for --numbers, the text outside as it was', async () => {
  const file = join(tempDir(), 'page.md');
  writeFileSync(file, PAGE_BEFORE);
  const r = await runOk(['--update', file]);
  assert.deepEqual([r.stdout, r.stderr], ['', ''], `a successful --update prints no line: ${shown(r)}`);
  const after = readFileSync(file, 'utf8');
  const was = regionsOf(PAGE_BEFORE);
  const now = regionsOf(after);
  assert.deepEqual(now.regions.map((x) => x.args), was.regions.map((x) => x.args), `the regions stand as they were: ${shown(r)}`);
  assert.deepEqual(now.outside, was.outside, 'the lines outside the regions, and the marker lines, are as they were');
  for (const reg of now.regions) {
    const args = reg.args.split(/\s+/);
    const out = (await runOk(args)).stdout.replace(/\n+$/, '').split('\n');
    const want = args.includes('--numbers') ? out : ['```', ...out, '```'];
    assert.deepEqual(trimBlank(reg.body), trimBlank(want), `the region "${reg.args}" holds what node calculate.mjs ${reg.args} prints${args.includes('--numbers') ? '' : ', in a fence'}`);
  }
  assert.equal(now.regions[1].body.includes('```'), false, 'the --numbers region has no fence');
  assertAscii(Buffer.from(after), 'the updated page');
});

t('a second --update leaves the file as it is, byte for byte', async () => {
  const file = join(tempDir(), 'page.md');
  writeFileSync(file, PAGE_BEFORE);
  await runOk(['--update', file]);
  const first = readFileSync(file);
  assert.notEqual(first.toString('utf8'), PAGE_BEFORE, 'the first update changed the stale regions');
  await runOk(['--update', file]);
  assert.ok(readFileSync(file).equals(first), 'the second update left the bytes as they were');
});

t('--check exits 0 on a page just updated, whatever stands outside the regions, and exits 1 with the first region that differs on stderr', async () => {
  const file = join(tempDir(), 'page.md');
  writeFileSync(file, PAGE_BEFORE);
  await runOk(['--update', file]);
  const done = readFileSync(file, 'utf8');
  const clean = await runOk(['--check', file]);
  assert.deepEqual([clean.stdout, clean.stderr], ['', ''], `a successful --check prints no line: ${shown(clean)}`);
  writeFileSync(file, `${done}\nAnother line outside the regions.\n`);
  await runOk(['--check', file]);
  // two regions go stale: the second (--numbers) and the fourth (--json --pay 60); the first to differ is named
  const lines = done.split('\n');
  const reg = regionsOf(done).regions;
  const staleNumbers = lines.map((l, i) => (i === reg[1].open ? `${l} stale` : l));
  const staleJson = staleNumbers.map((l, i) => (i === reg[3].open ? `${l} stale` : l));
  writeFileSync(file, staleJson.join('\n'));
  const bad = await run(['--check', file]);
  assert.ok(!bad.timedOut);
  assert.equal(bad.status, 1, `exit 1 for a region that differs: ${shown(bad)}`);
  assert.notEqual(bad.stderr.trim(), '', 'stderr names the region');
  // neither `--help` nor CALCULATION.md says how a region is named: its args, its marker line, the line number of the marker, or its place in the page
  const names = (n) => bad.stderr.includes(reg[n].args) || bad.stderr.includes(`<!-- calculate: ${reg[n].args} -->`)
    || new RegExp(`(^|[^0-9])${reg[n].open}([^0-9]|$)`).test(bad.stderr) || new RegExp(`region\\s*#?${n + 1}\\b`, 'i').test(bad.stderr);
  assert.ok(names(1), `stderr names the first region that differs ("--numbers", at line ${reg[1].open}, the second region): ${JSON.stringify(bad.stderr.slice(0, 300))}`);
  assert.equal(bad.stderr.includes(reg[3].args), false, 'stderr does not name the later region that differs');
});

t('--check exits 1 for a region whose text is stale, and for a page with no region', async () => {
  const dir = tempDir();
  const stale = join(dir, 'stale.md');
  writeFileSync(stale, '# P\n\n<!-- calculate: --pay 40 -->\nnot what the script prints\n<!-- /calculate -->\n');
  const a = await run(['--check', stale]);
  assert.equal(a.status, 1, `exit 1 for a stale region: ${shown(a)}`);
  assert.notEqual(a.stderr.trim(), '');
  const none = join(dir, 'none.md');
  writeFileSync(none, '# P\n\nNo region in this page.\n');
  const b = await run(['--check', none]);
  assert.equal(b.status, 1, `exit 1 for a page with no region: ${shown(b)}`);
  assert.ok(!b.timedOut);
});

/** A run that must be an argument error: exit 2, nothing on stdout, one line on stderr. */
function assertUsageError(r, what) {
  assert.ok(!r.timedOut, `${what}: the run did not end: ${shown(r)}`);
  assert.equal(r.status, 2, `${what}: exit 2 expected: ${shown(r)}`);
  assert.equal(r.stdout, '', `${what}: nothing on stdout: ${shown(r)}`);
  assert.equal(r.stderr.split('\n').filter((l) => l.trim() !== '').length, 1, `${what}: one line on stderr: ${JSON.stringify(r.stderr)}`);
}

t('--check and --update go with no other flag: exit 2, and --update leaves the file as it was', async () => {
  const file = join(tempDir(), 'page.md');
  writeFileSync(file, PAGE_BEFORE);
  for (const args of [['--check', file, '--pay', '40'], ['--update', file, '--json'], ['--update', file, '--size', '10M'], ['--pay', '40', '--check', file], ['--check', file, '--update', file]]) {
    assertUsageError(await run(args), args.map((a) => (a === file ? 'page.md' : a)).join(' '));
  }
  assert.equal(readFileSync(file, 'utf8'), PAGE_BEFORE, 'the page is as it was');
});

t('--update on a page with no region exits 1 and leaves it as it was', async () => {
  const file = join(tempDir(), 'none.md');
  const body = '# P\n\nNo region in this page.\n';
  writeFileSync(file, body);
  const r = await run(['--update', file]);
  assert.ok(!r.timedOut);
  assert.equal(r.status, 1, `exit 1 for a page with no region: ${shown(r)}`);
  assert.equal(readFileSync(file, 'utf8'), body, 'the page is as it was');
});

t('a region that is not closed, or whose args would prompt, is exit 2 for --check and --update, and --update leaves the page as it was', async () => {
  const dir = tempDir();
  const pages = {
    'unclosed.md': '# P\n\n<!-- calculate: --pay 40 -->\nsome text\n',
    'prompts.md': '# P\n\n<!-- calculate: --size 10M -->\nsome text\n<!-- /calculate -->\n',
  };
  for (const [name, body] of Object.entries(pages)) {
    const file = join(dir, name);
    writeFileSync(file, body);
    assertUsageError(await run(['--check', file]), `--check ${name}`);
    assertUsageError(await run(['--update', file]), `--update ${name}`);
    assert.equal(readFileSync(file, 'utf8'), body, `${name} is as it was`);
  }
});

t('--check exits 0 on a region written by hand in the form --update writes (the output of the args in a ``` fence)', async () => {
  const file = join(tempDir(), 'hand.md');
  const out = (await runOk(['--pay', '45', '--size', '10M'])).stdout.replace(/\n+$/, '');
  const num = (await runOk(['--numbers'])).stdout.replace(/\n+$/, '');
  writeFileSync(file, `# P\n\n<!-- calculate: --pay 45 --size 10M -->\n\`\`\`\n${out}\n\`\`\`\n<!-- /calculate -->\n\n<!-- calculate: --numbers -->\n${num}\n<!-- /calculate -->\n`);
  const r = await run(['--check', file]);
  assert.equal(r.status, 0, `exit 0 for a region as --update writes it: ${shown(r)}`);
});

t('the page is not made yet: --check CALCULATION.md exits 0 on the repository\'s page (it fails until the page holds regions of the script\'s output)', async () => {
  assert.ok(existsSync(join(ROOT, 'CALCULATION.md')), 'the page is not made yet: CALCULATION.md is not at the root');
  const r = await run(['--check', 'CALCULATION.md'], { cwd: ROOT });
  assert.ok(!r.timedOut, `the run did not end: ${shown(r)}`);
  assert.equal(r.status, 0, `the page is not made yet: --check CALCULATION.md does not pass: ${shown(r)}`);
});
