// replay-core.mjs: what the replay of a log says, from the numbers log-core.mjs reads; compare() sets them beside two rows
// of the calculation, which its caller gives it. No page, no network.
//
// A reply sends its context: a part the session had sent before (again) and a part that is new (fresh).
// again = cacheRead + cold. cold: history that was no longer in the cache, so it was stored again at the price of new text.

// Anthropic's list price, USD per million tokens, read 2026-12-22 at https://platform.claude.com/docs/en/about-claude/pricing
// input, output, a read from the cache. A write to the cache costs 1.25 x input for five minutes and 2 x input for an hour.
const P = (input, output, read) => ({ input, output, read });
export const PRICES = {
  'Fable 5.2': P(8, 40, 0.2), 'Fable 5.1': P(10, 50, 0.25), 'Fable 5': P(10, 50, 1),
  'Opus 5.6': P(4, 20, 0.2), 'Opus 5.5': P(4, 20, 0.2), 'Opus 5': P(5, 25, 0.5), 'Opus 4.8': P(5, 25, 0.5), 'Opus 4.7': P(5, 25, 0.5),
  'Opus 4.6': P(5, 25, 0.5), 'Opus 4.5': P(5, 25, 0.5), 'Opus 4.1': P(15, 75, 1.5), 'Opus 4': P(15, 75, 1.5),
  'Sonnet 5.6': P(2, 10, 0.1), 'Sonnet 5.5': P(2, 10, 0.1), 'Sonnet 5': P(2, 10, 0.2), 'Sonnet 4.6': P(3, 15, 0.3), 'Sonnet 4.5': P(3, 15, 0.3), 'Sonnet 4': P(3, 15, 0.3),
  'Haiku 5.5': P(0.1, 0.5, 0.01), 'Haiku 4.5': P(1, 5, 0.1),
};
const HAIKU_LONG = P(0.5, 2.5, 0.05);           // Haiku 5.5 for a prompt over 100,000 tokens

// The name in PRICES of a model id such as claude-opus-5-6 or claude-sonnet-4-5-20250929; null when the list has none.
export function modelName(id) {
  const m = /(opus|fable|mythos|sonnet|haiku)-(\d)(?:-(\d{1,2})(?!\d))?/.exec(String(id));
  if (!m) return null;
  const family = m[1] === 'mythos' ? 'Fable' : m[1][0].toUpperCase() + m[1].slice(1);
  const name = `${family} ${m[2]}${m[3] && m[3] !== '0' ? `.${m[3]}` : ''}`;
  return name in PRICES ? name : null;
}

const ZERO = P(0, 0, 0);
function priceOf(call) {
  const name = modelName(call.model);
  if (!name) return ZERO;
  return name === 'Haiku 5.5' && call.context > 100000 ? HAIKU_LONG : PRICES[name];
}

// The replies of one session, each with what was new, what was sent again, and its price in USD by kind.
export function replies(session) {
  const cuts = session.compactions.map((c) => c.t).filter((t) => t !== null);
  let cut = 0, before = null, at = null, life = 5;
  return session.calls.map((c, i) => {
    let starts = i === 0;
    while (cut < cuts.length && c.t !== null && cuts[cut] <= c.t) { cut++; starts = true; }
    const again = i === 0 ? 0 : starts ? c.cacheRead : Math.max(Math.min(c.context, before), c.cacheRead);
    // The history was no longer in the cache when more time passed than it is kept: an hour, or five minutes.
    const pause = i > 0 && c.t !== null && at !== null && c.t - at > life * 60000;
    before = c.context; at = c.t ?? at;
    if (c.cacheWrite) life = c.cacheWrite1h ? 60 : 5;
    const fresh = c.context - again, cold = Math.max(0, again - c.cacheRead), read = again - cold;
    const p = priceOf(c), stored = c.cacheWrite + c.fresh;
    // What the tokens not read from the cache cost, on average for this reply.
    const w = stored ? ((c.cacheWrite - c.cacheWrite1h) * 1.25 + c.cacheWrite1h * 2 + c.fresh) * p.input / stored : p.input * 1.25;
    // The first reply may read its start text from an earlier session's cache.
    const freshUsd = i === 0 ? c.cacheRead * p.read + stored * w : fresh * w;
    const usd = { fresh: freshUsd / 1e6, read: read * p.read / 1e6, cold: cold * w / 1e6, output: c.output * p.output / 1e6 };
    return { t: c.t, model: c.model, context: c.context, output: c.output, tools: c.tools ?? [], starts, pause, fresh, again, cold, read, usd,
      cost: usd.fresh + usd.read + usd.cold + usd.output, rate: { write: w, read: p.read } };
  });
}

export const COLD = 20000;                      // fewer tokens than this stored again is no cold cache, but a small change of the start; the author's guess

function add(list) {
  const s = { calls: list.length, sent: 0, fresh: 0, again: 0, cold: 0, output: 0, coldTimes: 0, usd: { fresh: 0, read: 0, cold: 0, output: 0 }, cost: 0, top: 0 };
  for (const r of list) {
    s.sent += r.context; s.fresh += r.fresh; s.again += r.again; s.cold += r.cold; s.output += r.output; s.cost += r.cost;
    if (r.cold >= COLD) s.coldTimes++;
    if (r.context > s.top) s.top = r.context;
    for (const k in s.usd) s.usd[k] += r.usd[k];
  }
  return s;
}

export const HANDOVER = 4000;                  // tokens a session writes for the next one at a cut; the author's guess

// The same replies with a new session each time the context would pass `limit`: what each reply added stays the log's own.
// A new session starts with `start` tokens, `stored` of them not in the cache. A compaction the log had after such a cut
// is left out: the cut took its place. A cut the log did not have costs one more reply of the model at work, which reads
// the session, as cold as the log's reply found it, and writes HANDOVER tokens; where the log goes on with another model,
// the one before the cut does this from its own cache, unless a pause emptied it. Returns the replies and their sums;
// `reread` is what the added replies read, and it is in `sent`.
export function heldAt(list, limit, start, stored = start) {
  let ctx = 0, real = 0, cuts = 0, replaced = 0, handover = 0, reread = 0, last = null;
  const out = list.map((r, i) => {
    let fresh = r.fresh, begins = false, cold = null;
    if (i === 0 || (r.starts && !last)) ctx = r.context;
    else if (r.starts) { fresh = 0; replaced++; handover -= last.usd; reread -= last.sent; last = null; if (r.pause) cold = ctx; }
    else {
      const next = Math.max(fresh, ctx + r.context - real);
      if (next > limit && start + fresh < next) {
        const by = list[i - 1], other = by.model !== r.model, rate = other ? by.rate : r.rate;
        const gone = r.again && !(other && !r.pause) ? r.cold * Math.min(1, ctx / r.again) : 0;
        last = { usd: (gone * rate.write + (ctx - gone) * rate.read + HANDOVER * priceOf(by).output) / 1e6, sent: ctx };
        handover += last.usd; reread += last.sent;
        ctx = start + fresh; fresh += stored; begins = true; cuts++;
      } else ctx = next;
    }
    real = r.context;
    const again = ctx - fresh;
    cold ??= r.again && !begins ? r.cold * Math.min(1, again / r.again) : 0;
    const cost = i === 0 ? r.cost : (fresh * r.rate.write + (again - cold) * r.rate.read + cold * r.rate.write) / 1e6 + r.usd.output;
    return { context: ctx, fresh, again, cold, output: r.output, begins, cost };
  });
  return { list: out, cuts, extra: cuts - replaced, handover, reread, sent: reread + out.reduce((n, r) => n + r.context, 0), cost: handover + out.reduce((n, r) => n + r.cost, 0) };
}

// The context past which a log counts as long under a limit: the limit. Where the logs compact at the limit by themselves,
// a tenth more: a compaction set there comes a little before or after it, and cutting there would move the place of the
// cut and not change how long a session runs. at: selfCut() of the logs that are judged together.
const PAST = 1.1;
const markAt = (at, limit) => (at > limit / PAST && at <= limit * PAST ? limit * PAST : limit);
// The median context at which the logs were compacted by themselves, not by hand; null when none was.
const selfCut = (logs, from) => median(logs.flatMap((l) => l?.compactions ?? []).filter((c) => c.trigger !== 'manual' && c.before > 0 && (c.t ?? Infinity) >= from).map((c) => c.before));
// The same for a script that has logs (as readSession gives them) and no analysis. from: earlier compactions do not count.
export const longFrom = (logs, limit, from = -Infinity) => markAt(selfCut(logs, from), limit);

// A replay a = analyse(...) with its sessions held at `limit`, the main session and each agent. Only a session past
// `mark` changes.
export function hold(a, limit) {
  const { start, stored } = a.start, mark = markAt(a.selfCut, limit);
  const each = [a.main, ...a.agents].map((list) => {
    const passes = list.some((r) => r.context > mark);
    return { passes, ...heldAt(list, passes ? limit : Infinity, Math.max(start, list[0]?.context ?? 0), stored) };
  });
  const sum = (k) => each.reduce((n, h) => n + h[k], 0);
  const sent = sum('sent'), cost = sum('cost');
  return { limit, mark, list: each[0].list, each, sent, cost, reread: sum('reread'), extra: sum('extra'), passed: each.filter((h) => h.passes).length,
    saved: a.totals.sent ? 1 - sent / a.totals.sent : 0, savedCost: a.totals.cost ? 1 - cost / a.totals.cost : 0 };
}

// The limits from 100k to 500k in steps of 10k.
export const LIMITS = Array.from({ length: 41 }, (_, i) => 100000 + i * 10000);

// What one reply of the main session pays to send its history again, at the price of a read from the cache: the second
// reply, the first that has a history, and the reply with the longest context. Null for a session of one reply.
export function historyPrice(a) {
  const of = (r) => ({ context: r.context, usd: r.again * r.rate.read / 1e6 });
  if (a.main.length < 2) return { first: null, longest: null };
  return { first: of(a.main[1]), longest: of(a.main.reduce((m, r) => (r.context > m.context ? r : m), a.main[1])) };
}

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

const SITTING = 20 * 60000;                     // a longer step between two typed messages starts a new sitting

// Runs of the human's messages with less than 20 minutes between two, as calc-core.mjs counts a sitting.
export function sittings(messages) {
  let n = 0, last = null;
  for (const { t } of messages) { if (t === null) continue; if (last === null || t - last > SITTING) n++; last = t; }
  return n;
}

// An agent call of this plugin: of a type agent-swarm:, or flagged so by bare(), which leaves the type out.
const isOwn = (c) => c.own === 'yes' || (typeof c.type === 'string' && c.type.startsWith('agent-swarm:'));

// A session without the text of its log: times, counts, the model names of the price list and, per agent call, whether it
// names its log and whether it is this plugin's. A caller that writes a session to a file takes this.
export function bare(session) {
  const call = ({ t, model, context, fresh, cacheWrite, cacheRead, output, cacheWrite1h }) => ({ t, model: modelName(model) ? model.match(/(opus|fable|mythos|sonnet|haiku)-[\d-]+/)[0] : 'unknown', context, fresh, cacheWrite, cacheRead, output, cacheWrite1h });
  return { start: session.start, end: session.end, calls: session.calls.map(call),
    compactions: session.compactions.map(({ t, before, after, trigger }) => ({ t, before, after, trigger: trigger === 'manual' ? 'manual' : 'auto' })),
    agentCalls: session.agentCalls.map((c) => ({ t: c.t, agentId: c.agentId ? 'yes' : null, own: isOwn(c) ? 'yes' : null })), humanMessages: (session.humanMessages ?? []).map(({ t }) => ({ t })) };
}

// session: of the main log; agents: the sessions of its agents' logs, when the reader gave them.
export function analyse(session, agents = []) {
  const main = replies(session);
  const lists = agents.map((a) => replies(a));
  const flat = [main, ...lists].flat();
  const totals = add(flat);
  const raw = { cacheWrite: 0, cacheRead: 0, input: 0 };
  for (const s of [session, ...agents]) for (const c of s.calls) { raw.cacheWrite += c.cacheWrite; raw.cacheRead += c.cacheRead; raw.input += c.fresh; }
  // What a new session starts with: the context this log's replies had right after a compaction, else its first context.
  const after = flat.filter((r) => r.starts && r.again > 0);
  const own = after.length ? median(after.map((r) => r.context)) : main[0]?.context ?? 0;
  const start = { start: own, stored: after.length ? median(after.map((r) => r.fresh)) : own, fromLog: after.length > 0 };
  const names = [...new Set([session, ...agents].flatMap((s) => s.calls.map((c) => modelName(c.model))))];
  // The agents the logs started; an older log does not name their logs, so there a call counts as one.
  const calls = [session, ...agents].flatMap((s) => s.agentCalls), named = calls.filter((c) => c.agentId).length;
  // For workingMinutes(): the times of the main session and of each agent's. For sittingsSpan(): when the person typed.
  const times = [session, ...agents].flatMap((s) => [s.start, s.end, ...[s.calls, s.agentCalls, s.humanMessages ?? []].flatMap((list) => list.map((x) => x.t))])
    .filter((t) => t !== null).sort((x, y) => x - y);
  const typed = (session.humanMessages ?? []).map((m) => m.t).filter((t) => t !== null);
  // For contentOf(): what the starts and the compactions put into totals.fresh. startFresh: the first context of each session that has a reply,
  // the main session first and then the agents as they are handed in. afterFresh: over the same sessions in that order, what each first reply
  // after a compaction did not send again, where it is not its session's first.
  const startFresh = [main, ...lists].filter((l) => l.length).map((l) => l[0].fresh);
  const afterFresh = [main, ...lists].flatMap((l) => l.filter((r, i) => i > 0 && r.starts).map((r) => r.fresh));
  return {
    main, agents: lists, totals, raw, start, startFresh, afterFresh,
    minutes: session.start !== null ? (Math.max(session.end, ...agents.map((a) => a.end ?? 0)) - session.start) / 60000 : 0,
    compactions: session.compactions, agentCalls: session.agentCalls,
    compactionCount: [session, ...agents].reduce((n, s) => n + s.compactions.length, 0),
    compactedAt: median([session, ...agents].flatMap((s) => s.compactions.map((c) => c.before)).filter((x) => x > 0)),
    selfCut: selfCut([session, ...agents], -Infinity),
    left: median([session, ...agents].flatMap((s) => s.compactions.map((c) => c.after)).filter((x) => x > 0)),
    agentCallCount: calls.length, missing: Math.max(0, (named || (agents.length ? 0 : calls.length)) - agents.length),
    ownAgentCalls: calls.filter(isOwn).length, times, typed,
    humanMessages: session.humanMessages?.length ?? 0, sittings: sittings(session.humanMessages ?? []),
    models: names.filter(Boolean), unpriced: names.includes(null),
  };
}

// Whether a replay a = analyse(...) ran with this plugin: half or more of its agent calls are the plugin's, and one at least.
export function ranWithSkill(a) {
  return a.ownAgentCalls >= 1 && 2 * a.ownAgentCalls >= a.agentCallCount;
}

// The clock of a replay in minutes, without its long pauses: its last time less its first, less each step between two
// neighbouring times of `gap` minutes or more. 0 with fewer than two times.
export function workingMinutes(a, gap) {
  const { times } = a;
  if (times.length < 2) return 0;
  let pauses = 0;
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] >= gap * 60000) pauses += times[i] - times[i - 1];
  return (times.at(-1) - times[0] - pauses) / 60000;
}

// How long the person sat with the main session, in minutes: the sum over its sittings, as sittings() counts them, of the
// last typed message less the first. A sitting of one message adds 0.
export function sittingsSpan(a) {
  let span = 0, first = null, last = null;
  for (const t of a.typed) {
    if (last === null) first = t;
    else if (t - last > SITTING) { span += last - first; first = t; }
    last = t;
  }
  return last === null ? 0 : (span + last - first) / 60000;
}

// The states of a row whose column has no figure yet. A row in another state than `ok` and these is outside the jobs.
const NO_COLUMN = ['open', 'refused'];
// Whether a row of the calculation holds figures. A row that names no state counts as one that does.
const hasFigures = (row) => Boolean(row) && (row.state ?? 'ok') === 'ok';

// What the five designs and the 250k limit save on one log, by two rows of the calculation for its job.
// log:   { cost, minutes, sent }: the log's tokens at list price (USD), its clock (minutes), tokens sent (M)
// held:  { cost, sent } of hold(a, 250000) on the log, or null
// ran:   the calculation's row for the setup the session ran in; other: its row for the side the log is set against
// pay:   USD an hour. ranWith: 'skill' or 'noskill', the setup of `ran`. unpriced: a model of the log has no list price.
//
// 1. The log gives the level of the side it ran on: its dollars of tokens and its clock.
// 2. His minutes are the rows', on the log's clock: a row's humanLoad times (the log's clock / the ran row's time), and on
//    the side it ran on no more than the log's clock.
// 3. A log that ran without the skill is first held at 250k: the ratio of the two rows is applied to the held log's dollars.
//    The limit's part (the log less the held log) and the designs' part (the held log less the other side) add up to the
//    saving on tokens. The clock is not held.
// 4. A log that ran with the skill: the ratio is applied to the log as it ran. What hold() finds on it is in no saved figure.
// 5. A count of tokens sent is given for the other side when the two rows carry `tokens`; no ratio of dollars stands for one.
//
// Returns { state, mark, ran, other, without, withThem, saved, limit }: `ran` is the log's side and `other` the side set
// against it, `without` and `withThem` the same two by what they hold, `saved` is `without` less `withThem`, under 0 where
// they cost more, and `limit` is { sent, usd, inSum }. A figure that cannot be had is null. When a row holds no figures the
// state is `open` or `outside`, `ran` holds the log's own, and `other`, `saved` and `mark` are null.
export function compare({ log, held = null, ran, other, pay, ranWith, unpriced = false }) {
  const priced = !unpriced && log.cost > 0;
  const bill = (tokensUsd, humanLoad) => (tokensUsd === null || humanLoad === null ? null : tokensUsd + pay * humanLoad / 60);
  const inSum = ranWith === 'noskill' && held !== null;
  const limit = held === null ? null : { sent: log.sent - held.sent, usd: priced ? log.cost - held.cost : null, inSum };
  const asRan = { tokensUsd: priced ? log.cost : null, sent: log.sent, time: log.minutes, humanLoad: null, rightAtCheckin: null, bill: null };
  if (!hasFigures(ran) || !hasFigures(other)) {
    const state = [ran, other].some((row) => NO_COLUMN.includes(row?.state)) ? 'open' : 'outside';
    return { state, ran: asRan, other: null, saved: null, limit, mark: null };
  }

  const level = ran.time > 0 ? log.minutes / ran.time : null;
  const his = (row) => (level === null || row.humanLoad === null || row.humanLoad === undefined ? null : row.humanLoad * level);
  const ratio = (f) => (ran[f] > 0 && other[f] !== null && other[f] !== undefined ? other[f] / ran[f] : null);
  const kt = ratio('tokensUsd'), kc = ratio('time'), kn = ratio('tokens'), base = inSum ? held : log;
  asRan.humanLoad = his(ran) === null ? null : Math.min(his(ran), log.minutes);
  asRan.rightAtCheckin = ran.rightAtCheckin ?? null;
  asRan.bill = bill(asRan.tokensUsd, asRan.humanLoad);
  const set = { tokensUsd: priced && kt !== null ? base.cost * kt : null, sent: kn === null ? null : base.sent * kn,
    time: kc === null ? null : log.minutes * kc, humanLoad: his(other), rightAtCheckin: other.rightAtCheckin ?? null };
  set.bill = bill(set.tokensUsd, set.humanLoad);

  const [withThem, without] = ranWith === 'skill' ? [asRan, set] : [set, asRan];
  const less = (f) => (without[f] === null || withThem[f] === null ? null : without[f] - withThem[f]);
  const tokensUsd = less('tokensUsd');
  return { state: priced ? 'ok' : 'unpriced', mark: ran.mark ?? other.mark ?? null, ran: asRan, other: set, withThem, without, limit,
    saved: { bill: less('bill'), tokensUsd, sent: less('sent'), time: less('time'), humanLoad: less('humanLoad'),
      designsUsd: tokensUsd === null ? null : tokensUsd - (inSum ? limit.usd : 0) } };
}
