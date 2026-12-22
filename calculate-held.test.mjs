// Tests for how the share of a result that is right falls as the job grows, in the results of `compute` of calc-core.mjs.
//
// A compaction keeps only a part of what the chat held, so the longer a job runs the less of what the user asked for is still held when the work
// is done: toward nothing without a plan and a spec in files, and less far with them. Per setup, `held` is that share (0 to 1) and `accuracy`
// (0 to 1) is `held` times the share the setup got right before the loss was counted. The loss moves no money and no time.
//
// The surface the tests call: compute({ pay, size }), `size` in million tokens, and per setup of the result's `.setups` (noskill, light, heavy,
// skill) the fields `accuracy`, `held`, `tokensUsd`, `humanUsd`, `bill` (USD), `humanLoad` and `time` (minutes).
//
// The module under test is calc-core.mjs beside this file, or the path in env CALC_CORE, resolved against the current folder.
// Run: node --test calculate-held.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CORE = process.env.CALC_CORE ? resolve(process.env.CALC_CORE) : join(HERE, 'calc-core.mjs');
const { compute } = await import(pathToFileURL(CORE).href);

const IDS = ['noskill', 'light', 'heavy', 'skill'];
const SIZES = [10, 198, 1000, 10000]; // million tokens
// The share right of each setup before the loss was counted, the same at each size.
const BEFORE = { noskill: 0.579, light: 0.628, heavy: 1, skill: 0.79 };
// The share right with the loss counted, in percent to one decimal, at the sizes above.
const WITH_LOSS = {
  noskill: [57.9, 10.9, 2.2, 0.2],
  light: [62.3, 11.8, 2.3, 0.2],
  heavy: [99.0, 82.7, 79.6, 79.0],
  skill: [79.0, 69.7, 64.0, 62.5],
};
// The share held at 1000M, in percent to two decimals.
const HELD_1000 = { noskill: 3.75, light: 3.74, heavy: 79.64, skill: 80.96 };

const setups = (size, pay = 40) => compute({ pay, size }).setups;

function close(actual, expected, within, what) {
  assert.ok(Math.abs(actual - expected) <= within, `${what}: got ${actual}, expected ${expected} within ${within}`);
}

test('accuracy of the four setups at 10, 198, 1000 and 10000M', () => {
  SIZES.forEach((size, i) => {
    const got = setups(size);
    for (const id of IDS) close(got[id].accuracy * 100, WITH_LOSS[id][i], 0.05, `accuracy of ${id} at ${size}M, percent`);
  });
});

test('held is a share from 0 to 1, and accuracy is held times the accuracy of before, at 10, 198, 1000 and 10000M', () => {
  for (const size of SIZES) {
    const got = setups(size);
    for (const id of IDS) {
      const { held, accuracy } = got[id];
      assert.ok(typeof held === 'number' && held >= 0 && held <= 1, `held of ${id} at ${size}M is no share from 0 to 1: ${held}`);
      // BEFORE is rounded to 0.1 percent, so its product with a share is off by at most half of that.
      close(accuracy, held * BEFORE[id], 0.0005, `accuracy of ${id} at ${size}M against held ${held} times ${BEFORE[id]}`);
    }
  }
});

test('held at 1000M is 3.75, 3.74, 79.64 and 80.96 percent', () => {
  const got = setups(1000);
  for (const id of IDS) close(got[id].held * 100, HELD_1000[id], 0.005, `held of ${id} at 1000M, percent`);
});

test('the share right of the four setups falls from 10 to 198 to 1000 to 10000M, and rises at no step of 61 sizes over that range', () => {
  const at = SIZES.map((size) => setups(size));
  for (const id of IDS) {
    for (let i = 1; i < SIZES.length; i++) {
      assert.ok(at[i][id].accuracy < at[i - 1][id].accuracy,
        `accuracy of ${id} does not fall from ${SIZES[i - 1]}M (${at[i - 1][id].accuracy}) to ${SIZES[i]}M (${at[i][id].accuracy})`);
    }
  }
  // 61 sizes from 10M to 10000M, evenly spread on a log scale.
  const grid = Array.from({ length: 61 }, (_, i) => 10 ** (1 + i / 20));
  let last = setups(grid[0]);
  for (const size of grid.slice(1)) {
    const got = setups(size);
    for (const id of IDS) {
      assert.ok(got[id].accuracy <= last[id].accuracy + 1e-12,
        `accuracy of ${id} rises at ${size}M: ${last[id].accuracy} to ${got[id].accuracy}`);
    }
    last = got;
  }
});

test('without plan files the share right is lower at 100000M than at 10000M, and at 1000000M lower again and under half of that', () => {
  const [at10k, at100k, at1000k] = [10000, 100000, 1000000].map((size) => setups(size));
  for (const id of ['noskill', 'light']) {
    const [a, b, c] = [at10k[id].accuracy, at100k[id].accuracy, at1000k[id].accuracy];
    assert.ok(b < a && c < b && c < a / 2 && c >= 0, `accuracy of ${id} at 10000M, 100000M and 1000000M does not fall toward 0: ${a}, ${b}, ${c}`);
  }
});

test('bill and tokens to the dollar, the job\'s time and the user\'s to the hour, at 40 USD an hour and 1000M', () => {
  const got = setups(1000);
  const row = (field, per = 1) => IDS.map((id) => Math.round(got[id][field] / per));
  assert.deepEqual(row('bill'), [2860, 2533, 7222, 2468], 'bill, USD');
  assert.deepEqual(row('tokensUsd'), [1800, 1961, 6620, 2261], 'tokens, USD');
  assert.deepEqual(row('time', 60), [123, 107, 38, 13], 'the job\'s time, hours');
  assert.deepEqual(row('humanLoad', 60), [27, 14, 15, 5], 'the user\'s time, hours');
});

// What `compute` of commit ebfd482, before the loss was counted, gave for tokensUsd, humanUsd, bill, humanLoad and time, in this order.
const MONEY_AND_TIME = ['tokensUsd', 'humanUsd', 'bill', 'humanLoad', 'time'];
const AS_BEFORE = [
  { pay: 40, size: 10, setups: {
    noskill: [9.737005245359954, 7.762242562586152, 17.499247807946105, 11.643363843879229, 39.94432375922317],
    light: [11.636319702220067, 7.176795426230066, 18.813115128450132, 10.765193139345097, 38.04100735676968],
    heavy: [52.241059403654056, 8.825701350403389, 61.06676075405744, 13.238552025605081, 20.52401824444237],
    skill: [16.536767476908285, 6.94375, 23.480517476908283, 10.415625, 20.52401824444237],
  } },
  { pay: 40, size: 198, setups: {
    noskill: [356.32479018218555, 210.00780821799782, 566.3325984001833, 315.0117123269967, 1461.7587670764692],
    light: [388.32826120378496, 113.29248816088737, 501.62074936467235, 169.93873224133105, 1269.5077670026867],
    heavy: [1310.758198260805, 119.1375286918091, 1429.8957269526143, 178.70629303771364, 445.86621755062197],
    skill: [447.7444271442651, 40.822984396062985, 488.56741154032807, 61.234476594094474, 152.77796880347796],
  } },
  { pay: 40, size: 10000, setups: {
    noskill: [17996.201524352804, 10606.454960504938, 28602.65648485774, 15909.68244075741, 73826.20035739744],
    light: [19612.538444635607, 5721.842836408454, 25334.38128104406, 8582.76425461268, 64116.55388902459],
    heavy: [66199.90900307096, 6017.046903626721, 72216.95590669768, 9025.570355440082, 22518.495835890004],
    skill: [22613.354906276018, 2061.7668886900497, 24675.121794966068, 3092.6503330350743, 7716.059030478684],
  } },
  { pay: 120, size: 1000, setups: {
    noskill: [1799.6201524352803, 3181.9364881514816, 4981.556640586762, 1590.9682440757406, 7382.620035739742],
    light: [1961.2538444635604, 1716.552850922536, 3677.806695386096, 858.276425461268, 6411.655388902457],
    heavy: [6619.990900307095, 1805.1140710880163, 8425.10497139511, 902.5570355440082, 2251.8495835890003],
    skill: [2261.3354906276018, 618.530066607015, 2879.865557234617, 309.2650333035075, 771.6059030478684],
  } },
];

test('tokens, bill, time and hours are number for number those of before, at other sizes and pays', () => {
  for (const { pay, size, setups: before } of AS_BEFORE) {
    const got = setups(size, pay);
    for (const id of IDS) {
      MONEY_AND_TIME.forEach((field, i) => {
        const was = before[id][i];
        close(got[id][field], was, was * 1e-9, `${field} of ${id} at ${size}M and ${pay} USD an hour`);
      });
    }
  }
});
