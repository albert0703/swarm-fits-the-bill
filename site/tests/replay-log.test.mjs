// What the replay needs of a log: whether the session ran with this plugin, its clock without the long
// pauses, and how long the user sat with it. Every time set here is made up, in minutes after a first moment.
import test from 'node:test';
import assert from 'node:assert/strict';
// Namespace imports, so that a name a module lacks fails the tests of that name and not the whole file.
import * as core from '../src/replay-core.mjs';
import * as drawn from '../src/sample.mjs';

// Minute 0 is ten minutes above 0 ms: a null read as 0 then shows, and the times differ in their digit counts.
const at = (min) => (min === null ? null : 600000 + Math.round(min * 60000));
const near = (got, want) => assert.ok(Math.abs(got - want) < 1e-6, `got ${got}, want ${want}`);

const PLUGIN = 'agent-swarm:agent-swarm-helper';
const reply = (min) => ({ t: at(min), model: 'claude-opus-5-6', context: 30000, fresh: 1000, cacheWrite: 9000, cacheWrite1h: 0, cacheRead: 20000, output: 500, tools: [] });
let made = 0;
const call = (type, min) => (made += 1, { t: at(min), type, description: 'a task', id: `use-${made}`, agentId: `log-${made}` });

/** A session as a log's reader returns it. `replies` and `typed` are minutes, `calls` are agent calls. */
function session({ start = 0, end = 60, replies = [start], calls = [], typed = [] } = {}) {
  return {
    start: at(start), end: at(end), model: 'claude-opus-5-6', compactions: [],
    calls: replies.map(reply), agentCalls: calls, humanMessages: typed.map((min) => ({ t: at(min) })),
  };
}

// 1. bare()

test('bare() gives an agent call the keys t, agentId and own, and no other', () => {
  const out = core.bare(session({ calls: [call(PLUGIN, 2), call('general-purpose', 3)] })).agentCalls;
  assert.equal(out.length, 2);
  for (const c of out) assert.deepEqual(Object.keys(c).sort(), ['agentId', 'own', 't']);
});

test("bare() gives agentId as 'yes' where the call names an agent's log and null where it does not", () => {
  const calls = [call('general-purpose', 2), { ...call('general-purpose', 3), agentId: null }];
  assert.deepEqual(core.bare(session({ calls })).agentCalls.map((c) => c.agentId), ['yes', null]);
});

test("bare(): own is 'yes' when the type is a string that starts with agent-swarm:, and null for another type or none", () => {
  const types = [
    'general-purpose',
    'agent-swarm:agent-swarm-implementer', // yes
    undefined,
    null,
    'my-agent-swarm:helper', // holds it further in
    'Agent-Swarm:helper', // another case
    '  agent-swarm:helper', // after spaces
    'agent-swarm-helper', // no colon after the name
    'agent-swarm',
    ['agent-swarm:helper'], // not a string, though it prints as one
    'agent-swarm:agent-swarm-reviewer', // yes
  ];
  const own = core.bare(session({ calls: types.map((type, i) => call(type, 2 + i)) })).agentCalls.map((c) => c.own);
  assert.deepEqual(own, [null, 'yes', null, null, null, null, null, null, null, null, 'yes']);
});

test("bare() keeps an own of 'yes', so bare(bare(s)) equals bare(s)", () => {
  const s = session({ calls: [call('general-purpose', 2), call(PLUGIN, 3), call(undefined, 4)] });
  const once = core.bare(s), twice = core.bare(once);
  assert.deepEqual(twice.agentCalls.map((c) => c.own), [null, 'yes', null]);
  assert.deepEqual(twice, once);
});

// 2. analyse().ownAgentCalls

/** Six agent calls, three of them this plugin's: 1 in the main session, 1 in each of two agents' sessions. */
function sixCalls() {
  return {
    main: session({ calls: [call('general-purpose', 2), call('agent-swarm:agent-swarm-lead', 3)] }),
    agents: [
      session({ calls: [call('agent-swarm:agent-swarm-investigator', 4), call('Explore', 5)] }),
      session({ calls: [call('agent-swarm:agent-swarm-reviewer', 6), call('my-agent-swarm:helper', 7)] }),
    ],
  };
}

test("analyse() counts this plugin's agent calls of the main session and of each agent's session", () => {
  const { main, agents } = sixCalls();
  const a = core.analyse(main, agents);
  assert.equal(a.agentCallCount, 6); // 2 + 2 + 2
  assert.equal(a.ownAgentCalls, 3); // 1 + 1 + 1
});

test("analyse() counts a plugin's call that an agent's session alone holds", () => {
  const main = session({ calls: [call('general-purpose', 2), call('general-purpose', 3)] });
  const a = core.analyse(main, [session({ calls: [call(PLUGIN, 4)] })]);
  assert.equal(a.agentCallCount, 3); // 2 + 1
  assert.equal(a.ownAgentCalls, 1); // 0 + 1
});

test("analyse() counts a plugin's call wherever agentCallCount counts it: one with no agent log and one with no time", () => {
  const s = session({ calls: [{ ...call(PLUGIN, 2), agentId: null }, call(PLUGIN, null)] });
  for (const a of [core.analyse(s), core.analyse(core.bare(s))]) {
    assert.equal(a.agentCallCount, 2); // 1 + 1
    assert.equal(a.ownAgentCalls, 2); // 1 + 1
  }
});

test("analyse() gives the same count of this plugin's calls on a log's session and on bare() of it", () => {
  const { main, agents } = sixCalls();
  assert.equal(core.analyse(main, agents).ownAgentCalls, 3); // 1 + 1 + 1
  assert.equal(core.analyse(core.bare(main), agents.map((s) => core.bare(s))).ownAgentCalls, 3);
});

// 3. ranWithSkill()

for (const [own, all, ran] of [[0, 0, false], [0, 5, false], [1, 3, false], [1, 2, true], [2, 4, true], [3, 3, true]]) {
  test(`ranWithSkill() is ${ran} when ${own} of ${all} agent calls are this plugin's`, () => {
    const calls = Array.from({ length: all }, (_, i) => call(i < own ? PLUGIN : 'general-purpose', 2 + i));
    const a = core.analyse(session({ calls }));
    const got = core.ranWithSkill(a);
    assert.equal(a.agentCallCount, all);
    assert.equal(a.ownAgentCalls, own);
    assert.equal(got, ran);
  });
}

// 4. workingMinutes()

const working = (main, agents = [], gap = 15) => core.workingMinutes(core.analyse(main, agents), gap);

test('workingMinutes() with no pause is the last time less the first, in minutes', () => {
  // Steps 5, 5.5, 9.5 and 7.25, each under 15: 27.25 - 0.
  near(working(session({ replies: [5, 10.5, 20], end: 27.25 })), 27.25);
});

test('workingMinutes() leaves out a step of exactly gap minutes and keeps a step one second under it', () => {
  // Steps 10, 15 (out), 14:59, 5:01: 10 + 14:59 + 5:01 = 30.
  near(working(session({ replies: [10, 25, 39 + 59 / 60], end: 45 })), 30);
});

const TWO_PAUSES = () => session({ replies: [5, 35, 40, 100], end: 104 });

test('workingMinutes() leaves out each pause, and the whole of it', () => {
  // Steps 5, 30 (out), 5, 60 (out), 4: 104 - 30 - 60 = 14.
  near(working(TWO_PAUSES()), 14);
});

test('workingMinutes() takes the length of a pause from gap', () => {
  near(working(TWO_PAUSES(), [], 31), 44); // the step of 60 alone is out: 104 - 60
  near(working(TWO_PAUSES(), [], 61), 104); // no step reaches 61
});

test("workingMinutes() counts the session's start and end among its times", () => {
  // Times 0, 20, 22, 32: the step of 20 is out: 32 - 20 = 12.
  near(working(session({ replies: [20, 22], end: 32 })), 12);
  // Times 0, 12, 14, 24: no pause: 24 - 0.
  near(working(session({ replies: [12, 14], end: 24 })), 24);
});

test('workingMinutes() leaves out a time that is null: of a reply, an agent call, a typed message, a start and an end', () => {
  const main = session({ replies: [4, null, 9], calls: [call('general-purpose', null)], typed: [null, 12], end: 14 });
  const agent = session({ start: null, end: null, replies: [6] });
  // Times 0, 4, 6, 9, 12, 14: 14 - 0. A null read as 0 ms would add the 10 minutes below minute 0.
  near(working(main, [agent]), 14);
});

test("workingMinutes() takes the start, the replies and the end of each agent's session too", () => {
  const main = session({ start: 10, replies: [12], end: 20 });
  const agents = [session({ start: 0, replies: [3], end: 8 }), session({ start: 24, replies: [30], end: 36 })];
  // Times 0, 3, 8, 10, 12, 20, 24, 30, 36, no step of 15: 36 - 0.
  near(working(main, agents), 36);
});

// The main session alone pauses from minute 5 to 45; an agent's session runs from 3 to 48.
const PAUSED = (more = {}) => session({ replies: [5, 45], end: 50, ...more });
const BESIDE = (more = {}) => session({ start: 3, replies: [3], end: 48, ...more });

test('workingMinutes(): a reply of an agent inside a pause of the main session cuts it into two steps, each judged by itself', () => {
  // Times 0, 3, 5, 33, 45, 48, 50: 5 to 33 is 28 (out), 33 to 45 is 12 (kept): 50 - 28 = 22.
  near(working(PAUSED(), [BESIDE({ replies: [33] })]), 22);
});

test("workingMinutes(): an agent call inside a pause cuts it, of the main session or of an agent's", () => {
  // Call at 17: 5 to 17 is 12 (kept), 17 to 45 is 28 (out): 50 - 28 = 22.
  near(working(PAUSED({ calls: [call('general-purpose', 17)] })), 22);
  // Call at 33: 5 to 33 is 28 (out), 33 to 45 is 12: 50 - 28 = 22.
  near(working(PAUSED(), [BESIDE({ calls: [call('general-purpose', 33)] })]), 22);
});

test("workingMinutes(): a typed message inside a pause cuts it, of the main session or of an agent's", () => {
  // Message at 18: 5 to 18 is 13 (kept), 18 to 45 is 27 (out): 50 - 27 = 23.
  near(working(PAUSED({ typed: [18] })), 23);
  // Message at 32: 5 to 32 is 27 (out), 32 to 45 is 13: 50 - 27 = 23.
  near(working(PAUSED(), [BESIDE({ typed: [32] })]), 23);
});

test('workingMinutes() leaves nothing out of a pause that an agent cuts into two steps under gap', () => {
  const main = () => session({ replies: [5, 29], end: 34 });
  near(working(main()), 10); // alone, the step of 24 is out: 34 - 24
  // Times 0, 2, 5, 17, 29, 32, 34: the 24 is now 12 and 12: 34 - 0.
  near(working(main(), [session({ start: 2, replies: [17], end: 32 })]), 34);
});

test("workingMinutes() gives the same minutes when the same times come in another order across the main session and an agent's", () => {
  // The times are 0, 6, 10, 40, 44, 62, 70. Steps 6, 4, 30 (out), 4, 18 (out), 8: 70 - 30 - 18 = 22.
  // The main session first, then the agent.
  near(working(session({ start: 0, replies: [6, 10], end: 40 }), [session({ start: 44, replies: [62], end: 70 })]), 22);
  // The two by turns.
  near(working(session({ start: 0, replies: [10, 44], end: 70 }), [session({ start: 6, replies: [40], end: 62 })]), 22);
  // The agent first.
  near(working(session({ start: 40, replies: [44], end: 70 }), [session({ start: 0, replies: [6, 10], end: 62 })]), 22);
});

// 5. sittingsSpan()

const sat = (main, agents = []) => core.sittingsSpan(core.analyse(main, agents));

test('sittingsSpan(): a step of 20 minutes stays in one sitting and a step of 20 minutes and a second starts a new one', () => {
  near(sat(session({ typed: [0, 20] })), 20); // one sitting: 20 - 0
  near(sat(session({ typed: [0, 20 + 1 / 60] })), 0); // two sittings of one message each: 0 + 0
});

test("sittingsSpan() is the sum in minutes of each sitting's span, its last message less its first", () => {
  // Sittings 0, 5, 25 (25 - 0 = 25), then 46, 50 (50 - 46 = 4), then 90 alone (0): 25 + 4 + 0 = 29.
  near(sat(session({ typed: [0, 5, 25, 46, 50, 90], end: 95 })), 29);
  near(sat(session({ typed: [0, 1.5] })), 1.5); // not rounded to whole minutes
});

test('sittingsSpan() is 0 with no typed message and with one', () => {
  assert.equal(sat(session()), 0);
  assert.equal(sat(session({ typed: [7] })), 0);
});

test("sittingsSpan() reads the main session's typed messages: no reply and no agent's session adds to it", () => {
  const main = session({ replies: [10, 20, 30, 40], typed: [0, 10, 40] });
  const agent = session({ end: 90, typed: [15, 28, 60, 70] });
  // Sittings 0, 10 (10 - 0 = 10), then 40 alone (0): 10 + 0 = 10.
  near(sat(main, [agent]), 10);
});

// 6. The sample

test('the sample is a name, a main session and agents, and each agent call has the keys t, agentId and own', () => {
  const { name, main, agents } = drawn.sampleSession();
  assert.equal(typeof name, 'string');
  assert.ok(Array.isArray(agents));
  const calls = [main, ...agents].flatMap((s) => s.agentCalls);
  assert.ok(calls.length > 0);
  for (const c of calls) {
    assert.deepEqual(Object.keys(c).sort(), ['agentId', 'own', 't']);
    assert.ok(c.agentId === 'yes' || c.agentId === null, `agentId is ${c.agentId}`);
    assert.ok(c.own === 'yes' || c.own === null, `own is ${c.own}`);
  }
});

test('the sample ran with this plugin: 92 of its 92 agent calls are of it', () => {
  const { main, agents } = drawn.sampleSession();
  const a = core.analyse(main, agents);
  assert.equal(a.ownAgentCalls, 92);
  assert.equal(a.agentCallCount, 92);
  assert.equal(core.ranWithSkill(a), true);
});

test("the sample's clock is 426.6 minutes, and its user sat 107.9 of them, under half", () => {
  const { main, agents } = drawn.sampleSession();
  const a = core.analyse(main, agents);
  const clock = core.workingMinutes(a, 15), sitting = core.sittingsSpan(a);
  assert.equal(clock.toFixed(1), '426.6');
  assert.equal(sitting.toFixed(1), '107.9');
  assert.ok(sitting / clock < 0.5, `${sitting} of ${clock}`); // 107.9 / 426.6 = 0.253
});
