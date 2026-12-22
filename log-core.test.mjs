// node --test log-core.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readSession, createReader, sumCalls } from './log-core.mjs';

const T0 = Date.parse('2026-01-05T09:00:00.000Z');
const at = (s) => new Date(T0 + s * 1000).toISOString();
const reply = (id, s, usage, content = [{ type: 'text', text: 'ok' }], more = {}) => JSON.stringify({
  type: 'assistant', timestamp: at(s), uuid: `${id}-${s}`, message: { id, model: 'claude-opus-5-6', role: 'assistant', content, usage }, ...more });
const u = (fresh, write, read, out) => ({ input_tokens: fresh, cache_creation_input_tokens: write, cache_read_input_tokens: read, output_tokens: out });

test('a reply that stands on several lines with one message id counts once', () => {
  const s = readSession([
    reply('m1', 1, u(2, 1000, 20000, 50), [{ type: 'thinking', thinking: '' }]),
    reply('m1', 2, u(2, 1000, 20000, 300), [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'C:\\work\\a.md' } }]),
    reply('m2', 9, u(2, 500, 21002, 40)),
  ]);
  assert.equal(s.calls.length, 2);
  assert.deepEqual(s.calls[0], { t: T0 + 1000, model: 'claude-opus-5-6', context: 21002, fresh: 2, cacheWrite: 1000, cacheRead: 20000,
    output: 300, cacheWrite1h: 0, id: 'm1', tools: [{ name: 'Read' }] });
  assert.equal(s.model, 'claude-opus-5-6');
  assert.equal(s.start, T0 + 1000);
  assert.equal(s.end, T0 + 9000);
});

test('a compaction gives its time and the tokens before and after it', () => {
  const s = readSession([JSON.stringify({ type: 'system', subtype: 'compact_boundary', timestamp: at(5), compactMetadata: { trigger: 'auto', preTokens: 250000, postTokens: 30000 } })]);
  assert.deepEqual(s.compactions, [{ t: T0 + 5000, before: 250000, after: 30000, trigger: 'auto' }]);
});

test('an agent call gives its type, its description and the id of the log it started', () => {
  const s = readSession([
    reply('m1', 1, u(2, 0, 100, 5), [{ type: 'tool_use', id: 't1', name: 'Agent', input: { subagent_type: 'reviewer', description: 'Read the plan', prompt: 'x' } }]),
    JSON.stringify({ type: 'user', timestamp: at(2), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'started' }] }, toolUseResult: { status: 'async_launched', agentId: 'a1' } }),
  ]);
  assert.deepEqual(s.agentCalls, [{ t: T0 + 1000, type: 'reviewer', description: 'Read the plan', id: 't1', agentId: 'a1' }]);
});

test('a message of a person counts; a tool result, a summary and a notice do not', () => {
  const user = (s, content, more = {}) => JSON.stringify({ type: 'user', timestamp: at(s), message: { role: 'user', content }, ...more });
  const s = readSession([
    user(1, 'do it', { origin: { kind: 'human' } }), user(2, 'an older log has no origin'),
    user(3, 'summary', { isCompactSummary: true }), user(4, '<task-notification>done</task-notification>'),
    user(5, 'finished', { origin: { kind: 'task-notification' } }), user(6, [{ type: 'tool_result', tool_use_id: 't', content: 'x' }]),
  ]);
  assert.deepEqual(s.humanMessages.map((m) => (m.t - T0) / 1000), [1, 2]);
});

test('a message typed while a call was running counts at the time it was typed; a queued notice does not', () => {
  const queued = (s, typed, kind, more = {}, line = {}) => JSON.stringify({ type: 'attachment', timestamp: at(s), ...line,
    attachment: { type: 'queued_command', prompt: 'x', commandMode: 'prompt', origin: { kind }, ...(typed === null ? {} : { timestamp: at(typed) }), ...more } });
  const s = readSession([
    JSON.stringify({ type: 'user', timestamp: at(20), origin: { kind: 'human' }, message: { role: 'user', content: 'first' } }),
    queued(30, 12, 'human'), queued(40, null, 'human'),
    queued(50, 50, 'task-notification', { usage: { total_tokens: 5 } }), queued(60, 60, 'peer', { isMeta: true }),
    queued(70, 70, 'coordinator', { isMeta: true }, { isSidechain: true, agentId: 'a1' }),
  ]);
  assert.deepEqual(s.humanMessages.map((m) => (m.t - T0) / 1000), [12, 20, 40]);
  assert.equal(s.calls.length, 0);
});

test('the log of an agent names its agent; a main log has none', () => {
  assert.equal(readSession([reply('m1', 1, u(1, 0, 9, 5), undefined, { isSidechain: true, agentId: 'a7' })]).agentId, 'a7');
  assert.equal(readSession([reply('m1', 1, u(1, 0, 9, 5))]).agentId, null);
});

test('an error line of the program, a broken line and a blank line give no call', () => {
  const s = readSession(['', '{"usage" broken', reply('m1', 1, u(0, 0, 0, 0)), reply('m2', 2, u(1, 0, 0, 1)).replace('claude-opus-5-6', '<synthetic>')]);
  assert.equal(s.calls.length, 0);
  assert.equal(s.bad, 1);
  assert.equal(s.model, null);
});

test('the target of a tool stands in the result only when it is asked for', () => {
  const line = reply('m1', 1, u(1, 0, 9, 5), [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: '/home/me/secret/plan.md' } }]);
  assert.ok(!JSON.stringify(readSession([line])).includes('plan.md'));
  assert.deepEqual(readSession([line], { targets: true }).calls[0].tools, [{ name: 'Read', target: 'plan.md' }]);
});

test('sumCalls adds the calls and leaves out a reply another log already held', () => {
  const a = readSession([reply('m1', 1, u(1, 2, 3, 4)), reply('m2', 2, u(1, 2, 3, 4))]);
  const seen = new Set();
  assert.deepEqual(sumCalls(a.calls, seen), { calls: 2, sent: 12, fresh: 2, cacheWrite: 4, cacheWrite1h: 0, cacheRead: 6, output: 8 });
  assert.equal(sumCalls(a.calls, seen).calls, 0);
});

test('a reader fed line by line gives what readSession gives, and the file imports nothing', () => {
  const lines = [reply('m1', 1, u(1, 2, 3, 4)), reply('m2', 2, u(1, 2, 3, 4))];
  const r = createReader();
  for (const l of lines) r.push(l);
  assert.deepEqual(r.done(), readSession(lines));
  assert.ok(!/^\s*import\s|require\(|fetch\(/m.test(readFileSync(new URL('./log-core.mjs', import.meta.url), 'utf8')));
});
