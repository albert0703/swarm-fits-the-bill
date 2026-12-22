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
export const README_RIGHT = [[128, 0.91], [256, 0.66], [512, 0.43]];
export const FLAT = 300; // thousand tokens. Under it the logs hold the level of a session's faults and settle no rise; over it they hold no level
// How much more often a session errs at a context than under FLAT: the wrong answers of the README's table, read between its points on
// a log scale, and past its last point held there. A benchmark, so a guess for real work.
export function riseAt(context) {
  const wrong = (k) => {
    const i = k < README_RIGHT[1][0] ? 0 : 1, [a, x] = README_RIGHT[i], [b, y] = README_RIGHT[i + 1];
    return 1 - x - (y - x) * Math.log(k / a) / Math.log(b / a);
  };
  return context <= FLAT ? 0 : wrong(Math.min(context, README_RIGHT[2][0])) / wrong(FLAT) - 1;
}

// Counted in the logs of three jobs done with this skill (count-logs.mjs), and of the sessions their author typed in.
export const DATA = {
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
export const GUESS = {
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
export const MODEL_PRICE = { opus: 0.5735, fable: 1.8543, sonnet: 0.2755 };
export const HISTORY_PRICE = { opus: 0.1909, fable: 0.1811, sonnet: 0.0952 };
// The list price of a million tokens written to the cache (kept 5 minutes), and of a million tokens of output.
export const WRITE_PRICE = { opus: 5, fable: 10, sonnet: 2.5 };
export const OUTPUT_PRICE = { opus: 20, fable: 40, sonnet: 10 };

// How often a guess proved wrong, by what rests on the answer, and what a wrong one costs: `bad` of `of`, `size` million tokens done again,
// `late` minutes until it was found, `built`: other work was built on it in the meantime, so those minutes are lost with it, `human`: the human
// corrects it by an interruption.
export const QUESTIONS = [
  { id: 'detail', kind: 'A', label: 'A detail that one piece rests on', bad: DATA.SAMPLE.WRONG, of: DATA.SAMPLE.DETAILS,
    size: DATA.REDONE.A / (DATA.SAMPLE.WRONG / DATA.SAMPLE.AGENTS * DATA.PIECES), late: 17.5, built: false, human: false },
  { id: 'choice', kind: 'C', label: 'A choice that pieces share', bad: DATA.EVENTS.C, of: Math.round(DATA.SAMPLE.CHOICES / DATA.SAMPLE.AGENTS * DATA.PIECES),
    size: DATA.REDONE.C / DATA.EVENTS.C, late: 54.5, built: true, human: false },
  { id: 'direction', kind: 'D', label: 'The direction of the job or step', bad: 9, of: 33, size: DATA.REDONE.D / DATA.LATE_D, late: 137.4, built: true, human: true },
];

const own = 1 - DATA.STARTS - DATA.REPEATS - DATA.PROMPTS - DATA.PLANS; // the share of the jobs' content that is the work's own
export const AGAIN = (DATA.STARTS + DATA.REPEATS + DATA.PROMPTS) / own;  // content that dividing adds, per token of the work's own
export const PLAN = DATA.PLANS / own;                                    // content that plan files add
export const RUN = DATA.JOB_TOKENS / DATA.CONTENT;                       // tokens run per token of content
export const WORK_TOKENS = DATA.JOB_TOKENS - DATA.REVIEWS_N * DATA.REVIEW_TOKENS; // tokens run less the reviews: the work, redone work with it
export const REVIEW_SIZE = DATA.REVIEW_TOKENS / (WORK_TOKENS / DATA.PIECES); // a review, per token of a piece with its share of the main session
export const WORTH = DATA.JOB_TOKENS / DATA.AGENTS;                      // tokens run per agent session, its share of the main session with it

// The four setups, a value per factor. The skill's are counted; "No skill" is a person working in sessions of their own,
// one after another, with the values of such sessions where the logs hold them; the rest are guesses.
export const FACTORS = [
  'reviews', 'reviewSize', 'text', 'again', 'plan', 'context', 'full', 'compactions', 'drift', 'atOnce', 'sonnet',
  'A', 'B', 'C', 'D', 'errs', 'interactions', 'steering', 'questions', 'perSitting',
];
export const SETUP_IDS = ['noskill', 'light', 'heavy', 'skill'];
export const SETUP_NAMES = { noskill: 'No skill', light: 'Light skill', heavy: 'Heavy skill', skill: 'This skill' };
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
export const PLAIN_FULL = 367;
export const PLAIN_SIZES = Object.keys(DATA.OWN.AT).map(Number);
export const plainAt = (full) => ({
  context: DATA.OWN.AT[full].CONTEXT, full, compactions: DATA.OWN.AT[full].COMPACTIONS / DATA.OWN.CONTENT,
  interactions: 2 * WORTH / (DATA.OWN.AT[full].TOKENS / DATA.OWN.SESSIONS), errs: 1 + GUESS.RISE * DATA.OWN.AT[full].RISE,
});
export const SETUPS = {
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

export const QUESTION_COUNT = QUESTIONS.reduce((n, q) => n + q.of, 0);

// ---------------------------------------------------------------------------
// The formula
// ---------------------------------------------------------------------------

export const A_MIN = DATA.FOCUS / DATA.INTERACTIONS;        // minutes an answer takes the human
export const REDO_SIZE = {                                  // million tokens of one redo
  A: DATA.REDONE.A / DATA.EVENTS.A, B: DATA.REDONE.B / DATA.EVENTS.B,
  C: DATA.REDONE.C / DATA.EVENTS.C, D: DATA.REDONE.D / DATA.LATE_D,
  EARLY_D: DATA.REDONE.EARLY_D / (DATA.EVENTS.D - DATA.LATE_D),
};

const mixOf = (price, sonnet) => GUESS.SHARE.fable * price.fable + sonnet * price.sonnet + (1 - GUESS.SHARE.fable - sonnet) * price.opus;
export function modelPrice() { return mixOf(MODEL_PRICE, GUESS.SHARE.sonnet); }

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
export function priceOf(s) { return modelPrice() * usdOf(s) / usdOf(SETUPS.skill); }

// The share of the work that is done again: per kind its events and their size, and what compactions lose. A session's own faults (A and C)
// come `errs` times as often. A wrong reading of the human that is not found late is found early, before agents build on it.
export function redoRate(W, s) {
  let rate = 0;
  for (const kind of ['A', 'B', 'C', 'D']) rate += s[kind] * (kind === 'A' || kind === 'C' ? s.errs : 1) / WORK_TOKENS * Math.min(REDO_SIZE[kind], W);
  rate += Math.max(0, DATA.EVENTS.D - s.D) / WORK_TOKENS * Math.min(REDO_SIZE.EARLY_D, W);
  return rate + s.compactions / (RUN * s.context / DATA.CONTEXT) * Math.min(s.drift, W);
}

// The share of the work that is wrong in the result: the faults nobody found. Made: what reviewers find when each piece has a review.
// Found: A and C. The rest is left in. A fault found is redone, and stands in redoRate; no fault is in both.
export function wrongRate(W, s) {
  return Math.max(0, found(1) - s.A - s.C) * s.errs / WORK_TOKENS * Math.min(REDO_SIZE.A, W);
}

const NO_END = 0.99; // a share done again from which a job is said to have no end: it would run a hundred times its first pass

// W: million tokens of work, as this skill runs it the first time, without its reviews. setups: the four setups after --set.
// Returns million tokens, minutes and USD.
export function evaluate(W, pay, price, setups, SWITCH) {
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

export function hourOf(pay, price) {
  const tokens = pay / price;
  return { tokens, sessions: tokens / DATA.SESSION };
}

// What a token of redone work comes to here, in tokens: its reviews and the redo of the redo with it.
export const REDONE = (1 + SETUPS.skill.reviews * REVIEW_SIZE) / (1 - redoRate(DATA.JOB_TOKENS, SETUPS.skill));

export function questionsOf(pay, price, SWITCH, rows = QUESTIONS) {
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

export function resultOf(W, pay, price, setups, sw) {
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
export function setupsWith(sets = {}, full = PLAIN_FULL) {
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
export function compute({ pay = 40, size = 1000, price = modelPrice(), switch: sw = GUESS.SWITCH, sets = {}, full = PLAIN_FULL } = {}) {
  return resultOf(size, pay, price, setupsWith(sets, full), sw);
}

// A job with 5M tokens of content of its own, run the first time: 5M x (1 + AGAIN + PLAN) x RUN, rounded. That is 20 pieces of 10M.
export const JOB_CONTENT = 5;
export const DESIGN_SIZE = 200;

// A review is a session of its own, so it stands under the designs it needs (README: reviews are a part of what splitting adds; a subagent
// that checks the reading of you belongs to the direction check). With one of them out there is no such review, and what it found stays in the
// result. `share`: of the reviews' tokens; `found`: of the faults they found, and with them of the ones that no work was built on.
const total = (key) => Object.values(DATA.CHECKED).reduce((n, c) => n + c[key], 0);
export const CHECKS = [['work', ['division']], ['fit', ['division', 'planFiles']], ['plan', ['planFiles']], ['reading', ['direction']]]
  .map(([id, needs]) => ({ id, needs, share: DATA.CHECKED[id].TOKENS / total('TOKENS'), found: DATA.CHECKED[id].A / total('A'), foundC: DATA.CHECKED[id].C / total('C') }));
export const CHECK_FACTORS = { reviews: 'share', A: 'found', C: 'found' };
const checksOn = (ids, key) => CHECKS.reduce((n, c) => n + (c.needs.every((id) => ids.includes(id)) ? c[key] : 0), 0);

// The five designs. A design moves its factors from the "No skill" value to the "This skill" value, and no two designs move the same one:
// the five together, with the reviews of CHECKS, are the column "This skill". `moves`: the factors; `changes`: the values they get; `why`: a line of logic per result.
const design = (id, number, name, moves, why) => ({
  id, number, name, moves, changes: Object.fromEntries(moves.map((f) => [f, SETUPS.skill[f]])),
  why: Object.entries(why).map(([factor, text]) => ({ factor, text })),
});
export const DESIGNS = [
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
export const LINKS = [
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
export function computeDesigns({ on = [], size = DESIGN_SIZE, pay = 40, price = modelPrice(), switch: sw = GUESS.SWITCH, sets = {}, full = PLAIN_FULL } = {}) {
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
