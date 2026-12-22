// The words on the shared picture: what a call draws with no words of its own, and what a caller may put in their place.
import assert from 'node:assert/strict';
import { test } from 'node:test';

// parts.mjs asks the browser for the theme when it is loaded.
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { drawReceipt, receiptData } = await import('../src/receipt.mjs');
const { analyse } = await import('../src/replay-core.mjs');
const { sampleSession } = await import('../src/sample.mjs');

const canvas = () => ({ getContext: () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 100 }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } }) });
const sample = sampleSession(), a = analyse(sample.main, sample.agents), d = receiptData(a);

test('a call with no words of its own draws the session', () => {
  const said = drawReceipt(canvas(), d);
  assert.deepEqual(said.filter((s) => ['Replies', 'Time', 'Agents', 'Compactions'].includes(s)), ['Replies', 'Time', 'Agents', 'Compactions']);
  assert.ok(said.some((s) => s.startsWith('One Claude Code session')));
  assert.ok(!said.some((s) => /fewer|Held at/.test(s)), 'no figure of shorter sessions on the picture');
  assert.ok(said.includes('API list price, not your bill'));
});

test('the page\'s sample says on the picture that its text is left out, and no other session says it', () => {
  const words = 'A real session, shown without its text';
  assert.ok(drawReceipt(canvas(), receiptData(a, { madeUp: true })).includes(words));
  assert.ok(!drawReceipt(canvas(), d).includes(words));
  assert.ok(!drawReceipt(canvas(), receiptData(a, { madeUp: true })).some((s) => /made.up|nobody ran/i.test(s)));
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
