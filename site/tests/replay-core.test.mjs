// Which logs count as long under a limit: one rule for the page (hold) and for a script over many logs (longFrom).
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, bare, hold, longFrom } from '../src/replay-core.mjs';

const T = Date.parse('2026-02-03T08:00:00Z'), LIMIT = 250000;
const up = (to) => Array.from({ length: to / 20000 }, (_, i) => (i + 1) * 20000);

/** A session as readSession returns it: a reply a minute with these contexts, and compactions [context before, reply, trigger]. */
function session(contexts, cuts = []) {
  return {
    start: T, end: T + contexts.length * 60000, model: 'claude-opus-5-6', agentCalls: [], humanMessages: [],
    compactions: cuts.map(([before, i, trigger]) => ({ t: T + i * 60000 - 1000, before, after: 20000, trigger })),
    calls: contexts.map((context, i) => {
      const read = i && context > contexts[i - 1] ? contexts[i - 1] : 0;
      return { t: T + i * 60000, model: 'claude-opus-5-6', context, fresh: 0, cacheWrite: context - read, cacheWrite1h: 0, cacheRead: read, output: 500, tools: [] };
    }),
  };
}

const CASES = [
  ['past the limit, never compacted', session(up(260000)), 1],
  ['under the limit', session(up(240000)), 0],
  ['compacts at the limit by itself, a step past it', session([...up(260000), ...up(200000)], [[255000, 13, 'auto']]), 0],
  ['the same, compacted by hand', session([...up(260000), ...up(200000)], [[255000, 13, 'manual']]), 1],
  ['compacts at the limit by itself, more than a tenth past it', session([...up(280000), ...up(200000)], [[255000, 14, 'auto']]), 1],
  ['compacts far over the limit', session([...up(400000), ...up(200000)], [[400000, 20, 'auto']]), 1],
];

for (const [name, log, long] of CASES) {
  test(`a log is ${long ? 'long' : 'not long'}: ${name}`, () => {
    const h = hold(analyse(log), LIMIT), top = Math.max(...log.calls.map((c) => c.context));
    assert.equal(h.passed, long);
    assert.equal(h.mark, longFrom([log], LIMIT));
    assert.equal(top > longFrom([log], LIMIT), long === 1);
    assert.equal(hold(analyse(bare(log)), LIMIT).sent, h.sent, 'a session handed over by bare() gives another answer');
  });
}

test('longFrom: compactions before `from` do not count, and the median is over the logs together', () => {
  const [near, far] = [CASES[2][1], CASES[5][1]];
  assert.equal(longFrom([near], LIMIT, T + 3600000), LIMIT);
  assert.equal(longFrom([near, near, far], LIMIT), LIMIT * 1.1);
  assert.equal(longFrom([near, far, far], LIMIT), LIMIT);
  assert.equal(longFrom([null, near], LIMIT), LIMIT * 1.1);
  assert.equal(longFrom([], LIMIT), LIMIT);
});
