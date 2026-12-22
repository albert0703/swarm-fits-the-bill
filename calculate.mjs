#!/usr/bin/env node
// calculate.mjs: what a job costs you under four setups (no skill, a light skill,
// a heavy skill, this skill), what an hour of you is worth in tokens, and which
// questions to you pay. Run `node calculate.mjs`; `node calculate.mjs --help` lists the flags.
// One ES module, no dependency, no network. It reads a file only for --check and --update,
// and stdin only to ask the pay. Its numbers are the data below; `--numbers` prints them
// with how each was picked.

import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import {
  PLAIN_FULL, DATA, GUESS, MODEL_PRICE, QUESTIONS, FACTORS, SETUP_IDS, SETUP_NAMES, SETUPS,
  REDO_SIZE, REDONE, REVIEW_SIZE, RUN, WORK_TOKENS, WORTH, HISTORY_PRICE, compute, evaluate, hourOf, modelPrice, redoRate, resultOf,
} from './calc-core.mjs';

// The words beside the numbers: what `--numbers` prints. A row is its number, its value as printed, its reason.
// A reason says what the number is made of, or why it has its size.
const pct = (x) => `${+(x * 100).toFixed(1)}%`;
const rateParts = () => [['A', DATA.REDONE.A], ['B', DATA.REDONE.B], ['C', DATA.REDONE.C], ['a late D', DATA.REDONE.D], ['an early D', DATA.REDONE.EARLY_D]].map(([kind, m]) => `${kind} ${pct(m / WORK_TOKENS)}`).join(', ');
const mixPrice = Object.entries(GUESS.SHARE).reduce((n, [model, share]) => n + share * HISTORY_PRICE[model], 0);
const NUMBERS_INTRO = `A number stands here with its reason: what it is made of, or why it has its size. The counted values come from the logs of ${DATA.JOBS} jobs done with this skill on this repository (${DATA.AGENTS} agent sessions, ${withCommas(Math.round(DATA.JOB_TOKENS))}M tokens; "the jobs" below). The work done again was sorted by reading the logs. Read a value as an example of the size, not as a proof: a job of yours has its own.`;

const MEASURED_ROWS = [
  { number: 'Tokens of an agent session', value: () => `${num2(DATA.SESSION)}M`,
    why: () => `A session sends its history again on a reply. An agent makes about ${Math.round(DATA.REPLIES)} replies, and a reply sends about ${Math.round(DATA.SESSION * 1000 / DATA.REPLIES)}k tokens: what the agent has read and written so far. Its own writing is 1% of them.` },
  { number: 'Tokens run per token of content', value: () => RUN.toFixed(1),
    why: () => `Content is what a session takes in, counted once: the jobs' ${num2(DATA.CONTENT)}M. A token of content is sent again with the replies that follow it, so it is run about ${Math.round(RUN)} times.` },
  { number: 'Minutes of an agent session', value: () => `${DATA.SESSION_MIN}`,
    why: () => `About ${Math.round(DATA.REPLIES)} replies at ${Math.round(DATA.SESSION_MIN * 60 / DATA.REPLIES)} seconds a reply: the model's answer and the run of a tool.` },
  { number: 'Share of the tokens spent by agents', value: () => pct(DATA.AGENT_SHARE),
    why: () => `The rest is the main session: it writes the plan and the dispatches, reads what comes back, and sends its own history again on a reply. An agent session with its share of the main session is ${WORTH.toFixed(1)}M.` },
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
  { number: 'Redone work errs too', value: () => `x${num2(1 / (1 - redoRate(DATA.JOB_TOKENS, SETUPS.skill)))}`,
    why: () => `Work that is done again is work: it has its own reviews, its own sessions and its own faults, which are done again too. With a share r of the tokens done again, the first pass grows to 1 + r + r x r + ..., which is 1 / (1 - r): a job of 5M with a share of 10% comes to 5.56M, and not to 5.5M. In the jobs r is ${pct(redoRate(DATA.JOB_TOKENS, SETUPS.skill))}: ${rateParts()}. The reviews are not in it. With them (${num2(SETUPS.skill.reviews)} a piece, each ${num2(REVIEW_SIZE)} of a piece: x${num2(1 + SETUPS.skill.reviews * REVIEW_SIZE)}) a token of redone work comes to ${num2(REDONE)} tokens here.` },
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
    why: () => `Anthropic's list price (https://platform.claude.com/docs/en/about-claude/pricing) of Opus 5.5, Fable 5.2 and Sonnet 5.5, read 2026-12-22, for the tokens the jobs ran on each: over all 94.9% are history read from the cache at the lowest price, 4.1% are written to the cache, 1.1% are output. So a million tokens of a session cost a small part of what a million output tokens cost. Fable's is higher since it ran main sessions, which write more. Of the mix, ${mixPrice.toFixed(2)} USD per million is the history: a longer history adds tokens at that price alone, so twice the history is twice the tokens and not twice the dollars.` },
];

const GUESS_ROWS = [
  { number: 'A switch of context of the human', value: (o) => `${plain(o.switch)} minute${o.switch === 1 ? '' : 's'}`,
    why: () => 'A switch has two parts: getting into the job, which is reading what the session wrote while you were away and recalling where the job stands, and getting back into the work you left. The author puts his own at 5 to 10 minutes in one place and at about 20 in his notes. The script takes the middle of the lower one, so that the table leans less on this value; at 40 to 100 USD an hour the three answers below are the same with 20. `--switch` sets yours. An answer you give while you are there costs no switch, and one that interrupts you costs a whole one.' },
  { number: `An hour of the human's waiting`, value: () => 'a quarter of the pay',
    why: () => `While a build runs the human does other work, at a loss.` },
  { number: 'What a compaction writes', value: () => `${GUESS.SUMMARY}k tokens`,
    why: () => `The summary, from a reply that reads the whole history once more. The logs do not list that reply, so it is added here, for each setup alike: ${num2(DATA.FULL + GUESS.SUMMARY)}k tokens a compaction for this skill, ${num2(PLAIN_FULL + GUESS.SUMMARY)}k with no skill.` },
  { number: 'What a plain compaction loses', value: () => `in ${pct(GUESS.DRIFT.SHARE)} of them, ${GUESS.DRIFT.SIZE}M tokens of work`,
    why: () => `A plain summary holds a short copy of the plan, the rules and the prompt, and a session acts on the copy. The jobs ran with this skill's compaction, so the logs hold no count of the plain one.` },
  { number: 'Wrong readings found late with no direction check', value: () => `${DATA.EVENTS.D}, in place of ${DATA.LATE_D}`,
    why: () => `Nothing is put to you before the work, so each of the ${DATA.EVENTS.D} is built on. The logs hold no large job without this skill. At 40 USD an hour the bill of "No skill" is under this skill's when that count is ${turnOfD()} or fewer. A late one is given the size counted here, where several sessions ran: a session of your own runs ${Math.round(OWN_SESSION)}M tokens before you read its result, and a late one costs ${Math.round(REDO_SIZE.D)}M.` },
  { number: 'How much more often a session errs over 300k', value: () => `x${num2(1 + DATA.OWN.AT[367].RISE)} for sessions that run to 367k, x${num2(1 + DATA.OWN.AT[967].RISE)} to 967k`,
    why: () => `Up to 300k the logs give the level and do not settle a rise: between 138k and 251k of context the tokens done again per token of work change by a factor of 1.37, with 0.79 to 2.42 as its 95% interval, so no rise fits and a doubling does too. The level is held flat there. Over 300k the logs give no rate. There the rise is the one of the README's table, a test score and no count of real work: its share of wrong answers against the one at 300k, on what a session writes over 300k alone. The work of "No skill" is then right to ${rightAt(367, 1)} at 367k and ${rightAt(967, 1)} at 967k, before what its compactions lose of what you asked for; with half the rise ${rightAt(367, 0.5)} and ${rightAt(967, 0.5)}, with twice ${rightAt(367, 2)} and ${rightAt(967, 2)}. So it says little about Claude Code as it comes, and it decides that the work of the longest sessions does not come out best.` },
  { number: 'What a compaction keeps of what you asked for', value: () => `${pct(GUESS.KEEP)} in the chat, ${pct(DATA.ASKED.IN_FILES / DATA.ASKED.POINTS)} in the plan files`,
    why: () => `The next summary is written from the last one, so in the chat the loss adds up: ${pct(GUESS.KEEP ** 4)} is left after 4 compactions and ${pct(GUESS.KEEP ** 20)} after 20. 81% is published for real sessions (arXiv 2610.31778, section 4.2). The plan files are read again as they are: ${DATA.ASKED.IN_FILES} of ${DATA.ASKED.POINTS} points that the author made in two of the jobs stood in them. None of the jobs counted here ran without plan files.` },
  { number: 'Your messages to a session of your own', value: () => '2, in one sitting',
    why: () => `A request, and a read of what came back. With 1 the bill of "No skill" at 40 USD an hour is ${billWith(1)} USD, with 3 it is ${billWith(3)}, against ${billWith(2)} with 2 and ${usd(compute({ pay: 40 }).setups.skill.bill)} for this skill.` },
];

// The figures in those reasons, computed.
const OWN_SESSION = DATA.OWN.AT[PLAIN_FULL].TOKENS / DATA.OWN.SESSIONS; // million tokens of a session a person typed in
function turnOfD() { let D = DATA.EVENTS.D; while (D > 0) { const { noskill, skill } = compute({ pay: 40, sets: { 'noskill.D': D } }).setups; if (noskill.bill < skill.bill) return D; D--; } return 0; }
function rightAt(full, strength) { const { accuracy, held } = compute({ full, sets: { 'noskill.errs': 1 + strength * DATA.OWN.AT[full].RISE } }).setups.noskill; return share(accuracy / held); }
function billWith(messages) { return usd(compute({ pay: 40, sets: { 'noskill.interactions': SETUPS.noskill.interactions * messages / 2, 'noskill.perSitting': messages } }).setups.noskill.bill); }

const SETUP_NOTE = `This skill's column is counted in the jobs. "No skill" is a person who does the same work in sessions of their own, one after another, in Claude Code as it comes. ${DATA.OWN.SESSIONS} sessions the author typed in (${num2(DATA.OWN.CONTENT)}M of content) give its sizes: they ran with a window of 300k, so their growth is replayed, reply by reply, to the ${PLAIN_FULL}k at which Claude Code compacts by itself (version 2.1.334, December 2026; Anthropic can change it). Its faults are what this skill's pieces with no review met, over all the pieces. A fault that only a review finds stays in the result there: the bill does not hold it, and the row "Right in the result" does. The light and the heavy skill are guesses by the same rule.`;

// A row of the setups' table: its number, how a setup's value is printed, the reason the guesses differ.
const jobsRow = (name) => `${name}, in ${DATA.AGENTS} agent sessions`;
const SETUP_ROWS = [
  { number: 'What it is', cell: null,
    words: ['Claude Code as it comes: your own sessions, one after another', 'Roles or commands in a prompt, a plan written once, no hook',
      'A pipeline of roles with two reviewers on a piece, a small piece too; its plan is put to the human as here', 'This repository'],
    why: '' },
  { number: 'Reviews per piece of work', cell: (s) => num2(s.reviews),
    why: `No review; a review role used on one piece in ten; two reviewers on a piece; here a review where a mistake multiplies, ${DATA.REVIEWS_N} for ${DATA.PIECES} pieces. ${DATA.CHECKED.work.N + DATA.CHECKED.fit.N} of them go by the piece; the ${DATA.CHECKED.plan.N + DATA.CHECKED.reading.N} of a plan or of the reading of you go by the step of a plan.` },
  { number: 'Text a session carries from its start', cell: (s) => `${num2(s.text)}k`,
    why: `The harness's own prompt, the skill's text and the task. A skill's text is sent again on a reply; 5k and 10k more are guesses. Sessions here that did not load the skill started no smaller.` },
  { number: 'Content read again', cell: (s) => pct(s.again),
    why: `What a fresh session reads that another had read, per token of the work's own content: first contexts, files, dispatches. Here ${pct(DATA.STARTS)} of the content are first contexts of agents and ${pct(DATA.REPEATS)} are reads of a part another session had read. A person's own sessions are fewer and longer; the two other skills divide as this one does.` },
  { number: 'Plan files, share of the content', cell: (s) => pct(s.plan),
    why: 'Written and read, per token of the work\'s own content. No plan file; a plan written once and kept in the history; the heavy skill is given this skill\'s value.' },
  { number: 'Tokens a reply sends', cell: (s) => `${num2(s.context)}k`,
    why: `The mean context of the sessions. The replay of the author's own sessions gives "No skill"; compacted at 266k, as they were, it gives ${DATA.OWN.AT[266].CONTEXT}k, and the logs hold ${DATA.OWN.CONTEXT}k.` },
  { number: 'Size at which a session compacts', cell: (s) => `${num2(s.full)}k`,
    why: 'What Claude Code does by itself, against the sessions of the jobs, which ran with a window of 300k and compacted near 266k.' },
  { number: 'Compactions per 1M of content', cell: (s) => num2(s.compactions),
    why: `Here ${DATA.COMPACTIONS} times in ${num2(DATA.CONTENT)}M, the main sessions with them. In the replay ${DATA.OWN.AT[PLAIN_FULL].COMPACTIONS} times in ${num2(DATA.OWN.CONTENT)}M: a session of a person goes on until it is full, and a piece cut to the limit compacts once or not at all.` },
  { number: 'Tokens done again per compaction', cell: (s) => `${+s.drift.toFixed(3)}M`,
    why: `Here ${num2(DATA.DRIFTED)}M over ${DATA.COMPACTIONS} compactions. The three others compact the plain way, by the guess above.` },
  { number: 'Sessions running at one time', cell: (s) => num2(s.atOnce),
    why: 'Agents run together when their pieces wait for no other piece. It is the mean over the time when at least one ran. A person\'s own sessions and a command per stage run one after another; the heavy skill is given this skill\'s value.' },
  { number: 'Share of the tokens on Sonnet', cell: (s) => pct(s.sonnet),
    why: 'The agent types for mechanical work run on Sonnet; without them the work runs on the model of the session.' },
  { number: jobsRow('A'), cell: (s) => num2(s.A),
    why: `Of this skill's ${DATA.EVENTS.A}, reviewers found ${DATA.REVIEWER_A} in ${DATA.REVIEWS_N} reviews; the other ${DATA.EVENTS.A - DATA.REVIEWER_A} came from the ${DATA.PIECES - DATA.REVIEWS_N} pieces with none. With no review the ${DATA.EVENTS.A - DATA.REVIEWER_A} are taken over all ${DATA.PIECES} pieces, and what a reviewer would have found stays in the result. With a review on each piece the ${DATA.REVIEWER_A} are taken over all of them.` },
  { number: jobsRow('B'), cell: (s) => num2(s.B),
    why: 'One session after another meets what the one before left, so its work fits: 0. Roles and stages hand work over more often, and a handover is where work stops fitting: 1.5 times, a guess.' },
  { number: jobsRow('C'), cell: (s) => num2(s.C),
    why: `Later work was built on a piece that no check had seen. This skill's ${DATA.EVENTS.C}, over all the pieces when none has a review; a quarter of them when each has two reviewers, a guess.` },
  { number: `D found late, in ${DATA.AGENTS} agent sessions`, cell: (s) => num2(s.D),
    why: `With no direction put to the human before the work, the ${DATA.EVENTS.D - DATA.LATE_D} that were caught early here are found late too: a guess. A plan shown once catches a wrong reading made before the work starts and misses one made at a later message: half of them, a guess. A reviewer checks the work against its task, and the wrong reading is in the task: reviews leave D as it is.` },
  { number: 'How often a session errs, by its context', cell: (s) => num2(s.errs),
    why: () => 'It multiplies A, C and the faults that stay in the result. Sessions that compact under 300k are given the level of the logs; the rise over it is the guess above.' },
  { number: `Messages that keep the work going, per agent session`, cell: (s) => num2(s.interactions),
    why: `A request and a read at the end of each session of your own (one of them takes in what ${num2(DATA.OWN.AT[PLAIN_FULL].TOKENS / DATA.OWN.SESSIONS / WORTH)} agent sessions do; a guess); a command per stage, a guess; the heavy skill as here, where the main session starts the next piece itself.` },
  { number: 'Messages on the agents, per agent session', cell: (s) => num2(s.steering),
    why: `Which agents may run, on which model, and when to report: ${DATA.STEERING} of the ${DATA.INTERACTIONS} messages here. With no agents there are none.` },
  { number: `Messages on the direction, per agent session`, cell: (s) => num2(s.questions),
    why: `What the human says on what to build: ${DATA.DIRECTING} of the ${DATA.INTERACTIONS} messages here. Without a direction check nobody asks, and the wrong reading is found late, under D.` },
  { number: 'Messages per sitting', cell: (s) => num2(s.perSitting),
    why: () => `A sitting is a run of messages with less than 20 minutes between two, and a switch of context is paid per sitting, not per message: here ${DATA.INTERACTIONS} messages in ${DATA.SITTINGS}. A session of your own runs for about ${Math.round(DATA.OWN.AT[PLAIN_FULL].TOKENS / DATA.OWN.SESSIONS / DATA.SESSION * DATA.SESSION_MIN)} minutes, so you come once to read its result and ask for the next: 2, a guess.` },
];

const PAYS = [30, 40, 50, 60, 70, 80, 90, 100];
const SIZES = [1, 10, 100, 1000, 10000, 100000, 1000000];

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

function minutes(m) { return m === Infinity ? 'no end' : m >= 120 ? `${Math.round(m / 60)} h` : `${Math.round(m)} min`; }
function ratio(r) { return Number.isFinite(r) ? `x${r.toFixed(2)}` : '-'; }
const share = (x) => `${Math.round(x * 100)}%`;

// Up to two decimals, no trailing zero: 0.1, 7.5, 0.19, 4.
function num2(x) { return String(+x.toFixed(2)); }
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

function resultText(r) {
  const L = [];
  L.push(`The equation in USD: your pay ${plain(r.pay)} USD an hour, a token ${r.price.toFixed(3)} USD per million.`);
  L.push('');
  L.push('1. Your time in tokens');
  L.push(`   An hour of you costs what ${tok(r.hour.tokens)} tokens cost: ${r.hour.sessions.toFixed(1)} agent sessions.`);
  L.push('');
  L.push(`2. A job of ${tok(r.size)} tokens of work, under four setups`);
  const cols = (f) => SETUP_IDS.map((id) => f(r.setups[id]));
  L.push(...grid([
    ['', ...SETUP_IDS.map((id) => SETUP_NAMES[id])],
    ['Work, tokens', ...cols((s) => tok(s.work))],
    ['Reviews, tokens', ...cols((s) => tok(s.reviews))],
    ['Redo (work done again), tokens', ...cols((s) => tok(s.redo))],
    ['Tokens, USD', ...cols((s) => usd(s.tokensUsd))],
    ['Your time', ...cols((s) => minutes(s.humanMinutes))],
    ['Your time, USD', ...cols((s) => usd(s.humanUsd))],
    ['The bill, USD', ...cols((s) => usd(s.bill))],
    ['Against this skill', ...cols((s) => ratio(s.ratio))],
    ['Right in the result', ...cols((s) => `${Math.round(s.accuracy * 100)}%`)],
    ['The job takes', ...cols((s) => minutes(s.time))],
  ], ['l', 'r', 'r', 'r', 'r']));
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

function byPayText(rows, size, price) {
  const L = [`The bill in USD for a job of ${tok(size)} tokens of work, by your pay, and against this skill's`];
  L.push(...grid([
    ['Pay, USD an hour', ...SETUP_IDS.map((id) => SETUP_NAMES[id]), 'An hour of you'],
    ...rows.map((row) => [plain(row.pay), ...SETUP_IDS.map((id) => `${usd(row.bills[id])} ${ratio(row.bills[id] / row.bills.skill)}`), `${tok(row.hourTokens)} tokens`]),
  ], ['r', 'r', 'r', 'r', 'r', 'r']));
  return L.join('\n') + '\n';
}

function bySizeText(rows, pay, price) {
  const L = [`The bill in USD at your pay ${plain(pay)} USD an hour, by the size of the job`];
  L.push(...grid([
    ['Tokens of work', ...SETUP_IDS.map((id) => SETUP_NAMES[id])],
    ...rows.map((row) => [tok(row.size), ...SETUP_IDS.map((id) => usd(row.bills[id]))]),
  ], ['r', 'r', 'r', 'r', 'r']));
  return L.join('\n') + '\n';
}

function byRows(by, opts) {
  if (by === 'pay') {
    return PAYS.map((pay) => {
      const s = evaluate(opts.size, pay, opts.price, opts.setups, opts.switch);
      return { pay, hourTokens: hourOf(pay, opts.price).tokens, bills: billsOf(s) };
    });
  }
  return SIZES.map((size) => ({ size, bills: billsOf(evaluate(size, opts.pay, opts.price, opts.setups, opts.switch)) }));
}

function billsOf(s) {
  return { noskill: s.noskill.bill, light: s.light.bill, heavy: s.heavy.bill, skill: s.skill.bill };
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
  L.push('', '**The four setups**', '', SETUP_NOTE, '');
  L.push(`| Number | ${SETUP_IDS.map((id) => SETUP_NAMES[id]).join(' | ')} |`, '|---|---|---|---|---|');
  for (const row of SETUP_ROWS) {
    const cells = row.cell ? SETUP_IDS.map((id) => row.cell(opts.setups[id])) : row.words;
    L.push(`| ${row.number} | ${cells.join(' | ')} |`);
  }
  L.push('', 'Why the guesses differ:', '');
  for (const row of SETUP_ROWS) if (row.why) L.push(`- **${row.number}:** ${cell(row.why)}`);
  return L.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// The command line
// ---------------------------------------------------------------------------

class Usage extends Error {}

const USAGE = `Usage: node calculate.mjs [options]

What a job costs you under four setups, what an hour of you is worth in tokens,
and which questions to you pay. With no option it asks your pay.

  --pay <n>                  your pay, USD an hour, above 0 (no prompt)
  --size <n>                 the job in tokens of work: 250M, 2.5B; 1M to 1000B [1B]
  --price <n>                USD per million tokens, above 0, in place of the model mix
  --switch <n>               minutes lost to one switch of context of yours, 0 to 120 [7.5]
  --set <setup>.<factor>=<n> change one value of a setup (0 or more); may repeat
                             setups: ${SETUP_IDS.join(', ')}
                             factors: ${FACTORS.join(', ')}
  --by pay|size              the bill for pays 30 to 100, or for sizes 1M to 1000B
  --json                     the result as JSON (pay 40 when --pay is not given)
  --numbers                  how a number was picked, as Markdown tables
  --check <file>             exit 0 when the regions of the file are what this prints
  --update <file>            rewrite those regions from this output
  --help                     this text

A region of a file: <!-- calculate: ARGS --> ... <!-- /calculate -->
`;

const NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
function parseNumber(text) {
  const t = String(text).trim();
  if (!NUMBER_RE.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const WITH_VALUE = new Set(['--pay', '--size', '--price', '--switch', '--set', '--by', '--check', '--update']);
const WITHOUT_VALUE = new Set(['--json', '--numbers', '--help']);

function parseArgs(argv) {
  const opts = {
    pay: undefined, size: 1000, price: modelPrice(), priceGiven: false, switch: GUESS.SWITCH, by: null, sets: {}, json: false, numbers: false,
    check: null, update: null, help: false, setups: Object.fromEntries(SETUP_IDS.map((id) => [id, { ...SETUPS[id] }])),
    given: new Set(),
  };
  for (let i = 0; i < argv.length; i++) {
    let flag = argv[i];
    let value;
    const eq = flag.startsWith('--') ? flag.indexOf('=') : -1;
    if (eq > 0 && WITH_VALUE.has(flag.slice(0, eq))) { value = flag.slice(eq + 1); flag = flag.slice(0, eq); }
    if (WITHOUT_VALUE.has(flag) && value === undefined) {
      opts.given.add(flag);
      if (flag === '--json') opts.json = true;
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
    } else if (flag === '--size') {
      const m = /^(\d+\.?\d*|\.\d+)([mb])$/i.exec(value.trim());
      const n = m ? Number(m[1]) * (m[2].toLowerCase() === 'b' ? 1000 : 1) : NaN;
      if (!m || !Number.isFinite(n)) throw new Usage(`--size needs a number with M or B, such as 250M or 2.5B, not "${value}"`);
      if (n < 1 || n > 1000000) throw new Usage(`--size is from 1M to 1000B, not "${value}"`);
      opts.size = n;
    } else if (flag === '--price') {
      const n = parseNumber(value);
      if (n === null || n <= 0) throw new Usage(`--price needs a number above 0, not "${value}"`);
      opts.price = n;
      opts.priceGiven = true;
    } else if (flag === '--switch') {
      const n = parseNumber(value);
      if (n === null || n < 0 || n > 120) throw new Usage(`--switch needs a number from 0 to 120, not "${value}"`);
      opts.switch = n;
    } else if (flag === '--set') {
      const m = /^([^.=]*)\.([^.=]*)=(.*)$/.exec(value);
      if (!m) throw new Usage(`--set needs <setup>.<factor>=<n>, not "${value}"`);
      const [, setup, factor, raw] = m;
      if (!SETUP_IDS.includes(setup)) throw new Usage(`--set: no setup "${setup}" (${SETUP_IDS.join(', ')})`);
      if (!FACTORS.includes(factor)) throw new Usage(`--set: no factor "${factor}" (${FACTORS.join(', ')})`);
      const n = parseNumber(raw);
      if (n === null || n < 0) throw new Usage(`--set ${setup}.${factor} needs a number of 0 or more, not "${raw}"`);
      opts.setups[setup][factor] = n;
      opts.sets[`${setup}.${factor}`] = n;
    } else if (flag === '--by') {
      if (value !== 'pay' && value !== 'size') throw new Usage(`--by is pay or size, not "${value}"`);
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
    const extra = others(['--by', '--pay', '--size', '--price', '--switch', '--set', '--json', '--help']);
    if (extra.length) throw new Usage(`--by goes with --pay, --size, --price, --switch, --set and --json, not ${extra[0]}`);
  }
  if (g.has('--numbers')) {
    const extra = others(['--numbers', '--pay', '--size', '--price', '--switch', '--set', '--help']);
    if (extra.length) throw new Usage(`--numbers goes with --pay, --size, --price, --switch and --set, not ${extra[0]}`);
  }
  return opts;
}

// What `node calculate.mjs <args>` prints, with no prompt; `pay` is the pay the prompt got, if it ran.
function render(opts, pay) {
  if (opts.help) return USAGE;
  if (opts.numbers) return numbersText(opts);
  const p = pay ?? opts.pay ?? 40;
  if (opts.by) {
    const rows = byRows(opts.by, { ...opts, pay: p });
    if (opts.json) {
      const head = opts.by === 'pay'
        ? { by: 'pay', size: opts.size, price: opts.price, switch: opts.switch }
        : { by: 'size', pay: p, price: opts.price, switch: opts.switch };
      return JSON.stringify({ ...head, rows }, null, 2) + '\n';
    }
    return opts.by === 'pay' ? byPayText(rows, opts.size, opts.price) : bySizeText(rows, p, opts.price);
  }
  const r = resultOf(opts.size, p, opts.price, opts.setups, opts.switch);
  return opts.json ? JSON.stringify(r, null, 2) + '\n' : resultText(r);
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
