// Made by site/build.mjs from calc-core.mjs, log-core.mjs, parts.mjs, replay-core.mjs, sample.mjs. Change those, not this file.
(() => {
'use strict';
const modules = {};
modules['calc-core.mjs'] = (() => {
// calc-core.mjs: the calculation behind calculate.mjs, with no import, so that a browser and Node run the same code.
// compute({ pay, size, price, switch, sets }) gives what `node calculate.mjs --json` prints;
// DESIGNS names the five designs of the README, each with the result line the README gives it.
// bill() and bills(), in the second part of the file, price a job per setup from the ledger of the five designs' terms.

// ---------------------------------------------------------------------------
// The data. Tokens are in millions unless a name says otherwise.
// "Tokens run" are tokens sent with their history, and written: what a bill counts.
// "Content" is what the sessions take in, counted once: how far their contexts grow.
// ---------------------------------------------------------------------------

// The table of the README: the share of answers a model gets right, by its context in thousand tokens.
const README_RIGHT = [[128, 0.91], [256, 0.66], [512, 0.43]];
const FLAT = 300; // thousand tokens. Under it the logs hold the level of a session's faults and settle no rise; over it they hold no level
// How much more often a session errs at a context than under FLAT: the wrong answers of the README's table, read between its points on
// a log scale, and past its last point held there. A benchmark, so a guess for real work.
function riseAt(context) {
  const wrong = (k) => {
    const i = k < README_RIGHT[1][0] ? 0 : 1, [a, x] = README_RIGHT[i], [b, y] = README_RIGHT[i + 1];
    return 1 - x - (y - x) * Math.log(k / a) / Math.log(b / a);
  };
  return context <= FLAT ? 0 : wrong(Math.min(context, README_RIGHT[2][0])) / wrong(FLAT) - 1;
}

// Counted in the logs of three jobs done with this skill (count-logs.mjs), and of the sessions their author typed in.
const DATA = {
  JOBS: 3, AGENTS: 212, JOB_TOKENS: 2456.05,    // the jobs: main sessions, agent sessions, million tokens run
  SESSIONS: 212, PIECES: 142, REVIEWS_N: 70,    // the agent sessions: pieces of work, reviews
  SESSION: 10.10, PIECE_TOKENS: 10.89, REVIEW_TOKENS: 8.51, // million tokens run of an agent session, of a piece, of a review
  SESSION_MIN: 20.4, AT_ONCE: 7.53, AGENT_SHARE: 0.872,
  REPLIES: 59.9, TEXT: 38, CONTEXT: 171,        // replies of an agent session; thousand tokens at its start; thousand tokens a reply sends
  CONTENT: 74.69,                               // million tokens of content
  STARTS: 0.112, REPEATS: 0.034, PROMPTS: 0.004, PLANS: 0.020, // shares of the content: first contexts, reads of what another session read, dispatches, plan files
  COMPACTIONS: 162, FULL: 261, BACK: 77,        // compactions; thousand tokens before one and after it, mean
  // Work done again in the jobs, sorted by reading their logs: events, and the million tokens redone, a token counted once. An event that
  // stands in two jobs' logs is one, and one that no session made (the computer stopped) is none.
  EVENTS: { A: 78, B: 9, C: 15, D: 16 },
  LATE_D: 6,                                    // of the D, those that agents had built on before they were found
  REVIEWER_A: 73,                               // of the A, those a reviewer found
  REDONE: { A: 552.62, B: 52.64, C: 348.42, D: 136.76, EARLY_D: 20.25 }, // D is the late ones
  STOPPED: 66.2,                                // million tokens that ran in vain or again since the computer stopped: in the work, in no redo
  // 12 agents drawn at random from the ones that did a piece: the details each settled by itself, those changed later because they were wrong,
  // and the choices it settled that another piece rests on.
  SAMPLE: { AGENTS: 12, DETAILS: 94, WRONG: 31, CHOICES: 16 },
  DRIFTS: 1, DRIFTED: 1.04,                     // redo after something a compaction had lost: events, million tokens
  // Compactions of the main sessions of three jobs, and the million tokens of content of the whole jobs (count-logs.mjs).
  MAIN: { COMPACTIONS: 72, CONTENT: 105.45 },
  ASKED: { POINTS: 90, IN_FILES: 71 },          // what the human asked for in two of them, and what the plan and spec files held of it when it was needed
  INTERACTIONS: 64, SITTINGS: 6, FOCUS: 186.6,  // the human's messages in the jobs, sittings, minutes
  DIRECTING: 53,                                // of those messages, the ones on what to build: 33 a direction, 16 a choice, 4 a detail
  STEERING: 4,                                  // and the ones on the agents: which may run, on which model, when to return
  // What the reviews checked: how many, their million tokens, and the A they found. work: a piece's product. fit: whether two pieces agree.
  // plan: a plan, before its pieces go out. reading: whether the human was read right. The last two go by the step of a plan, not by the piece.
  CHECKED: {
    work: { N: 57, TOKENS: 509.9, A: 58, C: 13 }, fit: { N: 5, TOKENS: 34.0, A: 4, C: 1 },
    plan: { N: 3, TOKENS: 22.3, A: 6, C: 0 }, reading: { N: 5, TOKENS: 29.4, A: 5, C: 0 },
  },
  // The sessions a person typed in, 10 replies or more. AT: the same sessions, reply by reply, compacted at another size (thousand tokens):
  // what a reply sends then, the compactions, the million tokens run, and riseAt() over what the sessions write. Compacted at 266k, as they were, the replay gives 82 compactions; the logs hold 80.
  OWN: {
    SESSIONS: 24, CONTENT: 17.46, STARTS: 0.063, CONTEXT: 183, COMPACTIONS: 80,
    AT: {
      266: { CONTEXT: 171, COMPACTIONS: 82, TOKENS: 509.3, RISE: 0 },
      367: { CONTEXT: 215, COMPACTIONS: 44, TOKENS: 638.9, RISE: 0.018 },
      967: { CONTEXT: 418, COMPACTIONS: 9, TOKENS: 1242.4, RISE: 0.233 },
    },
  },
};

// Guessed.
const GUESS = {
  SWITCH: 7.5,                                  // minutes lost to a switch of context of the human; --switch replaces it
  WAIT: 0.25,                                   // an hour of the human's waiting, as a share of the pay
  SHARE: { opus: 0.780, fable: 0.115, sonnet: 0.105 }, // share of the tokens per model, counted in the three jobs
  SUMMARY: 4,                                   // thousand tokens a compaction writes
  DRIFT: { SHARE: 0.45, SIZE: 0.275 },          // plain compactions after which something is done again, and the million tokens of it
  RISE: 1,                                      // the strength of the rise of faults over FLAT: 1 is the ratio of the README's table, 0 is no rise
  KEEP: 0.85,                                   // the share of what the human asked for that a compaction keeps in the chat; 0.81 is published (arXiv 2610.31778, section 4.2)
};

// USD per million tokens run at the jobs' mix, per model; and the part of it that is history read from the cache.
// The rest is new text and output: it follows the content and not the length of the history.
const MODEL_PRICE = { opus: 0.5735, fable: 1.8543, sonnet: 0.2755 };
const HISTORY_PRICE = { opus: 0.1909, fable: 0.1811, sonnet: 0.0952 };
// The list price of a million tokens written to the cache (kept 5 minutes), and of a million tokens of output.
const WRITE_PRICE = { opus: 5, fable: 10, sonnet: 2.5 };
const OUTPUT_PRICE = { opus: 20, fable: 40, sonnet: 10 };

// How often a guess proved wrong, by what rests on the answer, and what a wrong one costs: `bad` of `of`, `size` million tokens done again,
// `late` minutes until it was found, `built`: other work was built on it in the meantime, so those minutes are lost with it, `human`: the human
// corrects it by an interruption.
const QUESTIONS = [
  { id: 'detail', kind: 'A', label: 'A detail that one piece rests on', bad: DATA.SAMPLE.WRONG, of: DATA.SAMPLE.DETAILS,
    size: DATA.REDONE.A / (DATA.SAMPLE.WRONG / DATA.SAMPLE.AGENTS * DATA.PIECES), late: 17.5, built: false, human: false },
  { id: 'choice', kind: 'C', label: 'A choice that pieces share', bad: DATA.EVENTS.C, of: Math.round(DATA.SAMPLE.CHOICES / DATA.SAMPLE.AGENTS * DATA.PIECES),
    size: DATA.REDONE.C / DATA.EVENTS.C, late: 54.5, built: true, human: false },
  { id: 'direction', kind: 'D', label: 'The direction of the job or step', bad: 9, of: 33, size: DATA.REDONE.D / DATA.LATE_D, late: 137.4, built: true, human: true },
];

const own = 1 - DATA.STARTS - DATA.REPEATS - DATA.PROMPTS - DATA.PLANS; // the share of the jobs' content that is the work's own
const AGAIN = (DATA.STARTS + DATA.REPEATS + DATA.PROMPTS) / own;  // content that dividing adds, per token of the work's own
const PLAN = DATA.PLANS / own;                                    // content that plan files add
const RUN = DATA.JOB_TOKENS / DATA.CONTENT;                       // tokens run per token of content
const WORK_TOKENS = DATA.JOB_TOKENS - DATA.REVIEWS_N * DATA.REVIEW_TOKENS; // tokens run less the reviews: the work, redone work with it
const REVIEW_SIZE = DATA.REVIEW_TOKENS / (WORK_TOKENS / DATA.PIECES); // a review, per token of a piece with its share of the main session
const WORTH = DATA.JOB_TOKENS / DATA.AGENTS;                      // tokens run per agent session, its share of the main session with it

// The four setups, a value per factor. The skill's are counted; "No skill" is a person working in sessions of their own,
// one after another, with the values of such sessions where the logs hold them; the rest are guesses.
const FACTORS = [
  'reviews', 'reviewSize', 'text', 'again', 'plan', 'context', 'full', 'compactions', 'drift', 'atOnce', 'sonnet',
  'A', 'B', 'C', 'D', 'errs', 'interactions', 'steering', 'questions', 'perSitting',
];
const SETUP_IDS = ['noskill', 'light', 'heavy', 'skill'];
const SETUP_NAMES = { noskill: 'No skill', light: 'Light skill', heavy: 'Heavy skill', skill: 'This skill' };
const drift = DATA.DRIFTED / DATA.COMPACTIONS;
const plainDrift = GUESS.DRIFT.SHARE * GUESS.DRIFT.SIZE;
// What the pieces with no review met here, over all the pieces when a share of them has a review.
const REVIEWED = DATA.REVIEWS_N / DATA.PIECES;
const missed = (events, reviewed) => events * (1 - reviewed) / (1 - REVIEWED);
const found = (reviewed) => DATA.REVIEWER_A * reviewed / REVIEWED;
const perSitting = DATA.INTERACTIONS / DATA.SITTINGS;
const skill = {
  reviews: DATA.REVIEWS_N / DATA.PIECES, reviewSize: REVIEW_SIZE, text: DATA.TEXT, again: AGAIN, plan: PLAN,
  context: DATA.CONTEXT, full: DATA.FULL, compactions: DATA.COMPACTIONS / DATA.CONTENT, drift, atOnce: DATA.AT_ONCE, sonnet: GUESS.SHARE.sonnet,
  A: DATA.EVENTS.A, B: DATA.EVENTS.B, C: DATA.EVENTS.C, D: DATA.LATE_D, errs: 1,
  interactions: (DATA.INTERACTIONS - DATA.DIRECTING - DATA.STEERING) / DATA.AGENTS, steering: DATA.STEERING / DATA.AGENTS, questions: DATA.DIRECTING / DATA.AGENTS, perSitting,
};
// A person's own sessions, by the size at which Claude Code compacts them. 367: `auto`, as it comes since 2.1.334 (December 2026).
// 967: a window set back to 1M, or an older version. 266: a window set to 300k.
const PLAIN_FULL = 367;
const PLAIN_SIZES = Object.keys(DATA.OWN.AT).map(Number);
const plainAt = (full) => ({
  context: DATA.OWN.AT[full].CONTEXT, full, compactions: DATA.OWN.AT[full].COMPACTIONS / DATA.OWN.CONTENT,
  interactions: 2 * WORTH / (DATA.OWN.AT[full].TOKENS / DATA.OWN.SESSIONS), errs: 1 + GUESS.RISE * DATA.OWN.AT[full].RISE,
});
const SETUPS = {
  noskill: {
    reviews: 0, reviewSize: REVIEW_SIZE, text: DATA.TEXT, again: DATA.OWN.STARTS / (1 - DATA.OWN.STARTS), plan: 0,
    ...plainAt(PLAIN_FULL), drift: plainDrift, atOnce: 1, sonnet: 0,
    A: missed(DATA.EVENTS.A - DATA.REVIEWER_A, 0), B: 0, C: missed(DATA.EVENTS.C, 0), D: DATA.EVENTS.D,
    steering: 0, questions: 0, perSitting: 2,
  },
  light: {
    ...skill, reviews: 0.1, text: DATA.TEXT + 5, plan: 0, drift: plainDrift, atOnce: 1, sonnet: 0,
    A: missed(DATA.EVENTS.A - DATA.REVIEWER_A, 0.1) + found(0.1), B: DATA.EVENTS.B * 1.5, C: missed(DATA.EVENTS.C, 0.1), D: (DATA.EVENTS.D + DATA.LATE_D) / 2,
    interactions: 0.5, steering: 0, questions: 0, perSitting: 2,
  },
  heavy: {
    ...skill, reviews: 2, text: DATA.TEXT + 10, drift: plainDrift, sonnet: 0,
    A: found(1), B: DATA.EVENTS.B * 1.5, C: DATA.EVENTS.C / 4, D: DATA.LATE_D,
  },
  skill,
};

const QUESTION_COUNT = QUESTIONS.reduce((n, q) => n + q.of, 0);

// ---------------------------------------------------------------------------
// The formula
// ---------------------------------------------------------------------------

const A_MIN = DATA.FOCUS / DATA.INTERACTIONS;        // minutes an answer takes the human
const REDO_SIZE = {                                  // million tokens of one redo
  A: DATA.REDONE.A / DATA.EVENTS.A, B: DATA.REDONE.B / DATA.EVENTS.B,
  C: DATA.REDONE.C / DATA.EVENTS.C, D: DATA.REDONE.D / DATA.LATE_D,
  EARLY_D: DATA.REDONE.EARLY_D / (DATA.EVENTS.D - DATA.LATE_D),
};

const mixOf = (price, sonnet) => GUESS.SHARE.fable * price.fable + sonnet * price.sonnet + (1 - GUESS.SHARE.fable - sonnet) * price.opus;
function modelPrice() { return mixOf(MODEL_PRICE, GUESS.SHARE.sonnet); }

// How much more history a reply sends than here: the context, and the text a session carries from its start.
const historyOf = (s) => s.context / DATA.CONTEXT * (1 + (s.text - DATA.TEXT) * DATA.REPLIES / (DATA.SESSION * 1000));

// A compaction reads the whole history once more and writes the summary: million tokens of that, per million tokens of the rest.
// The logs do not list this call, so it is added, for each setup alike.
const summaryOf = (s) => s.compactions * (s.full + GUESS.SUMMARY) / 1000 / RUN;
// Tokens run per token of content, against this skill's.
const runOf = (s) => (historyOf(s) + summaryOf(s)) / (1 + summaryOf(SETUPS.skill));

// USD per million tokens run of a setup. A longer history adds tokens at the price of the cache alone; a compaction adds the summary,
// and what the session starts again with, which is written to the cache at the price of new text.
function usdOf(s) {
  const history = mixOf(HISTORY_PRICE, s.sonnet);
  const again = (s.compactions - SETUPS.skill.compactions) * DATA.BACK / 1000 * (mixOf(WRITE_PRICE, s.sonnet) - history);
  const summary = s.compactions * GUESS.SUMMARY / 1000 * (mixOf(OUTPUT_PRICE, s.sonnet) - history);
  const content = (mixOf(MODEL_PRICE, s.sonnet) - history) * RUN + again + summary;
  return history + content / RUN / (historyOf(s) + summaryOf(s));
}
function priceOf(s) { return modelPrice() * usdOf(s) / usdOf(SETUPS.skill); }

// The share of the work that is done again: per kind its events and their size, and what compactions lose. A session's own faults (A and C)
// come `errs` times as often. A wrong reading of the human that is not found late is found early, before agents build on it.
function redoRate(W, s) {
  let rate = 0;
  for (const kind of ['A', 'B', 'C', 'D']) rate += s[kind] * (kind === 'A' || kind === 'C' ? s.errs : 1) / WORK_TOKENS * Math.min(REDO_SIZE[kind], W);
  rate += Math.max(0, DATA.EVENTS.D - s.D) / WORK_TOKENS * Math.min(REDO_SIZE.EARLY_D, W);
  return rate + s.compactions / (RUN * s.context / DATA.CONTEXT) * Math.min(s.drift, W);
}

// The share of the work that is wrong in the result: the faults nobody found. Made: what reviewers find when each piece has a review.
// Found: A and C. The rest is left in. A fault found is redone, and stands in redoRate; no fault is in both.
function wrongRate(W, s) {
  return Math.max(0, found(1) - s.A - s.C) * s.errs / WORK_TOKENS * Math.min(REDO_SIZE.A, W);
}

// The share of what the human asked for that a session still has when it does the work on it, as a mean over a job in which the session that holds it
// compacts k times. In the chat each compaction keeps KEEP of what the one before left. The plan files hold the same share after each compaction.
// A job with no end compacts without end, and its chat holds nothing.
function askedRate(k, files) {
  const full = Math.floor(k), left = GUESS.KEEP ** full;
  const chat = k < 1 ? 1 : k === Infinity ? 0 : ((1 - left) / (1 - GUESS.KEEP) + (k - full) * left) / k;
  const inFiles = files ? DATA.ASKED.IN_FILES / DATA.ASKED.POINTS : 0;
  return inFiles + (1 - inFiles) * chat;
}

const NO_END = 0.99; // a share done again from which a job is said to have no end: it would run a hundred times its first pass

// W: million tokens of work, as this skill runs it the first time, without its reviews. setups: the four setups after --set.
// Returns million tokens, minutes and USD.
function evaluate(W, pay, price, setups, SWITCH) {
  const { SESSION, SESSION_MIN, AGENT_SHARE, AGENTS } = DATA;
  const setupsOut = {};
  for (const id of SETUP_IDS) {
    const s = setups[id];
    // The same work of its own in the four columns; a setup adds the content it reads again and the history a reply sends.
    const content = (1 + s.again + s.plan) / (1 + AGAIN + PLAN);
    const work = W * content * runOf(s);
    const reviews = work * s.reviews * s.reviewSize;
    // Redone work is work: it has its own reviews, sessions, messages and faults, which are redone too. first + first x rate + first x rate^2 ...
    const rate = redoRate(W, s);
    const until = (r) => (r < NO_END ? (work + reviews) / (1 - r) : Infinity);
    const tokens = until(rate);
    const redo = tokens - work - reviews;
    const n = tokens / WORTH;                                // the job in agent sessions, redone work included
    const together = Math.min(s.atOnce, Math.max(1, n));      // a job of two sessions does not run in seven
    const run = tokens * (together > 1 ? AGENT_SHARE : 1) / (SESSION / SESSION_MIN) / together;
    // The next piece waits until the human has read the last one and asked for it. Lanes wait side by side, and he serves them one at a time.
    const hold = n * s.interactions * (SWITCH / s.perSitting + A_MIN);
    const time = Math.max(run + hold / together, hold);
    const inter = Math.max(1, n * (s.interactions + s.steering + s.questions));
    const sittings = Math.max(1, inter / s.perSitting);      // a switch is paid per sitting, a run of messages with less than 20 minutes between two
    const extra = Math.max(0, n * (s.D - setups.skill.D) / AGENTS);
    // A switch of 0 costs nothing, also over the endless sittings of a perSitting of 0 (0 x Infinity is no number).
    const raw = (SWITCH === 0 ? 0 : sittings * SWITCH) + inter * A_MIN + extra * (SWITCH + A_MIN);
    const human = Math.max(SWITCH + A_MIN, Math.min(raw, time + SWITCH));
    const tokensUsd = price * priceOf(s) / modelPrice() * tokens;
    const humanUsd = pay * human / 60;
    // Who holds what the human asked for: where agents run side by side, the main session, else the chat the work is done in.
    const held = askedRate(tokens / (RUN * runOf(s)) * (s.atOnce > 1 ? DATA.MAIN.COMPACTIONS / DATA.MAIN.CONTENT : s.compactions), s.plan > 0);
    const asRight = until(rate + Math.max(0, wrongRate(W, s) - wrongRate(W, setups.skill)));
    setupsOut[id] = {
      work, reviews, redo, tokens, tokensUsd, humanMinutes: human, humanUsd,
      bill: tokensUsd + humanUsd, ratio: 0, runMinutes: run, sessions: n,
      redoRate: rate, // the share of the tokens that is work done again
      // With tokens, the four results: minutes from the start of the job to its end, minutes of the human, the share that is right in the result.
      // That share is `held`, what is not lost of what the human asked for, times the share of the work with no fault left in it.
      time, humanLoad: human, accuracy: held * Math.max(0, 1 - wrongRate(W, s)), held,
      // The tokens until as few faults are left in the result as in this skill's: somebody finds the ones beyond its own, and they are done
      // again. What a compaction lost is not in it.
      tokensAsRight: asRight, usdAsRight: price * priceOf(s) / modelPrice() * asRight,
    };
  }
  for (const id of SETUP_IDS) setupsOut[id].ratio = setupsOut[id].bill / setupsOut.skill.bill;
  return setupsOut;
}

function hourOf(pay, price) {
  const tokens = pay / price;
  return { tokens, sessions: tokens / DATA.SESSION };
}

// What a token of redone work comes to here, in tokens: its reviews and the redo of the redo with it.
const REDONE = (1 + SETUPS.skill.reviews * REVIEW_SIZE) / (1 - redoRate(DATA.JOB_TOKENS, SETUPS.skill));

function questionsOf(pay, price, SWITCH, rows = QUESTIONS) {
  const { WAIT } = GUESS;
  const present = A_MIN * pay / 60;
  const interrupt = (SWITCH + A_MIN) * pay / 60;
  const questions = rows.map((q) => {
    const p = q.bad / q.of;
    const redo = q.size * REDONE;
    const redoMin = redo / DATA.SESSION * DATA.SESSION_MIN / DATA.AT_ONCE;
    const risk = p * (redo * price + ((q.built ? q.late : 0) + redoMin) * WAIT * pay / 60 + (q.human ? interrupt : 0));
    const answer = risk >= interrupt ? 'ask-interrupt' : risk >= present ? 'ask-present' : 'guess';
    return { id: q.id, risk, riskTokens: risk / price, answer };
  });
  return { answer: { present, interrupt, presentTokens: present / price, interruptTokens: interrupt / price }, questions };
}

function resultOf(W, pay, price, setups, sw) {
  const hour = hourOf(pay, price);
  const asked = questionsOf(pay, price, sw);
  return {
    pay, price, size: W, switch: sw, hour, setups: evaluate(W, pay, price, setups, sw),
    answer: asked.answer, questions: asked.questions,
  };
}

// ---------------------------------------------------------------------------
// For a script or a page
// ---------------------------------------------------------------------------

// sets: { 'noskill.D': 2 } changes one value of one setup. A setup that is not named keeps its values.
// full: the size at which the sessions of the plain setup compact, one of PLAIN_SIZES.
function setupsWith(sets = {}, full = PLAIN_FULL) {
  const setups = Object.fromEntries(SETUP_IDS.map((id) => [id, { ...SETUPS[id] }]));
  Object.assign(setups.noskill, plainAt(full));
  for (const [key, value] of Object.entries(sets)) {
    const [setup, factor] = key.split('.');
    if (!setups[setup] || !FACTORS.includes(factor)) throw new Error(`no factor ${key}`);
    setups[setup][factor] = Number(value);
  }
  return setups;
}

// pay: USD an hour. size: million tokens of work. price: USD per million tokens. switch: minutes of one switch of context.
function compute({ pay = 40, size = 1000, price = modelPrice(), switch: sw = GUESS.SWITCH, sets = {}, full = PLAIN_FULL } = {}) {
  return resultOf(size, pay, price, setupsWith(sets, full), sw);
}

// The five designs of the README, in its order. `figure` is the result line under a design there, without its bold marks.
const DESIGNS = [
  { id: 'division', number: 1, name: 'Division by the 250k limit', figure: 'Token price 27% lower; time lower; human load slightly higher; accuracy higher.' },
  { id: 'selfManaging', number: 2, name: 'Self-managing sessions', figure: 'Token price 9% lower; time lower; human load lower.' },
  { id: 'compaction', number: 3, name: 'Custom compaction', figure: 'Token price 11% lower; time lower; human load lower; accuracy higher.' },
  { id: 'direction', number: 4, name: 'Direction check', figure: 'Token price 40% lower; human load higher; accuracy higher.' },
  { id: 'planFiles', number: 5, name: 'Work with plan files', figure: 'Token price 31% lower; time 33% lower; human load 27% lower; accuracy higher: 70% of what you asked for comes out right instead of 35%.' },
];

// ---------------------------------------------------------------------------
// The one ledger and the function on it: bill, bills, termOf and workOf.
// A job is its tokens of work counted once and whether the human is there. A setup is a state of the five switches (designs 1 to 5 on or off),
// or a column that starts from one. The cells hold the terms at four jobs, R_JOBS, the ones an earlier count of each design (R) was made at:
// "R's four" in the comments below. After the sums comes the rule of the human's check-ins.
// The cells, `rule`, `ledger`, `finish`, `runAt` and `refuse` are a port of plan/e75e4dc2/src/shared/shared.mjs (sha256 ce0f9a78857bf542);
// a cell's comment gives the line of the ledger file it comes from (ledger-1.md to ledger-5.md).
// ---------------------------------------------------------------------------

const JOBS = ['S1', 'S2t', 'S2a', 'S3'];
const WORK = { S1: 1e6, S2t: 5e6, S2a: 5e6, S3: 16e6 }, THERE = { S1: true, S2t: true, S2a: false, S3: false };
const byJob = (a) => Object.fromEntries(JOBS.map((j, i) => [j, a[i]]));

// ---- model 1 (ledger-1.md:21-24, sums of its terms; :296-305 the passes; calc-table.md:101-102) ----
const M1 = {
  pieces: { usd: byJob([30.5311, 186.6962, 186.6962, 894.7511]), min: byJob([36.69, 127.30, 127.30, 817.92]), his: byJob([2.28, 6.93, 6.93, 15.06]),
    redoneUsd: byJob([4.4875, 51.5601, 51.5601, 377.6821]),          // add-ledger-out.txt:5, :29, :53 (ledger-1.md:126, :171, :216)
    wrong: byJob([0.1797, 0.2991, 0.2991, 0.4391]),                  // first pass, share of W (ledger-1.md:321)
    afterComp: byJob([0.0148, 0.1387, 0.1387, 0.2991]),              // A10 in it (calc-table.md:102)
    n: byJob([5, 20, 20, 80]) },
  session: { usd: byJob([36.1973, 255.5087, 255.5087, 911.0497]), min: byJob([146.29, 1034.32, 1034.32, 3697.52]), his: byJob([0, 0, 0, 0]),
    redoneUsd: byJob([12.1637, 128.9962, 128.9962, 502.4966]),
    wrong: byJob([0.446, 0.555, 0.555, 0.574]),
    afterComp: byJob([0.3452 + 0.0438, 0.4290 + 0.0687, 0.4290 + 0.0687, 0.4435 + 0.0730]), // A10 + A2 (checkin.mjs:67-70, from model-1-out.txt:474-501)
    n: byJob([5, 26, 26, 86]) },
};
// ---- model 2 (ledger-2.md:101-126): a side's sum; "off" is the job with design 2 off ----
const M2 = {
  usd: { on: byJob([3.7238, 17.8560, 17.8560, 91.3722]), off: byJob([7.2336, 34.4991, 34.4991, 172.2529]) },
  redo: { on: byJob([0.064800, 0.051845, 0.051845, 0.045757]), off: byJob([0.055375, 0.055375, 0.055375, 0.055375]) },
  his: { on: byJob([0.9125, 3.1437, 3.1437, 6.0313]), off: byJob([5.5, 16.5, 106.5, 248.5]) },
  clock: { on: byJob([0.8455, 3.0771, 3.0771, 11.7569]), off: byJob([60.5, 181.5, 363.0, 847.0]) }, // off: the human's waits (W1); away, a return per stage
  heldWait: byJob([60.5, 181.5, 0, 0]),   // ledger-2.md:145: with design 4 off and the human there the held steps' stages wait for a command too
  stages: byJob([2, 6, 6, 14]),           // ledger-2.md:161
};
// ---- model 3 (ledger-3.md:47-63 USD, :88-102 clock, :110-113 the human's minutes, :69-78 tokens done again) ----
const M3 = {
  // main's compactions, summed: model 1's bill holds none of them (ledger-1.md:379): the side's value enters
  mainUsd: { off: byJob([4.799, 18.807, 18.807, 93.521]), on: byJob([4.451, 17.443, 24.026, 101.805]) },
  j1mainUsdOff: byJob([3.902, 15.269, 15.269, 75.892]),
  mainMin: { off: byJob([16.49, 64.54, 64.54, 320.79]), on: byJob([15.06, 58.94, 80.33, 341.92]) },
  j1mainMinOff: byJob([12.68, 49.62, 49.62, 246.65]),
  // J1.agents is model 1's A10 (ledger-3.md:122): the base holds it with design 3 off, so its change enters alone
  j1aUsd: byJob([-5.156, -20.625, -20.625, -82.498]), j1aMin: byJob([-10.84, -43.37, -43.37, -173.49]),
  // T6a, an agent's summary: its price is on neither side of model 1 (ledger-1.md:392): the side's value. Its minutes are model 1's "compactions" (ledger-1.md:63): the change alone
  t6aUsd: { off: byJob([0.650, 2.599, 2.599, 10.395]), on: byJob([0.433, 1.733, 1.733, 6.930]) }, t6aMin: byJob([-0.65, -2.60, -2.60, -10.38]),
  // R2, R4, T2, T5 (and M1.agents on the clock): with design 3 alone
  agOwnUsd: byJob([0.396, 1.552, 1.552, 7.241]), agOwnMin: byJob([0.59, 2.33, 2.33, 10.43]),
  his: { off: byJob([21.1, 82.5, 0, 0]), on: byJob([10.0, 39.2, 0, 0]) },   // away: no minutes, a chance (ledger-3.md:110)
  redoTok: { mainOff: byJob([173.9e3, 680.7e3, 680.7e3, 3383.4e3]), mainOn: byJob([165.9e3, 649.3e3, 942.8e3, 3899.4e3]), j1mainOn: byJob([58.0e3, 226.9e3, 226.9e3, 1127.8e3]),
    j1a: byJob([-270.4e3, -1081.7e3, -1081.7e3, -4327.0e3]), agOwn: byJob([14.4e3, 57.0e3, 57.0e3, 256.4e3]) },
  j1mainUsdOn: byJob([1.301, 5.090, 5.090, 25.297]),
  j1onShareW: byJob([0.193, 0.154, 0.154, 0.206]),   // J1 with design 3, main and agents, share of W (ledger-3.md:69, :73 as checkin.md:140 cites them)
  // M1.main + M1.agents, minutes (ledger-3.md:94, :99): the hooks' 0.2 seconds at a compaction. It is model 2's W8 (ledger-3.md:129; ledger-2.md:91): taken out of design 3's side
  m1Min: byJob([0.01, 0.06, 0.06, 0.24]),
};
// ---- model 4 (ledger-4.md:55-79 USD, :89-111 clock, :119-127 the human's minutes, :169 redo) ----
// Its term W (the job's own work) is model 1's first pass: taken out of both sides.
const M4W = { usd: byJob([19.1853, 95.9267, 95.9267, 306.9656]), min: byJob([69, 276, 276, 1278]) };
const M4 = {
  usd: { off: byJob([29.3056, 190.3164, 190.3164, 742.4167]), on: byJob([21.5295, 114.7611, 148.4393, 585.9479]) },
  clock: { off: byJob([105.398, 547.578, 547.578, 3090.928]), on: byJob([174.435, 545.032, 526.157, 2809.960]) },   // on: the human's waits on, away once a job
  tia1: byJob([60.5, 181.5, 0, 0]), tia3: byJob([37.813, 37.813, 86.250, 399.375]), tia3Stage: byJob([37.813, 37.813, 28.75, 57.054]), // calc-table.md:75, :79
  his: { off: byJob([14.437, 43.312, 43.312, 101.063]), on: byJob([60.892, 130.177, 20.169, 47.384]) },
  ha1: byJob([33.0, 99.0, 0, 0]), ha3: byJob([26.25, 26.25, 7.5, 7.5]),   // of `his.on`: the read of a held step and the answer to a point (ledger-4.md:125, :126); the rest of it is HW (:124)
  redo: { off: byJob([0.5275, 0.9840, 0.9840, 1.4186]), on: byJob([0.1014, 0.1792, 0.3789, 0.7386]) },
  steps: byJob([1, 3, 3, 7]),
  // TA4, the start text at an agent's start (ledger-4.md:75): model 1's start of 37,292 tokens holds that text on both its sides
  // (factor-rows.md:149), so the base holds it and it is taken out of design 4's sides
  ta4: byJob([0.1092, 0.5415, 0.5415, 2.4547]),
};
// ---- model 5 (ledger-5.md): design 5's own paths, "with the part less without it", the other four designs on ----
const M5 = {
  usdB: byJob([1.6826, 4.7931, 1.2179, 2.6220]),   // tokens + work done again at price B, the price the other ledgers bill a run and redo at (ledger-5.md:245-248)
  usdA: byJob([0.4701, 1.3837, 0.6651, 1.8234]),   // at price A (ledger-5.md:236-239)
  rewrite: byJob([0.0337, 0.0738, 0.0738, 0.1137]),// T3's prompt written again and R1's text: they stand in ledger-2's T8.b (ledger-5.md:293-295)
  clock: byJob([7.442, 22.368, 6.449, 25.749]), wait: byJob([14.304, 42.913, 0, 0]),   // ledger-5.md:152-154 (W6 is a wait of 60.5 minutes for the human's answer)
  h1: byJob([-12.0, -36.0, 0, 0]), h5: byJob([-1.650, -4.950, 0, 0]), h6: byJob([5.674, 17.023, 0, 0]),   // ledger-5.md:160, :162, :163
  noCut: byJob([0.0942, 0.3671, 0.3565, 1.3601]),  // T1 + T2 + T6 (ledger-5.md:61, :62, :64): the paths that count no held step
  t8bR2: byJob([0.0273, 0.0876, 0.0876, 0.1503]),  // R2's part of ledger-2's T8.b goes with design 5 (ledger-5.md:293, :295; ledger-2.md:143)
  r2His: byJob([0.563, 1.688, 1.688, 2.813]),      // R2's part of ledger-2's H5, the human's switch for a refusal: the same line gives it to design 5 (ledger-2.md:143)
  r2Min: byJob([0.408, 1.225, 1.225, 2.041]),      // R2's part of ledger-2's W6 + W4 (0.406 + 0.002, 1.219 + 0.006, 1.219 + 0.006, 2.031 + 0.010; ledger-2.md:143)
  redoW: byJob([-0.021261, -0.015794, 0.007369, 0.003326]),   // the net's work done again, share of W (ledger-5.md:254-257)
};
// Model 3's terms that read the plan files. They are design 3's and stay with it: no code here reads them.
const M3F = { t4Usd: byJob([0.126, 0.499, 0.499, 2.490]), t4Min: byJob([0.42, 1.64, 1.64, 8.15]),                      // ledger-3.md:54, :93
  r1Usd: byJob([0.867, 3.393, 3.393, 16.865]), r1Min: byJob([2.82, 11.03, 11.03, 54.81]), r1His: byJob([2.1, 8.3, 0, 0]) }; // ledger-3.md:51, :92, :112
const KMAIN = byJob([1.41, 5.50, 5.50, 27.34]);   // main's own compactions in a job cut into pieces (ledger-1.md:334-353; ledger-5.md:271)
const LIMIT = 268050, PIECES = byJob([5, 20, 20, 40]);   // a session compacts at 268,050 tokens (model-1.mjs:64); the pieces of R's four rows (ledger-5.md:269)
// R's change for one design switched off (calc-table.md:22-60), per design 1 to 4: tokens USD, the job's clock and the human's minutes.
const RFIG = {
  1: { usd: byJob([5.67, 68.81, 68.81, 16.30]), clock: byJob([110, 907, 907, 2880]), his: byJob([-2.3, -6.9, -6.9, -15.1]) },
  2: { usd: byJob([3.51, 16.64, 16.64, 80.88]), clock: byJob([59.7, 178.4, 359.9, 835.2]), his: byJob([4.6, 13.4, 103.4, 242.5]) },
  3: { usd: byJob([5.325, 21.304, 14.720, 70.439]), clock: byJob([12.33, 49.25, 27.85, 152.31]), his: byJob([11.1, 43.3, 0, 0]) },
  4: { usd: byJob([7.78, 75.56, 41.88, 156.47]), clock: byJob([-69, 3, 79, 623]), his: byJob([-46, -87, 23, 54]) },
};

// What the human gave the job, minutes, at 1M, 5M and 16M of work: the messages on the direction (the ledger's `G`, shared.mjs:104-113).
const GAVE = {
  skill: [8.17137206687548, 40.856860334377394, 130.74195307000767],
  noskill: [12.703238374962481, 63.516191874812414, 203.2518139993997],
};
// Model 1's one session at the 17 sizes a run is kept at: tokens of work, USD, minutes, its compactions, the USD of its work done again
// after them (size-m1.json and size-runs/sweep-<tokens>.json, as shared.mjs:228-242 reads them). At R's three sizes the row's cells give the last two.
const ONE_SESSION = [
  [200000, 4.0835707480000005, 15.023474178403756, 0, 0],
  [250000, 5.610324275000002, 21.70305164319249, 1, 0.22016129556068684],
  [430000, 11.681769946000006, 46.45774647887324, 2, 1.7401183337985184],
  [440000, 11.96270635300001, 47.86619718309859, 2, 1.804395618602756],
  [540000, 15.61742638000001, 62.18544600938968, 2, 2.9580582495501826],
  [740000, 23.991299164000026, 96.67136150234741, 3, 5.845775340482299],
  [820000, 27.66338396000003, 112.03638497652582, 4, 7.107568341540589],
  [1000000, 36.19733229700003, 146.287558685446],
  [1330000, 52.28470341300006, 209.75352112676057, 6, 17.487151161351964],
  [2000000, 87.0168311760001, 353.2241784037559, 10, 33.376465533381555],
  [3000000, 141.87685008800017, 575.163145539906, 16, 59.35222731236048],
  [5000000, 255.50870147199848, 1034.3204225352115],
  [16000000, 911.0496618600033, 3697.5234741784034],
  [26000000, 1516.742653241026, 6161.066901408452, 141, 766.2521180560937],
  [26400000, 1540.9753655290272, 6257.034037558685, 143, 778.9086037671758],
  [33300000, 1962.5560277230468, 7970.146713615023, 181, 998.9433217259358],
  [50000000, 2981.1121985810983, 12107.899061032864, 272, 1530.4975055512489],
];

const R_JOBS = Object.fromEntries(JOBS.map((j) => [j, { work: WORK[j] / 1e6, there: THERE[j] }]));
const RANGE = [0.2, 50];            // million tokens of work: the smallest and the largest run kept in ONE_SESSION
const ONE_SESSION_SIZES = ONE_SESSION.map((r) => r[0] / 1e6);
const DESIGN_IDS = DESIGNS.map((design) => design.id);   // designs 1 to 5
// The readings the figures take, one named value each; `picks` turns one for a call. The comment gives the other values.
const PICKS = {
  interval: 30,            // minutes between two check-ins of the human while there: over 0
  checkinsOn: 'work',      // those minutes run on the sessions' work | 'clock': on the job's clock, the waits with it
  mainInN: true,           // main's own compactions count in n | false
  nAlong: 'sum',           // the compactions of the sessions summed | 'chain': main's and one piece's own
  fOff: 'zero',            // f with design 5 off and design 3 on | 'ownCost': design 3's text carries the loss, design 5 is its own cost alone
  noskillLoss: 'stands',   // one session's own loss after a compaction | 'checkins': the human's check-ins end it
  awayReturns: 'steps',    // this skill's returns when away, one per held step | 'stages': one per stage, as with no skill
  wait: 60.5,              // minutes a held step or a stage waits for the human | 30: and the check-ins run on the clock
  own: 'ledger',           // the share of a state that is work done again after a compaction | 'zero' | 'j1' | 'j1W'
  net: true,               // one act of the human billed once | false
  held5: 'kept',           // design 5 at a held step stays with design 1 or 4 off, R2's refusals go with design 5 | 'pass3': they go with design 1 or 4, R2's minutes stay
  m5Minutes: 'pass4',      // design 5's minute H1 inside design 4's read | 'pass2': taken off it
  price5: 'B',             // design 5's own cost at price B | 'A'
  oneSessionDrift: 'once', // one session alone: its drift once | 'beside': J1.main summed beside it
};
const PICK_VALUES = {
  checkinsOn: ['work', 'clock'], mainInN: [true, false], nAlong: ['sum', 'chain'], fOff: ['zero', 'ownCost'], noskillLoss: ['stands', 'checkins'],
  awayReturns: ['steps', 'stages'], wait: [60.5, 30], own: ['ledger', 'zero', 'j1', 'j1W'], net: [true, false], held5: ['kept', 'pass3'],
  m5Minutes: ['pass4', 'pass2'], price5: ['B', 'A'], oneSessionDrift: ['once', 'beside'],
};
function picksOf(picks = {}) {
  const all = { ...PICKS };
  for (const [k, v] of Object.entries(picks)) {
    if (!Object.hasOwn(PICKS, k)) throw new RangeError(`picks: no pick named ${k}`);
    if (v === undefined) continue;
    if (k === 'interval' ? !(Number.isFinite(v) && v > 0) : !PICK_VALUES[k].includes(v)) throw new RangeError(`picks.${k}: no value ${v}`);
    all[k] = v;
  }
  return all;
}
// The picks as the options `ledger` and `finish` read.
const optionsOf = (p) => ({
  interval: p.interval, onClock: p.checkinsOn === 'clock', nAgents: !p.mainInN, chain: p.nAlong === 'chain', otherEnd: p.fOff === 'ownCost',
  readB: p.noskillLoss === 'checkins', returns2: p.awayReturns === 'stages', wait30: p.wait === 30, own: p.own, noNet: !p.net,
  cut1: p.held5 === 'pass3', cut4: p.held5 === 'pass3', r2Stays: p.held5 === 'pass3', h1Twice: p.m5Minutes === 'pass2',
  priceA: p.price5 === 'A', additive: p.oneSessionDrift === 'beside',
});

const keyOf = (designs = {}) => DESIGN_IDS.map((id) => (designs[id] !== false ? '1' : '0')).join('');
const designsOf = (key) => Object.fromEntries(DESIGN_IDS.map((id, i) => [id, key[i] === '1']));
const dOf = (key) => Object.fromEntries([1, 2, 3, 4, 5].map((k) => [k, key[k - 1] === '1']));

// ---- the rule of the human's check-ins (shared.mjs:116-135) ----
const Q = GUESS.KEEP, SITTING_GAP = 20, HELD_WAIT = 60.5;
const meanLost = (qq, c) => (c <= 0 || qq >= 1 ? 0 : 1 - (1 - qq ** c) / (c * Math.log(1 / qq)));
const REDONE_LOGS = 0.00042, C_LOGS = 47 / 6;
const F_PLAN = 1 - REDONE_LOGS / meanLost(Q, C_LOGS);   // f with plan files, by the effect (checkin.mjs:74)
// The human's check-ins count on the minutes the sessions work: `waits`, the clock's minutes in a wait for the human, are left out of the count.
// The waits stand once in the clock after the rule (shared.mjs:131-133, the fifth pass): no session works in a wait, so no work done again lies in one.
function rule({ usd, clock, n, f = 0, I, returns, G, own = 0, link = 1, bill = 'larger', waits = 0 }) {
  const u1 = usd * (1 - own);                          // the first pass: n is counted on it, so the check-ins are counted on it too
  const k1 = returns ?? Math.max(1, (clock - waits) * (1 - own) / I);   // check-ins of the first pass, the job's end being one
  const c = n / k1, right = f + (1 - f) * Q ** c, lost = 1 - right;
  const rho = link * (1 - f) * meanLost(Q, c);         // share of the work since the last check-in that rests on a lost part
  // a loss billed once: the larger share stands. bill 'rule': the check-ins end the state's own loss too, the rule's share stands alone
  const again = bill === 'rule' ? rho : Math.max(own, rho), factor = 1 / (1 - again), k = k1 * factor;
  const sw = returns || I >= SITTING_GAP ? GUESS.SWITCH : GUESS.SWITCH / perSitting;
  const look = k * (sw + A_MIN), fix = lost * G * (k + 1) / 2, work = (clock - waits) * (1 - own) * factor + waits;
  return { k1, k, c, right, lost, rho, own, again, factor, usd: u1 * factor, work, clock: work + fix, look, fix, sw };
}

// A state of the five switches at one of R's jobs, d[1..5] true = on: the sums of the ledgers' terms, before the rule.
// A design's switch moves the terms that design owns and no term of another design (`o.cut1`, `o.cut4`, `o.r2Stays` are the earlier reading).
function ledger(j, d, o) {
  const side = d[1] ? M1.pieces : M1.session, sw = (t, on) => t[on ? 'on' : 'off'][j];
  const noMain = !d[1] && !d[3] && !o.additive;   // one session alone with a normal compaction: its drift is model 1's A10, so J1.main is not a second term
  const read = !(o.cut4 && !d[4]);
  // with design 5 off R2's refusals go: their part of ledger-2's T8.b, and of its H5, W6 and W4 (ledger-2.md:143), where design 2's with-side holds them
  const d5 = !d[5] ? { usd: d[2] ? -M5.t8bR2[j] : 0, clock: d[2] && !o.r2Stays ? -M5.r2Min[j] : 0, wait: 0, h5: 0, h6: 0 }
    : !(o.cut1 && !d[1]) ? { usd: (o.priceA ? M5.usdA[j] : M5.usdB[j]) - M5.rewrite[j], clock: M5.clock[j], wait: read ? M5.wait[j] : 0, h5: read ? M5.h5[j] : 0, h6: read ? M5.h6[j] : 0 }
      : { usd: M5.noCut[j], clock: 0, wait: 0, h5: 0, h6: 0 };
  // H1 stands once: HA1's two reads are 9 minutes a round (ledger-4.md:266), which is H1's side with design 5 (ledger-5.md:40: 9 in place of the chat's 15).
  // So the level holds H1 inside HA1, and where the state holds HA1 with design 5 off the reads are 15: H1 comes back, 12.0 minutes a held step.
  // H1 is a cut of HA1 and no term beside it: with design 4 off there is no HA1 to cut.
  const h1 = o.h1Twice ? (d[5] && d[1] && read ? M5.h1[j] : 0) : (d[4] && !d[5] ? -M5.h1[j] : 0);
  // tokens, USD
  let usd = side.usd[j];
  usd += d[2] ? 0 : M2.usd.off[j] - M2.usd.on[j];                       // the base holds the model mix and the starts (K6, X42): the change alone
  usd += sw(M3.mainUsd, d[3]) - (noMain ? M3.j1mainUsdOff[j] : 0) + sw(M3.t6aUsd, d[3]) + (d[3] ? M3.j1aUsd[j] + M3.agOwnUsd[j] : 0);
  usd += sw(M4.usd, d[4]) - M4W.usd[j] - M4.ta4[j];                     // the base's start holds TA4's text
  usd += d5.usd;
  // the clock, minutes; the human's waits on it. Away: the human comes back once a stage
  let clock = side.min[j];
  const w2 = d[2] ? 0 : M2.clock.off[j] + (!d[4] ? M2.heldWait[j] : 0);  // with 2 and 4 off the held steps' stages wait for a command too
  // away, design 2 off and design 4 on: a stage waits for a command and a stopped lead waits for the human's return: one return, the stage's wait holds the other (ledger-2.md:210)
  const oneReturn = !THERE[j] && !d[2] && d[4];
  const w4 = d[4] ? M4.tia1[j] + (THERE[j] ? M4.tia3[j] : (oneReturn ? 0 : M4.tia3Stage[j])) : 0;
  const waits = w2 + w4 + d5.wait;
  clock += d[2] ? M2.clock.on[j] : 0;
  clock += sw(M3.mainMin, d[3]) - (noMain ? M3.j1mainMinOff[j] : 0) + (d[3] ? M3.j1aMin[j] + M3.t6aMin[j] + M3.agOwnMin[j] - M3.m1Min[j] : 0);
  clock += sw(M4.clock, d[4]) - M4W.min[j] - (d[4] ? M4.tia1[j] + M4.tia3[j] : 0);
  clock += d5.clock;
  // the human's minutes the designs' terms hold (a later job), term by term
  const m3his = sw(M3.his, d[3]);
  const hisBy = { m1_H1H3: side.his[j], m2_H5H7: d[2] ? M2.his.on[j] - (!d[5] && !o.r2Stays ? M5.r2His[j] : 0) : 0, m2_H1: d[2] ? 0 : M2.his.off[j], m3_H1H3R1: m3his,
    m4_HW: d[4] ? M4.his.on[j] - M4.ha1[j] - M4.ha3[j] : M4.his.off[j], m4_HA1: d[4] ? M4.ha1[j] : 0, m4_HA3: d[4] ? M4.ha3[j] : 0,
    m5_H1: h1, m5_H5: d5.h5, m5_H6: d5.h6 };
  const his = Object.values(hisBy).reduce((a, x) => a + x, 0);
  // work done again, share of W, each cause once (first order, as the scripts print it)
  const W = WORK[j];
  const redo = side.wrong[j] + sw(M2.redo, d[2]) + (d[3] ? (M3.redoTok.mainOn[j] + M3.redoTok.agOwn[j] + M3.redoTok.j1a[j]) / W : (noMain ? 0 : M3.redoTok.mainOff[j] / W)) + sw(M4.redo, d[4])
    + (d[5] ? M5.redoW[j] : 0);   // design 5's net share (ledger-5.md:254-257); its USD is in the level
  // ownUsd: the USD of the state that is work done again after a compaction (an estimate: the cause's share of the first pass's wrong work times the redone passes' USD)
  const ownUsd = side.afterComp[j] / side.wrong[j] * side.redoneUsd[j] + (d[3] ? M3.j1aUsd[j] + M3.j1mainUsdOn[j] : (noMain ? 0 : M3.j1mainUsdOff[j]));
  // model 3's own J1 with design 3 on, in USD: main's part at its price, the agents' at 19.066 USD per 1M (ledger-3.md:65)
  const j1Usd = M3.j1mainUsdOn[j] + (M3.j1onShareW[j] * W - M3.redoTok.j1mainOn[j]) * 19.066 / 1e6;
  const stages = d[2] ? M4.steps[j] : M2.stages[j];
  return { usd, clockOff: clock, waits, clock: clock + waits, his, hisBy, m3his, redo, ownUsd, j1Usd, j1W: M3.j1onShareW[j], n: side.n[j], kmain: KMAIN[j], nPiece: M1.pieces.n[j] / PIECES[j], stages, steps: M4.steps[j] };
}

// ---- a column: what a setup other than a plain state of the switches hands in ----
// A cell: `at` = its value at R's four jobs (1M there, 5M there, 5M away, 16M away); `src` = the line it comes from; `kind` = 'line' or 'guess';
// `fixed` = it does not grow with the job: outside R's rows the nearest row's value stands, in place of that value per 1M of work.
const cell = (at, src, kind = 'guess', fixed = false) => ({ at, src, kind, fixed });
const atJob = (c, j) => c.at[JOBS.indexOf(j)];
// The cells of the two skills' columns are columns.md's figures at R's four jobs; a cell's `src` is the line of columns.md it is taken from.
const everyJob = (x) => [x, x, x, x];
const PASS_PIECES = [8, 30, 30, 72];   // finished tasks of the heavy column, over the passes: a review session each (columns.md:147)
const WAVE = [6, 9.7, 9.7, 11.5];      // pieces' sessions at one time, as this skill's waves (columns.md:147)
// The four columns. `base`: the state of the ledger a column starts from, 5 digits; null: the state the five switches give.
// `out`: terms of the human's minutes outside the check-ins taken out, by the names of the ledger's `hisBy`. `add`: cells added to the state's sums.
// `set`: cells in place of the state's sums or of the values the rule takes. Under a name of `add` or `set`: a cell, or a list of cells whose
// values add. `claims`: what `refuse` reads. `values: null`: the column waits (`open`).
const COLUMNS = {
  noskill: { name: 'No skill', base: '00000' },
  // A skill or two of the person's own, none named: no skill's state, and f at the share a notes file of the person's own gives back
  light: { name: 'Light skill', base: '00000', reference: null,
    set: { f: cell(everyJob(0.5), 'columns.md:143', 'guess') },
    claims: { file: true, readAgain: true } },                                        // columns.md:143: the class that f over 0 needs
  // superpowers on this skill's state: what it pays for that this skill does not is added, what only this skill pays for is taken out
  heavy: { name: 'Heavy skill', base: '11111', reference: 'superpowers', heavyOn: 'tokens',
    out: ['m4_HA1', 'm4_HA3',            // columns.md:124: his read of a held step and his answers to its points
      'm5_H1', 'm5_H5', 'm5_H6'],        // columns.md:125: design 5's terms of that read
    add: {   // per sum: the part that grows with the job, then the part once a job
      usd: [
        // a review session per finished task at 4.38 (:111), less this skill's own reviewer sessions of a held step (:110), less, with him
        // away, the wrong direction's work saved because he reads the plan and catches it at his rate (:113)
        cell(PASS_PIECES.map((n, i) => n * 4.38 - [1.9243, 5.7728, 14.7903, 47.1243][i] - [0, 0, 15.5621, 58.0888][i]), 'columns.md:147', 'guess'),
        cell(everyJob(4.38), 'columns.md:147', 'guess', true),                        // one review of the branch at the end
      ],
      clockOff: [
        // the same three on the clock (:115): the reviews, 17.5 minutes each, as many at once as this skill's waves
        cell(PASS_PIECES.map((n, i) => n * 17.5 / WAVE[i] - [7.438, 22.313, 59.063, 188.125][i] - [0, 0, 44.7751, 241.8431][i]), 'columns.md:147', 'guess'),
        cell(everyJob(17.5), 'columns.md:147', 'guess', true),
      ],
      his: [
        cell([0, 0, -7.7422, -12.9039], 'columns.md:147', 'guess'),                   // less: his minutes on a wrong direction, fewer as he catches it (:123)
        cell(everyJob(43.5), 'columns.md:147', 'guess', true),                        // before the build: answers 7.5, yes 3.0 (:127), a read of the plan 33 (:126)
      ],
    },
    set: {
      waits: [                                                                        // one stop for his yes, in place of this skill's waits
        cell([60.5, 60.5, 0, 0], 'columns.md:117', 'guess', true),                    // he is there
        cell([0, 0, 46, 91.2864], 'columns.md:117', 'guess'),                         // he is away: the state's waits / 0.625, so it grows with the job
      ],
      shared: cell(everyJob(1), 'columns.md:147', 'guess', true),                     // his read shares a check-in's or a return's switch
    },
    claims: { file: true, readAgain: true, cut: true, sessions: cell(JOBS.map((j) => PIECES[j]), 'columns.md:147', 'guess') } },
  skill: { name: 'This skill', base: null },
};
const SUMS = ['usd', 'clockOff', 'waits', 'his', 'm3his', 'n', 'ownUsd'], VALUES = ['f', 'gave', 'returns', 'shared', 'sessions'];
const HIS_TERMS = ['m1_H1H3', 'm2_H5H7', 'm2_H1', 'm3_H1H3R1', 'm4_HW', 'm4_HA1', 'm4_HA3', 'm5_H1', 'm5_H5', 'm5_H6'];
// The cells of a column with no source, no kind or not 4 numbers, and the names the ledger does not hold.
function unsourced(col) {
  const bad = [], ok = (c) => Boolean(c) && Array.isArray(c.at) && c.at.length === 4 && c.at.every(Number.isFinite) && typeof c.src === 'string' && c.src.trim().length > 0 && (c.kind === 'line' || c.kind === 'guess');
  const okAll = (c) => (Array.isArray(c) ? c.length > 0 && c.every(ok) : ok(c));
  for (const [k, c] of Object.entries(col.add ?? {})) if (!SUMS.includes(k) || !okAll(c)) bad.push('add.' + k);
  for (const [k, c] of Object.entries(col.set ?? {})) if (!(SUMS.includes(k) || VALUES.includes(k)) || !okAll(c)) bad.push('set.' + k);
  for (const k of col.out ?? []) if (!HIS_TERMS.includes(k)) bad.push('out.' + k);
  if (col.claims?.sessions && !ok(col.claims.sessions)) bad.push('claims.sessions');
  return bad;
}

// The sums of a column at job j of R's four: the ledger's state, then what the column takes out, adds and sets.
function sumsAt(col, j, d, o) {
  const L = ledger(j, d, o);
  L.stages2 = M2.stages[j];
  L.fixed = {};
  for (const k of col.out ?? []) { L.his -= L.hisBy[k]; L.hisBy = { ...L.hisBy, [k]: 0 }; }
  // L.fixed[k]: the part of L[k] that does not grow with the job
  for (const [k, cells] of Object.entries(col.add ?? {})) for (const c of [].concat(cells)) { L[k] += atJob(c, j); if (c.fixed) L.fixed[k] = (L.fixed[k] ?? 0) + atJob(c, j); }
  for (const [k, cells] of Object.entries(col.set ?? {})) {
    L[k] = 0; delete L.fixed[k];
    for (const c of [].concat(cells)) { L[k] += atJob(c, j); if (c.fixed && !SHARES.includes(k)) L.fixed[k] = (L.fixed[k] ?? 0) + atJob(c, j); }
  }
  L.clock = L.clockOff + L.waits;
  if (col.claims?.sessions) L.sessions = atJob(col.claims.sessions, j);
  return L;
}
// MIXED: the line between two rows, and per 1M of work outside them (the ledger's sums; j1W with them, as shared.mjs has it).
// SHARES: the same line between two rows, and outside them the nearest row's value as it stands.
const MIXED =['usd', 'clock', 'clockOff', 'waits', 'his', 'm3his', 'n', 'kmain', 'nPiece', 'ownUsd', 'j1Usd', 'j1W', 'stages', 'stages2', 'steps', 'gave', 'returns', 'shared', 'sessions'];
const SHARES = ['redo', 'f'];

// One session at W tokens of work: the kept run, or between two kept runs the straight line between them (`from` and `to` name the two).
const ROW_AT = { 1000000: 'S1', 5000000: 'S2t', 16000000: 'S3' };
const baseOwn = (j) => M1.session.afterComp[j] / M1.session.wrong[j] * M1.session.redoneUsd[j];
const RUNS = ONE_SESSION.map(([w, usd, min, n, own]) => ({ W: w, usd, min, n: ROW_AT[w] ? M1.session.n[ROW_AT[w]] : n, own: ROW_AT[w] ? baseOwn(ROW_AT[w]) : own }));
function runAt(W) {
  const hi = RUNS.findIndex((p) => p.W >= W), b = RUNS[hi];
  if (b.W === W) return { ...b, kept: true };
  const a = RUNS[hi - 1], t = (W - a.W) / (b.W - a.W), lin = (x, y) => x + (y - x) * t;
  return { W, usd: lin(a.usd, b.usd), min: lin(a.min, b.min), n: lin(a.n, b.n), own: lin(a.own, b.own), kept: false, from: a.W, to: b.W };
}

// Main's own compactions by its calls (shared.mjs:251-254; ledger-3.md:195): none under 70.3 calls, else the line below. Main's calls at R's four
// jobs (ledger-3.md:181, :251); under a row they shrink with the work, as the row's other sums do.
const M_CALLS = byJob([100, 400, 400, 2000]);
const mainCompactions = (calls) => (calls < 70.3 ? 0 : 1 + (37652 + 3278 * calls - 268050) / 240146);

// A column at a job of W tokens of work. Between two of R's rows of its kind (there: 1M and 5M; away: 5M and 16M) a straight line per sum,
// outside them the nearest row's sum per 1M of work; with design 1 on, main's terms under the first row go by main's compactions. With design 1
// off, one session's run at W stands in place of the line.
function sumsOf(col, W, there, d, o) {
  if (W < RANGE[0] * 1e6 || W > RANGE[1] * 1e6) return { stop: `outside ${RANGE[0]}M to ${RANGE[1]}M of work: the ledger was run at no such job` };
  const [a, b] = there ? ['S1', 'S2t'] : ['S2a', 'S3'], Wa = WORK[a], Wb = WORK[b];
  const mark = W < Wa ? 'below' : W > Wb ? 'above' : null;
  const mix = (va, vb) => (mark === 'below' ? va * W / Wa : mark === 'above' ? vb * W / Wb : va + (vb - va) * (W - Wa) / (Wb - Wa));
  const flat = (va, vb) => (mark === 'below' ? va : mark === 'above' ? vb : va + (vb - va) * (W - Wa) / (Wb - Wa));   // a share, or a cell that does not grow
  const La = sumsAt(col, a, d, o), Lb = sumsAt(col, b, d, o), L = {};
  for (const k of MIXED) if (La[k] !== undefined) L[k] = mix(La[k], Lb[k]);
  for (const k of SHARES) if (La[k] !== undefined) L[k] = flat(La[k], Lb[k]);
  for (const k of Object.keys(La.fixed)) {            // a cell that does not grow: take the grown value out, put the flat one in
    const move = flat(La.fixed[k], Lb.fixed[k]) - mix(La.fixed[k], Lb.fixed[k]);
    L[k] += move;
    if (k === 'clockOff' || k === 'waits') L.clock += move;
  }
  // main's compactions under the first row (shared.mjs:265-272): the line per 1M gives main `share` of its row's compactions, ledger-3.md:195 gives
  // it k(W) / k(row) of them. Main's terms move by the difference. A sum the column sets is left as the column set it.
  if (d[1] && mark === 'below') {
    const share = W / Wa, g = mainCompactions(M_CALLS[a] * share) / mainCompactions(M_CALLS[a]) - share, on = d[3] ? 'on' : 'off', set = col.set ?? {};
    if (!set.usd) L.usd += M3.mainUsd[on][a] * g;
    if (!set.clockOff) { const move = M3.mainMin[on][a] * g; L.clock += move; L.clockOff += move; }
    if (!set.his) L.his += M3.his[on][a] * g;
    if (!set.m3his) L.m3his += M3.his[on][a] * g;
    if (!set.ownUsd) L.ownUsd += (d[3] ? M3.j1mainUsdOn[a] : M3.j1mainUsdOff[a]) * g;
    L.j1Usd += M3.j1mainUsdOn[a] * g;
    L.kmain = KMAIN[a] * (share + g);
  }
  let lineBetween = null;
  if (!d[1] && W !== Wa && W !== Wb) {                // at R's two rows the ledger's own cells stand
    const run = runAt(W), set = col.set ?? {};
    if (!set.usd) L.usd += run.usd - mix(M1.session.usd[a], M1.session.usd[b]);
    if (!set.clockOff) { const move = run.min - mix(M1.session.min[a], M1.session.min[b]); L.clock += move; L.clockOff += move; }
    if (!set.n) L.n = run.n + (L.n - mix(M1.session.n[a], M1.session.n[b]));
    if (!set.ownUsd) L.ownUsd += run.own - mix(baseOwn(a), baseOwn(b));
    if (!run.kept) lineBetween = [run.from / 1e6, run.to / 1e6];
  }
  return { mark, lineBetween, L };
}

// what the human gave the job, minutes: a line through R's three sizes, per 1M outside them; one answer's minutes at least
function gaveOf(M, id) {
  const g = GAVE[id];
  const v = M <= 1 ? g[0] * M : M >= 16 ? g[2] * M / 16 : M <= 5 ? g[0] + (g[1] - g[0]) * (M - 1) / 4 : g[1] + (g[2] - g[1]) * (M - 5) / 11;
  return Math.max(A_MIN, v);
}

// The rule on a column's sums, and one act of the human billed once (shared.mjs:193-222). `gave`, `f`, `returns` and `shared` are a column's
// own values where it sets them.
function finish(L, there, d, M, o, pay) {
  const G = L.gave ?? gaveOf(M, d[1] ? 'skill' : 'noskill');     // what the human gave: this skill's while the job is cut, no skill's with one session
  const cut = d[1] && d[3];
  const own = o.own === 'zero' ? 0 : o.own === 'j1' && cut ? L.j1Usd / L.usd : o.own === 'j1W' && cut ? L.j1W : Math.max(0, L.ownUsd) / L.usd;
  const f = L.f ?? (d[5] ? F_PLAN : (o.otherEnd && d[3] ? F_PLAN : 0));
  const returns = there ? undefined : Math.max(1, L.returns ?? (o.returns2 ? L.stages2 : L.stages));
  const clockIn = o.wait30 && there ? L.clock - L.waits * (1 - 30 / HELD_WAIT) : L.clock;
  // n: the compactions of the sessions of the job, summed: the sessions that do the work, and with design 1 on main's own (ledger-1.md:334-353)
  const n = !d[1] ? L.n : o.chain ? L.kmain + L.nPiece : L.n + (o.nAgents ? 0 : L.kmain);
  const onWork = there && !o.onClock && !o.wait30;
  const handed = { usd: L.usd, clock: clockIn, waits: onWork ? L.waits : 0, own };   // what the rule is handed, and `refuse` reads of it
  const r = rule({ ...handed, n, f, I: o.interval, returns, G, bill: o.readB && !d[1] ? 'rule' : 'larger' });
  // one act of the human billed once (checkin.md:254-259): the typing again after a compaction (ledger-3's H1, H3) and the rule's correcting: the larger stands;
  // a held step read at a check-in, and a command typed at a return, share that check-in's switch
  const fix = o.noNet ? r.fix : Math.max(r.fix, L.m3his) - L.m3his;
  const acts = L.shared ?? ((there && d[4] ? L.steps : 0) + (!there && !d[2] ? L.stages : 0));
  const sharedSwitch = o.noNet ? 0 : Math.min(r.k, acts) * r.sw;
  // with the human there the human's minutes are at most the job's clock
  const raw = L.his + r.look - sharedSwitch + fix, humanLoad = there ? Math.min(raw, r.clock) : raw;
  return { r, handed, n, nWork: L.n, G, own, f, fix, sharedSwitch, humanLoad, capped: humanLoad < raw, bill: r.usd + humanLoad * pay / 60 };
}

// ---- what `refuse` reads of a column: f, n, the claims of its class and its sessions, and usd, clock, waits and own where handed in; W in tokens (shared.mjs:434-449) ----
const PIECE_MIN = 200000;  // R's smallest piece, 1M in 5 pieces (ledger-1.md:321)
const grouped = (x, digits) => x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
function refuse(col, W) {
  const r = [], num = (x) => typeof x === 'number' && Number.isFinite(x), ses = col.sessions ?? 1;
  const pct = (x) => (100 * x).toFixed(3) + '%';
  if (!num(W) || W <= 0) { r.push(`W ${W} is no number over 0`); return r; }
  if (!num(col.f) || !num(col.n) || !num(ses)) { r.push(`f ${col.f}, n ${col.n} or the sessions ${ses} is no finite number`); return r; }
  if (col.f < 0 || col.f > F_PLAN + 1e-12) r.push(`f ${pct(col.f)} is over this skill's ${pct(F_PLAN)}, the one value a job's log gives, or under 0`);
  else if (col.f > 0 && !(col.cls && col.cls.file === true && col.cls.readAgain === true)) r.push(`f ${pct(col.f)} is over 0 and the column does not say that a plan or spec file is written and that a session reads it again after a compaction`);
  if (ses < 1 || ses > Math.max(1, Math.ceil(W / PIECE_MIN))) r.push(`${ses} sessions: under 1, or over ${Math.max(1, Math.ceil(W / PIECE_MIN))}, the job over R's smallest piece of ${PIECE_MIN} tokens`);
  else if (ses > 1 && !(col.cls && col.cls.cut === true)) r.push(`${ses} sessions and the column does not say that the job is cut into pieces for fresh sessions`);
  const floor = Math.max(0, W / LIMIT - ses);
  if (col.n < floor) r.push(`n ${col.n} is under ${grouped(floor, 1)}: ${grouped(W / 1e6, 1)}M tokens of work over ${ses} session(s) that each compact at ${LIMIT} tokens`);
  // the rule's scope (shared.mjs:444-448): a value handed to the rule is checked where it is handed in
  if (col.usd !== undefined && !(num(col.usd) && col.usd > 0)) r.push(`tokens ${col.usd} USD: no number over 0`);
  if (col.clock !== undefined || col.waits !== undefined) {
    const w = col.waits ?? 0;
    if (!num(col.clock) || !num(w) || w < 0 || col.clock <= w) r.push(`a clock of ${col.clock} minutes with ${w} of waits: the clock is no number over its waits, or the waits are under 0`);
  }
  if (col.own !== undefined && !(num(col.own) && col.own >= 0 && col.own < 1)) r.push(`own ${col.own}: no number from 0 to under 1`);
  return r;
}

// ---- the function ----
// tokens: a count of tokens, null: the ledger holds USD per term and no count
const EMPTY = { tokensUsd: null, tokens: null, time: null, humanLoad: null, humanUsd: null, bill: null, rightAtCheckin: null, checkins: null, again: null, redo: null, parts: null };
// An argument name a function does not hold throws, in place of a figure at the default.
function known(args, names) {
  const extra = Object.keys(args).find((k) => !names.includes(k));
  if (extra !== undefined) throw new TypeError(`no argument named ${extra}; the arguments: ${names.join(', ')}`);
}
function checkJob(work, there) {
  if (!(Number.isFinite(work) && work > 0)) throw new RangeError('work: million tokens of work, a number over 0');
  if (typeof there !== 'boolean') throw new TypeError('there: true or false');
}

// One row. work: million tokens of work, counted once. there: the human is there. pay: USD an hour. setup: an id of COLUMNS, or a column.
// designs: the five switches by DESIGN_IDS, true or missing = on; they move the column whose base is null, this skill's. picks: values of PICKS.
function bill(args = {}) {
  known(args, ['work', 'there', 'pay', 'setup', 'designs', 'picks']);
  const { work = 5, there = true, pay = 40, setup = 'skill', designs, picks } = args;
  checkJob(work, there);
  if (!(Number.isFinite(pay) && pay >= 0)) throw new RangeError('pay: USD an hour, 0 or more');
  const col = typeof setup === 'string' ? (Object.hasOwn(COLUMNS, setup) ? COLUMNS[setup] : null) : setup;
  if (!col || typeof col !== 'object') throw new RangeError(`setup: one of ${SETUP_IDS.join(', ')}, or a column`);
  if (designs !== undefined && (designs === null || typeof designs !== 'object')) throw new TypeError('designs: the five switches by their ids');
  for (const [k, v] of Object.entries(designs ?? {})) if (!DESIGN_IDS.includes(k) || (v !== undefined && typeof v !== 'boolean')) throw new RangeError(`designs: no switch ${k} = ${v}`);
  const o = optionsOf(picksOf(picks)), key = col.base ?? keyOf(designs);
  if (!/^[01]{5}$/.test(key)) throw new RangeError('base: a state of the five switches, 5 digits of 0 and 1');
  const row = { setup: typeof setup === 'string' ? setup : 'column', designs: key,work, there, pay, state: 'ok', mark: null, lineBetween: null, why: null, ...EMPTY };
  if (col.values === null) return { ...row, state: 'open', why: 'the column\'s values wait' };
  const bad = unsourced(col);
  if (bad.length) return { ...row, state: 'refused', why: `a cell with no source, or no name of the ledger: ${bad.join(', ')}` };
  const W = Math.round(work * 1e6), d = dOf(key), s = sumsOf(col, W, there, d, o);
  if (s.stop) return { ...row, state: 'outside', mark: 'outside', why: s.stop };
  const L = s.L, x = finish(L, there, d, W / 1e6, o, pay), r = x.r;
  if (col.set || col.add || col.out) {              // a column that is not a state of the ledger
    // a job has one session or more; a claim that grows with the job comes to less than one on a small job
    const no = refuse({ f: x.f, n: x.n, cls: col.claims, sessions: Math.max(1, L.sessions ?? 1), ...x.handed }, W);
    if (no.length) return { ...row, state: 'refused', mark: s.mark, why: no.join('; ') };
  }
  return { ...row, mark: s.mark, lineBetween: s.lineBetween, tokensUsd: r.usd, time: r.clock, humanLoad: x.humanLoad, humanUsd: x.humanLoad * pay / 60, bill: x.bill,
    rightAtCheckin: r.right, checkins: r.k, again: r.again, redo: L.redo,
    parts: { usd: L.usd, clock: L.clock, waits: L.waits, his: L.his, look: r.look, fix: x.fix, sharedSwitch: x.sharedSwitch, n: x.n, f: x.f, gave: x.G, own: x.own, nWork: x.nWork, k1: r.k1, capped: x.capped } };
}

// The four columns of one job: what a page prints.
function bills(args = {}) {
  known(args, ['work', 'there', 'pay', 'designs', 'picks']);
  const { work = 5, there = true, pay = 40, designs, picks } = args;
  const setups = {};
  for (const id of SETUP_IDS) setups[id] = bill({ work, there, pay, setup: id, designs, picks });
  return { work, there, pay, designs: setups.skill.designs, setups };
}

// A design's own term beside the state with that design off, before the rule of the check-ins: tokensUsd, time (the job's clock with the human's
// waits, minutes), humanLoad (the human's minutes outside the check-ins). own: R's figure for the design alone at R's four jobs, null at another
// job and for design 5. change: the state with the design off (the four others on) less the level. gap: change less own, null where it is within
// R's printed digit (half of the last digit, per design).
const TOL = { usd: { 1: 0.005, 2: 0.005, 3: 0.005, 4: 0.005 }, clock: { 1: 0.5, 2: 0.05, 3: 0.005, 4: 0.5 }, his: { 1: 0.05, 2: 0.05, 3: 0.05, 4: 0.5 } };
function termOf(args = {}) {
  known(args, ['work', 'there', 'design', 'picks']);
  const { work = 5, there = true, design, picks } = args;
  checkJob(work, there);
  const k = DESIGN_IDS.indexOf(design) + 1;
  if (!k) throw new RangeError(`design: one of ${DESIGN_IDS.join(', ')}`);
  const o = optionsOf(picksOf(picks)), W = Math.round(work * 1e6);
  const a = sumsOf(COLUMNS.skill, W, there, dOf('11111'), o), b = sumsOf(COLUMNS.skill, W, there, dOf(keyOf({ [design]: false })), o);
  const row = { design, work, there, state: 'ok', mark: null, why: null, own: null, change: null, gap: null };
  if (a.stop) return { ...row, state: 'outside', mark: 'outside', why: a.stop };
  const change = { tokensUsd: b.L.usd - a.L.usd, time: b.L.clock - a.L.clock, humanLoad: b.L.his - a.L.his };
  const j = JOBS.find((x) => WORK[x] === W && THERE[x] === there);
  const own = j && k < 5 ? { tokensUsd: RFIG[k].usd[j], time: RFIG[k].clock[j], humanLoad: RFIG[k].his[j] } : null;
  const far = (x, t) => (Math.abs(x) > t + 1e-9 ? x : null);
  const gap = own && { tokensUsd: far(change.tokensUsd - own.tokensUsd, TOL.usd[k]), time: far(change.time - own.time, TOL.clock[k]), humanLoad: far(change.humanLoad - own.humanLoad, TOL.his[k]) };
  return { ...row, mark: a.mark, own, change, gap };
}

// A log's content from the counts the replay hands in. fresh: the tokens the sessions took in, counted once; sessions: the main one and its agents;
// compactions: theirs. Less each session's start context and the context a session starts from again after a compaction: million tokens, or null
// for a log no larger than those.
const START_TOKENS = 37292;             // ledger-1.md:40
const AFTER_COMPACTION_TOKENS = 27904;  // ledger-1.md:44
function contentOf(args = {}) {
  known(args, ['fresh', 'sessions', 'compactions']);
  const { fresh, sessions, compactions } = args;
  if (!(Number.isFinite(fresh) && fresh >= 0)) throw new RangeError('fresh: tokens, a number of 0 or more');
  if (!(Number.isInteger(sessions) && sessions >= 1)) throw new RangeError('sessions: a whole number of 1 or more');
  if (!(Number.isInteger(compactions) && compactions >= 0)) throw new RangeError('compactions: a whole number of 0 or more');
  const content = fresh - sessions * START_TOKENS - compactions * AFTER_COMPACTION_TOKENS;
  return content > 0 ? content / 1e6 : null;
}

// A job's work from a log's content. content: million tokens the sessions took in, counted once. The ledger has the work done again as a share of
// the work, per state and job, so content = work x (1 + that share); the share moves with the job between R's two rows, and the work is found by
// halving. setup: the setup the log ran under, 'skill' or 'noskill'.
function workOf(content, setup = 'skill', there = true, picks) {
  if (!(Number.isFinite(content) && content > 0)) throw new RangeError('content: million tokens, a number over 0');
  if (setup !== 'skill' && setup !== 'noskill') throw new RangeError('setup: skill or noskill');
  if (typeof there !== 'boolean') throw new TypeError('there: true or false');
  const col = COLUMNS[setup], d = dOf(col.base ?? '11111'), o = optionsOf(picksOf(picks));
  const share = (M) => sumsOf(col, Math.round(Math.min(RANGE[1], Math.max(RANGE[0], M)) * 1e6), there, d, o).L.redo;
  let lo = content / (1 + Math.max(share(RANGE[0]), share(RANGE[1]), share(1), share(5), share(16))), hi = content;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (mid * (1 + share(mid)) < content) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
return { README_RIGHT, FLAT, riseAt, DATA, GUESS, MODEL_PRICE, HISTORY_PRICE, WRITE_PRICE, OUTPUT_PRICE, QUESTIONS, AGAIN, PLAN, RUN, WORK_TOKENS, REVIEW_SIZE, WORTH, FACTORS, SETUP_IDS, SETUP_NAMES, PLAIN_FULL, PLAIN_SIZES, plainAt, SETUPS, QUESTION_COUNT, A_MIN, REDO_SIZE, modelPrice, priceOf, redoRate, wrongRate, askedRate, evaluate, hourOf, REDONE, questionsOf, resultOf, setupsWith, compute, DESIGNS, RFIG, R_JOBS, RANGE, ONE_SESSION_SIZES, DESIGN_IDS, PICKS, keyOf, designsOf, F_PLAN, rule, cell, COLUMNS, unsourced, refuse, bill, bills, termOf, START_TOKENS, AFTER_COMPACTION_TOKENS, contentOf, workOf };
})();

modules['log-core.mjs'] = (() => {
// log-core.mjs: reads one Claude Code log (a .jsonl under ~/.claude/projects) and returns its numbers.
// No import, no network, no file access: a browser and a script run the same code, and the caller hands in the lines.
//
//   readSession(lines, options) -> {
//     model,                 the model of most of its replies
//     start, end,            milliseconds since 1970, null in a log with no time
//     agentId,               the agent this log belongs to, null for a main session
//     calls:       [{ t, model, context, fresh, cacheWrite, cacheRead, output, cacheWrite1h, id, tools }]
//     compactions: [{ t, before, after, trigger }]
//     agentCalls:  [{ t, type, description, id, agentId }]
//     humanMessages: [{ t }] what a person typed, in the order of time, also what they typed while a call was running
//   }
//
// A call is one reply of the model. context = fresh + cacheWrite + cacheRead: the tokens sent for it.
// fresh: sent with no cache. cacheWrite: sent and stored (cacheWrite1h of them for an hour). cacheRead: history sent again.
// A reply stands on several lines of the log, one per block, with one message id and one usage: it counts once.
// tools: the names of the tools the reply called, [{ name }]; with { targets: true } also the file or command it named,
// which is text of the log: leave it out of anything you publish.
//
// A log of 80 MB: createReader() takes a line at a time, so the caller need not hold the file as one string.

const time = (o) => { const t = Date.parse(o.timestamp); return Number.isFinite(t) ? t : null; };
const count = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

// What a tool call named, in a few words: a file's name without its folders, or the start of a command.
function targetOf(input) {
  if (!input || typeof input !== 'object') return '';
  const file = input.file_path ?? input.notebook_path;
  if (typeof file === 'string') return file.split(/[\\/]/).pop();
  const words = input.pattern ?? input.description ?? input.command ?? input.query ?? input.url ?? input.skill ?? '';
  return String(words).split('\n')[0].slice(0, 80);
}

// Whether a user line is a message a person typed. Newer logs say so (origin.kind); in older ones it is a text that is
// no tool result, no summary, no note of the program and no tag such as <task-notification>.
function isHuman(o) {
  if (o.isMeta || o.isCompactSummary || o.isSidechain || o.agentId) return false;
  if (o.origin?.kind) return o.origin.kind === 'human';
  const c = o.message?.content;
  const text = typeof c === 'string' ? c : Array.isArray(c) && c.every((b) => b.type !== 'tool_result') ? c.find((b) => b.type === 'text')?.text : null;
  return typeof text === 'string' && text.trim() !== '' && !/^\s*<[a-z-]+>/.test(text) && !/^\s*\[(SYSTEM|Request interrupted)/.test(text);
}

function createReader({ targets = false } = {}) {
  const calls = new Map();      // message id -> call
  const agents = new Map();     // tool_use id -> agent call
  const compactions = [];
  const humanMessages = [];
  let start = null, end = null, agentId = null, main = false, bad = 0, lines = 0;

  const seenAt = (t) => {
    if (t === null) return;
    if (start === null || t < start) start = t;
    if (end === null || t > end) end = t;
  };

  function assistant(o, t) {
    const m = o.message;
    if (!m || m.model === '<synthetic>') return;
    if (o.isSidechain || o.agentId) agentId ??= o.agentId ?? null; else main = true;
    const id = m.id ?? o.uuid ?? `line-${lines}`;
    let call = calls.get(id);
    if (m.usage) {
      const u = m.usage;
      const fresh = count(u.input_tokens), cacheWrite = count(u.cache_creation_input_tokens), cacheRead = count(u.cache_read_input_tokens);
      if (!call) {
        call = { t, model: m.model ?? 'unknown', context: 0, fresh: 0, cacheWrite: 0, cacheRead: 0, output: 0, cacheWrite1h: 0, id, tools: [] };
        calls.set(id, call);
      }
      Object.assign(call, { context: fresh + cacheWrite + cacheRead, fresh, cacheWrite, cacheRead,
        output: Math.max(call.output, count(u.output_tokens)), cacheWrite1h: count(u.cache_creation?.ephemeral_1h_input_tokens) });
    }
    for (const b of Array.isArray(m.content) ? m.content : []) {
      if (b.type !== 'tool_use') continue;
      call?.tools.push(targets ? { name: b.name, target: targetOf(b.input) } : { name: b.name });
      if (b.name === 'Agent' || b.name === 'Task') {
        agents.set(b.id, { t, type: b.input?.subagent_type ?? 'general-purpose', description: b.input?.description ?? '', id: b.id, agentId: null });
      }
    }
  }

  function push(line) {
    lines += 1;
    // A cheap look first: most bytes of a log are in lines this reader does not use.
    const usage = line.includes('"usage"'), boundary = line.includes('"compact_boundary"');
    const queued = line.includes('"queued_command"');
    const user = !usage && !boundary && !queued && line.includes('"type":"user"');
    if (!usage && !boundary && !user && !queued) return;
    if (user && line.includes('"tool_use_id"') && !line.includes('"toolUseResult"')) return;
    let o;
    try { o = JSON.parse(line); } catch { bad += 1; return; }
    const t = time(o);
    if (o.type === 'assistant') { seenAt(t); assistant(o, t); return; }
    if (o.type === 'system' && o.subtype === 'compact_boundary') {
      seenAt(t);
      const c = o.compactMetadata ?? {};
      compactions.push({ t, before: c.preTokens ?? null, after: c.postTokens ?? null, trigger: c.trigger ?? null });
      return;
    }
    // Typed while a call was running: it stands as an attachment, and no user line repeats it.
    if (o.type === 'attachment' && o.attachment?.type === 'queued_command') {
      const a = o.attachment;
      if (a.origin?.kind !== 'human' || a.isMeta || o.isSidechain || o.agentId) return;
      const typed = time(a) ?? t;
      seenAt(typed);
      humanMessages.push({ t: typed });
      return;
    }
    if (o.type !== 'user') return;
    seenAt(t);
    const started = o.toolUseResult?.agentId;
    if (started) {
      for (const b of Array.isArray(o.message?.content) ? o.message.content : []) {
        const a = agents.get(b.tool_use_id);
        if (a) a.agentId = started;
      }
    } else if (isHuman(o)) humanMessages.push({ t });
  }

  function done() {
    const list = [...calls.values()].filter((c) => c.context + c.output > 0);
    const perModel = {};
    for (const c of list) perModel[c.model] = (perModel[c.model] ?? 0) + 1;
    const model = Object.keys(perModel).sort((a, b) => perModel[b] - perModel[a])[0] ?? null;
    humanMessages.sort((a, b) => a.t - b.t);
    return { model, start, end, agentId: main ? null : agentId, calls: list, compactions, agentCalls: [...agents.values()], humanMessages, lines, bad };
  }

  return { push, done };
}

function readSession(lines, options) {
  const reader = createReader(options);
  for (const line of lines) if (line) reader.push(line);
  return reader.done();
}

// The totals of a list of calls, of one log or of several. `seen`, a Set the caller keeps, leaves out a reply that an
// earlier log already held: a resumed session copies the replies it starts from.
function sumCalls(calls, seen = new Set()) {
  const s = { calls: 0, sent: 0, fresh: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 };
  for (const c of calls) {
    if (c.id !== undefined) { if (seen.has(c.id)) continue; seen.add(c.id); }
    s.calls += 1; s.sent += c.context; s.fresh += c.fresh; s.cacheWrite += c.cacheWrite; s.cacheWrite1h += c.cacheWrite1h ?? 0;
    s.cacheRead += c.cacheRead; s.output += c.output;
  }
  return s;
}
return { createReader, readSession, sumCalls };
})();

modules['parts.mjs'] = (() => {
// parts.mjs: what the page's scripts share: formats, the header, the theme and the bar chart.

const REPO = 'https://github.com/albert0703/affordable-agent-swarm';

// ---- numbers for the eye ----

const cut = (x, d) => x.toFixed(d).replace(/\.0+$/, '');
function tokens(n) {                     // a count of tokens: 950, 12k, 1.4M, 2.7B
  const a = Math.abs(n);
  if (a < 1000) return String(Math.round(n));
  if (a < 999500) return `${cut(n / 1e3, a < 9950 ? 1 : 0)}k`;
  if (a < 999.5e6) return `${cut(n / 1e6, a < 99.5e6 ? 1 : 0)}M`;
  return `${cut(n / 1e9, a < 99.5e9 ? 1 : 0)}B`;
}
function usd(x) {
  const a = Math.abs(x);
  if (a < 0.005) return '$0.00';
  if (a < 100) return `$${x.toFixed(2)}`;
  return `$${Math.round(x).toLocaleString('en-US')}`;
}
function minutes(m) {
  if (m < 1) return `${Math.round(m * 60)} s`;
  if (m < 90) return `${Math.round(m)} min`;
  if (m < 60 * 48) return `${cut(m / 60, m < 600 ? 1 : 0)} h`;
  return `${cut(m / 1440, m < 14400 ? 1 : 0)} days`;
}
const percent = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
const count = (n) => Math.round(n).toLocaleString('en-US');

// ---- the page's frame ----

// An element: el('a', { class: 'x', href: '#' }, 'text', child). Text goes in as text, never as HTML.
function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...children.flat().filter((c) => c !== null && c !== undefined));
  return e;
}

const LINKS = [['#bill', 'The bill'], ['#log', 'Your log']];   // in the page's order

// Fills <header id="top">: the page's name, its parts, GitHub and the button for the theme.
function header() {
  const top = document.getElementById('top');
  top.className = 'wrap top';
  const theme = el('button', { type: 'button', 'aria-label': 'Switch between light and dark' }, 'Light / dark');
  theme.addEventListener('click', () => {
    const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark');
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', document.documentElement.dataset.theme); } catch { /* a page from a folder may have no storage */ }
    repaint();
  });
  top.replaceChildren(
    el('a', { class: 'name', href: '#top' }, 'affordable-agent-swarm', el('small', {}, 'a Claude Code plugin')),
    el('nav', { 'aria-label': 'Parts of the page' }, LINKS.map(([href, text]) => el('a', { href }, text)), el('a', { href: REPO }, 'GitHub')),
    theme,
  );
}
try { const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t; } catch { /* no storage */ }

// ---- drawing ----

const painters = new Set();
// Calls draw() now, and again when the size of `node` or the theme changes.
function onPaint(node, draw) {
  painters.add(draw);
  new ResizeObserver(() => draw()).observe(node);
  return draw;
}
function repaint() { for (const draw of painters) draw(); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint);

function colour(name) { return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim(); }

// Sizes a canvas to its box in device pixels and returns its context in CSS pixels.
function sheet(canvas, w = canvas.clientWidth, h = canvas.clientHeight) {
  const dpr = Math.min(3, globalThis.devicePixelRatio || 1);
  const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h, dpr };
}

// The bars: one per reply, as tall as its context; the tip is what was new. bars: [{ context, fresh }].
// x, y, w, h: the box; max: the context at full height; slots: how many replies the width stands for;
// lit: replies drawn in ink, the rest in the pale colour. More replies than pixels: a bar is the mean of its replies.
// Returns { at(x) -> index, xOf(index) }.
function bars(g, list, { x = 0, y = 0, w, h, max, slots = list.length, lit = list.length, colours, dpr = 1 }) {
  const c = colours ?? { hist: colour('hist'), new: colour('new'), off: colour('hist-off') };
  const per = Math.max(1, Math.ceil(slots / (w * dpr / 2)));
  const n = Math.ceil(slots / per), bw = w / n;
  const snap = (v) => Math.round(v * dpr) / dpr;
  const gap = bw >= 5 ? 1.5 : bw >= 2.5 ? 1 : bw >= 1.4 ? 0.5 : 0;
  for (let i = 0; i * per < list.length; i++) {
    let ctx = 0, fresh = 0, k = 0;
    for (let j = i * per; j < Math.min(list.length, (i + 1) * per); j++) { ctx += list[j].context; fresh += list[j].fresh; k++; }
    ctx /= k; fresh /= k;
    const x0 = snap(x + i * bw), x1 = Math.max(x0 + 1 / dpr, snap(x + (i + 1) * bw - gap));
    const top = snap(y + h - Math.min(1, ctx / max) * h);
    const on = i * per < lit;
    g.fillStyle = on ? c.hist : c.off;
    g.fillRect(x0, top, x1 - x0, y + h - top);
    if (on) {
      const tip = Math.min(y + h - top, Math.max(2, fresh / max * h));
      g.fillStyle = c.new;
      g.fillRect(x0, top, x1 - x0, tip);
    }
  }
  return { at: (px) => Math.max(0, Math.min(list.length - 1, Math.floor((px - x) / w * slots))), xOf: (i) => x + (i + 0.5) / slots * w };
}
return { REPO, tokens, usd, minutes, percent, count, el, header, onPaint, repaint, colour, sheet, bars };
})();

modules['replay-core.mjs'] = (() => {
// replay-core.mjs: what the replay of a log says, from the numbers log-core.mjs reads; compare() sets them beside two rows
// of the calculation, which its caller gives it. No page, no network.
//
// A reply sends its context: a part the session had sent before (again) and a part that is new (fresh).
// again = cacheRead + cold. cold: history that was no longer in the cache, so it was stored again at the price of new text.

// Anthropic's list price, USD per million tokens, read 2026-12-22 at https://platform.claude.com/docs/en/about-claude/pricing
// input, output, a read from the cache. A write to the cache costs 1.25 x input for five minutes and 2 x input for an hour.
const P = (input, output, read) => ({ input, output, read });
const PRICES = {
  'Fable 5.2': P(8, 40, 0.2), 'Fable 5.1': P(10, 50, 0.25), 'Fable 5': P(10, 50, 1),
  'Opus 5.6': P(4, 20, 0.2), 'Opus 5.5': P(4, 20, 0.2), 'Opus 5': P(5, 25, 0.5), 'Opus 4.8': P(5, 25, 0.5), 'Opus 4.7': P(5, 25, 0.5),
  'Opus 4.6': P(5, 25, 0.5), 'Opus 4.5': P(5, 25, 0.5), 'Opus 4.1': P(15, 75, 1.5), 'Opus 4': P(15, 75, 1.5),
  'Sonnet 5.6': P(2, 10, 0.1), 'Sonnet 5.5': P(2, 10, 0.1), 'Sonnet 5': P(2, 10, 0.2), 'Sonnet 4.6': P(3, 15, 0.3), 'Sonnet 4.5': P(3, 15, 0.3), 'Sonnet 4': P(3, 15, 0.3),
  'Haiku 5.5': P(0.1, 0.5, 0.01), 'Haiku 4.5': P(1, 5, 0.1),
};
const HAIKU_LONG = P(0.5, 2.5, 0.05);           // Haiku 5.5 for a prompt over 100,000 tokens

// The name in PRICES of a model id such as claude-opus-5-6 or claude-sonnet-4-5-20250929; null when the list has none.
function modelName(id) {
  const m = /(opus|fable|mythos|sonnet|haiku)-(\d)(?:-(\d{1,2})(?!\d))?/.exec(String(id));
  if (!m) return null;
  const family = m[1] === 'mythos' ? 'Fable' : m[1][0].toUpperCase() + m[1].slice(1);
  const name = `${family} ${m[2]}${m[3] && m[3] !== '0' ? `.${m[3]}` : ''}`;
  return name in PRICES ? name : null;
}

const ZERO = P(0, 0, 0);
function priceOf(call) {
  const name = modelName(call.model);
  if (!name) return ZERO;
  return name === 'Haiku 5.5' && call.context > 100000 ? HAIKU_LONG : PRICES[name];
}

// The replies of one session, each with what was new, what was sent again, and its price in USD by kind.
function replies(session) {
  const cuts = session.compactions.map((c) => c.t).filter((t) => t !== null);
  let cut = 0, before = null, at = null, life = 5;
  return session.calls.map((c, i) => {
    let starts = i === 0;
    while (cut < cuts.length && c.t !== null && cuts[cut] <= c.t) { cut++; starts = true; }
    const again = i === 0 ? 0 : starts ? c.cacheRead : Math.max(Math.min(c.context, before), c.cacheRead);
    // The history was no longer in the cache when more time passed than it is kept: an hour, or five minutes.
    const pause = i > 0 && c.t !== null && at !== null && c.t - at > life * 60000;
    before = c.context; at = c.t ?? at;
    if (c.cacheWrite) life = c.cacheWrite1h ? 60 : 5;
    const fresh = c.context - again, cold = Math.max(0, again - c.cacheRead), read = again - cold;
    const p = priceOf(c), stored = c.cacheWrite + c.fresh;
    // What the tokens not read from the cache cost, on average for this reply.
    const w = stored ? ((c.cacheWrite - c.cacheWrite1h) * 1.25 + c.cacheWrite1h * 2 + c.fresh) * p.input / stored : p.input * 1.25;
    // The first reply may read its start text from an earlier session's cache.
    const freshUsd = i === 0 ? c.cacheRead * p.read + stored * w : fresh * w;
    const usd = { fresh: freshUsd / 1e6, read: read * p.read / 1e6, cold: cold * w / 1e6, output: c.output * p.output / 1e6 };
    return { t: c.t, model: c.model, context: c.context, output: c.output, tools: c.tools ?? [], starts, pause, fresh, again, cold, read, usd,
      cost: usd.fresh + usd.read + usd.cold + usd.output, rate: { write: w, read: p.read } };
  });
}

const COLD = 20000;                      // fewer tokens than this stored again is no cold cache, but a small change of the start; the author's guess

function add(list) {
  const s = { calls: list.length, sent: 0, fresh: 0, again: 0, cold: 0, output: 0, coldTimes: 0, usd: { fresh: 0, read: 0, cold: 0, output: 0 }, cost: 0, top: 0 };
  for (const r of list) {
    s.sent += r.context; s.fresh += r.fresh; s.again += r.again; s.cold += r.cold; s.output += r.output; s.cost += r.cost;
    if (r.cold >= COLD) s.coldTimes++;
    if (r.context > s.top) s.top = r.context;
    for (const k in s.usd) s.usd[k] += r.usd[k];
  }
  return s;
}

const HANDOVER = 4000;                  // tokens a session writes for the next one at a cut; the author's guess

// The same replies with a new session each time the context would pass `limit`: what each reply added stays the log's own.
// A new session starts with `start` tokens, `stored` of them not in the cache. A compaction the log had after such a cut
// is left out: the cut took its place. A cut the log did not have costs one more reply of the model at work, which reads
// the session, as cold as the log's reply found it, and writes HANDOVER tokens; where the log goes on with another model,
// the one before the cut does this from its own cache, unless a pause emptied it. Returns the replies and their sums;
// `reread` is what the added replies read, and it is in `sent`.
function heldAt(list, limit, start, stored = start) {
  let ctx = 0, real = 0, cuts = 0, replaced = 0, handover = 0, reread = 0, last = null;
  const out = list.map((r, i) => {
    let fresh = r.fresh, begins = false, cold = null;
    if (i === 0 || (r.starts && !last)) ctx = r.context;
    else if (r.starts) { fresh = 0; replaced++; handover -= last.usd; reread -= last.sent; last = null; if (r.pause) cold = ctx; }
    else {
      const next = Math.max(fresh, ctx + r.context - real);
      if (next > limit && start + fresh < next) {
        const by = list[i - 1], other = by.model !== r.model, rate = other ? by.rate : r.rate;
        const gone = r.again && !(other && !r.pause) ? r.cold * Math.min(1, ctx / r.again) : 0;
        last = { usd: (gone * rate.write + (ctx - gone) * rate.read + HANDOVER * priceOf(by).output) / 1e6, sent: ctx };
        handover += last.usd; reread += last.sent;
        ctx = start + fresh; fresh += stored; begins = true; cuts++;
      } else ctx = next;
    }
    real = r.context;
    const again = ctx - fresh;
    cold ??= r.again && !begins ? r.cold * Math.min(1, again / r.again) : 0;
    const cost = i === 0 ? r.cost : (fresh * r.rate.write + (again - cold) * r.rate.read + cold * r.rate.write) / 1e6 + r.usd.output;
    return { context: ctx, fresh, again, cold, output: r.output, begins, cost };
  });
  return { list: out, cuts, extra: cuts - replaced, handover, reread, sent: reread + out.reduce((n, r) => n + r.context, 0), cost: handover + out.reduce((n, r) => n + r.cost, 0) };
}

// The context past which a log counts as long under a limit: the limit. Where the logs compact at the limit by themselves,
// a tenth more: a compaction set there comes a little before or after it, and cutting there would move the place of the
// cut and not change how long a session runs. at: selfCut() of the logs that are judged together.
const PAST = 1.1;
const markAt = (at, limit) => (at > limit / PAST && at <= limit * PAST ? limit * PAST : limit);
// The median context at which the logs were compacted by themselves, not by hand; null when none was.
const selfCut = (logs, from) => median(logs.flatMap((l) => l?.compactions ?? []).filter((c) => c.trigger !== 'manual' && c.before > 0 && (c.t ?? Infinity) >= from).map((c) => c.before));
// The same for a script that has logs (as readSession gives them) and no analysis. from: earlier compactions do not count.
const longFrom = (logs, limit, from = -Infinity) => markAt(selfCut(logs, from), limit);

// A replay a = analyse(...) with its sessions held at `limit`, the main session and each agent. Only a session past
// `mark` changes.
function hold(a, limit) {
  const { start, stored } = a.start, mark = markAt(a.selfCut, limit);
  const each = [a.main, ...a.agents].map((list) => {
    const passes = list.some((r) => r.context > mark);
    return { passes, ...heldAt(list, passes ? limit : Infinity, Math.max(start, list[0]?.context ?? 0), stored) };
  });
  const sum = (k) => each.reduce((n, h) => n + h[k], 0);
  const sent = sum('sent'), cost = sum('cost');
  return { limit, mark, list: each[0].list, each, sent, cost, reread: sum('reread'), extra: sum('extra'), passed: each.filter((h) => h.passes).length,
    saved: a.totals.sent ? 1 - sent / a.totals.sent : 0, savedCost: a.totals.cost ? 1 - cost / a.totals.cost : 0 };
}

// The limits from 100k to 500k in steps of 10k.
const LIMITS = Array.from({ length: 41 }, (_, i) => 100000 + i * 10000);

// What one reply of the main session pays to send its history again, at the price of a read from the cache: the second
// reply, the first that has a history, and the reply with the longest context. Null for a session of one reply.
function historyPrice(a) {
  const of = (r) => ({ context: r.context, usd: r.again * r.rate.read / 1e6 });
  if (a.main.length < 2) return { first: null, longest: null };
  return { first: of(a.main[1]), longest: of(a.main.reduce((m, r) => (r.context > m.context ? r : m), a.main[1])) };
}

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

const SITTING = 20 * 60000;                     // a longer step between two typed messages starts a new sitting

// Runs of the human's messages with less than 20 minutes between two, as calc-core.mjs counts a sitting.
function sittings(messages) {
  let n = 0, last = null;
  for (const { t } of messages) { if (t === null) continue; if (last === null || t - last > SITTING) n++; last = t; }
  return n;
}

// An agent call of this plugin: of a type agent-swarm:, or flagged so by bare(), which leaves the type out.
const isOwn = (c) => c.own === 'yes' || (typeof c.type === 'string' && c.type.startsWith('agent-swarm:'));

// A session without the text of its log: times, counts, the model names of the price list and, per agent call, whether it
// names its log and whether it is this plugin's. A caller that writes a session to a file takes this.
function bare(session) {
  const call = ({ t, model, context, fresh, cacheWrite, cacheRead, output, cacheWrite1h }) => ({ t, model: modelName(model) ? model.match(/(opus|fable|mythos|sonnet|haiku)-[\d-]+/)[0] : 'unknown', context, fresh, cacheWrite, cacheRead, output, cacheWrite1h });
  return { start: session.start, end: session.end, calls: session.calls.map(call),
    compactions: session.compactions.map(({ t, before, after, trigger }) => ({ t, before, after, trigger: trigger === 'manual' ? 'manual' : 'auto' })),
    agentCalls: session.agentCalls.map((c) => ({ t: c.t, agentId: c.agentId ? 'yes' : null, own: isOwn(c) ? 'yes' : null })), humanMessages: (session.humanMessages ?? []).map(({ t }) => ({ t })) };
}

// session: of the main log; agents: the sessions of its agents' logs, when the reader gave them.
function analyse(session, agents = []) {
  const main = replies(session);
  const lists = agents.map((a) => replies(a));
  const flat = [main, ...lists].flat();
  const totals = add(flat);
  const raw = { cacheWrite: 0, cacheRead: 0, input: 0 };
  for (const s of [session, ...agents]) for (const c of s.calls) { raw.cacheWrite += c.cacheWrite; raw.cacheRead += c.cacheRead; raw.input += c.fresh; }
  // What a new session starts with: the context this log's replies had right after a compaction, else its first context.
  const after = flat.filter((r) => r.starts && r.again > 0);
  const own = after.length ? median(after.map((r) => r.context)) : main[0]?.context ?? 0;
  const start = { start: own, stored: after.length ? median(after.map((r) => r.fresh)) : own, fromLog: after.length > 0 };
  const names = [...new Set([session, ...agents].flatMap((s) => s.calls.map((c) => modelName(c.model))))];
  // The agents the logs started; an older log does not name their logs, so there a call counts as one.
  const calls = [session, ...agents].flatMap((s) => s.agentCalls), named = calls.filter((c) => c.agentId).length;
  // For workingMinutes(): the times of the main session and of each agent's. For sittingsSpan(): when the person typed.
  const times = [session, ...agents].flatMap((s) => [s.start, s.end, ...[s.calls, s.agentCalls, s.humanMessages ?? []].flatMap((list) => list.map((x) => x.t))])
    .filter((t) => t !== null).sort((x, y) => x - y);
  const typed = (session.humanMessages ?? []).map((m) => m.t).filter((t) => t !== null);
  return {
    main, agents: lists, totals, raw, start,
    minutes: session.start !== null ? (Math.max(session.end, ...agents.map((a) => a.end ?? 0)) - session.start) / 60000 : 0,
    compactions: session.compactions, agentCalls: session.agentCalls,
    compactionCount: [session, ...agents].reduce((n, s) => n + s.compactions.length, 0),
    compactedAt: median([session, ...agents].flatMap((s) => s.compactions.map((c) => c.before)).filter((x) => x > 0)),
    selfCut: selfCut([session, ...agents], -Infinity),
    left: median([session, ...agents].flatMap((s) => s.compactions.map((c) => c.after)).filter((x) => x > 0)),
    agentCallCount: calls.length, missing: Math.max(0, (named || (agents.length ? 0 : calls.length)) - agents.length),
    ownAgentCalls: calls.filter(isOwn).length, times, typed,
    humanMessages: session.humanMessages?.length ?? 0, sittings: sittings(session.humanMessages ?? []),
    models: names.filter(Boolean), unpriced: names.includes(null),
  };
}

// Whether a replay a = analyse(...) ran with this plugin: half or more of its agent calls are the plugin's, and one at least.
function ranWithSkill(a) {
  return a.ownAgentCalls >= 1 && 2 * a.ownAgentCalls >= a.agentCallCount;
}

// The clock of a replay in minutes, without its long pauses: its last time less its first, less each step between two
// neighbouring times of `gap` minutes or more. 0 with fewer than two times.
function workingMinutes(a, gap) {
  const { times } = a;
  if (times.length < 2) return 0;
  let pauses = 0;
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] >= gap * 60000) pauses += times[i] - times[i - 1];
  return (times.at(-1) - times[0] - pauses) / 60000;
}

// How long the person sat with the main session, in minutes: the sum over its sittings, as sittings() counts them, of the
// last typed message less the first. A sitting of one message adds 0.
function sittingsSpan(a) {
  let span = 0, first = null, last = null;
  for (const t of a.typed) {
    if (last === null) first = t;
    else if (t - last > SITTING) { span += last - first; first = t; }
    last = t;
  }
  return last === null ? 0 : (span + last - first) / 60000;
}

// The states of a row whose column has no figure yet. A row in another state than `ok` and these is outside the jobs.
const NO_COLUMN = ['open', 'refused'];
// Whether a row of the calculation holds figures. A row that names no state counts as one that does.
const hasFigures = (row) => Boolean(row) && (row.state ?? 'ok') === 'ok';

// What the five designs and the 250k limit save on one log, by two rows of the calculation for its job.
// log:   { cost, minutes, sent }: the log's tokens at list price (USD), its clock (minutes), tokens sent (M)
// held:  { cost, sent } of hold(a, 250000) on the log, or null
// ran:   the calculation's row for the setup the session ran in; other: its row for the side the log is set against
// pay:   USD an hour. ranWith: 'skill' or 'noskill', the setup of `ran`. unpriced: a model of the log has no list price.
//
// 1. The log gives the level of the side it ran on: its dollars of tokens and its clock.
// 2. His minutes are the rows', on the log's clock: a row's humanLoad times (the log's clock / the ran row's time), and on
//    the side it ran on no more than the log's clock.
// 3. A log that ran without the skill is first held at 250k: the ratio of the two rows is applied to the held log's dollars.
//    The limit's part (the log less the held log) and the designs' part (the held log less the other side) add up to the
//    saving on tokens. The clock is not held.
// 4. A log that ran with the skill: the ratio is applied to the log as it ran. What hold() finds on it is in no saved figure.
// 5. A count of tokens sent is given for the other side when the two rows carry `tokens`; no ratio of dollars stands for one.
//
// Returns { state, mark, ran, other, without, withThem, saved, limit }: `ran` is the log's side and `other` the side set
// against it, `without` and `withThem` the same two by what they hold, `saved` is `without` less `withThem`, under 0 where
// they cost more, and `limit` is { sent, usd, inSum }. A figure that cannot be had is null. When a row holds no figures the
// state is `open` or `outside`, `ran` holds the log's own, and `other`, `saved` and `mark` are null.
function compare({ log, held = null, ran, other, pay, ranWith, unpriced = false }) {
  const priced = !unpriced && log.cost > 0;
  const bill = (tokensUsd, humanLoad) => (tokensUsd === null || humanLoad === null ? null : tokensUsd + pay * humanLoad / 60);
  const inSum = ranWith === 'noskill' && held !== null;
  const limit = held === null ? null : { sent: log.sent - held.sent, usd: priced ? log.cost - held.cost : null, inSum };
  const asRan = { tokensUsd: priced ? log.cost : null, sent: log.sent, time: log.minutes, humanLoad: null, rightAtCheckin: null, bill: null };
  if (!hasFigures(ran) || !hasFigures(other)) {
    const state = [ran, other].some((row) => NO_COLUMN.includes(row?.state)) ? 'open' : 'outside';
    return { state, ran: asRan, other: null, saved: null, limit, mark: null };
  }

  const level = ran.time > 0 ? log.minutes / ran.time : null;
  const his = (row) => (level === null || row.humanLoad === null || row.humanLoad === undefined ? null : row.humanLoad * level);
  const ratio = (f) => (ran[f] > 0 && other[f] !== null && other[f] !== undefined ? other[f] / ran[f] : null);
  const kt = ratio('tokensUsd'), kc = ratio('time'), kn = ratio('tokens'), base = inSum ? held : log;
  asRan.humanLoad = his(ran) === null ? null : Math.min(his(ran), log.minutes);
  asRan.rightAtCheckin = ran.rightAtCheckin ?? null;
  asRan.bill = bill(asRan.tokensUsd, asRan.humanLoad);
  const set = { tokensUsd: priced && kt !== null ? base.cost * kt : null, sent: kn === null ? null : base.sent * kn,
    time: kc === null ? null : log.minutes * kc, humanLoad: his(other), rightAtCheckin: other.rightAtCheckin ?? null };
  set.bill = bill(set.tokensUsd, set.humanLoad);

  const [withThem, without] = ranWith === 'skill' ? [asRan, set] : [set, asRan];
  const less = (f) => (without[f] === null || withThem[f] === null ? null : without[f] - withThem[f]);
  const tokensUsd = less('tokensUsd');
  return { state: priced ? 'ok' : 'unpriced', mark: ran.mark ?? other.mark ?? null, ran: asRan, other: set, withThem, without, limit,
    saved: { bill: less('bill'), tokensUsd, sent: less('sent'), time: less('time'), humanLoad: less('humanLoad'),
      designsUsd: tokensUsd === null ? null : tokensUsd - (inSum ? limit.usd : 0) } };
}
return { PRICES, modelName, replies, COLD, HANDOVER, heldAt, longFrom, hold, LIMITS, historyPrice, sittings, bare, analyse, ranWithSkill, workingMinutes, sittingsSpan, compare };
})();

modules['sample.mjs'] = (() => {
// sample.mjs: one real session of Claude Code, which the page plays before a visitor opens one of their own.
// Written by site/make-sample.mjs, which states the rule of the draw and the seed: run it to write this file again.
// Times are milliseconds counted from the start of the session; the other numbers are token counts. No text of the log.
// STOCK: where Claude Code compacts with nothing changed, https://code.claude.com/docs/en/model-config, read 2026-12-22.
const STOCK = 367000;

const MODELS = ['fable-5-2', 'opus-5-5', 'sonnet-5-5'];

// A reply: [t, model, fresh, cacheWrite, cacheWrite1h, cacheRead, output]; its context is fresh + cacheWrite + cacheRead.
// A compaction: [t, context before, context after, how]. A typed message: t.
// An agent call: [t, whether it names its log, whether it is of a type of this plugin], each of the two 'yes' or null.
const session = (start, end, calls, compactions, agentCalls, typed) => ({
  start, end,
  calls: calls.map(([t, m, fresh, cacheWrite, cacheWrite1h, cacheRead, output]) => ({ t, model: MODELS[m], context: fresh + cacheWrite + cacheRead, fresh, cacheWrite, cacheRead, output, cacheWrite1h })),
  compactions: compactions.map(([t, before, after, trigger]) => ({ t, before, after, trigger })),
  agentCalls: agentCalls.map(([t, agentId, own]) => ({ t, agentId, own })),
  humanMessages: typed.map((t) => ({ t })),
});

function sampleSession() {
  return {
    name: 'A real session, picked by a seeded draw',
    main: session(1000, 25599736, [
[5567,0,2,17481,17481,28390,231],[13254,0,4,7213,7213,45871,898],[28585,0,2,20178,20178,53084,3024],[43284,0,2,16331,16331,73262,292],
[50166,0,2,460,460,89593,462],[52295,0,2,20480,20480,90053,225],[65303,0,2,16761,16761,110533,1621],[72222,0,2,3955,3955,127294,258],
[137247,0,2,2727,2727,131249,7107],[180396,0,2,22043,22043,133976,3357],[183017,0,2,7098,7098,156019,186],[259225,0,2,5504,5504,163117,7458],
[304193,0,2,40756,40756,168621,3720],[491070,0,2,10273,10273,209377,17403],[576781,0,2,32231,32231,219650,7267],[581403,0,2,8002,8002,251881,89],
[584087,0,2,3478,3478,259883,255],[621530,0,2,1067,1067,263361,3299],[714269,0,2,52068,52068,28390,9896],[739093,0,2,47512,47512,80458,2056],
[921774,0,2,23489,23489,127970,15775],[985657,0,2,17961,17961,151459,6875],[1001056,0,2,9587,9587,169420,722],[1005879,0,2,953,953,179007,236],
[1219068,0,2,7945,7945,179960,19776],[1266175,0,2,20659,20659,187905,8133],[1350576,0,2,9813,9813,208564,8054],[1418607,0,2,16983,16983,218377,7377],
[1460135,0,2,8294,8294,235360,3780],[1492328,0,2,4207,4207,243654,2646],[1540368,0,2,4095,4095,247861,3438],[1557444,0,2,3513,3513,251956,1580],
[1824662,0,2,1858,1858,255469,8219],[1839160,0,2,8809,8809,257327,513],[1851612,0,2,49636,49636,28390,1161],[1983192,0,2,12855,12855,78026,13214],
[2023128,0,2,17279,17279,90881,4902],[2096139,0,2,5252,5252,108160,9930],[2145976,0,2,11237,11237,113412,2673],[2207474,0,2,24816,24816,124649,5093],
[2220018,0,2,5451,5451,149465,510],[2253999,0,2,1353,1353,154916,6734],[2294489,0,2,7107,7107,156269,3602],[2377957,0,2,5332,5332,163376,25110],
[2530608,0,2,33751,33751,168708,4324],[2575251,0,2,5226,5226,202459,5734],[2611960,0,2,6005,6005,207685,2024],[2629697,0,2,2130,2130,213690,558],
[2636676,0,2,636,636,215820,643],[2834803,0,2,1308,1308,216456,9798],[2867171,0,2,11697,11697,217764,1086],[2877215,0,2,3844,3844,229461,3526],
[2922083,0,2,4604,4604,233305,2296],[2984586,0,2,694,694,240205,441],[2989064,0,2,598,598,240899,100],[3264612,0,2,3701,3701,241597,23170],
[3337861,0,2,46274,46274,28390,1439],[3431274,0,2,14126,14126,74664,9355],[3487378,0,2,14169,14169,88790,5079],[3493099,0,2,7866,7866,102959,120],
[3512435,0,2,3010,3010,110825,2145],[3551490,0,2,2315,2315,113835,6483],[3578033,0,2,7579,7579,116150,183],[3624139,0,2,2211,2211,123729,5170],
[3635771,0,2,5425,5425,125940,555],[3655076,0,2,782,782,131365,3585],[3669287,0,2,4546,4546,132147,178],[3701678,0,2,4962,4962,136693,3898],
[3712325,0,2,4161,4161,141655,415],[3715010,0,2,644,644,145816,1159],[3724697,0,2,1966,1966,146460,119],[3728737,0,2,1884,1884,148426,2105],
[3775659,0,2,2211,2211,150310,3445],[3841452,0,2,5463,5463,152521,28804],[4153422,0,2,39080,39080,157984,12833],[4228617,0,2,21791,21791,197064,7383],
[4238605,0,2,8068,8068,218855,5197],[4419831,0,2,7025,7025,226923,19942],[4575264,0,2,57162,57162,28390,5106],[4612389,0,2,34767,34767,85552,4719],
[4632071,0,2,14137,14137,120319,921],[4640609,0,2,12035,12035,134456,370],[4672294,0,2,3256,3256,146491,3147],[4767691,0,2,9585,9585,149747,8956],
[4893953,0,2,27579,27579,159332,13587],[4917643,0,2,15275,15275,186911,6367],[5023955,0,2,12098,12098,202186,8506],[5110762,0,2,10027,10027,214284,44530],
[5450182,0,2,77752,77752,28390,661],[5486610,0,2,15606,15606,106142,3663],[5524233,0,2,7759,7759,121748,4306],[5583465,0,2,21774,21774,129507,6183],
[5665016,0,2,9646,9646,151281,9503],[5811637,0,2,13176,13176,160927,18552],[5956040,0,2,46139,46139,174103,12159],[6013811,0,2,34274,34274,220242,4658],
[6056176,0,2,84868,84868,28390,565],[6170141,0,2,17364,17364,113258,15876],[6298374,0,2,27705,27705,130622,15396],[6387015,0,2,31583,31583,158327,6745],
[6529545,0,2,18567,18567,189910,12188],[6640828,0,2,82635,82635,28390,1129],[6960725,0,2,39434,39434,111025,34105],[6994656,0,2,42972,42972,150459,3519],
[7021540,0,2,5739,5739,193431,120],[7036068,0,2,4984,4984,199170,1960],[7043059,0,2,2318,2318,204154,193],[7101357,0,2,649,649,206472,25048],
[7341047,0,2,34463,34463,207121,18150],[7464905,0,2,82236,82236,28390,8383],[7479431,0,2,21923,21923,110626,1350],[7542400,0,2,2097,2097,132549,5443],
[7548790,0,2,7932,7932,134646,843],[7554137,0,2,1162,1162,142578,157],[7566871,0,2,3713,3713,143740,1592],[7632961,0,2,5910,5910,147453,5638],
[7683757,0,2,11766,11766,153363,8677],[7722288,0,2,10824,10824,165129,450],[7726822,0,2,618,618,175953,322],[7897430,0,2,21244,21244,176571,19281],
[7941792,0,2,29224,29224,197815,3465],[7970119,0,2,3752,3752,227039,3752],[8086488,0,2,23826,23826,230791,10761],[8103914,0,2,74643,74643,28390,665],
[8192533,0,2,22220,22220,103033,10587],[8282718,0,2,16668,16668,125253,9846],[8306035,0,2,12019,12019,141921,122],[8316634,0,2,16373,16373,153940,1091],
[8392721,0,2,5243,5243,170313,8485],[8400521,0,2,9803,9803,175556,343],[8420168,0,2,441,441,185359,6594],[8555388,0,2,7617,7617,185800,32485],
[8837448,0,2,36142,36142,193417,15187],[8883361,0,2,19179,19179,229559,1702],[8899299,0,2,4351,4351,248738,4951],[8933006,0,2,7410,7410,253089,1375],
[8949700,0,2,3954,3954,260499,2055],[8971754,0,2,62862,62862,28390,623],[8996604,0,2,18929,18929,91252,2620],[9084796,0,2,14951,14951,110181,8401],
[9152301,0,2,15809,15809,125132,10522],[9186233,0,2,10750,10750,140941,5908],[9238459,0,2,9244,9244,151691,776],[9244139,0,2,11289,11289,160935,121],
[9249068,0,2,14238,14238,172224,367],[9268347,0,2,1108,1108,186462,3126],[9300250,0,2,6658,6658,187570,3553],[9329406,0,2,15611,15611,194228,2950],
[9345516,0,2,28322,28322,209839,1103],[9353937,0,2,6304,6304,238161,121],[9363949,0,2,9208,9208,244465,1391],[9380010,0,2,3114,3114,253673,1257],
[9382622,0,2,3556,3556,256787,122],[9427547,0,2,2368,2368,260343,8445],[9463281,0,2,96285,96285,28390,1031],[9491340,0,2,23097,23097,124675,3517],
[9503655,0,2,13524,13524,147772,899],[9510842,0,2,1675,1675,161296,122],[9531968,0,2,10487,10487,162971,2149],[9543086,0,2,8098,8098,173458,1013],
[9545958,0,2,3224,3224,181556,225],[9549070,0,2,242,242,184780,228],[9567055,0,2,522,522,185022,1828],[9580480,0,2,1981,1981,185544,1977],
[9608602,0,2,2375,2375,187525,2464],[9619234,0,2,2728,2728,189900,528],[9622674,0,2,7040,7040,192628,121],[9695737,0,2,3993,3993,199668,8649],
[9711049,0,2,13929,13929,203661,462],[9734846,0,2,695,695,217590,2282],[9738123,0,2,6467,6467,218285,121],[9755797,0,2,2313,2313,224752,7745],
[9813255,0,2,9173,9173,227065,3541],[9840682,0,2,4182,4182,236238,1062],[9914373,0,2,1291,1291,240420,6760],[9952359,0,2,10567,10567,241711,5296],
[9969960,0,2,5732,5732,252278,5803],[10025810,0,2,57844,57844,28390,689],[10078996,0,2,21017,21017,86234,5535],[10090806,0,2,5768,5768,107251,844],
[10096590,0,2,2447,2447,113019,181],[10154039,0,2,7661,7661,115466,6236],[10162760,0,2,7240,7240,123127,268],[10222509,0,2,17239,17239,130367,5398],
[10260140,0,2,7192,7192,147606,5715],[10283917,0,2,11350,11350,154798,2035],[10311068,0,2,2482,2482,166148,3935],[10347650,0,2,6257,6257,168630,2064],
[10359333,0,2,7049,7049,174887,2623],[10385442,0,2,2978,2978,181936,2888],[10420560,0,2,3580,3580,184914,2317],[10428495,0,2,3036,3036,188494,122],
[10433129,0,2,3880,3880,191530,397],[10451758,0,2,5258,5258,195410,2074],[10474266,0,2,2526,2526,200668,1641],[10523784,0,2,10469,10469,203194,8116],
[10582671,0,2,14986,14986,213663,3290],[10593832,0,2,3523,3523,228649,2870],[10613154,0,2,3651,3651,232172,121],[10619781,0,2,5363,5363,235823,5963],
[10671094,0,2,6564,6564,241186,1452],[10708770,0,2,1687,1687,247750,5807],[10738121,0,2,64960,64960,28390,840],[10771975,0,2,19445,19445,93350,4367],
[10790830,0,2,4717,4717,112795,1971],[10818723,0,2,6257,6257,117512,1734],[10877274,0,2,13072,13072,123769,8971],[10929465,0,2,23833,23833,136841,5102],
[10955837,0,2,13323,13323,160674,121],[10994205,0,2,8379,8379,173997,5317],[11013254,0,2,5444,5444,182376,3695],[11066634,0,2,3950,3950,187820,3541],
[11083711,0,2,7130,7130,191770,540],[11097128,0,2,2724,2724,198900,1469],[11128447,0,2,1702,1702,201624,2417],[11140292,0,2,14785,14785,203326,2035],
[11162676,0,2,9822,9822,218111,1647],[11167822,0,2,2252,2252,227933,120],[11172483,0,2,2509,2509,230185,616],[11182580,0,2,849,849,232694,676],
[11184954,0,2,1218,1218,233543,121],[11187651,0,2,430,430,234761,2713],[11239493,0,2,2918,2918,235191,3604],[11256504,0,2,13722,13722,238109,1739],
[11262154,0,2,3015,3015,251831,59],[11264541,0,2,611,611,254846,119],[11266420,0,2,3173,3173,255457,2872],[11290542,0,2,3077,3077,258630,64],
[11466255,0,2,62967,62967,28390,2839],[11479635,0,2,28817,28817,91357,1060],[11485357,0,2,1835,1835,120174,119],[11490030,0,2,5991,5991,122009,408],
[11499805,0,2,3185,3185,128000,1094],[11538424,0,2,8765,8765,131185,8415],[11770749,0,2,18238,18238,139950,18598],[11794901,0,2,20873,20873,158188,1913],
[11812521,0,2,3500,3500,179061,1338],[11922621,0,2,9420,9420,182561,10316],[11930551,0,2,12325,12325,191981,434],[12073603,0,2,4195,4195,204306,22568],
[12188733,0,2,51029,51029,208501,10465],[12234984,0,2,89195,89195,28390,900],[12305357,0,2,25461,25461,117585,6700],[12390472,0,2,34101,34101,143046,15031],
[12497214,0,2,15934,15934,177147,8223],[12522393,0,2,12828,12828,193081,463],[12737879,0,2,8141,8141,205909,30561],[12848488,0,2,40168,40168,214050,7160],
[12910330,0,2,63799,63799,28390,2664],[12981749,0,2,27226,27226,92189,6428],[12983790,0,2,7463,7463,119415,1831],[13012869,0,2,2204,2204,126878,1751],
[13197451,0,2,11621,11621,129082,26804],[13348103,0,2,34025,34025,140703,4989],[13384272,0,2,8810,8810,174728,1876],[13424649,0,2,3496,3496,183538,6197],
[13473462,0,2,7881,7881,187034,243],[13502560,0,2,1267,1267,194915,2415],[13568016,0,2,4405,4405,198597,3276],[13623567,0,2,12017,12017,203002,4062],
[13657850,0,2,4986,4986,215019,5978],[13733288,0,2,12986,12986,220005,8436],[13780218,0,2,12180,12180,232991,457],[13789617,0,2,617,617,245171,653],
[14018332,0,2,7803,7803,246441,17017],[14023981,0,2,54602,54602,28390,893],[14149215,0,2,28252,28252,82992,12215],[14266300,0,2,15340,15340,111244,10869],
[14271027,0,2,19640,19640,126584,484],[14430672,0,2,27849,27849,146224,21304],[14515973,0,2,34404,34404,174073,3996],[14580863,0,2,10178,10178,208477,12708],
[14638046,0,2,21741,21741,218655,1770],[14684386,0,2,10977,10977,240396,10699],[14747693,0,2,73422,73422,28390,1407],[14754789,0,2,24508,24508,101812,359],
[14841993,0,2,8328,8328,126320,13953],[14972283,0,2,24438,24438,134648,8445],[14986587,0,2,17932,17932,159086,1826],[15081889,0,2,13320,13320,177018,12129],
[15118597,0,2,15027,15027,190338,425],[15122567,0,2,2036,2036,205365,88],[15160736,0,2,413,413,207401,10514],[15234396,0,2,11861,11861,207814,2713],
[15257464,0,2,3055,3055,219675,740],[15259213,0,2,1357,1357,222730,88],[15283373,0,2,7589,7589,224087,4661],[15301958,0,2,4724,4724,231676,292],
[15317226,0,2,982,982,236692,1280],[15320404,0,2,1574,1574,237674,225],[15328021,0,2,1077,1077,239248,1859],[15341539,0,2,3263,3263,240325,157],
[15581453,0,2,2976,2976,243745,2903],[15600430,0,2,4734,4734,246721,184],[15737804,0,2,4797,4797,251639,17085],[15812778,0,2,70451,70451,28390,2529],
[15837607,0,2,25801,25801,98841,3653],[15892209,0,2,29974,29974,124642,6487],[15911842,0,2,11426,11426,154616,229],[15972911,0,2,3976,3976,166042,9406],
[16000755,0,2,15068,15068,170018,143],[16177079,0,2,7747,7747,185086,51657],[16444138,0,2,70127,70127,192833,6339],[16467041,0,2,92040,92040,28390,871],
[16472320,0,2,28458,28458,120430,407],[16528267,0,2,31087,31087,148888,5929],[16562361,0,2,9941,9941,179975,5488],[16655244,0,2,20301,20301,189916,9318],
[16673153,0,2,11712,11712,210217,2553],[16693487,0,2,4820,4820,221929,1757],[16707900,0,2,2135,2135,226749,1414],[16720469,0,2,2048,2048,228884,88],
[16733538,0,2,979,979,230932,2294],[16833032,0,2,3888,3888,231911,7455],[16947865,0,2,11789,11789,235799,6504],[17061269,0,2,7454,7454,247588,3435],
[17137517,0,2,4786,4786,255042,717],[17221090,0,2,780,780,259828,383],[17250101,0,2,446,446,260608,608],[17294296,0,2,3019,3019,261054,435],
[17338292,0,2,54396,54396,28390,890],[17412721,0,2,23982,23982,82786,4570],[17497997,0,2,5160,5160,106768,1102],[17561817,0,2,1274,1274,111928,2496],
[17719427,0,2,3393,3393,115698,1945],[17758113,0,2,2641,2641,119091,163],[17768646,0,2,595,595,121895,88],[17779793,0,2,3406,3406,122490,772],
[17828340,0,2,2948,2948,125896,265],[17852213,0,2,380,380,128844,941],[17914380,0,2,1111,1111,129224,20],[17924001,0,2,619,619,130335,88],
[18013804,0,2,1173,1173,130954,7914],[18040586,0,2,8401,8401,132127,328],[18163991,0,2,3990,3990,140528,6834],[18298129,0,2,10175,10175,144518,385],
[18342199,0,2,3530,3530,154693,189],[18385694,0,2,762,762,158223,40],[18568802,0,2,5602,5602,158985,9416],[18662828,0,2,18817,18817,164587,3654],
[18706309,0,2,11445,11445,183404,1911],[18820892,0,2,23849,23849,194849,3552],[18959046,0,2,19291,19291,218698,11207],[19005665,0,2,14706,14706,237989,1360],
[19069595,0,2,77641,77641,28390,959],[19150811,0,2,24795,24795,106031,5433],[19228782,0,2,20795,20795,130826,2453],[19291868,0,2,3347,3347,151621,221],
[19468091,0,2,23008,23008,154968,24157],[19649487,0,2,65346,65346,177976,5255],[19759961,0,2,22336,22336,243322,14806],[19947947,0,2,111863,111863,28390,2188],
[19976887,0,2,35363,35363,140253,111],[20320471,0,2,9294,9294,175616,47288],[20441569,0,2,56226,56226,184910,6443],[20575372,0,2,20440,20440,241136,20594],
[20702798,0,2,99349,99349,28390,2248],[20774750,0,2,40718,40718,127739,9834],[20821596,0,2,13804,13804,168457,456],[20847490,0,2,8145,8145,182261,2831],
[20879003,0,2,2894,2894,190406,2352],[20883113,0,2,9679,9679,193300,88],[20952049,0,2,21139,21139,202979,12208],[21007406,0,2,17722,17722,224118,1933],
[21016225,0,2,2685,2685,241840,88],[21058496,0,2,5800,5800,244525,4958],[21099516,0,2,69101,69101,28390,5293],[21117274,0,2,27091,27091,97491,394],
[21241678,0,2,19671,19671,124582,16273],[21275425,0,2,16579,16579,144253,149],[21375781,0,2,8592,8592,160832,17832],[21435601,0,2,24090,24090,169424,450],
[21474400,0,2,5973,5973,193514,13301],[21583903,0,2,21991,21991,199487,7961],[21645442,0,2,16852,16852,221478,4576],[21701974,0,2,23176,23176,238330,7674],
[21742026,0,2,71114,71114,28390,782],[21757008,0,2,34222,34222,99504,1446],[21841238,0,2,6969,6969,133726,12200],[21889973,0,2,29070,29070,140695,2949],
[21922184,0,2,11385,11385,169765,3567],[22019108,0,2,21088,21088,181150,14168],[22077986,0,2,20031,20031,202238,3898],[22126245,0,2,11374,11374,222269,7890],
[22162275,0,2,9095,9095,233643,782],[22201095,0,2,17620,17620,242738,3224],[22213928,0,2,62724,62724,28390,670],[22395752,0,2,19504,19504,91114,24140],
[22488995,0,2,29600,29600,110618,9437],[22569425,0,2,17092,17092,140218,9333],[22609432,0,2,29492,29492,157310,2033],[22656037,0,2,20599,20599,186802,5911],
[22706631,0,2,16569,16569,207401,5367],[22840508,0,2,10862,10862,223970,23309],[22967339,0,2,28360,28360,234832,8278],[22992193,0,2,51822,51822,28390,703],
[23073817,0,2,24373,24373,80212,11279],[23101029,0,2,14888,14888,104585,88],[23178811,0,2,10931,10931,119473,11746],[23247684,0,2,18697,18697,130404,8127],
[23275552,0,2,8406,8406,149101,270],[23362445,0,2,17318,17318,157507,13545],[23405229,0,2,14652,14652,174825,1023],[23411884,0,2,1193,1193,189477,270],
[23417394,0,2,8992,8992,190670,7842],[23521029,0,2,15980,15980,199662,10147],[23562274,0,2,11415,11415,215642,752],[23614547,0,2,10805,10805,227057,9892],
[23654735,0,2,10273,10273,237862,494],[23680910,0,2,2617,2617,248135,2929],[23712127,0,2,7223,7223,250752,2718],[23738428,0,2,7508,7508,257975,4425],
[23767625,0,2,63003,63003,28390,1241],[23773419,0,2,21582,21582,91393,503],[23863368,0,2,8341,8341,112975,8839],[23890891,0,2,13055,13055,121316,3779],
[23915369,0,2,4114,4114,134371,1274],[24166095,0,2,1513,1513,138485,8703],[24216580,0,2,14677,14677,139998,12063],[24288348,0,2,22815,22815,154675,2459],
[24322978,0,2,4568,4568,177490,2275],[24370002,0,2,4073,4073,182058,7064],[24434419,0,2,12886,12886,186131,5055],[24452295,0,2,11911,11911,199017,329],
[24515229,0,2,4012,4012,210928,6821],[24536241,0,2,7299,7299,214940,1072],[24571685,0,2,6404,6404,222239,6373],[24629780,0,2,10429,10429,228643,5182],
[24667626,0,2,12771,12771,239072,4096],[24729820,0,2,5749,5749,251843,5107],[24749628,0,2,6208,6208,257592,197],[24755456,0,2,66612,66612,28390,734],
[24855711,0,2,27918,27918,95002,14838],[24923499,0,2,20048,20048,122920,2879],[24949359,0,2,18429,18429,142968,2880],[24962743,0,2,2943,2943,161397,520],
[24973872,0,2,742,742,164340,1565],[25063268,0,2,24280,24280,165082,11329],[25103125,0,2,19602,19602,189362,786],[25111452,0,2,1125,1125,208964,2501],
[25140170,0,2,7296,7296,210089,1376],[25142699,0,2,6292,6292,217385,2237],[25163835,0,2,2480,2480,223677,2157],[25182435,0,2,2220,2220,226157,440],
[25190551,0,2,4976,4976,228377,1812],[25201046,0,2,2509,2509,233353,67],[25406206,0,2,1043,1043,235862,6241],[25416497,0,2,6258,6258,236905,1109],
[25425215,0,2,1280,1280,243163,55],[25582833,0,2,337,337,244443,4822],[25592509,0,2,4841,4841,244780,1008],
], [
[622022,268050,40646,'auto'],[1843114,268399,33950,'auto'],[3328262,274241,33411,'auto'],[4527075,268308,39560,'auto'],
[5445894,296109,50929,'auto'],[6052813,272871,53670,'auto'],[6635005,248021,52104,'auto'],[7390087,270383,56456,'auto'],
[8099902,273633,45403,'auto'],[8967383,268962,40643,'auto'],[9455275,279968,58925,'auto'],[10021286,270626,37162,'auto'],
[10734041,265090,40130,'auto'],[11446538,265329,38678,'auto'],[12229856,280807,61553,'auto'],[12886370,267609,46500,'auto'],
[14019499,274029,39705,'auto'],[14737876,271714,49535,'auto'],[15793694,289944,48764,'auto'],[16461761,273904,63148,'auto'],
[17323403,266921,36097,'auto'],[19057257,265291,47398,'auto'],[19913089,286564,71137,'auto'],[20682327,296801,69259,'auto'],
[21065944,263922,41503,'auto'],[21737793,271871,42580,'auto'],[22210040,267676,37433,'auto'],[22988779,273309,35687,'auto'],
[23759176,271430,40161,'auto'],[24750644,270030,43018,'auto'],
], [
[2392531,null,'yes'],[2405921,null,'yes'],[2419534,null,'yes'],[2433867,null,'yes'],[2447590,null,'yes'],[2458536,null,'yes'],[2469202,null,'yes'],[2480541,null,'yes'],
[2488367,null,'yes'],[2497040,null,'yes'],[2504202,null,'yes'],[2512427,null,'yes'],[2541054,'yes','yes'],[2551777,'yes','yes'],[3856086,'yes','yes'],[3873082,'yes','yes'],
[3886473,'yes','yes'],[3899139,'yes','yes'],[3912420,'yes','yes'],[3923976,'yes','yes'],[3934751,'yes','yes'],[3945196,'yes','yes'],[3955030,'yes','yes'],[3964917,'yes','yes'],
[3974364,'yes','yes'],[3984641,'yes','yes'],[3998863,'yes','yes'],[4012142,'yes','yes'],[5130112,'yes','yes'],[5149725,'yes','yes'],[5168335,'yes','yes'],[5188057,'yes','yes'],
[5206445,'yes','yes'],[5230279,'yes','yes'],[5253611,'yes','yes'],[5277058,'yes','yes'],[5300836,'yes','yes'],[5324498,'yes','yes'],[5337000,'yes','yes'],[5350054,'yes','yes'],
[5362501,'yes','yes'],[5679167,'yes','yes'],[7127656,'yes','yes'],[7155489,'yes','yes'],[7181765,'yes','yes'],[7207655,'yes','yes'],[7233711,'yes','yes'],[8577848,'yes','yes'],
[8600626,'yes','yes'],[8623348,'yes','yes'],[8646013,'yes','yes'],[8668507,'yes','yes'],[8681013,'yes','yes'],[8693289,'yes','yes'],[8705511,'yes','yes'],[8717959,'yes','yes'],
[9440847,'yes','yes'],[9453402,'yes','yes'],[9768889,'yes','yes'],[9783686,'yes','yes'],[9798015,'yes','yes'],[10541788,'yes','yes'],[10551681,'yes','yes'],[12408695,'yes','yes'],
[12872774,'yes','yes'],[13285967,'yes','yes'],[13445034,'yes','yes'],[13674865,'yes','yes'],[13756212,'yes','yes'],[15168971,'yes','yes'],[15201649,'yes','yes'],[15221602,'yes','yes'],
[16193598,'yes','yes'],[16218384,'yes','yes'],[16235625,'yes','yes'],[16262991,'yes','yes'],[16280937,'yes','yes'],[16308273,'yes','yes'],[16326544,'yes','yes'],[16355549,'yes','yes'],
[16373714,'yes','yes'],[16400435,'yes','yes'],[17010505,'yes','yes'],[17458824,'yes','yes'],[18627401,'yes','yes'],[18983581,'yes','yes'],[19819210,'yes','yes'],[21495397,'yes','yes'],
[21521183,'yes','yes'],[22149995,'yes','yes'],[23443192,'yes','yes'],[23469798,'yes','yes'],
], [
1000,491692,714987,767579,1010852,1039676,1748229,1940410,2749991,3231080,3242143,10399962,
10450930,11560025,11792153,23696647,24070467,24379884,24507836,24668107,24965533,25350398,25536053,
]),
    agents: [
    session(2552166, 6451406, [
[2559525,1,2,38374,0,0,526],[2562376,1,2,6233,0,38374,537],[2568362,1,2,11631,0,44607,544],[2574757,1,2,1096,0,56238,1070],
[2604603,1,2,1143,0,57334,2292],[2614105,1,2,7795,0,58477,717],[2619700,1,2,1101,0,66272,160],[2652967,1,2,6189,0,67373,3436],
[2680866,1,2,5360,0,73562,2739],[2686662,1,2,3348,0,78922,305],[2688858,1,2,320,0,82270,90],[2705196,1,2,1828,0,82590,1610],
[2710699,1,2,9919,0,84418,371],[2759176,1,2,3703,0,94337,4934],[2775724,1,2,5582,0,98040,1225],[2780231,1,2,1378,0,103622,179],
[2822755,1,2,6911,0,105000,4063],[2846264,1,2,6493,0,111911,2374],[2871079,1,2,3012,0,118404,2436],[2903396,1,2,3193,0,121416,3951],
[2916780,1,4,6609,0,124609,410],[2964133,1,2,3499,0,131218,4783],[2972637,1,2,5621,0,134717,475],[2978665,1,2,3364,0,140338,786],
[3064100,1,2,817,0,143702,8462],[3073500,1,4,9010,0,144519,1289],[3091375,1,2,1367,0,153529,3956],[3136394,1,2,4032,0,154896,3596],
[3155626,1,2,3672,0,158928,740],[3169241,1,2,929,0,162600,1247],[3194377,1,2,1323,0,163529,2955],[3208509,1,2,3031,0,164852,241],
[3212924,1,4,3187,0,167883,338],[3404451,1,2,541,0,171070,593],[3417288,1,2,1786,0,171611,1389],[3423005,1,2,1465,0,173397,575],
[3430532,1,2,982,0,174862,337],[3439014,1,2,390,0,175844,832],[3442444,1,2,908,0,176234,597],[3451126,1,2,673,0,177142,254],
[3461940,1,2,9038,0,177815,2339],[3476324,1,2,2921,0,186853,232],[3483310,1,2,473,0,189774,668],[3490251,1,2,838,0,190247,679],
[3499695,1,2,782,0,191085,389],[3503229,1,2,1226,0,191867,112],[3508367,1,2,126,0,193093,402],[3654059,1,2,451,0,193219,473],
[3712858,1,4,994,0,193670,572],[3722831,1,2,1897,0,194664,1261],[3732420,1,2,1459,0,196561,368],[3738678,1,2,641,0,198020,664],
[3741522,1,2,740,0,198661,120],[3744776,1,2,155,0,199401,380],[3817707,1,2,2030,0,199556,444],[3824461,1,2,902,0,201586,1374],
[3837777,1,2,1764,0,202488,447],[3846079,1,2,523,0,204252,3906],[5379513,1,4,209354,0,0,551],[5384028,1,2,1126,0,209354,333],
[5431340,1,2,9454,0,210480,4873],[5450871,1,2,9340,0,219934,1252],[5454376,1,2,4574,0,229274,146],[5466220,1,2,3412,0,233848,946],
[5472293,1,2,1815,0,237260,449],[5476588,1,2,1148,0,239075,183],[5509510,1,2,2191,0,240223,2908],[5537535,1,2,4180,0,242414,2736],
[5615117,1,2,3085,0,246594,7963],[5630830,1,2,8536,0,249679,4929],[5670912,1,2,4988,0,258215,2820],[6027351,1,4,243937,0,22458,386],
[6064546,1,2,26428,0,22458,302],[6067734,1,2,6559,0,48886,405],[6121650,1,2,412,0,55445,5581],[6255724,1,2,14214,0,55857,13657],
[6273006,1,2,15330,0,70071,1378],[6292711,1,2,2409,0,85401,1955],[6375919,1,2,2995,0,87810,8306],[6413821,1,2,8616,0,90805,4271],
[6420428,1,2,4330,0,99421,683],[6424902,1,2,1264,0,103751,194],[6429194,1,2,253,0,105015,3250],
], [
[6059889,268094,15575,'auto'],
], [], []),
    session(2552206, 3104407, [
[2558059,1,2,38103,0,0,404],[2560882,1,2,5751,0,38103,694],[2589787,1,2,10233,0,43854,2979],[2596784,1,2,3632,0,54087,474],
[2613884,1,2,4326,0,57719,1806],[2619228,1,2,2415,0,62045,305],[2621315,1,2,320,0,64460,90],[2692194,1,2,1828,0,64780,7391],
[2708938,1,2,8123,0,66608,1391],[2748845,1,2,4198,0,74731,5545],[2770778,1,4,7820,0,78929,537],[2778071,1,2,570,0,86749,932],
[2787105,1,2,1640,0,87319,529],[2791232,1,2,682,0,88959,185],[2861110,1,2,3722,0,89641,7308],[2878010,1,2,9474,0,93363,1456],
[2893291,1,2,1680,0,102837,1822],[2923479,1,2,1991,0,104517,2307],[2927559,1,4,3525,0,106508,328],[2938851,1,2,854,0,110033,1127],
[2974643,1,2,2571,0,110887,3610],[2983552,1,2,3964,0,113458,545],[3031036,1,2,891,0,117422,9916],[3076971,1,2,9992,0,118313,209],
[3104248,1,2,277,0,128305,3208],
], [], [], []),
    session(4012171, 6507969, [
[4019738,1,2,20522,0,17713,826],[4025256,1,2,9744,0,38235,342],[4054046,1,2,10149,0,47979,3106],[4060142,1,2,4583,0,58128,489],
[4065747,1,2,1750,0,62711,431],[4089502,1,2,3399,0,64461,4152],[4113803,1,4,6430,0,67860,947],[4117264,1,2,980,0,74290,660],
[4124796,1,2,3111,0,75270,594],[4129505,1,2,6058,0,78381,549],[4135371,1,2,12521,0,84439,655],[4147269,1,2,9698,0,96960,1381],
[4155927,1,2,9626,0,106658,324],[4159198,1,2,7726,0,116284,182],[4163794,1,2,14905,0,124010,94],[4166734,1,2,5177,0,138915,462],
[4172572,1,2,18417,0,144092,418],[4176797,1,2,13717,0,162509,130],[4179828,1,2,13487,0,176226,130],[4193937,1,2,14436,0,189713,2027],
[4205729,1,2,4516,0,204149,370],[4210494,1,2,1413,0,208665,264],[4220128,1,2,2889,0,210078,1174],[4228358,1,2,2265,0,212967,456],
[4237012,1,2,2212,0,215232,648],[4322770,1,2,11354,0,217444,9256],[4339531,1,4,10062,0,228798,2312],[4351363,1,2,8180,0,238860,380],
[4362192,1,2,7379,0,247040,831],[4365528,1,2,8119,0,254419,388],[4373079,1,2,832,0,262538,414],[4399940,1,2,66374,0,21333,981],
[4407442,1,2,9132,0,87707,1118],[4419229,1,2,8668,0,96839,1187],[4446967,1,2,7840,0,105507,2407],[4453636,1,2,8865,0,113347,300],
[4520731,1,2,8877,0,122212,7352],[4535062,1,2,7406,0,131089,94],[4547807,1,2,7711,0,138495,1278],[4556483,1,2,2402,0,146206,750],
[4579450,1,2,1350,0,148608,2485],[4588114,1,2,3898,0,149958,406],[4654740,1,2,3400,0,153856,7430],[4659085,1,2,9055,0,157256,171],
[4663494,1,2,500,0,166311,1011],[4678327,1,2,1090,0,166811,8423],[4740970,1,2,8498,0,167901,161],[4744866,1,2,511,0,176399,1484],
[4757236,1,2,2176,0,176910,167],[4764257,1,2,194,0,179086,4209],[4793830,1,2,4288,0,179280,220],[4811558,1,2,296,0,183568,1795],
[4819757,1,2,1934,0,183864,779],[4829476,1,2,946,0,185798,784],[4835371,1,2,1533,0,186744,3674],[4869885,1,2,5738,0,188277,733],
[4880730,1,2,803,0,194015,491],[4903912,1,2,570,0,194818,2389],[6221259,1,2,180576,0,21333,1237],[6238143,1,2,2939,0,201909,2099],
[6253318,1,2,2177,0,204848,505],[6257430,1,2,812,0,207025,97],[6304937,1,2,7823,0,207837,5441],[6311990,1,2,5693,0,215660,196],
[6327515,1,2,14756,0,221353,1623],[6332554,1,2,1690,0,236109,103],[6343415,1,2,8726,0,237799,913],[6380295,1,2,2214,0,246525,7859],
[6427722,1,2,8838,0,248739,2099],[6442426,1,2,2233,0,257577,1694],[6454890,1,2,1775,0,259810,358],[6466621,1,2,445,0,261585,1220],
[6507839,1,2,1282,0,262030,4518],
], [
[4387797,274256,46415,'auto'],
], [], []),
    session(4012177, 4497954, [
[4019398,1,2,20726,0,17713,627],[4049245,1,2,15044,0,38439,2899],[4055533,1,2,5499,0,53483,374],[4061474,1,2,2616,0,58982,458],
[4068143,1,2,621,0,61598,612],[4076932,1,2,846,0,62219,1677],[4092640,1,4,3956,0,63065,579],[4099214,1,2,612,0,67021,887],
[4111947,1,2,2296,0,67633,554],[4119761,1,2,5641,0,69929,976],[4135466,1,2,1324,0,75570,1223],[4143525,1,2,1385,0,76894,564],
[4154528,1,2,9685,0,78279,977],[4161524,1,2,1284,0,87964,1285],[4185503,1,2,5829,0,89248,1678],[4194441,1,2,2962,0,95077,575],
[4203218,1,2,7350,0,98039,1078],[4212608,1,2,4614,0,105389,751],[4221661,1,2,1865,0,110003,376],[4237146,1,2,6358,0,111868,2695],
[4255439,1,2,20362,0,118226,357],[4261195,1,2,11120,0,138588,895],[4271896,1,2,5147,0,149708,509],[4275583,1,2,9094,0,154855,269],
[4288866,1,2,14836,0,163949,1317],[4295198,1,4,4838,0,178785,2191],[4312535,1,2,6960,0,183623,212],[4318608,1,2,11907,0,190583,547],
[4326094,1,2,973,0,202490,766],[4334745,1,2,826,0,203463,427],[4340145,1,2,861,0,204289,630],[4345621,1,2,691,0,205150,97],
[4394497,1,2,10943,0,205841,5186],[4398393,1,2,5762,0,216784,988],[4407997,1,2,1066,0,222546,4712],[4448585,1,2,4790,0,223612,433],
[4454099,1,2,757,0,228402,1215],[4464430,1,2,1632,0,229159,583],[4497829,1,2,731,0,230791,2734],
], [], [], []),
    session(4012184, 6507265, [
[4020185,1,2,20261,0,17713,644],[4028279,1,2,16044,0,37974,859],[4035133,1,2,8970,0,54018,299],[4066899,1,2,2317,0,62988,3007],
[4077068,1,2,8205,0,65305,974],[4089539,1,2,1091,0,73510,2401],[4105471,1,2,2478,0,74601,56],[4112809,1,4,2218,0,77079,679],
[4116658,1,2,712,0,79297,336],[4120010,1,2,1716,0,80009,202],[4123706,1,2,10719,0,81725,175],[4127597,1,2,20980,0,92444,159],
[4130786,1,2,10479,0,113424,135],[4147371,1,2,9365,0,123903,2856],[4161144,1,2,2936,0,133268,122],[4164902,1,2,11783,0,136204,135],
[4167640,1,2,11632,0,147987,135],[4173232,1,2,14977,0,159619,1771],[4187338,1,2,1851,0,174596,113],[4190632,1,2,13231,0,176447,135],
[4194486,1,2,12727,0,189678,135],[4202050,1,2,11185,0,202405,2497],[4225831,1,2,4020,0,213590,448],[4245278,1,2,10765,0,217610,1990],
[4255241,1,2,15546,0,228375,796],[4258121,1,2,1553,0,243921,93],[4264218,1,2,4805,0,245474,687],[4268322,1,2,789,0,250279,103],
[4318058,1,2,1484,0,251068,5236],[4328465,1,4,6345,0,252552,1051],[4336652,1,2,1205,0,258897,274],[4340563,1,2,1487,0,260102,187],
[4345541,1,2,3131,0,261589,336],[4353643,1,2,42610,0,21333,851],[4360378,1,2,5155,0,63943,666],[4364682,1,2,7680,0,69098,153],
[4401767,1,2,1922,0,76778,3986],[4407107,1,2,6595,0,78700,501],[4412529,1,2,6313,0,85295,730],[4420730,1,2,808,0,91608,364],
[4428283,1,2,1219,0,92416,645],[4432912,1,2,739,0,93635,126],[4442399,1,4,2288,0,94374,774],[4456763,1,2,807,0,96662,1513],
[4462573,1,2,2955,0,97469,615],[4471294,1,2,5009,0,100424,6052],[4520594,1,2,6128,0,105433,248],[4530606,1,2,307,0,111561,991],
[4536562,1,2,1489,0,111868,727],[4543467,1,2,807,0,113357,3209],[6418422,1,2,99157,0,21333,279],[6428348,1,2,1846,0,120490,1179],
[6435797,1,2,1207,0,122336,621],[6453743,1,2,629,0,123543,2821],[6473291,1,2,3237,0,124172,860],[6482655,1,2,1131,0,127409,797],
[6507139,1,2,1585,0,128540,2361],
], [
[4345825,266403,26175,'auto'],
], [], []),
    session(4012191, 4737305, [
[4021932,1,2,20311,0,17713,971],[4027900,1,2,13630,0,38024,611],[4041379,1,2,7051,0,51654,1269],[4053326,1,2,2896,0,58705,2171],
[4073366,1,2,4096,0,61601,916],[4081232,1,2,4640,0,65697,495],[4084194,1,2,14038,0,70337,162],[4086674,1,2,16664,0,84375,135],
[4101647,1,2,10169,0,101039,2485],[4112985,1,2,16780,0,111208,135],[4115678,1,2,10965,0,127988,135],[4124472,1,2,9871,0,138953,1965],
[4138168,1,2,14116,0,148824,134],[4148111,1,2,9497,0,162940,2079],[4167486,1,2,3470,0,172437,1126],[4174486,1,2,7872,0,175907,445],
[4197460,1,2,7645,0,183779,2433],[4209886,1,2,6770,0,191424,1962],[4221323,1,2,10182,0,198194,136],[4228539,1,2,10031,0,208376,1469],
[4237947,1,2,12535,0,218407,137],[4247597,1,2,14532,0,230942,1965],[4267003,1,2,5979,0,245474,1092],[4291075,1,2,7185,0,251453,2542],
[4308125,1,4,4281,0,258638,1446],[4318909,1,2,3800,0,262919,746],[4337056,1,2,45065,0,21333,1875],[4374992,1,2,5239,0,66398,4348],
[4381871,1,2,4403,0,71637,95],[4403717,1,2,11645,0,76040,2726],[4412933,1,2,2804,0,87685,497],[4419187,1,2,1304,0,90489,724],
[4464428,1,2,14722,0,91793,4930],[4477676,1,2,6701,0,106515,1357],[4484353,1,2,1412,0,113216,95],[4526728,1,2,6328,0,114628,4697],
[4532882,1,2,5087,0,120956,274],[4552558,1,2,543,0,126043,1922],[4557597,1,2,1984,0,126586,258],[4592648,1,2,364,0,128570,4552],
[4602708,1,2,4607,0,128934,95],[4607962,1,2,6476,0,133541,946],[4615564,1,2,1405,0,140017,6212],[4678562,1,2,6288,0,141422,1474],
[4682494,1,2,2011,0,147710,1006],[4700573,1,2,1410,0,149721,1108],[4706607,1,2,1499,0,151131,491],[4737184,1,2,553,0,152630,3423],
], [
[4319396,268170,26854,'auto'],
], [], []),
    session(4012198, 6539797, [
[4022799,1,2,20392,0,17713,986],[4028353,1,2,13806,0,38105,308],[4033289,1,2,1634,0,51911,181],[4062192,1,2,6495,0,53545,2944],
[4075205,1,2,5585,0,60040,908],[4080851,1,2,1020,0,65625,1547],[4096870,1,2,1623,0,66645,202],[4105722,1,4,2364,0,68268,606],
[4108772,1,2,639,0,70632,437],[4117982,1,2,11140,0,71271,566],[4121610,1,2,592,0,82411,210],[4126815,1,2,1564,0,83003,563],
[4132521,1,2,2134,0,84567,97],[4142466,1,2,10767,0,86701,880],[4149560,1,2,3768,0,97468,378],[4156161,1,2,1812,0,101236,623],
[4165509,1,2,925,0,103048,1594],[4178047,1,2,1673,0,103973,560],[4185986,1,2,946,0,105646,605],[4190426,1,2,787,0,106592,112],
[4201127,1,2,16141,0,107379,1460],[4210564,1,2,18424,0,123520,1121],[4224498,1,2,16219,0,141944,652],[4233634,1,2,20793,0,158163,825],
[4245080,1,2,17097,0,178956,946],[4255047,1,2,2034,0,196053,425],[4259665,1,2,16050,0,198087,1060],[4285549,1,2,1289,0,214137,1816],
[4294404,1,4,2404,0,215426,887],[4301397,1,2,1277,0,217830,230],[4312188,1,2,7032,0,219107,928],[4325929,1,2,3053,0,226139,2108],
[4339750,1,2,10987,0,229192,749],[4350106,1,2,1831,0,240179,449],[4363004,1,2,12315,0,242010,969],[4369234,1,2,1263,0,254325,100],
[4394914,1,2,52237,0,21333,226],[4400244,1,2,6242,0,73570,1514],[4413753,1,2,2652,0,79812,99],[4418546,1,2,9086,0,82464,457],
[4434780,1,2,2357,0,91550,1723],[4453183,1,2,3764,0,93907,1821],[4469030,1,2,7208,0,97671,1489],[4474449,1,2,3657,0,104879,289],
[4486478,1,2,2299,0,108536,1185],[4516628,1,2,1676,0,110835,2665],[4539046,1,2,2945,0,112511,2451],[4575854,1,2,3146,0,115456,4047],
[4579854,1,2,7907,0,118602,6526],[4632260,1,2,6602,0,126509,162],[4646652,1,2,184,0,133111,3853],[4668092,1,2,4053,0,133295,448],
[4679972,1,2,536,0,137348,1504],[4712647,1,2,1583,0,137884,3362],[6420488,1,2,124792,0,21333,347],[6436858,1,2,1197,0,146125,1488],
[6449715,1,2,2779,0,147322,1250],[6459661,1,2,1421,0,150101,1071],[6471073,1,2,1404,0,151522,1963],[6485799,1,2,2215,0,152926,849],
[6504119,1,2,1383,0,155141,1585],[6512911,1,2,1755,0,156524,204],[6539679,1,2,1278,0,158279,3163],
], [
[4390963,261903,30044,'auto'],
], [], []),
    session(4012205, 6627905, [
[4018466,2,2,37533,0,0,564],[4032330,2,2,9916,0,37533,1567],[4039038,2,2,3208,0,47449,463],[4043836,2,2,1838,0,50657,675],
[4050109,2,2,3686,0,52495,385],[4056814,2,2,4989,0,56181,785],[4058906,2,2,1050,0,61170,381],[4070927,2,2,17767,0,62220,1260],
[4079167,2,2,11537,0,79987,736],[4086363,2,2,7463,0,91524,547],[4100484,2,2,2916,0,98987,1412],[4114883,2,2,6978,0,101903,1353],
[4128817,2,2,4950,0,108881,1488],[4149212,2,2,10905,0,113831,1960],[4161034,2,2,10800,0,124736,1880],[4171814,2,2,7061,0,135536,1082],
[4186196,2,2,15672,0,142597,1467],[4194686,2,2,15736,0,158269,858],[4201311,2,2,13225,0,174005,704],[4206774,2,2,8330,0,187230,163],
[4214923,2,2,8904,0,195560,1071],[4224053,2,2,8431,0,204464,522],[4226921,2,2,7559,0,212895,121],[4233214,2,2,9751,0,220454,925],
[4241794,2,2,16877,0,230205,911],[4246783,2,2,8522,0,247082,177],[4252960,2,2,12958,0,255604,805],[4258064,2,2,8471,0,268562,119],
[4275106,2,2,11952,0,277033,2099],[4283002,2,2,2306,0,288985,428],[4288551,2,2,507,0,291291,701],[4299429,2,2,1178,0,291798,1133],
[4328773,2,2,1454,0,292976,3299],[4374014,2,2,5718,0,294430,5754],[4404740,2,2,7194,0,300148,3366],[4411817,2,2,3727,0,307342,5192],
[4461628,2,2,5271,0,311069,2644],[4475114,2,2,3895,0,316340,910],[4484758,2,2,1114,0,320235,1045],[4507375,2,2,1197,0,321349,2453],
[4520997,2,2,2532,0,322546,728],[4536987,2,2,757,0,325078,2147],[6357447,2,4,328825,0,0,323],[6384804,2,2,3427,0,328825,3883],
[6392915,2,2,7074,0,332252,744],[6482897,2,2,4359,0,339326,12615],[6489681,2,2,14138,0,343685,679],[6554572,2,2,1734,0,357823,8665],
[6564593,2,2,9501,0,359557,2119],[6572871,2,2,2453,0,369058,737],[6582623,2,2,799,0,371511,1177],[6590068,2,2,1379,0,372310,574],
[6596665,2,2,2514,0,373689,773],[6606381,2,2,958,0,376203,4125],
], [], [], []),
    session(4012212, 4439944, [
[4019188,2,2,37444,0,0,580],[4028915,2,2,9070,0,37444,1001],[4053106,2,2,8886,0,46514,3512],[4067631,2,2,7161,0,55400,1194],
[4076287,2,2,11248,0,62561,807],[4082264,2,2,1525,0,73809,332],[4087208,2,2,340,0,75334,360],[4091605,2,2,468,0,75674,283],
[4096726,2,2,3099,0,76142,484],[4105613,2,2,981,0,79241,885],[4118691,2,2,1862,0,80222,2235],[4129605,2,2,16685,0,82084,305],
[4132613,2,2,14352,0,98769,152],[4141429,2,2,12395,0,113121,1481],[4160235,2,2,4317,0,125516,1316],[4174730,2,2,9939,0,129833,2233],
[4183905,2,2,19473,0,139772,263],[4187319,2,2,17821,0,159245,138],[4190999,2,2,15567,0,177066,427],[4196832,2,2,7333,0,192633,299],
[4201859,2,2,7477,0,199966,349],[4215125,2,2,13967,0,207443,1028],[4223896,2,2,3532,0,221410,909],[4230305,2,2,1023,0,224942,870],
[4237285,2,2,953,0,225965,401],[4283679,2,2,1009,0,226918,5546],[4338403,2,2,6233,0,227927,11431],[4376488,2,2,11510,0,234160,174],
[4391539,2,2,407,0,245670,2835],[4403944,2,2,3336,0,246077,902],[4409093,2,2,1013,0,249413,209],[4413379,2,2,288,0,250426,257],
[4425136,2,2,284,0,250714,2965],
], [], [], []),
    session(4012218, 6423254, [
[4018925,2,2,37355,0,0,407],[4025451,2,2,8757,0,37355,603],[4043695,2,2,2587,0,46112,2538],[4053383,2,2,2613,0,48699,719],
[4081436,2,2,12386,0,51312,3430],[4088707,2,2,17874,0,63698,507],[4105492,2,2,1914,0,81572,1625],[4109076,2,2,2741,0,83486,512],
[4130830,2,2,2148,0,86227,3623],[4143040,2,2,3701,0,88375,798],[4155065,2,2,20554,0,92076,1901],[4162567,2,2,1979,0,112630,782],
[4177096,2,2,17236,0,114609,2331],[4184784,2,2,2409,0,131845,318],[4196340,2,2,13916,0,134254,1395],[4204488,2,2,12426,0,148170,349],
[4208008,2,2,16719,0,160596,147],[4217115,2,2,16727,0,177315,1257],[4226826,2,2,12777,0,194042,1567],[4241831,2,2,16098,0,206819,2075],
[4255799,2,2,15198,0,222917,1408],[4284770,2,2,13533,0,238115,3659],[4293313,2,2,3959,0,251648,163],[4305168,2,2,621,0,255607,2245],
[4322415,2,2,2405,0,256228,1247],[4333107,2,2,1644,0,258633,1063],[4337751,2,2,1124,0,260277,468],[4342152,2,2,529,0,261401,1222],
[4355592,2,2,3572,0,261930,769],[4392353,2,2,896,0,265502,4948],[4402291,2,2,5521,0,266398,338],[4415882,2,2,2161,0,271919,1926],
[4422129,2,2,2175,0,274080,115],[4435174,2,2,577,0,276255,1420],[4439714,2,2,1643,0,276832,263],[4447398,2,2,1378,0,278475,571],
[4458459,2,2,4057,0,279853,1012],[4465582,2,2,1219,0,283910,1975],[4486843,2,2,2143,0,285129,852],[4490079,2,2,1049,0,287272,165],
[4494460,2,2,281,0,288321,426],[4502260,2,2,594,0,288602,873],[4523863,2,2,1111,0,289196,4527],[6357080,2,4,295420,0,0,326],
[6369256,2,2,2622,0,295420,1615],[6374587,2,2,2069,0,298042,1350],[6383069,2,2,1923,0,300111,200],[6387783,2,2,400,0,302034,643],
[6392983,2,2,1010,0,302434,997],[6399505,2,2,1548,0,303444,596],[6412048,2,2,1853,0,304992,2952],
], [], [], []),
    session(4012225, 6529172, [
[4018612,2,2,37411,0,0,349],[4031599,2,2,8550,0,37411,1336],[4034259,2,2,1741,0,45961,180],[4042655,2,2,5941,0,47702,1717],
[4061957,2,2,19201,0,53643,2166],[4085427,2,2,25947,0,72844,3812],[4098982,2,2,3887,0,98791,1712],[4120670,2,2,19380,0,102678,3447],
[4157491,2,2,31729,0,122058,4982],[4177508,2,2,20193,0,153787,2418],[4195748,2,2,14049,0,173980,2005],[4206996,2,2,3001,0,188029,510],
[4211465,2,2,2409,0,191030,692],[4222248,2,2,1922,0,193439,1097],[4243596,2,2,3175,0,195361,2287],[4304466,2,2,3162,0,198536,13995],
[4354214,2,2,14307,0,201698,1230],[4360986,2,2,1405,0,216005,795],[4365975,2,2,1158,0,217410,684],[4373528,2,2,830,0,218568,334],
[4377326,2,2,379,0,219398,252],[4380904,2,2,297,0,219777,250],[4386259,2,2,311,0,220074,724],[4391874,2,2,892,0,220385,759],
[4397481,2,2,927,0,221277,166],[4402678,2,2,300,0,222204,703],[4407779,2,2,871,0,222504,263],[4437673,2,2,301,0,223375,4751],
[4453132,2,2,5081,0,223676,1356],[4458624,2,2,1558,0,228757,715],[4472972,2,2,797,0,230315,3231],[6358236,2,4,235070,0,0,778],
[6366628,2,2,3030,0,235070,1119],[6374610,2,2,3443,0,238100,905],[6398306,2,2,2489,0,241543,3515],[6413964,2,2,6147,0,244032,1369],
[6441485,2,2,2853,0,250179,3076],[6466560,2,2,3289,0,253032,3449],[6475356,2,2,3779,0,256321,341],[6479944,2,2,1245,0,260100,1237],
[6491428,2,2,1405,0,261345,1005],[6501444,2,2,1637,0,262750,868],[6505024,2,2,933,0,264387,141],[6509301,2,2,1039,0,265320,2988],
], [], [], []),
    session(4012232, 4399111, [
[4018734,2,2,37332,0,0,472],[4025302,2,2,7682,0,37332,668],[4029813,2,2,2441,0,45014,563],[4032860,2,2,11758,0,47455,151],
[4043559,2,2,10990,0,59213,1435],[4046990,2,2,7623,0,70203,462],[4051257,2,2,15907,0,77826,219],[4078975,2,2,13357,0,93733,3765],
[4083321,2,2,4390,0,107090,529],[4087741,2,2,544,0,111480,388],[4097877,2,2,465,0,112024,1716],[4103082,2,2,10143,0,112489,114],
[4116687,2,2,11343,0,122632,2290],[4131600,2,2,24022,0,133975,1846],[4152307,2,2,2531,0,157997,3269],[4161355,2,2,4993,0,160528,474],
[4169300,2,2,23493,0,165521,1404],[4179472,2,2,25703,0,189014,1416],[4190495,2,2,19834,0,214717,1502],[4209373,2,2,23531,0,234551,2174],
[4274199,2,2,2424,0,258082,8943],[4287124,2,2,10977,0,260506,5100],[4315010,2,4,5425,0,271483,1284],[4328655,2,2,3809,0,276908,1271],
[4334651,2,2,3922,0,280717,553],[4345995,2,2,4127,0,284639,5106],[4367508,2,2,5184,0,288766,215],[4372172,2,2,452,0,293950,506],
[4374701,2,2,584,0,294402,161],[4381566,2,2,188,0,294986,766],[4384382,2,2,844,0,295174,149],[4398974,2,2,176,0,296018,2204],
], [], [], []),
    session(4012239, 6479604, [
[4018346,2,2,37357,0,0,517],[4029523,2,2,10414,0,37357,1006],[4032633,2,2,3534,0,47771,369],[4060016,2,2,24274,0,51305,3348],
[4068989,2,2,5992,0,75579,896],[4073613,2,2,1060,0,81571,650],[4092095,2,2,15375,0,82631,2201],[4101620,2,2,23991,0,98006,1315],
[4111764,2,2,19518,0,121997,1282],[4122328,2,2,10649,0,141515,1284],[4132614,2,2,19154,0,152164,915],[4154380,2,2,23859,0,171318,2772],
[4170673,2,2,3130,0,195177,2765],[4183970,2,2,19786,0,198307,1385],[4192075,2,2,22815,0,218093,704],[4222552,2,2,867,0,240908,4144],
[4229614,2,2,4441,0,241775,1203],[4238708,2,2,1503,0,246216,660],[4244781,2,2,870,0,247719,1600],[4262572,2,2,1678,0,248589,2046],
[4274461,2,2,2346,0,250267,829],[4280590,2,2,1078,0,252613,143],[4292152,2,4,3823,0,253691,1664],[4301590,2,2,4494,0,257514,699],
[4306092,2,2,2019,0,262008,318],[4311069,2,2,3826,0,264027,325],[4320015,2,2,1239,0,267853,1024],[4324422,2,2,1069,0,269092,329],
[4330077,2,2,367,0,270161,468],[4348945,2,2,1559,0,270528,2651],[4371762,2,2,2802,0,272087,2284],[6357347,2,4,278243,0,0,201],
[6376695,2,2,726,0,278243,2880],[6400479,2,2,5233,0,278969,5835],[6421797,2,2,6651,0,284202,793],[6434865,2,2,1105,0,290853,2701],
[6446156,2,2,2869,0,291958,589],[6452557,2,2,1954,0,294827,708],[6479466,2,2,1973,0,296781,3919],
], [], [], []),
    session(4012245, 6603588, [
[4019354,2,2,37447,0,0,615],[4027263,2,2,10289,0,37447,770],[4044128,2,2,2604,0,47736,2004],[4048235,2,2,2079,0,50340,349],
[4052375,2,2,1601,0,52419,306],[4088466,2,2,20147,0,54020,4759],[4095469,2,2,6475,0,74167,672],[4104058,2,2,1355,0,80642,878],
[4120008,2,2,1358,0,81997,2473],[4139249,2,2,19287,0,83355,2194],[4148042,2,2,3929,0,102642,1728],[4159648,2,2,20976,0,106571,1367],
[4171829,2,2,20312,0,127547,1568],[4186010,2,2,1774,0,147859,1990],[4197885,2,2,23593,0,149633,1951],[4214796,2,2,29318,0,173226,1139],
[4230226,2,2,21959,0,202544,3037],[4244333,2,2,3359,0,224503,846],[4254474,2,2,1364,0,227862,1117],[4261139,2,2,3099,0,229226,646],
[4316695,2,2,1489,0,232325,11535],[4348112,2,4,11879,0,233814,1132],[4359656,2,2,2111,0,245693,1481],[4367415,2,2,1728,0,247804,885],
[4373275,2,2,1087,0,249532,426],[4391310,2,2,759,0,250619,2650],[4399543,2,2,2728,0,251378,174],[4426653,2,2,201,0,254106,3944],
[6360228,2,4,258946,0,0,607],[6384217,2,2,2635,0,258946,2951],[6389684,2,2,3132,0,261581,545],[6395034,2,2,623,0,264713,337],
[6401332,2,2,1425,0,265336,670],[6409502,2,2,3040,0,266761,757],[6421742,2,2,2570,0,269801,1228],[6458817,2,2,2040,0,272371,4411],
[6483820,2,2,5041,0,274411,2790],[6499296,2,2,3196,0,279452,1624],[6508587,2,2,2274,0,282648,7489],[6561731,2,2,7567,0,284922,1360],
[6567584,2,2,1562,0,292489,350],[6579634,2,2,635,0,294051,4612],
], [], [], []),
    session(4012251, 6490179, [
[4023765,1,2,20351,0,17713,1091],[4050783,1,2,12803,0,38064,2816],[4057215,1,4,6690,0,50867,644],[4067263,1,2,3327,0,57557,826],
[4090504,1,2,8735,0,60884,3117],[4105690,1,2,3194,0,69619,453],[4108564,1,2,484,0,72813,509],[4118779,1,2,5642,0,73297,834],
[4135667,1,2,12687,0,78939,2310],[4157321,1,2,12247,0,91626,2358],[4170429,1,2,13687,0,103873,1230],[4180345,1,2,9439,0,117560,1081],
[4188451,1,2,17890,0,126999,804],[4199835,1,2,16561,0,144889,1384],[4213912,1,2,14108,0,161450,1734],[4222312,1,2,8376,0,175558,137],
[4225339,1,2,9114,0,183934,137],[4233752,1,2,7153,0,193048,1089],[4239138,1,2,9786,0,200201,140],[4247533,1,2,10045,0,209987,664],
[4263699,1,2,2100,0,220032,1328],[4268525,1,2,3545,0,222132,546],[4277073,1,2,847,0,225677,441],[4317307,1,2,2829,0,226524,7903],
[4350830,1,4,8967,0,229353,1456],[4361458,1,2,1955,0,238320,327],[4390399,1,2,12619,0,240275,3314],[4395080,1,2,4695,0,252894,260],
[4406982,1,2,457,0,257589,1311],[4414554,1,2,5943,0,258046,1060],[4450063,1,2,1360,0,263989,6838],[4497457,1,2,52527,0,21333,3266],
[4509198,1,2,3493,0,73860,185],[4511221,1,2,198,0,77353,97],[4537230,1,2,10201,0,77551,3649],[4546160,1,2,3707,0,87752,98],
[4579769,1,2,7050,0,91459,6687],[4607290,1,2,7584,0,98509,227],[4617409,1,2,7121,0,106093,1095],[4622652,1,2,1941,0,113214,1291],
[4632614,1,2,1949,0,115155,122],[4643643,1,2,1146,0,117104,1144],[4647990,1,2,1224,0,118250,1141],[4667574,1,2,1532,0,119474,3925],
[6218125,1,2,107161,0,21333,462],[6238789,1,2,2527,0,128494,1994],[6270689,1,2,5035,0,131021,3238],[6288784,1,2,3392,0,136056,1972],
[6299363,1,2,2378,0,139448,847],[6309269,1,2,959,0,141826,1994],[6328019,1,2,2503,0,142785,2025],[6340548,1,2,3495,0,145288,3463],
[6369768,1,4,3751,0,148783,316],[6393668,1,2,2515,0,152534,2693],[6409681,1,2,4049,0,155049,2032],[6422782,1,2,2597,0,159098,787],
[6426808,1,2,793,0,161695,1293],[6447993,1,2,2706,0,162488,1428],[6453407,1,2,1554,0,165194,1272],[6466180,1,2,1598,0,166748,3534],
], [
[4477037,274527,32842,'auto'],
], [], []),
    session(4012750, 7060710, [
[4025841,1,2,20392,0,17713,883],[4030439,1,2,7918,0,38105,489],[4045073,1,2,7639,0,46023,1525],[4076168,1,2,11528,0,53662,4411],
[4093241,1,2,4488,0,65190,475],[4102092,1,2,5814,0,69678,940],[4108802,1,2,971,0,75492,102],[4113618,1,2,10576,0,76463,361],
[4116745,1,2,19893,0,87039,136],[4127312,1,2,9844,0,106932,1602],[4136815,1,2,12502,0,116776,140],[4140090,1,2,9974,0,129278,189],
[4145766,1,2,14023,0,139252,1125],[4163039,1,2,12707,0,153275,1373],[4175992,1,2,1874,0,165982,1010],[4190792,1,2,15981,0,167856,1443],
[4199543,1,2,5407,0,183837,324],[4207823,1,2,402,0,189244,822],[4215795,1,2,1667,0,189646,1004],[4227806,1,2,5510,0,191313,1332],
[4251369,1,2,6272,0,196823,2139],[4262628,1,2,25377,0,203095,849],[4268842,1,2,11577,0,228472,146],[4272214,1,2,8285,0,240049,146],
[4277152,1,2,11247,0,248334,741],[4322643,1,2,60766,0,21333,525],[4327840,1,2,5600,0,82099,783],[4348593,1,2,5109,0,87699,2299],
[4358581,1,2,2376,0,92808,292],[4361133,1,2,350,0,95184,93],[4385141,1,2,10985,0,95534,2915],[4395982,1,2,2991,0,106519,289],
[4398766,1,2,346,0,109510,92],[4403717,1,2,1400,0,109856,783],[4410221,1,2,860,0,111256,288],[4412761,1,2,347,0,112116,93],
[4455660,1,2,12963,0,112463,4920],[4464644,1,2,4997,0,125426,292],[4467240,1,2,350,0,130423,93],[4474427,1,2,7746,0,130773,592],
[4484403,1,2,4166,0,138519,618],[4511088,1,2,939,0,142685,2762],[4549393,1,2,3447,0,143624,4388],[4555872,1,2,6077,0,147071,292],
[4586653,1,2,746,0,153148,3525],[4595937,1,2,3559,0,153894,6799],[4645583,1,2,6874,0,157453,164],[4656499,1,2,186,0,164327,997],
[4662885,1,2,1171,0,164513,659],[4667746,1,2,689,0,165684,1220],[4682169,1,2,1716,0,166373,1410],[4694638,1,2,1487,0,168089,292],
[4714086,1,2,342,0,169576,1968],[4720398,1,2,1990,0,169918,486],[4751890,1,2,566,0,171908,3775],[6224517,1,2,157744,0,21333,518],
[6231361,1,2,1074,0,179077,600],[6261770,1,2,1356,0,180151,2984],[6270070,1,2,3386,0,181507,644],[6285443,1,2,751,0,184893,2852],
[6301639,1,2,3263,0,185644,435],[6311330,1,2,494,0,188907,1375],[6320979,1,2,1624,0,189401,286],[6324661,1,2,1276,0,191025,439],
[6349868,1,2,502,0,192301,2712],[6361114,1,4,3021,0,192803,1017],[6384770,1,2,2159,0,195824,2153],[6415757,1,2,3354,0,197983,3315],
[6420166,1,2,3370,0,201337,95],[6430548,1,2,181,0,204707,1514],[6442617,1,2,1763,0,204888,852],[6456505,1,2,1033,0,206651,1058],
[6483251,1,2,1121,0,207684,3073],[7032975,1,4,212508,0,0,850],[7040725,1,2,1154,0,212508,595],[7047587,1,2,763,0,213662,350],
[7052489,1,2,395,0,214425,322],[7060576,1,2,385,0,214820,847],
], [
[4315844,268895,35306,'auto'],
], [], []),
    session(5368460, 5839652, [
[5375762,1,2,39102,0,0,666],[5397576,1,2,18894,0,39102,3311],[5412747,1,2,8405,0,57996,480],[5420592,1,2,1333,0,66401,768],
[5434069,1,2,14592,0,67734,598],[5437168,1,2,14614,0,82326,121],[5441558,1,2,310,0,96940,963],[5461110,1,2,5862,0,97250,1415],
[5472660,1,2,17843,0,103112,804],[5476095,1,2,6093,0,120955,305],[5479885,1,2,1005,0,127048,271],[5485695,1,2,6000,0,128053,426],
[5509429,1,2,1336,0,134053,2442],[5530911,1,2,4778,0,135389,3292],[5548822,1,2,3495,0,140167,381],[5555642,1,2,644,0,143662,466],
[5577531,1,2,1839,0,144306,2244],[5605308,1,2,2511,0,146145,3076],[5617752,1,4,5706,0,148656,1114],[5634070,1,2,7244,0,154362,1277],
[5640368,1,2,3332,0,161606,656],[5649148,1,2,8556,0,164938,897],[5695325,1,2,2071,0,173494,4155],[5698875,1,2,5644,0,175565,8550],
[5788626,1,2,8625,0,181209,2639],[5802395,1,2,2717,0,189834,206],[5808963,1,2,1047,0,192551,1097],[5839452,1,2,1400,0,193598,2854],
], [], [], []),
    session(5368466, 6108758, [
[5376871,1,2,39012,0,0,782],[5382537,1,2,9753,0,39012,506],[5387850,1,2,8371,0,48765,547],[5394590,1,2,1213,0,57136,309],
[5427304,1,2,540,0,58349,3600],[5433377,1,2,11604,0,58889,264],[5436398,1,2,1753,0,70493,173],[5450680,1,2,2708,0,72246,2697],
[5465155,1,2,2777,0,74954,149],[5469239,1,2,11818,0,77731,211],[5471865,1,2,8174,0,89549,135],[5477876,1,2,10347,0,97723,743],
[5488139,1,2,8816,0,108070,600],[5498558,1,2,4869,0,116886,761],[5510770,1,2,9040,0,121755,1451],[5523292,1,2,11959,0,130795,876],
[5534676,1,2,5999,0,142754,1213],[5550808,1,2,4320,0,148753,3517],[5572261,1,2,3596,0,153073,340],[5578157,1,2,751,0,156669,533],
[5586693,1,2,1045,0,157420,1482],[5601942,1,2,2749,0,158465,711],[5618036,1,4,2968,0,161214,2055],[5634863,1,2,5177,0,164182,1127],
[5639845,1,2,2578,0,169359,241],[5642871,1,2,1365,0,171937,137],[5658789,1,2,7736,0,173302,1847],[5679345,1,2,2838,0,181038,3311],
[5694521,1,2,3390,0,183876,310],[5701611,1,2,2925,0,187266,590],[5706962,1,2,1848,0,190191,812],[5734205,1,2,895,0,192039,2059],
[5741552,1,2,3285,0,192934,556],[5746856,1,2,1306,0,196219,775],[5753914,1,2,1510,0,197525,190],[5758181,1,2,3879,0,199035,247],
[5790912,1,2,7105,0,202914,3484],[5805212,1,2,8915,0,210019,1470],[5810189,1,2,1561,0,218934,283],[5823555,1,2,732,0,220495,6624],
[5885213,1,2,6699,0,221227,1543],[5890265,1,2,2119,0,227926,307],[5895906,1,2,940,0,230045,1549],[5913820,1,2,2045,0,230985,2463],
[5929717,1,2,2541,0,233030,190],[5937102,1,2,341,0,235571,437],[5948283,1,2,458,0,235912,1425],[5961373,1,2,1632,0,236370,940],
[5967069,1,2,1018,0,238002,753],[5978018,1,2,1037,0,239020,652],[6033734,1,2,1223,0,240057,369],[6039031,1,2,578,0,241280,930],
[6050695,1,2,1230,0,241858,707],[6058804,1,2,1220,0,243088,1615],[6070844,1,2,1911,0,244308,921],[6082598,1,2,1128,0,246219,4061],
], [], [], []),
    session(5368473, 6291634, [
[5375962,1,2,38906,0,0,542],[5380811,1,2,5883,0,38906,387],[5383989,1,2,5592,0,44789,800],[5401875,1,2,12540,0,50381,1641],
[5408701,1,2,9268,0,62921,351],[5412300,1,2,569,0,72189,1601],[5433747,1,2,1679,0,72758,819],[5444132,1,2,4627,0,74437,927],
[5449613,1,2,19404,0,79064,365],[5452861,1,2,10930,0,98468,197],[5457487,1,2,12559,0,109398,1088],[5472098,1,2,2606,0,121957,483],
[5488574,1,2,2760,0,124563,2039],[5501072,1,2,11047,0,127323,1531],[5511784,1,2,4829,0,138370,138],[5519041,1,2,5547,0,143199,712],
[5523130,1,2,6299,0,148746,157],[5542713,1,2,1621,0,155045,2686],[5553297,1,2,5082,0,156666,302],[5558972,1,2,3314,0,161748,760],
[5568618,1,2,10519,0,165062,1014],[5577576,1,2,2986,0,175581,150],[5585894,1,2,10513,0,178567,1153],[5609399,1,2,3369,0,189080,3085],
[5626206,1,4,3381,0,192449,629],[5635912,1,2,1037,0,195830,655],[5644658,1,2,1655,0,196867,516],[5653865,1,2,1629,0,198522,620],
[5657827,1,2,658,0,200151,1065],[5670825,1,2,1554,0,200809,740],[5678490,1,2,826,0,202363,482],[5685471,1,2,592,0,203189,494],
[5692176,1,2,960,0,203781,1036],[5706236,1,2,1117,0,204741,747],[5712916,1,2,1106,0,205858,404],[5716597,1,2,3659,0,206964,137],
[5728886,1,2,5008,0,210623,1474],[5754376,1,2,2201,0,215631,2324],[5768006,1,2,2961,0,217832,1268],[5801762,1,2,1576,0,220793,4530],
[5817452,1,2,4611,0,222369,267],[5869201,1,2,1121,0,226980,5280],[5883014,1,2,5586,0,228101,1208],[5887254,1,2,4408,0,233687,8292],
[5979801,1,2,8367,0,238095,2896],[5982587,1,2,3300,0,246462,1518],[5998870,1,2,2017,0,249762,832],[6012599,1,2,1037,0,251779,3087],
[6030390,1,2,3295,0,252816,358],[6039772,1,2,364,0,256111,707],[6043468,1,2,726,0,256475,97],[6047233,1,2,3570,0,257201,5556],
[6096505,1,2,53557,0,21333,1414],[6112810,1,2,5659,0,74890,1290],[6127243,1,2,5736,0,80549,1454],[6140832,1,2,4935,0,86285,2158],
[6152953,1,2,2488,0,91220,736],[6160044,1,2,2981,0,93708,299],[6163312,1,2,330,0,96689,618],[6172511,1,2,755,0,97019,926],
[6183017,1,2,1846,0,97774,448],[6189982,1,2,561,0,99620,642],[6196118,1,2,671,0,100181,270],[6201061,1,2,911,0,100852,1103],
[6212202,1,2,1436,0,101763,744],[6221547,1,2,857,0,103199,426],[6225659,1,2,1106,0,104056,273],[6229326,1,2,340,0,105162,201],
[6235009,1,2,216,0,105502,175],[6239212,1,2,298,0,105718,444],[6246783,1,2,615,0,106016,514],[6252354,1,2,689,0,106631,302],
[6258103,1,2,334,0,107320,499],[6291504,1,2,563,0,107654,3519],
], [
[6082735,268849,29541,'auto'],
], [], []),
    session(5368480, 5790942, [
[5375926,1,2,39047,0,0,472],[5380567,1,2,5861,0,39047,537],[5386307,1,2,13704,0,44908,1677],[5405087,1,2,13582,0,58612,565],
[5413136,1,2,1652,0,72194,514],[5417265,1,2,23699,0,73846,962],[5444847,1,2,8478,0,97545,2128],[5451452,1,2,3580,0,106023,188],
[5460568,1,2,7576,0,109603,670],[5469031,1,2,7686,0,117179,1469],[5493588,1,2,8813,0,124865,1963],[5529189,1,2,10945,0,133678,4642],
[5561185,1,2,17546,0,144623,2419],[5567517,1,2,6611,0,162169,212],[5589394,1,2,6368,0,168780,2079],[5593997,1,2,2844,0,175148,196],
[5603345,1,2,2629,0,177992,929],[5614928,1,4,2236,0,180621,991],[5626887,1,2,3143,0,182857,1211],[5654638,1,2,4679,0,186000,2355],
[5708825,1,2,7420,0,190679,10237],[5756599,1,2,10312,0,198099,486],[5763366,1,2,511,0,208411,540],[5790814,1,2,620,0,208922,3156],
], [], [], []),
    session(5368487, 10715401, [
[5376486,1,2,38902,0,0,698],[5382633,1,2,9709,0,38902,616],[5388429,1,2,9623,0,48611,284],[5390679,1,2,850,0,58234,616],
[5422781,1,2,851,0,59084,3006],[5429210,1,2,13424,0,59935,1760],[5449213,1,2,7922,0,73359,671],[5453016,1,4,4641,0,81281,540],
[5461764,1,2,573,0,85922,310],[5471786,1,2,9437,0,86495,952],[5474519,1,2,1899,0,95932,137],[5480386,1,2,9479,0,97831,459],
[5489949,1,2,8269,0,107310,817],[5493651,1,2,7676,0,115579,205],[5496792,1,2,11822,0,123255,164],[5528110,1,2,10928,0,135077,3074],
[5547164,1,2,13214,0,146005,1600],[5576491,1,4,3408,0,159219,3825],[5588488,1,2,3906,0,162627,347],[5598834,1,2,1434,0,166533,804],
[5604971,1,2,1246,0,167967,1408],[5622864,1,2,4820,0,169213,2325],[5638084,1,2,2404,0,174033,266],[5670224,1,2,1372,0,176437,3508],
[5698438,1,2,4718,0,177809,2255],[5702518,1,2,2299,0,182527,283],[5711166,1,2,15739,0,184826,5763],[5766966,1,2,5838,0,200565,1791],
[5780418,1,2,2245,0,206403,243],[5789678,1,2,660,0,208648,1782],[5804113,1,2,3183,0,209308,845],[5811996,1,2,1016,0,212491,615],
[5839885,1,2,697,0,213507,2815],[10668815,1,4,196124,0,21333,1317],[10679764,1,2,2327,0,217457,663],[10681869,1,2,863,0,219784,137],
[10686629,1,2,463,0,220647,854],[10693853,1,2,1022,0,221110,419],[10697221,1,2,754,0,222132,532],[10704014,1,2,593,0,222886,406],
[10715277,1,2,471,0,223479,1257],
], [], [], []),
    session(5368494, 10831095, [
[5380729,1,2,39602,0,0,1224],[5384323,1,2,5658,0,39602,717],[5404536,1,2,19587,0,45260,2914],[5423676,1,2,5414,0,64847,461],
[5426888,1,2,11060,0,70261,183],[5429641,1,2,9753,0,81321,169],[5432520,1,2,9781,0,91074,137],[5436008,1,2,7010,0,100855,137],
[5491091,1,2,17880,0,107865,6763],[5507939,1,2,9153,0,125745,290],[5513125,1,2,16662,0,134898,996],[5523411,1,2,11870,0,151560,878],
[5536975,1,2,4982,0,163430,1085],[5550542,1,2,9505,0,168412,715],[5555944,1,2,11500,0,177917,431],[5565198,1,2,3549,0,189417,832],
[5580748,1,2,4690,0,192966,2170],[5603411,1,2,5489,0,197656,1539],[5709570,1,2,1819,0,203145,11432],[5719398,1,2,11988,0,204964,594],
[5773216,1,2,1146,0,216952,6300],[5780178,1,2,6380,0,218098,9643],[5880882,1,2,9719,0,224478,5410],[5905349,1,2,5782,0,234197,1049],
[5916851,1,2,1518,0,239979,1124],[5932873,1,2,1294,0,241497,1147],[5961409,1,2,1227,0,242791,3227],[10340621,1,4,230769,0,17713,1178],
[10346488,1,2,4086,0,248482,464],[10357824,1,2,4338,0,252568,1168],[10361274,1,2,4189,0,256906,311],[10371986,1,2,1870,0,261095,992],
[10384922,1,2,1647,0,262965,1161],[10407949,1,2,42906,0,21333,2684],[10413301,1,2,7506,0,64239,503],[10438545,1,2,5737,0,71745,3253],
[10494556,1,2,6820,0,77482,6520],[10506280,1,2,7466,0,84302,1269],[10515061,1,2,2562,0,91768,631],[10564664,1,2,809,0,94330,6370],
[10569224,1,2,7316,0,95139,893],[10577047,1,2,1063,0,102455,4045],[10622730,1,2,4215,0,103518,3269],[10628701,1,2,3521,0,107733,659],
[10639947,1,2,829,0,111254,898],[10646154,1,2,960,0,112083,360],[10648995,1,2,422,0,113043,296],[10682392,1,2,755,0,113465,10608],
[10725191,1,2,10687,0,114220,958],[10733293,1,2,1101,0,124907,613],[10738926,1,2,1858,0,126008,303],[10743527,1,2,2038,0,127866,556],
[10765718,1,2,1739,0,129904,2864],[10789451,1,2,3786,0,131643,7757],
], [
[10385145,267470,25173,'auto'],
], [], []),
    session(5368501, 11125245, [
[5378073,1,2,39567,0,0,824],[5381026,1,2,6560,0,39567,717],[5399749,1,2,19587,0,46127,2517],[5414128,1,2,6589,0,65714,199],
[5419008,1,2,16100,0,72303,459],[5423415,1,2,12494,0,88403,137],[5474636,1,2,16549,0,100897,5551],[5484115,1,2,8701,0,117446,292],
[5490389,1,2,13833,0,126147,698],[5497953,1,2,17074,0,139980,420],[5505845,1,2,14676,0,157054,655],[5528227,1,2,7371,0,171730,2582],
[5544743,1,2,6750,0,179101,1125],[5555513,1,2,5361,0,185851,673],[5561800,1,2,9737,0,191212,656],[5569209,1,2,4669,0,200949,419],
[5575080,1,2,712,0,205618,393],[5692971,1,2,1758,0,206330,13256],[5703567,1,2,14407,0,208088,9887],[5805978,1,2,9963,0,222495,3418],
[5815835,1,2,3743,0,232458,532],[5820145,1,2,1104,0,236201,2563],[5859895,1,2,3856,0,237305,6420],[5890617,1,2,6588,0,241161,931],
[5917754,1,2,1079,0,247749,3362],[5932666,1,2,3665,0,248828,1304],[5946501,1,2,1478,0,252493,767],[5950089,1,2,796,0,253971,577],
[5966348,1,2,735,0,254767,4303],[10655005,1,4,239637,0,21333,4796],[10664170,1,2,5491,0,260970,667],[10696164,1,2,30712,0,21333,663],
[10703926,1,2,15613,0,52045,655],[10717124,1,2,12418,0,67658,1344],[10774113,1,2,3097,0,80076,6066],[10788625,1,2,9367,0,83173,1372],
[10792771,1,2,2230,0,92540,339],[10812112,1,2,561,0,94770,2241],[10822548,1,2,2826,0,95331,1084],[10843279,1,2,1907,0,98157,2210],
[10889569,1,2,3437,0,100064,5516],[10894551,1,2,6696,0,103501,466],[10896094,1,2,1022,0,110197,1181],[10905847,1,2,1484,0,111219,220],
[10908778,1,2,336,0,112703,178],[10911618,1,2,506,0,113039,482],[10914306,1,2,686,0,113545,3501],[10948861,1,2,3580,0,114231,1841],
[10956428,1,2,2045,0,117811,505],[10961685,1,2,582,0,119856,249],[10967424,1,2,813,0,120438,844],[10991324,1,2,1048,0,121251,7891],
[11027602,1,2,7969,0,122299,645],[11033605,1,2,725,0,130268,317],[11040038,1,2,598,0,130993,733],[11045693,1,2,1190,0,131591,615],
[11054590,1,2,2408,0,132781,1292],[11062231,1,2,1452,0,135189,273],[11064086,1,2,457,0,136641,116],[11071763,1,2,301,0,137098,918],
[11081029,1,2,5182,0,137399,6887],
], [
[10691821,268845,18976,'auto'],
], [], []),
    session(5368507, 11446073, [
[5376625,1,2,39607,0,0,593],[5380335,1,2,6373,0,39607,717],[5405779,1,2,19587,0,45980,3714],[5424961,1,2,6961,0,65567,342],
[5429192,1,2,10941,0,72528,186],[5431851,1,2,11457,0,83469,155],[5435169,1,2,7005,0,94926,137],[5437407,1,2,6217,0,101931,137],
[5440253,1,2,10080,0,108148,137],[5500595,1,2,15192,0,118228,7386],[5516457,1,2,9133,0,133420,547],[5520390,1,2,4084,0,142553,153],
[5524354,1,2,13231,0,146637,246],[5527470,1,2,9291,0,159868,135],[5535956,1,2,6482,0,169159,574],[5546210,1,2,10441,0,175641,742],
[5552329,1,2,6373,0,186082,665],[5558676,1,2,723,0,192455,180],[5564547,1,2,21440,0,193178,642],[5569789,1,2,702,0,214618,96],
[5608278,1,2,17695,0,215320,4601],[5667761,1,2,5570,0,233015,6199],[5674871,1,2,6914,0,238585,9170],[5774451,1,2,9246,0,245499,5580],
[5794780,1,2,5658,0,254745,286],[5798358,1,2,360,0,260403,1112],[5809922,1,2,1514,0,260763,402],[5817513,1,2,434,0,262277,960],
[5826803,1,2,1042,0,262711,3452],[10688358,1,2,29553,0,21333,485],[10693768,1,2,13050,0,50886,624],[10697662,1,2,1108,0,63936,96],
[10701614,1,2,2197,0,65044,1049],[10711474,1,2,1356,0,67241,389],[10716035,1,2,21051,0,68597,595],[10719683,1,2,712,0,89648,191],
[10742587,1,2,17765,0,90360,2779],[10747253,1,2,3003,0,108125,378],[10891150,1,2,15891,0,111128,16992],[10895845,1,2,17049,0,127019,97],
[10962850,1,2,6337,0,144068,7486],[10966284,1,2,7542,0,150405,96],[11021208,1,2,1619,0,157947,5793],[11085702,1,2,7255,0,159566,8707],
[11093847,1,2,8789,0,166821,1476],[11108137,1,2,1878,0,175610,501],[11113499,1,2,580,0,177488,497],[11128255,1,2,576,0,178068,2997],
[11142851,1,2,3300,0,178644,3051],[11173389,1,2,3130,0,181944,1450],[11178058,1,2,1726,0,185074,969],[11186787,1,2,1272,0,186800,465],
[11188910,1,2,544,0,188072,2179],[11213684,1,2,2581,0,188616,1063],[11218218,1,2,1142,0,191197,391],[11241095,1,2,1770,0,192339,3024],
[11266194,1,2,3185,0,194109,3703],[11269300,1,2,3767,0,197294,307],[11275393,1,2,374,0,201061,1285],[11283900,1,2,1362,0,201435,184],
[11289378,1,2,1073,0,202797,718],[11294448,1,2,922,0,203870,721],[11302299,1,2,757,0,204792,455],[11307157,1,2,712,0,205549,662],
[11312322,1,2,742,0,206261,321],[11317016,1,2,490,0,207003,706],[11324380,1,2,1024,0,207493,1080],[11331711,1,2,1159,0,208517,166],
[11334904,1,2,677,0,209676,283],[11337279,1,2,365,0,210353,166],[11341273,1,2,271,0,210718,441],[11343799,1,2,523,0,210989,178],
[11346613,1,2,281,0,211512,239],[11357727,1,2,4493,0,211793,1398],[11363557,1,2,1460,0,216286,577],[11369709,1,2,984,0,217746,911],
[11386754,1,2,993,0,218730,1285],[11401074,1,2,4049,0,219723,1485],[11406180,1,2,1495,0,223772,5606],
], [
[10685146,270066,17347,'auto'],
], [], []),
    session(5368514, 11464529, [
[5378866,1,2,39663,0,0,941],[5382418,1,2,5380,0,39663,717],[5402384,1,2,19587,0,45043,2736],[5420586,1,2,18784,0,64630,182],
[5424159,1,2,12035,0,83414,137],[5427466,1,2,12538,0,95449,158],[5478495,1,2,18345,0,107987,6272],[5493899,1,2,6518,0,126332,191],
[5499237,1,2,3894,0,132850,382],[5502820,1,2,15474,0,136744,192],[5507990,1,2,8151,0,152218,481],[5527541,1,2,22897,0,160369,2033],
[5535446,1,2,12302,0,183266,95],[5539217,1,2,1397,0,195568,355],[5546341,1,2,4969,0,196965,1285],[5556981,1,2,1474,0,201934,99],
[5639684,1,2,2143,0,203408,8922],[5702406,1,2,11002,0,205551,6113],[5705625,1,2,6288,0,216553,7906],[5777406,1,2,7982,0,222841,1405],
[5787819,1,2,1484,0,230823,272],[5809501,1,2,710,0,232307,2487],[5817960,1,2,2542,0,233017,1530],[5826623,1,2,1837,0,235559,333],
[5853719,1,2,365,0,237396,2980],[10914264,1,4,220518,0,21333,941],[10916493,1,2,2354,0,241851,135],[10937039,1,2,1473,0,244205,2216],
[10939629,1,2,2273,0,245678,97],[10944911,1,2,9189,0,247951,913],[10948731,1,2,10382,0,257140,547],[10954281,1,2,60773,0,21333,222],
[10956827,1,2,468,0,82106,138],[10963922,1,2,8312,0,82574,900],[10967652,1,2,1031,0,90886,100],[10970495,1,2,3728,0,91917,216],
[10975007,1,2,1764,0,95645,432],[11012858,1,2,2133,0,97409,4803],[11019401,1,2,7702,0,99542,257],[11084879,1,2,875,0,107244,7641],
[11137156,1,2,25534,0,108119,7284],[11147335,1,2,7487,0,133653,349],[11149183,1,2,387,0,141140,100],[11209953,1,2,3834,0,141527,7935],
[11225066,1,2,8665,0,145361,3128],[11240626,1,2,3190,0,154026,4013],[11282823,1,2,4075,0,157216,2541],[11299475,1,2,2793,0,161291,1284],
[11305131,1,2,3017,0,164084,1674],[11318351,1,2,1860,0,167101,439],[11321491,1,2,608,0,168961,239],[11331763,1,2,263,0,169569,1247],
[11344510,1,2,1309,0,169832,1834],[11353493,1,2,1896,0,171141,469],[11357328,1,2,857,0,173037,387],[11360962,1,2,469,0,173894,318],
[11363678,1,2,358,0,174363,223],[11367708,1,2,285,0,174721,328],[11384714,1,2,7198,0,175006,2085],[11389744,1,2,2122,0,182204,261],
[11396628,1,2,720,0,184326,672],[11418366,1,2,728,0,185046,8886],
], [
[10951528,273204,31213,'auto'],
], [], []),
    session(5368521, 11214615, [
[5375459,1,2,39633,0,0,674],[5382649,1,2,19930,0,39633,1776],[5402274,1,2,6422,0,59563,678],[5408467,1,2,25559,0,65985,158],
[5411728,1,2,14437,0,91544,1014],[5425696,1,2,15618,0,105981,743],[5435674,1,2,16015,0,121599,924],[5535625,1,2,22122,0,137614,10032],
[5549523,1,2,12220,0,159736,809],[5559210,1,2,3755,0,171956,921],[5564315,1,2,998,0,175711,216],[5578910,1,2,4896,0,176709,2151],
[5591687,1,2,2227,0,181605,301],[5595298,1,2,361,0,183832,95],[5610024,1,2,5969,0,184193,1882],[5619379,1,2,4153,0,190162,501],
[5652787,1,2,4887,0,194315,3250],[5732848,1,2,3259,0,199202,8581],[5741124,1,2,8660,0,202461,387],[5745650,1,2,638,0,211121,9886],
[5837766,1,2,9962,0,211759,2473],[5854596,1,2,3917,0,221721,585],[5860317,1,2,632,0,225638,577],[5886593,1,2,781,0,226270,4003],
[5902484,1,2,4504,0,227051,664],[5933215,1,2,743,0,231555,3235],[10664942,1,4,215461,0,21333,903],[10702816,1,2,11295,0,236794,3908],
[10709069,1,2,4152,0,248089,260],[10727677,1,2,7877,0,252241,2177],[10731701,1,2,2294,0,260118,191],[10757442,1,2,51340,0,21333,349],
[10818519,1,2,10516,0,72673,6953],[10821186,1,2,7011,0,83189,98],[10865795,1,2,8958,0,90200,5057],[10868849,1,2,5115,0,99158,98],
[10964806,1,2,5083,0,104273,13280],[10975646,1,2,13593,0,109356,675],[10989516,1,2,1853,0,122949,1436],[10992054,1,2,2057,0,124802,1700],
[11005830,1,2,2201,0,126859,760],[11012489,1,2,964,0,129060,9050],[11075863,1,2,9129,0,130024,2063],[11097914,1,2,2465,0,139153,1845],
[11113165,1,2,1924,0,141618,2266],[11126572,1,2,2343,0,143542,360],[11138400,1,2,474,0,145885,1327],[11145555,1,2,1893,0,146359,491],
[11151749,1,2,988,0,148252,593],[11158953,1,2,672,0,149240,812],[11186230,1,2,2052,0,149912,6912],
], [
[10752385,268746,28618,'auto'],
], [], []),
    session(5368528, 7334934, [
[5375991,1,2,39094,0,0,693],[5381367,1,2,10726,0,39094,500],[5385446,1,2,24788,0,49820,318],[5414230,1,2,16736,0,74608,3352],
[5422713,1,2,4860,0,91344,1675],[5441938,1,4,3950,0,96204,470],[5450758,1,2,503,0,100154,1373],[5462385,1,2,6615,0,100657,809],
[5474149,1,2,4422,0,107272,1104],[5491562,1,2,2943,0,111694,1898],[5508146,1,2,6068,0,114637,1509],[5518025,1,2,1874,0,120705,1164],
[5527019,1,2,3319,0,122579,757],[5532832,1,2,767,0,125898,1942],[5552153,1,4,2209,0,126665,954],[5562304,1,2,1154,0,128874,999],
[5582272,1,2,1580,0,130028,1556],[5606152,1,2,7062,0,131608,2162],[5633240,1,2,6681,0,138670,2593],[5648971,1,2,3618,0,145351,1662],
[5664485,1,2,6652,0,148969,1448],[5673396,1,2,1795,0,155621,2990],[5719321,1,2,3066,0,157416,3034],[5727619,1,2,4302,0,160482,725],
[5738296,1,2,3064,0,164784,1133],[5748732,1,2,3145,0,167848,1100],[5763302,1,2,2545,0,170993,1073],[5771304,1,2,3507,0,173538,533],
[5779418,1,2,648,0,177045,451],[5785273,1,2,876,0,177693,602],[5792670,1,2,617,0,178569,401],[5802676,1,2,416,0,179186,1043],
[5826408,1,2,2363,0,179602,2173],[5842653,1,2,3003,0,181965,1735],[5859414,1,2,4472,0,184968,1040],[5864292,1,4,1359,0,189440,197],
[5873237,1,2,875,0,190799,1005],[5877657,1,2,1327,0,191674,389],[5887979,1,2,572,0,193001,2773],[5908649,1,2,2849,0,193573,3053],
[5937759,1,2,3251,0,196422,955],[5965094,1,2,3663,0,199673,368],[5987972,1,2,374,0,203336,93],[5995243,1,2,4703,0,203710,906],
[6006764,1,2,2504,0,208413,2191],[6027533,1,2,2267,0,210917,1120],[6031431,1,2,1196,0,213184,254],[6064340,1,2,302,0,214380,4017],
[7028728,1,4,219714,0,0,463],[7037602,1,2,1235,0,219714,488],[7069118,1,2,9219,0,220949,3403],[7112255,1,2,12977,0,230168,5489],
[7134819,1,2,5874,0,243145,889],[7140179,1,2,1083,0,249019,593],[7152385,1,2,993,0,250102,1707],[7166452,1,2,2401,0,251095,1450],
[7177191,1,2,3678,0,253496,946],[7207557,1,2,1921,0,257174,3410],[7225795,1,2,4002,0,259095,1406],[7267994,1,2,1511,0,263097,5124],
[7280718,1,2,42004,0,22458,1653],[7288193,1,2,2267,0,64462,564],[7297326,1,2,1736,0,66729,2106],[7310800,1,2,2507,0,68465,315],
[7334795,1,2,374,0,70972,2998],
], [
[7268316,269764,25386,'auto'],
], [], []),
    session(5368535, 7191814, [
[5375272,1,2,39122,0,0,704],[5382709,1,2,25163,0,39122,618],[5389302,1,2,6066,0,64285,1626],[5407714,1,2,1700,0,70351,322],
[5425455,1,2,4444,0,72051,2192],[5437973,1,2,4771,0,76495,1120],[5444345,1,2,1221,0,81266,238],[5467354,1,2,3417,0,82487,3073],
[5477411,1,2,3200,0,85904,317],[5487336,1,2,4227,0,89104,2083],[5531651,1,2,2160,0,93331,3691],[5545641,1,2,10752,0,95491,1330],
[5570113,1,2,6139,0,106243,3231],[5583961,1,2,4154,0,112382,575],[5599196,1,2,4358,0,116536,1673],[5605618,1,2,1730,0,120894,97],
[5624268,1,2,3863,0,122624,1671],[5628952,1,4,3833,0,126487,1005],[5660976,1,2,1038,0,130320,2757],[5671390,1,2,2834,0,131358,1320],
[5690319,1,2,2324,0,134192,1346],[5724250,1,2,4563,0,136516,3611],[5735119,1,2,4596,0,141079,536],[5747347,1,2,1047,0,145675,1264],
[5761194,1,2,5319,0,146722,1420],[5782078,1,2,3706,0,152041,2209],[5798420,1,2,3883,0,155747,2873],[5817586,1,2,2950,0,159630,1670],
[5834397,1,2,1747,0,162580,381],[5839312,1,2,531,0,164327,309],[5844164,1,2,617,0,164858,328],[5847827,1,2,405,0,165475,833],
[5857531,1,2,1227,0,165880,3967],[5903168,1,4,4374,0,167107,1386],[5928139,1,2,2049,0,171481,3584],[5945934,1,2,3644,0,173530,583],
[5953187,1,2,602,0,177174,260],[5959884,1,2,320,0,177776,404],[5976685,1,2,464,0,178096,1786],[7027174,1,4,181097,0,0,689],
[7032609,1,2,1644,0,181097,225],[7053325,1,2,4644,0,182741,4386],[7071943,1,2,4563,0,187385,96],[7096425,1,2,6275,0,191948,3784],
[7136028,1,2,4840,0,198223,5813],[7161100,1,2,5873,0,203063,585],[7171951,1,2,837,0,208936,1484],[7191684,1,2,1650,0,209773,1808],
], [], [], []),
    session(5368540, 7567734, [
[5377130,1,2,39131,0,0,635],[5381119,1,2,7531,0,39131,814],[5411257,1,2,27016,0,46662,2985],[5422963,1,2,4437,0,73678,2424],
[5460734,1,2,7123,0,78115,2208],[5467351,1,2,2865,0,85238,1965],[5482163,1,2,2040,0,88103,245],[5502698,1,2,4432,0,90143,2073],
[5508126,1,2,5740,0,94575,1063],[5520391,1,2,5759,0,100315,797],[5547368,1,2,8343,0,106074,4234],[5576759,1,2,13032,0,114417,2314],
[5591089,1,2,2996,0,127449,1281],[5606290,1,2,4018,0,130445,1108],[5665397,1,2,2812,0,134463,6977],[5682927,1,2,9135,0,137275,1133],
[5694367,1,2,6230,0,146410,1263],[5717163,1,2,5004,0,152640,1807],[5734609,1,2,3762,0,157644,2061],[5763786,1,2,5418,0,161406,2671],
[5775360,1,2,3836,0,166824,888],[5786708,1,2,1444,0,170660,1024],[5799853,1,2,1150,0,172104,1353],[5850264,1,2,5824,0,173254,11372],
[5913695,1,4,11678,0,179078,408],[5934890,1,2,878,0,190756,1714],[5949913,1,2,1952,0,191634,3368],[5971939,1,2,3665,0,193586,560],
[6012370,1,2,637,0,197251,4640],[7390486,1,4,181078,0,22458,623],[7463460,1,2,7282,0,203536,8905],[7494120,1,2,11602,0,210818,3681],
[7515798,1,2,4396,0,222420,5489],[7567592,1,2,5549,0,226816,2843],
], [], [], []),
    session(5683959, 7128752, [
[5688777,1,2,16914,0,22458,429],[5692009,1,2,7926,0,39372,360],[5698267,1,2,10299,0,47298,638],[5705309,1,2,1509,0,57597,1227],
[5717820,1,2,1301,0,59106,468],[5724975,1,2,19329,0,60407,508],[5728771,1,2,3389,0,79736,196],[5737414,1,2,1109,0,83125,1043],
[5760218,1,2,1923,0,84234,2223],[5771617,1,2,2474,0,86157,958],[5781634,1,2,1033,0,88631,439],[5784854,1,2,607,0,89664,282],
[5793117,1,2,20566,0,90271,1104],[5806001,1,2,3344,0,110837,883],[5811710,1,2,1183,0,114181,886],[5823412,1,2,2325,0,115364,1212],
[5835494,1,2,1525,0,117689,681],[5842078,1,2,996,0,119214,846],[5857090,1,2,1766,0,120210,1460],[5862251,1,4,5381,0,121976,245],
[5868176,1,2,791,0,127357,1679],[5882281,1,2,1879,0,128148,1420],[5895417,1,2,1495,0,130027,376],[5916133,1,2,4134,0,131522,2533],
[5928009,1,2,5077,0,135656,1271],[5936564,1,2,2061,0,140733,764],[5956648,1,2,2623,0,142794,1585],[5980815,1,2,1662,0,145417,1898],
[5993229,1,2,3400,0,147079,1110],[6003092,1,2,2104,0,150479,734],[6011082,1,2,1290,0,152583,680],[6015654,1,2,767,0,153873,337],
[6035662,1,2,928,0,154640,3249],[6056921,1,2,4880,0,155568,1350],[6069042,1,2,3197,0,160448,976],[6089829,1,2,3240,0,163645,2204],
[6105200,1,2,4261,0,166885,1413],[6112634,1,2,1614,0,171146,545],[6128459,1,2,956,0,172760,1635],[6135981,1,2,2700,0,173716,660],
[6141599,1,2,1003,0,176416,2416],[6166110,1,2,2493,0,177419,699],[6181174,1,2,1468,0,179912,1043],[6190069,1,4,3205,0,181380,789],
[6205739,1,2,822,0,184585,4518],[6238298,1,2,4784,0,185407,319],[6244294,1,2,1008,0,190191,395],[6247938,1,2,2914,0,191199,173],
[6251910,1,2,2261,0,194113,1624],[6267025,1,2,2190,0,196374,4143],[6357802,1,4,4562,0,198564,844],[6369937,1,2,1393,0,203126,1202],
[6382399,1,2,2537,0,204519,1278],[6396909,1,2,2300,0,207056,1065],[6403429,1,2,2173,0,209356,737],[6412604,1,2,904,0,211529,421],
[6416867,1,2,3179,0,212433,4036],[6449775,1,2,4362,0,215612,359],[6455981,1,2,489,0,219974,235],[6459136,1,2,833,0,220463,155],
[6465473,1,2,268,0,221296,1160],[6477068,1,2,1426,0,221564,565],[6482070,1,2,789,0,222990,311],[6486996,1,2,720,0,223779,406],
[6497465,1,2,4214,0,224499,701],[6508048,1,2,1119,0,228713,1295],[6530233,1,2,1355,0,229832,1879],[7051056,1,4,210998,0,22458,596],
[7055464,1,2,716,0,233456,104],[7078095,1,2,2039,0,234172,2959],[7095515,1,2,3837,0,236211,1022],[7110422,1,2,1138,0,240048,1512],
[7113808,1,2,1572,0,241186,266],[7117094,1,2,1025,0,242758,1647],
], [], [], []),
    session(7233726, 10706766, [
[7238525,1,2,18667,0,21333,515],[7241467,1,2,5637,0,40000,502],[7272810,1,2,16074,0,45637,4093],[7290162,1,2,4171,0,61711,720],
[7294272,1,2,3033,0,65882,325],[7296706,1,2,18917,0,68915,229],[7307214,1,2,5388,0,87832,1083],[7312690,1,4,3245,0,93220,487],
[7314337,1,2,520,0,96465,168],[7316203,1,2,6762,0,96985,137],[7317997,1,2,5693,0,103747,154],[7320591,1,2,9665,0,109440,200],
[7322129,1,2,4823,0,119105,137],[7323801,1,2,10355,0,123928,137],[7369194,1,2,7503,0,134283,5415],[7380143,1,2,6472,0,141786,1190],
[7396300,1,2,3477,0,148258,936],[7400592,1,2,4810,0,151735,363],[7406020,1,2,2069,0,156545,442],[7416219,1,2,1677,0,158614,974],
[7526944,1,2,1822,0,160291,11539],[7598103,1,4,15291,0,162113,8770],[7718032,1,2,12112,0,177404,12638],[7728081,1,4,14931,0,189516,742],
[7804734,1,2,2142,0,204447,8864],[7807383,1,2,9514,0,206589,547],[7812745,1,2,628,0,216103,12302],[7930271,1,2,12378,0,216731,4069],
[7947319,1,2,4432,0,229109,2219],[7966750,1,2,2918,0,233541,2506],[7981184,1,2,3326,0,236459,1093],[8005108,1,2,2220,0,239785,2896],
[8015703,1,2,3201,0,242005,614],[8021871,1,2,674,0,245206,4421],[10358570,1,4,233664,0,17713,3162],[10418914,1,2,4978,0,251377,6665],
[10428760,1,2,7289,0,256355,2336],[10443367,1,2,2508,0,263644,1361],[10455736,1,2,32500,0,21333,544],[10466812,1,2,12306,0,53833,1229],
[10506482,1,2,4326,0,66139,4677],[10546285,1,2,7450,0,70465,4475],[10550717,1,2,4701,0,77915,1623],[10574134,1,2,1793,0,82616,3172],
[10588128,1,2,3250,0,84409,402],[10591323,1,2,476,0,87659,803],[10597545,1,2,1055,0,88135,203],[10605460,1,2,1370,0,89190,1035],
[10609542,1,2,1098,0,90560,459],[10613223,1,2,624,0,91658,306],[10617102,1,2,348,0,92282,639],[10623325,1,2,701,0,92630,548],
[10630146,1,2,645,0,93331,836],[10642387,1,2,900,0,93976,1315],[10646844,1,2,1485,0,94876,363],[10652015,1,2,2869,0,96361,749],
[10657040,1,2,919,0,99230,380],[10660376,1,2,467,0,100149,300],[10673883,1,2,364,0,100616,5762],
], [
[10449826,268090,21468,'auto'],
], [], []),
    session(7233730, 11112370, [
[7243323,1,2,18923,0,21333,1042],[7246157,1,2,15638,0,40256,454],[7269626,1,2,17734,0,55894,2625],[7273124,1,2,15735,0,73628,1420],
[7288544,1,4,3699,0,89363,364],[7290034,1,2,397,0,93062,137],[7292179,1,2,10746,0,93459,198],[7321081,1,2,22144,0,104205,2964],
[7326218,1,2,3924,0,126349,821],[7333522,1,2,899,0,130273,549],[7337216,1,2,780,0,131172,931],[7343360,1,2,2324,0,131952,345],
[7453330,1,2,15574,0,134276,13295],[7468187,1,2,23616,0,149850,475],[7471845,1,2,554,0,173466,331],[7544856,1,2,560,0,174020,8397],
[7550372,1,2,9037,0,174580,119],[7656809,1,2,1096,0,183617,13167],[7663476,1,2,13247,0,184713,12980],[7769268,1,4,13304,0,197960,1151],
[7793103,1,2,2376,0,211264,3582],[7801690,1,2,4182,0,213640,1542],[7814500,1,2,2439,0,217822,2043],[7834756,1,2,3237,0,220261,1524],
[7842828,1,2,1728,0,223498,739],[7851076,1,2,815,0,225226,326],[7852648,1,2,559,0,226041,121],[7862709,1,2,754,0,226600,1464],
[7868789,1,2,1543,0,227354,316],[7870425,1,2,547,0,228897,120],[7877839,1,2,1485,0,229444,1509],[7887863,1,2,1813,0,230929,455],
[7889869,1,2,688,0,232742,121],[7892046,1,2,558,0,233430,213],[7920509,1,2,292,0,233988,3615],[10684436,1,4,217591,0,21333,8548],
[10692697,1,2,13907,0,238924,535],[10694471,1,2,1126,0,252831,120],[10721295,1,2,986,0,253957,3120],[10723542,1,2,3520,0,254943,1686],
[10737740,1,2,2020,0,258463,3192],[10769004,1,2,3444,0,260483,1996],[10776732,1,2,2559,0,263927,661],[10782835,1,2,39386,0,21333,685],
[10787360,1,2,2618,0,60719,95],[10799788,1,2,3979,0,63337,2460],[10813134,1,2,2660,0,67316,412],[10814984,1,2,580,0,69976,95],
[10816796,1,2,2650,0,70556,193],[10871091,1,2,13096,0,73206,6359],[10879878,1,2,7063,0,86302,604],[10886734,1,2,772,0,93365,694],
[10888779,1,2,1148,0,94137,495],[10946434,1,2,9736,0,95285,6242],[10954456,1,2,6457,0,105021,3116],[10994758,1,2,3778,0,111478,3619],
[11006448,1,2,3871,0,115256,801],[11017484,1,2,1953,0,119127,1594],[11026558,1,2,1872,0,121080,241],[11031146,1,2,1007,0,122952,442],
[11038210,1,2,1812,0,123959,838],[11041755,1,2,1006,0,125771,96],[11050188,1,2,1492,0,126777,1308],[11057379,1,2,1478,0,128269,875],
[11062687,1,2,1153,0,129747,214],[11076566,1,2,4888,0,130900,2246],[11084469,1,2,2970,0,135788,95],[11089429,1,2,4396,0,138758,3306],
], [
[10779287,267450,24895,'auto'],
], [], []),
    session(7233734, 10829574, [
[7244735,1,2,18692,0,21333,1272],[7248853,1,2,15868,0,40025,602],[7271552,1,2,7638,0,55893,2282],[7276873,1,2,4437,0,63531,1543],
[7289949,1,2,1620,0,67968,268],[7291858,1,2,870,0,69588,135],[7296907,1,2,7493,0,70458,551],[7298691,1,2,10705,0,77951,175],
[7300618,1,2,5229,0,88656,137],[7304284,1,2,4496,0,93885,380],[7306964,1,2,4957,0,98381,246],[7309664,1,2,9103,0,103338,233],
[7311219,1,2,5838,0,112441,137],[7399789,1,2,10674,0,118279,9854],[7457446,1,2,19099,0,128953,6091],[7461417,1,2,9523,0,148052,301],
[7465799,1,2,5701,0,157575,433],[7470753,1,2,7948,0,163276,534],[7474927,1,2,1505,0,171224,1030],[7486224,1,2,14251,0,172729,664],
[7490766,1,2,3594,0,186980,546],[7603295,1,2,3791,0,190574,11787],[7609656,1,2,14154,0,194365,1003],[7618309,1,2,1083,0,208519,540],
[7694009,1,2,2526,0,209602,8907],[7709298,1,2,9598,0,212128,1872],[7793408,1,2,8900,0,221726,19772],[7877280,1,4,20089,0,230626,1283],
[7923697,1,2,2382,0,250715,6214],[7934615,1,2,7012,0,253097,1290],[7944956,1,2,2088,0,260109,796],[7953223,1,2,1297,0,262197,2039],
[7972136,1,2,2441,0,263494,1764],[7988432,1,2,45192,0,21333,801],[7991502,1,2,882,0,66525,77],[8007907,1,2,3723,0,67407,1905],
[8013561,1,2,3243,0,71130,697],[8021460,1,2,902,0,74373,1044],[8028148,1,2,1106,0,75275,275],[8033149,1,2,406,0,76381,617],
[8039074,1,2,2558,0,76787,428],[8042145,1,2,1235,0,79345,270],[8046170,1,2,576,0,80580,285],[8052811,1,2,2244,0,81156,656],
[8064975,1,2,719,0,83400,1928],[8080450,1,2,3759,0,84119,2135],[8097048,1,2,2560,0,87878,1078],[8112750,1,2,2393,0,90438,5990],
[10667091,1,2,79842,0,21333,532],[10679019,1,2,3344,0,101175,1411],[10683894,1,2,1914,0,104519,285],[10712251,1,2,483,0,106433,2713],
[10719561,1,2,7634,0,106916,622],[10724504,1,2,2398,0,114550,442],[10729076,1,2,830,0,116948,515],[10733690,1,2,810,0,117778,390],
[10749048,1,2,1010,0,118588,1456],[10776021,1,2,2220,0,119598,4785],[10793603,1,2,5283,0,121818,811],[10802598,1,2,1457,0,127101,372],
[10806091,1,2,1558,0,128558,700],[10829424,1,2,763,0,130116,2426],
], [
[7981647,268416,28515,'auto'],
], [], []),
    session(7233736, 11232348, [
[7237953,1,2,18673,0,21333,382],[7239939,1,2,7114,0,40006,356],[7243232,1,2,13891,0,47120,1433],[7256593,1,2,14828,0,61011,229],
[7258372,1,2,3748,0,75839,135],[7263314,1,2,7666,0,79587,548],[7266176,1,2,1540,0,87253,256],[7270350,1,2,1804,0,88793,348],
[7272085,1,2,8378,0,90597,137],[7273706,1,2,4093,0,98975,137],[7286712,1,2,9132,0,103068,1344],[7288339,1,2,8825,0,112200,137],
[7365243,1,2,15596,0,121025,8211],[7370079,1,2,10153,0,136621,626],[7375637,1,2,5767,0,146774,230],[7382958,1,2,1321,0,152541,1560],
[7509377,1,2,6940,0,153862,13188],[7514944,1,2,14200,0,160802,373],[7556231,1,2,3443,0,175002,4606],[7560105,1,2,5377,0,178445,946],
[7574300,1,2,1025,0,183822,763],[7580992,1,4,2925,0,184847,671],[7681206,1,2,704,0,187772,12677],[7684321,1,2,13138,0,188476,12300],
[7779523,1,4,12801,0,201614,364],[7783406,1,2,514,0,214415,1466],[7797185,1,2,1769,0,214929,6283],[7837570,1,2,6848,0,216698,346],
[7842738,1,2,544,0,223546,1089],[7850035,1,2,1293,0,224090,320],[7880281,1,2,333,0,225383,3771],[10908429,1,4,209701,0,21333,418],
[10911301,1,2,1361,0,231034,135],[10961503,1,2,3840,0,232395,5733],[10996061,1,2,17241,0,236235,3567],[10997456,1,2,3671,0,253476,1294],
[11007885,1,2,1874,0,257147,4459],[11046333,1,2,4875,0,259021,2445],[11060782,1,2,2855,0,263896,1062],[11086053,1,2,49991,0,21333,2178],
[11094765,1,2,3970,0,71324,798],[11098546,1,2,1270,0,75294,1076],[11108094,1,2,1410,0,76564,997],[11116316,1,2,1688,0,77974,393],
[11119216,1,2,812,0,79662,224],[11125365,1,2,1418,0,80474,687],[11127713,1,2,1071,0,81892,1433],[11140227,1,2,1933,0,82963,637],
[11144816,1,2,826,0,84896,253],[11147742,1,2,315,0,85722,316],[11152343,1,2,2432,0,86037,337],[11155476,1,2,405,0,88469,309],
[11158691,1,2,371,0,88874,688],[11167886,1,2,2829,0,89245,821],[11174233,1,2,1369,0,92074,511],[11178786,1,2,531,0,93443,553],
[11190409,1,2,4495,0,93974,1175],[11193591,1,2,1237,0,98469,329],[11196235,1,2,371,0,99706,226],[11232212,1,2,249,0,100077,4947],
], [
[11067429,268411,30094,'auto'],
], [], []),
    session(7234083, 10902265, [
[7241387,1,2,18719,0,21333,1116],[7245947,1,2,11245,0,40052,413],[7266586,1,2,24525,0,51297,3280],[7281461,1,4,6796,0,75822,755],
[7291699,1,2,8190,0,82618,749],[7295016,1,2,9580,0,90808,418],[7298841,1,2,8324,0,100388,217],[7362151,1,2,9251,0,108712,6683],
[7365699,1,2,7818,0,117963,402],[7369892,1,2,2679,0,125781,542],[7374609,1,2,620,0,128460,261],[7376161,1,2,296,0,129080,193],
[7379377,1,2,15898,0,129376,342],[7385361,1,2,13929,0,145274,959],[7392449,1,2,1350,0,159203,365],[7568641,1,2,9930,0,160553,19751],
[7649145,1,4,28096,0,170483,9365],[7654331,1,2,9505,0,198579,660],[7663041,1,2,741,0,208084,613],[7765758,1,2,3151,0,208825,12772],
[7792400,1,4,15145,0,211976,3091],[7809333,1,2,3557,0,227121,1614],[7813850,1,2,1695,0,230678,261],[7818078,1,2,869,0,232373,14554],
[7930812,1,2,14630,0,233242,775],[7933434,1,2,1107,0,247872,1278],[7944872,1,2,1354,0,248979,351],[7970476,1,2,437,0,250333,4075],
[7989168,1,2,4576,0,250770,1315],[7994658,1,2,1438,0,255346,498],[8028348,1,2,579,0,256784,4083],[10725488,1,4,241228,0,21333,7913],
[10770651,1,2,24958,0,21333,557],[10773567,1,2,614,0,46291,95],[10776421,1,2,3768,0,46905,380],[10780021,1,2,6325,0,50673,265],
[10788355,1,2,6178,0,56998,867],[10809841,1,2,2446,0,63176,2493],[10814802,1,2,3690,0,65622,820],[10820485,1,2,1015,0,69312,279],
[10823823,1,2,289,0,70327,1292],[10840687,1,2,1872,0,70616,2190],[10851764,1,2,2606,0,72488,258],[10856485,1,2,667,0,75094,1155],
[10866825,1,2,1231,0,75761,550],[10870660,1,2,2007,0,76992,333],[10872910,1,2,474,0,78999,97],[10878204,1,2,2819,0,79473,532],
[10880588,1,2,543,0,82292,483],[10902133,1,2,547,0,82835,2409],
], [
[10766600,271148,16316,'auto'],
], [], []),
    session(8717985, 11565039, [
[8725712,1,2,39565,0,0,903],[8729663,1,2,39482,0,39565,437],[8808433,1,2,14698,0,79047,9625],[8823066,1,2,9703,0,93745,696],
[8827270,1,2,1687,0,103448,594],[8833185,1,2,671,0,105135,281],[8834652,1,2,293,0,105806,94],[8843790,1,2,8152,0,106099,1165],
[8847004,1,2,1177,0,114251,94],[8853311,1,2,9661,0,115428,591],[8857022,1,2,1351,0,125089,340],[8899593,1,2,935,0,126440,5801],
[8909383,1,2,5940,0,127375,94],[8923085,1,2,8028,0,133315,1627],[8980067,1,2,3101,0,141343,6682],[9005411,1,4,7359,0,144444,2184],
[9008306,1,2,2201,0,151803,753],[9076546,1,2,834,0,154004,12671],[9181661,1,2,12730,0,154838,9376],[9196248,1,2,9957,0,167568,1640],
[9210190,1,2,2199,0,177525,1763],[9223468,1,2,2322,0,179724,1728],[9237700,1,2,2287,0,182046,1692],[9252603,1,2,2251,0,184333,1106],
[9260968,1,2,1428,0,186584,284],[9265940,1,2,343,0,188012,1727],[9280150,1,2,2384,0,188355,698],[9285092,1,2,709,0,190739,544],
[9309832,1,2,625,0,191448,2673],[11013736,1,4,175299,0,21333,728],[11021018,1,2,1626,0,196632,234],[11022405,1,2,246,0,198258,94],
[11024656,1,2,6673,0,198504,315],[11026901,1,2,374,0,205177,94],[11037952,1,2,6589,0,205551,1071],[11047332,1,2,1512,0,212140,1318],
[11052447,1,2,1828,0,213652,456],[11060231,1,2,1135,0,215480,703],[11064296,1,2,1003,0,216615,135],[11104072,1,2,11262,0,217618,4484],
[11143772,1,2,10909,0,228880,4648],[11155008,1,2,4750,0,239789,987],[11159114,1,2,6472,0,244539,529],[11163211,1,2,1157,0,251011,195],
[11165330,1,2,333,0,252168,159],[11168453,1,2,299,0,252501,1489],[11181310,1,2,1890,0,252800,2759],[11204088,1,2,2818,0,254690,476],
[11208262,1,2,487,0,257508,2540],[11231813,1,2,3099,0,257995,2931],[11249475,1,2,3490,0,261094,1643],[11272670,1,2,2044,0,264584,2341],
[11295444,1,2,50832,0,21333,1633],[11297676,1,2,1959,0,72165,135],[11388796,1,2,6212,0,74124,11163],[11393455,1,2,11208,0,80336,185],
[11402451,1,2,4284,0,91544,1133],[11413329,1,2,7311,0,95828,986],[11426355,1,2,11423,0,103139,1511],[11442496,1,2,1780,0,114562,3691],
[11462429,1,2,4329,0,116342,1776],[11472748,1,2,1855,0,120671,362],[11477067,1,2,596,0,122526,655],[11483645,1,2,708,0,123122,761],
[11497450,1,2,2724,0,123830,1105],[11499203,1,2,2553,0,126554,118],[11508423,1,2,612,0,129107,1034],[11511810,1,2,1098,0,129719,180],
[11530057,1,2,6726,0,130817,1943],[11564908,1,2,2007,0,137543,4331],
], [
[11279135,269693,31383,'auto'],
], [], []),
    session(8717991, 11989318, [
[8723415,1,2,39511,0,0,574],[8726674,1,2,17128,0,39511,271],[8728952,1,2,25018,0,56639,135],[8751426,1,2,8254,0,81657,3937],
[8770751,1,2,6936,0,89911,879],[8799155,1,2,7580,0,96847,2727],[8801248,1,4,4889,0,104427,762],[8884662,1,2,795,0,109316,10339],
[8900617,1,2,15523,0,110111,1281],[8906892,1,2,9957,0,125634,689],[8927746,1,2,20334,0,135591,2391],[9010894,1,4,14651,0,155925,9419],
[9027652,1,2,15613,0,170576,1668],[9148783,1,2,2939,0,186189,14133],[9153551,1,2,14214,0,189128,5767],[9193921,1,2,5826,0,203342,2932],
[9216455,1,2,3829,0,209168,3117],[9238317,1,2,3992,0,212997,2825],[9268988,1,2,3700,0,216989,4871],[9296328,1,2,5073,0,220689,275],
[9301133,1,2,488,0,225762,686],[9306231,1,2,870,0,226250,438],[9319212,1,2,750,0,227120,1340],[9321294,1,2,1549,0,227870,612],
[9353353,1,2,693,0,229419,3469],[11211605,1,4,214130,0,21333,748],[11219176,1,2,3973,0,235463,554],[11223087,1,2,6914,0,239436,96],
[11226786,1,2,8313,0,246350,405],[11240536,1,2,1116,0,254663,2605],[11253739,1,2,3868,0,255779,793],[11272819,1,2,6034,0,259647,1895],
[11280140,1,2,61700,0,21333,607],[11289677,1,2,12261,0,83033,1063],[11292347,1,2,1210,0,95294,166],[11387963,1,2,4858,0,96504,11063],
[11392347,1,2,18882,0,101362,310],[11399061,1,2,1844,0,120244,699],[11402393,1,2,2355,0,122088,269],[11404456,1,2,385,0,124443,197],
[11406555,1,2,356,0,124828,118],[11416565,1,2,2219,0,125184,1190],[11515557,1,2,1254,0,127403,11864],[11519286,1,2,13411,0,128657,209],
[11529210,1,2,322,0,142068,1131],[11533962,1,2,2276,0,142390,2012],[11558733,1,2,3537,0,144666,1361],[11563011,1,2,1518,0,148203,371],
[11566293,1,2,1231,0,149721,1104],[11574589,1,2,1870,0,150952,889],[11581734,1,2,948,0,152822,1032],[11590415,1,2,1275,0,153770,300],
[11615287,1,2,359,0,155045,3214],[11622246,1,2,4383,0,155404,3833],[11650255,1,2,3997,0,159787,763],[11674374,1,2,822,0,163784,4460],
[11688360,1,2,4703,0,164606,2171],[11704062,1,2,2414,0,169309,404],[11717602,1,2,463,0,171723,2900],[11750755,1,2,3064,0,172186,3882],
[11763552,1,2,4158,0,175250,2333],[11779914,1,2,2813,0,179408,1194],[11787800,1,2,1516,0,182221,469],[11795670,1,2,1093,0,183737,634],
[11798214,1,2,698,0,184830,156],[11819302,1,2,3775,0,185528,4218],[11834304,1,2,4297,0,189303,301],[11837413,1,2,486,0,193600,444],
[11844115,1,2,557,0,194086,387],[11852703,1,2,7582,0,194643,920],[11861826,1,2,2527,0,202225,982],[11864161,1,2,1169,0,204752,142],
[11867567,1,2,420,0,205921,790],[11879971,1,2,1033,0,206341,1779],[11890479,1,2,2528,0,207374,428],[11892759,1,2,468,0,209902,874],
[11911625,1,2,1285,0,210370,1504],[11918332,1,2,1645,0,211655,485],[11948371,1,2,549,0,213300,9210],
], [
[11273694,272346,35759,'auto'],
], [], []),
    session(8717997, 12253371, [
[8724706,1,2,39522,0,0,840],[8728909,1,2,5941,0,39522,399],[8732134,1,2,12990,0,45463,119],[8733957,1,2,22106,0,58453,135],
[8756766,1,2,7708,0,80559,2493],[8765449,1,4,7064,0,88267,2086],[8781013,1,2,2167,0,95331,570],[8784949,1,2,601,0,97498,847],
[8847820,1,2,10541,0,98099,6983],[8852692,1,2,16230,0,108640,511],[8854648,1,2,5565,0,124870,208],[8857403,1,2,7847,0,130435,294],
[8864133,1,2,4093,0,138282,521],[8867445,1,2,5281,0,142375,456],[8882629,1,2,2481,0,147656,1739],[9023121,1,2,2055,0,150137,15008],
[9035354,1,4,16802,0,152192,1690],[9103327,1,2,4930,0,168994,8638],[9118473,1,2,8720,0,173924,430],[9127720,1,2,1431,0,182644,857],
[9195486,1,2,1880,0,184075,8410],[9198083,1,2,8582,0,185955,6925],[9254200,1,2,6984,0,194537,1727],[9268078,1,2,2013,0,201521,1002],
[9300113,1,2,1061,0,203534,4062],[9302762,1,2,4121,0,204595,971],[9310463,1,2,1293,0,208716,1259],[9320327,1,2,1660,0,210009,1139],
[9329541,1,2,1540,0,211669,1244],[9340115,1,2,1645,0,213209,1413],[9349853,1,2,1814,0,214854,1132],[9358883,1,2,1533,0,216668,938],
[9366333,1,2,1260,0,218201,1184],[9375520,1,2,1260,0,219461,199],[9380692,1,2,568,0,220721,730],[9390629,1,2,912,0,221289,3546],
[9411082,1,2,3624,0,222201,249],[9418194,1,2,334,0,225825,1073],[9428143,1,2,1155,0,226159,3689],[11578040,1,4,212351,0,21333,418],
[11582406,1,2,3562,0,233684,201],[11595350,1,2,6800,0,237246,1633],[11602646,1,2,5450,0,244046,359],[11607283,1,2,12857,0,249496,509],
[11650309,1,2,51220,0,21333,204],[11654370,1,2,490,0,72553,555],[11657597,1,2,1422,0,73043,222],[11659899,1,2,807,0,74465,313],
[11668378,1,2,731,0,75272,665],[11670592,1,2,22131,0,76003,135],[11682028,1,2,18087,0,98134,1226],[11686751,1,2,6832,0,116221,4030],
[11712256,1,2,4747,0,123053,4027],[11799590,1,2,4349,0,127800,7741],[11868408,1,2,15955,0,132149,7676],[11876376,1,2,10092,0,148104,331],
[11917578,1,2,677,0,158196,4838],[11941404,1,2,5365,0,158873,7446],[11979098,1,2,8084,0,164238,387],[11989610,1,2,893,0,172322,1843],
[11996760,1,2,2007,0,173215,274],[11999965,1,2,608,0,175222,2441],[12021358,1,2,2690,0,175830,2499],[12040498,1,2,2900,0,178520,1846],
[12052956,1,2,2168,0,181420,814],[12058568,1,2,978,0,183588,2037],[12081784,1,2,2359,0,184566,1192],[12089784,1,2,5906,0,186925,687],
[12092768,1,2,821,0,192831,291],[12096612,1,2,350,0,193652,187],[12106890,1,2,4760,0,194002,1846],[12117058,1,2,2010,0,198762,801],
[12134604,1,2,1401,0,200772,1779],[12144445,1,2,3122,0,202173,854],[12147203,1,2,2300,0,205295,2284],[12163442,1,2,2348,0,207595,352],
[12173215,1,2,524,0,209943,1123],[12191011,1,2,1232,0,210467,2357],[12201751,1,2,2422,0,211699,248],[12209286,1,2,8602,0,214121,860],
[12253220,1,2,1240,0,222723,5368],
], [
[11647436,266151,30354,'auto'],
], [], []),
    session(8718004, 12242707, [
[8725027,1,2,39515,0,0,730],[8728141,1,2,38408,0,39515,360],[8749520,1,2,7942,0,77923,2422],[8755998,1,2,8912,0,85865,466],
[8930150,1,2,7284,0,94777,20583],[8944532,1,4,21117,0,102061,744],[8951365,1,2,8733,0,123178,544],[8956648,1,2,4646,0,131911,528],
[8965559,1,2,7471,0,136557,1182],[9005672,1,2,4302,0,144028,5338],[9021825,1,2,7792,0,148330,983],[9088468,1,2,1824,0,156122,7296],
[9097824,1,2,9557,0,157946,684],[9100785,1,2,999,0,167503,1917],[9118225,1,2,1998,0,168502,526],[9208925,1,2,707,0,170500,10262],
[9215332,1,2,10369,0,171207,4838],[9277306,1,2,4897,0,181576,6300],[9296725,1,2,6359,0,186473,1760],[9312621,1,2,1819,0,192832,632],
[9317542,1,2,1378,0,194651,725],[9320554,1,2,889,0,196029,2716],[9340812,1,2,2959,0,196918,1448],[9363771,1,2,2232,0,199877,1532],
[9391370,1,2,1613,0,202109,2693],[11578488,1,4,186863,0,21333,594],[11584014,1,2,7202,0,208196,230],[11597598,1,2,5194,0,215398,2449],
[11612304,1,2,3479,0,220592,532],[11620825,1,2,13472,0,224071,995],[11701742,1,2,3671,0,237543,9644],[11720550,1,2,11487,0,241214,1689],
[11727404,1,2,3088,0,252701,1214],[11734624,1,2,1457,0,255789,3177],[11756504,1,2,3236,0,257246,2429],[11773723,1,2,2751,0,260482,4180],
[11802608,1,2,47023,0,21333,439],[11804579,1,2,594,0,68356,98],[11806134,1,2,3306,0,68950,2100],[11826026,1,2,2422,0,72256,719],
[11896969,1,2,5306,0,74678,8079],[11915745,1,2,11970,0,79984,1969],[11933057,1,2,6061,0,91954,1734],[11950118,1,2,2464,0,98015,2624],
[11959261,1,2,4273,0,100479,96],[12011345,1,2,3904,0,104752,6183],[12015596,1,2,7558,0,108656,1836],[12030007,1,2,2000,0,116214,1138],
[12037375,1,2,1302,0,118214,1992],[12061022,1,2,2393,0,119516,1838],[12072460,1,2,7009,0,121909,699],[12074249,1,2,1337,0,128918,135],
[12076441,1,2,1539,0,130255,1874],[12119469,1,2,2038,0,131794,3713],[12122653,1,2,4522,0,133832,1951],[12135788,1,2,2115,0,138354,281],
[12146062,1,2,724,0,140469,1159],[12152020,1,2,1588,0,141193,256],[12157578,1,2,3718,0,142781,1104],[12163766,1,2,1503,0,146499,236],
[12165837,1,2,515,0,148002,118],[12177880,1,2,287,0,148517,1379],[12193920,1,2,1443,0,148804,2078],[12200369,1,2,2355,0,150247,258],
[12242589,1,2,322,0,152602,5885],
], [
[11797880,269522,30374,'auto'],
], [], []),
    session(8718011, 12046972, [
[8723885,1,2,39488,0,0,682],[8727229,1,2,5782,0,39488,358],[8748999,1,2,12949,0,45270,3231],[8760108,1,2,3307,0,58219,91],
[8762096,1,2,22310,0,61526,135],[8765770,1,2,9109,0,83836,482],[8769133,1,2,7576,0,92945,186],[8908547,1,2,3069,0,100521,15438],
[8910515,1,4,17600,0,103590,465],[8918060,1,2,498,0,121190,506],[8920877,1,2,585,0,121688,704],[8932014,1,2,1273,0,122273,1027],
[8944358,1,4,6178,0,123546,1816],[8951823,1,2,1897,0,129724,359],[8964780,1,2,16101,0,131621,1453],[9049142,1,2,6478,0,147722,9127],
[9100416,1,2,12123,0,154200,5929],[9106874,1,2,6472,0,166323,1539],[9168180,1,2,1618,0,172795,6358],[9171290,1,2,6842,0,174413,5056],
[9214720,1,2,5115,0,181255,1080],[9220060,1,2,7633,0,186370,2281],[9234656,1,2,3077,0,194003,2629],[9254524,1,2,3109,0,197080,750],
[9293315,1,2,934,0,200189,4277],[9295223,1,2,4299,0,201123,135],[9297970,1,2,3216,0,205422,2329],[9314183,1,2,3125,0,208638,2343],
[9332074,1,2,3139,0,211763,2669],[9358972,1,2,3623,0,214902,1394],[9368582,1,2,1470,0,218525,187],[9376025,1,2,535,0,219995,928],
[9396075,1,2,6063,0,220530,2183],[9399845,1,2,2756,0,226593,1564],[9417764,1,2,2044,0,229349,2862],[9433075,1,2,3125,0,231393,321],
[9438978,1,2,869,0,234518,627],[9442252,1,2,742,0,235387,972],[9450312,1,2,1342,0,236129,456],[9463461,1,2,723,0,237471,1965],
[9472564,1,2,2605,0,238194,2980],[11290949,1,4,224438,0,21333,736],[11297642,1,2,1222,0,245771,225],[11300603,1,2,10370,0,246993,382],
[11347097,1,2,52624,0,21333,335],[11361922,1,2,2481,0,73957,2758],[11374348,1,2,2837,0,76438,198],[11379626,1,2,654,0,79275,466],
[11381569,1,2,4431,0,79929,138],[11384203,1,2,13812,0,84360,253],[11387439,1,2,9821,0,98172,222],[11391842,1,2,5453,0,107993,593],
[11395929,1,2,657,0,113446,96],[11494849,1,2,6084,0,114103,11320],[11499764,1,2,11545,0,120187,254],[11512398,1,2,625,0,131732,1299],
[11519398,1,2,1989,0,132357,794],[11535071,1,2,3460,0,134346,1860],[11540302,1,2,1917,0,137806,97],[11548647,1,2,3461,0,139723,1025],
[11552650,1,2,2494,0,143184,229],[11555387,1,2,742,0,145678,224],[11589875,1,2,338,0,146420,5208],[11604567,1,2,5285,0,146758,227],
[11606227,1,2,285,0,152043,96],[11610687,1,2,4299,0,152328,509],[11622815,1,2,1668,0,156627,1427],[11691043,1,2,2395,0,158295,8170],
[11698659,1,2,8225,0,160690,95],[11705748,1,2,4391,0,168915,884],[11720656,1,2,1379,0,173306,1454],[11723346,1,2,2368,0,174685,179],
[11726083,1,2,1028,0,177053,1758],[11739042,1,2,1980,0,178081,746],[11744199,1,2,989,0,180061,3525],[11772910,1,2,3584,0,181050,606],
[11776485,1,2,926,0,184634,458],[11796650,1,2,2647,0,185560,2398],[11800058,1,2,2885,0,188207,141],[11801318,1,2,358,0,191092,3651],
[11857336,1,2,3710,0,191450,5812],[11875052,1,2,6371,0,195160,628],[11880414,1,2,2109,0,201531,384],[11887531,1,2,1980,0,203640,486],
[11908017,1,2,1176,0,205620,5375],[11931104,1,2,5560,0,206796,323],[11933864,1,2,421,0,212356,213],[11943208,1,2,4239,0,212777,1106],
[11950154,1,2,1530,0,217016,925],[11957139,1,2,1267,0,218546,896],[11988578,1,2,958,0,219813,3003],[11992560,1,2,3430,0,220771,971],
[12001313,1,2,1211,0,224201,322],[12046849,1,2,384,0,225412,5683],
], [
[11342532,264032,29654,'auto'],
], [], []),
    session(8718017, 9282137, [
[8723886,2,2,37575,0,0,405],[8742858,2,2,13949,0,37575,2113],[8746911,2,2,11300,0,51524,253],[8750408,2,2,6929,0,62824,310],
[8756920,2,2,20601,0,69753,564],[8761667,2,2,28342,0,90354,199],[8766767,2,2,17458,0,118696,338],[8783188,2,2,18859,0,136154,1771],
[8877882,2,2,9199,0,155013,13221],[8894292,2,2,16838,0,164212,1309],[8914598,2,2,1980,0,181050,2035],[8918495,2,4,4197,0,183030,1754],
[8995093,2,4,2188,0,187227,8944],[9003469,2,4,9598,0,189415,483],[9079668,2,2,1726,0,199013,10886],[9088556,2,2,13182,0,200739,873],
[9133566,2,2,1595,0,213921,5348],[9139200,2,2,6245,0,215516,9259],[9218210,2,2,9339,0,221761,4384],[9230091,2,2,5392,0,231100,2838],
[9243718,2,2,3544,0,236492,480],[9247602,2,2,891,0,240036,263],[9251570,2,2,343,0,240927,310],[9255337,2,2,390,0,241270,313],
[9267267,2,2,437,0,241660,3929],
], [], [], []),
    session(8718023, 9509345, [
[8723293,2,2,37621,0,0,312],[8728870,2,2,5540,0,37621,388],[8748933,2,2,8228,0,43161,2011],[8758609,2,2,9522,0,51389,1156],
[8764042,2,2,9813,0,60911,693],[8778853,2,2,14023,0,70724,1601],[8791523,2,2,7267,0,84747,1063],[8794377,2,2,8209,0,92014,149],
[8796818,2,2,9734,0,100223,115],[8802552,2,2,9566,0,109957,521],[8807761,2,2,22058,0,119523,252],[8814070,2,2,21601,0,141581,364],
[8833897,2,2,20062,0,163182,2395],[8843725,2,2,7564,0,183244,1118],[8850756,2,2,9636,0,190808,565],[8879411,2,2,7785,0,200444,3788],
[8893623,2,2,4639,0,208229,1284],[8902885,2,2,1601,0,212868,399],[8910572,2,2,755,0,214469,848],[8916321,2,2,1342,0,215224,603],
[8921141,2,2,4799,0,216566,476],[8931964,2,2,1203,0,221365,1305],[8956571,2,4,3070,0,222568,5482],[8983071,2,4,5862,0,225638,837],
[8997690,2,2,1481,0,231500,1098],[9033310,2,2,1504,0,232981,3255],[9039048,2,2,7819,0,234485,567],[9045803,2,2,1481,0,242304,700],
[9071964,2,2,1076,0,243785,2688],[9082352,2,2,5143,0,244861,780],[9087932,2,2,4800,0,250004,378],[9096253,2,2,2407,0,254804,833],
[9178021,2,2,2990,0,257211,10540],[9186059,2,2,11594,0,260201,404],[9189602,2,2,440,0,271795,244],[9246983,2,2,297,0,272235,8248],
[9271302,2,2,9184,0,272532,10748],[9329273,2,2,10828,0,281716,2923],[9342830,2,2,3629,0,292544,529],[9361643,2,2,3125,0,296173,8968],
[9399324,2,2,11074,0,299298,490],[9423409,2,2,1842,0,310372,6571],[9445675,2,2,7977,0,312214,385],[9452495,2,2,780,0,320191,1007],
[9458053,2,2,1213,0,320971,355],[9474162,2,2,3203,0,322184,3041],[9482483,2,2,3647,0,325387,954],[9509206,2,2,1272,0,329034,3050],
], [], [], []),
    session(8718028, 9329092, [
[8723147,2,2,37650,0,0,378],[8736592,2,2,8399,0,37650,1415],[8740668,2,2,4515,0,46049,239],[8767013,2,2,6634,0,50564,2949],
[8771322,2,4,7123,0,57198,530],[8778978,2,2,5766,0,64321,836],[8788382,2,2,867,0,70087,474],[8794213,2,2,505,0,70954,528],
[8799045,2,2,6730,0,71459,375],[8812137,2,2,9013,0,78189,1655],[8823616,2,2,4116,0,87202,648],[8826923,2,2,14263,0,91318,244],
[8831855,2,2,13515,0,105581,321],[8836401,2,2,12165,0,119096,346],[8841301,2,2,15870,0,131261,448],[8845149,2,2,15896,0,147131,279],
[8849184,2,2,15216,0,163027,316],[8852889,2,2,14151,0,178243,342],[8902628,2,2,19385,0,192394,6434],[8930053,2,2,6695,0,211779,6880],
[8953142,2,4,7197,0,218474,982],[8964259,2,2,3779,0,225671,6943],[9020523,2,4,7301,0,229450,1584],[9025970,2,2,3172,0,236751,370],
[9053999,2,2,8056,0,239923,3395],[9061752,2,2,9514,0,247979,512],[9069537,2,2,7812,0,257493,879],[9115674,2,2,9841,0,265305,5862],
[9161307,2,2,6496,0,275146,5137],[9185691,2,2,5512,0,281642,3003],[9199661,2,2,3194,0,287154,13433],[9274947,2,2,13513,0,290348,1786],
[9286077,2,2,2405,0,303861,1280],[9298719,2,2,1686,0,306266,794],[9304190,2,2,1109,0,307952,585],[9313779,2,2,829,0,309061,2931],
], [], [], []),
    session(8718387, 9205914, [
[8723173,2,2,37669,0,0,365],[8733853,2,2,10157,0,37669,1297],[8740158,2,2,12790,0,47826,409],[8750203,2,2,19001,0,60616,1453],
[8755633,2,2,3648,0,79617,357],[8764691,2,2,1808,0,83265,862],[8771657,2,2,17257,0,85073,678],[8779213,2,2,4529,0,102330,809],
[8786895,2,2,1340,0,106859,794],[8791601,2,2,18568,0,108199,373],[8794680,2,2,13673,0,126767,227],[8799271,2,2,16149,0,140440,687],
[8805131,2,2,12879,0,156589,823],[8809109,2,2,13956,0,169468,130],[8827489,2,2,12158,0,183424,2491],[8843411,2,2,3671,0,195582,2096],
[8877967,2,2,2690,0,199253,4171],[8883119,2,2,4692,0,201943,380],[8959788,2,2,1877,0,206635,14451],[9062751,2,4,15087,0,208512,12384],
[9067569,2,2,12901,0,223599,9585],[9126641,2,2,9665,0,236500,292],[9133378,2,2,1026,0,246165,2187],[9156860,2,2,2716,0,247191,2238],
[9165256,2,2,2563,0,249907,641],[9187185,2,2,663,0,252470,3514],[9205748,2,2,3638,0,253133,1868],
], [], [], []),
    session(9453850, 12835046, [
[9459604,1,2,21516,0,17713,667],[9462654,1,2,14647,0,39229,644],[9492966,1,2,5854,0,53876,3065],[9498456,1,4,5286,0,59730,1675],
[9515674,1,2,1750,0,65016,363],[9516732,1,2,394,0,66766,121],[9518967,1,2,10028,0,67160,135],[9520542,1,2,10927,0,77188,135],
[9541181,1,2,18553,0,88115,2372],[9546872,1,2,4788,0,106668,415],[9556747,1,2,15130,0,111456,1203],[9574989,1,2,14099,0,126586,2704],
[9605585,1,4,11387,0,140685,3074],[9703336,1,2,5929,0,152072,11354],[9730807,1,2,17651,0,158001,2259],[9748261,1,2,11027,0,175652,1561],
[9754647,1,2,3566,0,186679,538],[9759336,1,2,2359,0,190245,260],[9766341,1,2,397,0,192604,975],[9774042,1,2,1095,0,193001,807],
[9806213,1,2,5386,0,194096,3297],[9812012,1,2,3770,0,199482,600],[9872953,1,2,1838,0,203252,16319],[9960387,1,2,16395,0,205090,1019],
[9991727,1,2,1095,0,221485,3905],[12234296,1,4,209947,0,17713,1008],[12242986,1,2,1736,0,227660,191],[12248029,1,2,1112,0,229396,473],
[12258061,1,2,18585,0,230508,2305],[12273520,1,2,2486,0,249093,376],[12277081,1,2,2203,0,251579,224],[12341222,1,2,677,0,253782,7889],
[12355175,1,2,9319,0,254459,1346],[12372031,1,2,2371,0,263778,1626],[12380444,1,2,34577,0,22458,692],[12383760,1,2,788,0,57035,160],
[12402116,1,2,3640,0,57823,2703],[12409237,1,2,2780,0,61463,234],[12414876,1,2,2056,0,64243,928],[12427254,1,2,3261,0,66299,1135],
[12447645,1,2,3265,0,69560,2307],[12457506,1,2,3155,0,72825,317],[12461186,1,2,546,0,75980,354],[12463694,1,2,407,0,76526,93],
[12488790,1,2,4696,0,76933,3636],[12497820,1,2,3691,0,81629,95],[12522575,1,2,3434,0,85320,3006],[12531236,1,2,3231,0,88754,979],
[12534838,1,2,1138,0,91985,183],[12563266,1,2,8504,0,93123,3356],[12578556,1,2,7538,0,101627,1388],[12586280,1,2,1747,0,109165,898],
[12598626,1,2,1695,0,110912,1177],[12606117,1,2,1610,0,112607,655],[12631806,1,2,1402,0,114217,2627],[12640671,1,2,2862,0,115619,570],
[12655882,1,2,1180,0,118481,1335],[12670813,1,2,7636,0,119661,1667],[12675905,1,2,3562,0,127297,848],[12682926,1,2,1124,0,130859,408],
[12689289,1,2,898,0,131983,681],[12700631,1,2,796,0,132881,1092],[12724279,1,2,1135,0,133677,2637],[12747344,1,2,2979,0,134812,2314],
[12753794,1,2,2499,0,137791,6320],[12811641,1,2,6379,0,140290,939],[12816228,1,2,1047,0,146669,316],[12834931,1,2,375,0,147716,2180],
], [
[12373867,268084,21889,'auto'],
], [], []),
    session(9453892, 12614952, [
[9464694,1,2,21528,0,17713,1374],[9469210,1,2,9111,0,39241,694],[9476967,1,2,29344,0,48352,1629],[9542281,1,2,17217,0,77696,6595],
[9545372,1,2,7355,0,94913,931],[9560041,1,2,2060,0,102268,907],[9561869,1,2,12063,0,104328,137],[9564744,1,2,10616,0,116391,250],
[9658079,1,2,8764,0,127007,11546],[9666758,1,2,22768,0,135771,404],[9798535,1,2,12253,0,158539,15032],[9805771,1,4,17491,0,170792,521],
[9821664,1,2,1864,0,188283,2120],[9876095,1,2,4971,0,190147,5058],[9881345,1,2,6649,0,195118,685],[9912666,1,2,1200,0,201767,2624],
[9929347,1,2,2938,0,202967,1566],[9931911,1,2,1849,0,205905,3260],[9959306,1,2,3319,0,207754,6480],[10020259,1,2,6539,0,211073,1021],
[10034127,1,2,1219,0,217612,2655],[10053150,1,2,2714,0,218831,710],[10059690,1,4,3656,0,221545,762],[10185008,1,2,1191,0,225201,121],
[10189210,1,2,284,0,226392,482],[10192697,1,2,541,0,226676,322],[10199835,1,2,645,0,227217,3957],[12447177,1,4,210720,0,22458,780],
[12458461,1,2,1666,0,233178,927],[12464319,1,2,4429,0,234844,326],[12510441,1,2,10096,0,239273,6302],[12518826,1,2,7167,0,249369,664],
[12542829,1,2,9282,0,256536,2802],[12559483,1,2,45293,0,22458,1839],[12568242,1,2,3268,0,67751,761],[12581841,1,2,1310,0,71019,1384],
[12603247,1,2,1629,0,72329,2568],[12606427,1,2,2627,0,73958,1443],
], [
[12544616,268844,27945,'auto'],
], [], []),
    session(9800647, 13526861, [
[9807103,1,2,16913,0,22458,743],[9812271,1,2,10742,0,39371,483],[9816728,1,2,1085,0,50113,427],[9836117,1,2,13207,0,51198,3344],
[9854932,1,4,5619,0,64405,452],[9857055,1,2,485,0,70024,164],[9858982,1,2,8571,0,70509,148],[9861089,1,2,9423,0,79080,245],
[9888572,1,2,20751,0,88503,3101],[9897905,1,2,3559,0,109254,581],[9902301,1,2,804,0,112813,207],[9906691,1,2,4030,0,113617,338],
[9912848,1,2,10043,0,117647,625],[9924356,1,2,3508,0,127690,1258],[9926122,1,2,6072,0,131198,137],[9936004,1,2,7866,0,137270,1259],
[9947619,1,2,9376,0,145136,1330],[9952874,1,2,9457,0,154512,496],[9966400,1,2,11694,0,163969,1330],[9973788,1,4,2509,0,175663,1169],
[9987422,1,2,1247,0,178172,1120],[10008455,1,2,6746,0,179419,2169],[10017023,1,2,4642,0,186165,1071],[10112047,1,2,2985,0,190807,10547],
[10119360,1,2,12828,0,193792,981],[10133371,1,2,4367,0,206620,1583],[10144842,1,2,3090,0,210987,1128],[10157410,1,2,3195,0,214077,1004],
[10191080,1,2,1377,0,217272,4182],[10197256,1,2,5225,0,218649,480],[10202194,1,2,605,0,223874,430],[10217179,1,2,1687,0,224479,1228],
[10259862,1,2,2488,0,226166,4464],[10281087,1,2,5273,0,228654,2241],[10285622,1,2,2879,0,233927,516],[10291207,1,2,670,0,236806,351],
[10326022,1,2,546,0,237476,3823],[10344882,1,2,4441,0,238022,2034],[10348441,1,2,2076,0,242463,11199],[10438926,1,2,11275,0,244539,349],
[10441909,1,2,390,0,255814,314],[10444738,1,2,390,0,256204,4098],[12809521,1,4,239830,0,22458,586],[12828829,1,2,1452,0,262288,1645],
[12853181,1,2,28558,0,22458,441],[12855911,1,2,565,0,51016,96],[12858430,1,2,19798,0,51581,235],[12861710,1,2,537,0,71379,314],
[12894976,1,2,5891,0,71916,3710],[12898530,1,2,4125,0,77807,364],[12914968,1,2,392,0,81932,1576],[12919450,1,2,1635,0,82324,517],
[12923188,1,2,14265,0,83959,440],[12926188,1,2,463,0,98224,97],[12948003,1,2,8155,0,98687,2925],[12951543,1,2,2941,0,106842,97],
[12978971,1,2,9821,0,109783,3074],[13003154,1,2,5302,0,119604,2510],[13005481,1,2,4310,0,124906,143],[13011595,1,2,4607,0,129216,691],
[13014366,1,2,733,0,133823,142],[13016799,1,2,1057,0,134556,472],[13021952,1,2,650,0,135613,400],[13050912,1,2,1566,0,136263,3573],
[13057571,1,2,3628,0,137829,95],[13104942,1,2,16116,0,141457,5373],[13212694,1,2,7188,0,157573,12019],[13243014,1,2,14806,0,164761,1459],
[13255709,1,2,2281,0,179567,353],[13266364,1,2,1176,0,181848,1005],[13284002,1,2,1281,0,183024,650],[13335483,1,2,1751,0,184305,4486],
[13349720,1,2,4623,0,186056,357],[13358617,1,2,777,0,190679,7851],[13438017,1,2,7910,0,191456,811],[13447133,1,2,1533,0,199366,563],
[13456061,1,2,622,0,200899,470],[13469182,1,2,529,0,201521,514],[13483150,1,2,609,0,202050,336],[13492286,1,2,395,0,202659,4180],
], [
[12849465,266533,17093,'auto'],
], [], []),
    session(9800654, 13642199, [
[9808012,1,2,17030,0,22458,690],[9811440,1,2,6607,0,39488,298],[9814645,1,2,2872,0,46095,911],[9824262,1,2,2286,0,48967,462],
[9827548,1,2,4804,0,51253,210],[9842081,1,2,4568,0,56057,2439],[9858588,1,2,2517,0,60625,942],[9859791,1,2,1015,0,63142,99],
[9862188,1,2,23843,0,64157,135],[9886974,1,2,9484,0,88000,2863],[9892654,1,2,6131,0,97484,470],[9931969,1,2,22907,0,103615,4769],
[9940983,1,2,12644,0,126522,1177],[9951248,1,2,4650,0,139166,700],[9955242,1,2,8310,0,143816,403],[9967020,1,2,3635,0,152126,1127],
[9970256,1,2,1878,0,155761,245],[10012075,1,2,842,0,157639,4488],[10017905,1,2,4623,0,158481,2856],[10107059,1,2,3059,0,163104,8990],
[10121131,1,2,12796,0,166163,1096],[10145140,1,2,2888,0,178959,2864],[10152318,1,2,3299,0,181847,659],[10156654,1,2,3073,0,185146,488],
[10164689,1,2,2042,0,188219,780],[10170714,1,2,911,0,190261,492],[10176177,1,2,1356,0,191172,764],[10188574,1,2,1487,0,192528,1297],
[10195395,1,2,5984,0,194015,948],[10220849,1,2,2389,0,199999,3133],[10280390,1,2,3172,0,202388,8174],[10300911,1,2,8250,0,205560,93],
[10308039,1,4,2255,0,213810,636],[10316034,1,2,669,0,216065,2992],[10352489,1,2,3068,0,216734,2385],[10368329,1,4,2856,0,219802,1478],
[10385238,1,2,4093,0,222658,1756],[10407362,1,2,2132,0,226751,5002],[10437844,1,2,5078,0,228883,447],[10452070,1,2,483,0,233961,2678],
[10465589,1,2,2754,0,234444,534],[10472990,1,2,671,0,237198,737],[10653802,1,2,1197,0,237869,665],[10660047,1,2,864,0,239066,257],
[10688313,1,2,338,0,239930,3469],[12809993,1,4,222870,0,22458,570],[12816162,1,2,1115,0,245328,212],[12820140,1,2,17139,0,246443,446],
[12822754,1,2,3032,0,263582,134],[12866378,1,2,46445,0,22458,2199],[12869803,1,2,4190,0,68903,1102],[12881631,1,4,3369,0,73093,267],
[12886865,1,2,3587,0,76462,1023],[12894735,1,2,1054,0,80049,801],[12904641,1,2,815,0,81103,251],[12908825,1,2,3852,0,81918,440],
[12917664,1,2,4179,0,85770,911],[12927918,1,2,2628,0,89949,915],[12955591,1,2,13773,0,92577,3152],[12973478,1,2,5659,0,106350,1837],
[12982612,1,2,6282,0,112009,1122],[13004331,1,2,1687,0,118291,2156],[13012681,1,4,3792,0,119978,656],[13026370,1,2,899,0,123770,1492],
[13032256,1,2,5149,0,124669,648],[13035588,1,2,1090,0,129818,96],[13038976,1,2,8554,0,130908,445],[13042549,1,2,501,0,139462,96],
[13057185,1,2,2672,0,139963,1977],[13137280,1,2,3268,0,142635,9700],[13145591,1,2,10618,0,145903,699],[13154407,1,2,1278,0,156521,1344],
[13168983,1,2,1448,0,157799,844],[13186549,1,2,1471,0,159247,701],[13196816,1,2,2272,0,160718,653],[13207800,1,2,820,0,162990,381],
[13216419,1,2,2435,0,163810,702],[13237034,1,2,756,0,166245,816],[13247425,1,2,1157,0,167001,135],[13254888,1,2,6145,0,168158,452],
[13264522,1,2,802,0,174303,399],[13286022,1,2,5022,0,175105,1933],[13335530,1,2,2631,0,180127,4542],[13350361,1,2,13336,0,182758,621],
[13399605,1,2,994,0,196094,4938],[13411714,1,2,5766,0,197088,7959],[13522133,1,2,8018,0,202854,903],[13534499,1,2,1396,0,210872,1753],
[13579374,1,2,2312,0,212268,353],[13593316,1,2,442,0,214580,477],[13641671,1,2,541,0,215022,3125],
], [
[12844464,267153,26942,'auto'],
], [], []),
    session(9800660, 13099002, [
[9806024,1,2,16965,0,22458,670],[9810314,1,2,10681,0,39423,625],[9816068,1,2,1424,0,50104,432],[9818985,1,2,589,0,51528,374],
[9823345,1,2,13154,0,52117,274],[9826479,1,2,622,0,65271,1788],[9842180,1,2,1861,0,65893,113],[9843909,1,2,10519,0,67754,135],
[9845587,1,2,10207,0,78273,135],[9851712,1,2,17374,0,88480,816],[9856087,1,2,10188,0,105854,137],[9863009,1,2,14189,0,116042,916],
[9869803,1,2,2410,0,130231,293],[9873348,1,2,6825,0,132641,776],[9879935,1,2,841,0,139466,741],[9886731,1,2,817,0,140307,259],
[9898968,1,2,11260,0,141124,1914],[9914733,1,2,8841,0,152384,1488],[9951627,1,2,7726,0,161225,3311],[9977273,1,2,4472,0,168951,3228],
[9984641,1,2,3304,0,173423,411],[9988348,1,2,468,0,176727,96],[9994830,1,2,6547,0,177195,783],[10011757,1,2,942,0,183742,1827],
[10014312,1,2,2817,0,184684,598],[10021935,1,2,829,0,187501,219],[10045490,1,2,7600,0,188330,2343],[10110165,1,2,6405,0,195930,8103],
[10119720,1,2,8157,0,202335,94],[10126809,1,2,5775,0,210492,1282],[10134253,1,2,1299,0,216267,824],[10159175,1,2,900,0,217566,2880],
[10172969,1,2,2993,0,218466,1248],[10181892,1,2,2409,0,221459,1277],[10190833,1,2,2465,0,223868,644],[10235730,1,2,1036,0,226333,5279],
[10242689,1,2,5847,0,227369,750],[10248992,1,2,826,0,233216,269],[10301059,1,2,442,0,234042,5966],[10310220,1,2,6042,0,234484,647],
[10312468,1,2,692,0,240526,696],[10322489,1,2,772,0,241218,4589],[10382811,1,2,4665,0,241990,7170],[10418190,1,2,7610,0,246655,126],
[10422952,1,2,297,0,254265,2221],[10440812,1,2,2515,0,254562,492],[10444345,1,2,774,0,257077,219],[10446389,1,2,236,0,257851,180],
[10451601,1,2,256,0,258087,4694],[12452022,1,4,242279,0,22458,1328],[12457292,1,2,1991,0,264737,116],[12500134,1,2,27231,0,22458,1121],
[12506453,1,2,3730,0,49689,347],[12508734,1,2,21238,0,53419,135],[12511026,1,2,17114,0,74657,135],[12515410,1,2,13039,0,91771,432],
[12543564,1,2,1405,0,104810,2944],[12551445,1,2,10796,0,106215,931],[12558077,1,2,3645,0,117011,451],[12598778,1,2,7672,0,120656,4969],
[12605879,1,2,5161,0,128328,586],[12616642,1,2,740,0,133489,809],[12626921,1,2,2518,0,134229,1100],[12635822,1,2,2410,0,136747,834],
[12711725,1,2,1525,0,139157,9268],[12722458,1,2,9689,0,140682,96],[12740248,1,2,2862,0,150371,3001],[12751413,1,2,3078,0,153233,358],
[12758663,1,2,3438,0,156311,929],[12776531,1,2,2985,0,159749,1204],[12787535,1,2,2902,0,162734,973],[12803670,1,2,2364,0,165636,1611],
[12810990,1,2,2579,0,168000,749],[12818325,1,2,868,0,170579,641],[12872566,1,2,1512,0,171447,6956],[12885845,1,2,7385,0,172959,341],
[12890074,1,2,679,0,180344,538],[12909736,1,2,1501,0,181023,1996],[12922025,1,2,5610,0,182524,1309],[13003756,1,2,1873,0,188134,16762],
[13068011,1,2,16821,0,190007,1480],[13075190,1,2,1644,0,206828,3497],
], [
[12490901,267303,15873,'auto'],
], [], []),
    session(10551699, 12460051, [
[10562907,0,2,39203,0,0,1471],[10593166,0,2,15292,0,39203,3910],[10605751,0,2,7172,0,54495,762],[10641341,0,2,28609,0,61667,3875],
[10701409,0,2,11960,0,90276,8477],[10759443,0,2,17494,0,102236,10811],[10825283,0,2,10964,0,119730,3102],[10848925,0,2,5446,0,130694,256],
[10908596,0,2,25407,0,136140,6767],[10926416,0,4,16890,0,161547,1681],[11000429,0,2,11068,0,178437,11111],[11053649,0,2,28405,0,189505,3441],
[11110601,0,2,14953,0,217910,7080],[11245009,0,2,22343,0,232863,12181],[11254887,0,2,51598,0,22458,754],[11326787,0,2,6554,0,74056,8904],
[11410600,0,2,22467,0,80610,11781],[11493979,0,2,17176,0,103077,4407],[11513845,0,2,7882,0,120253,5260],[11651593,0,2,29074,0,128135,12405],
[11665011,0,2,14280,0,157209,338],[11692732,0,2,2754,0,171489,4277],[11812495,0,2,4571,0,174243,11934],[11847382,0,2,16706,0,178814,4497],
[11868671,0,2,4787,0,195520,9342],[11973589,0,2,11538,0,200307,11082],[12067278,0,2,11374,0,211845,4048],[12106146,0,2,5671,0,223219,2802],
[12178281,0,2,3096,0,228890,8450],[12221428,0,2,10544,0,231986,5493],[12240253,0,2,5783,0,242530,329],[12261848,0,2,3296,0,248313,2237],
[12287802,0,2,3850,0,251609,2302],[12329226,0,2,3381,0,255459,7645],[12394228,0,2,39168,0,22458,3526],[12408764,0,2,4774,0,61626,1443],
[12415583,0,2,1726,0,66400,1460],[12436695,0,2,2657,0,68126,1207],[12459927,0,2,1266,0,70783,2440],
], [
[11249136,267761,33217,'auto'],[12362514,269034,24995,'auto'],
], [], []),
    session(10551922, 10931980, [
[10579028,1,2,15569,0,22458,3067],[10585076,1,2,8163,0,38027,1767],[10600382,1,2,1840,0,46190,197],[10603421,1,2,10123,0,48030,203],
[10605304,1,2,328,0,58153,130],[10609919,1,2,17219,0,58481,793],[10619407,1,2,17673,0,75700,1377],[10628436,1,2,16690,0,93373,857],
[10634017,1,2,12960,0,110063,237],[10676178,1,2,18388,0,123023,4799],[10678862,1,2,4830,0,141411,2702],[10704161,1,2,2778,0,146241,617],
[10719738,1,2,10610,0,149019,2258],[10726017,1,2,2308,0,159629,90],[10761270,1,2,8380,0,161937,4500],[10767009,1,2,4550,0,170317,90],
[10811462,1,2,5188,0,174867,5127],[10841125,1,2,5539,0,180055,6299],[10879349,1,2,6375,0,185594,471],[10883749,1,2,543,0,191969,725],
[10897424,1,2,923,0,192512,1709],[10909057,1,2,2003,0,193435,870],[10931851,1,2,889,0,195438,2782],
], [], [], []),
    session(12440470, 15631841, [
[12446803,0,2,17073,0,22458,873],[12459337,0,2,22928,0,39531,1498],[12488174,0,2,4204,0,62459,3870],[12503199,0,2,4400,0,66663,302],
[12506292,0,2,5049,0,71063,257],[12512115,0,2,2681,0,76112,1377],[12524162,0,2,12318,0,78793,892],[12529710,0,2,12404,0,91111,238],
[12545807,0,2,3758,0,103515,1739],[12550165,0,2,6467,0,107273,202],[12678998,0,2,1474,0,113740,12919],[12697898,0,2,16636,0,115214,2559],
[12778292,0,2,7022,0,131850,6978],[12807836,0,2,14915,0,138872,4816],[12891124,0,2,4971,0,153787,6159],[12967416,0,2,6937,0,158758,7257],
[12977613,0,2,7333,0,165695,394],[12992066,0,2,795,0,173028,1383],[13014943,0,2,2149,0,173823,2250],[13050795,0,4,5739,0,175972,3658],
[13098544,0,2,5861,0,181711,4097],[13113464,0,2,4500,0,187572,1343],[13119928,0,2,1794,0,192072,1063],[13137426,0,2,1357,0,193866,1430],
[13150667,0,2,2106,0,195223,8077],[13255234,0,2,8153,0,197329,3151],[13301168,0,2,3594,0,205482,1432],[13322058,0,2,1680,0,209076,1459],
[13333837,0,2,1690,0,210756,328],[13370917,0,2,525,0,212446,3203],[13413200,0,4,4106,0,212971,3001],[13422300,0,2,3242,0,217077,1405],
[13447131,0,2,1603,0,220319,447],[13472855,0,2,620,0,221922,2537],[13496718,0,2,2613,0,222542,2168],[13520965,0,2,2244,0,225155,297],
[13529996,0,2,568,0,227399,981],[13564721,0,2,1275,0,227967,1185],[13576210,0,2,1261,0,229242,391],[13596191,0,2,630,0,230503,270],
[13612017,0,2,8112,0,231133,1495],[13626679,0,2,1659,0,239245,386],[13640562,0,2,625,0,240904,435],[13647285,0,2,2408,0,241529,892],
[13660183,0,2,1056,0,243937,304],[13666394,0,2,3241,0,244993,656],[13738987,0,2,1651,0,248234,1560],[13751720,0,2,1898,0,249885,419],
[13769366,0,2,4617,0,251783,1788],[13782799,0,2,3107,0,256400,1554],[13796426,0,2,1613,0,259507,7909],[15077777,0,2,36825,0,22458,1882],
[15093458,0,2,17230,0,59283,1279],[15101998,0,2,21569,0,76513,456],[15354847,0,2,8178,0,98082,26466],[15381858,0,2,35711,0,106260,1811],
[15396921,0,2,8587,0,141971,1178],[15445729,0,2,5126,0,150558,4113],[15509776,0,2,7562,0,155684,12427],[15573628,0,2,12867,0,163246,375],
[15584777,0,2,2471,0,176113,1634],[15598186,0,2,1832,0,178584,4753],
], [
[15065120,274507,22187,'auto'],
], [], []),
    session(12873216, 17698093, [
[12889281,2,2,38802,0,0,1642],[12893783,2,2,9730,0,38802,583],[12898469,2,2,8001,0,48532,421],[12909043,2,2,8824,0,56533,699],
[12911554,2,2,11323,0,65357,113],[12915211,2,2,12222,0,76680,246],[12918350,2,2,2239,0,88902,178],[12922223,2,2,4013,0,91141,211],
[12995246,2,2,2719,0,95154,8108],[13001506,2,2,12284,0,97873,411],[13007663,2,2,1841,0,110157,687],[13021158,2,2,2231,0,111998,1731],
[13029860,2,2,5660,0,114229,941],[13044134,2,2,1625,0,119889,1976],[13049075,2,2,2995,0,121514,602],[13055659,2,2,3833,0,124509,858],
[13060860,2,2,1864,0,128342,428],[13077481,2,2,1213,0,130206,2318],[13084752,2,2,3754,0,131419,1184],[13094064,2,2,3938,0,135173,921],
[13102751,2,2,2776,0,139111,722],[13131371,2,2,2050,0,141887,3964],[13138234,2,2,11496,0,143937,649],[13143696,2,2,6569,0,155433,643],
[13148504,2,2,717,0,162002,273],[13157340,2,2,788,0,162719,592],[13161658,2,2,11330,0,163507,135],[13190113,2,2,8158,0,174837,3550],
[13207076,2,2,3963,0,182995,2359],[13243037,2,2,2434,0,186958,450],[13256944,2,2,737,0,189392,500],[13284367,2,2,3333,0,190129,2857],
[13309142,2,2,3858,0,193462,1344],[13333804,2,2,3742,0,197320,2261],[13346575,2,2,3146,0,201062,583],[13378311,2,2,978,0,204208,3068],
[13426589,2,2,4687,0,205186,4498],[13448136,2,2,5370,0,209873,819],[13466327,2,2,3002,0,215243,886],[13497531,2,2,1295,0,218245,1571],
[13513951,2,2,2809,0,219540,666],[13582259,2,2,2504,0,222349,6339],[13620196,2,2,7791,0,224853,2186],[13638350,2,2,3255,0,232644,936],
[13652604,2,2,3598,0,235899,1293],[13669480,2,2,1324,0,239497,442],[13718786,2,2,963,0,240821,5366],[13729157,2,2,5697,0,241784,424],
[13799054,2,2,667,0,247481,8222],[13809316,2,4,8854,0,248148,716],[13818422,2,2,1383,0,257002,1273],[13828458,2,2,1997,0,258385,4899],
[13867971,2,2,4972,0,260382,1169],[13922956,2,2,2195,0,265354,6589],[13946756,2,2,6807,0,267549,1818],[13958275,2,2,2812,0,274356,1340],
[13967340,2,2,1468,0,277168,725],[13996584,2,2,860,0,278636,3718],[14005216,2,2,3823,0,279496,658],[14015641,2,2,977,0,283319,1344],
[14028175,2,2,2029,0,284296,744],[14035940,2,2,841,0,286325,547],[14047623,2,2,1189,0,287166,2550],[14067922,2,2,2749,0,288355,465],
[14072542,2,2,646,0,291104,643],[14088531,2,2,1690,0,291750,666],[14095537,2,2,752,0,293440,1414],[14143317,2,2,2549,0,294192,8710],
[14178401,2,2,8785,0,296741,390],[14183692,2,2,1171,0,305526,600],[14219404,2,2,1011,0,306697,4919],[14230830,2,2,4990,0,307708,2472],
[14249369,2,2,2544,0,312698,1665],[14267262,2,2,1737,0,315242,1251],[14284981,2,2,1788,0,316979,6960],[14334425,2,2,7032,0,318767,2512],
[14344822,2,2,2790,0,325799,1027],[14359234,2,2,5007,0,328589,1921],[14378950,2,2,3015,0,333596,2404],[14386525,2,2,2535,0,336611,1006],
[14394229,2,2,1206,0,339146,1552],[14407360,2,2,2110,0,340352,1176],[14417675,2,2,2068,0,342462,940],[14441130,2,2,2016,0,344530,2939],
[14762329,2,4,350145,0,0,2506],[14787254,2,2,2839,0,350145,4188],[14814745,2,2,4266,0,352984,1227],[14829096,2,2,1451,0,357250,964],
[14841569,2,2,1197,0,358701,1015],[14853498,2,2,1579,0,359898,802],[14867865,2,2,937,0,361477,1556],[15239085,2,4,365221,0,0,1447],
[15246824,2,2,2615,0,365221,566],[15251942,2,2,11470,0,367836,272],[15257037,2,2,2700,0,379306,371],[15268974,2,2,3175,0,382006,1447],
[15274255,2,2,2475,0,385181,589],[15281573,2,2,2142,0,387656,573],[15286842,2,2,3510,0,389798,431],[15298074,2,2,3325,0,393308,1247],
[15303471,2,2,6306,0,396633,613],[15345075,2,2,5061,0,402939,5684],[15351125,2,2,6198,0,408000,452],[15360439,2,2,1199,0,414198,657],
[15365594,2,2,4477,0,415397,771],[15376031,2,2,1440,0,419874,880],[15395276,2,2,1241,0,421314,2293],[15405441,2,2,2859,0,422555,837],
[15413686,2,2,1518,0,425414,838],[15420164,2,2,9664,0,426932,744],[15478409,2,2,9036,0,436596,8150],[15485710,2,2,8819,0,445632,550],
[15494840,2,2,2175,0,454451,925],[15502508,2,2,2565,0,456626,519],[15510349,2,2,5737,0,459191,948],[15524724,2,2,2114,0,464928,1825],
[15535067,2,2,2860,0,467042,1905],[15551193,2,2,2735,0,469902,1685],[15558034,2,2,1993,0,472637,482],[15596658,2,2,947,0,474630,9844],
[15629559,2,4,10606,0,475577,1573],[15641358,2,2,2080,0,486183,1688],[15655522,2,2,2033,0,488263,2010],[15667621,2,2,2026,0,490296,4190],
[15691358,2,2,4265,0,492322,387],[15698534,2,2,405,0,496587,1658],[15707785,2,2,1731,0,496992,1379],[15743095,2,2,2001,0,498723,3184],
[15748036,2,2,3482,0,500724,490],[15754584,2,2,1014,0,504206,472],[15760024,2,2,3407,0,505220,464],[15765143,2,2,2601,0,508627,1396],
[15777893,2,2,2514,0,511228,981],[15789668,2,2,1307,0,513742,2210],[15808669,2,2,2282,0,515049,1963],[15825547,2,2,2037,0,517331,3073],
[15854443,2,2,4520,0,519368,1738],[15861011,2,2,2113,0,523888,2028],[15874578,2,2,5532,0,526001,1115],[15882824,2,2,1234,0,531533,824],
[15896150,2,2,1098,0,532767,1016],[15906110,2,2,1792,0,533865,540],[15910410,2,2,3447,0,535657,341],[15917974,2,2,1204,0,539104,894],
[15927518,2,2,1829,0,540308,2463],[15948183,2,2,2538,0,542137,2198],[15959326,2,2,2647,0,544675,668],[15965396,2,2,1446,0,547322,814],
[15992414,2,2,948,0,548768,3598],[16753621,2,4,554477,0,0,673],[16790953,2,2,996,0,554477,666],[16843371,2,2,11019,0,555473,3132],
[16925160,2,2,9959,0,566492,5969],[16986916,2,2,6158,0,576451,1510],[17022411,2,2,1696,0,582609,1511],[17101120,2,2,1529,0,584305,1199],
[17209342,2,2,1217,0,585834,4297],[17362977,2,2,4339,0,587051,2938],[17377729,2,2,3016,0,591390,650],[17414343,2,2,802,0,594406,846],
[17452441,2,2,1199,0,595208,571],[17478447,2,2,853,0,596407,824],[17535179,2,2,1033,0,597260,853],[17577895,2,2,1799,0,598293,2205],
[17643940,2,2,2328,0,600092,3072],
], [], [], []),
    session(13300042, 14026530, [
[13307543,2,2,16599,0,21072,574],[13321459,2,2,9267,0,37671,514],[13343460,2,2,6292,0,46938,1289],[13348000,2,2,3230,0,53230,309],
[13355250,2,2,8151,0,56460,1136],[13381900,2,2,9188,0,64611,325],[13397562,2,2,7392,0,73799,812],[13408700,2,2,15012,0,81191,769],
[13436806,2,2,4807,0,96203,2954],[13452428,2,2,5591,0,101010,365],[13472518,2,2,929,0,106601,666],[13499399,2,2,4516,0,107530,2263],
[13533584,2,2,5568,0,112046,2793],[13547045,2,2,12047,0,117614,482],[13596035,2,2,5892,0,129661,3113],[13642440,2,2,4229,0,135553,5349],
[13661292,2,2,6221,0,139782,1140],[13692138,2,2,1508,0,146003,3821],[13711694,2,4,9172,0,147511,2424],[13780530,2,2,3860,0,156683,9983],
[13823205,2,2,11999,0,160543,7453],[13838092,2,4,7958,0,172542,1633],[13844343,2,2,1805,0,180500,1862],[13856183,2,2,2032,0,182305,604],
[13862851,2,2,774,0,184337,1819],[13871595,2,2,2141,0,185111,1587],[13882836,2,2,1646,0,187252,2334],[13899528,2,2,3130,0,188898,461],
[13902799,2,2,757,0,192028,384],[13908279,2,2,788,0,192785,572],[13913872,2,2,2876,0,193573,2234],[13927572,2,2,3040,0,196449,309],
[13930966,2,2,440,0,199489,308],[13935866,2,2,367,0,199929,543],[13942134,2,2,1026,0,200296,962],[13948220,2,2,1497,0,201322,158],
[13957674,2,2,198,0,202819,1422],[13962974,2,2,3948,0,203017,452],[13973186,2,2,1999,0,206965,1158],[13991740,2,2,2026,0,208964,2266],
[13995568,2,2,2649,0,210990,1080],[14026381,2,2,1160,0,213639,3360],
], [], [], []),
    session(13464880, 14866102, [
[13475126,2,2,16520,0,21072,532],[13496130,2,2,7603,0,37592,267],[13503392,2,2,11736,0,45195,310],[13509615,2,2,1289,0,56931,135],
[13515004,2,2,7921,0,58220,661],[13523468,2,2,13690,0,66141,523],[13622607,2,2,4760,0,79831,7569],[13657717,2,2,10014,0,84591,685],
[13704640,2,2,2678,0,94605,4632],[13745869,2,2,5398,0,97283,4599],[13754178,2,2,4657,0,102681,515],[13757264,2,2,592,0,107338,1735],
[13772206,2,2,1811,0,107930,301],[13787247,2,2,6425,0,109741,1007],[13836946,2,2,1577,0,116166,6601],[13848405,2,2,9199,0,117743,1246],
[13852349,2,2,1390,0,126942,682],[13858706,2,2,849,0,128332,986],[13867046,2,2,1306,0,129181,443],[13869499,2,2,505,0,130487,1133],
[13880503,2,2,1537,0,130992,422],[13885139,2,2,852,0,132529,1069],[13894445,2,2,1391,0,133381,500],[13900418,2,2,2324,0,134772,574],
[13904706,2,2,873,0,137096,487],[13910207,2,2,839,0,137969,204],[13918157,2,2,639,0,138808,850],[13929167,2,2,1185,0,139447,1312],
[13932072,2,2,1371,0,140632,169],[13939086,2,2,344,0,142003,806],[13947826,2,2,1697,0,142347,791],[13959492,2,2,1153,0,144044,1297],
[13971045,2,2,2691,0,145197,1245],[13973697,2,2,1751,0,147888,1590],[13993290,2,2,1669,0,149639,848],[14013246,2,2,927,0,151308,2539],
[14741645,2,4,155723,0,0,566],[14753787,2,2,2713,0,155723,1211],[14762692,2,2,1444,0,158436,698],[14772015,2,2,792,0,159880,815],
[14777634,2,2,890,0,160672,337],[14780336,2,2,393,0,161562,94],[14791979,2,2,3332,0,161955,1422],[14799897,2,2,4232,0,165287,431],
[14819833,2,2,1760,0,169519,2573],[14826060,2,2,2819,0,171279,219],[14830510,2,2,382,0,174098,229],[14834706,2,2,288,0,174480,435],
[14840790,2,2,1303,0,174768,1301],[14853210,2,2,1417,0,176071,1697],
], [], [], []),
    session(13688304, 14871211, [
[13693397,2,2,16786,0,21072,264],[13697084,2,2,8420,0,37858,983],[13706737,2,2,7565,0,46278,293],[13716246,2,2,345,0,53843,220],
[13720857,2,2,9102,0,54188,238],[13728410,2,2,3484,0,63290,804],[13732678,2,2,8653,0,66774,402],[13741573,2,2,4076,0,75427,782],
[13744720,2,2,8676,0,79503,540],[13764378,2,2,7705,0,88179,2548],[13791269,2,2,5625,0,95884,3116],[13798566,2,2,4334,0,101509,567],
[13806452,2,2,1065,0,105843,942],[13816852,2,2,3045,0,106908,970],[13829387,2,2,3680,0,109953,1281],[13834680,2,2,1753,0,113633,398],
[13853706,2,2,988,0,115386,2407],[13874742,2,2,3167,0,116374,2303],[13908671,2,2,3539,0,119541,3723],[13913596,2,2,3844,0,123080,297],
[13926589,2,2,1107,0,126924,1727],[13939544,2,2,3193,0,128031,1382],[13954587,2,2,1826,0,131224,1479],[13969684,2,2,3844,0,133050,1993],
[13973504,2,2,2329,0,136894,237],[13978919,2,2,2118,0,139223,501],[13984147,2,2,517,0,141341,945],[13993658,2,2,2532,0,141858,574],
[14032369,2,2,776,0,144390,5996],[14037961,2,2,10155,0,145166,1221],[14046563,2,2,1555,0,155321,848],[14052517,2,2,1097,0,156876,423],
[14060051,2,2,483,0,157973,1641],[14069008,2,2,2042,0,158456,1546],[14081819,2,2,2026,0,160498,1322],[14092245,2,2,1644,0,162524,620],
[14095274,2,2,1066,0,164168,377],[14100030,2,2,541,0,165234,262],[14104039,2,2,902,0,165775,400],[14110396,2,2,855,0,166677,545],
[14116424,2,2,708,0,167532,401],[14130878,2,2,1991,0,168240,2047],[14135584,2,2,2214,0,170231,281],[14140468,2,2,1569,0,172445,451],
[14145134,2,2,510,0,174014,525],[14168932,2,2,1172,0,174524,2930],[14198453,2,2,4533,0,175696,3028],[14745084,2,4,184126,0,0,1206],
[14762086,2,2,2355,0,184126,1943],[14783608,2,2,5039,0,186481,2866],[14788251,2,2,3697,0,191520,334],[14791726,2,2,393,0,195217,208],
[14800842,2,2,666,0,195610,1164],[14805021,2,2,5680,0,196276,514],[14825618,2,2,1862,0,201956,2630],[14840492,2,2,2976,0,203818,1901],
[14846653,2,2,2065,0,206794,601],[14852690,2,2,710,0,208859,790],[14871080,2,2,1104,0,209569,2217],
], [], [], []),
    session(13772352, 14411500, [
[13777212,2,2,16919,0,21072,327],[13781548,2,2,5443,0,37991,389],[13786825,2,2,14971,0,43434,229],[13790823,2,2,13798,0,58405,342],
[13798255,2,2,1492,0,72203,578],[13804218,2,2,10423,0,73695,412],[13826570,2,2,2586,0,84118,2599],[13832997,2,2,5935,0,86704,582],
[13843608,2,2,2802,0,92639,1217],[13854979,2,2,4631,0,95441,982],[13883235,2,2,1577,0,100072,3708],[13887893,2,2,5577,0,101649,377],
[13894400,2,2,1300,0,107226,1761],[13907380,2,2,1839,0,108526,310],[13912034,2,2,2542,0,110365,391],[13995209,2,2,2327,0,112907,11515],
[14035642,2,2,14586,0,115234,5573],[14044325,2,2,10110,0,129820,1080],[14059230,2,2,1871,0,139930,1843],[14073773,2,2,2515,0,141801,1746],
[14080090,2,2,8187,0,144316,725],[14084902,2,2,892,0,152503,429],[14089215,2,2,596,0,153395,466],[14094287,2,2,633,0,153991,557],
[14117619,2,2,616,0,154624,2824],[14125141,2,2,2963,0,155240,567],[14130323,2,2,619,0,158203,903],[14135225,2,2,965,0,158822,196],
[14140855,2,2,347,0,159787,573],[14146421,2,2,1392,0,160134,378],[14150400,2,2,570,0,161526,738],[14160947,2,2,797,0,162096,1048],
[14167674,2,2,1215,0,162893,1047],[14180657,2,2,1214,0,164108,1582],[14185523,2,2,1749,0,165322,478],[14191302,2,2,645,0,167071,386],
[14196903,2,2,553,0,167716,346],[14204833,2,2,911,0,168269,1017],[14210776,2,2,1076,0,169180,615],[14214397,2,2,674,0,170256,414],
[14220314,2,2,741,0,170930,800],[14233124,2,2,859,0,171671,1564],[14238353,2,2,1728,0,172530,334],[14250345,2,2,1037,0,174258,1347],
[14267438,2,2,1663,0,175295,3146],[14282575,2,2,3514,0,176958,905],[14289345,2,2,1207,0,180472,535],[14297630,2,2,739,0,181679,841],
[14302325,2,2,1091,0,182418,521],[14313876,2,2,1181,0,183509,1020],[14334061,2,2,3913,0,184690,3075],[14337564,2,2,3242,0,188603,175],
[14341256,2,2,188,0,191845,216],[14345907,2,2,275,0,192033,625],[14359891,2,2,1078,0,192308,1238],[14364051,2,2,1450,0,193386,277],
[14368129,2,2,327,0,194836,1783],[14388227,2,2,3737,0,195163,4416],
], [], [], []),
    session(15221618, 15570599, [
[15244678,1,2,38058,0,0,2573],[15247642,1,2,7871,0,38058,245],[15252905,1,2,5728,0,45929,523],[15256737,1,2,1458,0,51657,496],
[15261387,1,2,2237,0,53115,1462],[15273376,1,2,1537,0,55352,91],[15292227,1,2,9330,0,56889,2262],[15294462,1,2,2314,0,66219,92],
[15297365,1,2,2910,0,68533,496],[15314034,1,2,2153,0,71443,3732],[15333829,1,2,3810,0,73596,493],[15337202,1,2,895,0,77406,388],
[15363622,1,2,14855,0,78301,2515],[15368780,1,2,3239,0,93156,453],[15372292,1,2,891,0,96395,2111],[15390676,1,2,2189,0,97286,344],
[15392924,1,2,2061,0,99475,361],[15396075,1,2,1591,0,101536,224],[15429927,1,2,9424,0,103127,3775],[15435726,1,2,3959,0,112551,536],
[15450156,1,2,589,0,116510,1363],[15470155,1,2,1878,0,117099,2251],[15472407,1,2,5675,0,118977,90],[15509734,1,2,320,0,124652,7380],
[15546935,1,2,7582,0,124972,790],[15551993,1,2,823,0,132554,2645],
], [], [], []),
    session(15222263, 16327346, [
[15230731,1,2,20474,0,17713,788],[15234557,1,2,16766,0,38187,308],[15237837,1,2,31605,0,54953,252],[15240266,1,2,27216,0,86558,137],
[15246378,1,2,16908,0,113774,755],[15253558,1,2,2109,0,130682,612],[15308817,1,2,3255,0,132791,6172],[15315629,1,2,8088,0,136046,2571],
[15337719,1,2,2647,0,144134,330],[15340323,1,2,3683,0,146781,139],[15347427,1,2,11061,0,150464,1912],[15360510,1,2,2464,0,161525,572],
[15460780,1,2,976,0,163989,11200],[15463631,1,2,12166,0,164965,96],[15521279,1,2,7639,0,177131,7070],[15530742,1,2,7356,0,184770,488],
[15536270,1,2,1462,0,192126,1055],[15684904,1,2,1134,0,193588,17622],[15781249,1,2,19915,0,194722,11442],[15789277,1,2,11713,0,214637,363],
[15894054,1,2,1484,0,226350,13788],[15924075,1,2,13867,0,227834,24533],[16110956,1,2,24607,0,241701,4842],[16129973,1,2,53739,0,21333,914],
[16135594,1,2,1127,0,75072,426],[16141068,1,2,595,0,76199,298],[16152871,1,2,8195,0,76794,1429],[16159930,1,2,1468,0,84989,980],
[16165915,1,2,1146,0,86457,682],[16171426,1,2,688,0,87603,96],[16207078,1,2,13769,0,88291,4658],[16219771,1,2,7657,0,102060,1167],
[16229107,1,2,3055,0,109717,1835],[16238940,1,2,2241,0,112772,893],[16247899,1,2,1198,0,115013,814],[16253806,1,2,1069,0,116211,390],
[16260186,1,2,1561,0,117280,493],[16269344,1,2,1562,0,118841,783],[16271741,1,2,957,0,120403,178],[16275409,1,2,356,0,121360,406],
[16277812,1,2,853,0,121716,923],[16285332,1,2,1329,0,122569,935],[16293655,1,2,1103,0,123898,238],[16296213,1,2,319,0,125001,213],
[16327203,1,2,275,0,125320,3862],
], [
[16123508,272512,33749,'auto'],
], [], []),
    session(15222308, 15747393, [
[15227315,1,2,20290,0,17713,419],[15229899,1,2,9080,0,38003,574],[15235407,1,2,13534,0,47083,271],[15238559,1,2,2572,0,60617,183],
[15280328,1,2,14120,0,63189,5744],[15296370,1,2,6371,0,77309,89],[15303575,1,4,2251,0,83680,657],[15305988,1,2,690,0,85931,218],
[15307894,1,2,11215,0,86621,164],[15310923,1,2,6870,0,97836,1493],[15322887,1,2,10065,0,104706,292],[15326966,1,2,2516,0,114771,331],
[15331008,1,2,9168,0,117287,1396],[15340380,1,2,9656,0,126455,163],[15343541,1,4,10338,0,136111,1534],[15359379,1,2,8081,0,146449,971],
[15363396,1,2,1148,0,154530,90],[15365061,1,2,4456,0,155678,375],[15368082,1,2,426,0,160134,90],[15370254,1,2,6786,0,160560,301],
[15375015,1,2,1219,0,167346,344],[15377127,1,2,5388,0,168565,199],[15380786,1,2,7107,0,173953,2131],[15401019,1,2,8715,0,181060,706],
[15414136,1,2,8805,0,189775,1720],[15419768,1,2,5288,0,198580,508],[15465920,1,2,2501,0,203868,6293],[15483395,1,2,6441,0,206369,740],
[15567793,1,2,1295,0,212810,9849],[15573909,1,2,10425,0,214105,721],[15577398,1,2,801,0,224530,9867],[15677177,1,2,9940,0,225331,4431],
[15689525,1,2,4821,0,235271,1061],[15695404,1,2,1140,0,240092,2034],[15710889,1,2,2111,0,241232,343],[15714187,1,2,480,0,243343,497],
[15722209,1,2,1290,0,243823,844],[15747260,1,2,924,0,245113,3011],
], [], [], []),
    session(16401280, 21633648, [
[16411094,0,2,16938,0,21333,841],[16414547,0,2,45105,0,38271,422],[16502376,0,2,13494,0,83376,8618],[16565175,0,2,42652,0,96870,7004],
[16591752,0,2,22034,0,139522,1052],[16639873,0,2,25349,0,161556,5340],[16657394,0,2,15084,0,186905,1450],[16934748,0,2,7394,0,201989,20313],
[17119683,0,2,209324,0,21333,9370],[17367981,0,2,10645,0,230657,11474],[17431884,0,2,11990,0,241302,8],[18006233,0,4,232009,0,21333,29516],
[18456728,0,2,50713,0,21333,378],[18542842,0,2,3189,0,72046,7478],[18675873,0,2,8777,0,75235,857],[18722497,0,2,1558,0,84012,647],
[18764013,0,2,16266,0,85570,639],[18917766,0,2,16145,0,101836,14034],[19074128,0,2,15533,0,117981,997],[19119794,0,2,1648,0,133514,314],
[19162898,0,2,516,0,135162,1399],[19207832,0,2,2232,0,135678,1418],[19370299,0,2,1754,0,137910,5018],[20669849,0,2,125868,0,21333,855],
[20698176,0,2,2687,0,147201,963],[20718803,0,2,12683,0,149888,665],[20759461,0,2,20801,0,162571,4495],[20786323,0,2,4694,0,183372,177],
[20791326,0,2,22144,0,188066,208],[20858936,0,2,7178,0,210210,6553],[20873282,0,2,6752,0,217388,94],[20932251,0,2,16946,0,224140,6093],
[21025987,0,2,8822,0,241086,9457],[21036048,0,2,10324,0,249908,6498],[21101707,0,2,41573,0,21333,1581],[21138537,0,2,29383,0,62906,5672],
[21159353,0,2,5856,0,92289,698],[21168505,0,2,1082,0,98145,654],[21172438,0,2,1456,0,99227,212],[21258544,0,2,15835,0,100683,10320],
[21269707,0,2,10394,0,116518,1788],[21283133,0,2,2368,0,126912,764],[21290563,0,2,1201,0,129280,210],[21326111,0,2,9867,0,130481,3989],
[21335059,0,2,4063,0,140348,1130],[21344658,0,2,1421,0,144411,645],[21348965,0,2,1095,0,145832,94],[21356239,0,2,7977,0,146927,1808],
[21372837,0,2,2089,0,154904,771],[21376371,0,2,1218,0,156993,121],[21409089,0,2,1498,0,158211,5378],[21441713,0,2,5772,0,159709,2154],
[21451465,0,2,2445,0,165481,525],[21454138,0,2,971,0,167926,120],[21459842,0,2,1634,0,168897,1687],[21478971,0,2,2081,0,170531,1752],
[21489112,0,2,2104,0,172612,181],[21498691,0,2,3675,0,174716,2217],[21513302,0,2,2985,0,178391,1758],[21531496,0,2,2100,0,181376,481],
[21539732,0,2,3155,0,183476,1327],[21555418,0,2,5370,0,186631,2411],[21568166,0,2,2590,0,192001,582],[21575714,0,2,865,0,194591,500],
[21577637,0,2,3632,0,195456,122],[21596524,0,2,883,0,199088,2436],[21633507,0,2,2501,0,199971,3782],
], [
[18410549,294131,38193,'auto'],[21085916,270163,26876,'auto'],
], [], []),
    session(16401287, 24992929, [
[16410635,0,2,39290,0,0,949],[16441809,0,2,48688,0,39290,4010],[16460431,0,2,58041,0,87978,943],[16469760,0,2,13254,0,146019,517],
[16858548,0,2,25615,0,159273,31211],[16885182,0,2,209123,0,21333,1151],[16983597,0,4,2136,0,230456,8283],[17135899,0,2,9571,0,232592,1479],
[17221094,0,2,6955,0,242163,1230],[17291131,0,2,1812,0,249118,539],[17330108,0,2,1515,0,250930,2206],[17626645,0,2,9994,0,252445,13061],
[17689114,0,2,54131,0,21333,3698],[17720338,0,2,10118,0,75464,1242],[17774470,0,2,8926,0,85582,2005],[18013804,0,2,9706,0,94508,17394],
[18203369,0,2,23264,0,104214,5005],[18275229,0,2,8102,0,127478,110],[18298151,0,2,2263,0,135580,347],[18355006,0,2,378,0,137843,3808],
[18594569,0,2,5187,0,138221,27899],[18808763,0,2,150048,0,21333,9300],[18995905,0,2,10220,0,171381,2568],[19069345,0,2,2852,0,181601,716],
[19104968,0,2,912,0,184453,7840],[20694732,0,2,174270,0,21333,2325],[20710979,0,2,5432,0,195603,653],[20743969,0,2,5835,0,201035,2862],
[20798682,0,2,13017,0,206870,3821],[20902938,0,2,10697,0,219887,9969],[20936491,0,2,12021,0,230584,3081],[20975864,0,2,5951,0,242605,2603],
[20991940,0,2,4516,0,248556,1366],[21066303,0,2,2606,0,253072,15696],[21161419,0,2,50017,0,21333,4618],[21230006,0,2,14046,0,71350,6847],
[21241485,0,2,8679,0,85396,680],[21251880,0,2,1476,0,94075,1175],[21297333,0,2,2680,0,95551,8109],[21337545,0,2,8835,0,98231,1500],
[21347993,0,2,7082,0,107066,702],[21356366,0,2,2428,0,114148,1014],[21392555,0,2,2048,0,116576,4101],[21401131,0,2,5027,0,118624,2812],
[21422278,0,2,2978,0,123651,1056],[21438768,0,2,1450,0,126629,1070],[21457140,0,2,4635,0,128079,1692],[21460098,0,2,1744,0,132714,470],
[21475604,0,2,1737,0,134458,1321],[21482418,0,2,1385,0,136195,1258],[21506959,0,2,1737,0,137580,2231],[21514447,0,2,3453,0,139317,5456],
[21771744,0,2,8026,0,142770,4482],[21822299,0,2,11867,0,150796,4203],[21841358,0,2,8156,0,162663,1360],[21877034,0,2,4185,0,170819,3576],
[21941035,0,2,7623,0,175004,6612],[21951553,0,2,7355,0,182627,5987],[22011131,0,2,6877,0,189982,3297],[22030682,0,2,3543,0,196859,742],
[22037975,0,2,2197,0,200402,1061],[22045116,0,2,1402,0,202599,573],[22049657,0,2,767,0,204001,586],[22081350,0,2,650,0,204768,3127],
[24315639,0,4,210134,0,0,4351],[24370447,0,2,18304,0,210134,5141],[24449359,0,2,19230,0,228438,7893],[24455152,0,2,9410,0,247668,878],
[24517406,0,2,2013,0,257078,10311],[24645244,0,2,38858,0,21333,10148],[24656138,0,2,12463,0,60191,836],[24664999,0,2,18000,0,72654,161],
[24747043,0,2,13470,0,90654,8938],[24805283,0,4,10490,0,104124,13877],[24864302,0,2,14038,0,114614,409],[24871278,0,2,1136,0,128652,4810],
[24907243,0,2,5013,0,129788,1207],[24935280,0,2,1599,0,134801,2614],[24978738,0,2,2678,0,136400,4339],[24985220,0,2,5650,0,139078,1135],
], [
[17646557,276113,34038,'auto'],[21122706,275528,32915,'auto'],[24553093,272290,26356,'auto'],
], [], []),
    session(16401294, 20637025, [
[16410794,0,2,16945,0,21333,793],[16414876,0,2,50593,0,38278,397],[16489924,0,2,17082,0,88871,8714],[16590099,0,2,29665,0,105953,8416],
[16739137,0,4,16091,0,135618,15063],[16800964,0,2,17318,0,151709,450],[17084759,0,2,3716,0,169027,23638],[17301061,0,2,175122,0,21333,7177],
[17506800,0,2,7254,0,196455,5611],[17661783,0,2,5688,0,203709,9368],[17878392,0,2,9444,0,209397,640],[17919931,0,2,2362,0,218841,1312],
[17941066,0,2,1611,0,221203,410],[17964083,0,2,892,0,222814,2091],[18037859,0,2,2703,0,223706,2186],[18126153,0,2,2389,0,226409,3480],
[18238168,0,2,4172,0,228798,628],[18275250,0,2,3292,0,232970,291],[18307429,0,2,322,0,236262,1392],[18405741,0,2,1472,0,236584,4959],
[19893077,0,4,243490,0,0,751],[19980214,0,2,50058,0,21333,549],[20011012,0,2,16985,0,71391,4079],[20023844,0,2,6427,0,88376,191],
[20074293,0,2,15029,0,94803,6075],[20091464,0,2,6670,0,109832,712],[20137559,0,2,7024,0,116502,6102],[20154789,0,2,13398,0,123526,278],
[20351221,0,2,15475,0,136924,25893],[20398039,0,2,28012,0,152399,8277],[20468706,0,2,9101,0,180411,852],[20495673,0,2,1795,0,189512,3348],
[20517163,0,2,5285,0,191307,2552],[20539500,0,2,3155,0,196592,2020],[20569491,0,2,3163,0,199747,2808],[20587619,0,2,3949,0,202910,5140],
], [
[19973140,255450,26669,'auto'],
], [], []),
    session(16401301, 25177494, [
[16409274,0,2,18325,0,21333,971],[16433110,0,2,18137,0,39658,3604],[16453173,0,2,31903,0,57795,488],[16458475,0,2,26278,0,89698,368],
[16460812,0,2,493,0,115976,271],[16468979,0,2,27721,0,116469,884],[16478256,0,2,14045,0,144190,712],[16676851,0,2,26921,0,158235,18382],
[16699441,0,2,34641,0,185156,4086],[16721459,0,2,4163,0,219797,406],[16736202,0,2,619,0,223960,1102],[16741344,0,2,1133,0,224579,711],
[16996598,0,2,6147,0,225712,30097],[17615290,0,4,241667,0,21333,8],[17984381,0,4,241716,0,21333,11737],[18179403,0,2,49978,0,21333,1625],
[18233316,0,2,4134,0,71311,698],[18275184,0,2,795,0,75445,93],[18361097,0,2,3831,0,76240,7455],[18428587,0,2,9896,0,80071,4595],
[18521976,0,2,4936,0,89967,675],[18582289,0,2,8097,0,94903,1379],[18622509,0,2,4237,0,103000,1918],[18647533,0,2,1997,0,107237,322],
[18692322,0,2,609,0,109234,10277],[19917779,0,2,101176,0,21333,1166],[19975934,0,2,18794,0,122509,3747],[19986027,0,2,5386,0,141303,185],
[19995102,0,2,13874,0,146689,815],[20116198,0,2,18771,0,160563,14820],[20210611,0,2,15045,0,179334,9004],[20215614,0,2,9399,0,194379,4005],
[20246962,0,2,5369,0,203778,5666],[20295912,0,2,7082,0,209147,756],[20299925,0,2,812,0,216229,92],[20326613,0,2,4925,0,217041,6030],
[20356669,0,2,6770,0,221966,1001],[20390770,0,2,1820,0,228736,3571],[20407565,0,2,4141,0,230556,1860],[20419497,0,2,2501,0,234697,736],
[20426055,0,2,921,0,237198,386],[20433226,0,2,574,0,238119,5165],[20669895,0,4,5590,0,238693,923],[20690218,0,2,2204,0,244283,95],
[20698040,0,2,4431,0,246487,1373],[20720494,0,2,1621,0,250918,562],[20743313,0,2,813,0,252539,1848],[21552965,0,4,234594,0,21333,1778],
[21564078,0,2,6742,0,255927,187],[21625937,0,2,40763,0,21333,949],[21627756,0,2,1597,0,62096,343],[21631813,0,2,509,0,63693,763],
[21637681,0,2,5058,0,64202,93],[21641418,0,2,4210,0,69260,371],[21676930,0,2,5598,0,73470,3921],[21721757,0,2,8786,0,79068,5172],
[21731944,0,2,5657,0,87854,1122],[21733770,0,2,1184,0,93511,3836],[21765998,0,2,4562,0,94695,1119],[21779721,0,2,1374,0,99257,1414],
[21789172,0,2,1647,0,100631,267],[21790658,0,2,1153,0,102278,94],[21800383,0,2,2648,0,103431,1491],[21808220,0,2,1737,0,106079,849],
[21817134,0,2,1082,0,107816,310],[21819601,0,2,2759,0,108898,148],[21823480,0,2,1594,0,111657,1063],[21836933,0,2,1125,0,113251,3017],
[24342082,0,2,120629,0,0,8055],[24366725,0,2,12639,0,120629,296],[24368354,0,2,2836,0,133268,96],[24458274,0,2,17883,0,136104,10062],
[24473095,0,2,10716,0,153987,259],[24474502,0,2,2856,0,164703,96],[24476483,0,2,23307,0,167559,264],[24552485,0,2,17735,0,190866,9251],
[24571227,0,2,9563,0,208601,991],[24580171,0,2,1442,0,218164,96],[24720289,0,2,4220,0,219606,18476],[24799277,0,4,19080,0,223826,4871],
[24821460,0,2,5104,0,242906,4014],[24838307,0,2,4465,0,248010,95],[24873477,0,2,1253,0,252475,7381],[24908766,0,2,7458,0,253728,1687],
[24925398,0,2,1922,0,261186,721],[24927116,0,2,1170,0,263108,95],[24956916,0,2,2161,0,264278,3564],[25035327,0,2,46524,0,21333,8437],
[25096120,0,2,8845,0,67857,5418],[25109855,0,2,19945,0,76702,1739],[25145176,0,2,1924,0,96647,6479],
], [
[18120358,277699,35653,'auto'],[21614724,267197,21826,'auto'],[24959305,270278,33953,'auto'],
], [], []),
    session(16401308, 20877573, [
[16406378,0,2,38367,0,0,482],[16410493,0,2,42631,0,38367,474],[16472011,0,2,18589,0,80998,7700],[16495559,0,2,33138,0,99587,1676],
[16730490,0,2,19047,0,132725,22664],[16747892,0,4,27271,0,151772,1949],[17160846,0,2,2310,0,179043,20845],[17203697,0,2,190069,0,21333,1991],
[17263920,0,2,2192,0,211402,365],[17315130,0,2,596,0,213594,232],[17621973,0,2,2291,0,214190,8],[18247185,0,2,195199,0,21333,5],
[18528782,0,2,195248,0,21333,1943],[18582280,0,2,2735,0,216581,310],[18678214,0,2,3979,0,219316,23345],[19000812,0,2,225459,0,21333,7755],
[19096721,0,2,8058,0,246792,339],[19129709,0,2,565,0,254850,1679],[19295755,0,2,1761,0,255415,4377],[20421280,0,4,240879,0,21333,1590],
[20428401,0,2,1825,0,262212,101],[20436252,0,2,2298,0,264037,1473],[20482013,0,2,38716,0,21333,2750],[20495811,0,2,5220,0,60049,292],
[20519398,0,2,10688,0,65269,3093],[20528110,0,2,6328,0,75957,102],[20573228,0,2,9303,0,82285,6238],[20590278,0,2,6582,0,91588,102],
[20619171,0,2,6627,0,98170,3293],[20633406,0,2,5088,0,104797,3704],[20702570,0,2,4350,0,109885,1359],[20714404,0,2,1644,0,114235,1306],
[20729027,0,2,1492,0,115879,977],[20774529,0,2,1624,0,117371,3991],[20785182,0,2,6284,0,118995,632],[20797494,0,2,1585,0,125279,1715],
[20819600,0,2,2051,0,126864,1433],[20839639,0,2,1604,0,128915,941],[20848532,0,2,2057,0,130519,3341],
], [
[20463583,272416,21463,'auto'],
], [], []),
    session(16401315, 25130288, [
[16417023,0,2,18304,0,21333,1499],[16422485,0,2,56378,0,39637,384],[16449944,0,2,33501,0,96015,3895],[16468429,0,2,23559,0,129516,398],
[16477373,0,2,31596,0,153075,1282],[16816566,0,2,30265,0,184671,30130],[16871446,0,2,223815,0,21333,543],[17067987,0,4,14875,0,245148,11822],
[17203671,0,2,47167,0,21333,2806],[17283014,0,2,26111,0,68500,1266],[17365340,0,2,4980,0,94611,5080],[17600726,0,2,27674,0,99591,10966],
[17909921,0,2,32413,0,127265,21947],[17952464,0,2,160335,0,21333,206],[18046230,0,2,412,0,181668,4251],[18072333,0,2,13660,0,182080,497],
[18201866,0,2,4892,0,195740,4652],[18406050,0,2,16882,0,200632,13643],[18521968,0,2,38424,0,217514,19332],[18877343,0,2,46635,0,21333,921],
[18965830,0,2,8381,0,67968,6469],[18985135,0,2,6551,0,76349,157],[19026144,0,2,591,0,82900,1743],[19082275,0,2,3144,0,83491,2318],
[19132533,0,2,2774,0,86635,206],[19163019,0,2,803,0,89409,1660],[19187194,0,2,1712,0,90212,921],[19230365,0,2,2715,0,91924,1050],
[19301689,0,2,1131,0,94639,816],[19321302,0,2,2343,0,95770,7328],[22727248,0,2,87880,0,21333,1019],[22901762,0,2,12908,0,109213,17366],
[22951830,0,2,20382,0,122121,6716],[22970780,0,2,7122,0,142503,3252],[23004029,0,2,3738,0,149625,1818],[23024102,0,2,2144,0,153363,1669],
[23035749,0,2,2562,0,155507,1634],[23065970,0,2,6524,0,158069,2108],[23079700,0,2,2958,0,164593,2536],[23096128,0,2,3047,0,167551,1406],
[23110819,0,2,2536,0,170598,879],[23116155,0,2,1462,0,173134,814],[23163637,0,2,878,0,174596,4927],[24310934,0,4,182028,0,0,3478],
[24376929,0,2,11906,0,182028,6155],[24477114,0,2,18199,0,193934,10720],[24494937,0,2,10792,0,212133,519],[24587378,0,2,2905,0,222925,9663],
[24592540,0,2,10270,0,225830,372],[24597665,0,2,997,0,236100,5000],[24662641,0,2,5183,0,237097,4651],[24686250,0,2,4945,0,242280,746],
[24700100,0,2,1921,0,247225,1325],[24703136,0,2,1466,0,249146,739],[24710735,0,2,1036,0,250612,439],[24715281,0,2,879,0,251648,5019],
[24820570,0,4,5362,0,252527,10191],[24911435,0,2,27618,0,21333,3256],[24929523,0,2,11246,0,48951,342],[24933569,0,2,512,0,60197,355],
[24935247,0,2,4389,0,60709,91],[25019899,0,2,15436,0,65098,11017],[25046109,0,2,13960,0,80534,952],[25054481,0,2,1966,0,94494,389],
[25064595,0,2,638,0,96460,2342],[25096055,0,2,2423,0,97098,2076],[25100752,0,2,2240,0,99521,3803],
], [
[17120061,272961,36774,'auto'],[18863931,284027,26733,'auto'],[24896399,270631,17585,'auto'],
], [], []),
    session(16401322, 21023151, [
[16407131,0,2,17077,0,21333,672],[16455918,0,2,51237,0,38410,6148],[16475884,0,2,26301,0,89647,786],[16572055,0,2,23300,0,115948,9913],
[16819461,0,4,26152,0,139248,19555],[16861806,0,2,21135,0,165400,1202],[17228659,0,2,2463,0,186535,20002],[17260863,0,2,188625,0,21333,340],
[17363804,0,2,573,0,209958,17531],[17697977,0,2,206803,0,21333,8350],[17906423,0,2,8427,0,228136,10009],[17981774,0,2,10305,0,236563,332],
[18003453,0,2,826,0,246868,2552],[18130263,0,2,3140,0,247694,2147],[18210884,0,2,3135,0,250834,2031],[18287097,0,2,2433,0,253969,555],
[18331831,0,2,1530,0,256402,1473],[18478915,0,2,1787,0,257932,4571],[20472456,0,4,243543,0,21333,615],[20527669,0,2,41252,0,21333,1026],
[20533702,0,2,16732,0,62585,179],[20567798,0,2,6561,0,79317,3630],[20572250,0,2,3774,0,85878,241],[20636366,0,2,19050,0,89652,7082],
[20653094,0,2,12846,0,108702,90],[20736809,0,2,5167,0,121548,8765],[20795416,0,2,10118,0,126715,8788],[20839460,0,2,10055,0,136833,4976],
[20885345,0,2,5758,0,146888,2648],[20908479,0,2,2854,0,152646,515],[20917144,0,2,995,0,155500,955],[20941401,0,2,1147,0,156495,3295],
[20951318,0,2,3692,0,157642,861],[20960003,0,2,5200,0,161334,1685],[20979821,0,2,1765,0,166534,810],[20988994,0,2,1389,0,168299,4858],
], [
[20519999,272264,22553,'auto'],
], [], []),
    session(16401329, 25107842, [
[16410741,0,2,18541,0,21333,878],[16417098,0,2,42444,0,39874,749],[16421849,0,2,13852,0,82318,268],[16425450,0,2,17607,0,96170,345],
[16431211,0,2,23079,0,113777,852],[16623863,0,2,13826,0,136856,19256],[16650707,0,2,29986,0,150682,2247],[16664207,0,2,2666,0,180668,586],
[16670634,0,2,6656,0,183334,713],[16874585,0,2,12694,0,189990,15393],[17022424,0,4,29966,0,202684,8021],[17094734,0,4,12286,0,232650,5830],
[17250118,0,2,5909,0,244936,894],[17264050,0,2,925,0,250845,1223],[17428465,0,2,3899,0,251770,7169],[17496513,0,2,10062,0,255669,11461],
[17770624,0,2,50764,0,21333,645],[17811332,0,2,2954,0,72097,314],[17828341,0,2,851,0,75051,210],[17878294,0,2,4248,0,75902,805],
[17932782,0,2,3611,0,80150,3665],[17946525,0,2,3729,0,83761,403],[17958914,0,2,1948,0,87490,193],[17977896,0,2,8655,0,89438,321],
[17988421,0,2,471,0,98093,235],[17997976,0,2,244,0,98564,190],[18006226,0,2,821,0,98808,293],[18040598,0,2,3282,0,99629,1635],
[18247747,0,2,3977,0,102911,7411],[18275240,0,2,9529,0,106888,245],[18329321,0,2,276,0,116417,8974],[18482834,0,2,9140,0,116693,4151],
[18582316,0,2,4226,0,125833,1670],[18634172,0,2,2644,0,130059,659],[18656168,0,2,3700,0,132703,2076],[18697925,0,2,3056,0,136403,2540],
[18744636,0,4,3054,0,139459,1974],[18800992,0,2,2415,0,142513,5265],[18913741,0,2,5754,0,144928,948],[19015790,0,2,1087,0,150682,5619],
[20472968,0,2,138362,0,21333,397],[20508171,0,2,11569,0,159695,3141],[20525800,0,2,8470,0,171264,3962],[20550972,0,2,4145,0,179734,453],
[20561683,0,2,680,0,183879,1027],[20564188,0,2,5330,0,184559,152],[20569737,0,2,23590,0,189889,452],[20634684,0,2,6472,0,213479,6879],
[20642215,0,2,8479,0,219951,5298],[20733826,0,2,5864,0,228430,5445],[20771985,0,2,6851,0,234294,207],[20777139,0,2,1152,0,241145,1747],
[20805865,0,2,2233,0,242297,2844],[20829594,0,4,3314,0,244530,1101],[20845395,0,2,1336,0,247844,597],[20847668,0,2,1033,0,249180,95],
[20861427,0,2,2515,0,250213,1634],[20875876,0,2,1800,0,252728,628],[20880728,0,2,863,0,254528,387],[20883399,0,2,818,0,255391,95],
[20913969,0,2,1208,0,256209,6854],[22716843,0,4,266148,0,0,5210],[22802047,0,2,29180,0,21333,890],[22804568,0,2,5006,0,50513,436],
[22808402,0,2,585,0,55519,181],[22902197,0,2,22495,0,56104,10134],[23024626,0,2,35577,0,78599,12247],[23047689,0,2,14992,0,114176,1904],
[23119184,0,2,3886,0,129168,10927],[23145078,0,2,11612,0,133054,3705],[23172000,0,2,4196,0,144666,3506],[23205034,0,2,4385,0,148862,3912],
[23241764,0,2,4888,0,153247,2929],[23261634,0,2,3319,0,158135,428],[23271732,0,2,3751,0,161454,1328],[23292136,0,2,2259,0,165205,2043],
[23297610,0,2,2120,0,167464,252],[23306124,0,2,8141,0,169584,1419],[23320921,0,2,3950,0,177725,1623],[23370398,0,2,3437,0,181675,6026],
[23389036,0,2,6822,0,185112,6894],[24360603,0,2,202120,0,0,9751],[24500944,0,2,26732,0,202120,12900],[24526828,0,2,18598,0,228852,2265],
[24562380,0,2,6970,0,247450,5513],[24647037,0,2,5544,0,254420,10520],[24775678,0,2,45213,0,21333,11009],[24811698,0,2,28820,0,66546,3971],
[24863434,0,2,13029,0,95366,5483],[24920785,0,2,8178,0,108395,7173],[24947210,0,2,7255,0,116573,5133],[24978871,0,2,5176,0,123828,166],
[25000914,0,2,736,0,129004,2405],[25036373,0,4,2635,0,129740,7347],[25075094,0,2,7579,0,132375,1187],[25107476,0,2,1398,0,139954,3416],
], [
[17760064,282564,33308,'auto'],[22792986,272268,17155,'auto'],[24675620,273371,31265,'auto'],
], [], []),
    session(16401336, 21320679, [
[16408235,0,2,17078,0,21333,631],[16414123,0,2,51616,0,38411,591],[16477643,0,2,25415,0,90027,8077],[16504807,0,2,21351,0,115442,1345],
[16619068,0,2,15972,0,136793,11850],[16644819,0,4,15728,0,152765,331],[16885183,0,2,6956,0,168493,8],[17532838,0,4,154166,0,21333,15197],
[17865815,0,2,170090,0,21333,31240],[18126582,0,2,201404,0,21333,3804],[18316749,0,2,5059,0,222737,5823],[18461525,0,2,6862,0,227796,891],
[18529829,0,2,1957,0,234658,1846],[18644221,0,2,2278,0,236615,5034],[20476985,0,4,223256,0,21333,986],[20542386,0,2,59181,0,21333,1594],
[20617569,0,2,35342,0,80514,8373],[20648495,0,2,26716,0,115856,92],[20738059,0,2,4390,0,142572,10399],[20756494,0,2,15280,0,146962,92],
[20826166,0,2,5498,0,162242,7723],[20845612,0,2,9466,0,167740,92],[20887197,0,2,6531,0,177206,3921],[20999869,0,2,9640,0,183737,11736],
[21003504,0,2,13068,0,193377,1655],[21017490,0,2,1718,0,206445,2200],[21036186,0,2,2497,0,208163,3079],[21103909,0,2,4443,0,210660,6889],
[21121581,0,2,6966,0,215103,3577],[21154602,0,2,3874,0,222069,2606],[21174688,0,2,3291,0,225943,2877],[21219540,0,2,3368,0,229234,3034],
[21227707,0,2,3241,0,232602,540],[21243929,0,2,1259,0,235843,2076],[21255291,0,2,2373,0,237102,811],[21261325,0,2,2141,0,239475,2048],
[21284797,0,2,2111,0,241616,1155],[21320519,0,2,1218,0,243727,4023],
], [
[20533580,260234,30887,'auto'],
], [], []),
    session(16401341, 25028324, [
[16409551,0,2,18234,0,21333,811],[16415748,0,2,49201,0,39567,484],[16550274,0,2,57897,0,88768,13724],[16726614,0,2,19110,0,146665,16050],
[16740210,0,2,38868,0,165775,264],[16745335,0,2,597,0,204643,1047],[16807968,0,2,11450,0,205240,2137],[16861790,0,2,18241,0,216690,3583],
[17000169,0,4,8509,0,234931,6753],[17068035,0,4,7368,0,243440,1799],[17353232,0,2,3596,0,250808,9817],[17402314,0,2,45970,0,21333,2365],
[17428662,0,2,6260,0,67303,577],[17496948,0,2,5706,0,73563,3830],[17668718,0,2,13787,0,79269,1143],[17815048,0,2,8305,0,93056,4613],
[17857898,0,2,6161,0,101361,627],[17894991,0,2,831,0,107522,1465],[17936834,0,2,1820,0,108353,1266],[18057831,0,2,5922,0,110173,6947],
[18078536,0,2,7026,0,116095,836],[18238252,0,2,1976,0,123121,5081],[18275205,0,2,10382,0,125097,132],[18295722,0,2,2285,0,135479,489],
[18470284,0,2,520,0,137764,11162],[18520940,0,2,11365,0,138284,15393],[18770999,0,2,15840,0,149649,484],[18825795,0,2,3231,0,165489,7120],
[18998764,0,2,7992,0,168720,8539],[19132532,0,2,9532,0,176712,1347],[19158633,0,2,1487,0,186244,2589],[19251328,0,2,3083,0,187731,539],
[19305410,0,2,1968,0,190814,1198],[19435264,0,2,1275,0,192782,7608],[20430557,0,2,182829,0,21333,2337],[20441296,0,2,6087,0,204162,1232],
[20449777,0,2,1402,0,210249,1030],[20568456,0,2,9288,0,211651,11685],[20587928,0,2,19415,0,220939,1799],[20596140,0,2,1969,0,240354,1244],
[20696882,0,2,3004,0,242323,11828],[20740160,0,2,12535,0,245327,892],[20772614,0,2,2907,0,257862,5842],[20814359,0,2,44330,0,21333,882],
[20830685,0,2,1220,0,65663,342],[20843744,0,2,3986,0,66883,802],[20876943,0,2,22248,0,70869,3245],[20883622,0,2,9613,0,93117,2362],
[20902249,0,2,3338,0,102730,592],[20914905,0,2,6622,0,106068,1483],[20929375,0,2,8433,0,112690,1053],[20974926,0,2,3367,0,121123,5182],
[20985194,0,2,6499,0,124490,327],[21026498,0,2,1124,0,130989,9437],[21069477,0,2,10607,0,132113,2716],[21118889,0,2,3304,0,142720,3687],
[21129347,0,2,6172,0,146024,4593],[21164508,0,2,5151,0,152196,471],[21171273,0,2,533,0,157347,680],[21178348,0,2,1121,0,157880,781],
[21190520,0,2,1259,0,159001,1418],[21202031,0,2,4066,0,160260,987],[21221499,0,2,1823,0,164326,4943],[21254298,0,2,5789,0,166149,1296],
[21269389,0,2,1593,0,171938,1444],[21279840,0,2,1726,0,173531,595],[21287851,0,2,1366,0,175257,981],[21293889,0,2,2336,0,176623,2202],
[21322410,0,2,2591,0,178959,1056],[21331270,0,2,1378,0,181550,1947],[21348924,0,2,2535,0,182928,1082],[21364441,0,2,3161,0,185463,2052],
[21404688,0,2,2498,0,188624,9544],[21602524,0,2,11961,0,191122,6647],[21648365,0,2,9508,0,203083,4893],[21688430,0,2,8425,0,212591,3295],
[21695131,0,2,3465,0,221016,957],[21745712,0,2,3120,0,224481,5032],[21753830,0,2,6203,0,227601,3997],[21788334,0,2,4643,0,233804,3513],
[21829180,0,2,4239,0,238447,3540],[21845872,0,2,4419,0,242686,1296],[21859981,0,2,1359,0,247105,697],[21864504,0,2,825,0,248464,218],
[21874333,0,2,278,0,249289,1359],[21890636,0,2,3010,0,249567,3072],[21908813,0,2,3640,0,252577,781],[21916678,0,2,1128,0,256217,1208],
[21930869,0,2,1683,0,257345,919],[21972300,0,2,1127,0,259028,4189],[24317664,0,4,265957,0,0,3679],[24403577,0,2,31741,0,21333,2816],
[24468242,0,2,16896,0,53074,5653],[24487506,0,2,13584,0,69970,1618],[24495419,0,2,2123,0,83554,907],[24500567,0,2,976,0,85677,1100],
[24610570,0,2,5382,0,86653,10408],[24627068,0,2,17204,0,92035,1211],[24638453,0,2,2304,0,109239,945],[24711361,0,2,1008,0,111543,8097],
[24716820,0,2,10031,0,112551,632],[24758379,0,2,1220,0,122582,8426],[24826254,0,4,8749,0,123802,7585],[24874798,0,2,7664,0,132551,7565],
[24918116,0,2,7643,0,140215,517],[24953482,0,2,1748,0,147858,4417],[24966810,0,2,4916,0,149606,578],[24972076,0,2,1980,0,154522,1640],
[24993575,0,4,1953,0,156502,843],[25028140,0,2,876,0,158455,3945],
], [
[17368164,267508,29300,'auto'],[20806280,268701,27723,'auto'],[24385249,272224,19071,'auto'],
], [], []),
    session(17015907, 19552177, [
[17040611,2,2,15862,0,21072,388],[17084561,2,2,7759,0,36934,1549],[17173941,2,2,2675,0,44693,3895],[17301073,2,2,4090,0,47368,1077],
[17349580,2,2,1148,0,51458,412],[17359527,2,2,882,0,52606,1050],[17404363,2,2,2386,0,53488,2690],[17454449,2,2,2761,0,55874,836],
[17478147,2,2,2551,0,58635,397],[17523052,2,2,706,0,61186,337],[17539490,2,4,5420,0,61892,441],[17563829,2,2,545,0,67312,665],
[17771846,2,2,935,0,67857,681],[17965091,2,2,793,0,68792,398],[18189463,2,2,653,0,69585,329],[18348820,2,2,1179,0,70238,711],
[18394398,2,2,1122,0,71417,749],[18582284,2,2,861,0,72539,317],[18794362,2,2,2100,0,73400,2337],[18841164,2,2,2721,0,75500,788],
[18877232,2,2,974,0,78221,164],[18896445,2,2,10421,0,79195,387],[19072718,2,2,460,0,89616,238],[19241673,2,2,938,0,90076,365],
[19366640,2,2,2233,0,91014,659],[19416102,2,2,1708,0,93247,1041],[19451505,2,2,2126,0,94955,1311],[19465427,2,2,1505,0,97081,608],
[19498064,2,2,1496,0,98586,545],[19551211,2,2,1193,0,100082,1917],
], [], [], []),
    session(17465251, 20445087, [
[17478452,2,2,16080,0,21072,607],[17583670,2,2,8939,0,37152,5224],[17648925,2,2,5998,0,46091,1333],[17675171,2,2,1585,0,52089,1589],
[17710740,2,2,1672,0,53674,533],[17755199,2,2,1068,0,55346,1114],[17818214,2,2,2130,0,56414,460],[17875763,2,2,4183,0,58544,897],
[17926584,2,2,3671,0,62727,4077],[17998122,2,2,4853,0,66398,7395],[18099861,2,2,7476,0,71251,1054],[18295718,2,2,1974,0,78727,2082],
[18311973,2,2,3380,0,80701,348],[18343444,2,2,2710,0,84081,384],[18367949,2,2,399,0,86791,183],[18389593,2,2,766,0,87190,182],
[18402640,2,2,977,0,87956,422],[18428563,2,2,438,0,88933,1054],[18524952,2,2,1234,0,89371,609],[18560295,2,2,624,0,90605,373],
[18582292,2,4,3319,0,91229,316],[18608756,2,2,421,0,94548,220],[18810419,2,2,488,0,94969,450],[19003074,2,2,508,0,95457,269],
[19028324,2,2,488,0,95965,847],[19065339,2,4,1294,0,96453,173],[19095371,2,2,1573,0,97747,2030],[19119773,2,2,2381,0,99320,683],
[19162909,2,2,883,0,101701,262],[19182840,2,2,953,0,102584,759],[19283063,2,2,1068,0,103537,780],[19301296,2,2,3145,0,104605,1061],
[19335212,2,2,1092,0,107750,652],[19352006,2,2,1012,0,108842,1152],[19364553,2,2,1549,0,109854,901],[19396324,2,2,1385,0,111403,2287],
[19427451,2,2,2370,0,112788,237],[19616860,2,2,284,0,115158,178],[19675577,2,4,738,0,115442,991],[19706184,2,2,3270,0,116180,382],
[19907013,2,2,957,0,119450,244],[20046689,2,2,3180,0,120407,593],[20053184,2,2,1084,0,123587,429],[20159527,2,2,451,0,124671,146],
[20315020,2,2,1031,0,125122,284],[20324134,2,2,6359,0,126153,1077],[20329480,2,2,1327,0,132512,560],[20339824,2,2,4134,0,133839,1348],
[20348766,2,2,1383,0,137973,1275],[20367235,2,2,1430,0,139356,3676],[20436281,2,4,4078,0,140786,395],[20440231,2,2,463,0,144864,312],
[20445087,2,2,343,0,145327,520],
], [], [], []),
    session(18634124, 19484178, [
[18652384,2,2,15961,0,21072,1093],[18696322,2,2,7594,0,37033,3871],[18706317,2,2,4086,0,44627,1051],[18775067,2,2,1126,0,48713,1869],
[18925704,2,2,2834,0,49839,6713],[18945908,2,2,6754,0,52673,3423],[18991400,2,2,3644,0,59427,709],[19134276,2,2,985,0,63071,460],
[19327371,2,2,1091,0,64056,235],[19334144,2,2,460,0,65147,251],[19345394,2,2,6042,0,65607,553],[19357094,2,2,1046,0,71649,259],
[19369249,2,2,6834,0,72695,605],[19385821,2,2,4132,0,79529,562],[19406267,2,2,962,0,83661,1534],[19483192,2,2,1970,0,84623,2597],
], [], [], []),
    session(18988544, 20205120, [
[19001063,2,2,16367,0,21072,697],[19026152,2,2,6460,0,37439,420],[19063013,2,2,562,0,43899,176],[19079827,2,2,7063,0,44461,848],
[19114933,2,2,855,0,51524,279],[19151397,2,2,1391,0,52379,1747],[19256188,2,2,2139,0,53770,2022],[19303178,2,2,5352,0,55909,602],
[19327326,2,2,4671,0,61261,1780],[19397601,2,2,7879,0,65932,7172],[19479424,2,2,7460,0,73811,6234],[19510344,2,2,6619,0,81271,7852],
[19620994,2,2,7926,0,87890,1857],[19753561,2,2,2133,0,95816,513],[19779293,2,2,528,0,97949,189],[19785393,2,2,292,0,98477,298],
[19915294,2,2,1734,0,98769,226],[19943490,2,2,2626,0,100503,314],[19968560,2,2,3776,0,103129,907],[19979766,2,2,4162,0,106905,486],
[20001094,2,2,4742,0,111067,3234],[20012194,2,2,3558,0,115809,434],[20017155,2,2,1463,0,119367,753],[20022944,2,2,1039,0,120830,401],
[20026965,2,2,416,0,121869,187],[20029890,2,2,290,0,122285,108],[20146242,2,2,826,0,122575,342],[20152958,2,2,2377,0,123401,753],
[20159359,2,2,1032,0,125778,465],[20162386,2,2,611,0,126810,589],[20181895,2,2,853,0,127421,2166],[20204944,2,2,2479,0,128274,2768],
], [], [], []),
    session(19882477, 20423855, [
[19890694,2,2,16086,0,21072,440],[19937539,2,2,7701,0,37158,192],[19948482,2,2,5336,0,44859,384],[19968389,2,2,5038,0,50195,730],
[20010365,2,2,3623,0,55233,4314],[20084854,2,2,5531,0,58856,8518],[20174118,2,2,8968,0,64387,11451],[20184163,2,2,11561,0,73355,551],
[20218827,2,2,875,0,84916,4576],[20224272,2,2,4976,0,85791,6617],[20278421,2,2,6707,0,90767,3802],[20288465,2,2,4373,0,97474,318],
[20291514,2,2,455,0,101847,214],[20298150,2,2,447,0,102302,285],[20321400,2,2,1738,0,102749,208],[20326908,2,2,6334,0,104487,579],
[20332648,2,2,10154,0,110821,623],[20336469,2,2,6190,0,120975,268],[20340440,2,2,1715,0,127165,328],[20351563,2,2,9255,0,128880,1202],
[20358489,2,2,2274,0,138135,985],[20363523,2,2,1217,0,140409,322],[20368508,2,2,551,0,141626,155],[20406055,2,2,834,0,142177,1820],
[20423696,2,2,1855,0,143011,2388],
], [], [], []),
    session(21544309, 23675912, [
[21554267,1,2,40115,0,0,1191],[21560972,1,2,7340,0,40115,719],[21580520,1,2,8115,0,47455,2847],[21596105,1,4,5123,0,55570,406],
[21601514,1,2,439,0,60693,790],[21605918,1,2,864,0,61132,241],[21634652,1,2,5022,0,61996,3014],[21651896,1,2,25404,0,67018,1728],
[21654109,1,2,22097,0,92422,131],[21656603,1,2,16713,0,114519,198],[21660427,1,2,8389,0,131232,137],[21663583,1,2,6256,0,139621,345],
[21781165,1,4,7365,0,145877,12097],[21783330,1,2,12607,0,153242,148],[21800272,1,2,1972,0,165849,3698],[21818506,1,2,3775,0,167821,101],
[21882122,1,2,15946,0,171596,6558],[21898289,1,2,10393,0,187542,1721],[21904785,1,2,1952,0,197935,1245],[21944255,1,2,3061,0,199887,3681],
[21954359,1,2,10604,0,202948,879],[21957636,1,2,1436,0,213552,136],[21986311,1,2,6030,0,214988,3633],[22004610,1,2,7051,0,221018,2351],
[22012516,1,2,3563,0,228069,399],[22019047,1,2,9376,0,231632,627],[22032610,1,2,5161,0,241008,1854],[22078655,1,2,7998,0,246169,4966],
[22109768,1,2,7551,0,254167,2754],[22138123,1,2,2829,0,261718,2818],[22143793,1,2,49611,0,22458,539],[22194051,1,2,12332,0,72069,5809],
[22214896,1,2,10371,0,84401,1968],[22240960,1,2,5850,0,94772,3035],[22270571,1,2,5487,0,100622,2965],[22285375,1,2,4830,0,106109,1480],
[22334358,1,2,2537,0,110939,5082],[22350689,1,2,6207,0,113476,1597],[22355324,1,2,3726,0,119683,757],[22400438,1,2,957,0,123409,4844],
[22403276,1,2,5134,0,124366,5885],[22455246,1,2,5962,0,129500,829],[22465653,1,2,1300,0,135462,1390],[22480025,1,2,2742,0,136762,4094],
[23402687,1,2,146591,0,0,441],[23406208,1,2,638,0,146591,94],[23500054,1,2,6997,0,147229,10837],[23513506,1,2,13211,0,154226,1107],
[23528001,1,2,3182,0,167437,1922],[23545705,1,2,3553,0,170619,1527],[23578989,1,2,2280,0,174172,3579],[23608568,1,2,8704,0,176452,3186],
[23616463,1,2,3493,0,185156,905],[23621086,1,2,965,0,188649,3600],[23654028,1,2,3660,0,189614,3264],
], [
[22138368,271325,30350,'auto'],
], [], []),
    session(21544315, 23868480, [
[21554135,1,2,40617,0,0,1076],[21558460,1,2,6766,0,40617,514],[21580925,1,2,7630,0,47383,3406],[21597067,1,4,5688,0,55013,433],
[21600312,1,2,466,0,60701,410],[21621477,1,2,4126,0,61167,1971],[21628073,1,2,45891,0,65293,610],[21633588,1,2,13778,0,111184,511],
[21636697,1,2,1698,0,124962,268],[21638558,1,2,320,0,126660,114],[21716426,1,2,21963,0,126980,8251],[21744435,1,4,14576,0,148943,4384],
[21761439,1,2,4469,0,163519,147],[21836135,1,2,18467,0,167988,8608],[21845158,1,2,8664,0,186455,96],[21869767,1,2,12890,0,195119,3483],
[21912322,1,2,7279,0,208009,4501],[21931044,1,2,6175,0,215288,2773],[21947761,1,2,21397,0,221463,941],[21955008,1,2,1800,0,242860,797],
[21960185,1,2,811,0,244660,199],[21984268,1,2,1491,0,245471,3328],[21992032,1,2,4618,0,246962,363],[21999010,1,2,1233,0,251580,572],
[22003131,1,2,2694,0,252813,322],[22011219,1,2,682,0,255507,1279],[22016320,1,2,1370,0,256189,96],[22046623,1,2,8453,0,257559,3531],
[22054800,1,2,47913,0,22458,637],[22087666,1,2,5269,0,70371,4179],[22094245,1,2,4234,0,75640,95],[22129181,1,2,12671,0,79874,4557],
[22135844,1,2,4613,0,92545,96],[22138992,1,2,4685,0,97158,395],[22164514,1,2,1086,0,101843,2948],[22171512,1,2,3977,0,102929,525],
[22184412,1,2,4457,0,106906,1658],[22190377,1,2,1711,0,111363,93],[22202048,1,2,3729,0,113074,1257],[22209841,1,2,2151,0,116803,678],
[22216633,1,2,1613,0,118954,340],[22262360,1,2,463,0,120567,5315],[22267420,1,2,5369,0,121030,94],[22276235,1,2,3801,0,126399,1725],
[22319692,1,2,1808,0,130200,4080],[22322568,1,2,5493,0,132008,8372],[22392717,1,2,8446,0,137501,529],[22396000,1,2,889,0,145947,635],
[22403841,1,2,938,0,146836,4139],[23652135,1,2,132627,0,22458,480],[23658999,1,2,861,0,155085,582],[23661842,1,2,698,0,155946,189],
[23666466,1,2,9516,0,156644,410],[23675108,1,2,760,0,166160,1033],[23677326,1,2,1091,0,166920,98],[23741970,1,2,6517,0,168011,9037],
[23752460,1,2,9110,0,174528,95],[23782818,1,2,4103,0,183638,3779],[23788764,1,2,3842,0,187741,298],[23799074,1,2,643,0,191583,966],
[23832935,1,2,1105,0,192226,4051],[23843156,1,2,4111,0,193331,1512],[23868340,1,2,1684,0,197442,2860],
], [
[22049513,270338,29453,'auto'],
], [], []),
    session(22160174, 22875872, [
[22168208,1,2,18034,0,22458,1211],[22182671,1,2,13880,0,40492,1000],[22186970,1,2,3902,0,54372,1319],[22198696,1,2,1797,0,58274,744],
[22234114,1,2,5446,0,60071,3439],[22257867,1,2,15962,0,65517,2284],[22262412,1,2,3289,0,81479,197],[22266875,1,2,13411,0,84768,467],
[22271003,1,2,17223,0,98179,223],[22302234,1,2,2115,0,115402,3098],[22357690,1,2,7263,0,117517,7103],[22373274,1,2,8247,0,124780,310],
[22415578,1,2,20725,0,133027,4772],[22429183,1,2,7207,0,153752,1122],[22435799,1,2,4503,0,160959,799],[22440253,1,2,903,0,165462,90],
[22449780,1,2,7267,0,166365,964],[22466839,1,2,15457,0,173632,2296],[22472744,1,2,3378,0,189089,458],[22479397,1,2,6320,0,192467,992],
[22529482,1,2,1722,0,198787,5406],[22550072,1,2,8384,0,200509,1942],[22562815,1,2,4206,0,208893,1767],[22572885,1,2,2425,0,213099,486],
[22575880,1,2,1261,0,215524,269],[22599618,1,2,10935,0,216785,2935],[22623383,1,2,5302,0,227720,2528],[22638601,1,2,4824,0,233022,1326],
[22643132,1,2,2061,0,237846,278],[22702182,1,2,2214,0,239907,6520],[22720888,1,2,6732,0,242121,2064],[22747649,1,2,2230,0,248853,3217],
[22755503,1,2,3367,0,251083,6709],[22827044,1,2,6910,0,254450,2058],[22829939,1,2,2643,0,261360,1128],[22841885,1,2,1522,0,264003,833],
[22848297,1,2,1014,0,265525,296],[22875728,1,2,378,0,266539,3535],
], [], [], []),
    session(23469820, 24649812, [
[23478022,1,2,18271,0,22458,1298],[23491730,1,2,13021,0,40729,1062],[23508532,1,2,5801,0,53750,1544],[23532349,1,2,5008,0,59551,3451],
[23545286,1,2,22875,0,64559,267],[23605319,1,2,17889,0,87434,6234],[23615693,1,2,7530,0,105323,2695],[23632547,1,2,2936,0,112853,136],
[23714741,1,2,16210,0,115789,8501],[23743019,1,2,19514,0,131999,3253],[23757269,1,2,11417,0,151513,937],[23767150,1,2,6550,0,162930,1883],
[23837422,1,2,12912,0,169480,5584],[23849682,1,2,11243,0,182392,1526],[23857307,1,2,1556,0,193635,567],[23860485,1,2,3038,0,195191,402],
[23874601,1,2,14111,0,198229,1657],[23888426,1,2,9494,0,212340,1706],[23978244,1,2,8199,0,221834,9496],[23992002,1,2,10980,0,230033,1636],
[23997421,1,2,2009,0,241013,693],[24052041,1,2,4669,0,243022,5109],[24057310,1,2,6150,0,247691,4371],[24099851,1,2,4448,0,253841,605],
[24116580,1,2,3042,0,258289,1546],[24119288,1,2,1636,0,261331,182],[24123394,1,2,1681,0,262967,1049],[24134012,1,2,1126,0,264648,484],
[24161401,1,2,49165,0,22458,3020],[24168335,1,2,6244,0,71623,659],[24182411,1,2,3999,0,77867,1023],[24204737,1,2,8496,0,81866,2378],
[24214519,1,2,5818,0,90362,717],[24262327,1,2,12569,0,96180,5756],[24274388,1,2,7549,0,108749,753],[24281325,1,2,2434,0,116298,666],
[24284340,1,2,1043,0,118732,149],[24288381,1,2,264,0,119775,236],[24296231,1,4,2398,0,120039,803],[24303955,1,2,836,0,122437,1074],
[24326649,1,2,3565,0,123273,2068],[24338866,1,2,4001,0,126838,1265],[24371418,1,4,2538,0,130839,3668],[24386775,1,2,6471,0,133377,1845],
[24395277,1,2,4851,0,139848,760],[24401688,1,2,3206,0,144699,400],[24424463,1,2,970,0,147905,2533],[24430002,1,2,4054,0,148875,1994],
[24447192,1,2,2291,0,152929,441],[24450722,1,2,736,0,155220,289],[24453085,1,2,599,0,155956,429],[24459214,1,2,629,0,156555,466],
[24490911,1,2,1539,0,157184,3635],[24505474,1,2,4398,0,158723,1451],[24513615,1,2,2460,0,163121,2084],[24527956,1,2,2161,0,165581,328],
[24531412,1,2,752,0,167742,224],[24535136,1,2,1077,0,168494,368],[24536505,1,2,445,0,169571,179],[24542194,1,2,539,0,170016,4920],
[24584620,1,2,4997,0,170555,1911],[24596046,1,2,2305,0,175552,990],[24609959,1,2,1386,0,177857,6557],
], [
[24134242,267493,32033,'auto'],
], [], []),
    session(23470030, 24444889, [
[23474051,1,2,18302,0,22458,589],[23481456,1,2,6133,0,40760,487],[23503048,1,2,7680,0,46893,2432],[23508361,1,4,5200,0,54573,1486],
[23522033,1,2,1643,0,59773,419],[23526973,1,2,493,0,61416,227],[23571381,1,2,4580,0,61909,4494],[23575452,1,4,23757,0,66489,398],
[23588779,1,2,12747,0,90246,1295],[23601583,1,2,5538,0,102993,2384],[23613012,1,2,2458,0,108531,222],[23723565,1,2,24717,0,110989,11582],
[23761191,1,2,15312,0,135706,3926],[23765799,1,2,4336,0,151018,278],[23821621,1,2,3089,0,155354,6953],[23833763,1,2,7033,0,158443,112],
[23900207,1,2,20092,0,165476,8346],[23914916,1,2,11341,0,185568,1000],[23920004,1,2,1274,0,196909,93],[23949913,1,2,6315,0,198183,3584],
[23967718,1,2,4817,0,204498,1766],[23971387,1,2,3269,0,209315,287],[23976099,1,2,2435,0,212584,305],[23989695,1,2,2049,0,215019,1600],
[24020713,1,2,3983,0,217068,3057],[24053038,1,2,5449,0,221051,3422],[24059991,1,2,4295,0,226500,645],[24062253,1,2,2191,0,230795,239],
[24065365,1,2,301,0,232986,402],[24098838,1,2,12385,0,233287,3850],[24104962,1,2,8155,0,245672,688],[24166653,1,2,3216,0,253827,6692],
[24173827,1,2,39948,0,22458,257],[24178502,1,2,3804,0,62406,482],[24189346,1,2,3424,0,66210,1250],[24198699,1,2,4650,0,69634,725],
[24207090,1,2,2124,0,74284,835],[24231107,1,2,4692,0,76408,2449],[24245575,1,2,3883,0,81100,1315],[24253494,1,2,2822,0,84983,707],
[24336047,1,2,1705,0,87805,8828],[24342732,1,2,10220,0,89510,655],[24351301,1,2,1041,0,99730,6407],[24406075,1,2,6484,0,100771,696],
[24412117,1,2,1177,0,107255,895],[24420665,1,2,1098,0,108432,236],[24425235,1,2,260,0,109530,2862],
], [
[24169386,265373,24773,'auto'],
], [], []),
    ],
  };
}
return { STOCK, sampleSession };
})();

globalThis.Swarm = Object.assign({}, ...Object.values(modules));
})();
