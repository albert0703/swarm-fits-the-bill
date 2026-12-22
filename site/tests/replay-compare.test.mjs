// compare(): the replay's arithmetic. It sets a session as it ran beside the same work on the other side of the
// five designs: the log's own figures are the level of the side it ran on, the calculation's two rows give how the
// other side stands to it, and a log that ran without the skill is first held at 250k. USD, minutes, millions of
// tokens. The logs and rows are the proposal's mock cases (values.js, its `accuracy` here `rightAtCheckin`); the
// figures of the printed cases are those of its run-frames.txt, to two places. B1, B2, ... number the behaviours.
import test from 'node:test';
import assert from 'node:assert/strict';
// A namespace import: a module with no compare() then fails each test by name, not the file as a whole.
import * as core from '../src/replay-core.mjs';

const PAY = 40;
const SIDE = ['tokensUsd', 'sent', 'time', 'humanLoad', 'bill'];
const SIDES = ['ran', 'other', 'without', 'withThem'];

/** A row of the calculation's function at PAY, with the figures the function itself would give for humanUsd and bill. */
function row(tokensUsd, time, humanLoad, rightAtCheckin, extra = {}) {
  const humanUsd = humanLoad / 60 * PAY;
  return { tokensUsd, humanUsd, bill: tokensUsd + humanUsd, time, humanLoad, rightAtCheckin, state: 'ok', mark: null, why: null, lineBetween: null, tokens: null, ...extra };
}
/** A row with no figure. */
const noRow = (state) => ({ tokensUsd: null, humanUsd: null, bill: null, time: null, humanLoad: null, rightAtCheckin: null, state, mark: state === 'outside' ? 'outside' : null, why: 'no figure at this job', lineBetween: null, tokens: null });

const BELOW = { mark: 'below' }, ABOVE = { mark: 'above' };
/** The inputs of one call each, made anew per use so that a test may change one. */
const CASES = {
  end: () => ({
    ranWith: 'skill', pay: PAY, unpriced: false,
    log: { cost: 834.73, minutes: 426.6, sent: 811.641 }, held: { cost: 827.60, sent: 759.332 },
    ran: row(1961.81, 3600, 255, 0.9992, ABOVE), other: row(2628.32, 19338, 8482, 0.3685, ABOVE),
  }),
  noskill: () => ({
    ranWith: 'noskill', pay: PAY, unpriced: false,
    log: { cost: 10.76, minutes: 57.6, sent: 14.823 }, held: { cost: 11.08, sent: 13.246 },
    ran: row(23.75, 156, 74, null, BELOW), other: row(18.65, 90, 63, null, BELOW),
  }),
  short: () => ({
    ranWith: 'noskill', pay: PAY, unpriced: false,
    log: { cost: 7.24, minutes: 26.0, sent: 5.985 }, held: { cost: 7.12, sent: 5.285 },
    ran: row(18.16, 120, 58, null, BELOW), other: row(14.85, 72, 50, null, BELOW),
  }),
  // `minutes` is the session's clock without its pauses: 44.4 of 228.1.
  loss: () => ({
    ranWith: 'skill', pay: PAY, unpriced: false,
    log: { cost: 12.92, minutes: 44.4, sent: 29.038 }, held: { cost: 12.92, sent: 29.038 },
    ran: row(100, 100, 40, 0.9, BELOW), other: row(70, 90, 30, 0.8, BELOW),
  }),
  zero: () => ({
    ranWith: 'noskill', pay: PAY, unpriced: false,
    log: { cost: 18.57, minutes: 69.6, sent: 26.865 }, held: { cost: 18.57, sent: 26.865 },
    ran: row(40, 240, 110, 0.9), other: row(40, 240, 110, 0.9),
  }),
  unpriced: () => ({
    ranWith: 'noskill', pay: PAY, unpriced: true,
    log: { cost: 0, minutes: 143.8, sent: 47.144 }, held: null,
    ran: row(35.14, 222, 105, null, BELOW), other: row(25.56, 126, 87, null, BELOW),
  }),
  // The case of run-frames.txt:30-34, which values.js does not hold. The rows' minutes of his (265.40, 158.33) are
  // the review's printed rows and the ran row's clock (538.5) is run-frames.txt:35; the other row's clock and the
  // two rows' dollars are set here to print the case's 29.90 minutes and 18.97 USD.
  session: () => ({
    ranWith: 'noskill', pay: PAY, unpriced: false,
    log: { cost: 32.22, minutes: 83.9, sent: 43.50 }, held: { cost: 32.22, sent: 43.50 },
    ran: row(100, 538.5, 265.4, null), other: row(58.8625, 191.9, 158.33, null),
  }),
  // The same session with more minutes of his than its row's clock, and no held log.
  cut: () => ({ ...CASES.session(), held: null, ran: row(100, 538.5, 700, null) }),
  // noskill with rows that carry a count of tokens.
  counted: () => {
    const c = CASES.noskill();
    c.ran.tokens = 40;
    c.other.tokens = 30;
    return c;
  },
  above: () => ({ ...CASES.end(), ran: noRow('outside'), other: noRow('outside') }),
  tiny: () => ({
    ranWith: 'noskill', pay: PAY, unpriced: false,
    log: { cost: 1.12, minutes: 9.4, sent: 0.612 }, held: { cost: 1.12, sent: 0.612 },
    ran: noRow('outside'), other: noRow('outside'),
  }),
};

const run = (args) => core.compare(args);
const changed = (name, change) => {
  const c = CASES[name]();
  change(c);
  return c;
};

/** Equal up to the rounding of the arithmetic. */
function close(got, want, what) {
  assert.ok(typeof got === 'number' && Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want)), `${what}: got ${got}, want ${want}`);
}
/** `got` prints as `want`, a figure printed to two places; null: no figure. */
function printed(got, want, what) {
  if (want === null) assert.equal(got, null, `${what}: got ${got}, want no figure`);
  else assert.ok(typeof got === 'number' && Math.abs(got - want) <= 0.005 + 1e-9, `${what}: got ${got}, want ${want}`);
}
/** The paths of the numbers in `v` that `pick` takes. */
function numbers(v, pick, path = '') {
  if (typeof v === 'number') return pick(v) ? [path] : [];
  if (v === null || typeof v !== 'object') return [];
  return Object.entries(v).flatMap(([k, x]) => numbers(x, pick, path ? `${path}.${k}` : k));
}
const noFigure = (got, what) => assert.ok(got === null || got === undefined, `${what}: got ${got}, want no figure`);

// The printed cases. Per side: tokensUsd, sent, time, humanLoad, bill. saved: bill, tokensUsd, time, then his
// minutes of `without` less those of `withThem`. limit: usd, sent, inSum, or null. Then saved.designsUsd.
const PRINTED = [
  ['end', '2-5', [1118.32, null, 2291.55, 1005.12, 1788.40], [834.73, 811.64, 426.60, 30.22, 854.88], [933.53, 283.59, 1864.95, 974.90], [7.13, 52.31, false], 283.59],
  ['noskill', '8-11', [10.76, 14.82, 57.60, 27.32, 28.98], [8.70, null, 33.23, 23.26, 24.21], [4.77, 2.06, 24.37, 4.06], [-0.32, 1.58, true], 2.38],
  ['short', '12-15', [7.24, 5.99, 26.00, 12.57, 15.62], [5.82, null, 15.60, 10.83, 13.04], [2.57, 1.42, 10.40, 1.73], [0.12, 0.70, true], 1.30],
  ['loss', '18-21', [9.04, null, 39.96, 13.32, 17.92], [12.92, 29.04, 44.40, 17.76, 24.76], [-6.84, -3.88, -4.44, -4.44], [0, 0, false], -3.88],
  ['zero', '22-25', [18.57, 26.86, 69.60, 31.90, 39.84], [18.57, null, 69.60, 31.90, 39.84], [0, 0, 0, 0], [0, 0, true], 0],
  ['unpriced', '26-29', [null, 47.14, 143.80, 68.01, null], [null, null, 81.62, 56.35, null], [null, null, 62.18, 11.66], null, null],
  ['session', '31-34', [32.22, 43.50, 83.90, 41.35, 59.79], [18.97, null, 29.90, 24.67, 35.41], [24.38, 13.25, 54.00, 16.68], [0, 0, true], 13.25],
  ['cut', '35-39', [32.22, 43.50, 83.90, 83.90, 88.15], [18.97, null, 29.90, 24.67, 35.41], [52.74, 13.25, 54.00, 59.23], null, 13.25],
  ['counted', '40-44', [10.76, 14.82, 57.60, 27.32, 28.98], [8.70, 9.93, 33.23, 23.26, 24.21], [4.77, 2.06, 24.37, 4.06], [-0.32, 1.58, true], 2.38],
];

for (const [name, lines, without, withThem, saved, limit, designs] of PRINTED) {
  test(`B26 the printed case ${name} (run-frames.txt:${lines})`, () => {
    const r = run(CASES[name]());
    SIDE.forEach((k, i) => {
      printed(r.without[k], without[i], `without.${k}`);
      printed(r.withThem[k], withThem[i], `withThem.${k}`);
    });
    ['bill', 'tokensUsd', 'time'].forEach((k, i) => printed(r.saved[k], saved[i], `saved.${k}`));
    printed(r.without.humanLoad - r.withThem.humanLoad, saved[3], 'his minutes saved');
    printed(r.saved.designsUsd, designs, 'saved.designsUsd');
    if (limit === null) assert.equal(r.limit, null, 'limit');
    else {
      printed(r.limit.usd, limit[0], 'limit.usd');
      printed(r.limit.sent, limit[1], 'limit.sent');
      assert.equal(r.limit.inSum, limit[2], 'limit.inSum');
    }
  });
}

for (const [name, lines, ran, limit] of [
  ['above', '6-7', [834.73, 811.64, 426.60], [7.13, 52.31]],
  ['tiny', '16-17', [1.12, 0.61, 9.40], [0, 0]],
]) {
  test(`B23 rows outside the function's jobs, ${name}: the log's own and hold's count stand (run-frames.txt:${lines})`, () => {
    const r = run(CASES[name]());
    assert.equal(r.state, 'outside');
    ['tokensUsd', 'sent', 'time'].forEach((k, i) => printed(r.ran[k], ran[i], `ran.${k}`));
    noFigure(r.ran.humanLoad, 'ran.humanLoad');
    noFigure(r.ran.bill, 'ran.bill');
    printed(r.limit.usd, limit[0], 'limit.usd');
    printed(r.limit.sent, limit[1], 'limit.sent');
    assert.deepEqual(numbers(r.saved, () => true), [], 'saved holds a figure');
  });
}

test("B1 as it ran is the log's own tokens, count and clock, not the ran row's", () => {
  for (const [name, side] of [['noskill', 'without'], ['end', 'withThem']]) {
    const c = CASES[name](), r = run(c);
    close(r[side].tokensUsd, c.log.cost, `${name} ${side}.tokensUsd`);
    close(r[side].sent, c.log.sent, `${name} ${side}.sent`);
    close(r[side].time, c.log.minutes, `${name} ${side}.time`);
  }
});

test("B1 the other side is the log moved by the two rows' ratio, never the function's own figure beside the log's bill", () => {
  const r = run(CASES.end());
  const usd = 834.73 * 2628.32 / 1961.81, his = 8482 * 426.6 / 3600, ranBill = 834.73 + 255 * 426.6 / 3600 * PAY / 60;
  close(r.without.tokensUsd, usd, 'without.tokensUsd');
  close(r.without.bill, usd + his * PAY / 60, 'without.bill');
  close(r.saved.bill, usd + his * PAY / 60 - ranBill, 'saved.bill');
});

test("B2 his minutes of both sides are the rows' by the log's clock over the ran row's clock", () => {
  const skill = run(CASES.end()), none = run(CASES.noskill());
  close(skill.without.humanLoad, 8482 * 426.6 / 3600, 'skill log, without');
  close(skill.withThem.humanLoad, 255 * 426.6 / 3600, 'skill log, withThem');
  close(none.without.humanLoad, 74 * 57.6 / 156, 'other log, without');
  close(none.withThem.humanLoad, 63 * 57.6 / 156, 'other log, withThem');
});

test("B3 the other side's clock is the log's clock times other.time over ran.time", () => {
  close(run(CASES.end()).without.time, 426.6 * 19338 / 3600, 'skill log');
  close(run(CASES.noskill()).withThem.time, 57.6 * 90 / 156, 'other log');
});

test('B4 each bill is its tokens and his minutes at the pay, on a side and in saved', () => {
  for (const name of ['end', 'noskill', 'loss']) {
    const r = run(CASES[name]());
    for (const s of SIDES) close(r[s].bill, r[s].tokensUsd + r[s].humanLoad * PAY / 60, `${name} ${s}.bill`);
    close(r.saved.bill, r.without.bill - r.withThem.bill, `${name} saved.bill`);
  }
});

test('B5 without and withThem are the sides by what they hold; ran and other are the sides by the session', () => {
  for (const [name, ranSide, otherSide] of [['end', 'withThem', 'without'], ['noskill', 'without', 'withThem']]) {
    const r = run(CASES[name]());
    for (const k of [...SIDE, 'rightAtCheckin']) {
      assert.equal(r.ran[k], r[ranSide][k], `${name} ran.${k} against ${ranSide}`);
      assert.equal(r.other[k], r[otherSide][k], `${name} other.${k} against ${otherSide}`);
    }
    assert.notEqual(r.ran.time, r.other.time, `${name}: the two sides differ`);
  }
});

test('B6 saved is without less withThem, field by field', () => {
  for (const name of ['end', 'noskill', 'short', 'loss', 'cut']) {
    const r = run(CASES[name]());
    for (const k of ['bill', 'tokensUsd', 'time']) assert.equal(typeof r.saved[k], 'number', `${name} saved.${k}`);
    for (const k of Object.keys(r.saved)) {
      if (typeof r.without[k] !== 'number' || typeof r.withThem[k] !== 'number') continue;
      close(r.saved[k], r.without[k] - r.withThem[k], `${name} saved.${k}`);
    }
  }
});

test("B7 a log that ran without the skill is held at 250k first: the limit's part is in the sum", () => {
  const r = run(CASES.noskill()), withUsd = 11.08 * 18.65 / 23.75;
  close(r.withThem.tokensUsd, withUsd, 'withThem.tokensUsd');
  close(r.saved.tokensUsd, 10.76 - withUsd, 'saved.tokensUsd');
  close(r.withThem.bill, withUsd + 63 * 57.6 / 156 * PAY / 60, 'withThem.bill');
});

test("B8 a log that ran with the skill: the limit's part is not in the sum", () => {
  const r = run(CASES.end()), usd = 834.73 * 2628.32 / 1961.81;
  close(r.without.tokensUsd, usd, 'without.tokensUsd');
  close(r.withThem.tokensUsd, 834.73, 'withThem.tokensUsd');
  close(r.saved.tokensUsd, usd - 834.73, 'saved.tokensUsd');
});

test("B9 limit is the log less the held log, and inSum says which side the log ran on", () => {
  const none = run(CASES.noskill()).limit, skill = run(CASES.end()).limit;
  close(none.usd, 10.76 - 11.08, 'noskill usd');
  close(none.sent, 14.823 - 13.246, 'noskill sent');
  assert.equal(none.inSum, true);
  close(skill.usd, 834.73 - 827.60, 'skill usd');
  close(skill.sent, 811.641 - 759.332, 'skill sent');
  assert.equal(skill.inSum, false);
  // A log that hold leaves as it is: 0, and inSum still by the side.
  assert.equal(run(CASES.zero()).limit.inSum, true);
  assert.equal(run(CASES.loss()).limit.inSum, false);
});

test("B10 B11 the saving on tokens is the limit's part plus the designs' part where the limit is in the sum, else the designs' alone", () => {
  for (const name of ['noskill', 'short', 'session', 'zero']) {
    const c = CASES[name](), r = run(c);
    close(r.saved.tokensUsd, r.limit.usd + r.saved.designsUsd, `${name}: limit and designs`);
    close(r.saved.designsUsd, c.held.cost - r.withThem.tokensUsd, `${name}: the designs' part, on the held log`);
  }
  for (const name of ['end', 'loss']) {
    const r = run(CASES[name]());
    close(r.saved.designsUsd, r.saved.tokensUsd, `${name}: the designs alone`);
  }
});

test('B12 a saving under 0 comes out under 0, in saved and in the limit', () => {
  const r = run(CASES.loss());
  close(r.saved.tokensUsd, 12.92 * 70 / 100 - 12.92, 'saved.tokensUsd');
  close(r.saved.time, 44.4 * 90 / 100 - 44.4, 'saved.time');
  close(r.saved.designsUsd, 12.92 * 70 / 100 - 12.92, 'saved.designsUsd');
  close(r.saved.bill, (12.92 * 70 / 100 + 30 * 0.444 * PAY / 60) - (12.92 + 40 * 0.444 * PAY / 60), 'saved.bill');
  close(run(CASES.noskill()).limit.usd, -0.32, 'limit.usd');
});

test('B13 a saving of 0 is the number 0, not a missing figure', () => {
  const r = run(CASES.zero());
  for (const k of ['bill', 'tokensUsd', 'time', 'designsUsd']) close(r.saved[k], 0, `saved.${k}`);
  close(r.limit.usd, 0, 'limit.usd');
  close(r.limit.sent, 0, 'limit.sent');
  assert.equal(r.state, 'ok');
});

test("B14 his minutes as it ran stop at the log's clock, and the bill takes them so: ran without the skill", () => {
  const r = run(CASES.cut());
  close(r.without.humanLoad, 83.9, 'without.humanLoad');
  close(r.without.bill, 32.22 + 83.9 * PAY / 60, 'without.bill');
  close(r.saved.bill, r.without.bill - r.withThem.bill, 'saved.bill');
  close(r.withThem.humanLoad, 158.33 * 83.9 / 538.5, 'the other side, as it stood');
});

test("B14 his minutes as it ran stop at the log's clock, and the bill takes them so: ran with the skill", () => {
  const r = run(changed('loss', (c) => { c.ran = row(100, 100, 200, 0.9); })); // 88.8 minutes on a clock of 44.4
  close(r.withThem.humanLoad, 44.4, 'withThem.humanLoad');
  close(r.withThem.bill, 12.92 + 44.4 * PAY / 60, 'withThem.bill');
  close(r.without.humanLoad, 30 * 44.4 / 100, 'the other side, as it stood');
});

test("B15 the stop at the log's clock is for the side it ran on: the other side's minutes pass the clock", () => {
  close(run(CASES.end()).without.humanLoad, 8482 * 426.6 / 3600, 'skill log: 1005 minutes on a clock of 426.6');
  const r = run(changed('session', (c) => { c.other = row(58.8625, 191.9, 700, null); }));
  close(r.withThem.humanLoad, 700 * 83.9 / 538.5, 'other log: 109 minutes on a clock of 83.9');
});

test("B16 the share right is each row's own, named rightAtCheckin, on the side that row is for", () => {
  const none = run(changed('noskill', (c) => { c.ran.rightAtCheckin = 0.61; c.other.rightAtCheckin = 0.87; }));
  assert.deepEqual([none.without.rightAtCheckin, none.withThem.rightAtCheckin], [0.61, 0.87]);
  assert.deepEqual([none.ran.rightAtCheckin, none.other.rightAtCheckin], [0.61, 0.87]);
  const skill = run(CASES.end());
  assert.deepEqual([skill.without.rightAtCheckin, skill.withThem.rightAtCheckin], [0.3685, 0.9992]);
  assert.deepEqual([skill.ran.rightAtCheckin, skill.other.rightAtCheckin], [0.9992, 0.3685]);
  for (const s of SIDES) assert.ok(!('accuracy' in skill[s]), `${s} carries accuracy`);
});

test("B17 pay moves each side's bill by its own minutes, and moves no other figure", () => {
  // The bill, and the money of his minutes where a side holds it beside the bill, are what pay may move.
  const unbilled = (r) => {
    const out = structuredClone(r);
    for (const s of [...SIDES, 'saved']) {
      delete out[s].bill;
      delete out[s].humanUsd;
    }
    return out;
  };
  for (const name of ['end', 'noskill', 'cut']) {
    const low = run({ ...CASES[name](), pay: 10 }), high = run({ ...CASES[name](), pay: 200 });
    for (const s of SIDES) close(high[s].bill - low[s].bill, low[s].humanLoad * 190 / 60, `${name} ${s}.bill`);
    close(low.without.bill, low.without.tokensUsd + low.without.humanLoad * 10 / 60, `${name}: at pay 10`);
    close(high.saved.bill - low.saved.bill, (low.without.humanLoad - low.withThem.humanLoad) * 190 / 60, `${name} saved.bill`);
    assert.deepEqual(unbilled(high), unbilled(low), `${name}: a figure beside the bill moved`);
  }
});

test('B18 the side worked out from the rows has no count of tokens where the rows carry none', () => {
  assert.equal(run(CASES.noskill()).withThem.sent, null);
  assert.equal(run(CASES.zero()).withThem.sent, null);
  assert.equal(run(CASES.end()).without.sent, null);
  assert.equal(run(CASES.loss()).without.sent, null);
});

test("B19 rows that carry tokens: the other side's count is their ratio on the held log, or on the log that ran with the skill", () => {
  const none = run(CASES.counted());
  close(none.withThem.sent, 13.246 * 30 / 40, 'ran without: withThem.sent');
  close(none.without.sent, 14.823, 'ran without: without.sent');
  const skill = run(changed('end', (c) => { c.ran.tokens = 30; c.other.tokens = 40; }));
  close(skill.without.sent, 811.641 * 40 / 30, 'ran with: without.sent');
  close(skill.withThem.sent, 811.641, 'ran with: withThem.sent');
});

test("B19 a count on one of the two rows alone gives the other side no count", () => {
  assert.equal(run(changed('noskill', (c) => { c.other.tokens = 30; })).withThem.sent, null, 'on the other row');
  assert.equal(run(changed('noskill', (c) => { c.ran.tokens = 40; })).withThem.sent, null, 'on the ran row');
});

// One field of one row is null. The side the log ran on is `without` here.
const NULLS = [
  ['other', 'rightAtCheckin', ['withThem.rightAtCheckin']],
  ['ran', 'rightAtCheckin', ['without.rightAtCheckin']],
  ['other', 'humanLoad', ['withThem.humanLoad', 'withThem.bill', 'saved.bill']],
  ['ran', 'humanLoad', ['without.humanLoad', 'without.bill', 'saved.bill']],
  ['other', 'time', ['withThem.time', 'saved.time']],
  ['ran', 'time', ['withThem.time', 'saved.time', 'without.humanLoad', 'withThem.humanLoad', 'without.bill', 'withThem.bill', 'saved.bill']],
  ['other', 'tokensUsd', ['withThem.tokensUsd', 'withThem.bill', 'saved.tokensUsd', 'saved.bill', 'saved.designsUsd']],
  ['ran', 'tokensUsd', ['withThem.tokensUsd', 'withThem.bill', 'saved.tokensUsd', 'saved.bill', 'saved.designsUsd']],
];
const whole = () => changed('noskill', (c) => {
  c.ran.rightAtCheckin = 0.61;
  c.other.rightAtCheckin = 0.87;
});
const nulled = (side, field) => {
  const c = whole();
  c[side][field] = null;
  return c;
};
const at = (r, path) => path.split('.').reduce((v, k) => v[k], r);
const FIGURES = [
  ...['without', 'withThem'].flatMap((s) => [...SIDE, 'rightAtCheckin'].map((k) => `${s}.${k}`)),
  ...['bill', 'tokensUsd', 'time', 'designsUsd'].map((k) => `saved.${k}`),
];

for (const [side, field, gone] of NULLS) {
  test(`B20 ${side}.${field} null: the figures made from it are null, never 0, and the others stand`, () => {
    const r = run(nulled(side, field)), full = run(whole());
    for (const path of gone) assert.equal(at(r, path), null, path);
    for (const path of FIGURES.filter((p) => !gone.includes(p))) {
      const want = at(full, path);
      if (want === null) assert.equal(at(r, path), null, path);
      else close(at(r, path), want, path);
    }
  });
}

test('B21 a log with no price has no bill and no price of tokens, never $0.00; its clock and his minutes print', () => {
  const inputs = [
    ['no model priced', CASES.unpriced()],
    ['some models priced', changed('noskill', (c) => { c.unpriced = true; })],
    ['cost 0', changed('noskill', (c) => { c.log.cost = 0; c.held.cost = 0; })],
    ['ran with the skill', changed('end', (c) => { c.unpriced = true; })],
  ];
  for (const [what, c] of inputs) {
    const r = run(c);
    for (const s of SIDES) {
      assert.equal(r[s].tokensUsd, null, `${what}: ${s}.tokensUsd`);
      assert.equal(r[s].bill, null, `${what}: ${s}.bill`);
      assert.ok(r[s].time > 0 && r[s].humanLoad > 0, `${what}: ${s} time ${r[s].time}, humanLoad ${r[s].humanLoad}`);
    }
    for (const k of ['bill', 'tokensUsd', 'designsUsd']) assert.equal(r.saved[k], null, `${what}: saved.${k}`);
    close(r.saved.time, r.without.time - r.withThem.time, `${what}: saved.time`);
    noFigure(r.limit?.usd, `${what}: limit.usd`);
  }
});

test('B22 state is ok when both rows are ok, a mark on them or none', () => {
  assert.equal(run(CASES.noskill()).state, 'ok');
  assert.equal(run(CASES.end()).state, 'ok');
  assert.equal(run(CASES.zero()).state, 'ok');
});

for (const [state, pairs] of [
  ['outside', [['outside', 'ok'], ['ok', 'outside'], ['outside', 'outside']]],
  ['open', [['open', 'ok'], ['ok', 'open'], ['refused', 'ok'], ['ok', 'refused'], ['open', 'refused']]],
]) {
  test(`B22 rows ${pairs.map((p) => p.join('/')).join(', ')} give the state ${state} and no saving`, () => {
    // The control: the same search finds the figures of a saving where there is one.
    assert.ok(numbers(run(CASES.noskill()).saved, () => true).length >= 4);
    for (const [ran, other] of pairs) {
      for (const name of ['noskill', 'end']) {
        const c = CASES[name]();
        if (ran !== 'ok') c.ran = noRow(ran);
        if (other !== 'ok') c.other = noRow(other);
        const r = run(c);
        assert.equal(r.state, state, `${name}, ${ran}/${other}`);
        assert.deepEqual(numbers(r.saved, () => true), [], `${name}, ${ran}/${other}: saved holds a figure`);
      }
    }
  });
}

test("B22 a log with no price gives the state unpriced, by its flag or by a cost of 0", () => {
  assert.equal(run(CASES.unpriced()).state, 'unpriced');
  assert.equal(run(changed('noskill', (c) => { c.unpriced = true; })).state, 'unpriced');
  assert.equal(run(changed('noskill', (c) => { c.log.cost = 0; c.held.cost = 0; })).state, 'unpriced');
});

test("B24 mark is the rows' mark", () => {
  assert.equal(run(CASES.end()).mark, 'above');
  assert.equal(run(CASES.noskill()).mark, 'below');
  assert.equal(run(CASES.zero()).mark, null);
});

test('B25 the results of the cases, the null fields, the open rows and one count hold no NaN and no Infinity', () => {
  const bad = (v) => !Number.isFinite(v);
  // The control: a JSON text would print both as null, so the search is over the values.
  assert.deepEqual(numbers({ a: { b: NaN }, c: [1, Infinity] }, bad), ['a.b', 'c.1']);
  const inputs = [
    ...Object.entries(CASES).map(([name, make]) => [name, make()]),
    ...NULLS.map(([side, field]) => [`${side}.${field} null`, nulled(side, field)]),
    ['open rows', changed('noskill', (c) => { c.ran = noRow('open'); c.other = noRow('open'); })],
    ['one count', changed('noskill', (c) => { c.other.tokens = 30; })],
    ['cost 0', changed('noskill', (c) => { c.log.cost = 0; c.held.cost = 0; })],
  ];
  for (const [what, c] of inputs) assert.deepEqual(numbers(run(c), bad), [], what);
});
