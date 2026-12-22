// Made by site/build.mjs from calc-core.mjs, log-core.mjs, parts.mjs, replay-core.mjs, sample.mjs, receipt.mjs. Change those, not this file.
(() => {
'use strict';
const modules = {};
modules['calc-core.mjs'] = (() => {
// calc-core.mjs: the calculation behind calculate.mjs, with no import, so that a browser and Node run the same code.
// compute({ pay, size, price, switch, sets }) gives what `node calculate.mjs --json` prints;
// computeDesigns({ on, size, pay, price, switch }) gives one plain job without and with the designs that are on;
// LINKS says what a design loses when another one is out.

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
  NO_PLAN: { DRIFT: 0.5, REPEATS: 2 },          // with no plan file: the share of a custom compaction's gain that is lost, and how often sessions read again what another one read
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
    const asRight = until(rate + Math.max(0, wrongRate(W, s) - wrongRate(W, setups.skill)));
    setupsOut[id] = {
      work, reviews, redo, tokens, tokensUsd, humanMinutes: human, humanUsd,
      bill: tokensUsd + humanUsd, ratio: 0, runMinutes: run, sessions: n,
      redoRate: rate, // the share of the tokens that is work done again
      // With tokens, the four results: minutes from the start of the job to its end, minutes of the human, the share of the work that is right in the result.
      time, humanLoad: human, accuracy: Math.max(0, 1 - wrongRate(W, s)),
      // The tokens until the result is as right as this skill's: somebody finds the faults left in beyond its own, and they are done again.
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

// A job with 5M tokens of content of its own, run the first time: 5M x (1 + AGAIN + PLAN) x RUN, rounded. That is 20 pieces of 10M.
const JOB_CONTENT = 5;
const DESIGN_SIZE = 200;

// A review is a session of its own, so it stands under the designs it needs (README: reviews are a part of what splitting adds; a subagent
// that checks the reading of you belongs to the direction check). With one of them out there is no such review, and what it found stays in the
// result. `share`: of the reviews' tokens; `found`: of the faults they found, and with them of the ones that no work was built on.
const total = (key) => Object.values(DATA.CHECKED).reduce((n, c) => n + c[key], 0);
const CHECKS = [['work', ['division']], ['fit', ['division', 'planFiles']], ['plan', ['planFiles']], ['reading', ['direction']]]
  .map(([id, needs]) => ({ id, needs, share: DATA.CHECKED[id].TOKENS / total('TOKENS'), found: DATA.CHECKED[id].A / total('A'), foundC: DATA.CHECKED[id].C / total('C') }));
const CHECK_FACTORS = { reviews: 'share', A: 'found', C: 'found' };
const checksOn = (ids, key) => CHECKS.reduce((n, c) => n + (c.needs.every((id) => ids.includes(id)) ? c[key] : 0), 0);

// The five designs. A design moves its factors from the "No skill" value to the "This skill" value, and no two designs move the same one:
// the five together, with the reviews of CHECKS, are the column "This skill". `moves`: the factors; `changes`: the values they get; `why`: a line of logic per result.
const design = (id, number, name, moves, why) => ({
  id, number, name, moves, changes: Object.fromEntries(moves.map((f) => [f, SETUPS.skill[f]])),
  why: Object.entries(why).map(([factor, text]) => ({ factor, text })),
});
const DESIGNS = [
  design('division', 1, 'Division by the 250k limit', ['atOnce', 'full', 'compactions', 'context', 'errs', 'again', 'B', 'steering'], {
    'Token price': 'up on the bill, down until the result is as right. Other sessions review the work, and a fault they find is done again on this bill. Without them it stays in your result, or later work is built on it, which costs three times as much to mend. A fresh session also reads some things again, and the work of two can fail to fit. A reply sends a shorter history, which saves tokens and little money: a token of history costs a twentieth of a new one.',
    Time: 'down. Sessions run beside one another in place of one after the other.',
    'Your time': 'a little up. There are more sessions, and some of your messages are on the agents.',
    Accuracy: 'up. A session that did not do the work reviews it, and finds faults that its author does not see. And a session stays out of the contexts over 300k, where the README\'s table has it err more.',
  }),
  design('selfManaging', 2, 'Self-managing sessions', ['interactions', 'perSitting', 'sonnet'], {
    'Token price': 'down in USD, with the same tokens. Mechanical work goes to a cheaper model by itself.',
    Time: 'down. The next piece starts when it can, and does not wait until you have read the last one.',
    'Your time': 'down. The main session starts the next piece and reads its result, where you would write a request and read a reply per session.',
    Accuracy: 'the same. That a session is given what it needs when it needs it has no figure here.',
  }),
  design('compaction', 3, 'Custom compaction', ['drift'], {
    'Token price': 'a little down. Plan, rules and prompt stay in their files, so a session does not work on from a short copy of them and do that work again. The more often a session compacts, the more this saves.',
    Time: 'down with the tokens.',
    'Your time': 'down with the tokens.',
    Accuracy: 'the same in the result, with less work done again on the way.',
  }),
  design('direction', 4, 'Direction check', ['D', 'questions'], {
    'Token price': 'down. A wrong reading of you is found before agents build on it, and a late one costs about ten times an early one. Settling the direction with you is what finds it; of the 16 here a review found 1. That all 16 are late without this design is a guess.',
    Time: 'down with the tokens.',
    'Your time': 'a little up. You answer more questions, and correct less work that was built on a wrong reading.',
    Accuracy: 'a little up. The subagent that checks the reading also finds other faults of a plan. A wrong reading itself is found in the end, so it shows as work done again.',
  }),
  design('planFiles', 5, 'Work with plan files', ['plan'], {
    'Token price': 'a little up on the bill, down until the result is as right. Writing and reading the files costs about what they save: a session reads less again and loses less at a compaction, and how much is a guess. The rest is the reviews of a plan and of what its pieces share: a fault they find is done again on this bill, and less work is built on one.',
    Time: 'a little up, with the tokens.',
    'Your time': 'a little up, with the tokens. That you align once, in the plan, and do not explain it again to the next session has no figure here.',
    Accuracy: 'up. A fault of the plan is found before sessions build on it, and what two pieces share is written down, so a review can hold one against the other.',
  }),
];

// The designs lean on one another. A link says what `to` loses with `from` out; 'human' is the user's time. `why`: the factor that holds it.
// `apply`: a value that a set with `to` on and `from` out gets, where it is not the plain one. The links with no `apply` need none:
// with `from` out its own factors go back to the plain values, and they are multiplied with those of `to`.
const LINKS = [
  { from: 'division', to: 'human', text: 'The session that did the work checks it, so more of what it gets wrong stays in your result.',
    why: 'Most reviews are of the work of another session: with none, what they found here is in no bill, and the result is less right.' },
  { from: 'division', to: 'human', text: 'A session runs on past 300k, and errs more often there.',
    why: 'A guess: the logs hold no rate for it, and the README\'s table gives the rise.' },
  { from: 'division', to: 'selfManaging', text: 'There is no mechanical part to give to a cheaper model.',
    why: 'The share of the tokens on Sonnet goes back to none.',
    apply: (s, plain) => { s.sonnet = plain.sonnet; } },
  { from: 'selfManaging', to: 'division', text: 'Its sessions do not start by themselves, so the pieces wait for you.',
    why: 'Two messages of yours per session, a request and a reading of the reply. A divided job has more sessions, one ends every few minutes, you stay beside them, and you serve them one at a time.',
    apply: (s) => { s.interactions = 2; s.perSitting = perSitting; } },
  { from: 'selfManaging', to: 'human', text: 'You start each session and read what it brings back.',
    why: 'Two messages per session, where a person\'s own longer sessions take the work of two or more of them with the same two.' },
  { from: 'planFiles', to: 'division', text: 'Its cut is not written down, so the next session finds out again what is done.',
    why: 'A guess: sessions read twice as often what another session has read.',
    apply: (s) => { s.again += (GUESS.NO_PLAN.REPEATS - 1) * DATA.REPEATS / own; } },
  { from: 'planFiles', to: 'division', text: 'What two pieces share is written nowhere, so no review holds one against the other.',
    why: 'The reviews of whether two pieces fit need both designs, and what they found stays in the result.' },
  { from: 'planFiles', to: 'compaction', text: 'Its summary leaves the plan to a file, and there is no file.',
    why: 'A guess: half of what a custom compaction keeps is the plan.',
    apply: (s, plain) => { s.drift += GUESS.NO_PLAN.DRIFT * (plain.drift - s.drift); } },
  { from: 'compaction', to: 'division', text: 'A divided session still fills its window, and then loses part of its task.',
    why: 'The compactions of the divided sessions, times what a plain one makes a session do again.' },
  { from: 'direction', to: 'division', text: 'Several sessions build on a wrong reading of you before you see it.',
    why: 'The late wrong readings, times the work done again after one, counted in jobs that ran divided. Undivided it is taken to be the same: you read the result of a session of your own after about as much work.' },
  { from: 'direction', to: 'human', text: 'You find the wrong readings yourself, and each one interrupts you.',
    why: 'The late wrong readings, times a switch and an answer of yours.' },
];

// One plain job (the setup "No skill") of `size` million tokens of work, without a design and with those of `on` (ids of DESIGNS).
// `designs`: per design `without`, the five less that design. A result is { tokens, tokensAsRight, usdAsRight, time, humanLoad, accuracy,
// redoRate, tokensUsd, humanUsd, bill }: million tokens, those until the result is as right as the five's and their USD, minutes, minutes, a share
// from 0 to 1 (right in the result), a share (done again), USD.
function computeDesigns({ on = [], size = DESIGN_SIZE, pay = 40, price = modelPrice(), switch: sw = GUESS.SWITCH, sets = {}, full = PLAIN_FULL } = {}) {
  const base = setupsWith(sets, full);
  const ALL = DESIGNS.map((d) => d.id);
  const withThe = (ids) => {
    const plain = { ...base.noskill };
    for (const d of DESIGNS) if (ids.includes(d.id)) for (const f of d.moves) plain[f] = base.skill[f];
    for (const [f, key] of Object.entries(CHECK_FACTORS)) plain[f] += (base.skill[f] - plain[f]) * checksOn(ids, key);
    for (const l of LINKS) if (l.apply && ids.includes(l.to) && !ids.includes(l.from)) l.apply(plain, base.noskill);
    const { tokens, tokensAsRight, usdAsRight, time, humanLoad, accuracy, redoRate: again, tokensUsd, humanUsd, bill } = evaluate(size, pay, price, { ...base, noskill: plain }, sw).noskill;
    return { tokens, tokensAsRight, usdAsRight, time, humanLoad, accuracy, redoRate: again, tokensUsd, humanUsd, bill };
  };
  return {
    size, pay, price, switch: sw, full, on: DESIGNS.filter((d) => on.includes(d.id)).map((d) => d.id),
    plain: withThe([]), result: withThe(on), five: withThe(ALL),
    designs: DESIGNS.map((d) => ({ id: d.id, name: d.name, without: withThe(ALL.filter((id) => id !== d.id)), why: d.why })),
  };
}
return { README_RIGHT, FLAT, riseAt, DATA, GUESS, MODEL_PRICE, HISTORY_PRICE, WRITE_PRICE, OUTPUT_PRICE, QUESTIONS, AGAIN, PLAN, RUN, WORK_TOKENS, REVIEW_SIZE, WORTH, FACTORS, SETUP_IDS, SETUP_NAMES, PLAIN_FULL, PLAIN_SIZES, plainAt, SETUPS, QUESTION_COUNT, A_MIN, REDO_SIZE, modelPrice, priceOf, redoRate, wrongRate, evaluate, hourOf, REDONE, questionsOf, resultOf, setupsWith, compute, JOB_CONTENT, DESIGN_SIZE, CHECKS, CHECK_FACTORS, DESIGNS, LINKS, computeDesigns };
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
// parts.mjs: what the pages of the site share: formats, the header, the theme and the bar chart.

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

const LINKS = [['context', '#context', 'Context'], ['bill', '#bill', 'The bill'], ['log', '#log', 'Your log'], ['run', 'run/index.html', 'How it was built']];

// Fills <header id="top">. `here` is the id of the page, 'home' or 'run'; `base` the way from the page to site/.
function header(here = 'home', base = '') {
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
    el('a', { class: 'name', href: here === 'home' ? '#context' : `${base}index.html` }, 'affordable-agent-swarm', el('small', {}, 'a Claude Code plugin')),
    el('nav', { 'aria-label': 'Pages' }, LINKS.map(([id, href, text]) => el('a', {
      href: id === 'run' ? base + href : here === 'home' ? href : `${base}index.html${href}`, 'aria-current': id === here ? 'page' : null }, text)),
    el('a', { href: REPO }, 'GitHub')),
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
// replay-core.mjs: what the replay of a log says, from the numbers log-core.mjs reads. No page, no network.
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

// Cost and tokens at each limit from 100k to 500k. The lowest is no advice: errors and files read again are not in it.
const LIMITS = Array.from({ length: 41 }, (_, i) => 100000 + i * 10000);
function curve(a) {
  return { points: LIMITS.map((limit) => { const h = hold(a, limit); return { limit, cost: h.cost, sent: h.sent }; }) };
}

// What one reply of the main session pays to send its history again, at the price of a read from the cache: the second
// reply, the first that has a history, and the reply with the longest context. Null for a session of one reply.
function historyPrice(a) {
  const of = (r) => ({ context: r.context, usd: r.again * r.rate.read / 1e6 });
  if (a.main.length < 2) return { first: null, longest: null };
  return { first: of(a.main[1]), longest: of(a.main.reduce((m, r) => (r.context > m.context ? r : m), a.main[1])) };
}

// What the tools brought in and how often it was sent after that, the most tokens first. A file read again counts in its row.
function carried(list, top = 5) {
  const rows = new Map();
  let end = list.length;
  for (let i = list.length - 1; i > 0; i--) {
    if (list[i].starts) { end = i; continue; }
    const by = list[i - 1], brought = Math.max(0, list[i].fresh - by.output);
    if (!by.tools.length || !brought) continue;
    const { name, target = '' } = by.tools[0], more = by.tools.length - 1;
    const key = more || !target ? `reply ${i}` : `${name} ${target}`;
    const row = rows.get(key) ?? { tool: name, target, more, tokens: 0, reads: 0, total: 0, cost: 0 };
    row.index = i - 1; row.tokens += brought; row.reads++; row.total += brought * (end - i);
    row.cost += (brought * list[i].rate.write + brought * (end - i - 1) * list[i].rate.read) / 1e6;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.total - a.total).slice(0, top);
}

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

// Runs of the human's messages with less than 20 minutes between two, as calc-core.mjs counts a sitting.
function sittings(messages) {
  let n = 0, last = null;
  for (const { t } of messages) { if (t === null) continue; if (last === null || t - last > 20 * 60000) n++; last = t; }
  return n;
}

// A session without the text of its log: times, counts and the model names of the price list. A caller that writes a
// session to a file takes this.
function bare(session) {
  const call = ({ t, model, context, fresh, cacheWrite, cacheRead, output, cacheWrite1h }) => ({ t, model: modelName(model) ? model.match(/(opus|fable|mythos|sonnet|haiku)-[\d-]+/)[0] : 'unknown', context, fresh, cacheWrite, cacheRead, output, cacheWrite1h });
  return { start: session.start, end: session.end, calls: session.calls.map(call),
    compactions: session.compactions.map(({ t, before, after, trigger }) => ({ t, before, after, trigger: trigger === 'manual' ? 'manual' : 'auto' })),
    agentCalls: session.agentCalls.map(({ t, agentId }) => ({ t, agentId: agentId ? 'yes' : null })), humanMessages: (session.humanMessages ?? []).map(({ t }) => ({ t })) };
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
  return {
    main, agents: lists, totals, raw, start,
    minutes: session.start !== null ? (Math.max(session.end, ...agents.map((a) => a.end ?? 0)) - session.start) / 60000 : 0,
    compactions: session.compactions, agentCalls: session.agentCalls,
    compactionCount: [session, ...agents].reduce((n, s) => n + s.compactions.length, 0),
    compactedAt: median([session, ...agents].flatMap((s) => s.compactions.map((c) => c.before)).filter((x) => x > 0)),
    selfCut: selfCut([session, ...agents], -Infinity),
    left: median([session, ...agents].flatMap((s) => s.compactions.map((c) => c.after)).filter((x) => x > 0)),
    agentCallCount: calls.length, missing: Math.max(0, (named || (agents.length ? 0 : calls.length)) - agents.length),
    humanMessages: session.humanMessages?.length ?? 0, sittings: sittings(session.humanMessages ?? []),
    models: names.filter(Boolean), unpriced: names.includes(null),
    carried: carried(main),
  };
}
return { PRICES, modelName, replies, COLD, HANDOVER, heldAt, longFrom, hold, LIMITS, curve, historyPrice, carried, sittings, bare, analyse };
})();

modules['sample.mjs'] = (() => {
// sample.mjs: a made-up session, as the lines of a Claude Code log, for a visitor who has not opened a log of their own.
// Nobody ran it: the job, the file names and the numbers are invented. The page says so beside it.
// It compacts where Claude Code does with nothing changed: https://code.claude.com/docs/en/model-config, read 2026-12-22.
const STOCK = 367000;

const START = Date.parse('2026-01-12T09:02:00Z');

// The same numbers at each visit.
function dice(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

const STEPS = [
  ['Read', 'routes.ts', 9], ['Grep', 'rateLimit', 3], ['Read', 'server.log', 31], ['Read', 'limits.ts', 6], ['Edit', 'limits.ts', 1], ['Bash', 'Run the tests', 14],
  ['Read', 'store.ts', 8], ['Edit', 'store.ts', 1.5], ['Bash', 'Run the tests', 12], ['Read', 'README.md', 5], ['Edit', 'routes.ts', 2], ['Bash', 'Start the server', 7],
];

function log({ id, seed, from, replies, start, grow, model, compactAt = Infinity, compactTo = 0, pauses = {}, agents = {}, says = {} }) {
  const next = dice(seed), lines = [];
  let t = from, context = start, cached = 0;
  const at = () => new Date(t).toISOString();
  const side = id === 'main' ? {} : { isSidechain: true, agentId: id };
  const push = (o) => lines.push(JSON.stringify({ timestamp: at(), ...side, ...o }));
  for (let i = 0; i < replies; i++) {
    if (says[i]) { push({ type: 'user', origin: { kind: 'human' }, message: { role: 'user', content: says[i] } }); t += 4000; }
    if (pauses[i]) { t += pauses[i] * 60000; cached = Math.min(cached, start * 0.7); }
    if (context > compactAt) {
      push({ type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto', preTokens: context, postTokens: compactTo } });
      context = compactTo; cached = Math.round(start * 0.7); t += 20000;
    }
    const [name, target, size] = STEPS[Math.floor(next() * STEPS.length)];
    const output = Math.round(250 + next() * next() * 3800);
    const started = agents[i];
    const tool = started
      ? { type: 'tool_use', id: `t-${id}-${i}`, name: 'Agent', input: { subagent_type: started.type, description: started.description, prompt: 'made up' } }
      : { type: 'tool_use', id: `t-${id}-${i}`, name, input: /Read|Edit/.test(name) ? { file_path: `/made-up/${target}` } : { description: target } };
    push({ type: 'assistant', message: { id: `sample-${id}-${i}`, model, role: 'assistant', content: [tool],
      usage: { input_tokens: 2, cache_creation_input_tokens: context - cached - 2, cache_read_input_tokens: cached, output_tokens: output,
        cache_creation: { ephemeral_1h_input_tokens: context - cached - 2, ephemeral_5m_input_tokens: 0 } } } });
    if (started) push({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `t-${id}-${i}`, content: 'started' }] }, toolUseResult: { status: 'async_launched', agentId: started.id } });
    cached = context;
    context += output + Math.round((started ? 0.4 : size) * 1000 * grow * (0.35 + next()));
    t += 9000 + next() * 26000;
  }
  return lines;
}

function sampleLogs() {
  const minute = 60000;
  const agents = {
    64: { id: 'sample-a', type: 'Explore', description: 'Find where the limits are read' },
    96: { id: 'sample-b', type: 'general-purpose', description: 'Write the missing tests' },
    131: { id: 'sample-c', type: 'general-purpose', description: 'Review the change' },
  };
  return {
    name: 'A made-up session',
    main: log({ id: 'main', seed: 7, from: START, replies: 212, start: 26000, grow: 0.42, model: 'claude-opus-5-6', compactAt: STOCK, compactTo: 58000,
      pauses: { 88: 74, 150: 26 }, agents, says: { 0: 'made up', 41: 'made up', 88: 'made up', 150: 'made up', 189: 'made up' } }),
    agents: [
      log({ id: 'sample-a', seed: 21, from: START + 24 * minute, replies: 34, start: 19000, grow: 0.36, model: 'claude-sonnet-5-6' }),
      log({ id: 'sample-b', seed: 5, from: START + 114 * minute, replies: 58, start: 21000, grow: 0.3, model: 'claude-opus-5-6' }),
      log({ id: 'sample-c', seed: 90, from: START + 128 * minute, replies: 27, start: 20000, grow: 0.5, model: 'claude-opus-5-6' }),
    ],
  };
}
return { STOCK, sampleLogs };
})();

modules['receipt.mjs'] = (() => {
// receipt.mjs: the picture a visitor shares. It is drawn from receiptData(), which takes numbers out of a replay and
// no text of the log: the words are the ones in this file, and a model's name comes from the price list.
// The bars and what one reply sends come first; the receipt is the small print under them.
// A caller that draws more than one session gives its own words, each optional: facts, four rows [name, value] on the left;
// who, the line under the sum; note, the last small line, in the place of the word on the price.
// No figure of what shorter sessions would send stands on it: it goes about without what that figure leaves out.

const { bars, tokens, usd, minutes, percent, count } = modules['parts.mjs'];
const { historyPrice } = modules['replay-core.mjs'];

function receiptData(a, { madeUp = false } = {}) {
  const u = a.totals.usd;
  return {
    madeUp, missing: a.missing, models: a.models, unpriced: a.unpriced, replies: a.totals.calls, minutes: a.minutes, agents: a.agents.length + a.missing, compactions: a.compactionCount,
    sent: a.totals.sent, fresh: a.totals.fresh, read: a.totals.again - a.totals.cold, cold: a.totals.cold, output: a.totals.output,
    usd: { fresh: u.fresh, read: u.read, cold: u.cold, output: u.output }, cost: a.totals.cost,
    share: a.totals.sent ? a.totals.again / a.totals.sent : 0, top: a.totals.top, history: historyPrice(a),
    bars: a.main.map((r) => ({ context: r.context, fresh: r.fresh })),
  };
}

const COUNTER = '#e6eae3', INK = '#151916', SOFT = '#566058', RULE = '#8d978d', PAPER = '#fdfefb', HIST = '#1d2320', NEW = '#ec3f16', ON = '#ffffff';
const MONO = 'ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Roboto Mono", monospace';
const SIGN = '"DIN Condensed", Bahnschrift, "Roboto Condensed", "Arial Narrow", sans-serif';
const TEXT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// Draws the picture on a canvas of 1080 x 1440 and returns the strings on it, in order.
function drawReceipt(canvas, d) {
  const W = 1080, H = 1440, L = 64, R = W - 64;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d'), said = [];
  const text = (s, x, y, font, { fill = INK, align = 'left', max } = {}) => {
    g.font = font; g.fillStyle = fill; g.textAlign = align; g.textBaseline = 'alphabetic';
    if (max) g.fillText(s, x, y, max); else g.fillText(s, x, y);
    said.push(s);
  };
  const mono = (n, w = 400) => `${w} ${n}px ${MONO}`, sign = (n) => `700 ${n}px ${SIGN}`, plain = (n, w = 500) => `${w} ${n}px ${TEXT}`;
  const money = !(d.unpriced && d.cost === 0);
  if ('fontStretch' in g) g.fontStretch = 'condensed';
  g.fillStyle = COUNTER; g.fillRect(0, 0, W, H);

  text('Context is', L - 6, 152, sign(156), { max: R - L });
  text('the price.', L - 6, 290, sign(156), { max: R - L });
  text('Claude Code: one bar is one reply.', L, 376, plain(38, 600), { max: R - L });

  // The session: a bar per reply, over the whole width.
  const ground = 806, high = 420;
  bars(g, d.bars, { x: 0, y: ground - high, w: W, h: high, max: d.bars.reduce((m, r) => Math.max(m, r.context), 1), colours: { hist: HIST, new: NEW, off: SOFT }, dpr: 1 });

  // What one reply sends: the first that has a history, and the one with the longest context.
  const { first, longest } = d.history, half = 500;
  if (first && longest) {
    g.fillStyle = NEW; g.fillRect(half, ground, W - half, 190);
    text(tokens(first.context), L - 4, ground + 118, sign(128), { max: half - L - 20 });
    text(tokens(longest.context), half + 34, ground + 118, sign(128), { fill: ON, max: W - half - 98 });
    text('tokens sent in reply 2', L, ground + 162, plain(27), { max: half - L - 24 });
    text('tokens sent in one reply', half + 38, ground + 162, plain(27, 600), { fill: ON, max: R - half - 38 });
  }

  // The small print: a receipt, torn at its foot.
  const top = ground + 218, foot = H - 66, tooth = 18, x0 = L + 34, x1 = R - 34, mid = 520;
  g.save();
  g.shadowColor = 'rgba(21, 25, 22, .28)'; g.shadowBlur = 30; g.shadowOffsetY = 12;
  g.fillStyle = PAPER; g.beginPath(); g.moveTo(L, top); g.lineTo(R, top); g.lineTo(R, foot);
  for (let x = R, up = true; x > L; x -= tooth, up = !up) g.lineTo(Math.max(L, x - tooth), up ? foot - 14 : foot);
  g.closePath(); g.fill();
  g.restore();
  text(`${percent(d.share)} of the tokens sent were history, sent again.`, x0, top + 58, sign(46), { max: x1 - x0 });
  const many = d.models.length > 1 ? `${d.models[0]} and ${d.models.length - 1} more` : d.models[0];
  const rule = (y) => { g.strokeStyle = RULE; g.lineWidth = 2; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.setLineDash([]); };
  rule(top + 82);
  const step = 33, at = (i) => top + 118 + i * step;
  const row = (i, from, to, name, value) => { text(name, from, at(i), mono(22)); text(value, to, at(i), mono(22), { align: 'right' }); };
  const agents = !d.agents ? '0' : !d.missing ? count(d.agents) : `${count(d.agents)}, ${d.missing >= d.agents ? 'not' : count(d.agents - d.missing)} counted`;
  (d.facts ?? [['Replies', count(d.replies)], ['Time', minutes(d.minutes)], ['Agents', agents], ['Compactions', count(d.compactions)]]).forEach(([n, v], i) => row(i, x0, mid - 40, n, v));
  const kinds = [['New text', d.fresh, d.usd.fresh], ['History, from cache', d.read, d.usd.read], ['History, cache cold', d.cold, d.usd.cold], ['Written by the model', d.output, d.usd.output]];
  kinds.forEach(([n, t, u], i) => row(i, mid, x1, n, money ? usd(u) : tokens(t)));
  const sum = at(3) + 20;
  rule(sum);
  const lines = [d.who ?? (d.madeUp ? 'A made-up session: nobody ran it' : `One Claude Code session${many ? `, ${many}` : ''}`),
    d.note ?? (money ? 'API list price, not your bill' : '')].filter(Boolean);
  lines.forEach((s, i) => text(s, x0, sum + 36 + i * 30, mono(20), { fill: SOFT, max: mid - x0 + 60 }));
  text(money ? usd(d.cost) : `${tokens(d.sent + d.output)} tokens`, x1, sum + 62, sign(58), { align: 'right' });
  text('github.com/albert0703/affordable-agent-swarm', W / 2, H - 28, mono(24), { align: 'center', fill: SOFT, max: R - L });
  return said;
}
return { receiptData, drawReceipt };
})();

globalThis.Swarm = Object.assign({}, ...Object.values(modules));
})();
