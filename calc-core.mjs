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
export const GUESS = {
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

// The share of what the human asked for that a session still has when it does the work on it, as a mean over a job in which the session that holds it
// compacts k times. In the chat each compaction keeps KEEP of what the one before left. The plan files hold the same share after each compaction.
// A job with no end compacts without end, and its chat holds nothing.
export function askedRate(k, files) {
  const full = Math.floor(k), left = GUESS.KEEP ** full;
  const chat = k < 1 ? 1 : k === Infinity ? 0 : ((1 - left) / (1 - GUESS.KEEP) + (k - full) * left) / k;
  const inFiles = files ? DATA.ASKED.IN_FILES / DATA.ASKED.POINTS : 0;
  return inFiles + (1 - inFiles) * chat;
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

// The five designs of the README, in its order. `figure` is the result line under a design there, without its bold marks.
export const DESIGNS = [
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
export const RFIG = {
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

export const R_JOBS = Object.fromEntries(JOBS.map((j) => [j, { work: WORK[j] / 1e6, there: THERE[j] }]));
export const RANGE = [0.2, 50];            // million tokens of work: the smallest and the largest run kept in ONE_SESSION
export const ONE_SESSION_SIZES = ONE_SESSION.map((r) => r[0] / 1e6);
export const DESIGN_IDS = DESIGNS.map((design) => design.id);   // designs 1 to 5
// The readings the figures take, one named value each; `picks` turns one for a call. The comment gives the other values.
export const PICKS = {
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

export const keyOf = (designs = {}) => DESIGN_IDS.map((id) => (designs[id] !== false ? '1' : '0')).join('');
export const designsOf = (key) => Object.fromEntries(DESIGN_IDS.map((id, i) => [id, key[i] === '1']));
const dOf = (key) => Object.fromEntries([1, 2, 3, 4, 5].map((k) => [k, key[k - 1] === '1']));

// ---- the rule of the human's check-ins (shared.mjs:116-135) ----
const Q = GUESS.KEEP, SITTING_GAP = 20, HELD_WAIT = 60.5;
const meanLost = (qq, c) => (c <= 0 || qq >= 1 ? 0 : 1 - (1 - qq ** c) / (c * Math.log(1 / qq)));
const REDONE_LOGS = 0.00042, C_LOGS = 47 / 6;
export const F_PLAN = 1 - REDONE_LOGS / meanLost(Q, C_LOGS);   // f with plan files, by the effect (checkin.mjs:74)
// The human's check-ins count on the minutes the sessions work: `waits`, the clock's minutes in a wait for the human, are left out of the count.
// The waits stand once in the clock after the rule (shared.mjs:131-133, the fifth pass): no session works in a wait, so no work done again lies in one.
export function rule({ usd, clock, n, f = 0, I, returns, G, own = 0, link = 1, bill = 'larger', waits = 0 }) {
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
export const cell = (at, src, kind = 'guess', fixed = false) => ({ at, src, kind, fixed });
const atJob = (c, j) => c.at[JOBS.indexOf(j)];
// The cells of the two skills' columns are columns.md's figures at R's four jobs; a cell's `src` is the line of columns.md it is taken from.
const everyJob = (x) => [x, x, x, x];
const PASS_PIECES = [8, 30, 30, 72];   // finished tasks of the heavy column, over the passes: a review session each (columns.md:147)
const WAVE = [6, 9.7, 9.7, 11.5];      // pieces' sessions at one time, as this skill's waves (columns.md:147)
// The four columns. `base`: the state of the ledger a column starts from, 5 digits; null: the state the five switches give.
// `out`: terms of the human's minutes outside the check-ins taken out, by the names of the ledger's `hisBy`. `add`: cells added to the state's sums.
// `set`: cells in place of the state's sums or of the values the rule takes. Under a name of `add` or `set`: a cell, or a list of cells whose
// values add. `claims`: what `refuse` reads. `values: null`: the column waits (`open`).
export const COLUMNS = {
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
export function unsourced(col) {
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
export function refuse(col, W) {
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
export function bill(args = {}) {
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
export function bills(args = {}) {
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
export function termOf(args = {}) {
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
export const START_TOKENS = 37292;             // ledger-1.md:40
export const AFTER_COMPACTION_TOKENS = 27904;  // ledger-1.md:44
export function contentOf(args = {}) {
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
export function workOf(content, setup = 'skill', there = true, picks) {
  if (!(Number.isFinite(content) && content > 0)) throw new RangeError('content: million tokens, a number over 0');
  if (setup !== 'skill' && setup !== 'noskill') throw new RangeError('setup: skill or noskill');
  if (typeof there !== 'boolean') throw new TypeError('there: true or false');
  const col = COLUMNS[setup], d = dOf(col.base ?? '11111'), o = optionsOf(picksOf(picks));
  const share = (M) => sumsOf(col, Math.round(Math.min(RANGE[1], Math.max(RANGE[0], M)) * 1e6), there, d, o).L.redo;
  let lo = content / (1 + Math.max(share(RANGE[0]), share(RANGE[1]), share(1), share(5), share(16))), hi = content;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (mid * (1 + share(mid)) < content) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
