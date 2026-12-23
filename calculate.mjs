#!/usr/bin/env node
// calculate.mjs: what a job costs you under four setups (no skill, a light skill,
// a heavy skill, this skill), what an hour of you is worth in tokens, and which
// questions to you pay. Run `node calculate.mjs`; `node calculate.mjs --help` lists the flags.
// One ES module, no dependency, no network. It reads a file only for --check and --update,
// and stdin only to ask the pay. Its numbers are calc-core.mjs's: the four setups of a job are
// that file's `bills`; `--numbers` prints the numbers with how each was picked.

import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import {
  DATA, GUESS, MODEL_PRICE, QUESTIONS, SETUP_IDS, SETUP_NAMES, DESIGNS, DESIGN_IDS, REDO_SIZE, REDONE, REVIEW_SIZE, RUN, WORK_TOKENS,
  R_JOBS, RFIG, RANGE, ONE_SESSION_SIZES, COLUMNS, F_PLAN, F_LOGS, PICKS, bill, bills, termOf, hourOf, modelPrice, questionsOf,
} from './calc-core.mjs';

// The words beside the numbers: what `--numbers` prints. A row is its number, its value as printed, its reason.
// A reason says what the number is made of, or why it has its size.
const pct = (x) => `${+(x * 100).toFixed(1)}%`;
const rateParts = () => [['A', DATA.REDONE.A], ['B', DATA.REDONE.B], ['C', DATA.REDONE.C], ['a late D', DATA.REDONE.D], ['an early D', DATA.REDONE.EARLY_D]].map(([kind, m]) => `${kind} ${pct(m / WORK_TOKENS)}`).join(', ');
const REVIEWS_A_PIECE = DATA.REVIEWS_N / DATA.PIECES;
// The share of this skill's tokens that is work done again, read back from REDONE, calc-core.mjs's tokens per token of redone work.
const REDO_SHARE = 1 - (1 + REVIEWS_A_PIECE * REVIEW_SIZE) / REDONE;
const NUMBERS_INTRO = `A number stands here with its reason: what it is made of, or why it has its size. The counted values come from the logs of ${DATA.JOBS} jobs done with this skill on this repository (${DATA.AGENTS} agent sessions, ${withCommas(Math.round(DATA.JOB_TOKENS))}M tokens; "the jobs" below). The work done again was sorted by reading the logs. Read a value as an example of the size, not as a proof: a job of yours has its own. Part 2 of the result, the four setups, comes from one ledger of a job's terms and the rule of your check-ins, under "The ledger" below; that rule also takes the minutes of your answer, your switch of context and what a compaction keeps from the two tables here.`;

const MEASURED_ROWS = [
  { number: 'Tokens of an agent session', value: () => `${num2(DATA.SESSION)}M`,
    why: () => `A session sends its history again on a reply. An agent makes about ${Math.round(DATA.REPLIES)} replies, and a reply sends about ${Math.round(DATA.SESSION * 1000 / DATA.REPLIES)}k tokens: what the agent has read and written so far. Its own writing is 1% of them.` },
  { number: 'Tokens run per token of content', value: () => RUN.toFixed(1),
    why: () => `Content is what a session takes in, counted once: the jobs' ${num2(DATA.CONTENT)}M. A token of content is sent again with the replies that follow it, so it is run about ${Math.round(RUN)} times.` },
  { number: 'Minutes of an agent session', value: () => `${DATA.SESSION_MIN}`,
    why: () => `About ${Math.round(DATA.REPLIES)} replies at ${Math.round(DATA.SESSION_MIN * 60 / DATA.REPLIES)} seconds a reply: the model's answer and the run of a tool.` },
  { number: 'Share of the tokens spent by agents', value: () => pct(DATA.AGENT_SHARE),
    why: () => `The rest is the main session: it writes the plan and the dispatches, reads what comes back, and sends its own history again on a reply. An agent session with its share of the main session is ${(DATA.JOB_TOKENS / DATA.AGENTS).toFixed(1)}M.` },
  { number: 'Tokens of a review', value: () => `${REVIEW_SIZE.toFixed(2)} of a piece`,
    why: () => `A reviewer starts with no history and reads the work from its start, as its author did: ${DATA.REVIEW_TOKENS}M tokens, against ${(WORK_TOKENS / DATA.PIECES).toFixed(1)}M of a piece with its share of the main session.` },
  { number: () => `Redo events in the jobs' ${DATA.AGENTS} agent sessions`,
    value: () => `A ${DATA.EVENTS.A}, B ${DATA.EVENTS.B}, C ${DATA.EVENTS.C}, D ${DATA.EVENTS.D}, after a compaction ${DATA.DRIFTS}`,
    why: () => `A: a piece of work did not stand and was done again before other work used it. B: the work of two agents did not fit together, or doubled. C: later work was built on a wrong result. D: the work was built on a wrong reading of the human. An event is one round of doing it again, not one mistake in it. One that stands in the logs of two jobs is counted once, and seven that no session made are left out: the computer had stopped, or a review was stopped. The ${num2(DATA.STOPPED)}M tokens of that stop are in the work and in no count of redo. A second reader opened 12 events in the logs, drawn at random: 5 stood whole, and the errors in the other 7 made the sum of redone tokens 2% to 8% too high. Those are mended; the events not opened may hold the same. Reviewers found ${DATA.REVIEWER_A} of the ${DATA.EVENTS.A} A: these jobs wrote texts and models that were reviewed hard, and a job of yours has its own rate.` },
  { number: () => `Of the ${DATA.EVENTS.D} D, found late`, value: () => `${DATA.LATE_D}`,
    why: () => `Late: agents had built on the wrong reading before it was found. The other ${DATA.EVENTS.D - DATA.LATE_D} were seen in the plan or the reply shown before the work, before an agent was sent.` },
  { number: 'Tokens done again per event',
    value: () => `A ${num2(REDO_SIZE.A)}M, B ${num2(REDO_SIZE.B)}M, C ${num2(REDO_SIZE.C)}M, D ${num2(REDO_SIZE.D)}M late and ${num2(REDO_SIZE.EARLY_D)}M early, after a compaction ${num2(DATA.DRIFTED / DATA.DRIFTS)}M`,
    why: () => `The tokens of the sessions while they did the work again; for a wrong reading, the work thrown away when that is more. A token is counted once. Together they are ${Math.round(DATA.REDONE.A + DATA.REDONE.B + DATA.REDONE.C + DATA.REDONE.D + DATA.REDONE.EARLY_D + DATA.DRIFTED)}M of the jobs' ${withCommas(Math.round(WORK_TOKENS))}M of work. One late D is most of its size: its work ran for ten hours before the human saw it.` },
  { number: 'Redone work errs too', value: () => `x${num2(1 / (1 - REDO_SHARE))}`,
    why: () => `Work that is done again is work: it has its own reviews, its own sessions and its own faults, which are done again too. With a share r of the tokens done again, the first pass grows to 1 + r + r x r + ..., which is 1 / (1 - r): a job of 5M with a share of 10% comes to 5.56M, and not to 5.5M. In the jobs r is ${pct(REDO_SHARE)}: ${rateParts()}. The reviews are not in it. With them (${num2(REVIEWS_A_PIECE)} a piece, each ${num2(REVIEW_SIZE)} of a piece: x${num2(1 + REVIEWS_A_PIECE * REVIEW_SIZE)}) a token of redone work comes to ${num2(REDONE)} tokens here.` },
  { number: `The human's messages in the jobs`, value: () => `${DATA.INTERACTIONS}, in ${DATA.SITTINGS} sittings`,
    why: () => `Counted in the logs. A sitting is a run of the human's messages with less than 20 minutes between two. The ${DATA.SITTINGS} sittings took ${Math.round(DATA.FOCUS)} minutes, so a message costs the human ${(DATA.FOCUS / DATA.INTERACTIONS).toFixed(1)} minutes: reading what the session wrote, and answering.` },
  { number: 'How often a guess proved wrong',
    value: () => `a detail ${QUESTIONS[0].bad} of ${QUESTIONS[0].of}, a shared choice ${QUESTIONS[1].bad} of about ${QUESTIONS[1].of}, the direction ${QUESTIONS[2].bad} of ${QUESTIONS[2].of}`,
    why: () => `A detail: ${DATA.SAMPLE.AGENTS} agents, drawn at random from the ${DATA.PIECES} that did a piece, settled ${DATA.SAMPLE.DETAILS} details by themselves (a format, a threshold, a reading of a word of their task), and ${DATA.SAMPLE.WRONG} were changed later because they were wrong. A round of mending holds several of them, so one costs ${num2(QUESTIONS[0].size)}M tokens done again. A shared choice: the ${DATA.SAMPLE.AGENTS} settled ${DATA.SAMPLE.CHOICES} on which other pieces rest, so the ${DATA.PIECES} about ${QUESTIONS[1].of}; later work was done again ${DATA.EVENTS.C} times (C above). The direction: of the human's ${QUESTIONS[2].of} messages on what to build, ${QUESTIONS[2].bad} were first read wrong, and a wrong one costs a late D.` },
  { number: 'Minutes until a fault was found',
    value: () => `a detail ${Math.round(QUESTIONS[0].late)}, a shared choice ${Math.round(QUESTIONS[1].late)}, the direction ${Math.round(QUESTIONS[2].late)}`,
    why: () => `A fault in one piece shows at that piece's own check. A fault that pieces share shows when a later piece or a reviewer meets it. A wrong direction shows when the human next looks. For the last two the minutes are lost, since other work was built in the meantime; a detail costs the mending alone.` },
  { number: 'Share of the tokens per model', value: () => `Opus ${pct(GUESS.SHARE.opus)}, Fable ${pct(GUESS.SHARE.fable)}, Sonnet ${pct(GUESS.SHARE.sonnet)}`,
    why: () => `The skill names a model per role: Opus where a session judges, Sonnet for mechanical work (implementer, test writer, helper); Fable ran a part of the main sessions. They give ${modelPrice().toFixed(3)} USD per million tokens.` },
  { number: 'Price of a million tokens, per model',
    value: () => `Opus ${MODEL_PRICE.opus.toFixed(3)}, Fable ${MODEL_PRICE.fable.toFixed(3)}, Sonnet ${MODEL_PRICE.sonnet.toFixed(3)} USD`,
    why: () => `Anthropic's list price (https://platform.claude.com/docs/en/about-claude/pricing) of Opus 5.5, Fable 5.2 and Sonnet 5.5, read 2026-12-22, for the tokens the jobs ran on each: over all 94.9% are history read from the cache at the lowest price, 4.1% are written to the cache, 1.1% are output. So a million tokens of a session cost a small part of what a million output tokens cost. Fable's is higher since it ran main sessions, which write more.` },
];

const GUESS_ROWS = [
  { number: 'A switch of context of the human', value: (o) => `${plain(o.switch)} minute${o.switch === 1 ? '' : 's'}`,
    why: () => 'A switch has two parts: getting into the job, which is reading what the session wrote while you were away and recalling where the job stands, and getting back into the work you left. The author puts his own at 5 to 10 minutes in one place and at about 20 in his notes. The script takes the middle of the lower one, so that the table leans less on this value; at 40 to 100 USD an hour the three answers below are the same with 20. `--switch` sets yours in parts 1 and 3; part 2 does not take it. An answer you give while you are there costs no switch, and one that interrupts you costs a whole one.' },
  { number: `An hour of the human's waiting`, value: () => 'a quarter of the pay',
    why: () => `While a build runs the human does other work, at a loss. Part 3 counts it; the bill of part 2 leaves your waiting out.` },
  { number: 'What a compaction keeps of a session\'s content', value: () => `${pct(GUESS.KEEP)} in the chat, ${pct(F_PLAN)} with this skill's plan files, ${pct(COLUMNS.heavy.set.f.at[1])} with the heavy skill's`,
    why: () => `${pct(GUESS.KEEP)} is the author's assumption on the content of a session. The next summary is written from the last one, so in the chat the loss adds up: ${pct(GUESS.KEEP ** 4)} is left after 4 compactions and ${pct(GUESS.KEEP ** 20)} after 20. What is published for real sessions is another share: of the constraints the users gave before a compaction, 81% were kept (arXiv 2610.31778, section 4.2). With the plan and the spec kept up during the work, the session after a compaction reads them again. The two values with plan files are set so that "Right at a check-in" comes out at the author's own figures for a job of 5M tokens of work with you there: 98% with this skill, 99% with the heavy skill. One event of a loss in the logs, marked there as not sure, would give ${pct(F_LOGS)}. None of the jobs counted here ran without plan files.` },
];

// The third table of `--numbers`: what calc-core.mjs exports of the ledger behind part 2, a row per cell, with the line it is taken from.
const LEDGER_JOBS = Object.entries(R_JOBS).map(([id, job]) => ({ id, name: `${job.work}M ${job.there ? 'there' : 'away'}` }));
const RFIG_NAMES = { usd: 'tokens, USD', clock: 'the job, minutes', his: 'your time, minutes' };
const LEDGER_NOTE = `Part 2 of the result is one ledger of a job's terms with the rule of your check-ins: you look about once in ${PICKS.interval} minutes of the sessions' work, and with you away your return is the check-in. The ledger is counted at four jobs of work (${LEDGER_JOBS.map((j) => j.name).join(', ')}), and a job of another size from ${RANGE[0]}M to ${RANGE[1]}M is worked out from them. A design's switch moves the terms that design owns, and no skill is the ledger with the five off: one session does the whole job.`;
const LEDGER_NAMES = 'A `set` cell stands in place of a figure of the state and an `add` cell is added to it: `usd` the USD of the tokens, `clockOff` the minutes of the job without its waits for you, `waits` those waits, `his` your minutes, `f` the share of what a session needs that a compaction cannot take, `shared` your acts that fall on the switch of a check-in, `sessions` the sessions the job is cut into. A cell that is once a job does not grow with the job.';

function ledgerRows() {
  const rows = [];
  for (const [i, design] of DESIGNS.entries()) {
    const figures = RFIG[i + 1]; // the four designs an earlier count measured; none for design 5
    if (!figures) continue;
    for (const [field, name] of Object.entries(RFIG_NAMES)) rows.push([`Design ${i + 1} off alone (${design.name}): ${name}`, ...LEDGER_JOBS.map((j) => num2(figures[field][j.id])), 'calc-table.md:22-60']);
  }
  for (const id of SETUP_IDS) {
    for (const part of ['add', 'set']) {
      for (const [name, cells] of Object.entries(COLUMNS[id][part] ?? {})) {
        const shown = name === 'f' ? num4 : num2; // the share right at a check-in turns on the third and fourth decimal of f
        for (const c of [cells].flat()) rows.push([`${SETUP_NAMES[id]}: ${part} ${name}${c.fixed ? ', once a job' : ''}`, ...c.at.map(shown), `${c.src} (${c.kind})`]);
      }
    }
    for (const [name, c] of Object.entries(COLUMNS[id].claims ?? {})) if (c.at) rows.push([`${SETUP_NAMES[id]}: ${name}`, ...c.at.map(num2), `${c.src} (${c.kind})`]);
  }
  return rows;
}

// What a column holds beside its cells. The words for what it claims of its work are calc-design's for those names.
const CLAIMS = { file: 'the work stands in a file', readAgain: 'a session reads that file again after a compaction', cut: 'the job is cut into more than one session' };
function columnNotes() {
  return SETUP_IDS.flatMap((id) => {
    const column = COLUMNS[id], notes = [];
    if (column.values === null) notes.push('its values wait');
    if (column.reference) notes.push(`after ${column.reference}, heavy on the ${column.heavyOn}`);
    if (column.out?.length) notes.push(`terms taken out of your minutes: ${column.out.join(', ')}`);
    const claimed = Object.entries(column.claims ?? {}).filter(([, v]) => v === true).map(([name]) => CLAIMS[name] ?? name);
    if (claimed.length) notes.push(claimed.join(', '));
    return notes.length ? [`- **${SETUP_NAMES[id]}:** ${notes.join('; ')}.`] : [];
  });
}

const PAYS = [30, 40, 50, 60, 70, 80, 90, 100];

// ---------------------------------------------------------------------------
// Printing
// ---------------------------------------------------------------------------

function withCommas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

function tok(x) {
  if (x === Infinity) return 'no end';
  if (x === 0) return '0';
  if (x < 10) return `${x.toFixed(1)}M`;
  if (x < 1000) return `${Math.round(x)}M`;
  if (x < 10000) return `${(x / 1000).toFixed(1)}B`;
  return `${Math.round(x / 1000)}B`;
}

function usd(x) {
  if (x === Infinity) return 'no end';
  if (x < 10) return x.toFixed(1);
  if (x < 100) return String(Math.round(x));
  if (x < 10000) return withCommas(Math.round(x));
  if (x < 1000000) return `${Math.round(x / 1000)}k`;
  return `${(x / 1000000).toFixed(2)}M`;
}

function ratio(r) { return Number.isFinite(r) ? `x${r.toFixed(2)}` : '-'; }

// Up to two decimals, no trailing zero: 0.1, 7.5, 0.19, 4.
function num2(x) { return String(+x.toFixed(2)); }
function num4(x) { return String(+x.toFixed(4)); }
// A number the user typed, as it came: 40, 45.5.
function plain(x) { return Number.isInteger(x) ? String(x) : String(+x.toPrecision(6)); }

// GitHub shows a code block of a page 97 characters wide: no line of a text result is longer than this.
const MAX_LINE = 96;

// Lines of cells, indented by three and joined with three spaces, or with fewer when a line would pass MAX_LINE;
// `align` is 'l' or 'r' per column.
function grid(rows, align) {
  const widths = [];
  for (const row of rows) row.forEach((c, i) => { widths[i] = Math.max(widths[i] || 0, c.length); });
  let gap = 3;
  const total = (g) => 3 + widths.reduce((a, b) => a + b, 0) + g * (widths.length - 1);
  while (gap > 1 && total(gap) > MAX_LINE) gap--;
  return rows.map((row) => '   ' + row.map((c, i) => (align[i] === 'r' ? c.padStart(widths[i]) : c.padEnd(widths[i]))).join(' '.repeat(gap)).trimEnd());
}

const ANSWER_WORDS = { guess: 'guess', 'ask-present': 'ask when you are there', 'ask-interrupt': 'ask, also by an interruption' };

// Part 2 prints a row of `bills` as it comes: USD with its cents, the job in hours, your time in minutes, the share in percent.
const money = (x) => withCommas(x.toFixed(2));
const PART2_ROWS = [
  ['Tokens, USD', (s) => money(s.tokensUsd)],
  ['The job takes', (s) => `${(s.time / 60).toFixed(1)} h`],
  ['Your time', (s) => `${Math.round(s.humanLoad)} min`],
  ['Your time, USD', (s) => money(s.humanUsd)],
  ['The bill, USD', (s) => money(s.bill)],
  ['Right at a check-in', (s) => `${(s.rightAtCheckin * 100).toFixed(2)}%`],
];
const NO_FIGURE = { open: 'values wait', outside: 'outside', refused: 'refused' };

// A text cut at its spaces into lines of MAX_LINE at most, each indented by three.
function wrapped(text) {
  const lines = [];
  for (const word of text.split(' ')) {
    if (lines.length && lines[lines.length - 1].length + 1 + word.length <= MAX_LINE) lines[lines.length - 1] += ` ${word}`;
    else lines.push(`   ${word}`);
  }
  return lines;
}

const designsOff = (off) => Object.fromEntries(off.map((id) => [id, false]));
const designNumber = (id) => DESIGN_IDS.indexOf(id) + 1;
const offWords = (off) => wrapped(`This skill with off: ${off.map((id) => `design ${designNumber(id)} (${DESIGNS[designNumber(id) - 1].name})`).join(', ')}.`);

// A difference with its sign; one that prints as 0 has no minus.
function signed(x, digits) {
  const t = Math.abs(x).toFixed(digits);
  return (x < 0 && Number(t) !== 0 ? '-' : '+') + t;
}
const signedNum = (x) => (x > 0 ? '+' : '') + num2(x);

// What one design off costs this skill: the row with that design off less the row with the five on. Under it the design's own terms, as
// `termOf` gives them, before the rule of your check-ins.
function designLines({ work, there, pay }, id) {
  const k = designNumber(id);
  const on = bill({ work, there, pay }), without = bill({ work, there, pay, designs: designsOff([id]) });
  if (without.state !== 'ok') return wrapped(`Design ${k} off: ${without.why}`);
  const { change, own, gap } = termOf({ work, there, design: id });
  const terms = (t) => `${signedNum(t.tokensUsd)} USD, job ${signedNum(t.time)} min, yours ${signedNum(t.humanLoad)} min`;
  const gaps = gap ? [['tokensUsd', (x) => `${signedNum(x)} USD`], ['time', (x) => `job ${signedNum(x)} min`], ['humanLoad', (x) => `yours ${signedNum(x)} min`]]
    .filter(([field]) => gap[field] !== null).map(([field, words]) => words(gap[field])) : [];
  return [
    `   Design ${k} off: tokens ${withCommas(signed(without.tokensUsd - on.tokensUsd, 2))} USD, job ${signed((without.time - on.time) / 60, 1)} h, your time ${signed(without.humanLoad - on.humanLoad, 0)} min, bill ${withCommas(signed(without.bill - on.bill, 2))} USD`,
    '      own terms, before your check-ins act:',
    `      change ${terms(change)}`,
    `      own ${own ? terms(own) : 'none: no earlier count of this design at this job'}`,
    `      gap ${gaps.length ? gaps.join(', ') : 'none'}`,
  ];
}

// Part 2: the four setups of one job by `bills`, then a part per design switched off.
function setupsPart({ work, there, pay, setups }, off) {
  const L = [`2. A job of ${plain(work)}M tokens of work, with you ${there ? 'there' : 'away'}, under four setups`];
  const outside = SETUP_IDS.map((id) => setups[id]).find((s) => s.state === 'outside');
  if (outside) return [...L, ...wrapped(outside.why)];
  if (off.length) L.push(...offWords(off));
  L.push(...grid([
    ['', ...SETUP_IDS.map((id) => SETUP_NAMES[id])],
    ...PART2_ROWS.map(([label, print]) => [label, ...SETUP_IDS.map((id) => (setups[id].state === 'ok' ? print(setups[id]) : NO_FIGURE[setups[id].state]))]),
  ], ['l', 'r', 'r', 'r', 'r']));
  for (const id of SETUP_IDS) if (setups[id].state === 'refused') L.push(...wrapped(`${SETUP_NAMES[id]}: ${setups[id].why}`));
  for (const id of off) L.push(...designLines({ work, there, pay }, id));
  L.push('   The USD here stand at the ledger\'s own prices; --price and --switch move parts 1 and 3.');
  return L;
}

function resultText(r, off) {
  const L = [];
  L.push(`The equation in USD: your pay ${plain(r.pay)} USD an hour, a token ${r.price.toFixed(3)} USD per million.`);
  L.push('');
  L.push('1. Your time in tokens');
  L.push(`   An hour of you costs what ${tok(r.hour.tokens)} tokens cost: ${r.hour.sessions.toFixed(1)} agent sessions.`);
  L.push('');
  L.push(...setupsPart(r, off));
  L.push('');
  L.push('3. When a question to you pays');
  L.push(`   Your answer costs ${r.answer.present.toFixed(2)} USD when you are there (${tok(r.answer.presentTokens)} tokens),`);
  L.push(`   and ${r.answer.interrupt.toFixed(2)} USD when it interrupts you (${tok(r.answer.interruptTokens)} tokens).`);
  L.push(...grid([
    ['', 'A guess risks', 'So'],
    ...r.questions.map((q, i) => [`${QUESTIONS[i].label} (${QUESTIONS[i].kind})`, `${q.risk.toFixed(2)} USD (${tok(q.riskTokens)} tokens)`, ANSWER_WORDS[q.answer]]),
  ], ['l', 'l', 'l']));
  L.push('');
  L.push('How a number was picked: CALCULATION.md, or node calculate.mjs --numbers');
  return L.join('\n') + '\n';
}

// --by: a row per pay at one job, or per size of job at one pay; `setups` is the row of `bills` behind it.
function byRows({ by, work, there, pay, off, price }) {
  const setupsAt = (job) => bills({ ...job, there, designs: designsOff(off) }).setups;
  return by === 'pay'
    ? PAYS.map((p) => ({ pay: p, hourTokens: hourOf(p, price).tokens, setups: setupsAt({ work, pay: p }) }))
    : ONE_SESSION_SIZES.map((w) => ({ work: w, setups: setupsAt({ work: w, pay }) }));
}

// The bills alone, as --json prints a row: null for a column with no figure.
const billsOf = (setups) => Object.fromEntries(SETUP_IDS.map((id) => [id, setups[id].bill]));

// The lines under a table of --by: why a column has no figure at a job, each reason once.
function whyLines(rows) {
  const why = new Set(rows.flatMap((row) => SETUP_IDS.map((id) => row.setups[id])).filter((s) => s.state === 'outside' || s.state === 'refused').map((s) => s.why));
  return [...why].flatMap(wrapped);
}

function byPayText(rows, { work, there, off }) {
  const L = [`The bill in USD, ${plain(work)}M tokens of work, with you ${there ? 'there' : 'away'}, by your pay, and against this skill's`];
  if (off.length) L.push(...offWords(off));
  const bar = (s, skill) => (s.state !== 'ok' ? NO_FIGURE[s.state] : skill.state === 'ok' ? `${money(s.bill)} ${ratio(s.bill / skill.bill)}` : money(s.bill));
  L.push(...grid([
    ['Pay, USD/h', ...SETUP_IDS.map((id) => SETUP_NAMES[id]), 'An hour of you'],
    ...rows.map((row) => [plain(row.pay), ...SETUP_IDS.map((id) => bar(row.setups[id], row.setups.skill)), `${tok(row.hourTokens)} tokens`]),
  ], ['r', 'r', 'r', 'r', 'r', 'r']));
  L.push(...whyLines(rows));
  return L.join('\n') + '\n';
}

function byWorkText(rows, { pay, there, off }) {
  const L = [`The bill in USD at your pay ${plain(pay)} USD an hour, by the size of the job, with you ${there ? 'there' : 'away'}`];
  if (off.length) L.push(...offWords(off));
  L.push(...grid([
    ['Tokens of work', ...SETUP_IDS.map((id) => SETUP_NAMES[id])],
    ...rows.map((row) => [`${plain(row.work)}M`, ...SETUP_IDS.map((id) => (row.setups[id].state === 'ok' ? money(row.setups[id].bill) : NO_FIGURE[row.setups[id].state]))]),
  ], ['r', 'r', 'r', 'r', 'r']));
  L.push(...whyLines(rows));
  return L.join('\n') + '\n';
}

// `--numbers`: the three tables, from the data, with the values the script computes with.
function numbersText(opts) {
  const cell = (x) => (typeof x === 'function' ? x() : x);
  const L = [NUMBERS_INTRO, ''];
  if (opts.priceGiven) {
    L.push(`The price in use is ${opts.price.toFixed(3)} USD per million tokens (--price), in place of the ${modelPrice().toFixed(3)} of the model mix below.`, '');
  }
  L.push('**What the work is made of**', '', '| Number | Value | Why it has this size |', '|---|---|---|');
  for (const row of MEASURED_ROWS) L.push(`| ${cell(row.number)} | ${row.value()} | ${row.why()} |`);
  L.push('', '**Guesses**', '', '| Number | Value | Why this value |', '|---|---|---|');
  for (const row of GUESS_ROWS) L.push(`| ${cell(row.number)} | ${row.value(opts)} | ${row.why()} |`);
  L.push('', '**The ledger**', '', LEDGER_NOTE, '');
  L.push('The ledger\'s own cells stand in shared.md, and the column From names the line a figure is taken from in calc-table.md, columns.md or SPEC-16.md. Those four files are the author\'s working notes and are not in this repository. Below is what calc-core.mjs exports: what an earlier count measured that one design switched off adds (under 0: takes off), and what each column beside no skill and this skill holds.', '');
  L.push(`| Cell | ${LEDGER_JOBS.map((j) => j.name).join(' | ')} | From |`, '|---|---|---|---|---|---|');
  for (const row of ledgerRows()) L.push(`| ${row.join(' | ')} |`);
  const notes = columnNotes();
  if (notes.length) L.push('', ...notes);
  if (SETUP_IDS.some((id) => COLUMNS[id].set || COLUMNS[id].add)) L.push('', LEDGER_NAMES);
  return L.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// The command line
// ---------------------------------------------------------------------------

class Usage extends Error {}

const USAGE = `Usage: node calculate.mjs [options]

What a job costs you under four setups, what an hour of you is worth in tokens,
and which questions to you pay. With no option it asks your pay.

  --pay <n>         your pay, USD an hour, above 0 (no prompt)
  --work <n>        the job's work in million tokens, above 0 [5]; figures from 0.2 to 50
  --away            you are away while the job runs; without it you are there
  --off <designs>   this skill with designs off, by number or name, with commas; may repeat
                    designs: ${DESIGN_IDS.map((id, i) => `${i + 1} ${id}`).join(', ')}
  --price <n>       USD per million tokens, above 0, in place of the model mix (parts 1, 3)
  --switch <n>      minutes lost to one switch of context of yours, 0 to 120 [7.5] (parts 1, 3)
  --by pay|work     the bill for pays 30 to 100, or for jobs of 0.2M to 50M
  --json            the result as JSON (pay 40 when --pay is not given)
  --numbers         how a number was picked, as Markdown tables
  --check <file>    exit 0 when the regions of the file are what this prints
  --update <file>   rewrite those regions from this output
  --help            this text

A region of a file: <!-- calculate: ARGS --> ... <!-- /calculate -->
`;

const NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
function parseNumber(text) {
  const t = String(text).trim();
  if (!NUMBER_RE.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const WITH_VALUE = new Set(['--pay', '--work', '--off', '--price', '--switch', '--by', '--check', '--update']);
const WITHOUT_VALUE = new Set(['--away', '--json', '--numbers', '--help']);
// Flags of an earlier count of the four setups: the call ends with one line that says what takes their place.
const GONE = {
  '--size': '--size is gone: --work <n> gives the job in million tokens of work',
  '--set': '--set is gone: the four setups come from one ledger; --off <designs> switches designs of this skill off',
};

function parseArgs(argv) {
  const opts = {
    pay: undefined, work: 5, there: true, off: [], price: modelPrice(), priceGiven: false, switch: GUESS.SWITCH, by: null, json: false, numbers: false,
    check: null, update: null, help: false, given: new Set(),
  };
  for (let i = 0; i < argv.length; i++) {
    let flag = argv[i];
    let value;
    const name = flag.split('=')[0];
    if (Object.hasOwn(GONE, name)) throw new Usage(GONE[name]);
    const eq = flag.startsWith('--') ? flag.indexOf('=') : -1;
    if (eq > 0 && WITH_VALUE.has(flag.slice(0, eq))) { value = flag.slice(eq + 1); flag = flag.slice(0, eq); }
    if (WITHOUT_VALUE.has(flag) && value === undefined) {
      opts.given.add(flag);
      if (flag === '--away') opts.there = false;
      else if (flag === '--json') opts.json = true;
      else if (flag === '--numbers') opts.numbers = true;
      else opts.help = true;
      continue;
    }
    if (!WITH_VALUE.has(flag)) {
      throw new Usage(flag.startsWith('-') ? `unknown flag ${flag}` : `unexpected argument ${flag}`);
    }
    if (value === undefined) {
      if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Usage(`${flag} needs a value`);
      value = argv[++i];
    }
    opts.given.add(flag);
    if (flag === '--pay') {
      const n = parseNumber(value);
      if (n === null || n <= 0) throw new Usage(`--pay needs a number above 0, not "${value}"`);
      opts.pay = n;
    } else if (flag === '--work') {
      const n = parseNumber(value);
      if (n === null || n <= 0) throw new Usage(`--work needs a number of million tokens above 0, not "${value}"`);
      opts.work = n;
    } else if (flag === '--off') {
      for (const word of value.split(',').map((w) => w.trim())) {
        const id = /^[1-5]$/.test(word) ? DESIGN_IDS[Number(word) - 1] : word;
        if (!DESIGN_IDS.includes(id)) throw new Usage(`--off takes designs by number, 1 to 5, or by name (${DESIGN_IDS.join(', ')}), not "${word}"`);
        if (!opts.off.includes(id)) opts.off.push(id);
      }
      opts.off.sort((a, b) => designNumber(a) - designNumber(b));
    } else if (flag === '--price') {
      const n = parseNumber(value);
      if (n === null || n <= 0) throw new Usage(`--price needs a number above 0, not "${value}"`);
      opts.price = n;
      opts.priceGiven = true;
    } else if (flag === '--switch') {
      const n = parseNumber(value);
      if (n === null || n < 0 || n > 120) throw new Usage(`--switch needs a number from 0 to 120, not "${value}"`);
      opts.switch = n;
    } else if (flag === '--by') {
      if (value !== 'pay' && value !== 'work') throw new Usage(`--by is pay or work, not "${value}"`);
      opts.by = value;
    } else if (flag === '--check') {
      opts.check = value;
    } else if (flag === '--update') {
      opts.update = value;
    }
  }
  const g = opts.given;
  const others = (allowed) => [...g].filter((f) => !allowed.includes(f));
  if (g.has('--check') && g.has('--update')) throw new Usage('--check and --update do not go together');
  if (g.has('--check') || g.has('--update')) {
    const flag = g.has('--check') ? '--check' : '--update';
    const extra = others([flag, '--help']);
    if (extra.length) throw new Usage(`${flag} goes with no other flag, not ${extra[0]}`);
  }
  if (g.has('--by')) {
    const extra = others(['--by', '--pay', '--work', '--away', '--off', '--price', '--switch', '--json', '--help']);
    if (extra.length) throw new Usage(`--by goes with --pay, --work, --away, --off, --price, --switch and --json, not ${extra[0]}`);
  }
  if (g.has('--numbers')) {
    const extra = others(['--numbers', '--pay', '--price', '--switch', '--help']);
    if (extra.length) throw new Usage(`--numbers goes with --pay, --price and --switch, not ${extra[0]}`);
  }
  return opts;
}

// The result of one job, with the keys --json prints: the pay trade by `hourOf` and `questionsOf`, the four setups by `bills`.
function jobResult({ work, there, off, price, switch: switchMinutes }, pay) {
  const { answer, questions } = questionsOf(pay, price, switchMinutes);
  const { setups } = bills({ work, there, pay, designs: designsOff(off) });
  return { pay, price, switch: switchMinutes, work, there, hour: hourOf(pay, price), setups, answer, questions };
}

// What `node calculate.mjs <args>` prints, with no prompt; `pay` is the pay the prompt got, if it ran.
function render(opts, pay) {
  if (opts.help) return USAGE;
  if (opts.numbers) return numbersText(opts);
  const p = pay ?? opts.pay ?? 40;
  if (opts.by) {
    const rows = byRows({ ...opts, pay: p });
    if (opts.json) {
      const printed = rows.map(({ setups, ...row }) => ({ ...row, bills: billsOf(setups) }));
      return JSON.stringify({ by: opts.by, price: opts.price, switch: opts.switch, rows: printed }, null, 2) + '\n';
    }
    return opts.by === 'pay' ? byPayText(rows, opts) : byWorkText(rows, { ...opts, pay: p });
  }
  const r = jobResult(opts, p);
  return opts.json ? JSON.stringify(r, null, 2) + '\n' : resultText(r, opts.off);
}

// Whether the call asks for the pay: no flag gives it or makes 40 the pay.
function needsPrompt(opts) {
  return !opts.help && !opts.numbers && !opts.by && !opts.json && opts.pay === undefined;
}

async function askPay() {
  const rl = createInterface({ input: process.stdin });
  const lines = rl[Symbol.asyncIterator]();
  try {
    for (let wrong = 0; ;) {
      process.stdout.write('Your pay, USD an hour [40]: ');
      const { value, done } = await lines.next();
      const text = done ? '' : String(value).trim();
      if (text === '') return 40;
      const n = parseNumber(text);
      if (n !== null && n > 0) return n;
      process.stdout.write('A number above 0, please.\n');
      if (++wrong === 3) throw new Usage('no pay above 0 in three tries');
    }
  } finally {
    rl.close();
  }
}

// ---------------------------------------------------------------------------
// --check and --update: the regions of a file
// ---------------------------------------------------------------------------

const OPEN_RE = /^\s*<!--\s*calculate:(.*?)-->\s*$/;
const CLOSE_RE = /^\s*<!--\s*\/calculate\s*-->\s*$/;

function regionsOf(lines) {
  const regions = [];
  for (let i = 0; i < lines.length; i++) {
    const m = OPEN_RE.exec(lines[i]);
    if (!m) continue;
    let j = i + 1;
    while (j < lines.length && !CLOSE_RE.test(lines[j])) {
      if (OPEN_RE.test(lines[j])) throw new Usage(`line ${j + 1}: a region opens inside the region of line ${i + 1}`);
      j++;
    }
    if (j >= lines.length) throw new Usage(`line ${i + 1}: the region has no <!-- /calculate --> line`);
    regions.push({ open: i, close: j, args: m[1].trim() });
    i = j;
  }
  return regions;
}

// The lines a region holds for its args: the output, in a ``` fence unless it is `--numbers`.
function regionBody(region) {
  let opts;
  try { opts = parseArgs(region.args.split(/\s+/).filter(Boolean)); } catch (e) {
    throw e instanceof Usage ? new Usage(`line ${region.open + 1}: ${e.message}`) : e;
  }
  if (opts.check || opts.update) throw new Usage(`line ${region.open + 1}: the args of a region hold no --check and no --update`);
  if (needsPrompt(opts)) throw new Usage(`line ${region.open + 1}: the args of a region need --pay, --by, --numbers or --json`);
  const out = render(opts).replace(/\n$/, '').split('\n');
  return opts.numbers ? out : ['```', ...out, '```'];
}

function readRegions(file) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { throw new Usage(`cannot read ${file}: ${e.code || e.message}`); }
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  let regions;
  try { regions = regionsOf(lines); } catch (e) { if (e instanceof Usage) throw new Usage(`${file}: ${e.message}`); throw e; }
  return { file, text, eol, lines, regions };
}

function withFile(file, fn) {
  try { return fn(); } catch (e) { if (e instanceof Usage) throw new Usage(`${file}: ${e.message}`); throw e; }
}

function checkFile(file) {
  const f = readRegions(file);
  if (!f.regions.length) { process.stderr.write(`calculate.mjs: ${file} has no <!-- calculate: ... --> region\n`); return 1; }
  for (const region of f.regions) {
    const want = withFile(file, () => regionBody(region));
    const have = f.lines.slice(region.open + 1, region.close);
    if (want.length !== have.length || want.some((l, i) => l !== have[i])) {
      process.stderr.write(`calculate.mjs: ${file}:${region.open + 1}: the region "${region.args}" is not what node calculate.mjs ${region.args} prints; node calculate.mjs --update ${file} rewrites it\n`);
      return 1;
    }
  }
  return 0;
}

function updateFile(file) {
  const f = readRegions(file);
  if (!f.regions.length) { process.stderr.write(`calculate.mjs: ${file} has no <!-- calculate: ... --> region\n`); return 1; }
  const bodies = f.regions.map((region) => withFile(file, () => regionBody(region)));
  const out = [];
  let at = 0;
  f.regions.forEach((region, i) => {
    out.push(...f.lines.slice(at, region.open + 1), ...bodies[i]);
    at = region.close;
  });
  out.push(...f.lines.slice(at));
  const next = out.join(f.eol);
  if (next !== f.text) {
    try { writeFileSync(file, next); } catch (e) { throw new Usage(`cannot write ${file}: ${e.code || e.message}`); }
  }
  return 0;
}

// ---------------------------------------------------------------------------

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { process.stdout.write(USAGE); return 0; }
  if (opts.check !== null) return checkFile(opts.check);
  if (opts.update !== null) return updateFile(opts.update);
  const pay = needsPrompt(opts) ? await askPay() : undefined;
  if (pay !== undefined && !process.stdin.isTTY) process.stdout.write('\n'); // a terminal's Enter ends the prompt's line
  process.stdout.write(render(opts, pay));
  return 0;
}

process.stdout.on('error', (e) => { if (e.code !== 'EPIPE') throw e; });

main().then((code) => { process.exitCode = code; }, (e) => {
  if (e instanceof Usage) {
    process.stderr.write(`calculate.mjs: ${e.message}\n`);
    process.exitCode = 2;
  } else {
    throw e;
  }
});
