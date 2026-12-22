// log-core.mjs: reads one Claude Code log (a .jsonl under ~/.claude/projects) and returns its numbers.
// No import, no network, no file access: a browser and a script run the same code, and the caller hands in the lines.
//
//   readSession(lines, options) -> {
//     model,                 the model of most of its replies
//     start, end,            milliseconds since 1970, null in a log with no time
//     agentId,               the agent this log belongs to, null for a main session
//     calls:       [{ t, model, context, fresh, cacheWrite, cacheRead, output, cacheWrite1h, id, tools }]
//     compactions: [{ t, before, after, trigger }]
//     agentCalls:  [{ t, type, description, id, agentId }]
//     humanMessages: [{ t }] what a person typed, in the order of time, also what they typed while a call was running
//   }
//
// A call is one reply of the model. context = fresh + cacheWrite + cacheRead: the tokens sent for it.
// fresh: sent with no cache. cacheWrite: sent and stored (cacheWrite1h of them for an hour). cacheRead: history sent again.
// A reply stands on several lines of the log, one per block, with one message id and one usage: it counts once.
// tools: the names of the tools the reply called, [{ name }]; with { targets: true } also the file or command it named,
// which is text of the log: leave it out of anything you publish.
//
// A log of 80 MB: createReader() takes a line at a time, so the caller need not hold the file as one string.

const time = (o) => { const t = Date.parse(o.timestamp); return Number.isFinite(t) ? t : null; };
const count = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

// What a tool call named, in a few words: a file's name without its folders, or the start of a command.
function targetOf(input) {
  if (!input || typeof input !== 'object') return '';
  const file = input.file_path ?? input.notebook_path;
  if (typeof file === 'string') return file.split(/[\\/]/).pop();
  const words = input.pattern ?? input.description ?? input.command ?? input.query ?? input.url ?? input.skill ?? '';
  return String(words).split('\n')[0].slice(0, 80);
}

// Whether a user line is a message a person typed. Newer logs say so (origin.kind); in older ones it is a text that is
// no tool result, no summary, no note of the program and no tag such as <task-notification>.
function isHuman(o) {
  if (o.isMeta || o.isCompactSummary || o.isSidechain || o.agentId) return false;
  if (o.origin?.kind) return o.origin.kind === 'human';
  const c = o.message?.content;
  const text = typeof c === 'string' ? c : Array.isArray(c) && c.every((b) => b.type !== 'tool_result') ? c.find((b) => b.type === 'text')?.text : null;
  return typeof text === 'string' && text.trim() !== '' && !/^\s*<[a-z-]+>/.test(text) && !/^\s*\[(SYSTEM|Request interrupted)/.test(text);
}

export function createReader({ targets = false } = {}) {
  const calls = new Map();      // message id -> call
  const agents = new Map();     // tool_use id -> agent call
  const compactions = [];
  const humanMessages = [];
  let start = null, end = null, agentId = null, main = false, bad = 0, lines = 0;

  const seenAt = (t) => {
    if (t === null) return;
    if (start === null || t < start) start = t;
    if (end === null || t > end) end = t;
  };

  function assistant(o, t) {
    const m = o.message;
    if (!m || m.model === '<synthetic>') return;
    if (o.isSidechain || o.agentId) agentId ??= o.agentId ?? null; else main = true;
    const id = m.id ?? o.uuid ?? `line-${lines}`;
    let call = calls.get(id);
    if (m.usage) {
      const u = m.usage;
      const fresh = count(u.input_tokens), cacheWrite = count(u.cache_creation_input_tokens), cacheRead = count(u.cache_read_input_tokens);
      if (!call) {
        call = { t, model: m.model ?? 'unknown', context: 0, fresh: 0, cacheWrite: 0, cacheRead: 0, output: 0, cacheWrite1h: 0, id, tools: [] };
        calls.set(id, call);
      }
      Object.assign(call, { context: fresh + cacheWrite + cacheRead, fresh, cacheWrite, cacheRead,
        output: Math.max(call.output, count(u.output_tokens)), cacheWrite1h: count(u.cache_creation?.ephemeral_1h_input_tokens) });
    }
    for (const b of Array.isArray(m.content) ? m.content : []) {
      if (b.type !== 'tool_use') continue;
      call?.tools.push(targets ? { name: b.name, target: targetOf(b.input) } : { name: b.name });
      if (b.name === 'Agent' || b.name === 'Task') {
        agents.set(b.id, { t, type: b.input?.subagent_type ?? 'general-purpose', description: b.input?.description ?? '', id: b.id, agentId: null });
      }
    }
  }

  function push(line) {
    lines += 1;
    // A cheap look first: most bytes of a log are in lines this reader does not use.
    const usage = line.includes('"usage"'), boundary = line.includes('"compact_boundary"');
    const queued = line.includes('"queued_command"');
    const user = !usage && !boundary && !queued && line.includes('"type":"user"');
    if (!usage && !boundary && !user && !queued) return;
    if (user && line.includes('"tool_use_id"') && !line.includes('"toolUseResult"')) return;
    let o;
    try { o = JSON.parse(line); } catch { bad += 1; return; }
    const t = time(o);
    if (o.type === 'assistant') { seenAt(t); assistant(o, t); return; }
    if (o.type === 'system' && o.subtype === 'compact_boundary') {
      seenAt(t);
      const c = o.compactMetadata ?? {};
      compactions.push({ t, before: c.preTokens ?? null, after: c.postTokens ?? null, trigger: c.trigger ?? null });
      return;
    }
    // Typed while a call was running: it stands as an attachment, and no user line repeats it.
    if (o.type === 'attachment' && o.attachment?.type === 'queued_command') {
      const a = o.attachment;
      if (a.origin?.kind !== 'human' || a.isMeta || o.isSidechain || o.agentId) return;
      const typed = time(a) ?? t;
      seenAt(typed);
      humanMessages.push({ t: typed });
      return;
    }
    if (o.type !== 'user') return;
    seenAt(t);
    const started = o.toolUseResult?.agentId;
    if (started) {
      for (const b of Array.isArray(o.message?.content) ? o.message.content : []) {
        const a = agents.get(b.tool_use_id);
        if (a) a.agentId = started;
      }
    } else if (isHuman(o)) humanMessages.push({ t });
  }

  function done() {
    const list = [...calls.values()].filter((c) => c.context + c.output > 0);
    const perModel = {};
    for (const c of list) perModel[c.model] = (perModel[c.model] ?? 0) + 1;
    const model = Object.keys(perModel).sort((a, b) => perModel[b] - perModel[a])[0] ?? null;
    humanMessages.sort((a, b) => a.t - b.t);
    return { model, start, end, agentId: main ? null : agentId, calls: list, compactions, agentCalls: [...agents.values()], humanMessages, lines, bad };
  }

  return { push, done };
}

export function readSession(lines, options) {
  const reader = createReader(options);
  for (const line of lines) if (line) reader.push(line);
  return reader.done();
}

// The totals of a list of calls, of one log or of several. `seen`, a Set the caller keeps, leaves out a reply that an
// earlier log already held: a resumed session copies the replies it starts from.
export function sumCalls(calls, seen = new Set()) {
  const s = { calls: 0, sent: 0, fresh: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, output: 0 };
  for (const c of calls) {
    if (c.id !== undefined) { if (seen.has(c.id)) continue; seen.add(c.id); }
    s.calls += 1; s.sent += c.context; s.fresh += c.fresh; s.cacheWrite += c.cacheWrite; s.cacheWrite1h += c.cacheWrite1h ?? 0;
    s.cacheRead += c.cacheRead; s.output += c.output;
  }
  return s;
}
