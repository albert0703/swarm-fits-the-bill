// Tests for ./calculate.mjs, the interactive script that prints the calculation of the README and of the page.
//
// The surface the tests call (run at the repository's root with `node calculate.mjs`):
//   no flag      prompt `Your pay, USD an hour [40]: `, one line of stdin (an empty line or the end of the input is 40); a line that is no
//                number above 0 prints `A number above 0, please.` and the prompt again; the third such line ends the run with exit 2.
//   --pay <n>  --work <million tokens of work> (5 by default)  --away (the job with the user away)  --off <design numbers or ids, joined
//   by commas>  --price <n>  --switch <n> (0 to 120, the minutes of one switch of context; 7.5 by default)
//   --by pay|work  --json  --numbers  --check <file>  --update <file>  --help
//   An argument error: one line on stderr that names it, exit 2, nothing on stdout.
//
// The result has three parts. Part 1 (the hour of the user) and part 3 (when a question to him pays) are the pay trade: their expected
// values are this file's own code of that formula (between "pay trade begin" and "pay trade end"). Part 2, the line of a switched-off
// design and the two --by tables are the four setups of the job: their expected values are read from calc-core.mjs's bill, bills and
// termOf when the test runs, and none is typed here, so that the command is held to the one function the page calls. A setup's figure
// prints as USD with two decimals and commas at the thousands, the job in hours with one decimal, the user's time in whole minutes and
// the share right at a check-in in percent with two decimals.
//
// Where they run: the script is run from this file's folder (the root), with the stdin of a run either given or left open and never
// closed, so that a script that reads stdin where it must not waits there and the run is killed. A test that writes a file writes it in
// a temp folder, which is removed when the file ends.
// Run: node --test calculate.test.mjs  (at the root)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from './calc-core.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(ROOT, 'calculate.mjs');
const PROMPT = 'Your pay, USD an hour [40]: ';
const BAD_LINE = 'A number above 0, please.';
const SETUP_IDS = ['noskill', 'light', 'heavy', 'skill'];
const SETUP_NAMES = ['No skill', 'Light skill', 'Heavy skill', 'This skill'];
const PAYS = [30, 40, 50, 60, 70, 80, 90, 100];

// ---- pay trade begin: the formula of parts 1 and 3 -----------------------------------------------------------------------

const JOB_TOKENS = 2456.05;
const PIECES = 142;
const REVIEWS = 70;
const WORK_TOKENS = JOB_TOKENS - REVIEWS * 8.51;     // the jobs' tokens less their reviews
const REVIEW_SIZE = 8.51 / (WORK_TOKENS / PIECES);   // a review against a piece with its share of the main session
const ANSWER_MIN = 186.6 / 64;                       // FOCUS / INTERACTIONS
const SESSION = 10.10;
const SESSION_MIN = 20.4;
const AT_ONCE = 7.53;
const SWITCH = 7.5;                                  // the default of --switch, minutes of one switch of context of the user
const WAIT = 0.25;
// USD per million tokens: Opus, Fable, Sonnet at the jobs' mix
const PRICE = 0.115 * 1.8543 + 0.105 * 0.2755 + (1 - 0.115 - 0.105) * 0.5735;
const REDONE = (1 + REVIEWS / PIECES * REVIEW_SIZE) / (1 - (552.62 + 52.64 + 348.42 + 136.76 + 20.25) / WORK_TOKENS - 1.04 / JOB_TOKENS); // a token of redone work, with its reviews and its own redo
const SAMPLE = { details: 94, wrong: 31, choices: 16 }; // 12 agents of the 142 that did a piece
const LEVELS = [
  { id: 'detail', p: SAMPLE.wrong / SAMPLE.details, size: 552.62 / (SAMPLE.wrong / 12 * PIECES), late: 0, human: false },
  { id: 'choice', p: 15 / Math.round(SAMPLE.choices / 12 * PIECES), size: 348.42 / 15, late: 54.5, human: false },
  { id: 'direction', p: 9 / 33, size: 136.76 / 6, late: 137.4, human: true },
];

/** pay in USD an hour, price in USD per million tokens, sw in minutes (--switch). */
function trade({ pay = 40, price = PRICE, sw = SWITCH } = {}) {
  const present = ANSWER_MIN * pay / 60;
  const interrupt = (sw + ANSWER_MIN) * pay / 60;
  const questions = LEVELS.map((l) => {
    const redoMin = l.size * REDONE / SESSION * SESSION_MIN / AT_ONCE;
    const risk = l.p * (l.size * REDONE * price + (l.late + redoMin) * WAIT * pay / 60 + (l.human ? interrupt : 0));
    const answer = risk >= interrupt ? 'ask-interrupt' : risk >= present ? 'ask-present' : 'guess';
    return { id: l.id, risk, riskTokens: risk / price, answer };
  });
  return {
    pay, price, sw, hourTokens: pay / price, hourSessions: pay / price / SESSION,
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

// ---- pay trade end -------------------------------------------------------------------------------------------------------

// ---- the formats of parts 1 and 3 ------------------------------------------------------------------------------------------

function fmtTokens(x) {
  if (x === 0) return '0';
  if (x < 10) return `${x.toFixed(1)}M`;
  if (x < 1000) return `${Math.round(x)}M`;
  if (x < 10000) return `${(x / 1000).toFixed(1)}B`;
  return `${Math.round(x / 1000)}B`;
}
const usd2 = (x) => x.toFixed(2);
const ANSWER_WORDS = { guess: 'guess', 'ask-present': 'ask when you are there', 'ask-interrupt': 'ask, also by an interruption' };
const LEVEL_LABELS = ['A detail that one piece rests on (A)', 'A choice that pieces share (C)', 'The direction of the job or step (D)'];

const collapse = (s) => s.replace(/ {2,}/g, ' ').replace(/ +$/, '');
const nonblank = (text) => text.split('\n').map(collapse).filter((l) => l.trim() !== '');

/** The nonblank lines of parts 1 and 3 for a pay trade, as a test compares them: runs of spaces made one. */
function tradeLines(m) {
  return {
    one: [
      `The equation in USD: your pay ${m.pay} USD an hour, a token ${m.price.toFixed(3)} USD per million.`,
      '1. Your time in tokens',
      ` An hour of you costs what ${fmtTokens(m.hourTokens)} tokens cost: ${m.hourSessions.toFixed(1)} agent sessions.`,
    ],
    three: [
      '3. When a question to you pays',
      // the cost of an answer is one sentence on two lines, the second beginning `and `
      ` Your answer costs ${usd2(m.answer.present)} USD when you are there (${fmtTokens(m.answer.presentTokens)} tokens),`,
      ` and ${usd2(m.answer.interrupt)} USD when it interrupts you (${fmtTokens(m.answer.interruptTokens)} tokens).`,
      ' A guess risks So',
      ...m.questions.map((q, i) => ` ${LEVEL_LABELS[i]} ${usd2(q.risk)} USD (${fmtTokens(q.riskTokens)} tokens) ${ANSWER_WORDS[q.answer]}`),
      'How a number was picked: CALCULATION.md, or node calculate.mjs --numbers',
    ],
  };
}

/** The result cut into its three parts, as raw lines: part 1 ends with the hour of the user, part 3 begins with its title. */
function partsOf(stdout) {
  const at = stdout.indexOf('The equation in USD:');
  assert.ok(at >= 0, `no line "The equation in USD: ..." in stdout: ${JSON.stringify(stdout.slice(0, 300))}`);
  const lines = stdout.slice(at).split('\n').map((l) => l.replace(/\s+$/, ''));
  const hour = lines.findIndex((l) => collapse(l).startsWith(' An hour of you costs what '));
  const three = lines.findIndex((l) => collapse(l).trim() === '3. When a question to you pays');
  assert.ok(hour >= 0 && three > hour, `part 1's line of the hour and part 3's title, in this order: ${JSON.stringify(lines.slice(0, 12))}`);
  return { one: lines.slice(0, hour + 1), two: lines.slice(hour + 1, three), three: lines.slice(three) };
}

/** Parts 1 and 3 word for word. */
function checkTradeText(stdout, m, what = '') {
  const parts = partsOf(stdout);
  const want = tradeLines(m);
  assert.deepEqual(nonblank(parts.one.join('\n')), want.one, `${what} part 1`);
  assert.deepEqual(nonblank(parts.three.join('\n')), want.three, `${what} part 3`);
}

// ---- a setup's figure -----------------------------------------------------------------------------------------------------

const toNumber = (s) => parseFloat(s.replace(/,/g, ''));
/** How a setup's figure prints: its form, the half unit of its last digit, and the unit the printed number is in. */
const SHAPES = {
  usd: { form: 'USD with two decimals, commas at the thousands (1,311.54)', re: /^(-?\d{1,3}(?:,\d{3})*\.\d\d)$/, half: 0.005, of: (x) => x },
  hours: { form: 'hours with one decimal (8.0 h)', re: /^(-?[\d,]+\.\d) h$/, half: 0.05, of: (min) => min / 60 },
  minutes: { form: 'whole minutes (245 min)', re: /^(-?[\d,]+) min$/, half: 0.5, of: (min) => min },
  percent: { form: 'percent with two decimals (99.96%)', re: /^(\d+\.\d\d)%$/, half: 0.005, of: (share) => 100 * share },
};
function checkFigure(cell, value, kind, what) {
  const shape = SHAPES[kind];
  const m = shape.re.exec(cell);
  assert.ok(m, `${what}: printed as ${shape.form}, got "${cell}"; the function gives ${shape.of(value)}`);
  assert.ok(Math.abs(toNumber(m[1]) - shape.of(value)) <= shape.half + 1e-9, `${what}: "${cell}" is not the function's ${shape.of(value)}`);
}

// ---- part 2 ----------------------------------------------------------------------------------------------------------------

const rowsOf = ({ work = 5, there = true, pay = 40, designs } = {}) => core.bills({ work, there, pay, ...(designs ? { designs } : {}) }).setups;

/** The six rows of part 2: the label, the field of the function's row and how its figure prints. */
const TABLE = [
  { name: 'Tokens, USD', label: /^\s*Tokens,? USD\b/, field: 'tokensUsd', kind: 'usd' },
  { name: 'The job takes', label: /^\s*The job takes\b/, field: 'time', kind: 'hours' },
  { name: 'Your time', label: /^\s*Your time(?!,? USD)\b/, field: 'humanLoad', kind: 'minutes' },
  { name: 'Your time, USD', label: /^\s*Your time,? USD\b/, field: 'humanUsd', kind: 'usd' },
  { name: 'The bill, USD', label: /^\s*The bill(,? USD)?(?=\s)/, field: 'bill', kind: 'usd' },
  { name: 'Right at a check-in', label: /^\s*Right at a check-in\b/, field: 'rightAtCheckin', kind: 'percent' },
];

function checkNames(header) {
  let at = -1;
  for (const name of SETUP_NAMES) {
    const found = header.indexOf(name, at + 1);
    assert.ok(found > at, `the header names ${name} after the one before: ${header}`);
    at = found;
  }
}
const isHeader = (l) => SETUP_NAMES.every((n) => l.includes(n));

/** The four cells of each row of part 2's table. */
function tableOf(stdout, what) {
  const { two } = partsOf(stdout);
  const header = two.find(isHeader);
  assert.ok(header, `${what}: a header line that names the four setups in part 2: ${JSON.stringify(two)}`);
  checkNames(header);
  const cells = {};
  for (const row of TABLE) {
    const found = two.find((l) => row.label.test(l)); // the table stands first in part 2
    assert.ok(found, `${what}: a row "${row.name}" in part 2: ${JSON.stringify(two)}`);
    cells[row.field] = found.replace(row.label, '').trim().split(/\s{2,}/);
    assert.equal(cells[row.field].length, 4, `${what}: four cells in "${row.name}": ${found}`);
  }
  return cells;
}

/** The printed cells against the function's four rows: the figure as the row has it, "values wait" for a column that waits. */
function checkTable(stdout, rows, what) {
  const cells = tableOf(stdout, what);
  for (const row of TABLE) {
    SETUP_IDS.forEach((id, i) => {
      const r = rows[id];
      const at = `${what}: "${row.name}" of ${id}`;
      if (r.state === 'open') assert.equal(cells[row.field][i], 'values wait', `${at} (the column waits)`);
      else if (r.state === 'ok') checkFigure(cells[row.field][i], r[row.field], row.kind, at);
    });
  }
}

/** The lines of part 2 under its table, which ends with the row "Right at a check-in". */
function underTable(stdout) {
  const { two } = partsOf(stdout);
  const last = two.findIndex((l) => TABLE.at(-1).label.test(l));
  assert.ok(last >= 0, `part 2 has a table: ${JSON.stringify(two)}`);
  return two.slice(last + 1);
}

/** The numbers of a text with their units, percentages left out. `value` is in USD or minutes, `half` is half a unit of the last digit. */
function numbersOf(text) {
  const bare = text.replace(/[+-]?\d+(\.\d+)?\s*%/g, ' ');
  const out = [];
  for (const m of bare.matchAll(/([+-]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:\s*(k|M|min|h|USD)\b)?/g)) {
    const [, sign, whole, frac = '', unit = ''] = m;
    const scale = { k: 1e3, M: 1e6, h: 60 }[unit] ?? 1;
    const places = frac.length ? frac.length - 1 : 0;
    const value = (sign === '-' ? -1 : 1) * parseFloat(whole.replace(/,/g, '') + frac) * scale;
    out.push({ value, unit, places, half: 0.5 * 10 ** -places * scale + 1e-9 });
  }
  return out;
}
const UNITS = { usd: ['', 'USD', 'k', 'M'], min: ['', 'min', 'h'] };
const reads = (n, want, kind) => UNITS[kind].includes(n.unit) && Math.abs(n.value - want) <= n.half;

const DESIGN = (id) => core.DESIGNS.find((d) => d.id === id);
const namesDesign = (line, d) => line.includes(d.name) || new RegExp(`\\b${d.id}\\b`).test(line) || new RegExp(`\\bdesign\\s*${d.number}\\b`, 'i').test(line);
const isLineOf = (line, d) => namesDesign(line, d) && numbersOf(line).length >= 4;
/** The ids of the designs that have a line of their own in part 2. */
const linedDesigns = (lines) => core.DESIGNS.filter((d) => lines.some((l) => isLineOf(l, d))).map((d) => d.id);

/** A switched-off design's line: the first line under the table that names the design and holds four numbers or more. */
function lineOf(stdout, id, what) {
  const under = underTable(stdout);
  const at = under.findIndex((l) => isLineOf(l, DESIGN(id)));
  assert.ok(at >= 0, `${what}: a line under part 2 that names the design ${id} and holds its four numbers: ${JSON.stringify(under)}`);
  return { at, under, line: under[at] };
}

/** The four numbers of a design's line, in order: the field of the row, its unit and its places. */
const LINE = [
  { field: 'tokensUsd', units: ['', 'USD'], places: 2, kind: 'usd' },
  { field: 'time', units: ['h'], places: 1, kind: 'min' },
  { field: 'humanLoad', units: ['min'], places: 0, kind: 'min' },
  { field: 'bill', units: ['', 'USD'], places: 2, kind: 'usd' },
];

/** The line of design `id` switched off: its last four numbers are bill(that design off) less the row with the five on. */
function checkDesignLine(stdout, id, job, what) {
  const on = rowsOf(job).skill;
  const off = core.bill({ work: 5, there: true, pay: 40, ...job, designs: { [id]: false } });
  const { line } = lineOf(stdout, id, what);
  const last = numbersOf(line).slice(-4);
  LINE.forEach(({ field, units, places, kind }, i) => {
    const want = off[field] - on[field];
    assert.ok(units.includes(last[i].unit) && last[i].places === places, `${what}: number ${i + 1} of the line, ${field}, has ${places} decimals and the unit ${units.join(' or ') || 'none'}: ${line}`);
    assert.ok(reads(last[i], want, kind), `${what}: number ${i + 1} of the line is ${field} off less on, ${want}; the line: ${line}`);
  });
}

// ---- the runs --------------------------------------------------------------------------------------------------------------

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

/** A run that must be an argument error: exit 2, nothing on stdout, one line on stderr. */
function assertUsageError(r, what) {
  assert.ok(!r.timedOut, `${what}: the run did not end: ${shown(r)}`);
  assert.equal(r.status, 2, `${what}: exit 2 expected: ${shown(r)}`);
  assert.equal(r.stdout, '', `${what}: nothing on stdout: ${shown(r)}`);
  assert.equal(r.stderr.split('\n').filter((l) => l.trim() !== '').length, 1, `${what}: one line on stderr: ${JSON.stringify(r.stderr)}`);
}
/** `bad` is a list of [args, names]: the line on stderr holds one of the names. */
async function checkBadCalls(bad) {
  for (const [args, names] of bad) {
    const r = await run(args);
    assertUsageError(r, args.join(' '));
    assert.ok(names.some((n) => r.stderr.includes(n)), `the line names the fault (one of ${names.join(' | ')}) for ${args.join(' ')}: ${JSON.stringify(r.stderr)}`);
    assertAscii(r.stderrBuf, `stderr of ${args.join(' ')}`);
  }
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

/** The pay trade's fields of `--json`, held to this file's formula. */
function checkTradeJson(j, m, what) {
  near(j.pay, m.pay, `${what} pay`);
  near(j.price, m.price, `${what} price`);
  near(j.switch, m.sw, `${what} switch (minutes)`);
  near(j.hour?.tokens, m.hourTokens, `${what} hour.tokens`);
  near(j.hour?.sessions, m.hourSessions, `${what} hour.sessions`);
  for (const k of ['present', 'interrupt', 'presentTokens', 'interruptTokens']) near(j.answer?.[k], m.answer[k], `${what} answer.${k}`);
  assert.equal(j.questions?.length, 3, `${what}: three questions`);
  m.questions.forEach((q, i) => {
    assert.equal(j.questions[i].id, q.id, `${what} question ${i} id`);
    near(j.questions[i].risk, q.risk, `${what} questions[${i}].risk`);
    near(j.questions[i].riskTokens, q.riskTokens, `${what} questions[${i}].riskTokens`);
    assert.equal(j.questions[i].answer, q.answer, `${what} questions[${i}].answer`);
  });
}

function assertAscii(buf, what) {
  const at = [...buf].findIndex((b) => b > 127);
  assert.equal(at, -1, `${what}: byte ${at} is above 127`);
  assert.equal(buf.includes(13), false, `${what}: it holds a CR byte; the line ends are \\n`);
}

// ---- 1. part 2: the four setups, printed from bills -----------------------------------------------------------------------

t('part 2 at the default job, 5M with him there: the six rows of the four columns hold the figures of bills', async () => {
  const r = await runOk(['--pay', '40']);
  checkTable(r.stdout, rowsOf(), '5M there');
});

t('part 2 at 16M with him away (--work 16 --away): the figures are those of bills at that job, which are not those of the default job', async () => {
  const rows = rowsOf({ work: 16, there: false });
  assert.notEqual(rows.skill.bill.toFixed(2), rowsOf().skill.bill.toFixed(2), 'the two jobs print other bills (a check of this test)');
  const r = await runOk(['--pay', '40', '--work', '16', '--away']);
  checkTable(r.stdout, rows, '16M away');
});

t('part 2 with --away alone is the job of 5M with him away', async () => {
  const rows = rowsOf({ there: false });
  assert.notEqual(Math.round(rows.skill.humanLoad), Math.round(rowsOf().skill.humanLoad), 'there and away print other times of his (a check of this test)');
  const r = await runOk(['--pay', '40', '--away']);
  checkTable(r.stdout, rows, '5M away');
});

t('part 2 follows --pay: at 100 USD an hour the figures are those of bills at that pay', async () => {
  const rows = rowsOf({ pay: 100 });
  assert.notEqual(rows.skill.bill.toFixed(2), rowsOf().skill.bill.toFixed(2), 'the two pays print other bills (a check of this test)');
  const r = await runOk(['--pay', '100']);
  checkTable(r.stdout, rows, 'pay 100');
});

t('part 2 follows the pay read at the prompt', async () => {
  const r = await runOk([], { input: '100\n' });
  checkTable(r.stdout, rowsOf({ pay: 100 }), 'pay 100 from the prompt');
});

t('part 2 holds no row of the old count: no work, reviews, redo, ratio or right-in-the-result row', async () => {
  const { two } = partsOf((await runOk(['--pay', '40'])).stdout);
  const old = two.filter((l) => /^\s*(Work, tokens|Reviews, tokens|Redo \(|Against this skill|Right in the result)/.test(l));
  assert.deepEqual(old, []);
});

// ---- 2. --work and --away --------------------------------------------------------------------------------------------------

t('--work is the job in million tokens of work: at 0.2, 1, 1.5 and 50 part 2 holds the figures of bills at that size', async () => {
  for (const work of [0.2, 1, 1.5, 50]) {
    const rows = rowsOf({ work });
    assert.equal(rows.skill.state, 'ok', `${work}M has figures (a check of this test)`);
    const r = await runOk(['--pay', '40', '--work', String(work)]);
    checkTable(r.stdout, rows, `--work ${work}`);
  }
});

t('--work is 5 by default: --work 5 prints what the run without it prints', async () => {
  const plain = await runOk(['--pay', '40']);
  const five = await runOk(['--pay', '40', '--work', '5']);
  assert.equal(five.stdout, plain.stdout);
});

t('--work and --away leave parts 1 and 3 as they are', async () => {
  const r = await runOk(['--pay', '40', '--work', '16', '--away']);
  checkTradeText(r.stdout, trade({ pay: 40 }), '16M away');
});

t('--work with no value, 0, -1 or a word is an argument error', async () => {
  await runOk(['--pay', '40', '--work', '16']); // the control: the flag itself is taken
  await checkBadCalls([
    [['--pay', '40', '--work'], ['--work']],
    [['--pay', '40', '--work', '0'], ['--work', 'work', '0']],
    [['--pay', '40', '--work', '-1'], ['--work', 'work', '-1']],
    [['--pay', '40', '--work', 'abc'], ['--work', 'abc']],
  ]);
});

t('--size is gone: exit 2 with one line that names --work', async () => {
  await checkBadCalls([
    [['--pay', '40', '--size', '5M'], ['--work']],
    [['--json', '--size', '1B'], ['--work']],
    [['--by', 'pay', '--size', '10M'], ['--work']],
  ]);
});

// ---- 3. a job with no figure -----------------------------------------------------------------------------------------------

t('a job with no figure (--work 0.1, --work 51, away, and with --off): exit 0, parts 1 and 3 print, and part 2 is the why of the row, with no row of figures and no line of a design', async () => {
  const cases = [
    [['--work', '0.1'], { work: 0.1 }], [['--work', '51'], { work: 51 }], [['--work', '0.1', '--away'], { work: 0.1, there: false }],
    [['--work', '0.1', '--off', '1'], { work: 0.1 }],
  ];
  for (const [args, job] of cases) {
    const row = rowsOf(job).skill;
    assert.equal(row.state, 'outside', `${args.join(' ')} is outside (a check of this test)`);
    const r = await runOk(['--pay', '40', ...args]);
    checkTradeText(r.stdout, trade({ pay: 40 }), args.join(' '));
    const { two } = partsOf(r.stdout);
    assert.ok(two.join(' ').replace(/\s+/g, ' ').includes(row.why), `${args.join(' ')}: part 2 holds "${row.why}": ${JSON.stringify(two)}`);
    assert.deepEqual(two.filter((l) => TABLE.some((x) => x.label.test(l)) && /\d/.test(l)), [], `${args.join(' ')}: no row of figures`);
    assert.deepEqual(linedDesigns(two), [], `${args.join(' ')}: no line of a design`);
  }
});

// ---- 4. --off --------------------------------------------------------------------------------------------------------------

t('--off 1 and --off 5 switch a design of this skill off: its column holds the row of that state, the three others stand', async () => {
  for (const [arg, id] of [['1', 'division'], ['5', 'planFiles']]) {
    const rows = rowsOf({ designs: { [id]: false } });
    assert.notEqual(rows.skill.bill.toFixed(2), rowsOf().skill.bill.toFixed(2), `${id} off prints another bill (a check of this test)`);
    const r = await runOk(['--pay', '40', '--off', arg]);
    checkTable(r.stdout, rows, `--off ${arg}`);
  }
});

t('--off takes the numbers or the ids, several joined by commas or by the flag repeated: --off division is --off 1, --off 1,5 is --off division,planFiles and --off 1 --off 5', async () => {
  for (const [one, other] of [[['1'], ['division']], [['1,5'], ['division,planFiles']], [['1,5'], ['1', '--off', '5']], [['1,5'], ['division', '--off', '5']]]) {
    const a = await runOk(['--pay', '40', '--off', ...one]);
    const b = await runOk(['--pay', '40', '--off', ...other]);
    assert.equal(b.stdout, a.stdout, `--off ${other.join(' ')} is --off ${one.join(' ')}`);
  }
  const r = await runOk(['--pay', '40', '--off', '1', '--off', '5']);
  checkTable(r.stdout, rowsOf({ designs: { division: false, planFiles: false } }), '--off 1 --off 5');
});

t('the line of a switched-off design is bill with that design off less the row with the five on: tokens USD, the job\'s time, your time, the bill, for each of the five', async () => {
  for (const d of core.DESIGNS) {
    const r = await runOk(['--pay', '40', '--off', String(d.number)]);
    checkDesignLine(r.stdout, d.id, {}, `--off ${d.number}`);
  }
});

t('a switched-off design\'s line is taken at the job and pay asked: --off 2 and --off 5 with --work 16 --away --pay 60', async () => {
  for (const id of ['selfManaging', 'planFiles']) {
    const r = await runOk(['--pay', '60', '--work', '16', '--away', '--off', id]);
    checkDesignLine(r.stdout, id, { work: 16, there: false, pay: 60 }, `--off ${id} at 16M away, pay 60`);
  }
});

t('with two designs off each has its own line, one design off at a time, not the two together', async () => {
  const r = await runOk(['--pay', '40', '--off', '1,5']);
  checkDesignLine(r.stdout, 'division', {}, '--off 1,5, design 1');
  checkDesignLine(r.stdout, 'planFiles', {}, '--off 1,5, design 5');
});

t('the lines of designs print with --off alone, one for each design named: none without --off and none for a design left on', async () => {
  const two = partsOf((await runOk(['--pay', '40', '--off', '2,4'])).stdout).two;
  assert.deepEqual(linedDesigns(two), ['selfManaging', 'direction'], 'the two named (the control of the lookup)');
  assert.deepEqual(linedDesigns(partsOf((await runOk(['--pay', '40'])).stdout).two), [], 'no line without --off');
});

t('under a switched-off design\'s line termOf\'s terms stand, marked as the design\'s own terms before your check-ins: change, own and the gap', async () => {
  const cases = [['division', {}], ['compaction', {}], ['planFiles', {}], ['selfManaging', { there: false }]];
  for (const [id, job] of cases) {
    const what = `--off ${id}${job.there === false ? ' --away' : ''}`;
    const r = await runOk(['--pay', '40', '--off', id, ...(job.there === false ? ['--away'] : [])]);
    const { at, under } = lineOf(r.stdout, id, what);
    const block = under.slice(at + 1);
    const text = block.join(' ').replace(/\s+/g, ' ');
    assert.doesNotMatch(under.join('\n'), /\b(null|NaN|undefined)\b/, `${what}: a term the function has none of prints no "null", "NaN" or "undefined"`);
    assert.match(text, /own terms/i, `${what}: the words "own terms" under the line: ${JSON.stringify(under)}`);
    assert.match(text, /check-?in/i, `${what}: the mark says the terms are before your check-ins act: ${text}`);
    const term = core.termOf({ work: 5, there: true, ...job, design: id });
    const found = block.flatMap(numbersOf);
    for (const part of ['change', 'own', 'gap']) {
      for (const [field, kind] of [['tokensUsd', 'usd'], ['time', 'min'], ['humanLoad', 'min']]) {
        const want = term[part]?.[field];
        if (want === null || want === undefined) continue;
        assert.ok(found.some((n) => reads(n, want, kind)), `${what}: ${part}.${field} = ${want} stands under the line: ${JSON.stringify(block)}`);
      }
    }
  }
});

t('--off with no value, 0, 6 or a word is an argument error', async () => {
  await runOk(['--pay', '40', '--off', '1']); // the control: the flag itself is taken
  await checkBadCalls([
    [['--pay', '40', '--off'], ['--off']],
    [['--pay', '40', '--off', '0'], ['--off', '0']],
    [['--pay', '40', '--off', '6'], ['--off', '6']],
    [['--pay', '40', '--off', 'nosuchdesign'], ['nosuchdesign']],
    [['--pay', '40', '--off', '1,nosuchdesign'], ['nosuchdesign']],
  ]);
});

t('--set is gone: exit 2 with one line that names it', async () => {
  await checkBadCalls([
    [['--pay', '40', '--set', 'noskill.D=2'], ['--set']],
    [['--json', '--set', 'skill.A=1'], ['--set']],
    [['--numbers', '--set', 'light.A=9'], ['--set']],
  ]);
});

// ---- 5. --price and --switch move parts 1 and 3 alone ------------------------------------------------------------------------

t('--price moves parts 1 and 3 and no figure of part 2, and a line under part 2 says the ledger\'s USD stand at its own prices', async () => {
  for (const price of [2, 0.25]) {
    const r = await runOk(['--pay', '40', '--price', String(price)]);
    checkTradeText(r.stdout, trade({ pay: 40, price }), `price ${price}`);
    checkTable(r.stdout, rowsOf(), `price ${price}`);
    assert.match(underTable(r.stdout).join(' ').replace(/\s+/g, ' '), /own price/i, `price ${price}: the line under part 2: ${JSON.stringify(underTable(r.stdout))}`);
  }
});

t('--switch moves parts 1 and 3 and no figure of part 2', async () => {
  const r = await runOk(['--pay', '40', '--switch', '20']);
  checkTradeText(r.stdout, trade({ pay: 40, sw: 20 }), 'switch 20');
  checkTable(r.stdout, rowsOf(), 'switch 20');
});

// ---- 6. --json -------------------------------------------------------------------------------------------------------------

const JSON_KEYS = ['answer', 'hour', 'pay', 'price', 'questions', 'setups', 'switch', 'there', 'work'];
const asJson = (x) => JSON.parse(JSON.stringify(x));
function checkJsonJob(j, { work = 5, there = true, pay = 40, designs } = {}, what) {
  assert.deepEqual(Object.keys(j).sort(), JSON_KEYS, `${what}: the keys`);
  assert.equal(j.work, work, `${what}: work`);
  assert.equal(j.there, there, `${what}: there`);
  assert.deepEqual(j.setups, asJson(rowsOf({ work, there, pay, designs })), `${what}: setups is bills(...).setups`);
}

t('--json: the nine keys, setups = bills(...).setups at 5M with him there and pay 40, with no prompt', async () => {
  const j = await json(['--json']);
  checkJsonJob(j, {}, '--json');
  checkTradeJson(j, trade(), '--json');
});

t('--json with --work, --away and --pay: work, there and the rows of that job', async () => {
  const j = await json(['--json', '--pay', '60', '--work', '16', '--away']);
  checkJsonJob(j, { work: 16, there: false, pay: 60 }, '16M away, pay 60');
  checkTradeJson(j, trade({ pay: 60 }), '16M away, pay 60');
});

t('--json with --off: setups is bills with those designs off', async () => {
  const j = await json(['--json', '--off', '1,planFiles']);
  checkJsonJob(j, { designs: { division: false, planFiles: false } }, '--off 1,planFiles');
});

t('--json with --price and --switch: hour, answer and questions move, setups does not', async () => {
  const j = await json(['--json', '--price', '2', '--switch', '20']);
  checkJsonJob(j, {}, 'price 2 switch 20');
  checkTradeJson(j, trade({ price: 2, sw: 20 }), 'price 2 switch 20');
});

t('--json of a job with no figure: exit 0, and setups holds the rows as bills gives them', async () => {
  const j = await json(['--json', '--work', '0.1']);
  checkJsonJob(j, { work: 0.1 }, '0.1M');
});

t('--work and --off leave the hour of the user, the answer and the questions as they are', async () => {
  const base = await json(['--json', '--pay', '50']);
  const other = await json(['--json', '--pay', '50', '--work', '1', '--off', '1']);
  checkTradeJson(other, trade({ pay: 50 }), '1M, design 1 off');
  assert.deepEqual([other.hour, other.answer, other.questions], [base.hour, base.answer, base.questions]);
});

// ---- 7. --by ---------------------------------------------------------------------------------------------------------------

function checkJsonBills(bills, rows, what) {
  for (const id of SETUP_IDS) {
    if (rows[id].bill === null) assert.equal(bills?.[id], null, `${what} bills.${id} of a column with no figure`);
    else near(bills?.[id], rows[id].bill, `${what} bills.${id}`);
  }
}

/** The lines after the header line that start with a number. */
function byTable(stdout, what) {
  const lines = nonblank(stdout);
  const head = lines.findIndex(isHeader);
  assert.ok(head > 0, `${what}: a title line and a header line that names the four setups: ${JSON.stringify(lines)}`);
  checkNames(lines[head]);
  return lines.slice(head + 1).filter((l) => /^\s*\d/.test(l));
}
/** The four bill cells of a row after its first word; a ratio beside a bill (`x1.15`) is not read. */
function checkByCells(rest, rows, what) {
  const cells = rest.replace(/x\d+(\.\d+)?/g, ' ').match(/values wait|[\d,]+(\.\d+)?[kM]?/g) ?? [];
  assert.equal(cells.length, 4, `${what}: four bills: ${rest}`);
  SETUP_IDS.forEach((id, i) => {
    if (rows[id].state === 'open') assert.equal(cells[i], 'values wait', `${what}: ${id} waits`);
    else if (rows[id].state === 'ok') checkFigure(cells[i], rows[id].bill, 'usd', `${what}: the bill of ${id}`);
  });
}

const BY_KEYS = ['by', 'price', 'rows', 'switch'];

t('--by pay --json: one object with by, price, switch and rows, a row per pay from 30 to 100, the hour of the user in tokens, and the bills of bills at 5M with him there', async () => {
  const j = await json(['--by', 'pay', '--json']);
  assert.deepEqual(Object.keys(j).sort(), BY_KEYS, 'the keys');
  assert.equal(j.by, 'pay');
  near(j.price, PRICE, 'price');
  assert.deepEqual(j.rows.map((r) => r.pay), PAYS);
  for (const r of j.rows) {
    near(r.hourTokens, r.pay / PRICE, `hourTokens at pay ${r.pay}`);
    checkJsonBills(r.bills, rowsOf({ pay: r.pay }), `pay ${r.pay}`);
  }
});

t('--by pay --json with --work, --away and --price: the job moves the bills, the price moves the tokens of an hour alone', async () => {
  const j = await json(['--by', 'pay', '--json', '--work', '16', '--away', '--price', '2']);
  near(j.price, 2, 'price');
  assert.deepEqual(j.rows.map((r) => r.pay), PAYS);
  for (const r of j.rows) {
    near(r.hourTokens, r.pay / 2, `hourTokens at pay ${r.pay}`);
    checkJsonBills(r.bills, rowsOf({ work: 16, there: false, pay: r.pay }), `pay ${r.pay}`);
  }
});

t('--by pay as text: the four setups named, a line per pay with their bills from bills, ending with the tokens of an hour', async () => {
  const r = await runOk(['--by', 'pay']);
  const rows = byTable(r.stdout, '--by pay');
  assert.equal(rows.length, PAYS.length, `${PAYS.length} rows: ${JSON.stringify(rows)}`);
  PAYS.forEach((pay, i) => {
    const words = rows[i].trim().split(' ');
    assert.equal(words[0], String(pay), `the row of pay ${pay} starts with the pay`);
    assert.deepEqual(words.slice(-2), [fmtTokens(pay / PRICE), 'tokens'], `the row of pay ${pay} ends with the tokens of an hour`);
    checkByCells(words.slice(1, -2).join(' '), rowsOf({ pay }), `pay ${pay}`);
  });
});

t('--by work --json: one row per size of ONE_SESSION_SIZES with the bills of bills, at pay 40 or the pay given, with him there or away', async () => {
  for (const [args, job] of [[[], {}], [['--pay', '60', '--away'], { pay: 60, there: false }]]) {
    const j = await json(['--by', 'work', '--json', ...args]);
    assert.deepEqual(Object.keys(j).sort(), BY_KEYS, 'the keys');
    assert.equal(j.by, 'work');
    near(j.price, PRICE, 'price');
    assert.deepEqual(j.rows.map((r) => r.work), core.ONE_SESSION_SIZES);
    for (const r of j.rows) checkJsonBills(r.bills, rowsOf({ ...job, work: r.work }), `${r.work}M ${args.join(' ')}`);
  }
});

t('--by work as text: a line per size of ONE_SESSION_SIZES, the size in million tokens in full, with the bills of bills', async () => {
  for (const [args, job] of [[[], {}], [['--pay', '60', '--away'], { pay: 60, there: false }]]) {
    const r = await runOk(['--by', 'work', ...args]);
    const rows = byTable(r.stdout, `--by work ${args.join(' ')}`);
    assert.equal(rows.length, core.ONE_SESSION_SIZES.length, `a row per size: ${JSON.stringify(rows)}`);
    core.ONE_SESSION_SIZES.forEach((work, i) => {
      const [first, ...rest] = rows[i].trim().split(' ');
      assert.equal(parseFloat(first) * (first.endsWith('B') ? 1000 : 1), work, `row ${i + 1} starts with the size ${work}M: ${rows[i]}`);
      checkByCells(rest.join(' ').replace(/^M /, ''), rowsOf({ ...job, work }), `${work}M ${args.join(' ')}`);
    });
  }
});

t('--by size is gone: an argument error', async () => {
  await checkBadCalls([[['--by', 'size'], ['size', '--by']], [['--by', 'size', '--json'], ['size', '--by']]]);
});

t('--switch in --by pay and --by work: the field "switch" holds it and the bills do not move with it', async () => {
  for (const by of ['pay', 'work']) {
    const plain = await json(['--by', by, '--json']);
    const moved = await json(['--by', by, '--json', '--switch', '20']);
    near(plain.switch, 7.5, `the default switch of --by ${by}`);
    near(moved.switch, 20, `the switch of --by ${by}`);
    assert.deepEqual(moved.rows, plain.rows, `the rows of --by ${by}`);
  }
});

// ---- 8. the pay trade ------------------------------------------------------------------------------------------------------

t('parts 1 and 3 at pay 40 and pay 60, word for word', async () => {
  for (const pay of [40, 60]) checkTradeText((await runOk(['--pay', String(pay)])).stdout, trade({ pay }), `pay ${pay}`);
});

t('a question answers by its pay: at 40 USD an hour a detail is a guess, a shared choice waits until you are there and the direction interrupts; at 5 the three interrupt', async () => {
  const expected = {
    5: ['ask-interrupt', 'ask-interrupt', 'ask-interrupt'],
    40: ['guess', 'ask-present', 'ask-interrupt'],
    120: ['guess', 'ask-present', 'ask-interrupt'],
    300: ['guess', 'guess', 'ask-interrupt'],
  };
  for (const pay of [5, 40, 120, 300]) {
    const m = trade({ pay });
    assert.deepEqual(m.questions.map((q) => q.answer), expected[pay], `this file's answers at pay ${pay} (a check of this test)`);
    const j = await json(['--json', '--pay', String(pay)]);
    checkTradeJson(j, m, `pay ${pay}`);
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
    const m = trade({ pay, sw: 20 });
    assert.deepEqual(m.questions.map((q) => q.answer), expected[pay], `this file's answers at pay ${pay} and switch 20 (a check of this test)`);
    const j = await json(['--json', '--pay', String(pay), '--switch', '20']);
    checkTradeJson(j, m, `pay ${pay} switch 20`);
  }
  assert.notDeepEqual(trade({ pay: 5 }).questions.map((q) => q.answer), expected[5], 'the default switch gives another answer at pay 5 (a check of this test)');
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
      near(j.questions[idx].risk, trade({ pay: p, sw }).questions[idx].risk, `${id} risk at pay ${p}`);
    }
  }
});

t('--price replaces the price of the pay trade: the hour of the user in tokens and the risk of a question follow it', async () => {
  for (const price of [2, 0.25]) {
    const j = await json(['--json', '--pay', '40', '--price', String(price)]);
    checkTradeJson(j, trade({ pay: 40, price }), `price ${price}`);
    near(j.hour.tokens, 40 / price, 'tokens of an hour = pay / price');
  }
  assert.ok(Math.abs(trade({ price: 2 }).questions[2].risk / trade().questions[2].risk - 1) > 0.1, 'the price moves the risk (a check of this test)');
});

t('the answer block: what an answer costs when the user is there and when it interrupts him, in USD and in tokens, at 0 to 120 minutes of a switch', async () => {
  const j = await json(['--json', '--pay', '75', '--price', '1.5']);
  checkTradeJson(j, trade({ pay: 75, price: 1.5 }), 'pay 75 price 1.5');
  for (const sw of [0, 7.5, 10, 20, 120]) {
    const k = await json(['--json', '--pay', '60', '--switch', String(sw)]);
    checkTradeJson(k, trade({ pay: 60, sw }), `switch ${sw}`);
    near(k.answer.interrupt - k.answer.present, sw * 60 / 60, `interrupt less present at switch ${sw}`);
  }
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

t('the answer\'s cost is one sentence on two lines: the first holds the answer when you are there and ends with a comma, the second begins "and " with the interrupting answer', async () => {
  for (const [args, o] of [[['--pay', '40'], { pay: 40 }], [['--pay', '85', '--price', '1.5'], { pay: 85, price: 1.5 }]]) {
    const r = await runOk(args);
    const lines = r.stdout.split('\n').map(collapse);
    const m = trade(o);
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

// ---- 9. the prompt ---------------------------------------------------------------------------------------------------------

const countOf = (text, piece) => text.split(piece).length - 1;
function afterPrompts(stdout) {
  const at = stdout.indexOf('The equation in USD:');
  assert.ok(at >= 0, `no result in stdout: ${JSON.stringify(stdout.slice(0, 400))}`);
  return { before: stdout.slice(0, at), result: stdout.slice(at) };
}
const onlyPromptsAndMessages = (before) => before.split(PROMPT).join('').split(BAD_LINE).join('').trim() === '';
// after a pay read from a stdin that is no terminal the script prints a line end, so the result starts on a line of its own
const ownLine = (before) => assert.ok(before.endsWith('\n'), `the result starts on a line of its own, after the prompt line: ${JSON.stringify(before.slice(-60))}`);

t('the prompt: an empty line or the end of the input is a pay of 40', async () => {
  for (const input of ['\n', '']) {
    const r = await runOk([], { input });
    assert.ok(r.stdout.startsWith(PROMPT), `stdout starts with the prompt: ${JSON.stringify(r.stdout.slice(0, 80))}`);
    const { before, result } = afterPrompts(r.stdout);
    assert.equal(countOf(before, PROMPT), 1, 'one prompt');
    assert.equal(countOf(r.stdout, BAD_LINE), 0, 'no complaint');
    assert.ok(onlyPromptsAndMessages(before));
    if (input) ownLine(before);
    checkTradeText(result, trade({ pay: 40 }), 'pay 40');
  }
});

t('the prompt, a number: the pay is that number, and the second line of stdin is not read', async () => {
  const r = await runOk([], { input: '55\n99\n' });
  assert.ok(r.stdout.startsWith(PROMPT));
  const { before, result } = afterPrompts(r.stdout);
  assert.equal(countOf(before, PROMPT), 1, 'one prompt');
  assert.ok(onlyPromptsAndMessages(before));
  ownLine(before);
  checkTradeText(result, trade({ pay: 55 }), 'pay 55');
});

t('the prompt, bad lines and then a pay: a complaint for each bad line, the prompt again, and the good line is the pay', async () => {
  for (const [input, complaints, pay] of [['abc\n55\n', 1, 55], ['0\n-3\n70\n', 2, 70], ['xyz\n\n', 1, 40]]) {
    const r = await runOk([], { input });
    assert.ok(r.stdout.startsWith(PROMPT));
    const { before, result } = afterPrompts(r.stdout);
    assert.equal(countOf(r.stdout, BAD_LINE), complaints, `${complaints} complaints for ${JSON.stringify(input)}`);
    assert.equal(countOf(before, PROMPT), complaints + 1, 'the prompt again');
    assert.ok(onlyPromptsAndMessages(before), `only prompts and the complaint before the result: ${JSON.stringify(before)}`);
    ownLine(before);
    checkTradeText(result, trade({ pay }), `pay ${pay}`);
  }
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
  for (const args of [['--pay', '40'], ['--json'], ['--by', 'pay'], ['--by', 'pay', '--json'], ['--numbers']]) {
    const r = await runOk(args);
    assert.equal(r.stdout.includes('Your pay, USD an hour'), false, `no prompt for ${args.join(' ')}`);
  }
});

// ---- 10. the argument errors and the edges ----------------------------------------------------------------------------------

t('an argument error: exit 2, one line on stderr that names the fault, and nothing on stdout', async () => {
  await checkBadCalls([
    [['--frobnicate'], ['--frobnicate']],
    [['--pay', '40', '--frobnicate'], ['--frobnicate']],
    [['--pay'], ['--pay']],
    [['--pay', '0'], ['--pay', '0']],
    [['--pay', '-5'], ['--pay', '-5']],
    [['--pay', 'abc'], ['--pay', 'abc']],
    [['--json', '--pay', '0'], ['--pay', '0']],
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
    [['--by'], ['--by']],
    [['--by', 'hour'], ['hour', '--by']],
    [['--check'], ['--check']],
    [['--update'], ['--update']],
    [['--numbers', '--json'], ['--numbers', '--json']], // --numbers with --json or --by is exit 2
    [['--numbers', '--by', 'pay'], ['--numbers', '--by']],
  ]);
});

t('the edges of a range are taken: --pay 0.5, --price 0.001, --switch 0, 0.5, 60 and 120', async () => {
  for (const args of [['--pay', '0.5'], ['--price', '0.001'], ['--switch', '0'], ['--switch', '0.5'], ['--switch', '60'], ['--switch', '120']]) {
    const j = await json(['--json', '--pay', '40', ...args]);
    if (args[0] === '--switch') near(j.switch, Number(args[1]), `--switch ${args[1]} is taken as given`);
  }
});

// ---- 11. ASCII, line ends and the width of a line -----------------------------------------------------------------------------

async function checkAscii(calls) {
  for (const { args, input } of calls) {
    const r = await runOk(args, { input });
    assert.ok(r.stdout.length > 20, `${args.join(' ') || '(prompt)'} prints its output: ${shown(r)}`);
    assertAscii(r.stdoutBuf, `stdout of ${args.join(' ') || '(prompt)'}`);
    assertAscii(r.stderrBuf, `stderr of ${args.join(' ') || '(prompt)'}`);
  }
}

t('no byte above 127 and no CR in what is printed: text, --by pay, --json, --numbers, --help and the prompt run', async () => {
  await checkAscii([
    { args: ['--pay', '40'] }, { args: ['--pay', '75', '--price', '1.1'] }, { args: ['--by', 'pay'] }, { args: ['--json'] },
    { args: ['--by', 'pay', '--json'] }, { args: ['--numbers'] }, { args: ['--help'] }, { args: [], input: 'abc\n55\n' },
    { args: ['--pay', '40', '--switch', '20'] }, { args: ['--numbers', '--switch', '7'] },
  ]);
});

t('no byte above 127 and no CR with --work, --away, --off and --by work', async () => {
  await checkAscii([
    { args: ['--pay', '40', '--work', '16', '--away'] }, { args: ['--pay', '40', '--off', '1,2,3,4,5'] }, { args: ['--pay', '40', '--work', '0.1'] },
    { args: ['--by', 'work'] }, { args: ['--by', 'work', '--json'] }, { args: ['--json', '--off', '2'] },
  ]);
});

const longLines = (stdout) => stdout.split('\n').filter((l) => l.length > 96).map((l) => `${l.length}: ${l}`);

t('the width of a line: no line of the result at --pay 40 or of --by pay is longer than 96 characters', async () => {
  for (const args of [['--pay', '40'], ['--by', 'pay']]) {
    const r = await runOk(args);
    assert.deepEqual(longLines(r.stdout), [], `lines over 96 characters for ${args.join(' ')}`);
    assert.ok(r.stdout.split('\n').some((l) => l.length > 60), 'the result has long lines (a check of this test: it is a table, not a list)');
  }
});

t('the width of a line: no line of --by work or of a job with no figure is longer than 96 characters', async () => {
  for (const args of [['--by', 'work'], ['--by', 'work', '--pay', '60', '--away'], ['--pay', '40', '--work', '0.1']]) {
    const r = await runOk(args);
    assert.deepEqual(longLines(r.stdout), [], `lines over 96 characters for ${args.join(' ')}`);
  }
});

// ---- 12. --numbers ----------------------------------------------------------------------------------------------------------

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
const allRows = (tables) => tables.flatMap((x) => x.rows);
const SWITCH_ROW = 'A switch of context of the human';
/** The `src` of each cell of the columns, as the function exports them. */
function sourcesOf(value, found = new Set()) {
  if (value && typeof value === 'object') {
    if (typeof value.src === 'string') found.add(value.src);
    for (const v of Object.values(value)) sourcesOf(v, found);
  }
  return found;
}

t('--numbers prints Markdown tables with no empty cell, under the title "What the work is made of", with a reason in each measured row, and needs no pay', async () => {
  const r = await runOk(['--numbers']);
  assert.equal(r.stdout.includes('Your pay, USD an hour'), false, 'no prompt');
  const lines = r.stdout.split('\n');
  assert.ok(lines.some((l) => l.replace(/\*/g, '').trim() === 'What the work is made of'), 'the title of the measured rows');
  const tables = tablesOf(r.stdout);
  assert.deepEqual(tables[0]?.header, ['Number', 'Value', 'Why it has this size']);
  for (const [i, tb] of tables.entries()) {
    for (const cells of tb.rows) {
      assert.equal(cells.length, tb.header.length, `a row of table ${i + 1} has the cells of its header: ${JSON.stringify(cells)}`);
      assert.ok(cells.every((c) => c !== ''), `no empty cell in table ${i + 1}: ${JSON.stringify(cells)}`);
    }
  }
});

t('--numbers keeps the numbers of the pay trade: the three model prices and the switch of context', async () => {
  const r = await runOk(['--numbers']);
  for (const price of [/0\.574/, /1\.854/, /0\.276/]) assert.match(r.stdout, price);
  const row = allRows(tablesOf(r.stdout)).find((c) => c[0] === SWITCH_ROW);
  assert.ok(row, `a row "${SWITCH_ROW}"`);
  assert.equal(parseFloat(row[1]), 7.5, `the default value is 7.5 minutes: ${row[1]}`);
});

t('--numbers holds no row of the old count: no factors of its four setups, and no bill of "No skill" in a reason', async () => {
  const r = await runOk(['--numbers']);
  const old = ['Reviews per piece of work', 'Tokens done again per compaction', 'D found late, in 212 agent sessions', 'Messages per sitting'];
  assert.deepEqual(allRows(tablesOf(r.stdout)).filter((c) => old.includes(c[0])).map((c) => c[0]), []);
  assert.doesNotMatch(r.stdout, /the bill of "No skill"/);
});

t('--numbers holds the sources of the function\'s cells: a line of a file, as file.md:40, and the src of each cell of the columns', async () => {
  const r = await runOk(['--numbers']);
  assert.match(r.stdout, /[\w-]+\.(md|mjs):\d+/);
  for (const src of sourcesOf(core.COLUMNS)) assert.ok(r.stdout.includes(src), `the source ${src} of a column's cell`);
});

t('--numbers is the same with --pay or without it; with --price it holds the same tables and one more paragraph', async () => {
  const a = await runOk(['--numbers']);
  const b = await runOk(['--numbers', '--pay', '70']);
  assert.equal(a.stdout, b.stdout);
  const c = await runOk(['--numbers', '--price', '2']);
  assert.deepEqual(tablesOf(c.stdout), tablesOf(a.stdout), 'the tables are the same with --price');
  assert.ok(c.stdout.length > a.stdout.length, 'with --price the output holds one more paragraph');
});

t('--numbers --switch <n>: the row "A switch of context of the human" shows the value given, and the other rows stand', async () => {
  const base = allRows(tablesOf((await runOk(['--numbers'])).stdout));
  for (const sw of [7, 7.5, 0, 120]) {
    const now = allRows(tablesOf((await runOk(['--numbers', '--switch', String(sw)])).stdout));
    const row = now.find((c) => c[0] === SWITCH_ROW);
    assert.ok(row, `the row "${SWITCH_ROW}" at --switch ${sw}`);
    assert.equal(parseFloat(row[1]), sw, `the row shows ${sw}: ${row[1]}`);
    assert.match(row[1], /minute/, 'the value is in minutes');
    assert.deepEqual(now.filter((c) => c[0] !== SWITCH_ROW).map((c) => c.slice(0, 2)), base.filter((c) => c[0] !== SWITCH_ROW).map((c) => c.slice(0, 2)), 'the other rows stand');
  }
});

// ---- 13. --help --------------------------------------------------------------------------------------------------------------

t('--help prints the usage with every flag and exits 0', async () => {
  const r = await runOk(['--help']);
  const out = r.stdout + r.stderr;
  for (const flag of ['--pay', '--work', '--away', '--off', '--price', '--switch', '--by', '--json', '--numbers', '--check', '--update', '--help']) {
    assert.ok(out.includes(flag), `the usage names ${flag}: ${JSON.stringify(out.slice(0, 300))}`);
  }
  assert.equal(out.includes('Your pay, USD an hour'), false, 'no prompt');
  assert.match(out, /how a number was picked/i, 'the usage points to how a number was picked');
});

// ---- 14. CALCULATION.md -------------------------------------------------------------------------------------------------------

const pageText = () => readFileSync(join(ROOT, 'CALCULATION.md'), 'utf8');

t('CALCULATION.md: the tokens a session has sent when it has grown to 128k and to 512k, against 256k, are the ones its text names', () => {
  const sent = (k) => k * k - 38 * 38;                       // it starts with 38k and grows by the same step per reply
  const text = pageText();
  for (const k of [128, 512]) assert.ok(text.includes(`${(sent(k) / sent(256)).toPrecision(2)} times`), `${k}k: ${sent(k) / sent(256)}`);
});

t('CALCULATION.md: the pays at which the answer on a detail turns are the ones its text names', () => {
  const text = pageText();
  const first = (holds) => { for (let pay = 1; pay <= 1000; pay++) if (holds(trade({ pay }).questions[0].answer)) return pay; return null; };
  assert.ok(text.includes(`from ${first((a) => a !== 'ask-interrupt')} USD on it is not worth an interruption`), 'the pay from which a detail does not interrupt');
  const waits = Number(/Under (\d+) USD an hour a detail is worth an answer/.exec(text)?.[1]);
  assert.deepEqual([trade({ pay: waits }).questions[0].answer, trade({ pay: waits + 1 }).questions[0].answer], ['ask-present', 'guess'], `a detail at ${waits}`);
});

t('CALCULATION.md names no flag the command has dropped: no --set and no --size', () => {
  assert.deepEqual(pageText().split('\n').filter((l) => /--(set|size)\b/.test(l)), []);
});

t('CALCULATION.md: each command its text shows outside the printed regions runs and exits 0', async () => {
  const outside = regionsOf(pageText()).outside.join('\n');
  const commands = [...outside.matchAll(/node calculate\.mjs([^`\n]*)/g)].map((m) => m[1].trim().split(/\s+/).filter(Boolean));
  assert.ok(commands.length >= 2, `commands in the text (a check of this test): ${JSON.stringify(commands)}`);
  for (const args of commands) await runOk(args, { input: '\n' });
});

// ---- 15. --check and --update --------------------------------------------------------------------------------------------------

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
  '<!-- calculate: --by pay -->', '<!-- /calculate -->', '',
  '<!-- calculate: --json --pay 60 -->', '```', '{"stale":true}', '```', '<!-- /calculate -->', '',
  'Text after the last region.', '',
].join('\n');

/** Each region of the page holds what its args print, in a fence unless they are --numbers. */
async function checkRegions(regions) {
  for (const reg of regions) {
    const args = reg.args.split(/\s+/);
    const out = (await runOk(args)).stdout.replace(/\n+$/, '').split('\n');
    const want = args.includes('--numbers') ? out : ['```', ...out, '```'];
    assert.deepEqual(trimBlank(reg.body), trimBlank(want), `the region "${reg.args}" holds what node calculate.mjs ${reg.args} prints${args.includes('--numbers') ? '' : ', in a fence'}`);
  }
}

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
  await checkRegions(now.regions);
  assert.equal(now.regions[1].body.includes('```'), false, 'the --numbers region has no fence');
  assertAscii(Buffer.from(after), 'the updated page');
});

t('--update writes regions with --work, --away, --off and --by work, and --check holds them', async () => {
  const file = join(tempDir(), 'job.md');
  const args = ['--pay 40 --work 16 --away', '--pay 40 --off 1,5', '--by work --pay 60', '--json --work 1'];
  writeFileSync(file, `# P\n\n${args.map((a) => `<!-- calculate: ${a} -->\nstale\n<!-- /calculate -->`).join('\n\n')}\n`);
  await runOk(['--update', file]);
  const page = readFileSync(file, 'utf8');
  await checkRegions(regionsOf(page).regions);
  await runOk(['--check', file]);
  writeFileSync(file, page.replace('--work 16', '--work 5'));
  const stale = await run(['--check', file]);
  assert.equal(stale.status, 1, `exit 1 when a region's args changed but not its text: ${shown(stale)}`);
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

t('--check and --update go with no other flag: exit 2, and --update leaves the file as it was', async () => {
  const file = join(tempDir(), 'page.md');
  writeFileSync(file, PAGE_BEFORE);
  for (const args of [['--check', file, '--pay', '40'], ['--update', file, '--json'], ['--update', file, '--work', '10'], ['--pay', '40', '--check', file], ['--check', file, '--update', file]]) {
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
    'prompts.md': '# P\n\n<!-- calculate: --price 2 -->\nsome text\n<!-- /calculate -->\n',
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
  const out = (await runOk(['--pay', '45'])).stdout.replace(/\n+$/, '');
  const num = (await runOk(['--numbers'])).stdout.replace(/\n+$/, '');
  writeFileSync(file, `# P\n\n<!-- calculate: --pay 45 -->\n\`\`\`\n${out}\n\`\`\`\n<!-- /calculate -->\n\n<!-- calculate: --numbers -->\n${num}\n<!-- /calculate -->\n`);
  const r = await run(['--check', file]);
  assert.equal(r.status, 0, `exit 0 for a region as --update writes it: ${shown(r)}`);
});

t('the page is not made yet: --check CALCULATION.md exits 0 on the repository\'s page (it fails until the page holds regions of the script\'s output)', async () => {
  assert.ok(existsSync(join(ROOT, 'CALCULATION.md')), 'the page is not made yet: CALCULATION.md is not at the root');
  const r = await run(['--check', 'CALCULATION.md'], { cwd: ROOT });
  assert.ok(!r.timedOut, `the run did not end: ${shown(r)}`);
  assert.equal(r.status, 0, `the page is not made yet: --check CALCULATION.md does not pass: ${shown(r)}`);
});
