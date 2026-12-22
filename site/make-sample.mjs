#!/usr/bin/env node
// make-sample.mjs: draws one session from a folder of Claude Code logs and writes its numbers to site/src/sample.mjs, the
// session the page plays before a visitor opens one of their own.
//
// The set: the logs of main sessions (a .jsonl directly in a project folder of --logs that is not an agent's log) with
//   - a message that a person typed,
//   - 20 replies or more,
//   - a compaction that came by itself,
//   - a model of the price list on each reply, the replies of its agents counted.
// Not in the set: a log changed in the 60 minutes before the draw, or after its time (a session that still runs), a log
// whose main session starts after the draw, and a session whose sample file would pass 300 KB.
// The draw: seed 20261222, one session of the set, taken in the order of the sessions' starts, by the generator below.
// The same logs, seed and time of the draw give the same pick.
//
// The sample file holds token counts, times in milliseconds counted from the start of the session, model names, for
// each compaction whether it came by itself, and for each agent call whether it names its log and whether it is of a type
// of this plugin. It holds no text, id, path or clock time of the log.
//
//   node site/make-sample.mjs --logs <folder> [--seed <n>] [--at <ISO time>] [--report <file>]
//
// --logs is the projects folder of Claude Code (~/.claude/projects); an agent's log lies under <session>/subagents there.
// --at is the time the draw is made at, in place of the clock; without it, now. The two rules of the draw's time read it.
// --report also writes what the draw saw and picked. It names sessions and project folders: keep it out of a repository.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readSession } from '../log-core.mjs';
import { analyse, bare, modelName } from './src/replay-core.mjs';

const SEED = 20261222;
const MIN_REPLIES = 20;
const RUNNING = 60 * 60000;          // a log changed this recently is of a session that still runs
const MAX_BYTES = 300 * 1024;
const NAME = 'A real session, picked by a seeded draw';
const OUT = new URL('./src/sample.mjs', import.meta.url);

// mulberry32, written here so that the pick does not hang on the version of Node.
function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const read = (path) => readSession(readFileSync(path, 'utf8').split('\n'));

function agentLogs(project, id) {
  const folder = join(project, id, 'subagents');
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true }).filter((f) => f.endsWith('.jsonl')).sort().map((f) => join(folder, f));
}

// A session with each of its times less `by`.
function shifted(s, by) {
  const at = (t) => (t === null ? null : t - by);
  const each = (list) => list.map((x) => ({ ...x, t: at(x.t) }));
  return { start: at(s.start), end: at(s.end), calls: each(s.calls), compactions: each(s.compactions), agentCalls: each(s.agentCalls), humanMessages: each(s.humanMessages) };
}

// What goes into the file is a number, null, a model name of the price list, auto, manual or yes. A value of a log that
// is none of these ends the run.
const num = (x) => {
  if (x === null || Number.isFinite(x)) return String(x);
  throw new Error('a value in a log that should be a number is not one');
};
const word = (x) => {
  if (x === null) return 'null';
  if (['auto', 'manual', 'yes'].includes(x) || (/^(opus|fable|mythos|sonnet|haiku)-[\d-]+$/.test(x) && modelName(x))) return `'${x}'`;
  throw new Error('a value in a log that should be a word of the sample is not one');
};

// The text of sample.mjs for one session: its replies as rows of numbers, and the code that makes bare() sessions of them.
function sampleText({ main, agents }) {
  const models = [...new Set([main, ...agents].flatMap((s) => s.calls.map((c) => c.model)))].sort();
  const list = (items, perLine) => {
    const lines = [];
    for (let i = 0; i < items.length; i += perLine) lines.push(`${items.slice(i, i + perLine).join(',')},`);
    return lines.length ? `[\n${lines.join('\n')}\n]` : '[]';
  };
  const one = (s) => `session(${num(s.start)}, ${num(s.end)}, ${[
    list(s.calls.map((c) => `[${[num(c.t), models.indexOf(c.model), num(c.fresh), num(c.cacheWrite), num(c.cacheWrite1h), num(c.cacheRead), num(c.output)]}]`), 4),
    list(s.compactions.map((c) => `[${num(c.t)},${num(c.before)},${num(c.after)},${word(c.trigger)}]`), 4),
    list(s.agentCalls.map((c) => `[${num(c.t)},${word(c.agentId)},${word(c.own)}]`), 8),
    list(s.humanMessages.map((m) => num(m.t)), 12),
  ].join(', ')})`;
  return `// sample.mjs: one real session of Claude Code, which the page plays before a visitor opens one of their own.
// Written by site/make-sample.mjs, which states the rule of the draw and the seed: run it to write this file again.
// Times are milliseconds counted from the start of the session; the other numbers are token counts. No text of the log.
// STOCK: where Claude Code compacts with nothing changed, https://code.claude.com/docs/en/model-config, read 2026-12-22.
export const STOCK = 367000;

const MODELS = [${models.map(word).join(', ')}];

// A reply: [t, model, fresh, cacheWrite, cacheWrite1h, cacheRead, output]; its context is fresh + cacheWrite + cacheRead.
// A compaction: [t, context before, context after, how]. A typed message: t.
// An agent call: [t, whether it names its log, whether it is of a type of this plugin], each of the two 'yes' or null.
const session = (start, end, calls, compactions, agentCalls, typed) => ({
  start, end,
  calls: calls.map(([t, m, fresh, cacheWrite, cacheWrite1h, cacheRead, output]) => ({ t, model: MODELS[m], context: fresh + cacheWrite + cacheRead, fresh, cacheWrite, cacheRead, output, cacheWrite1h })),
  compactions: compactions.map(([t, before, after, trigger]) => ({ t, before, after, trigger })),
  agentCalls: agentCalls.map(([t, agentId, own]) => ({ t, agentId, own })),
  humanMessages: typed.map((t) => ({ t })),
});

export function sampleSession() {
  return {
    name: '${NAME}',
    main: ${one(main)},
    agents: [${agents.map((a) => `\n    ${one(a)},`).join('')}
    ],
  };
}
`;
}

// The logs under `root`: how many stand after each rule; each session that stands after all rules but the size of its
// sample file, in the order of the sessions' starts; and the sessions that a rule after the compaction left out before that.
function collect(root, now) {
  const seen = { logs: 0, typed: 0, long: 0, compacted: 0, idle: 0, priced: 0 }, sessions = [], left = [];
  for (const d of readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const project = join(root, d.name);
    for (const f of readdirSync(project, { withFileTypes: true })) {
      if (!f.isFile() || !f.name.endsWith('.jsonl')) continue;
      const path = join(project, f.name), id = f.name.slice(0, -6), main = read(path);
      if (main.agentId !== null) continue;          // the log of an agent
      if (main.start > now) continue;               // a session that started after the time of the draw
      seen.logs++;
      if (!main.humanMessages.length) continue;
      seen.typed++;
      if (main.calls.length < MIN_REPLIES) continue;
      seen.long++;
      if (!main.compactions.some((c) => c.trigger === 'auto')) continue;
      seen.compacted++;
      const idle = now - statSync(path).mtimeMs;
      if (idle < RUNNING) { left.push({ id, project: d.name, why: idle < 0 ? 'changed after the time of the draw' : 'changed in the last 60 minutes' }); continue; }
      seen.idle++;
      const agents = agentLogs(project, id).map(read).filter((a) => a.calls.length).sort((a, b) => a.start - b.start);
      const by = main.start - 1000;
      const s = { id, project: d.name, at: main.start, read: [main, ...agents], main: shifted(bare(main), by), agents: agents.map((a) => shifted(bare(a), by)) };
      if ([s.main, ...s.agents].some((x) => x.calls.some((c) => c.model === 'unknown'))) { left.push({ id, project: d.name, why: 'a reply of a model with no price' }); continue; }
      seen.priced++;
      s.text = sampleText(s);
      s.bytes = Buffer.byteLength(s.text);
      sessions.push(s);
    }
  }
  sessions.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  return { seen, sessions, left };
}

// What the draw saw and picked, as Markdown.
function report({ seen, sessions, left }, set, pick, seed, at) {
  const n = (x) => x.toLocaleString('en-US');
  const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const figures = (s) => {
    const a = analyse(s.main, s.agents), contexts = a.main.map((r) => r.context);
    const auto = s.main.compactions.filter((c) => c.trigger === 'auto' && c.before > 0);
    return {
      a, replies: a.totals.calls, hours: (a.minutes / 60).toFixed(1), agents: a.agents.length, compactions: a.compactionCount,
      low: contexts.reduce((m, c) => Math.min(m, c)), high: contexts.reduce((m, c) => Math.max(m, c)), top: a.totals.top,
      usd: a.totals.cost.toFixed(2), share: a.totals.again / a.totals.sent,
      cut: auto.length ? median(auto.map((c) => c.before)) : null,
      plugin: a.ownAgentCalls, started: a.agentCallCount,
    };
  };
  const rows = sessions.map((s) => {
    const f = figures(s), place = set.includes(s) ? `${set.indexOf(s) + 1}${s === pick ? ' (picked)' : ''}` : `out: over ${MAX_BYTES / 1024} KB`;
    return `| ${place} | ${s.id.slice(0, 8)} | ${s.project} | ${n(s.main.calls.length)} | ${n(f.replies)} | ${f.compactions} | ${f.cut === null ? '-' : n(f.cut)} | ${f.agents} | ${f.plugin} of ${f.started} | ${f.hours} | ${f.usd} | ${n(f.top)} | ${n(s.bytes)} |`;
  });
  const f = figures(pick), m = pick.main, all = [m, ...pick.agents];
  const count = (key) => all.reduce((sum, s) => sum + s[key].length, 0);
  const tooBig = sessions.filter((s) => !set.includes(s));
  return `# The draw of the page's sample

Written by site/make-sample.mjs on ${new Date().toISOString()}, seed ${seed}. ${at === undefined ? '' : `The draw is made as at ${new Date(at).toISOString()} (\`--at\`): a log that started or was changed after that time is not in it. `}It is for your read before the page is public. Keep it out of the repository: it names sessions and project folders.

## The rule

The set: the logs of your main sessions (not the logs of agents) with a message you typed, ${MIN_REPLIES} replies or more, a compaction that came by itself, and a price for the model of each reply. Out: a log changed in the 60 minutes before the draw or after its time (a session that still runs), a log whose main session starts after the draw, and a session whose sample file would pass ${MAX_BYTES / 1024} KB (${n(MAX_BYTES)} bytes).

The draw: the set in the order of the sessions' starts, and the first number of a generator (mulberry32) seeded with ${seed}. A later run without \`--at\` sees the logs as they are then: a new or newly idle session changes the set, and then the pick can change. A later run with \`--at\` set to the time of this draw leaves out a session that started after it and a log changed after it.

## What the script saw

| Rule | Logs left |
|---|---|
| main sessions' logs | ${seen.logs} |
| with a message you typed | ${seen.typed} |
| with ${MIN_REPLIES} replies or more | ${seen.long} |
| with a compaction that came by itself | ${seen.compacted} |
| not changed in the 60 minutes before the draw or after it | ${seen.idle} |
| with a price for each model | ${seen.priced} |
| sample file of ${MAX_BYTES / 1024} KB at most: the set | ${set.length} |

The set lies in ${new Set(set.map((s) => s.project)).size} project folder(s).

The size limit takes out ${tooBig.length ? tooBig.map((s) => `${s.id.slice(0, 8)} (${n(s.bytes)} bytes)`).join(', ') : 'no session'}. The two rules before it take out ${left.length ? `these:\n\n${left.map((s) => `- ${s.id.slice(0, 8)} (${s.project}): ${s.why}`).join('\n')}` : 'no session.'}

## The sessions

"Compacted at" is the median context of the main session when it was compacted by itself. "Agents of this plugin" is how many of the agent calls of the session and its agents name a type of this plugin. "Sample, bytes" is the size the sample file would have.

| Place in the set | Id | Project folder | Replies, main | Replies, with agents | Compactions | Compacted at, tokens | Agent logs | Agents of this plugin | Hours | List price, USD | Largest context, tokens | Sample, bytes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

## The picked one

Place ${set.indexOf(pick) + 1} of ${set.length}: ${pick.id.slice(0, 8)}, in ${pick.project}.

${f.plugin ? `It ran with this plugin: ${f.plugin} of its ${f.started} agent calls name a type of the plugin.` : `No agent call of it names a type of this plugin (${f.started} agent calls): by that it is a plain session.`} The main session was compacted by itself at a median context of ${f.cut === null ? '-' : n(f.cut)} tokens.

## What site/src/sample.mjs holds

The words the page shows as its name: "${NAME}". Then one main session and ${pick.agents.length} agent sessions, and of them:

| Field | Count | What it is |
|---|---|---|
| start, end | ${all.length} sessions | milliseconds counted from the start of the main session, which is 1000 |
| calls | ${n(count('calls'))} replies | per reply: t, model, context, fresh, cacheWrite, cacheRead, output, cacheWrite1h (a time, token counts, one model name) |
| compactions | ${count('compactions')} | t, context before, context after, auto or manual |
| agentCalls | ${count('agentCalls')} | t, yes where the call names the agent's log, and yes where the call is of a type of this plugin |
| humanMessages | ${count('humanMessages')} | the time of each message you typed, and nothing of its words |

Models: ${[...new Set(all.flatMap((s) => s.calls.map((c) => c.model)))].sort().join(', ')}. The file holds no prompt, file name, path, tool, session id, project name or clock time.

One reply of it as an example, the second of the main session:

\`\`\`
${JSON.stringify(m.calls[1])}
\`\`\`

## What the page will show of it

From analyse(main, agents) of site/src/replay-core.mjs.

| Figure | Value |
|---|---|
| Replies, agents counted | ${n(f.replies)} (${n(m.calls.length)} in the main session) |
| Hours from the first line to the last | ${f.hours} |
| Agents | ${f.agents}${f.a.missing ? `, and ${f.a.missing} more whose logs were not found: the page says so` : ''} |
| Compactions | ${f.compactions} |
| Context of a reply in the main session, smallest and largest | ${n(f.low)} and ${n(f.high)} tokens |
| Largest context, agents counted | ${n(f.top)} tokens |
| Share of the tokens sent that were history, sent again | ${(f.share * 100).toFixed(1)}% |
| Dollars at list price | ${f.usd} USD |
`;
}

const { values } = parseArgs({ options: { logs: { type: 'string' }, seed: { type: 'string', default: String(SEED) }, at: { type: 'string' }, report: { type: 'string' } } });
const at = values.at === undefined ? undefined : Date.parse(values.at);
if (!values.logs || Number.isNaN(at)) {
  console.error('usage: node site/make-sample.mjs --logs <folder> [--seed <n>] [--at <ISO time>] [--report <file>]');
  process.exit(1);
}
const seed = Number(values.seed), now = at ?? Date.now();
const found = collect(values.logs, now);
const set = found.sessions.filter((s) => s.bytes <= MAX_BYTES);
if (!set.length) {
  console.error(`no session of ${found.seen.logs} logs meets the rule of the set`);
  process.exit(1);
}
const pick = set[Math.floor(generator(seed)() * set.length)];
writeFileSync(OUT, pick.text);
if (values.report) writeFileSync(values.report, report(found, set, pick, seed, at));
console.log(`${found.seen.logs} logs, ${set.length} in the set; seed ${seed}; site/src/sample.mjs: ${pick.bytes} bytes`);
