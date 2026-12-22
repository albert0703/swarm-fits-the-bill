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

const MODELS = ['fable-5-2', 'opus-5-5'];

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
    main: session(1000, 23869302, [
[96510,0,2,30713,30713,24702,919],[108637,0,4,20468,20468,55415,1329],[113570,0,2,32145,32145,75883,617],[118934,0,2,9015,9015,108028,519],
[126521,0,2,35477,35477,117043,1116],[136590,0,2,23960,23960,152520,331],[141134,0,2,20838,20838,176480,305],[145966,0,2,897,897,197318,719],
[331683,0,2,5319,5319,198215,17467],[343049,0,2,18273,18273,203534,226],[345646,0,2,1317,1317,221807,110],[573995,0,2,23223,23223,223124,21396],
[594404,0,2,22619,22619,246347,271],[730174,0,2,1295,1295,268966,14217],[1221981,0,2,33725,33725,28265,5560],[1358928,0,2,39054,39054,61990,12771],
[1446866,0,2,33294,33294,113817,7349],[1728973,0,2,30047,30047,147111,25681],[1902666,0,2,39203,39203,177158,15599],[2023345,0,2,16534,16534,216361,11431],
[2029926,0,2,14380,14380,232895,11782],[2155826,0,2,11856,11856,247275,4476],[2191420,0,2,5368,5368,259131,4062],[2373613,0,2,53449,53449,28265,16038],
[2397757,0,2,24835,24835,81714,1867],[2403361,0,2,2102,2102,106549,563],[2409840,0,2,4322,4322,108651,512],[2653991,0,2,3603,3603,112973,26648],
[2725977,0,2,27386,27386,116576,6413],[2820002,0,2,7651,7651,143962,6142],[2828089,0,2,6252,6252,151613,1864],[3502861,0,2,3341,3341,159729,4599],
[3528755,0,2,27521,27521,163070,2060],[3590777,0,2,8836,8836,190591,5875],[3712953,0,2,12164,12164,199427,29875],[3874192,0,2,32105,32105,211591,730],
[4008300,0,2,1180,1180,243696,18726],[4041550,0,2,18834,18834,244876,4515],[4058760,0,2,79067,79067,28265,266],[4166227,0,2,3680,3680,107332,10318],
[4182401,0,2,12382,12382,111012,1521],[4221064,0,2,2431,2431,123394,3759],[4226725,0,2,4306,4306,125825,474],[4232298,0,2,1630,1630,130131,642],
[4237890,0,2,813,813,131761,438],[4328614,0,2,2448,2448,132574,8206],[4339477,0,2,9484,9484,135022,908],[4453957,0,2,2515,2515,144506,10146],
[4479077,0,2,11605,11605,147021,2562],[4484373,0,2,2611,2611,158626,239],[4487187,0,2,747,747,161237,212],[4515724,0,2,1801,1801,161984,2986],
[4531439,0,2,5898,5898,163785,1721],[4543588,0,2,1884,1884,169683,878],[4558787,0,2,1741,1741,171567,1204],[4583298,0,2,1655,1655,173308,2075],
[4587773,0,2,2718,2718,174963,339],[4702562,0,2,11311,11311,177681,10053],[4707171,0,2,11536,11536,188992,1019],[4750803,0,2,3973,3973,200528,3434],
[4781135,0,2,3640,3640,204501,2353],[4799737,0,2,2588,2588,208141,5307],[4844896,0,2,5367,5367,210729,991],[4901451,0,2,1051,1051,216096,5255],
[4907478,0,2,5397,5397,217147,1103],[4954096,0,2,2094,2094,222544,5461],[4969797,0,2,5849,5849,224638,226],[4983727,0,2,337,337,230487,1692],
[5119357,0,2,3079,3079,232516,2052],[5162294,0,2,3914,3914,235595,4123],[5168885,0,2,4564,4564,239509,4056],[5204108,0,2,5022,5022,244073,342],
[5207112,0,2,1301,1301,249095,1243],[5219608,0,2,2150,2150,250396,654],[5229589,0,2,946,946,252546,687],[5235583,0,2,1518,1518,253492,1007],
[5267540,0,2,1277,1277,255010,2593],[5663878,0,2,3274,3274,258880,2882],[5670366,0,2,4072,4072,262154,251],[5675339,0,2,53074,53074,28265,673],
[5725641,0,2,18337,18337,81339,5737],[5800907,0,2,8436,8436,99676,6811],[5807888,0,2,15581,15581,108112,350],[5911298,0,2,8231,8231,123693,15579],
[5951361,0,2,17365,17365,131924,178],[5986787,0,2,1899,1899,149289,7994],[6039262,0,2,8911,8911,151188,3823],[6055050,0,2,4975,4975,160099,126],
[6058628,0,2,1216,1216,165074,546],[6064684,0,2,781,781,166290,218],[6066851,0,2,905,905,167071,124],[6090951,0,2,572,572,167976,3194],
[6100736,0,2,3520,3520,168548,1379],[6169241,0,2,1763,1763,172068,5071],[6171587,0,2,5753,5753,173831,125],[6174196,0,2,333,333,179584,371],
[6176892,0,2,450,450,179917,56],[6440927,0,2,2253,2253,180423,9473],[6472609,0,2,10821,10821,182676,1360],[23403815,0,2,171985,171985,24702,5282],
[23422033,0,2,6261,6261,196687,1198],[23776303,0,2,4804,4804,202948,35185],[23804715,0,2,36500,36500,207752,402],[23809620,0,2,754,754,244252,968],
[23824601,0,2,1487,1487,245006,904],[23828494,0,2,3850,3850,246493,342],[23831635,0,2,494,494,250343,277],[23838154,0,2,429,429,250837,590],
[23863195,0,2,669,669,251266,3792],
], [
[1170894,286362,24430,'auto'],[2207583,270064,37311,'auto'],[4056257,271602,52797,'auto'],[5670957,267601,34567,'auto'],
], [
[2738630,null,'yes'],[2754472,'yes','yes'],[4967136,'yes','yes'],
], [
89497,545285,1116690,1371715,1670645,23360755,
]),
    agents: [
    session(2754877, 5101790, [
[2758996,1,2,37797,0,0,507],[2764117,1,2,5444,0,37797,363],[2771128,1,2,26689,0,43241,623],[2776262,1,2,795,0,69930,1369],
[2790187,1,2,1447,0,70725,605],[2884425,1,2,10854,0,72172,9784],[2912223,1,2,17186,0,83026,2604],[3115928,1,2,25217,0,100212,21341],
[3147390,1,2,24283,0,125429,3245],[3153802,1,2,3296,0,149712,90],[3187915,1,2,12378,0,153008,3916],[3192535,1,2,3968,0,165386,91],
[3222567,1,2,10890,0,169354,3298],[3257201,1,2,3811,0,180244,3176],[3263048,1,2,4163,0,184055,1126],[3271858,1,2,1199,0,188218,194],
[3305470,1,2,355,0,189417,12174],[3400531,1,2,12255,0,189772,1612],[3404468,1,2,2279,0,202027,226],[3408695,1,2,535,0,204306,927],
[3421428,1,2,1236,0,204841,1549],[3434841,1,2,1757,0,206077,177],[3438280,1,2,364,0,207834,333],[3462554,1,2,414,0,208198,2698],
[4062468,1,4,211995,0,0,219],[4066446,1,2,294,0,211995,92],[4233057,1,2,19074,0,212289,18210],[4245080,1,2,18262,0,231363,91],
[4275028,1,2,4188,0,249625,3155],[4282359,1,2,3236,0,253813,370],[4286055,1,2,1434,0,257049,136],[4318943,1,2,2299,0,258483,3662],
[4393208,1,2,3993,0,260782,7475],[4402173,1,2,35770,0,22333,266],[4405989,1,2,593,0,58103,129],[4410745,1,2,19111,0,58696,140],
[4664239,1,2,11445,0,77807,27761],[4675837,1,4,29122,0,89252,881],[4685498,1,2,9733,0,118374,91],[4741902,1,2,13910,0,128107,5851],
[4831016,1,2,6883,0,142017,8796],[4896818,1,2,9509,0,148900,6603],[4901702,1,2,7107,0,158409,331],[4911241,1,2,4055,0,165516,746],
[4916197,1,2,768,0,169571,211],[4920343,1,2,635,0,170339,196],[4989576,1,2,251,0,170974,7872],[4994730,1,2,8055,0,171225,9262],
[5065781,1,2,9343,0,179280,305],[5071748,1,2,336,0,188623,645],[5083207,1,2,853,0,188959,2823],
], [
[4395564,272461,29408,'auto'],
], [], []),
    session(4967307, 6373423, [
[4970704,1,2,15202,0,22333,577],[4975764,1,2,5992,0,37535,363],[4985179,1,2,36993,0,43527,706],[5012926,1,2,1381,0,80520,3842],
[5032761,1,2,3920,0,81901,1210],[5043378,1,2,19332,0,85821,319],[5048853,1,2,4770,0,105153,748],[5055810,1,2,812,0,109923,1453],
[5148466,1,2,2356,0,110735,9291],[5181052,1,2,19170,0,113091,3249],[5204735,1,2,3865,0,132261,1653],[5213634,1,2,4202,0,136126,370],
[5219767,1,2,1288,0,140328,770],[5224624,1,2,862,0,141616,90],[5247325,1,2,3174,0,142478,2183],[5270881,1,2,4023,0,145652,2635],
[5390260,1,2,5317,0,149675,11703],[5395155,1,2,12934,0,154992,2594],[5421463,1,2,2675,0,167926,442],[5426186,1,2,731,0,170601,655],
[5431594,1,2,736,0,171332,192],[5438736,1,2,472,0,172068,1723],[5505287,1,2,2404,0,172540,10435],[5557321,1,2,10516,0,174944,1058],
[5565472,1,2,1882,0,185460,1493],[5579082,1,2,1701,0,187342,374],[5582749,1,2,393,0,189043,274],[5587814,1,2,7736,0,189436,507],
[5593976,1,2,1059,0,197172,384],[5598245,1,2,470,0,198231,162],[5604199,1,2,430,0,198701,941],[5612172,1,2,1149,0,199131,309],
[5637297,1,2,390,0,200280,2629],[6115127,1,2,204334,0,0,355],[6120083,1,2,1486,0,204334,449],[6130079,1,2,8610,0,205820,706],
[6138027,1,2,713,0,214430,447],[6143339,1,2,798,0,215143,381],[6149096,1,2,574,0,215941,872],[6159448,1,2,3425,0,216515,695],
[6165461,1,2,966,0,219940,540],[6170076,1,2,1550,0,220906,341],[6174745,1,2,1284,0,222456,403],[6268044,1,2,908,0,223740,10279],
[6279860,1,2,10396,0,224648,920],[6301222,1,2,1018,0,235044,2387],[6309323,1,2,2490,0,236062,4129],[6350222,1,2,4193,0,238552,1214],
[6358183,1,2,1451,0,242745,286],[6373291,1,2,317,0,244196,1612],
], [], [], []),
    ],
  };
}
return { STOCK, sampleSession };
})();

globalThis.Swarm = Object.assign({}, ...Object.values(modules));
})();
