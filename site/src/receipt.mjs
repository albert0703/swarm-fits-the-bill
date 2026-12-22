// receipt.mjs: the picture a visitor shares. It is drawn from receiptData(), which takes numbers out of a replay and
// no text of the log: the words are the ones in this file, and a model's name comes from the price list.
// The bars and what one reply sends come first; the receipt is the small print under them.
// A caller that draws more than one session gives its own words, each optional: facts, four rows [name, value] on the left;
// who, the line under the sum; note, the last small line, in the place of the word on the price.
// No figure of what shorter sessions would send stands on it: it goes about without what that figure leaves out.

import { bars, tokens, usd, minutes, percent, count } from './parts.mjs';
import { historyPrice } from './replay-core.mjs';

// madeUp: true for the sample the page shows before a visitor's log, a real session without its text.
export function receiptData(a, { madeUp = false } = {}) {
  const u = a.totals.usd;
  return {
    madeUp, missing: a.missing, models: a.models, unpriced: a.unpriced, replies: a.totals.calls, minutes: a.minutes, agents: a.agents.length + a.missing, compactions: a.compactionCount,
    sent: a.totals.sent, fresh: a.totals.fresh, read: a.totals.again - a.totals.cold, cold: a.totals.cold, output: a.totals.output,
    usd: { fresh: u.fresh, read: u.read, cold: u.cold, output: u.output }, cost: a.totals.cost,
    share: a.totals.sent ? a.totals.again / a.totals.sent : 0, top: a.totals.top, history: historyPrice(a),
    bars: a.main.map((r) => ({ context: r.context, fresh: r.fresh })),
  };
}

const COUNTER = '#e6eae3', INK = '#151916', SOFT = '#566058', RULE = '#8d978d', PAPER = '#fdfefb', HIST = '#1d2320', NEW = '#ec3f16', ON = '#ffffff';
const MONO = 'ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Roboto Mono", monospace';
const SIGN = '"DIN Condensed", Bahnschrift, "Roboto Condensed", "Arial Narrow", sans-serif';
const TEXT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// Draws the picture on a canvas of 1080 x 1440 and returns the strings on it, in order.
export function drawReceipt(canvas, d) {
  const W = 1080, H = 1440, L = 64, R = W - 64;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d'), said = [];
  const text = (s, x, y, font, { fill = INK, align = 'left', max } = {}) => {
    g.font = font; g.fillStyle = fill; g.textAlign = align; g.textBaseline = 'alphabetic';
    if (max) g.fillText(s, x, y, max); else g.fillText(s, x, y);
    said.push(s);
  };
  const mono = (n, w = 400) => `${w} ${n}px ${MONO}`, sign = (n) => `700 ${n}px ${SIGN}`, plain = (n, w = 500) => `${w} ${n}px ${TEXT}`;
  const money = !(d.unpriced && d.cost === 0);
  if ('fontStretch' in g) g.fontStretch = 'condensed';
  g.fillStyle = COUNTER; g.fillRect(0, 0, W, H);

  text('Context is', L - 6, 152, sign(156), { max: R - L });
  text('the price.', L - 6, 290, sign(156), { max: R - L });
  text('Claude Code: one bar is one reply.', L, 376, plain(38, 600), { max: R - L });

  // The session: a bar per reply, over the whole width.
  const ground = 806, high = 420;
  bars(g, d.bars, { x: 0, y: ground - high, w: W, h: high, max: d.bars.reduce((m, r) => Math.max(m, r.context), 1), colours: { hist: HIST, new: NEW, off: SOFT }, dpr: 1 });

  // What one reply sends: the first that has a history, and the one with the longest context.
  const { first, longest } = d.history, half = 500;
  if (first && longest) {
    g.fillStyle = NEW; g.fillRect(half, ground, W - half, 190);
    text(tokens(first.context), L - 4, ground + 118, sign(128), { max: half - L - 20 });
    text(tokens(longest.context), half + 34, ground + 118, sign(128), { fill: ON, max: W - half - 98 });
    text('tokens sent in reply 2', L, ground + 162, plain(27), { max: half - L - 24 });
    text('tokens sent in one reply', half + 38, ground + 162, plain(27, 600), { fill: ON, max: R - half - 38 });
  }

  // The small print: a receipt, torn at its foot.
  const top = ground + 218, foot = H - 66, tooth = 18, x0 = L + 34, x1 = R - 34, mid = 520;
  g.save();
  g.shadowColor = 'rgba(21, 25, 22, .28)'; g.shadowBlur = 30; g.shadowOffsetY = 12;
  g.fillStyle = PAPER; g.beginPath(); g.moveTo(L, top); g.lineTo(R, top); g.lineTo(R, foot);
  for (let x = R, up = true; x > L; x -= tooth, up = !up) g.lineTo(Math.max(L, x - tooth), up ? foot - 14 : foot);
  g.closePath(); g.fill();
  g.restore();
  text(`${percent(d.share)} of the tokens sent were history, sent again.`, x0, top + 58, sign(46), { max: x1 - x0 });
  const many = d.models.length > 1 ? `${d.models[0]} and ${d.models.length - 1} more` : d.models[0];
  const rule = (y) => { g.strokeStyle = RULE; g.lineWidth = 2; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.setLineDash([]); };
  rule(top + 82);
  const step = 33, at = (i) => top + 118 + i * step;
  const row = (i, from, to, name, value) => { text(name, from, at(i), mono(22)); text(value, to, at(i), mono(22), { align: 'right' }); };
  const agents = !d.agents ? '0' : !d.missing ? count(d.agents) : `${count(d.agents)}, ${d.missing >= d.agents ? 'not' : count(d.agents - d.missing)} counted`;
  (d.facts ?? [['Replies', count(d.replies)], ['Time', minutes(d.minutes)], ['Agents', agents], ['Compactions', count(d.compactions)]]).forEach(([n, v], i) => row(i, x0, mid - 40, n, v));
  const kinds = [['New text', d.fresh, d.usd.fresh], ['History, from cache', d.read, d.usd.read], ['History, cache cold', d.cold, d.usd.cold], ['Written by the model', d.output, d.usd.output]];
  kinds.forEach(([n, t, u], i) => row(i, mid, x1, n, money ? usd(u) : tokens(t)));
  const sum = at(3) + 20;
  rule(sum);
  const lines = [d.who ?? (d.madeUp ? 'A real session, shown without its text' : `One Claude Code session${many ? `, ${many}` : ''}`),
    d.note ?? (money ? 'API list price, not your bill' : '')].filter(Boolean);
  lines.forEach((s, i) => text(s, x0, sum + 36 + i * 30, mono(20), { fill: SOFT, max: mid - x0 + 60 }));
  text(money ? usd(d.cost) : `${tokens(d.sent + d.output)} tokens`, x1, sum + 62, sign(58), { align: 'right' });
  text('github.com/albert0703/affordable-agent-swarm', W / 2, H - 28, mono(24), { align: 'center', fill: SOFT, max: R - L });
  return said;
}
