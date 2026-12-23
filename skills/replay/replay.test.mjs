// Tests of what replay.mjs chooses beyond the words of its spec (replay-spec.test.mjs holds those): the call that opens the
// browser on each system, a log read over many pieces, and a log that does not read. Each case runs the script as a process
// on made logs under the temp folder, with a home folder of its own.
// Run: node --test skills/replay/replay.test.mjs
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const REPLAY = join(dirname(fileURLToPath(import.meta.url)), 'replay.mjs');

const made = [];
after(() => { for (const folder of made) rmSync(folder, { recursive: true, force: true }); });
const scratch = () => { const folder = mkdtempSync(join(tmpdir(), 'agent-swarm-replay-')); made.push(folder); return folder; };

// Loaded into the script's process before the script. It records each spawn and starts nothing; a test of the real start
// swaps in a harmless command. It can give another system's name, and refuse to open a log whose path holds "locked".
const PRELOAD = `
const cp = require('node:child_process'), fs = require('node:fs'), { EventEmitter } = require('node:events');
const real = cp.spawn, { TEST_PLATFORM, TEST_CALLS, TEST_OPEN, TEST_MARK } = process.env;
if (TEST_PLATFORM) Object.defineProperty(process, 'platform', { value: TEST_PLATFORM });
cp.spawn = (command, args, options) => {
  fs.appendFileSync(TEST_CALLS, JSON.stringify({ command, args, options }) + '\\n');
  if (TEST_OPEN === 'real') return real(process.env.TEST_SHELL, ['/d', '/c', 'ping -n 2 127.0.0.1 >nul & echo x> "' + TEST_MARK + '"'], options);
  if (TEST_OPEN === 'throws') throw new Error('made by the test');
  const child = new EventEmitter();
  child.unref = () => {};
  if (TEST_OPEN === 'errs') process.nextTick(() => child.emit('error', new Error('made by the test')));
  return child;
};
const stream = fs.createReadStream;
fs.createReadStream = (path, ...rest) => {
  if (String(path).includes('locked')) throw Object.assign(new Error('made by the test'), { code: 'EBUSY', path });
  return stream(path, ...rest);
};
`;

const reply = (n, text = '') => JSON.stringify({
  type: 'assistant', timestamp: new Date(Date.UTC(2026, 11, 1, 10, 0, n)).toISOString(), sessionId: 's',
  message: { id: `m${n}`, model: 'claude-opus-5-6', content: [{ type: 'text', text }], usage: { input_tokens: 3, cache_creation_input_tokens: 100, cache_read_input_tokens: 50, output_tokens: 7 } },
});

/** A home with the given logs under .claude/projects, and the run of replay.mjs on it. */
function run(logs, { args = [], env = {} } = {}) {
  const home = scratch(), root = join(home, '.claude', 'projects'), out = join(home, 'out');
  for (const [at, text] of Object.entries(logs)) {
    mkdirSync(dirname(join(root, at)), { recursive: true });
    writeFileSync(join(root, at), text);
  }
  const preload = join(home, 'preload.cjs'), calls = join(home, 'calls.txt');
  writeFileSync(preload, PRELOAD);
  // The shell of Windows is named as one that is not there, so that a call the stand-in misses starts nothing. Its name has
  // no one case in the environment, and Windows reads one of two: the others are taken out first.
  const all = Object.fromEntries(Object.entries(process.env).filter(([name]) => !['comspec', 'claude_config_dir'].includes(name.toLowerCase())));
  Object.assign(all, { HOME: home, USERPROFILE: home, TEST_CALLS: calls, TEST_SHELL: process.env.ComSpec ?? '', ComSpec: join(home, 'no-shell.exe'), ...env });
  const r = spawnSync(process.execPath, ['--require', preload, REPLAY, '--out', out, ...args], { env: all, encoding: 'utf8', timeout: 60_000 });
  const written = () => { const box = {}; vm.runInNewContext(readFileSync(join(out, 'sessions.js'), 'utf8'), box); return JSON.parse(JSON.stringify(box.SwarmSessions)); };
  return { status: r.status, out: r.stdout, err: r.stderr, home, folder: out, written, calls: () => (existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []) };
}
const ONE = { 'p/s.jsonl': `${reply(1)}\n` };

test('the browser is opened by one call per system, which holds the written page: the path on Windows, the address elsewhere', () => {
  for (const [system, command, args] of [
    ['win32', (r) => join(r.home, 'no-shell.exe'), (page) => ['/d', '/c', 'start', '""', `"${page}"`]],
    ['darwin', () => 'open', (page) => [`${pathToFileURL(page).href}#log`]],
    ['linux', () => 'xdg-open', (page) => [`${pathToFileURL(page).href}#log`]],
  ]) {
    const r = run(ONE, { env: { TEST_PLATFORM: system } });
    assert.equal(r.status, 0, r.err);
    const [call, ...more] = r.calls();
    assert.equal(more.length, 0, system);
    assert.deepEqual([call.command, call.args], [command(r), args(join(r.folder, 'index.html'))], system);
    assert.equal(call.options.stdio, 'ignore', system);
  }
});

test('where no browser opens, the address is printed and the exit code is 0', () => {
  for (const how of ['throws', 'errs']) {
    const r = run(ONE, { env: { TEST_OPEN: how } });
    assert.equal(r.status, 0, `${how}: ${r.err}`);
    assert.equal(r.calls().length, 1, how);
    assert.match(r.out, /file:\/\/\S+#log\r?\n/, how);
  }
});

test('on Windows the script waits for the call that opens the page, so its end does not end that call', { skip: process.platform !== 'win32' && 'Windows only' }, () => {
  const mark = join(scratch(), 'opened.txt');
  const r = run(ONE, { env: { TEST_OPEN: 'real', TEST_MARK: mark } });
  assert.equal(r.status, 0, r.err);
  assert.ok(existsSync(mark), 'the call was ended before it did its work');
});

test('a log read over many pieces: a line longer than a piece, letters of more than one byte, CRLF and no last line end', () => {
  const lines = [reply(1, 'é桌'.repeat(700_000)), ...Array.from({ length: 3000 }, (_, i) => reply(i + 2, '面'.repeat(200)))];
  const r = run({ 'p/s.jsonl': lines.join('\r\n') }, { args: ['--no-open'] });
  assert.equal(r.status, 0, r.err);
  assert.deepEqual(r.written().map((s) => [s.main.calls.length, s.main.calls.reduce((n, c) => n + c.output, 0)]), [[3001, 7 * 3001]]);
});

test('a log that does not read is counted, and the run goes on: an agent\'s log, and a main log whose session is left out', () => {
  const r = run({ 'p/s.jsonl': `${reply(1)}\n`, 'p/s/subagents/agent-locked.jsonl': `${reply(2)}\n`, 'p/locked.jsonl': `${reply(3)}\n` }, { args: ['--no-open'] });
  assert.equal(r.status, 0, r.err);
  assert.match(r.out, /Sessions read: 1, left out: 1 .*could not be read: 2\./);
  assert.deepEqual(r.written().map((s) => [s.main.calls.length, s.agents.length]), [[1, 0]]);
});
