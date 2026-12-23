// Tests for the one function of ./calc-core.mjs (bill, bills, termOf, workOf, rule, refuse): is it the ledger?
//
// The surface the tests call is the form of the function: its exported names, a row's fields, a column's shape, PICKS.
// A job's figures are the ledger's (its fifth pass), not this file's count: printed lines copied word for word into the
// blocks below (each block names its file and lines; shared-out.txt is sha256 d50bec0b3d7cb5d7), single figures typed
// beside a test with the line they are from, and the 128 states in calc-spec.states.json (a copy of shared-states.json,
// sha256 ef0aac491286b06c). The pay trade's figures, which stay, are what calc-core.mjs at d93e8b1 gives.
// Tolerances: a field of a state to 1e-6; a printed figure to half its printed digit. Where the function and the ledger
// may differ (it takes what he gave from cells, the ledger from a count) the gap allowed stands on top of that half:
// no skill's hours and his minutes under 1M 0.1 hour, its time lower at 0.25M, 0.43M, 0.44M and 0.54M 0.2 of a point,
// this skill's minutes at 0.2M away 0.5. A bill at a job that is not one of R's four: 0.011 USD, and with him away under 5M
// 0.5 USD (calc-design.md:278), both with the half digit in them.
// Run: node --test calc-spec.test.mjs  (at the root)
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from './calc-core.mjs';

const STATES = JSON.parse(readFileSync(new URL('./calc-spec.states.json', import.meta.url), 'utf8')).states;

const IDS = ['division', 'selfManaging', 'compaction', 'direction', 'planFiles'];
const JOBS = { S1: { work: 1, there: true }, S2t: { work: 5, there: true }, S2a: { work: 5, there: false }, S3: { work: 16, there: false } };
const JOB_NAMES = Object.keys(JOBS);
const designsOfKey = (key) => Object.fromEntries(IDS.map((id, i) => [id, key[i] === '1']));
const offKey = (...ks) => [1, 2, 3, 4, 5].map((k) => (ks.includes(k) ? '0' : '1')).join('');
const off = (...ks) => designsOfKey(offKey(...ks));
const KEYS = Array.from({ length: 32 }, (_, i) => i.toString(2).padStart(5, '0'));
// the seven columns of the ledger's table, in its order
const TABLE_COLUMNS = [['no skill', { setup: 'noskill' }], ['this skill', {}], ...[1, 2, 3, 4, 5].map((k) => [`design ${k} off`, { designs: off(k) }])];
const FIGURES = ['tokensUsd', 'tokens', 'time', 'humanLoad', 'humanUsd', 'bill', 'rightAtCheckin', 'checkins', 'again', 'redo', 'parts'];

const num = (s) => Number(String(s).replace(/[,%+$]/g, '').trim());
const lines = (block) => block.trim().split('\n').map((l) => l.trim());
const cells = (line) => line.split('|').map((c) => c.trim()).filter((c) => c !== '');
const half = (digits) => 0.5 * 10 ** -digits + 1e-9;

function need(name) {
  assert.equal(typeof S[name], 'function', `calc-core.mjs exports no function ${name}`);
  return S[name];
}
const bill = (o) => need('bill')(o);
function cmp(bad, label, got, want, tol) {
  if (!(typeof got === 'number' && Math.abs(got - want) <= tol)) bad.push(`${label}: got ${got}, the ledger ${want}`);
}
function same(bad, label, got, want) {
  if (got !== want) bad.push(`${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
}
function none(bad) {
  assert.equal(bad.length, 0, `${bad.length} off:\n${bad.slice(0, 8).join('\n')}`);
}
function badNumbers(value, path, out = []) {
  if (typeof value === 'number' && !Number.isFinite(value)) out.push(`${path} is ${value}`);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) badNumbers(v, `${path}.${k}`, out);
  return out;
}
const wrongArgument = (e) => e instanceof RangeError || e instanceof TypeError;

// ---- the ledger's printed lines ----------------------------------------------------------------------------------------

// shared-out.txt:350-354, :370-374, :390-394, :410-414 (pay 40, a check-in once in 30 min)
const TABLE = {
  S1: String.raw`
| Tokens, USD | 55.61 | 34.90 | 40.36 | 38.45 | 40.25 | 42.62 | 44.61 |
| The job, hours | 5.5 | 2.8 | 4.7 | 3.8 | 3.0 | 1.7 | 2.8 |
| His time, minutes | 119 | 91 | 126 | 95 | 106 | 62 | 107 |
| The bill, USD | 134.77 | 95.28 | 124.64 | 101.69 | 110.92 | 83.81 | 115.96 |
| Right at a check-in | 84.80% | 98.10% | 99.28% | 98.08% | 98.22% | 98.63% | 52.43% |`,
  S2t: String.raw`
| Tokens, USD | 398.65 | 212.14 | 279.66 | 228.99 | 233.56 | 287.06 | 281.01 |
| The job, hours | 32.9 | 8.1 | 23.3 | 11.1 | 8.9 | 8.1 | 9.7 |
| His time, minutes | 832 | 249 | 563 | 261 | 310 | 262 | 382 |
| The bill, USD | 953.59 | 378.04 | 654.90 | 403.07 | 440.17 | 461.60 | 535.59 |
| Right at a check-in | 87.00% | 98.00% | 99.28% | 97.98% | 98.09% | 98.87% | 51.28% |`,
  S2a: String.raw`
| Tokens, USD | 518.43 | 251.64 | 321.97 | 266.44 | 266.66 | 294.39 | 452.49 |
| The job, hours | 42.6 | 6.3 | 21.8 | 11.8 | 6.8 | 7.6 | 12.7 |
| His time, minutes | 442 | 66 | 76 | 157 | 71 | 89 | 191 |
| The bill, USD | 813.04 | 295.71 | 372.60 | 371.28 | 313.94 | 353.77 | 579.95 |
| Right at a check-in | 49.45% | 96.66% | 96.63% | 97.78% | 96.66% | 96.66% | 25.12% |`,
  S3: String.raw`
| Tokens, USD | 2,296.93 | 1,242.28 | 1,255.32 | 1,313.23 | 1,314.76 | 1,403.28 | 3,272.79 |
| The job, hours | 204.9 | 38.4 | 87.8 | 51.4 | 41.1 | 49.1 | 122.8 |
| His time, minutes | 2,706 | 184 | 209 | 419 | 199 | 235 | 1,731 |
| The bill, USD | 4,100.62 | 1,365.05 | 1,394.87 | 1,592.64 | 1,447.22 | 1,560.17 | 4,426.56 |
| Right at a check-in | 36.85% | 95.91% | 96.15% | 96.82% | 95.91% | 95.91% | 8.27% |`,
};
// shared-out-int15.txt:350-354, :370-374, :390-394, :410-414 (pay 40, a check-in once in 15 min)
const TABLE_INT15 = {
  S1: String.raw`
| Tokens, USD | 53.41 | 34.74 | 40.28 | 38.27 | 40.07 | 42.48 | 38.45 |
| The job, hours | 5.4 | 2.8 | 4.7 | 3.8 | 3.0 | 1.7 | 2.7 |
| His time, minutes | 95 | 91 | 116 | 96 | 105 | 53 | 104 |
| The bill, USD | 116.69 | 95.58 | 117.28 | 102.03 | 110.32 | 77.53 | 107.70 |
| Right at a check-in | 92.09% | 98.92% | 99.62% | 98.90% | 99.00% | 99.26% | 72.41% |`,
  S2t: String.raw`
| Tokens, USD | 385.24 | 211.08 | 279.16 | 227.84 | 232.44 | 286.25 | 241.13 |
| The job, hours | 32.1 | 8.1 | 23.3 | 11.1 | 8.9 | 8.1 | 9.0 |
| His time, minutes | 669 | 246 | 463 | 259 | 302 | 215 | 361 |
| The bill, USD | 831.27 | 375.02 | 588.10 | 400.18 | 433.58 | 429.44 | 481.66 |
| Right at a check-in | 93.27% | 98.85% | 99.62% | 98.84% | 98.91% | 99.40% | 71.61% |`,
  S2a: String.raw`
| Tokens, USD | 518.43 | 251.64 | 321.97 | 266.44 | 266.66 | 294.39 | 452.49 |
| The job, hours | 42.6 | 6.3 | 21.8 | 11.8 | 6.8 | 7.6 | 12.7 |
| His time, minutes | 442 | 66 | 76 | 157 | 71 | 89 | 191 |
| The bill, USD | 813.04 | 295.71 | 372.60 | 371.28 | 313.94 | 353.77 | 579.95 |
| Right at a check-in | 49.45% | 96.66% | 96.63% | 97.78% | 96.66% | 96.66% | 25.12% |`,
  S3: String.raw`
| Tokens, USD | 2,296.93 | 1,242.28 | 1,255.32 | 1,313.23 | 1,314.76 | 1,403.28 | 3,272.79 |
| The job, hours | 204.9 | 38.4 | 87.8 | 51.4 | 41.1 | 49.1 | 122.8 |
| His time, minutes | 2,706 | 184 | 209 | 419 | 199 | 235 | 1,731 |
| The bill, USD | 4,100.62 | 1,365.05 | 1,394.87 | 1,592.64 | 1,447.22 | 1,560.17 | 4,426.56 |
| Right at a check-in | 36.85% | 95.91% | 96.15% | 96.82% | 95.91% | 95.91% | 8.27% |`,
};
// The bill's row of shared-out-pay10.txt and shared-out-pay100.txt, lines 353, 373, 393, 413
const BILLS_AT_PAY = {
  10: String.raw`
| The bill, USD | 75.40 | 50.00 | 61.43 | 54.26 | 57.92 | 52.92 | 62.45 |
| The bill, USD | 537.39 | 253.62 | 373.47 | 272.51 | 285.21 | 330.70 | 344.66 |
| The bill, USD | 592.08 | 262.66 | 334.62 | 292.65 | 278.48 | 309.23 | 484.35 |
| The bill, USD | 2,747.85 | 1,272.97 | 1,290.21 | 1,383.08 | 1,347.87 | 1,442.51 | 3,561.23 |`,
  100: String.raw`
| The bill, USD | 253.51 | 185.85 | 251.06 | 196.55 | 216.91 | 145.59 | 222.99 |
| The bill, USD | 1,786.00 | 626.90 | 1,217.76 | 664.20 | 750.08 | 723.40 | 917.45 |
| The bill, USD | 1,254.96 | 361.82 | 448.54 | 528.55 | 384.85 | 442.84 | 771.14 |
| The bill, USD | 6,806.15 | 1,549.22 | 1,604.20 | 2,011.74 | 1,645.91 | 1,795.49 | 6,157.22 |`,
};
// shared-out.txt:357-365, :377-385, :397-405, :417-425: the state with one design off less the level, before the rule
const CHANGES = {
  S1: String.raw`
design 1 off | tokens +5.666 (R +5.670: to the cent) | clock +109.60 (R +110.00: R's figure) | his -2.3 (R -2.3: R's figure)
design 1 off, design 5 off too | tokens +5.666 (R +5.670: to the cent) | clock +109.60 (R +110.00: R's figure) | his -2.3 (R -2.3: R's figure)
design 2 off | tokens +3.510 (R +3.510: to the cent) | clock +59.65 (R +59.70: R's figure) | his +4.6 (R +4.6: R's figure)
design 2 off, design 5 off too | tokens +3.537 (R +3.510: gap +0.027) | clock +60.06 (R +59.70: gap +0.36) | his +5.2 (R +4.6: gap +0.6)
design 3 off | tokens +5.325 (R +5.325: to the cent) | clock +12.34 (R +12.33: gap +0.01) | his +11.1 (R +11.1: R's figure)
design 3 off, design 5 off too | tokens +5.325 (R +5.325: to the cent) | clock +12.34 (R +12.33: gap +0.01) | his +11.1 (R +11.1: R's figure)
design 4 off | tokens +7.776 (R +7.780: to the cent) | clock -69.04 (R -69.00: R's figure) | his -46.5 (R -46.0: R's figure)
design 4 off, design 5 off too | tokens +7.776 (R +7.780: to the cent) | clock -69.04 (R -69.00: R's figure) | his -58.5 (R -46.0: gap -12.5)
design 5 off | tokens -1.6762 (its own cost, ledger-5's net at price B less the part ledger-2 holds, with the sign turned) | clock -22.15 | his +7.4 | after the rule: tokens +9.71, the job +1 min, his +16 min, bill +20.68`,
  S2t: String.raw`
design 1 off | tokens +68.812 (R +68.810: to the cent) | clock +907.02 (R +907.00: R's figure) | his -6.9 (R -6.9: R's figure)
design 1 off, design 5 off too | tokens +68.813 (R +68.810: to the cent) | clock +907.02 (R +907.00: R's figure) | his -6.9 (R -6.9: R's figure)
design 2 off | tokens +16.643 (R +16.640: to the cent) | clock +178.42 (R +178.40: R's figure) | his +13.4 (R +13.4: R's figure)
design 2 off, design 5 off too | tokens +16.731 (R +16.640: gap +0.091) | clock +179.65 (R +178.40: gap +1.25) | his +15.0 (R +13.4: gap +1.6)
design 3 off | tokens +21.303 (R +21.304: to the cent) | clock +49.30 (R +49.25: gap +0.05) | his +43.3 (R +43.3: R's figure)
design 3 off, design 5 off too | tokens +21.303 (R +21.304: to the cent) | clock +49.30 (R +49.25: gap +0.05) | his +43.3 (R +43.3: R's figure)
design 4 off | tokens +75.555 (R +75.560: to the cent) | clock +2.55 (R +3.00: R's figure) | his -86.9 (R -87.0: R's figure)
design 4 off, design 5 off too | tokens +75.555 (R +75.560: to the cent) | clock +2.55 (R +3.00: R's figure) | his -122.9 (R -87.0: gap -35.9)
design 5 off | tokens -4.8069 (its own cost, ledger-5's net at price B less the part ledger-2 holds, with the sign turned) | clock -66.51 | his +22.2 | after the rule: tokens +68.87, the job +98 min, his +133 min, bill +157.55`,
  S2a: String.raw`
design 1 off | tokens +68.812 (R +68.810: to the cent) | clock +907.02 (R +907.00: R's figure) | his -6.9 (R -6.9: R's figure)
design 1 off, design 5 off too | tokens +68.812 (R +68.810: to the cent) | clock +907.02 (R +907.00: R's figure) | his -6.9 (R -6.9: R's figure)
design 2 off | tokens +16.643 (R +16.640: to the cent) | clock +331.17 (R +359.90: gap -28.73) | his +103.4 (R +103.4: R's figure)
design 2 off, design 5 off too | tokens +16.731 (R +16.640: gap +0.091) | clock +332.40 (R +359.90: gap -27.50) | his +105.0 (R +103.4: gap +1.6)
design 3 off | tokens +14.720 (R +14.720: to the cent) | clock +27.91 (R +27.85: gap +0.06) | his +0.0 (R +0.0: R's figure)
design 3 off, design 5 off too | tokens +14.720 (R +14.720: to the cent) | clock +27.91 (R +27.85: gap +0.06) | his +0.0 (R +0.0: R's figure)
design 4 off | tokens +41.877 (R +41.880: to the cent) | clock +78.92 (R +79.00: R's figure) | his +23.1 (R +23.0: R's figure)
design 4 off, design 5 off too | tokens +41.877 (R +41.880: to the cent) | clock +78.92 (R +79.00: R's figure) | his +23.1 (R +23.0: R's figure)
design 5 off | tokens -1.2317 (its own cost, ledger-5's net at price B less the part ledger-2 holds, with the sign turned) | clock -7.67 | his -1.7 | after the rule: tokens +200.85, the job +388 min, his +125 min, bill +284.24`,
  S3: String.raw`
design 1 off | tokens +16.299 (R +16.300: to the cent) | clock +2,879.60 (R +2,880.00: R's figure) | his -15.1 (R -15.1: R's figure)
design 1 off, design 5 off too | tokens +16.299 (R +16.300: to the cent) | clock +2,879.60 (R +2,880.00: R's figure) | his -15.1 (R -15.1: R's figure)
design 2 off | tokens +80.881 (R +80.880: to the cent) | clock +778.19 (R +835.20: gap -57.01) | his +242.5 (R +242.5: R's figure)
design 2 off, design 5 off too | tokens +81.031 (R +80.880: gap +0.151) | clock +780.23 (R +835.20: gap -54.97) | his +245.3 (R +242.5: gap +2.8)
design 3 off | tokens +70.438 (R +70.439: to the cent) | clock +152.55 (R +152.31: gap +0.24) | his +0.0 (R +0.0: R's figure)
design 3 off, design 5 off too | tokens +70.438 (R +70.439: to the cent) | clock +152.55 (R +152.31: gap +0.24) | his +0.0 (R +0.0: R's figure)
design 4 off | tokens +156.469 (R +156.470: to the cent) | clock +623.29 (R +623.00: R's figure) | his +53.7 (R +54.0: R's figure)
design 4 off, design 5 off too | tokens +156.469 (R +156.470: to the cent) | clock +623.29 (R +623.00: R's figure) | his +53.7 (R +54.0: R's figure)
design 5 off | tokens -2.6586 (its own cost, ledger-5's net at price B less the part ledger-2 holds, with the sign turned) | clock -27.79 | his -2.8 | after the rule: tokens +2,030.51, the job +5,062 min, his +1,546 min, bill +3,061.51`,
};
// shared-out.txt:248-270: jobs of other sizes
const SIZED = String.raw`
0.2M   there | below   | this skill      6.04 $,    0.5 h,    23 his min, bill     21.10 | no skill      7.10 $,    0.8 h,    19 his min, bill     19.51 | lower: tokens 14.9%, time 34.8%, bill -8.1% | before the rule 6.02 against 7.10 | design 5 alone off 6.16 $
0.25M  there | below   | this skill      7.55 $,    0.6 h,    26 his min, bill     24.64 | no skill     10.13 $,    1.1 h,    23 his min, bill     25.22 | lower: tokens 25.5%, time 40.8%, bill 2.3% | before the rule 7.52 against 9.38 | design 5 alone off 7.85 $
0.43M  there | below   | this skill     13.03 $,    1.1 h,    37 his min, bill     37.42 | no skill     19.74 $,    2.0 h,    43 his min, bill     48.22 | lower: tokens 34.0%, time 45.8%, bill 22.4% | before the rule 12.94 against 18.16 | design 5 alone off 14.48 $
0.44M  there | below   | this skill     13.33 $,    1.1 h,    37 his min, bill     38.13 | no skill     20.17 $,    2.1 h,    44 his min, bill     49.36 | lower: tokens 33.9%, time 45.9%, bill 22.7% | before the rule 13.24 against 18.59 | design 5 alone off 14.87 $
0.54M  there | below   | this skill     16.39 $,    1.4 h,    43 his min, bill     45.25 | no skill     25.37 $,    2.6 h,    55 his min, bill     61.90 | lower: tokens 35.4%, time 46.8%, bill 26.9% | before the rule 16.25 against 23.75 | design 5 alone off 18.95 $
0.74M  there | below   | this skill     25.86 $,    2.1 h,    67 his min, bill     70.60 | no skill     37.64 $,    3.8 h,    81 his min, bill     91.46 | lower: tokens 31.3%, time 45.0%, bill 22.8% | before the rule 25.59 against 35.14 | design 5 alone off 33.05 $
0.82M  there | below   | this skill     28.64 $,    2.3 h,    74 his min, bill     78.19 | no skill     43.38 $,    4.4 h,    93 his min, bill    105.46 | lower: tokens 34.0%, time 46.7%, bill 25.9% | before the rule 28.35 against 40.02 | design 5 alone off 36.60 $
1M     there | between | this skill     34.90 $,    2.8 h,    91 his min, bill     95.28 | no skill     55.61 $,    5.5 h,   119 his min, bill    134.77 | lower: tokens 37.2%, time 48.7%, bill 29.3% | before the rule 34.54 against 51.27 | design 5 alone off 44.61 $
1.33M  there | between | this skill     49.52 $,    3.3 h,   103 his min, bill    118.51 | no skill     81.19 $,    7.4 h,   162 his min, bill    189.06 | lower: tokens 39.0%, time 55.8%, bill 37.3% | before the rule 49.00 against 75.73 | design 5 alone off 63.84 $
2M     there | between | this skill     79.19 $,    4.1 h,   130 his min, bill    165.71 | no skill    136.95 $,   11.7 h,   266 his min, bill    314.12 | lower: tokens 42.2%, time 64.5%, bill 47.2% | before the rule 78.36 against 127.47 | design 5 alone off 102.88 $
3M     there | between | this skill    123.50 $,    5.5 h,   169 his min, bill    236.33 | no skill    223.46 $,   18.5 h,   439 his min, bill    516.46 | lower: tokens 44.7%, time 70.5%, bill 54.2% | before the rule 122.18 against 207.72 | design 5 alone off 162.11 $
5M     there | between | this skill    212.14 $,    8.1 h,   249 his min, bill    378.04 | no skill    398.65 $,   32.9 h,   832 his min, bill    953.59 | lower: tokens 46.8%, time 75.4%, bill 60.4% | before the rule 209.81 against 372.14 | design 5 alone off 281.01 $
5M     away  | between | this skill    251.64 $,    6.3 h,    66 his min, bill    295.71 | no skill    518.43 $,   42.6 h,   442 his min, bill    813.04 | lower: tokens 51.5%, time 85.3%, bill 63.6% | before the rule 246.50 against 372.14 | design 5 alone off 452.49 $
16M    there | above   | this skill    678.85 $,   26.3 h,   817 his min, bill  1,223.81 | no skill  1,376.42 $,  138.5 h, 4,378 his min, bill  4,295.03 | lower: tokens 50.7%, time 81.0%, bill 71.5% | before the rule 671.40 against 1,284.26 | design 5 alone off 899.25 $
16M    away  | between | this skill  1,242.28 $,   38.4 h,   184 his min, bill  1,365.05 | no skill  2,296.93 $,  204.9 h, 2,706 his min, bill  4,100.62 | lower: tokens 45.9%, time 81.3%, bill 66.7% | before the rule 1,207.26 against 1,452.95 | design 5 alone off 3,272.79 $
26M    there | above   | this skill  1,103.14 $,   43.2 h, 1,359 his min, bill  2,009.47 | no skill  2,275.96 $,  267.2 h, 9,530 his min, bill  8,629.45 | lower: tokens 51.5%, time 83.8%, bill 76.7% | before the rule 1,091.02 against 2,123.21 | design 5 alone off 1,461.28 $
26M    away  | above   | this skill  2,018.70 $,   62.8 h,   323 his min, bill  2,233.85 | no skill  3,804.04 $,  374.9 h, 6,617 his min, bill  8,215.32 | lower: tokens 46.9%, time 83.3%, bill 72.8% | before the rule 1,961.81 against 2,397.33 | design 5 alone off 5,318.28 $
26.4M  there | above   | this skill  1,120.11 $,   43.9 h, 1,382 his min, bill  2,041.22 | no skill  2,311.79 $,  272.8 h, 9,765 his min, bill  8,821.64 | lower: tokens 51.5%, time 83.9%, bill 76.9% | before the rule 1,107.80 against 2,156.77 | design 5 alone off 1,483.76 $
26.4M  away  | above   | this skill  2,049.76 $,   63.8 h,   329 his min, bill  2,268.85 | no skill  3,862.07 $,  381.9 h, 6,801 his min, bill  8,395.85 | lower: tokens 46.9%, time 83.3%, bill 73.0% | before the rule 1,991.99 against 2,435.11 | design 5 alone off 5,400.10 $
33.3M  there | above   | this skill  1,412.86 $,   55.8 h, 1,770 his min, bill  2,593.09 | no skill  2,936.40 $,  380.5 h, 14,445 his min, bill 12,566.29 | lower: tokens 51.9%, time 85.3%, bill 79.4% | before the rule 1,397.34 against 2,739.30 | design 5 alone off 1,871.56 $
33.3M  away  | above   | this skill  2,585.49 $,   80.8 h,   435 his min, bill  2,875.66 | no skill  4,908.47 $,  517.1 h, 10,549 his min, bill 11,941.22 | lower: tokens 47.3%, time 84.4%, bill 75.9% | before the rule 2,512.62 against 3,090.39 | design 5 alone off 6,811.49 $
50M    there | above   | this skill  2,121.41 $,   85.5 h, 2,758 his min, bill  3,960.27 | no skill  4,445.29 $,  699.5 h, 29,286 his min, bill 23,969.14 | lower: tokens 52.3%, time 87.8%, bill 83.5% | before the rule 2,098.11 against 4,147.40 | design 5 alone off 2,810.15 $
50M    away  | above   | this skill  3,882.12 $,  122.5 h,   729 his min, bill  4,368.01 | no skill  7,427.23 $,  898.1 h, 22,915 his min, bill 22,704.11 | lower: tokens 47.7%, time 86.4%, bill 80.8% | before the rule 3,772.70 against 4,674.55 | design 5 alone off 10,227.46 $`;
// shared-out.txt:574-583, shared.md 23 item 4: main's compactions under R's first row. Per line: W | this skill as
// taken | by the fourth pass's straight line | no skill's bill | this skill's bill lower: taken, the line. The last line
// is with him away.
const MAIN_SMALL = String.raw`
0.2M   | k 0.00: 6.04 $, 0.5 h, 23 min, bill 21.10 | k 0.28: 6.94 $, 0.6 h, 25 min, bill 23.34 | 19.51 | -8.1%, -19.6%
0.25M  | k 0.00: 7.55 $, 0.6 h, 26 min, bill 24.64 | k 0.35: 8.68 $, 0.7 h, 28 min, bill 27.45 | 25.22 | 2.3%, -8.8%
0.3M   | k 0.00: 9.07 $, 0.8 h, 29 min, bill 28.19 | k 0.42: 10.43 $, 0.8 h, 32 min, bill 31.56 | 31.56 | 10.7%, -0.0%
0.4M   | k 0.00: 12.11 $, 1.0 h, 35 min, bill 35.29 | k 0.56: 13.93 $, 1.1 h, 39 min, bill 39.79 | 44.33 | 20.4%, 10.2%
0.54M  | k 0.00: 16.39 $, 1.4 h, 43 min, bill 45.25 | k 0.76: 18.85 $, 1.5 h, 49 min, bill 51.42 | 61.90 | 26.9%, 16.9%
0.7M   | k 0.00: 21.29 $, 1.8 h, 53 min, bill 56.66 | k 0.99: 24.43 $, 2.0 h, 63 min, bill 66.68 | 85.54 | 33.8%, 22.1%
0.74M  | k 1.05: 25.86 $, 2.1 h, 67 min, bill 70.60 | k 1.04: 25.83 $, 2.1 h, 67 min, bill 70.49 | 91.46 | 22.8%, 22.9%
0.82M  | k 1.16: 28.64 $, 2.3 h, 74 min, bill 78.19 | k 1.16: 28.62 $, 2.3 h, 74 min, bill 78.11 | 105.46 | 25.9%, 25.9%
1M     | k 1.41: 34.90 $, 2.8 h, 91 min, bill 95.28 | k 1.41: 34.90 $, 2.8 h, 91 min, bill 95.28 | 134.77 | 29.3%, 29.3%
    with him away, under the 5M row (main's calls 80 per 1M, no compaction of main under 0.879M): 0.5M k 0.00 (line 0.55), bill 31.53 (line 34.15) | 0.8M k 0.00 (line 0.88), bill 46.37 (line 50.52) | 1M k 1.13 (line 1.10), bill 61.63 (line 61.48) | 3M k 3.32 (line 3.30), bill 177.16 (line 177.08)`;
// shared-out.txt:515-542: the rule of his check-ins as the ledger runs it, for a test
const RULE = String.raw`
S1  no skill     | in: 51.2652, 307.498, 121.000, 0.206946, 5, 0.000000, 12.703, -, 41.037, 21.1, 0 | out: 4.930, 6.743, 1.0142, 84.804%, 26.886%, 55.61, 330.8, 70.23, 7.47, 0.00, 7.47, 118.7, 134.77
S1  this skill   | in: 34.5390, 168.867, 112.617, 0.000000, 6.41, 0.955400, 8.171, -, 78.109, 10.0, 1 | out: 1.875, 1.895, 3.4187, 98.099%, 1.038%, 34.90, 169.7, 19.73, 0.22, 7.50, 0.22, 90.6, 95.28
S1  design 1 off | in: 40.2052, 278.466, 112.617, 0.167992, 5, 0.955400, 12.703, -, 75.829, 10.0, 1 | out: 4.600, 5.549, 1.0870, 99.278%, 17.108%, 40.36, 279.4, 57.80, 0.30, 7.50, 0.30, 126.4, 124.64
S1  design 2 off | in: 38.0488, 228.521, 173.117, 0.000000, 6.41, 0.955400, 8.171, -, 82.696, 10.0, 1 | out: 1.847, 1.866, 3.4709, 98.077%, 1.051%, 38.45, 229.3, 19.44, 0.23, 7.50, 0.23, 94.9, 101.69
S1  design 3 off | in: 39.8640, 181.207, 112.617, 0.107154, 6.41, 0.955400, 8.171, -, 89.209, 21.1, 1 | out: 2.041, 2.309, 3.1401, 98.217%, 11.579%, 40.25, 182.1, 24.05, 0.24, 7.50, 0.24, 106.0, 110.92
S1  design 4 off | in: 42.3151, 99.829, 14.304, 0.000000, 6.41, 0.955400, 8.171, -, 31.654, 10.0, 0 | out: 2.851, 2.872, 2.2485, 98.635%, 0.724%, 42.62, 100.7, 29.91, 0.22, 0.00, 0.22, 61.8, 83.81
S1  design 5 off | in: 32.8628, 146.713, 98.313, 0.000000, 6.41, 0.000000, 8.171, -, 85.522, 10.0, 1 | out: 1.613, 2.190, 3.9732, 52.429%, 26.328%, 44.61, 170.2, 22.81, 6.20, 7.50, 6.20, 107.0, 115.96
S2t no skill     | in: 372.1370, 1683.818, 363.000, 0.310848, 26, 0.000000, 63.516, -, 142.312, 82.5, 0 | out: 30.341, 47.164, 0.8569, 87.000%, 35.668%, 398.65, 1976.8, 491.24, 198.85, 0.00, 198.85, 832.4, 953.59
S2t this skill   | in: 209.8114, 479.930, 262.226, 0.039915, 25.5, 0.955400, 40.857, -, 191.524, 39.2, 3 | out: 6.967, 7.337, 3.6600, 98.000%, 5.046%, 212.14, 485.8, 76.42, 3.41, 22.50, 3.41, 248.9, 378.04
S2t design 1 off | in: 278.6239, 1386.950, 262.226, 0.359421, 26, 0.955400, 63.516, -, 184.594, 39.2, 3 | out: 24.016, 37.630, 1.0826, 99.280%, 36.179%, 279.66, 1400.0, 391.94, 8.83, 22.50, 8.83, 562.9, 654.90
S2t design 2 off | in: 226.4545, 658.353, 443.726, 0.036982, 25.5, 0.955400, 40.857, -, 204.880, 39.2, 3 | out: 6.890, 7.234, 3.7012, 97.984%, 4.766%, 228.99, 664.1, 75.35, 3.39, 22.50, 3.39, 261.1, 403.07
S2t design 3 off | in: 231.1144, 529.230, 262.226, 0.169521, 25.5, 0.955400, 40.857, -, 234.824, 82.5, 3 | out: 7.391, 8.994, 3.4500, 98.086%, 17.821%, 233.56, 536.0, 93.68, 3.91, 22.50, 3.91, 309.9, 440.17
S2t design 4 off | in: 285.3667, 482.476, 42.913, 0.029347, 25.5, 0.955400, 40.857, -, 104.659, 39.2, 0 | out: 14.222, 14.739, 1.7930, 98.873%, 3.508%, 287.06, 488.7, 153.52, 3.62, 0.00, 3.62, 261.8, 461.60
S2t design 5 off | in: 205.0045, 413.424, 219.313, 0.040851, 25.5, 0.000000, 40.857, -, 213.763, 39.2, 3 | out: 6.206, 8.869, 4.1089, 51.285%, 30.029%, 281.01, 583.6, 92.38, 98.22, 22.50, 98.22, 381.9, 535.59
S2a no skill     | in: 372.1370, 1683.818, 0.000, 0.310848, 26, 0.000000, 63.516, 6, 149.812, 0.0, 6 | out: 6.000, 12.129, 4.3333, 49.448%, 50.532%, 518.43, 2556.5, 126.33, 210.78, 45.00, 210.78, 441.9, 813.04
S2a this skill   | in: 246.4974, 366.113, 0.000, 0.033975, 25.5, 0.955400, 40.857, 3, 30.243, 0.0, 0 | out: 3.000, 3.170, 8.5000, 96.660%, 5.371%, 251.64, 376.6, 33.02, 2.85, 0.00, 2.85, 66.1, 295.71
S2a design 1 off | in: 315.3099, 1273.133, 0.000, 0.317603, 26, 0.955400, 63.516, 3, 23.313, 0.0, 0 | out: 3.000, 4.489, 8.6667, 96.631%, 33.171%, 321.97, 1305.9, 46.76, 5.87, 0.00, 5.87, 75.9, 372.60
S2a design 2 off | in: 263.1405, 697.286, 0.000, 0.031826, 25.5, 0.955400, 40.857, 6, 133.599, 0.0, 6 | out: 6.000, 6.275, 4.2500, 97.775%, 4.382%, 266.44, 709.3, 65.36, 3.31, 45.00, 3.31, 157.3, 371.28
S2a design 3 off | in: 261.2174, 394.023, 0.000, 0.149985, 25.5, 0.955400, 40.857, 3, 30.243, 0.0, 0 | out: 3.000, 3.603, 8.5000, 96.660%, 16.735%, 266.66, 405.4, 37.53, 3.14, 0.00, 3.14, 70.9, 313.94
S2a design 4 off | in: 288.3745, 445.034, 0.000, 0.029041, 25.5, 0.955400, 40.857, 3, 53.386, 0.0, 0 | out: 3.000, 3.154, 8.5000, 96.660%, 4.887%, 294.39, 457.1, 32.85, 2.83, 0.00, 2.83, 89.1, 353.77
S2a design 5 off | in: 245.2657, 358.439, 0.000, 0.034145, 25.5, 0.000000, 40.857, 3, 28.555, 0.0, 0 | out: 3.000, 5.730, 8.5000, 25.122%, 47.647%, 452.49, 764.2, 59.69, 102.95, 0.00, 102.95, 191.2, 579.95
S3  no skill     | in: 1452.9508, 6431.588, 0.000, 0.311201, 86, 0.000000, 203.252, 14, 349.563, 0.0, 14 | out: 14.000, 32.132, 6.1429, 36.849%, 56.429%, 2296.93, 12293.8, 334.67, 2126.30, 105.00, 2126.30, 2705.5, 4100.62
S3  this skill   | in: 1207.2650, 2213.305, 0.000, 0.165716, 107.34, 0.955400, 130.742, 7, 68.475, 0.0, 0 | out: 7.000, 8.634, 15.3343, 95.909%, 18.923%, 1242.28, 2303.3, 89.93, 25.76, 0.00, 25.76, 184.2, 1365.05
S3  design 1 off | in: 1223.5636, 5092.905, 0.000, 0.322794, 86, 0.955400, 203.252, 7, 53.415, 0.0, 0 | out: 7.000, 10.605, 12.2857, 96.146%, 33.992%, 1255.32, 5270.5, 110.46, 45.46, 0.00, 45.46, 209.3, 1394.87
S3  design 2 off | in: 1288.1457, 2991.494, 0.000, 0.155311, 107.34, 0.955400, 130.742, 14, 310.944, 0.0, 14 | out: 14.000, 16.897, 7.6671, 96.823%, 17.145%, 1313.23, 3086.9, 175.99, 37.17, 105.00, 37.17, 419.1, 1592.64
S3  design 3 off | in: 1277.7030, 2365.855, 0.000, 0.260746, 107.34, 0.955400, 130.742, 7, 68.475, 0.0, 0 | out: 7.000, 9.744, 15.3343, 95.909%, 28.158%, 1314.76, 2463.2, 101.49, 28.73, 0.00, 28.73, 198.7, 1447.22
S3  design 4 off | in: 1363.7338, 2836.594, 0.000, 0.146703, 107.34, 0.955400, 130.742, 7, 122.154, 0.0, 0 | out: 7.000, 8.441, 15.3343, 95.909%, 17.075%, 1403.28, 2944.1, 87.92, 25.25, 0.00, 25.25, 235.3, 1560.17
S3  design 5 off | in: 1204.6064, 2185.515, 0.000, 0.166082, 107.34, 0.000000, 130.742, 7, 65.662, 0.0, 0 | out: 7.000, 22.806, 15.3343, 8.274%, 69.306%, 3272.79, 7365.3, 237.54, 1427.46, 0.00, 1427.46, 1730.7, 4426.56`;
// shared-out.txt:437-449: design 5's line by reading
const READINGS = String.raw`
| The picks together | 21.8% / 0.3% / 15.4% / 17.8%; 52.4% | 24.5% / 16.8% / 34.8% / 29.4%; 51.3% | 44.4% / 50.7% / 65.4% / 49.0%; 25.1% | 62.0% / 68.7% / 89.4% / 69.2%; 8.3% |
| 2a other: 6 and 14 returns with this skill too | 21.8% / 0.3% / 15.4% / 17.8%; 52.4% | 24.5% / 16.8% / 34.8% / 29.4%; 51.3% | 26.5% / 37.1% / 54.1% / 34.7%; 50.1% | 41.6% / 56.2% / 84.1% / 56.9%; 28.8% |
| 2b other: a wait cut to 30 minutes | 9.6% / 5.1% / 7.6% / 8.3%; 72.5% | 16.1% / 24.3% / 29.3% / 23.0%; 65.2% | 44.4% / 50.7% / 65.4% / 49.0%; 25.1% | 62.0% / 68.7% / 89.4% / 69.2%; 8.3% |
| 2c other: own 0 | 21.8% / 0.3% / 15.4% / 17.8%; 52.4% | 23.6% / 15.8% / 34.0% / 28.5%; 52.7% | 44.4% / 50.5% / 65.1% / 48.9%; 25.1% | 62.0% / 67.8% / 88.7% / 68.2%; 8.3% |
| 2c other: J1 with design 3, in USD | 24.6% / 2.2% / 16.6% / 19.7%; 48.1% | 25.3% / 17.7% / 35.6% / 30.2%; 50.0% | 44.4% / 50.9% / 65.7% / 49.2%; 25.1% | 62.0% / 68.1% / 88.9% / 68.5%; 8.3% |
| 2c other: J1 as its share of W | 26.8% / 3.6% / 17.6% / 21.2%; 44.9% | 27.3% / 19.9% / 37.4% / 32.1%; 46.9% | 44.4% / 51.5% / 66.5% / 49.6%; 25.1% | 62.0% / 69.0% / 89.5% / 69.4%; 8.3% |
| n without main's compactions (the third pass) | 16.7% / -2.8% / 13.3% / 14.6%; 60.4% | 19.6% / 11.3% / 30.2% / 24.6%; 59.2% | 37.5% / 44.0% / 59.9% / 42.3%; 33.8% | 53.3% / 61.0% / 86.4% / 61.6%; 15.6% |
| the compactions along one chain | 6.3% / -9.0% / 9.2% / 8.1%; 78.4% | 5.6% / -5.6% / 15.3% / 10.1%; 84.3% | 14.7% / 18.5% / 32.9% / 18.0%; 70.3% | 26.4% / 34.1% / 71.2% / 35.0%; 50.6% |
| his check-ins on the clock, waits included (the third pass) | 5.0% / -1.1% / 7.1% / 6.5%; 80.8% | 11.7% / 15.5% / 24.8% / 19.0%; 73.1% | 44.4% / 50.7% / 65.4% / 49.0%; 25.1% | 62.0% / 68.7% / 89.4% / 69.2%; 8.3% |
| f, the other end: design 5 as its own cost alone | -5.0% / -15.0% / 4.9% / 1.5%; 97.9% | -2.2% / -15.9% / 5.3% / 1.2%; 97.8% | -0.5% / -2.1% / -2.6% / -0.8%; 96.7% | -0.2% / -1.3% / -1.5% / -0.3%; 95.9% |
| his acts not netted | 21.8% / 0.3% / 14.4% / 17.1%; 52.4% | 24.5% / 16.8% / 32.9% / 28.6%; 51.3% | 44.4% / 50.7% / 65.4% / 49.0%; 25.1% | 62.0% / 68.7% / 89.4% / 69.2%; 8.3% |
| the second pass's form of model 5's minutes | 21.8% / 0.3% / 17.3% / 19.2%; 52.4% | 24.5% / 16.8% / 38.5% / 30.8%; 51.3% | 44.4% / 50.7% / 65.4% / 49.0%; 25.1% | 62.0% / 68.7% / 89.4% / 69.2%; 8.3% |
| the third pass's forms together | 2.8% / -3.6% / 6.1% / 5.2%; 84.7% | 8.8% / 10.4% / 20.9% / 15.5%; 78.3% | 37.5% / 44.1% / 60.3% / 42.5%; 33.8% | 53.3% / 61.1% / 86.4% / 61.6%; 15.6% |`;
// shared-out.txt:457-460: the third pass's forms together, the bill of this skill | design 1 off | design 4 off |
// design 5 off | no skill
const THIRD = String.raw`
1M, he is there  | 121.03 | 141.38 | 81.01 | 127.63 | 160.76
5M, he is there  | 436.97 | 688.05 | 452.62 | 517.13 | 1,031.12
5M, he is away   | 294.63 | 371.83 | 352.56 | 511.99 | 813.04
16M, he is away  | 1,358.49 | 1,393.74 | 1,553.00 | 3,541.37 | 4,100.62`;
// shared-out.txt:493-496: design 5 off as taken | with R2's part of ledger-2 left in (the third pass) | two more
const R2_STAYS = String.raw`
1M, he is there  | 44.61 $, 2.8 h, 107 min, bill 115.96 | 44.50 $, 2.8 h, 108 min, bill 116.31 | 44.55 $, 2.8 h, 107 min, bill 115.82 | 44.16 $, 2.8 h, 104 min, bill 113.45 || design 5 lowers the bill: 17.8% | 18.1% | 17.7% | 16.0%
5M, he is there  | 281.01 $, 9.7 h, 382 min, bill 535.59 | 280.49 $, 9.7 h, 384 min, bill 536.43 | 281.05 $, 9.7 h, 381 min, bill 535.31 | 281.51 $, 9.5 h, 370 min, bill 528.11 || design 5 lowers the bill: 29.4% | 29.5% | 29.4% | 28.4%
5M, he is away   | 452.49 $, 12.7 h, 191 min, bill 579.95 | 452.49 $, 12.8 h, 193 min, bill 581.07 | 451.57 $, 12.7 h, 191 min, bill 579.03 | 445.31 $, 12.3 h, 191 min, bill 572.82 || design 5 lowers the bill: 49.0% | 49.1% | 48.9% | 48.4%
16M, he is away  | 3,272.79 $, 122.8 h, 1,731 min, bill 4,426.56 | 3,272.79 $, 122.8 h, 1,733 min, bill 4,428.44 | 3,266.02 $, 122.4 h, 1,731 min, bill 4,420.24 | 3,220.20 $, 120.0 h, 1,736 min, bill 4,377.47 || design 5 lowers the bill: 69.2% | 69.2% | 69.1% | 68.8%`;
// shared-out.txt:428: the column with no skill's sums, n 0 and f 1
const LAZY = String.raw`
the lazy column, no skill's sums with n 0 and f 1 (5M with him there): through the rule alone 372.14 $, right 100.00% | refused: f 100.000% is over the logs' 99.903%, the one value a job's log gives, or under 0; n 0 is under 17.7: 5.0M tokens of work over 1 session(s) that each compact at 268050 tokens`;
// columns-out.txt:8-11, :15-18, :22-25, :29-32 (sha256 2c72e900123a799d)
const COLUMNS_OUT = {
  S1: String.raw`
No skill (the five off)                                    |     55.61 |    5.5 |    119 |    134.77 |  84.80% | in: 51.27 $, 307.5 min (waits 121.0), own 20.7%, n 5, f 0.0%, gave 12.7 min, his outside 41.0 | check-ins 6.7, look 70, fix 7.5
Light skill: no skill's sums, f 50%                        |     53.35 |    5.3 |    112 |    128.03 |  92.40% | in: 51.27 $, 307.5 min (waits 121.0), own 20.7%, n 5, f 50.0%, gave 12.7 min, his outside 41.0 | check-ins 6.5, look 67, fix 3.6
Heavy skill: superpowers, as many at one time as here      |     72.33 |    2.5 |     82 |    127.14 |  99.23% | in: 72.03 $, 150.1 min (waits 60.5), own 0.0%, n 6.41, f 97.4%, gave 8.2 min, his outside 58.3 | check-ins 3.0, look 24, fix 0.1
This skill (the five on)                                   |     34.90 |    2.8 |     91 |     95.28 |  98.10% | in: 34.54 $, 168.9 min (waits 112.6), own 0.0%, n 6.41, f 95.5%, gave 8.2 min, his outside 78.1 | check-ins 1.9, look 12, fix 0.2`,
  S2t: String.raw`
No skill (the five off)                                    |    398.65 |   32.9 |    832 |    953.59 |  87.00% | in: 372.14 $, 1,683.8 min (waits 363.0), own 31.1%, n 26, f 0.0%, gave 63.5 min, his outside 142.3 | check-ins 47.2, look 491, fix 198.9
Light skill: no skill's sums, f 50%                        |    384.94 |   30.4 |    713 |    860.09 |  93.50% | in: 372.14 $, 1,683.8 min (waits 363.0), own 31.1%, n 26, f 50.0%, gave 63.5 min, his outside 142.3 | check-ins 45.5, look 474, fix 96.1
Heavy skill: superpowers, as many at one time as here      |    341.66 |    5.5 |    185 |    465.28 |  99.00% | in: 339.82 $, 327.5 min (waits 60.5), own 2.5%, n 25.5, f 97.4%, gave 40.9 min, his outside 97.7 | check-ins 8.9, look 86, fix 2.0
This skill (the five on)                                   |    212.14 |    8.1 |    249 |    378.04 |  98.00% | in: 209.81 $, 479.9 min (waits 262.2), own 4.0%, n 25.5, f 95.5%, gave 40.9 min, his outside 191.5 | check-ins 7.3, look 54, fix 3.4`,
  S2a: String.raw`
No skill (the five off)                                    |    518.43 |   42.6 |    442 |    813.04 |  49.45% | in: 372.14 $, 1,683.8 min (waits 363.0), own 31.1%, n 26, f 0.0%, gave 63.5 min, his outside 149.8, returns 6 | check-ins 12.1, look 81, fix 210.8
Light skill: no skill's sums, f 50%                        |    433.27 |   34.2 |    300 |    633.12 |  74.72% | in: 372.14 $, 1,683.8 min (waits 363.0), own 31.1%, n 26, f 50.0%, gave 63.5 min, his outside 149.8, returns 6 | check-ins 10.1, look 61, fix 89.4
Heavy skill: superpowers, as many at one time as here      |    356.22 |    6.0 |     85 |    412.92 |  98.03% | in: 351.93 $, 351.1 min (waits 46.0), own 2.4%, n 25.5, f 97.4%, gave 40.9 min, his outside 58.5, returns 3 | check-ins 3.1, look 25, fix 1.7
This skill (the five on)                                   |    251.64 |    6.3 |     66 |    295.71 |  96.66% | in: 246.50 $, 366.1 min (waits 28.8), own 3.4%, n 25.5, f 95.5%, gave 40.9 min, his outside 30.2, returns 3 | check-ins 3.2, look 33, fix 2.8`,
  S3: String.raw`
No skill (the five off)                                    |  2,296.93 |  204.9 |  2,706 |  4,100.62 |  36.85% | in: 1,452.95 $, 6,431.6 min (waits 847.0), own 31.1%, n 86, f 0.0%, gave 203.3 min, his outside 349.6, returns 14 | check-ins 32.1, look 230, fix 2,126.3
Light skill: no skill's sums, f 50%                        |  1,779.96 |  145.2 |  1,335 |  2,669.96 |  68.42% | in: 1,452.95 $, 6,431.6 min (waits 847.0), own 31.1%, n 86, f 50.0%, gave 203.3 min, his outside 349.6, returns 14 | check-ins 24.9, look 154, fix 831.1
Heavy skill: superpowers, as many at one time as here      |  1,445.82 |   33.2 |    185 |  1,569.15 |  97.59% | in: 1,421.79 $, 1,944.6 min (waits 91.3), own 14.1%, n 107.34, f 97.4%, gave 130.7 min, his outside 91.6, returns 7 | check-ins 8.3, look 79, fix 14.6
This skill (the five on)                                   |  1,242.28 |   38.4 |    184 |  1,365.05 |  95.91% | in: 1,207.26 $, 2,213.3 min (waits 57.1), own 16.6%, n 107.34, f 95.5%, gave 130.7 min, his outside 68.5, returns 7 | check-ins 8.6, look 90, fix 25.8`,
};

// A block of the table: five rows (tokens USD, hours, his minutes, the bill, right at a check-in) by seven columns.
function tableBad(block, job, extra, label) {
  const rows = lines(block).map((l) => cells(l).slice(1).map(num));
  assert.equal(rows.length, 5);
  const bad = [];
  TABLE_COLUMNS.forEach(([name, o], i) => {
    const r = bill({ ...JOBS[job], ...o, ...extra });
    const at = `${label} ${job} ${name}`;
    cmp(bad, `${at} tokensUsd`, r.tokensUsd, rows[0][i], half(2));
    cmp(bad, `${at} hours`, r.time / 60, rows[1][i], half(1));
    cmp(bad, `${at} his minutes`, r.humanLoad, rows[2][i], half(0));
    cmp(bad, `${at} bill`, r.bill, rows[3][i], half(2));
    cmp(bad, `${at} right %`, r.rightAtCheckin * 100, rows[4][i], half(2));
  });
  return bad;
}
// The ledger's "design k off" lines of a job: on = with design 5 on, both = with design 5 off too.
function changes(job) {
  const out = {};
  for (const line of lines(CHANGES[job])) {
    const [, k, both] = line.match(/^design (\d) off(, design 5 off too)?/);
    const change = [num(line.match(/tokens ([+-][\d,.]+)/)[1]), num(line.match(/clock ([+-][\d,.]+)/)[1]), num(line.match(/\| his ([+-][\d,.]+)/)[1])];
    const rs = [...line.matchAll(/\(R ([+-][\d,.]+)/g)].map((m) => num(m[1]));
    out[k] ??= {};
    out[k][both ? 'both' : 'on'] = { change, r: rs };
  }
  return out;
}
const sized = () => lines(SIZED).map((line) => {
  const [, work, there, mark] = line.match(/^([\d.]+)M\s+(there|away)\s*\|\s*(\w+)/);
  const side = (name) => line.match(new RegExp(`${name}\\s+([\\d,.]+) \\$,\\s+([\\d,.]+) h,\\s+([\\d,]+) his min, bill\\s+([\\d,.]+)`)).slice(1).map(num);
  const before = line.match(/before the rule ([\d,.]+) against ([\d,.]+)/).slice(1).map(num);
  return {
    work: Number(work), there: there === 'there', mark: mark === 'between' ? null : mark,
    skill: side('this skill'), noskill: side('no skill'), before, d5: num(line.match(/design 5 alone off ([\d,.]+) \$/)[1]),
    lower: line.match(/lower: tokens (-?[\d.]+)%, time (-?[\d.]+)%, bill (-?[\d.]+)%/).slice(1).map(Number),
  };
});

// ---- the surface -------------------------------------------------------------------------------------------------------

describe('the exported names', () => {
  // calc-design.md 4.1. Wrong build: a name left out, or another value.
  test('the functions and constants of the form are there, the ledger\'s parts are not', () => {
    for (const name of ['bill', 'bills', 'termOf', 'workOf', 'keyOf', 'designsOf', 'cell', 'unsourced', 'refuse', 'rule']) need(name);
    assert.deepEqual(S.R_JOBS, JOBS);
    assert.deepEqual(S.RANGE, [0.2, 50]);
    assert.deepEqual(S.ONE_SESSION_SIZES, [0.2, 0.25, 0.43, 0.44, 0.54, 0.74, 0.82, 1, 1.33, 2, 3, 5, 16, 26, 26.4, 33.3, 50]);
    assert.deepEqual(S.DESIGN_IDS, IDS);
    assert.equal(S.F_PLAN, 0.9554);                                                     // shared-out.txt:2, this skill's
    assert.ok(Math.abs(S.F_LOGS - 0.999033) < 5e-6, `F_LOGS ${S.F_LOGS}`);              // the same line, by the logs
    assert.ok(S.RFIG, 'no RFIG');
    assert.equal(S.COLUMNS.noskill.base, '00000');
    assert.equal(S.COLUMNS.light.base, '00000');
    assert.equal(S.COLUMNS.heavy.base, '11111');
    assert.equal(S.COLUMNS.skill.base, null);
    for (const name of ['ledger', 'finish', 'sumsOf']) assert.equal(S[name], undefined, `${name} is exported`);
  });

  // calc-design.md 4.4: 14 values. Wrong build: a reading taken the other way round.
  test('PICKS holds the 14 readings as taken', () => {
    assert.deepEqual(S.PICKS, {
      interval: 30, checkinsOn: 'work', mainInN: true, nAlong: 'sum', fOff: 'zero', noskillLoss: 'stands', awayReturns: 'steps',
      wait: 60.5, own: 'ledger', net: true, held5: 'kept', m5Minutes: 'pass4', price5: 'B', oneSessionDrift: 'once',
    });
  });

  // calc-design.md 4.1: cell(at, src, kind, fixed)
  test('cell gives { at, src, kind, fixed }', () => {
    assert.deepEqual(need('cell')([1, 2, 3, 4], 'x.md:1', 'line'), { at: [1, 2, 3, 4], src: 'x.md:1', kind: 'line', fixed: false });
    assert.equal(S.cell([1, 2, 3, 4], 'x.md:1', 'guess', true).fixed, true);
  });

  // calc-design.md 6.1, 4.5, 6.4: the second count goes. Wrong build: compute kept beside bill.
  test('compute and its parts are no longer exported', () => {
    for (const name of ['compute', 'evaluate', 'resultOf', 'setupsWith', 'askedRate']) assert.equal(S[name], undefined, `${name} is still exported`);
  });

  // calc-design.md 6.1, 6.5 (keeps). The values are the base's at d93e8b1. Wrong build: REDONE rebuilt on other SETUPS.
  test('the pay trade and DESIGNS stay, number for number', () => {
    assert.equal(S.modelPrice(), 0.6895020000000001);
    assert.deepEqual(S.hourOf(40, S.modelPrice()), { tokens: 58.01288466168335, sessions: 5.743849966503302 });
    assert.deepEqual(S.questionsOf(40, S.modelPrice(), S.GUESS.SWITCH), {
      answer: { present: 1.94375, interrupt: 6.94375, presentTokens: 2.819063614028676, interruptTokens: 10.070674196739095 },
      questions: [
        { id: 'detail', risk: 1.1962997990756037, riskTokens: 1.7350200566141991, answer: 'guess' },
        { id: 'choice', risk: 5.159945573016445, riskTokens: 7.4835831846991665, answer: 'ask-present' },
        { id: 'direction', risk: 23.107929019955378, riskTokens: 33.513940525125925, answer: 'ask-interrupt' },
      ],
    });
    assert.equal(S.REDONE, 3.2796648749787547);
    assert.equal(S.A_MIN, 2.915625);
    assert.equal(S.GUESS.SWITCH, 7.5);
    assert.equal(S.GUESS.KEEP, 0.85);
    assert.deepEqual(S.SETUP_IDS, ['noskill', 'light', 'heavy', 'skill']);
    assert.deepEqual(S.DESIGNS.map((d) => d.id), IDS);
  });

  // calc-design.md 1 row 11, 2.1 (keeps): site\build.mjs takes no import from outside its files.
  test('calc-core.mjs has no import line', () => {
    const source = readFileSync(new URL('./calc-core.mjs', import.meta.url), 'utf8');
    const IMPORT = /^\s*import[\s{]/m;
    assert.match("export const a = 1;\nimport { b } from './b.mjs';", IMPORT); // the control: the same lookup finds one
    assert.match(source, /^export /m);
    assert.doesNotMatch(source, IMPORT);
  });
});

describe('the row and the arguments', () => {
  // 4.2. Wrong build: a field left out or renamed; `accuracy` kept.
  test('a row holds the fields of the form', () => {
    const r = bill({ work: 5, there: true, pay: 40 });
    const fields = ['setup', 'designs', 'work', 'there', 'pay', 'state', 'mark', 'lineBetween', 'why', ...FIGURES];
    for (const f of fields) assert.ok(f in r, `no field ${f}`);
    for (const f of ['usd', 'clock', 'waits', 'his', 'look', 'fix', 'sharedSwitch', 'n', 'f', 'gave', 'own', 'nWork', 'k1', 'capped']) assert.ok(f in r.parts, `no parts.${f}`);
    assert.deepEqual(
      [r.setup, r.designs, r.work, r.there, r.pay, r.state, r.mark, r.lineBetween, r.why, r.tokens],
      ['skill', '11111', 5, true, 40, 'ok', null, null, null, null],
    );
    assert.ok(Math.abs(r.humanUsd - (r.humanLoad * 40) / 60) < 1e-9);
    assert.ok(Math.abs(r.bill - (r.tokensUsd + r.humanUsd)) < 1e-9);
  });

  // 4.1: work 5, there true, pay 40, setup 'skill', designs on. Wrong build: another default.
  test('the defaults are 5M, him there, pay 40, this skill with the five on', () => {
    const want = bill({ work: 5, there: true, pay: 40, setup: 'skill' });
    assert.deepEqual(bill({}), want);
    assert.deepEqual(bill({ designs: {} }), want);
    const all = need('bills')({});
    assert.deepEqual([all.work, all.there, all.pay, all.designs], [5, true, 40, '11111']);
    assert.deepEqual(Object.keys(all.setups), ['noskill', 'light', 'heavy', 'skill']);
    assert.deepEqual(all.setups.skill, want);
    assert.deepEqual(all.setups.noskill, bill({ setup: 'noskill' }));
    assert.equal(all.setups.noskill.designs, '00000');
    assert.ok(Math.abs(all.setups.skill.bill - 378.04) <= half(2));
    assert.ok(Math.abs(all.setups.noskill.bill - 953.59) <= half(2));
  });

  // 4.1 `designs`: true or missing = on; they move the column whose base is null. Wrong build: no skill moves too.
  test('a switch moves this skill and no other column', () => {
    assert.deepEqual(bill({ setup: 'noskill', designs: off(3) }), bill({ setup: 'noskill' }));
    const one = bill({ designs: { compaction: false } });
    assert.equal(one.designs, '11011');
    assert.ok(Math.abs(one.bill - 440.17) <= half(2), `${one.bill}`);
    const all = need('bills')({ designs: off(3) });
    assert.equal(all.designs, '11011');
    assert.deepEqual(all.setups.skill, one);
    assert.ok(Math.abs(all.setups.noskill.bill - 953.59) <= half(2));
  });

  // 4.1 keyOf, designsOf: designs 1 to 5 in order. Wrong build: the digits reversed; a missing id read as off.
  test('keyOf and designsOf turn the ids into the 5 digits and back', () => {
    assert.equal(need('keyOf')({}), '11111');
    assert.equal(S.keyOf({ selfManaging: false }), '10111');
    assert.deepEqual(need('designsOf')('10110'), { division: true, selfManaging: false, compaction: true, direction: true, planFiles: false });
    for (const key of KEYS) assert.equal(S.keyOf(S.designsOf(key)), key);
  });

  // 4.1 and 8: throws RangeError or TypeError. Wrong build: '5' or 1 coerced; 0 work billed; a pick's typo ignored.
  test('a wrong argument or a pick name it does not hold throws', () => {
    need('bill');
    assert.equal(bill({ work: 5 }).state, 'ok');
    const bad = [{ work: '5' }, { work: 0 }, { work: -1 }, { work: NaN }, { there: 1 }, { there: 'yes' }, { pay: -1 }, { pay: '40' }, { pay: NaN }, { setup: 'nope' }, { picks: { nope: 1 } }, { picks: { Interval: 15 } }];
    for (const o of bad) assert.throws(() => bill(o), wrongArgument, `bill(${Object.entries(o).map(([k, v]) => `${k}: ${typeof v === 'number' ? v : JSON.stringify(v)}`)}) did not throw`);
    need('bills');
    for (const o of [{ work: 0 }, { there: 'x' }, { picks: { nope: 1 } }]) assert.throws(() => S.bills(o), wrongArgument, JSON.stringify(o));
    need('termOf');
    for (const o of [{ design: 'nope' }, { design: 'division', work: -1 }, { design: 'division', picks: { nope: 1 } }]) assert.throws(() => S.termOf(o), wrongArgument, JSON.stringify(o));
  });

  // 4.1 "What throws": an argument name the function does not hold throws a TypeError that names it. bill holds work,
  // there, pay, setup, designs, picks; bills all but setup; termOf work, there, picks, design. Wrong build: the name
  // dropped with no word and the default billed; one list of names for the three.
  test('an argument name bill, bills or termOf does not hold throws a TypeError that names it', () => {
    assert.equal(bill({ work: 5, there: true, pay: 40, setup: 'skill', designs: {}, picks: {} }).state, 'ok');
    assert.ok(need('bills')({ work: 5, there: true, pay: 40, designs: {}, picks: {} }).setups.skill);
    assert.equal(need('termOf')({ work: 5, there: true, picks: {}, design: 'division' }).state, 'ok');
    const calls = [
      ['bill', { designs5: { planFiles: false } }, 'designs5'],
      ['bill', { Work: 5 }, 'Work'],
      ['bills', { wrk: 5 }, 'wrk'],
      ['bills', { setup: 'noskill' }, 'setup'],
      ['termOf', { design: 'division', pay: 40 }, 'pay'],
      ['termOf', { design: 'division', designs: {} }, 'designs'],
    ];
    for (const [fn, o, name] of calls) {
      assert.throws(() => S[fn](o), (e) => e instanceof TypeError && e.message.includes(name), `${fn}(${JSON.stringify(o)})`);
    }
  });

  // 4.1 `o.pay`: 0 or more. Wrong build: `pay || 40`.
  test('pay 0 is a pay: the bill is the tokens', () => {
    const r = bill({ pay: 0 });
    assert.equal(r.pay, 0);
    assert.equal(r.humanUsd, 0);
    assert.equal(r.bill, r.tokensUsd);
    assert.ok(Math.abs(r.bill - 212.14) <= half(2), `${r.bill}`);
  });
});

describe('the states at the four jobs', () => {
  // calc-design.md 5: the 32 states x 4 jobs to 1e-6. Wrong build: a table of the cells of section 5 with no ledger.
  const MAP = { tokensUsd: 'usdRule', time: 'clockRule', humanLoad: 'hisAll', bill: 'bill', rightAtCheckin: 'right', checkins: 'k', again: 'again', redo: 'redo' };
  const PARTS = { usd: 'usd', clock: 'clock', waits: 'waits', his: 'his', look: 'look', fix: 'fixNet', sharedSwitch: 'sharedSw', f: 'f', gave: 'G', own: 'own', n: 'n', nWork: 'nWork', k1: 'k1' };
  for (const job of JOB_NAMES) {
    test(`32 states at ${job}, every field`, () => {
      const bad = [];
      for (const key of KEYS) {
        const want = STATES[job][key];
        const r = bill({ ...JOBS[job], designs: designsOfKey(key) });
        same(bad, `${key} state`, r.state, 'ok');
        same(bad, `${key} designs`, r.designs, key);
        for (const [field, name] of Object.entries(MAP)) cmp(bad, `${key} ${field}`, r[field], want[name], 1e-6);
        for (const [field, name] of Object.entries(PARTS)) cmp(bad, `${key} parts.${field}`, r.parts?.[field], want[name], 1e-6);
        same(bad, `${key} parts.capped`, r.parts?.capped, want.hisCapped);
        cmp(bad, `${key} humanUsd`, r.humanUsd, (want.hisAll * 40) / 60, 1e-6);
      }
      none(bad);
    });
  }

  // 4.3: COLUMNS.noskill is the state 00000.
  test('the no skill column is the state with the five off', () => {
    const bad = [];
    for (const job of JOB_NAMES) {
      const r = bill({ ...JOBS[job], setup: 'noskill' });
      same(bad, `${job} designs`, r.designs, '00000');
      for (const [field, name] of Object.entries(MAP)) cmp(bad, `${job} ${field}`, r[field], STATES[job]['00000'][name], 1e-6);
    }
    none(bad);
  });

  // calc-design.md 5, shared-out.txt:350-414: the table he reads.
  for (const job of JOB_NAMES) {
    test(`the printed table at ${job}`, () => none(tableBad(TABLE[job], job, {}, '')));
  }

  // shared.md 22: --pay moves the bill and no other field. shared-out-pay10.txt, -pay100.txt.
  test('pay moves bill and humanUsd and no other field', () => {
    const bad = [];
    for (const pay of [10, 100]) {
      lines(BILLS_AT_PAY[pay]).forEach((line, j) => {
        const wants = cells(line).slice(1).map(num);
        TABLE_COLUMNS.forEach(([name, o], i) => {
          const at = `pay ${pay} ${JOB_NAMES[j]} ${name}`;
          const r = bill({ ...JOBS[JOB_NAMES[j]], ...o, pay });
          cmp(bad, `${at} bill`, r.bill, wants[i], half(2));
          cmp(bad, `${at} humanUsd`, r.humanUsd, (r.humanLoad * pay) / 60, 1e-9);
          const { pay: p1, humanUsd: u1, bill: b1, ...rest } = r;
          const { pay: p2, humanUsd: u2, bill: b2, ...at40 } = bill({ ...JOBS[JOB_NAMES[j]], ...o });
          try { assert.deepEqual(rest, at40); } catch { bad.push(`${at}: a field other than pay, humanUsd and bill moved`); }
        });
      });
    }
    none(bad);
  });
});

describe('a design off against the level (termOf, SPEC-16 R2)', () => {
  // shared-out.txt:357-425, first line of each pair. Wrong build: termOf returns R's figure as the change
  // (design 2's clock with him away, design 3's clock), or takes the difference after the rule.
  for (const job of JOB_NAMES) {
    test(`change at ${job} is the state with the design off less the level, before the rule`, () => {
      const want = changes(job);
      const bad = [];
      IDS.forEach((design, i) => {
        const k = i + 1;
        const t = need('termOf')({ ...JOBS[job], design });
        same(bad, `design ${k} design`, t.design, design);
        same(bad, `design ${k} state`, t.state, 'ok');
        same(bad, `design ${k} work`, t.work, JOBS[job].work);
        same(bad, `design ${k} there`, t.there, JOBS[job].there);
        const [usd, clock, his] = want[k].on.change;
        cmp(bad, `design ${k} change.tokensUsd`, t.change?.tokensUsd, usd, half(k === 5 ? 4 : 3));
        cmp(bad, `design ${k} change.time`, t.change?.time, clock, half(2));
        cmp(bad, `design ${k} change.humanLoad`, t.change?.humanLoad, his, half(1));
      });
      none(bad);
    });
  }

  // shared-out.txt:357-425 (R's figure in brackets) and :512 (the 6 gaps of 48 cells).
  test('own is R\'s figure, and gap is null but in the 6 cells the ledger names', () => {
    const GAPS = { 'S1 3 time': 0.01, 'S2t 3 time': 0.05, 'S2a 2 time': -28.727, 'S2a 3 time': 0.06, 'S3 2 time': -57.011, 'S3 3 time': 0.24 };
    const bad = [];
    for (const job of JOB_NAMES) {
      const want = changes(job);
      for (const k of [1, 2, 3, 4]) {
        const t = need('termOf')({ ...JOBS[job], design: IDS[k - 1] });
        ['tokensUsd', 'time', 'humanLoad'].forEach((field, i) => {
          const at = `${job} ${k} ${field}`;
          cmp(bad, `${at} own`, t.own?.[field], want[k].on.r[i], half(field === 'humanLoad' ? 1 : 2));
          const gap = GAPS[`${job} ${k} ${field}`];
          if (gap === undefined) same(bad, `${at} gap`, t.gap?.[field], null);
          else cmp(bad, `${at} gap`, t.gap?.[field], gap, 0.0011);
        });
      }
      same(bad, `${job} design 5 own`, S.termOf({ ...JOBS[job], design: 'planFiles' }).own, null);
    }
    none(bad);
  });

  // shared-out.txt:358-424, second line of each pair: parts of two bills. Wrong build: design 5's paths kept
  // when it is off (design 4's his minutes: -122.9 at 5M there, not -86.9).
  test('with design 5 off too, the state before the rule moves as the ledger prints it', () => {
    const bad = [];
    for (const job of JOB_NAMES) {
      const want = changes(job);
      const level = bill({ ...JOBS[job], designs: off(5) }).parts;
      for (const k of [1, 2, 3, 4]) {
        const p = bill({ ...JOBS[job], designs: off(k, 5) }).parts;
        const [usd, clock, his] = want[k].both.change;
        cmp(bad, `${job} ${k} parts.usd`, p.usd - level.usd, usd, half(3));
        cmp(bad, `${job} ${k} parts.clock`, p.clock - level.clock, clock, half(2));
        cmp(bad, `${job} ${k} parts.his`, p.his - level.his, his, half(1));
      }
    }
    none(bad);
  });

  // 4.1 and 8: own and gap null at a job that is not one of R's four, change given; outside, state 'outside'.
  test('off R\'s four jobs own and gap are null and change is given; outside the range the state says so', () => {
    for (const job of [{ work: 3, there: true }, { work: 16, there: true }, { work: 1, there: false }]) {
      const t = need('termOf')({ ...job, design: 'division' });
      assert.equal(t.state, 'ok');
      assert.equal(t.own, null, `own at ${job.work}M`);
      assert.equal(t.gap, null, `gap at ${job.work}M`);
      const level = bill(job).parts;
      const p = bill({ ...job, designs: off(1) }).parts;
      assert.ok(Math.abs(t.change.tokensUsd - (p.usd - level.usd)) < 1e-6, `change.tokensUsd at ${job.work}M`);
      assert.ok(Math.abs(t.change.time - (p.clock - level.clock)) < 1e-6, `change.time at ${job.work}M`);
      assert.ok(Math.abs(t.change.humanLoad - (p.his - level.his)) < 1e-6, `change.humanLoad at ${job.work}M`);
    }
    assert.equal(S.termOf({ work: 0.19, there: true, design: 'division' }).state, 'outside');
    assert.equal(S.termOf({ work: 51, there: false, design: 'planFiles' }).state, 'outside');
  });
});

describe('a job of another size (SPEC-16 B3: 0.2M and 26M)', () => {
  // shared-out.txt:248-270. Wrong build: R's four rows only, or a table with no ledger behind.
  const R_SIZE = (row) => (row.there ? row.work === 1 || row.work === 5 : row.work === 5 || row.work === 16);
  const SIDES = [['skill', {}], ['noskill', { setup: 'noskill' }]];
  test('tokens, before and after the rule, design 5 alone off and the mark', () => {
    const rows = sized();
    assert.equal(rows.length, 23);
    const bad = [];
    for (const row of rows) {
      const job = { work: row.work, there: row.there };
      const at = `${row.work}M ${row.there ? 'there' : 'away'}`;
      SIDES.forEach(([side, o], i) => {
        const r = bill({ ...job, ...o });
        same(bad, `${at} ${side} state`, r.state, 'ok');
        same(bad, `${at} ${side} mark`, r.mark, row.mark);
        cmp(bad, `${at} ${side} tokensUsd`, r.tokensUsd, row[side][0], half(2));
        cmp(bad, `${at} ${side} parts.usd`, r.parts?.usd, row.before[i], half(2));
      });
      cmp(bad, `${at} design 5 off tokensUsd`, bill({ ...job, designs: off(5) }).tokensUsd, row.d5, half(2));
    }
    none(bad);
  });

  test('hours, his minutes and the bill', () => {
    const bad = [];
    for (const row of sized()) {
      const at = `${row.work}M ${row.there ? 'there' : 'away'}`;
      for (const [side, o] of SIDES) {
        const r = bill({ work: row.work, there: row.there, ...o });
        const [, hours, minutes, usd] = row[side];
        // The bill of no skill holds the correcting on what he gave, so it has that gap too: 0.26 USD at most (0.43M)
        const loose = side === 'noskill' && row.work < 1;
        cmp(bad, `${at} ${side} hours`, r.time / 60, hours, loose ? 0.1 + half(1) : half(1));
        cmp(bad, `${at} ${side} his minutes`, r.humanLoad, minutes, loose ? 6 + half(0) : half(0));
        cmp(bad, `${at} ${side} bill`, r.bill, usd, R_SIZE(row) ? half(2) : loose ? 0.27 : 0.011);
      }
    }
    none(bad);
  });

  // shared-out.txt:248-270, "lower": this skill under no skill. Time on the four lines from 0.25M to 0.54M may differ by 0.2 of
  // a point, since what he gave comes from cells there (calc-design.md, decision 4), on top of the half printed digit.
  test('how far this skill is under no skill: tokens, time, the bill', () => {
    const bad = [];
    for (const row of sized()) {
      const skill = bill({ work: row.work, there: row.there });
      const none_ = bill({ work: row.work, there: row.there, setup: 'noskill' });
      const loose = [0.25, 0.43, 0.44, 0.54].includes(row.work);
      ['tokensUsd', 'time', 'bill'].forEach((f, i) => cmp(bad, `${row.work}M ${row.there ? 'there' : 'away'} ${f} lower %`,
        ((none_[f] - skill[f]) / none_[f]) * 100, row.lower[i], (loose ? { tokensUsd: 0, time: 0.2, bill: 0.4 }[f] : 0) + half(1)));
    }
    none(bad);
  });

  // shared-out.txt:511. Wrong build: the rows' line between kept sizes (131.56 at 2.001M, 171.59 at 2.5M).
  test('between two kept runs one session lies on their line: no skill at 2M to 3M', () => {
    const bad = [];
    for (const [work, usd, between] of [[2, 127.47, null], [2.001, 127.56, [2, 3]], [2.5, 167.6, [2, 3]], [3, 207.72, null]]) {
      const r = bill({ work, setup: 'noskill' });
      cmp(bad, `${work}M parts.usd`, r.parts?.usd, usd, half(2));
      same(bad, `${work}M lineBetween`, JSON.stringify(r.lineBetween), JSON.stringify(between));
    }
    none(bad);
  });

  // 4.2 lineBetween: only with design 1 off, at no kept size. Wrong build: set for every job off R's rows.
  test('lineBetween names the two kept sizes around the job, with design 1 off', () => {
    const at = (o) => bill(o).lineBetween;
    assert.deepEqual(at({ work: 4, setup: 'noskill' }), [3, 5]);
    assert.deepEqual(at({ work: 10, setup: 'noskill' }), [5, 16]);
    assert.deepEqual(at({ work: 40, there: false, setup: 'noskill' }), [33.3, 50]);
    assert.deepEqual(at({ work: 2.5, designs: off(1) }), [2, 3]);
    assert.equal(at({ work: 33.3, setup: 'noskill' }), null);
    assert.equal(at({ work: 2.5 }), null);
    assert.equal(at({ work: 2.5, designs: off(5) }), null);
  });

  // 4.2 mark: null between R's two rows of its kind, the rows with it.
  test('the mark is null from row to row of the kind, below and above outside them', () => {
    const bad = [];
    for (const [work, there, mark] of [[0.999, true, 'below'], [1, true, null], [1.33, true, null], [5, true, null], [5.001, true, 'above'], [16, true, 'above'],
      [4, false, 'below'], [5, false, null], [10, false, null], [16, false, null], [16.001, false, 'above']]) {
      same(bad, `${work}M ${there ? 'there' : 'away'}`, bill({ work, there }).mark, mark);
    }
    none(bad);
  });

  // RANGE [0.2, 50], 8. Wrong build: `<` for `<=` at an end; a figure past the range; a throw past the range.
  test('0.2M and 50M have figures; past them the row is outside with null figures and a reason', () => {
    for (const work of [0.2, 50]) {
      for (const there of [true, false]) {
        for (const o of [{}, { setup: 'noskill' }]) assert.equal(bill({ work, there, ...o }).state, 'ok', `${work}M`);
      }
    }
    for (const [work, there] of [[0.19, true], [0.1999, false], [50.001, true], [51, false]]) {
      for (const o of [{}, { setup: 'noskill' }, { designs: off(1) }]) {
        const r = bill({ work, there, ...o });
        assert.equal(r.state, 'outside', `${work}M`);
        assert.equal(r.mark, 'outside', `${work}M`);
        assert.ok(typeof r.why === 'string' && r.why.length > 0, `${work}M has no reason`);
        for (const f of FIGURES) assert.equal(r[f], null, `${work}M ${f}`);
      }
    }
  });

  // [17450] and 8: no NaN in a row, no 0% right; shared-out.txt:434 has 8.27% as the lowest at the four jobs.
  test('over the 32 states and nine sizes no row holds NaN and no row prints 0% right', () => {
    const bad = [];
    for (const work of [0.2, 0.43, 1, 3, 5, 10, 16, 26, 50]) {
      for (const there of [true, false]) {
        for (const key of KEYS) {
          const r = bill({ work, there, designs: designsOfKey(key) });
          const at = `${work}M ${there ? 'there' : 'away'} ${key}`;
          same(bad, `${at} state`, r.state, 'ok');
          bad.push(...badNumbers(r, at));
          if (!(r.rightAtCheckin >= 0.00005 && r.rightAtCheckin <= 1)) bad.push(`${at} right ${r.rightAtCheckin}`);
          if (!(r.bill > 0)) bad.push(`${at} bill ${r.bill}`);
        }
      }
    }
    none(bad);
  });

  // shared-out.txt:574-582. Wrong build: main's compactions on the straight line under R's first row (the fourth pass).
  test('with him there under 1M main compacts by its calls: this skill at nine sizes', () => {
    const rows = lines(MAIN_SMALL).slice(0, -1).map((line) => {
      const c = line.split('|').map((x) => x.trim());
      const [, tokens, hours, minutes, usd] = c[1].match(/: ([\d.]+) \$, ([\d.]+) h, (\d+) min, bill ([\d.]+)$/).map(Number);
      return { work: parseFloat(c[0]), tokens, hours, minutes, usd, noskill: Number(c[3]), lower: num(c[4].split(',')[0]) };
    });
    assert.equal(rows.length, 9);
    const bad = [];
    for (const w of rows) {
      const r = bill({ work: w.work, there: true });
      const none_ = bill({ work: w.work, there: true, setup: 'noskill' });
      const at = `${w.work}M`;
      same(bad, `${at} state`, r.state, 'ok');
      cmp(bad, `${at} tokensUsd`, r.tokensUsd, w.tokens, half(2));
      cmp(bad, `${at} hours`, r.time / 60, w.hours, half(1));
      cmp(bad, `${at} his minutes`, r.humanLoad, w.minutes, half(0));
      cmp(bad, `${at} bill`, r.bill, w.usd, w.work === 1 ? half(2) : 0.011);
      const loose = w.work > 0.2 && w.work < 0.7;   // what he gave no skill: cells in the function there
      cmp(bad, `${at} no skill's bill`, none_.bill, w.noskill, w.work === 1 ? half(2) : loose ? 0.27 : 0.011);
      cmp(bad, `${at} bill lower %`, ((none_.bill - r.bill) / none_.bill) * 100, w.lower, (loose ? 0.4 : 0) + half(1));
    }
    none(bad);
  });

  // shared.md 23 item 4, shared-out.txt:579-580: main's first compaction falls at 0.703M with him there. Wrong build: no
  // step (a straight line).
  test('with him there main\'s first compaction is a step: 56.66 at 0.7M, 70.6 at 0.74M', () => {
    const at = (work) => bill({ work, there: true }).bill;
    assert.ok(Math.abs(at(0.7) - 56.66) <= 0.011, `0.7M: ${at(0.7)}`);
    assert.ok(Math.abs(at(0.74) - 70.6) <= 0.011, `0.74M: ${at(0.74)}`);
    assert.ok(at(0.704) - at(0.702) > 7, `no step at 0.703M: ${at(0.702)} to ${at(0.704)}`);
  });

  // shared-out.txt:583; his calls are 80 per 1M with him away, so the first compaction of main falls at 0.879M. Wrong
  // build: the fourth pass's line (33.89 at 0.5M, 49.95 at 0.8M); 100 calls per 1M with him away too (the step at 0.703M).
  test('with him away main compacts first at 0.879M: the bill at 0.5M, 0.8M, 1M and 3M', () => {
    const rows = [...lines(MAIN_SMALL).at(-1).matchAll(/([\d.]+)M k [\d.]+ \(line [\d.]+\), bill ([\d.]+)/g)];
    assert.equal(rows.length, 4);
    const at = (work) => bill({ work, there: false }).bill;
    const bad = [];
    for (const [, work, usd] of rows) cmp(bad, `${work}M bill`, at(Number(work)), Number(usd), 0.5);
    none(bad);
    assert.ok(at(0.88) - at(0.878) > 3, `no step at 0.879M: ${at(0.878)} to ${at(0.88)}`);
  });

  // shared-out.txt:510, shared.md 23 item 3: with him away there is no cap; at 0.2M this skill's row has 11.8 minutes of
  // his on a clock of 11.4, design 5 alone off 12.6 on 12.1. Wrong build: the cap with him away too; main still
  // compacting at 0.2M.
  test('with him away his time may pass the job\'s clock: this skill and design 5 off at 0.2M', () => {
    for (const [o, his, clock] of [[{}, 11.8, 11.4], [{ designs: off(5) }, 12.6, 12.1]]) {
      const r = bill({ work: 0.2, there: false, ...o });
      assert.ok(r.humanLoad > r.time, `his ${r.humanLoad} on a clock of ${r.time}`);
      assert.ok(Math.abs(r.humanLoad - his) <= 0.5 + half(1) && Math.abs(r.time - clock) <= 0.5 + half(1), `his ${r.humanLoad} for ${his}, clock ${r.time} for ${clock}`);
    }
  });

  // calc-design.md 1 row 10 (N11), shared-out.txt:509: with him there the cap binds at 11100, 0.2M.
  test('with him there his time is never over the job\'s clock', () => {
    const bad = [];
    for (const work of [0.2, 0.25, 0.5, 1, 2, 5, 16, 50]) {
      for (const key of KEYS) {
        const r = bill({ work, there: true, designs: designsOfKey(key) });
        if (!(r.humanLoad <= r.time + 1e-6)) bad.push(`${work}M ${key}: his ${r.humanLoad} on a clock of ${r.time}`);
      }
    }
    none(bad);
  });
});

describe('the rule of his check-ins by itself', () => {
  // shared.md 22 (lines 1 to 9), shared-out.txt:515-542: values in, values out. Wrong build: check-ins counted on the
  // clock with the waits; the larger of own and rho added; k1 not at least 1; sw 7.5 under an interval of 20; the waits
  // taken times the work done again.
  const columns = () => lines(RULE).map((line) => {
    const [name, i, o] = line.split('|');
    const given = i.replace(/^\s*in:/, '').split(',').map((s) => s.trim());
    const [usd, clock, waits, own, n, f, G] = given.slice(0, 7).map(Number);
    const v = { usd, clock, waits, own, n, f, G, I: 30 };
    if (given[7] !== '-') v.returns = Number(given[7]);
    const [k1, k, c, right, again, tokens, after, look, fix] = o.replace(/^\s*out:/, '').split(',').map(num);
    return { name: name.trim(), v, want: { k1, k, c, right, again, tokens, after, look, fix } };
  });
  test('the ledger\'s 28 columns, in and out', () => {
    const all = columns();
    assert.equal(all.length, 28);
    const bad = [];
    for (const { name, v, want } of all) {
      const r = need('rule')(v);
      // the inputs are the ledger's printed, rounded values: each tolerance holds that rounding
      cmp(bad, `${name} k1`, r.k1, want.k1, 0.002);
      cmp(bad, `${name} k`, r.k, want.k, 0.002);
      cmp(bad, `${name} c`, r.c, want.c, 0.002);
      cmp(bad, `${name} right %`, r.right * 100, want.right, 0.002);
      cmp(bad, `${name} lost`, r.lost, 1 - want.right / 100, 0.00002);
      cmp(bad, `${name} again %`, r.again * 100, want.again, 0.003);
      cmp(bad, `${name} factor`, r.factor, 1 / (1 - want.again / 100), 0.0001);
      cmp(bad, `${name} usd`, r.usd, want.tokens, 0.02);
      cmp(bad, `${name} clock`, r.clock, want.after, 0.2);
      cmp(bad, `${name} look`, r.look, want.look, 0.02);
      cmp(bad, `${name} fix`, r.fix, want.fix, 0.05);
    }
    none(bad);
  });

  // shared.md 22 line 7: sw = 7.5 with him away or at I of 20 or more; else 7.5 / (64 / 6).
  test('the switch of a look is 7.5 minutes from an interval of 20, less under it, 7.5 with him away', () => {
    const v = { usd: 100, clock: 600, waits: 0, own: 0.1, n: 10, f: 0.5, G: 20 };
    const short = 7.5 / (64 / 6);
    for (const [o, sw] of [[{ I: 30 }, 7.5], [{ I: 20 }, 7.5], [{ I: 19 }, short], [{ I: 15 }, short], [{ I: 15, returns: 3 }, 7.5]]) {
      const r = need('rule')({ ...v, ...o });
      assert.ok(Math.abs(r.sw - sw) < 1e-9, `${JSON.stringify(o)}: sw ${r.sw}`);
      assert.ok(Math.abs(r.look - r.k * (sw + 186.6 / 64)) < 1e-9, `${JSON.stringify(o)}: look ${r.look}`);
    }
  });

  // shared.md 22 line 9 (the fifth pass): in a wait for him no session works, so no work done again lies in a wait; with
  // him away the waits handed in are 0. Wrong build: the whole clock times the factor (the fourth pass).
  test('the waits stand once in the clock after the rule', () => {
    const v = { usd: 100, clock: 600, waits: 200, own: 0, n: 30, f: 0, G: 40, I: 30 };
    for (const [given, work, waits] of [[v, 400, 200], [{ ...v, waits: 0, returns: 3 }, 600, 0]]) {
      const r = need('rule')(given);
      assert.ok(r.factor > 1.1, `factor ${r.factor}: the input does not separate`);
      assert.ok(Math.abs(r.clock - (work * r.factor + waits + r.fix)) < 1e-9, `clock ${r.clock}, work ${work}, factor ${r.factor}, fix ${r.fix}`);
    }
  });

  // shared.md 22 line 1: k1 = max(1, ...) with him there. Line 4: m(c) is 0 at c = 0.
  test('one check-in at least, and no compaction loses nothing', () => {
    const short = need('rule')({ usd: 1, clock: 3, waits: 0, own: 0, n: 0, f: 0, G: 2, I: 30 });
    assert.equal(short.k1, 1);
    assert.equal(short.right, 1);
    assert.equal(short.again, 0);
    assert.equal(short.usd, 1);
    assert.equal(short.fix, 0);
  });
});

// SPEC-16 R4, design 5's count: step 14's locking tests written again from it. calculate-held.test.mjs locks `held` and
// `accuracy` of `compute`, which goes: the share right is now what a row has at a check-in, and the loss moves money.
describe('design 5\'s count (SPEC-16 R4, in place of calculate-held.test.mjs)', () => {
  // "With no human looking ... 0.85 to the power of the compactions, 3.9% at the 20 of a 5M job". One check-in, the job's end.
  test('with no human looking the losses multiply: 3.9% right after 20 compactions', () => {
    const r = need('rule')({ usd: 100, clock: 500, waits: 0, own: 0, n: 20, f: 0, G: 40, I: 1e9 });
    assert.equal(r.k1, 1);
    assert.ok(Math.abs(r.right - 0.85 ** 20) < 1e-12, `right ${r.right}`);
    assert.ok(Math.abs(r.right * 100 - 3.9) <= half(1), `right ${r.right}`);
  });

  // "about once in 30 minutes of the sessions' work, under this skill as under the others", and "the loss multiplies
  // from one check-in to the next and no further". Wrong build: a loss over the whole job; check-ins counted with the
  // waits; a second rule for one column.
  test('at every size each row\'s share right is the loss since the last check-in and no further', () => {
    const bad = [];
    for (const work of [0.2, 1, 3, 5, 10, 16, 26, 50]) {
      for (const there of [true, false]) {
        for (const key of KEYS) {
          const r = bill({ work, there, designs: designsOfKey(key) });
          const p = r.parts;
          const at = `${work}M ${there ? 'there' : 'away'} ${key}`;
          if (!p) { bad.push(`${at}: no figures`); continue; }
          if (there) cmp(bad, `${at} k1`, p.k1, Math.max(1, ((p.clock - p.waits) * (1 - p.own)) / 30), 1e-6);
          cmp(bad, `${at} right`, r.rightAtCheckin, p.f + (1 - p.f) * 0.85 ** (p.n / p.k1), 1e-9);
          if (key[4] === '0') same(bad, `${at} f with design 5 off`, p.f, 0);
          else same(bad, `${at} f with the plan files`, p.f, S.F_PLAN);
        }
      }
    }
    none(bad);
  });

  // "his time to correct follows how wrong the session is and goes into the bill at his pay".
  test('the more a session has lost the longer he corrects it, and design 5 off costs money at each of the four jobs', () => {
    const v = { usd: 100, clock: 600, waits: 0, own: 0, n: 30, G: 40, I: 30 };
    const fix = [0, 0.5, 0.999].map((f) => need('rule')({ ...v, f }).fix);
    assert.ok(fix[0] > fix[1] && fix[1] > fix[2] && fix[2] > 0, `fix ${fix}`);
    for (const job of JOB_NAMES) {
      const on = bill(JOBS[job]);
      const without = bill({ ...JOBS[job], designs: off(5) });
      assert.ok(without.humanLoad > on.humanLoad, `${job} his minutes: ${without.humanLoad} against ${on.humanLoad}`);
      assert.ok(without.bill > on.bill, `${job} bill: ${without.bill} against ${on.bill}`);
      for (const r of [on, without]) assert.ok(Math.abs(r.bill - r.tokensUsd - (r.humanLoad * 40) / 60) < 1e-9, `${job} bill`);
    }
  });
});

describe('what the function refuses of a column', () => {
  // shared-out.txt:427-431. Wrong build: no guard, so the lazy column prints 100% right at no cost.
  const cls = { file: true, readAgain: true };
  test('the lazy column is refused with the ledger\'s two reasons', () => {
    const reasons = lines(LAZY)[0].split('| refused: ')[1].split('; ');
    assert.equal(reasons.length, 2);
    assert.deepEqual(need('refuse')({ f: 1, n: 0 }, 5e6), reasons);
  });

  test('a lawful f and n pass, at their ends too', () => {
    const refuse = need('refuse');
    assert.deepEqual(refuse({ f: 0, n: 100 }, 5e6), []);
    assert.deepEqual(refuse({ f: 0.5, n: 100, cls }, 5e6), []);
    assert.deepEqual(refuse({ f: S.F_PLAN, n: 100, cls }, 5e6), []);
    assert.deepEqual(refuse({ f: S.F_LOGS, n: 100, cls }, 5e6), []);
    assert.deepEqual(refuse({ f: STATES.S2t['11111'].f, n: 25.5, cls }, 5e6), []);
    assert.deepEqual(refuse({ f: 0, n: 17.66 }, 5e6), []);
  });

  test('one bad value is one refusal: f over the logs\', f with no file, n under the job\'s', () => {
    const refuse = need('refuse');
    assert.equal(refuse({ f: S.F_LOGS + 0.0001, n: 100, cls }, 5e6).length, 1);
    assert.equal(refuse({ f: 0.5, n: 100 }, 5e6).length, 1);
    assert.equal(refuse({ f: 0, n: 17.64 }, 5e6).length, 1);
  });

  test('the seven inputs a review found let through', () => {
    const refuse = need('refuse');
    const inputs = [
      ['n Infinity', { f: 0, n: Infinity }, 5e6],
      ['f a string', { f: '0.5', n: 100, cls }, 5e6],
      ['class fields "no"', { f: 0.5, n: 100, cls: { file: 'no', readAgain: 'no' } }, 5e6],
      ['n 0 with 1,000 sessions', { f: 0, n: 0, sessions: 1000 }, 5e6],
      ['n -0.25 at 0.2M', { f: 0, n: -0.25 }, 2e5],
      ['W 0', { f: 0, n: 100 }, 0],
      ['f 0, no class, 19 sessions', { f: 0, n: 0, sessions: 19 }, 5e6],
    ];
    for (const [name, col, W] of inputs) assert.ok(refuse(col, W).length >= 1, `${name}: not refused`);
  });

  // shared.md 22 (the scope) and 26.2 item 3; shared-out.txt:431, no skill's values at 5M with one changed. Wrong build:
  // f and n looked at alone (the fourth pass), so a column the rule has no figure for is billed.
  const noSkill = () => { const s = STATES.S2t['00000']; return { f: s.f, n: s.n, usd: s.usd, clock: s.clock, waits: s.waits, own: s.own }; };
  test('own of 1 or over, waits over the clock, tokens under 0 and a clock that is no number are refused', () => {
    const refuse = need('refuse');
    assert.deepEqual(refuse(noSkill(), 5e6), []);
    for (const over of [{ own: 1 }, { own: 1.2 }, { waits: 5000 }, { usd: -100 }, { clock: 'x' }]) {
      assert.ok(refuse({ ...noSkill(), ...over }, 5e6).length >= 1, `${JSON.stringify(over)}: not refused`);
    }
  });

  // The ends: usd over 0, a clock over its waits, waits 0 or more, own from 0 to under 1. Wrong build: `<` for `<=`.
  test('usd 0, a clock equal to its waits and waits or own under 0 are refused; own 0 and waits 0 are not', () => {
    const refuse = need('refuse');
    for (const over of [{ own: 0 }, { waits: 0 }]) assert.deepEqual(refuse({ ...noSkill(), ...over }, 5e6), [], JSON.stringify(over));
    for (const over of [{ usd: 0 }, { waits: noSkill().clock }, { waits: -1 }, { own: -0.01 }]) {
      assert.ok(refuse({ ...noSkill(), ...over }, 5e6).length >= 1, `${JSON.stringify(over)}: not refused`);
    }
  });

  // shared-out.txt:432: 0 of the ledger's 128 states refused with their usd, clock, waits and own. The control: the
  // same call with f 1 is refused.
  test('none of the ledger\'s 128 states is refused with its own usd, clock, waits and own', () => {
    const refuse = need('refuse');
    const given = (s) => ({ f: s.f, n: s.n, cls, usd: s.usd, clock: s.clock, waits: s.waits, own: s.own });
    const bad = [];
    for (const job of JOB_NAMES) {
      for (const key of KEYS) {
        const reasons = refuse(given(STATES[job][key]), JOBS[job].work * 1e6);
        if (reasons.length) bad.push(`${job} ${key}: ${reasons.join('; ')}`);
      }
    }
    none(bad);
    assert.ok(refuse({ ...given(STATES.S1['11111']), f: 1 }, 1e6).length >= 1, 'the control');
  });
});

// A column written by hand in the shape of calc-design.md 4.3.
const cellAt = (at, fixed = false) => ({ at, src: 'columns.md:143', kind: 'guess', fixed });
const cell4 = (v, fixed) => cellAt([v, v, v, v], fixed);
const column = (over = {}) => ({ id: 'hand', name: 'Hand', base: '00000', reference: null, heavyOn: '', out: [], add: {}, set: {}, claims: { file: false, readAgain: false }, ...over });
// calc-design.md 4.3: light is base '00000', set.f 0.5, the class of a file read again claimed.
const handLight = () => column({ set: { f: cell4(0.5) }, claims: { file: true, readAgain: true } });
const columnRows = (job) => Object.fromEntries(lines(COLUMNS_OUT[job]).map((line) => {
  const c = cells(line);
  return [c[0].split(/ \(|:/)[0], c.slice(1, 6).map(num)];
}));
function columnBad(bad, at, r, [tokens, hours, minutes, usd, right]) {
  same(bad, `${at} state`, r.state, 'ok');
  cmp(bad, `${at} tokensUsd`, r.tokensUsd, tokens, half(2));
  cmp(bad, `${at} hours`, r.time / 60, hours, half(1));
  cmp(bad, `${at} his minutes`, r.humanLoad, minutes, half(0));
  cmp(bad, `${at} bill`, r.bill, usd, half(2));
  cmp(bad, `${at} right %`, r.rightAtCheckin * 100, right, half(2));
}

describe('a column handed in', () => {
  // 4.3, [17527]: a column goes through the same rule. columns-out.txt's light rows. Wrong build: a second rule.
  test('a light column written by hand prints the light rows of columns-out.txt', () => {
    const bad = [];
    for (const job of JOB_NAMES) {
      const r = bill({ ...JOBS[job], setup: handLight() });
      same(bad, `${job} setup`, r.setup, 'column');
      same(bad, `${job} designs`, r.designs, '00000');
      columnBad(bad, job, r, columnRows(job)['Light skill']);
    }
    none(bad);
  });

  // 4.3 add, set: the cell of the job, in the order 1M there, 5M there, 5M away, 16M away.
  test('add and set take the cell of the job', () => {
    JOB_NAMES.forEach((job, i) => {
      const want = STATES[job]['00000'];
      const col = column({
        add: { usd: cellAt([1, 2, 3, 4]), clockOff: cellAt([10, 20, 30, 40]), waits: cellAt([5, 6, 7, 8]), his: cellAt([11, 12, 13, 14]), n: cellAt([1, 2, 3, 4]) },
        set: { gave: cellAt([21, 22, 23, 24]) },
      });
      const p = bill({ ...JOBS[job], setup: col }).parts;
      assert.ok(p, `${job}: no figures`);
      const near = (got, w, name) => assert.ok(Math.abs(got - w) < 1e-6, `${job} ${name}: ${got} for ${w}`);
      near(p.usd, want.usd + i + 1, 'usd');
      near(p.clock, want.clock + 10 * (i + 1) + 5 + i, 'clock');
      near(p.waits, want.waits + 5 + i, 'waits');
      near(p.his, want.his + 11 + i, 'his');
      near(p.n, want.n + i + 1, 'n');
      near(p.gave, 21 + i, 'gave');
    });
  });

  // 4.3 out: the ten names of hisBy. Wrong build: a name ignored, or another term taken out.
  test('out takes one term of his minutes out, by each of the ledger\'s ten names', () => {
    const bad = [];
    const names = Object.keys(STATES.S2t['11111'].hisBy);
    assert.equal(names.length, 10);
    for (const job of JOB_NAMES) {
      const want = STATES[job]['11111'];
      for (const name of names) {
        const r = bill({ ...JOBS[job], setup: column({ base: '11111', out: [name], claims: { file: true, readAgain: true } }) });
        cmp(bad, `${job} out ${name}`, r.parts?.his, want.his - want.hisBy[name], 1e-6);
      }
    }
    none(bad);
  });

  // 4.3 fixed: does not grow with the job. 3M there lies between two rows; 10M is above, by the 5M row per 1M.
  test('a fixed cell does not grow past R\'s rows, another grows per 1M', () => {
    const added = (work, fixed) => bill({ work, setup: column({ add: { his: cell4(10, fixed) } }) }).parts.his - bill({ work, setup: 'noskill' }).parts.his;
    assert.ok(Math.abs(added(10, true) - 10) < 1e-6, `fixed at 10M: ${added(10, true)}`);
    assert.ok(Math.abs(added(10, false) - 20) < 1e-6, `not fixed at 10M: ${added(10, false)}`);
    assert.ok(Math.abs(added(3, true) - 10) < 1e-6, `fixed at 3M: ${added(3, true)}`);
    assert.ok(Math.abs(added(3, false) - 10) < 1e-6, `not fixed at 3M: ${added(3, false)}`);
  });

  // 4.3 (the design's mend F6): under a name of add or set stands a cell, or a list of cells whose values add, each with
  // its own fixed. Wrong build: a list read as one cell or as its first cell.
  test('a list of cells is the one cell of their sum at R\'s four jobs', () => {
    const lists = column({
      add: { usd: [cell4(3, true), cell4(7)], his: [cellAt([1, 2, 3, 4], true), cellAt([10, 20, 30, 40])] },
      set: { waits: [cell4(20, true), cell4(10)] },
    });
    const ones = column({ add: { usd: cell4(10), his: cellAt([11, 22, 33, 44]) }, set: { waits: cell4(30) } });
    assert.deepEqual(need('unsourced')(lists), []);
    JOB_NAMES.forEach((job, i) => {
      const r = bill({ ...JOBS[job], setup: lists });
      assert.equal(r.state, 'ok', `${job}: ${r.why}`);
      assert.deepEqual(r, bill({ ...JOBS[job], setup: ones }), job);
      const base = STATES[job]['00000'];
      assert.ok(Math.abs(r.parts.usd - base.usd - 10) < 1e-6, `${job} usd ${r.parts.usd}`);
      assert.ok(Math.abs(r.parts.his - base.his - 11 * (i + 1)) < 1e-6, `${job} his ${r.parts.his}`);
      assert.ok(Math.abs(r.parts.waits - 30) < 1e-6, `${job} waits ${r.parts.waits}`);
    });
  });

  // 4.3, [17527]: the list is for a sum that is part once a job and part growing. Past R's rows of the kind the growing
  // cell goes per 1M and the fixed one stands. Wrong build: one flag for the sum (32 or 16 for 22 at 10M there).
  test('outside the four jobs each cell of a list grows or stands by its own flag', () => {
    const parts = (work, there, over) => {
      const r = bill({ work, there, setup: column(over) });
      assert.equal(r.state, 'ok', `${work}M: ${r.why}`);
      return r.parts;
    };
    const add = { add: { his: [cell4(10, true), cell4(6)] } };
    for (const [work, there, want] of [[10, true, 22], [0.5, true, 13], [3, true, 16], [40, false, 25], [2.5, false, 13]]) {
      const got = parts(work, there, add).his - bill({ work, there, setup: 'noskill' }).parts.his;
      assert.ok(Math.abs(got - want) < 1e-6, `${work}M ${there ? 'there' : 'away'}: ${got} added for ${want}`);
    }
    const waits = parts(10, true, { set: { waits: [cell4(20, true), cell4(10)] } }).waits;
    assert.ok(Math.abs(waits - 40) < 1e-6, `waits at 10M there: ${waits}`);
  });

  // 4.2 and 4.3: `values: null` waits; the figures are null.
  test('a column whose values wait is open', () => {
    const r = bill({ setup: { ...handLight(), values: null } });
    assert.equal(r.state, 'open');
    assert.ok(typeof r.why === 'string' && r.why.length > 0);
    for (const f of FIGURES) assert.equal(r[f], null, f);
  });

  // 8, 9, cases of so:428: a row 'refused' with the reasons. Wrong build: the light column passes with no class.
  test('a column the ledger refuses has no figure', () => {
    const noClass = column({ set: { f: cell4(0.5) } });
    const lazy = column({ set: { n: cell4(0), f: cell4(1) }, claims: { file: true, readAgain: true } });
    for (const col of [noClass, lazy]) {
      const r = bill({ setup: col });
      assert.equal(r.state, 'refused');
      for (const f of FIGURES) assert.equal(r[f], null, f);
    }
    assert.match(bill({ setup: lazy }).why, /n 0 is under 17\.7/);
    assert.match(bill({ setup: lazy }).why, /is over the logs' 99\.903%/);
  });

  // 4.1 unsourced, 4.3, 9. Wrong build: a number with no source billed.
  test('a cell with no source, no kind, not 4 numbers or a name the ledger does not hold is refused', () => {
    const unsourced = need('unsourced');
    const good = column({ add: { usd: cell4(1) } });
    assert.deepEqual(unsourced(good), []);
    assert.equal(bill({ setup: good }).state, 'ok');
    const bad = [
      ['a bare list', { add: { usd: [1, 1, 1, 1] } }],
      ['no src', { add: { usd: { at: [1, 1, 1, 1], kind: 'guess', fixed: false } } }],
      ['no kind', { add: { usd: { at: [1, 1, 1, 1], src: 'x.md:1', fixed: false } } }],
      ['3 numbers', { add: { usd: cellAt([1, 1, 1]) } }],
      ['a sum the ledger does not hold', { add: { nonsense: cell4(1) } }],
      ['a term the ledger does not hold', { out: ['m9_nothing'] }],
      ['a list with one cell of no source', { add: { usd: [cell4(1), { at: [1, 1, 1, 1], kind: 'guess', fixed: false }] } }],
      ['an empty list', { add: { usd: [] } }],
    ];
    for (const [name, over] of bad) {
      const col = column(over);
      assert.ok(unsourced(col).length >= 1, `${name}: not listed`);
      const r = bill({ setup: col });
      assert.equal(r.state, 'refused', name);
      assert.equal(r.bill, null, name);
    }
  });

  // 4.3 the order in bill: open, unsourced, the job, the rule, refuse.
  test('open goes before unsourced, unsourced before the job, the job before refuse', () => {
    const bare = { add: { usd: [1, 1, 1, 1] } };
    assert.equal(bill({ work: 0.1, setup: { ...column(bare), values: null } }).state, 'open');
    assert.equal(bill({ work: 0.1, setup: column(bare) }).state, 'refused');
    assert.equal(bill({ work: 0.1, setup: column({ set: { f: cell4(0.5) } }) }).state, 'outside');
  });
});

describe('a pick turned gives the other reading (SPEC-16 R9)', () => {
  const reading = (label) => {
    const line = lines(READINGS).find((l) => cells(l)[0] === label);
    assert.ok(line, `no reading line ${label}`);
    return cells(line).slice(1).map((c) => c.split(/[/;]/).map(num));
  };
  // design 5's line: tokens, time, his minutes and bill lower with design 5; right at a check-in without it.
  const lineBad = (label, picks) => {
    const want = reading(label);
    const bad = [];
    JOB_NAMES.forEach((job, j) => {
      const on = bill({ ...JOBS[job], picks });
      const without = bill({ ...JOBS[job], designs: off(5), picks });
      ['tokensUsd', 'time', 'humanLoad', 'bill'].forEach((f, i) => cmp(bad, `${job} ${f} lower %`, ((without[f] - on[f]) / without[f]) * 100, want[j][i], half(1)));
      cmp(bad, `${job} right without it %`, without.rightAtCheckin * 100, want[j][4], half(1));
    });
    return bad;
  };
  // Wrong build of each: the pick ignored, so the line as taken comes back.
  const TURNS = [
    ['The picks together', {}],
    ['2a other: 6 and 14 returns with this skill too', { awayReturns: 'stages' }],
    // the ledger has one reading of a wait cut to 30: his check-ins are counted on the clock then (shared-out.txt:464,
    // :467), so the pick alone and the pick with checkinsOn 'clock' print one line
    ['2b other: a wait cut to 30 minutes', { wait: 30 }],
    ['2b other: a wait cut to 30 minutes', { wait: 30, checkinsOn: 'clock' }],
    ['2c other: own 0', { own: 'zero' }],
    ['2c other: J1 with design 3, in USD', { own: 'j1' }],
    ['2c other: J1 as its share of W', { own: 'j1W' }],
    ['n without main\'s compactions (the third pass)', { mainInN: false }],
    ['the compactions along one chain', { nAlong: 'chain' }],
    ['his check-ins on the clock, waits included (the third pass)', { checkinsOn: 'clock' }],
    ['f, the other end: design 5 as its own cost alone', { fOff: 'ownCost' }],
    ['his acts not netted', { net: false }],
    ['the second pass\'s form of model 5\'s minutes', { m5Minutes: 'pass2' }],
  ];
  for (const [label, picks] of TURNS) {
    test(`${JSON.stringify(picks)}: ${label}`, () => none(lineBad(label, picks)));
  }

  // shared-out-int15.txt: the whole table at an interval of 15.
  for (const job of JOB_NAMES) {
    test(`{"interval":15}: the table at ${job}`, () => none(tableBad(TABLE_INT15[job], job, { picks: { interval: 15 } }, 'interval 15')));
  }

  // shared-out.txt:451-452, reading B: no skill's loss ends at his check-ins. This skill does not move.
  test('noskillLoss checkins moves no skill alone', () => {
    const picks = { noskillLoss: 'checkins' };
    const want = { S1: [44.10, 288, 103, 112.67], S2t: [274.73, 1476, 619, 687.51], S2a: [357.28, 1767, 342, 585.36], S3: [1582.12, 8488, 1960, 2888.56] };
    const bad = [];
    for (const job of JOB_NAMES) {
      const r = bill({ ...JOBS[job], setup: 'noskill', picks });
      cmp(bad, `${job} tokensUsd`, r.tokensUsd, want[job][0], half(2));
      cmp(bad, `${job} time`, r.time, want[job][1], half(0));
      cmp(bad, `${job} his minutes`, r.humanLoad, want[job][2], half(0));
      cmp(bad, `${job} bill`, r.bill, want[job][3], half(2));
      cmp(bad, `${job} this skill's bill`, bill({ ...JOBS[job], picks }).bill, STATES[job]['11111'].bill, 1e-6);
    }
    none(bad);
  });

  // shared-out.txt:471-478: design 5's paths that count a held step go with design 1 and with design 4 off.
  // Per job: tokens USD, hours, his minutes, bill; then termOf's change (USD, clock, his).
  test('held5 pass3 moves design 1 off and design 4 off, not the level', () => {
    const picks = { held5: 'pass3' };
    const want = {
      1: { S1: [38.8, 4.3, 120, 118.68, 4.112, 87.85, -6.3], S2t: [275.32, 22.2, 543, 637.38, 64.46, 841.74, -19], S2a: [321.16, 21.7, 76, 371.83, 68.025, 900.57, -6.9], S3: [1254.14, 87.4, 209, 1393.74, 15.15, 2853.85, -15.1] },
      4: { S1: [42.62, 1.4, 58, 81.13, 7.776, -83.34, -50.5], S2t: [287.06, 7.4, 250, 453.55, 75.555, -40.37, -98.9], S2a: [294.39, 7.6, 89, 353.77, 41.877, 78.92, 23.1], S3: [1403.28, 49.1, 235, 1560.17, 156.469, 623.29, 53.7] },
    };
    const bad = [];
    for (const job of JOB_NAMES) {
      cmp(bad, `${job} the level`, bill({ ...JOBS[job], picks }).bill, STATES[job]['11111'].bill, 1e-6);
      for (const k of [1, 4]) {
        const [tokens, hours, minutes, usd, cUsd, cClock, cHis] = want[k][job];
        const r = bill({ ...JOBS[job], designs: off(k), picks });
        cmp(bad, `${job} design ${k} off tokensUsd`, r.tokensUsd, tokens, half(2));
        cmp(bad, `${job} design ${k} off hours`, r.time / 60, hours, half(1));
        cmp(bad, `${job} design ${k} off his minutes`, r.humanLoad, minutes, half(0));
        cmp(bad, `${job} design ${k} off bill`, r.bill, usd, half(2));
        const t = need('termOf')({ ...JOBS[job], design: IDS[k - 1], picks });
        cmp(bad, `${job} design ${k} change.tokensUsd`, t.change?.tokensUsd, cUsd, half(3));
        cmp(bad, `${job} design ${k} change.time`, t.change?.time, cClock, half(2));
        cmp(bad, `${job} design ${k} change.humanLoad`, t.change?.humanLoad, cHis, half(1));
      }
    }
    none(bad);
  });

  // shared-out.txt:493-496, second column: held5 pass3 leaves R2's part of ledger-2 in the state with design 5 off.
  test('held5 pass3 leaves design 2\'s part in when design 5 is off', () => {
    const bad = [];
    lines(R2_STAYS).forEach((line, j) => {
      const job = JOB_NAMES[j];
      const [tokens, hours, minutes, usd] = cells(line)[2].match(/^([\d,.]+) \$, ([\d,.]+) h, ([\d,]+) min, bill ([\d,.]+)$/).slice(1).map(num);
      const r = bill({ ...JOBS[job], designs: off(5), picks: { held5: 'pass3' } });
      cmp(bad, `${job} tokensUsd`, r.tokensUsd, tokens, half(2));
      cmp(bad, `${job} hours`, r.time / 60, hours, half(1));
      cmp(bad, `${job} his minutes`, r.humanLoad, minutes, half(0));
      cmp(bad, `${job} bill`, r.bill, usd, half(2));
    });
    none(bad);
  });

  // shared-out.txt:449 and :455-460: the three picks the ledger labels the third pass, together.
  const THIRD_PICKS = { held5: 'pass3', checkinsOn: 'clock', mainInN: false };
  test('the third pass\'s three picks together give its design 5 line', () => none(lineBad('the third pass\'s forms together', THIRD_PICKS)));
  test('the third pass\'s three picks together give its bills', () => {
    const bad = [];
    const columns = [['this skill', {}], ['design 1 off', { designs: off(1) }], ['design 4 off', { designs: off(4) }], ['design 5 off', { designs: off(5) }], ['no skill', { setup: 'noskill' }]];
    lines(THIRD).forEach((line, j) => {
      const wants = cells(line).slice(1).map(num);
      columns.forEach(([name, o], i) => cmp(bad, `${JOB_NAMES[j]} ${name} bill`, bill({ ...JOBS[JOB_NAMES[j]], ...o, picks: THIRD_PICKS }).bill, wants[i], half(2)));
    });
    none(bad);
  });

  // calc-design.md:282: price5 'A' and oneSessionDrift 'beside' turned. Tokens before the rule as the ledger prints the
  // two readings (shared-out.txt:37, :93, :149, :204 at price A; :36, :92, :148, :203 beside); the two bills at 5M there
  // are a review's run of the function (review-calc-design.md F13). Wrong build: the pick held and not read.
  test('price5 "A" turned: this skill\'s tokens at the four jobs and its bill at 5M there', () => {
    const picks = { price5: 'A' };
    const want = { S1: 33.33, S2t: 206.4, S2a: 245.94, S3: 1206.47 };
    const bad = [];
    for (const job of JOB_NAMES) cmp(bad, `${job} parts.usd`, bill({ ...JOBS[job], picks }).parts.usd, want[job], half(2));
    cmp(bad, '5M there bill', bill({ ...JOBS.S2t, picks }).bill, 374.60, half(2));
    none(bad);
  });
  test('oneSessionDrift "beside" turned: no skill\'s tokens at the four jobs and its bill at 5M there', () => {
    const picks = { oneSessionDrift: 'beside' };
    const want = { S1: 55.17, S2t: 387.41, S2a: 387.41, S3: 1528.84 };
    const bad = [];
    for (const job of JOB_NAMES) {
      cmp(bad, `${job} no skill parts.usd`, bill({ ...JOBS[job], setup: 'noskill', picks }).parts.usd, want[job], half(2));
      cmp(bad, `${job} this skill parts.usd`, bill({ ...JOBS[job], picks }).parts.usd, STATES[job]['11111'].usd, 1e-6);
    }
    cmp(bad, '5M there no skill bill', bill({ ...JOBS.S2t, setup: 'noskill', picks }).bill, 987.76, half(2));
    none(bad);
  });

  // 4.4: the two picks with no printed design 5 line are names the function holds; the values as taken turn nothing.
  test('the values as taken turn nothing, and price5 and oneSessionDrift are held', () => {
    assert.deepEqual(bill({ picks: S.PICKS }), bill({}));
    for (const picks of [{ price5: 'A' }, { oneSessionDrift: 'beside' }]) assert.equal(bill({ picks }).state, 'ok', JSON.stringify(picks));
  });

  // 4.1 bills(o) takes picks too.
  test('bills hands the picks to its rows', () => {
    const picks = { checkinsOn: 'clock' };
    const all = need('bills')({ picks });
    assert.deepEqual(all.setups.skill, bill({ picks }));
    assert.ok(Math.abs(all.setups.skill.bill - 437.81) <= half(2), `${all.setups.skill.bill}`);
    assert.ok(Math.abs(all.setups.noskill.bill - 1031.12) <= half(2), `${all.setups.noskill.bill}`);
  });
});

describe('the job of a log (workOf)', () => {
  // 4.1, decision 8: the W with W x (1 + the share of work done again at W) = content.
  const redo = (job, setup) => STATES[job][setup === 'skill' ? '11111' : '00000'].redo;
  const back = (work, share, setup, there) => {
    const got = need('workOf')(work * (1 + share), setup, there);
    assert.ok(Math.abs(got - work) < 1e-6, `${setup} ${there ? 'there' : 'away'}: ${got} for ${work}M`);
  };
  test('at R\'s four jobs the content of a job gives the job back, under both setups', () => {
    for (const setup of ['skill', 'noskill']) for (const job of JOB_NAMES) back(JOBS[job].work, redo(job, setup), setup, JOBS[job].there);
  });

  // decision 8: a line between R's rows of the kind, the nearest row's share outside them.
  test('between the rows the share lies on their line, outside them it is the nearest row\'s', () => {
    for (const setup of ['skill', 'noskill']) {
      back(3, (redo('S1', setup) + redo('S2t', setup)) / 2, setup, true);
      back(10, redo('S2a', setup) + ((redo('S3', setup) - redo('S2a', setup)) * 5) / 11, setup, false);
      back(16, redo('S2t', setup), setup, true);
      back(2, redo('S2a', setup), setup, false);
    }
  });

  // 4.5: the sample's 36.235M of content under this skill.
  test('36.235M of content is 25.176M of work with him there, 16.351M away', () => {
    const workOf = need('workOf');
    assert.ok(Math.abs(workOf(36.235, 'skill', true) - 25.176) <= half(3), `${workOf(36.235, 'skill', true)}`);
    assert.ok(Math.abs(workOf(36.235, 'skill', false) - 16.351) <= half(3), `${workOf(36.235, 'skill', false)}`);
  });

  // 8: content too small still gives the work; bill at it is outside.
  test('a content outside the range gives a work that bill calls outside', () => {
    const work = need('workOf')(0.01, 'skill', true);
    assert.ok(work > 0 && work < 0.01, `${work}`);
    assert.equal(bill({ work }).state, 'outside');
  });

  test('a wrong argument throws', () => {
    need('workOf');
    for (const a of [['1', 'skill', true], [0, 'skill', true], [-1, 'skill', true], [1, 'heavy', true], [1, 'skill', 'yes']]) {
      assert.throws(() => S.workOf(...a), wrongArgument, JSON.stringify(a));
    }
  });
});

// calc-design.md 4.1 and 4.5, page-names.md:19: a log's content is the tokens its sessions took in, less a start of
// 37292 a session and 27904 a compaction, in million tokens; null at 0 or less.
describe('the content of a log\'s job (contentOf)', () => {
  test('the two sizes are exported: 37292 a session\'s start, 27904 after a compaction', () => {
    assert.equal(S.START_TOKENS, 37292);
    assert.equal(S.AFTER_COMPACTION_TOKENS, 27904);
  });

  // Wrong build: the two sizes swapped; one start whatever the sessions; tokens in place of millions.
  test('contentOf takes each session\'s start and each compaction\'s context off the tokens, in millions', () => {
    const contentOf = need('contentOf');
    for (const [fresh, sessions, compactions, want] of [[10000000, 3, 7, 9.692796], [1000000, 1, 0, 0.962708], [37293, 1, 0, 0.000001]]) {
      const got = contentOf({ fresh, sessions, compactions });
      assert.ok(Math.abs(got - want) < 1e-12, `${fresh}, ${sessions}, ${compactions}: ${got} for ${want}`);
    }
  });

  // Wrong build: `< 0` for `<= 0`, so a content of 0 reaches workOf, which throws; a negative content.
  test('a log no larger than its sessions\' starts and compaction contexts has null content', () => {
    const contentOf = need('contentOf');
    for (const [fresh, sessions, compactions] of [[37292, 1, 0], [102488, 2, 1], [100, 1, 0], [0, 1, 0]]) {
      assert.equal(contentOf({ fresh, sessions, compactions }), null, `${fresh}, ${sessions}, ${compactions}`);
    }
  });

  // fresh: a finite number of 0 or more; sessions: a whole number of 1 or more; compactions: a whole number of 0 or more.
  test('a fresh or a count outside its range throws RangeError', () => {
    const contentOf = need('contentOf');
    const good = { fresh: 1000000, sessions: 2, compactions: 1 };
    assert.equal(typeof contentOf(good), 'number');
    const outside = [['fresh', -1], ['fresh', NaN], ['fresh', Infinity], ['fresh', '1000000'], ['fresh', undefined],
      ['sessions', 0], ['sessions', 1.5], ['sessions', '2'], ['sessions', undefined], ['compactions', -1], ['compactions', 0.5], ['compactions', NaN]];
    for (const [name, value] of outside) assert.throws(() => contentOf({ ...good, [name]: value }), RangeError, `${name} ${String(value)}`);
  });

  // 4.1 "What throws".
  test('an argument name contentOf does not hold throws a TypeError that names it', () => {
    const contentOf = need('contentOf');
    assert.throws(() => contentOf({ fresh: 1000000, sessions: 1, compactions: 0, agents: 2 }), (e) => e instanceof TypeError && e.message.includes('agents'));
  });

  // calc-design.md bar 19, decision 8: the sample's first drawn session, 36,235,080 tokens, 81 sessions, 88
  // compactions; the work is the W with W x (1 + redo at W) = content, the redo from the ledger's states.
  test('the sample\'s counts give 30.758876 of content: 21.371M of work with him there, 14.359M away', () => {
    const content = need('contentOf')({ fresh: 36235080, sessions: 81, compactions: 88 });
    assert.ok(Math.abs(content - 30.758876) < 1e-9, `content ${content}`);
    for (const [there, work] of [[true, 21.371], [false, 14.359]]) {
      const got = need('workOf')(content, 'skill', there);
      assert.ok(Math.abs(got - work) <= half(3), `${there ? 'there' : 'away'}: ${got} for ${work}`);
    }
  });
});

// page-names.md section 1, "contentOf's two lists": a start comes off a log at most as large as the log holds it.
// starts holds one first context a session that has a reply, afters one a first reply after a compaction. With a list
// the tokens taken off are the sum of min(its size, x) over it, in place of count x size; each list is optional. The
// sizes are read from the module: START_TOKENS for starts, AFTER_COMPACTION_TOKENS for afters.
describe('contentOf with its lists starts and afters', () => {
  const base = { fresh: 1000000, sessions: 3, compactions: 4 };
  // the content is `tokens` in millions
  const near = (got, tokens, what) => assert.ok(Math.abs(got - tokens / 1e6) < 1e-12, `${what}: ${got} for ${tokens / 1e6}`);
  // a list, the count it stands for, its size, and what the other count still takes off the base
  const LISTS = [
    ['starts', 'sessions', () => S.START_TOKENS, () => base.compactions * S.AFTER_COMPACTION_TOKENS],
    ['afters', 'compactions', () => S.AFTER_COMPACTION_TOKENS, () => base.sessions * S.START_TOKENS],
  ];
  for (const [name, count, size, rest] of LISTS) {
    const call = (values) => need('contentOf')({ ...base, [name]: values });
    // the control of each throwing case: the same call takes a lawful list, 0 among its values
    const taken = () => assert.equal(typeof call([1000, 0]), 'number');

    // Wrong build: a value over the size taken off whole; a list as long as the count thrown out.
    test(`${name}: values that all reach the size give the result of the call without the list`, () => {
      const at = size();
      const values = Array.from({ length: base[count] }, (_, i) => [at, at + 1, 10 * at][i % 3]);
      near(call(values), need('contentOf')(base) * 1e6, JSON.stringify(values));
    });

    // Wrong build: the size taken off whatever the list holds; the smaller of the two sums, not of each pair.
    test(`${name}: one value under the size takes that value off in place of the size`, () => {
      const at = size();
      const values = Array.from({ length: base[count] }, () => 10 * at);
      values[1] = 20000;
      near(call(values), base.fresh - ((base[count] - 1) * at + 20000) - rest(), JSON.stringify(values));
    });

    // Wrong build: a place the list does not fill counted at the size; an empty list read as no list.
    test(`${name}: a list shorter than ${count} takes off the sum over the list alone, an empty list nothing`, () => {
      near(call([20000]), base.fresh - 20000 - rest(), '[20000]');
      near(call([]), base.fresh - rest(), '[]');
    });

    test(`${name}: a list that is no array throws RangeError`, () => {
      taken();
      for (const values of [1000, '1000', { 0: 1000, length: 1 }, {}, true]) {
        assert.throws(() => call(values), RangeError, `${name}: ${JSON.stringify(values)}`);
      }
    });

    // Wrong build: the first value alone looked at; a string or null taken as a number.
    test(`${name}: a list that holds a value that is no finite number throws RangeError`, () => {
      taken();
      for (const bad of [NaN, Infinity, '1000', null, undefined]) {
        assert.throws(() => call([1000, bad]), RangeError, `${name}: [1000, ${typeof bad} ${String(bad)}]`);
      }
    });

    test(`${name}: a list that holds a value under 0 throws RangeError, and a value of 0 takes nothing off`, () => {
      near(call([0]), base.fresh - rest(), '[0]');
      for (const values of [[1000, -1], [-0.5]]) assert.throws(() => call(values), RangeError, `${name}: ${JSON.stringify(values)}`);
    });

    // Wrong build: the length held against the other count, or against none.
    test(`${name}: a list longer than ${count} throws RangeError`, () => {
      const of = (n, length) => need('contentOf')({ fresh: 1000000, sessions: 5, compactions: 5, [count]: n, [name]: Array(length).fill(1000) });
      assert.equal(typeof of(2, 2), 'number');
      assert.throws(() => of(2, 3), RangeError, `${count} 2, 3 values`);
      const least = count === 'sessions' ? 1 : 0;
      assert.throws(() => of(least, least + 1), RangeError, `${count} ${least}, ${least + 1} values`);
    });

    // Wrong build: an argument that is there as undefined thrown out as no array, or read as an empty list.
    test(`${name}: a list handed in as undefined is a call without the list`, () => {
      near(call(undefined), need('contentOf')(base) * 1e6, 'undefined');
    });

    // Wrong build: null read as a call without the list, by `??` or `== null`.
    test(`${name}: a list handed in as null is no array and throws RangeError`, () => {
      taken();
      assert.throws(() => call(null), RangeError, `${name}: null`);
    });
  }

  // By hand, with the sizes 37292 and 27904. fresh 1,000,000; 3 sessions, the third with no reply; 2 compactions.
  // starts [100000, 30000]: 100,000 is over 37,292 and takes 37,292 off; 30,000 takes itself: 67,292.
  // afters [20000, 30000]: 20,000 takes itself; 30,000 is over 27,904 and takes 27,904 off: 47,904.
  // content = (1,000,000 - 67,292 - 47,904) / 1,000,000 = 0.884804.
  test('both lists in one call: each takes off its own values, none over its own size', () => {
    const got = need('contentOf')({ fresh: 1000000, sessions: 3, compactions: 2, starts: [100000, 30000], afters: [20000, 30000] });
    near(got, 1000000 - (S.START_TOKENS + 30000) - (20000 + S.AFTER_COMPACTION_TOKENS), 'both lists');
  });

  // 2 sessions, 1 compaction, starts [20000, 0], afters [10000]: 30,000 tokens come off, and 102,488 without the lists.
  // Wrong build: null decided on count x size; `< 0` for `<= 0`.
  test('with both lists the content is null where the difference is 0 or less, and a number one token above', () => {
    const at = (fresh) => need('contentOf')({ fresh, sessions: 2, compactions: 1, starts: [20000, 0], afters: [10000] });
    for (const fresh of [30000, 29999, 0]) assert.equal(at(fresh), null, `${fresh}`);
    near(at(30001), 1, '30001');
  });
});

// shared.md:778: the rule's scope is a column with usd over 0, a clock over its waits, own under 1, f from 0 to
// 0.999033 and n from 0 up; a column outside is refused. Since the ledger's fifth pass `refuse` looks at usd, the clock
// and own too, and `bill` hands them in. Wrong build: a column outside the scope billed.
describe('the rule\'s scope', () => {
  const sums = STATES.S2t['00000'];
  // 5M with him there: the state 00000 with one sum moved by a cell; -1 keeps it inside, the other value leaves it
  const CASES = [
    ['usd over 0', 'usd', -1, -(sums.usd + 1)],
    ['a clock over its waits', 'clockOff', -1, -(sums.clock - sums.waits + 1)],
    ['own under 1', 'ownUsd', 1, sums.usd - sums.ownUsd + 1],
  ];
  for (const [name, sum, inside, outside] of CASES) {
    test(`${name}: a column outside is refused, one inside is billed`, () => {
      assert.equal(bill({ setup: column({ add: { [sum]: cell4(inside) } }) }).state, 'ok');
      const r = bill({ setup: column({ add: { [sum]: cell4(outside) } }) });
      assert.equal(r.state, 'refused');
      for (const f of FIGURES) assert.equal(r[f], null, f);
    });
  }
});

// These wait for the light and heavy cells in COLUMNS; the rest of the file does not.
describe('the light and the heavy column', () => {
  const NAMES = [['light', 'Light skill'], ['heavy', 'Heavy skill']];
  // columns.md 5, columns-out.txt. Wrong build: no skill's sums for light; heavy heavy on clock and his time too.
  for (const [id, name] of NAMES) {
    test(`the ${id} column prints columns-out.txt at the four jobs`, () => {
      const bad = [];
      for (const job of JOB_NAMES) {
        const r = need('bills')(JOBS[job]).setups[id];
        same(bad, `${job} setup`, r.setup, id);
        columnBad(bad, `${job} ${id}`, r, columnRows(job)[name]);
        const direct = bill({ ...JOBS[job], setup: id });
        same(bad, `${job} bill({setup}) bill`, direct.bill, r.bill);
      }
      none(bad);
    });
  }

  // SPEC-16 R11: the author's two figures at 5M of work with him there, the five designs on. Wrong build: one f for the two
  // columns (99.96% each); the two the other way round; a heavy column refused since its f is over this skill's.
  test('right at a check-in at 5M with him there: 99% under the heavy skill, 98% under this skill', () => {
    const { heavy, skill } = need('bills')({ ...JOBS.S2t, pay: 40 }).setups;
    assert.deepEqual([heavy.state, skill.state], ['ok', 'ok']);
    assert.deepEqual([heavy, skill].map((r) => r.rightAtCheckin.toFixed(3)), ['0.990', '0.980']);
  });

  // [21542] [21544], [21516]; calc-design.md 4.3.
  test('light has no reference and f 0.5; heavy takes superpowers and says it is heavy on the token price', () => {
    const { light, heavy } = S.COLUMNS;
    assert.equal(light.reference, null);
    // 4.3: a cell, or a list of cells whose values add
    assert.deepEqual([0, 1, 2, 3].map((i) => [].concat(light.set?.f ?? []).reduce((sum, c) => sum + c.at[i], 0)), [0.5, 0.5, 0.5, 0.5]);
    assert.deepEqual([light.claims?.file, light.claims?.readAgain], [true, true]);
    assert.equal(heavy.reference, 'superpowers');
    assert.match(String(heavy.heavyOn), /token/i);
  });

  // 4.3, 9: a cell has a source or the column is refused.
  test('every cell of the two columns has a source and a kind', () => {
    const unsourced = need('unsourced');
    for (const [id] of NAMES) {
      const col = S.COLUMNS[id];
      assert.notEqual(col.values, null, `${id} waits`);
      assert.deepEqual(unsourced(col), [], id);
      // 4.3: under a name stands one cell or a list of cells; each cell is asked
      const all = [...Object.values(col.add ?? {}), ...Object.values(col.set ?? {}), ...(col.claims?.sessions ? [col.claims.sessions] : [])].flatMap((entry) => [].concat(entry));
      assert.ok(all.length >= 1, `${id} has no cell`);
      for (const c of all) {
        assert.match(String(c.src), /:\d/, `${id}: a cell's src names no line`);
        assert.ok(c.kind === 'line' || c.kind === 'guess', `${id}: kind ${c.kind}`);
      }
    }
  });

  // R7, 8: figures from 0.2M to 50M, no NaN, no 0% right.
  test('the two columns have figures from 0.2M to 50M, and none past them', () => {
    const bad = [];
    for (const [id] of NAMES) {
      for (const there of [true, false]) {
        for (const work of [0.2, 1, 3, 5, 16, 26, 50]) {
          const r = bill({ work, there, setup: id });
          const at = `${id} ${work}M ${there ? 'there' : 'away'}`;
          same(bad, `${at} state`, r.state, 'ok');
          bad.push(...badNumbers(r, at));
          if (!(r.rightAtCheckin >= 0.00005)) bad.push(`${at} right ${r.rightAtCheckin}`);
        }
        same(bad, `${id} 51M state`, bill({ work: 51, there, setup: id }).state, 'outside');
      }
    }
    none(bad);
  });
});
