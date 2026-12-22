// sample.mjs: a made-up session, as the lines of a Claude Code log, for a visitor who has not opened a log of their own.
// Nobody ran it: the job, the file names and the numbers are invented. The page says so beside it.
// It compacts where Claude Code does with nothing changed: https://code.claude.com/docs/en/model-config, read 2026-12-22.
export const STOCK = 367000;

const START = Date.parse('2026-01-12T09:02:00Z');

// The same numbers at each visit.
function dice(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

const STEPS = [
  ['Read', 'routes.ts', 9], ['Grep', 'rateLimit', 3], ['Read', 'server.log', 31], ['Read', 'limits.ts', 6], ['Edit', 'limits.ts', 1], ['Bash', 'Run the tests', 14],
  ['Read', 'store.ts', 8], ['Edit', 'store.ts', 1.5], ['Bash', 'Run the tests', 12], ['Read', 'README.md', 5], ['Edit', 'routes.ts', 2], ['Bash', 'Start the server', 7],
];

function log({ id, seed, from, replies, start, grow, model, compactAt = Infinity, compactTo = 0, pauses = {}, agents = {}, says = {} }) {
  const next = dice(seed), lines = [];
  let t = from, context = start, cached = 0;
  const at = () => new Date(t).toISOString();
  const side = id === 'main' ? {} : { isSidechain: true, agentId: id };
  const push = (o) => lines.push(JSON.stringify({ timestamp: at(), ...side, ...o }));
  for (let i = 0; i < replies; i++) {
    if (says[i]) { push({ type: 'user', origin: { kind: 'human' }, message: { role: 'user', content: says[i] } }); t += 4000; }
    if (pauses[i]) { t += pauses[i] * 60000; cached = Math.min(cached, start * 0.7); }
    if (context > compactAt) {
      push({ type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto', preTokens: context, postTokens: compactTo } });
      context = compactTo; cached = Math.round(start * 0.7); t += 20000;
    }
    const [name, target, size] = STEPS[Math.floor(next() * STEPS.length)];
    const output = Math.round(250 + next() * next() * 3800);
    const started = agents[i];
    const tool = started
      ? { type: 'tool_use', id: `t-${id}-${i}`, name: 'Agent', input: { subagent_type: started.type, description: started.description, prompt: 'made up' } }
      : { type: 'tool_use', id: `t-${id}-${i}`, name, input: /Read|Edit/.test(name) ? { file_path: `/made-up/${target}` } : { description: target } };
    push({ type: 'assistant', message: { id: `sample-${id}-${i}`, model, role: 'assistant', content: [tool],
      usage: { input_tokens: 2, cache_creation_input_tokens: context - cached - 2, cache_read_input_tokens: cached, output_tokens: output,
        cache_creation: { ephemeral_1h_input_tokens: context - cached - 2, ephemeral_5m_input_tokens: 0 } } } });
    if (started) push({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `t-${id}-${i}`, content: 'started' }] }, toolUseResult: { status: 'async_launched', agentId: started.id } });
    cached = context;
    context += output + Math.round((started ? 0.4 : size) * 1000 * grow * (0.35 + next()));
    t += 9000 + next() * 26000;
  }
  return lines;
}

export function sampleLogs() {
  const minute = 60000;
  const agents = {
    64: { id: 'sample-a', type: 'Explore', description: 'Find where the limits are read' },
    96: { id: 'sample-b', type: 'general-purpose', description: 'Write the missing tests' },
    131: { id: 'sample-c', type: 'general-purpose', description: 'Review the change' },
  };
  return {
    name: 'A made-up session',
    main: log({ id: 'main', seed: 7, from: START, replies: 212, start: 26000, grow: 0.42, model: 'claude-opus-5-6', compactAt: STOCK, compactTo: 58000,
      pauses: { 88: 74, 150: 26 }, agents, says: { 0: 'made up', 41: 'made up', 88: 'made up', 150: 'made up', 189: 'made up' } }),
    agents: [
      log({ id: 'sample-a', seed: 21, from: START + 24 * minute, replies: 34, start: 19000, grow: 0.36, model: 'claude-sonnet-5-6' }),
      log({ id: 'sample-b', seed: 5, from: START + 114 * minute, replies: 58, start: 21000, grow: 0.3, model: 'claude-opus-5-6' }),
      log({ id: 'sample-c', seed: 90, from: START + 128 * minute, replies: 27, start: 20000, grow: 0.5, model: 'claude-opus-5-6' }),
    ],
  };
}
