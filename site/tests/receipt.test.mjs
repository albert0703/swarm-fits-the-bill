// The words on the shared picture: what a call draws with no words of its own, and what a caller may put in their place.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSession } from '../../log-core.mjs';

// parts.mjs asks the browser for the theme when it is loaded.
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { drawReceipt, receiptData } = await import('../src/receipt.mjs');
const { analyse } = await import('../src/replay-core.mjs');
const { sampleLogs } = await import('../src/sample.mjs');

const canvas = () => ({ getContext: () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 100 }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } }) });
const logs = sampleLogs(), a = analyse(readSession(logs.main), logs.agents.map((l) => readSession(l))), d = receiptData(a);

test('a call with no words of its own draws the session', () => {
  const said = drawReceipt(canvas(), d);
  assert.deepEqual(said.filter((s) => ['Replies', 'Time', 'Agents', 'Compactions'].includes(s)), ['Replies', 'Time', 'Agents', 'Compactions']);
  assert.ok(said.some((s) => s.startsWith('One Claude Code session')));
  assert.ok(!said.some((s) => /fewer|Held at/.test(s)), 'no figure of shorter sessions on the picture');
  assert.ok(said.includes('API list price, not your bill'));
});

test('a made-up session says so on the picture', () => {
  assert.ok(drawReceipt(canvas(), receiptData(a, { madeUp: true })).includes('A made-up session: nobody ran it'));
});

test('facts, who and note stand in the place of the session\'s own, and the rest stays', () => {
  const facts = [['Sessions', '12'], ['Agents', '40'], ['Replies', '900'], ['Longest context', '366k']];
  const own = drawReceipt(canvas(), d), said = drawReceipt(canvas(), { ...d, facts, who: 'Claude Code, 16 to 22 Dec 2026', note: 'API list price, not your bill' });
  const left = own.slice(own.indexOf('Replies'), own.indexOf('New text')), from = said.indexOf('Sessions');
  assert.deepEqual(said.slice(from, from + 8), facts.flat());
  assert.deepEqual(said.slice(0, from), own.slice(0, own.indexOf('Replies')));
  assert.equal(left.length, 8);
  assert.ok(said.includes('Claude Code, 16 to 22 Dec 2026') && !said.some((s) => s.startsWith('One Claude')));
  assert.equal(said.filter((s) => s === 'API list price, not your bill').length, 1);
  assert.deepEqual(said.slice(-1), own.slice(-1));
});
