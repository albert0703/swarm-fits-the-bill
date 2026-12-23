// Tests of the command /agent-swarm:replay: page-names.md, section 7, and, for the sessions.js it writes and the page it
// opens, section 3's rows "the page's own hooks" and #all. Written from those rows with replay.mjs not opened. A title
// names the row it holds. The row "its time" has no test: it is measured on a real folder.
// Each test runs the script in a sandbox of its own under the temp folder (a home, a temp folder, the folder it is
// started in), on made logs, and removes it. A guard loaded into the script's process (NODE_OPTIONS) replaces the
// functions of node:child_process that start a program by ones that record the call and start nothing, so that no run
// opens a browser; it also records each write of a file and refuses each network request.
// The script under test is the one in env REPLAY_SCRIPT, else replay.mjs beside this file; SKILL.md is read beside it.
// The two tests of the written page need an installed Edge, Chrome or Chromium (site/tests/cdp.mjs), else they are
// skipped. Both pass on a page that counts the sessions handed to it (piece 12.67).
// Run: node --test skills/replay/replay-spec.test.mjs
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { readSession } from '../../log-core.mjs';
import { bare } from '../../site/src/replay-core.mjs';
import { findBrowser, launch } from '../../site/tests/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(process.env.REPLAY_SCRIPT || join(HERE, 'replay.mjs'));
const SITE = resolve(dirname(SCRIPT), '..', '..', 'site');
const PAGE_FILES = ['index.html', 'page.css', 'page.js', 'sessions.js', 'site.css', 'site.js'];

// ---- the guard in the script's process ----

const GUARD = String.raw`'use strict';
const record = process.env.REPLAY_SPEC_RECORD;
if (record) {
  const fs = require('node:fs'), path = require('node:path'), { fileURLToPath } = require('node:url');
  const { EventEmitter } = require('node:events'), { PassThrough } = require('node:stream'), { promisify } = require('node:util');
  const { openSync, writeSync, closeSync } = fs;    // held before the writes are recorded below
  const say = (entry) => { const fd = openSync(record, 'a'); try { writeSync(fd, JSON.stringify(entry) + '\n'); } finally { closeSync(fd); } };
  say({ kind: 'loaded' });
  if (process.env.REPLAY_SPEC_PLATFORM) Object.defineProperty(process, 'platform', { value: process.env.REPLAY_SPEC_PLATFORM });

  // The functions of node:child_process that start a program. REPLAY_SPEC_BROWSER: "missing" = the program is not
  // there; "fails" = it runs and ends with code 3; else it ends with 0.
  const mode = process.env.REPLAY_SPEC_BROWSER || 'opens';
  const cp = require('node:child_process');
  const note = (how, args) => say({ kind: 'program', how, words: args.flat().filter((a) => typeof a === 'string' || a instanceof URL).map(String) });
  const missing = (how) => Object.assign(new Error(how + ' ENOENT (made by the test)'), { code: 'ENOENT', errno: -2 });
  const failed = () => Object.assign(new Error('Command failed (made by the test)'), { code: 3, status: 3 });
  const trouble = (how) => (mode === 'missing' ? missing(how) : mode === 'fails' ? failed() : null);
  const child = (how, done) => {
    const c = new EventEmitter();
    Object.assign(c, { pid: mode === 'missing' ? undefined : 4242, exitCode: null, signalCode: null, killed: false,
      stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(),
      unref: () => c, ref: () => c, kill: () => true, send: () => true, disconnect: () => {} });
    setImmediate(() => {
      c.stdout.end(); c.stderr.end();
      if (done) done(trouble(how), '', '');
      if (mode === 'missing' && how === 'spawn') { c.emit('error', missing(how)); c.emit('close', -2, null); return; }
      c.exitCode = mode === 'opens' ? 0 : 3; c.emit('spawn'); c.emit('exit', c.exitCode, null); c.emit('close', c.exitCode, null);
    });
    return c;
  };
  const callback = (args) => (typeof args[args.length - 1] === 'function' ? args[args.length - 1] : null);
  cp.spawn = (...args) => { note('spawn', args); return child('spawn'); };
  cp.fork = (...args) => { note('fork', args); return child('spawn'); };
  for (const name of ['exec', 'execFile']) {
    cp[name] = (...args) => { note(name, args); return child(name, callback(args)); };
    cp[name][promisify.custom] = (...args) => new Promise((done, fail) => cp[name](...args, (error, stdout, stderr) => (error ? fail(error) : done({ stdout, stderr }))));
  }
  cp.spawnSync = (...args) => {
    note('spawnSync', args);
    const error = mode === 'missing' ? missing('spawnSync') : undefined;
    return { pid: error ? 0 : 4242, status: error ? null : mode === 'fails' ? 3 : 0, signal: null, output: [null, '', ''], stdout: Buffer.alloc(0), stderr: Buffer.alloc(0), error };
  };
  for (const name of ['execSync', 'execFileSync']) {
    cp[name] = (...args) => { note(name, args); const error = trouble(name); if (error) throw error; return Buffer.alloc(0); };
  }

  // A network request is recorded and refused.
  const refuse = (how) => { say({ kind: 'net', how }); throw new Error('no network request is allowed in this test: ' + how); };
  const net = require('node:net'), dns = require('node:dns');
  net.Socket.prototype.connect = () => refuse('net connect');
  for (const name of ['http', 'https']) for (const f of ['request', 'get']) require('node:' + name)[f] = () => refuse(name + '.' + f);
  for (const f of ['lookup', 'resolve', 'resolve4', 'resolve6']) { dns[f] = () => refuse('dns.' + f); dns.promises[f] = async () => refuse('dns.promises.' + f); }
  require('node:dgram').createSocket = () => refuse('dgram');
  globalThis.fetch = async () => refuse('fetch');
  if (globalThis.WebSocket) globalThis.WebSocket = function () { refuse('WebSocket'); };

  // A write of a file or a folder is recorded with its path, and done.
  const at = (p) => (p instanceof URL ? fileURLToPath(p) : typeof p === 'string' ? path.resolve(p) : Buffer.isBuffer(p) ? path.resolve(p.toString()) : null);
  const wrote = (how, ...targets) => { for (const target of targets) { const p = at(target); if (p) say({ kind: 'write', how, path: p }); } };
  const takes = { writeFile: [0], appendFile: [0], mkdir: [0], mkdtemp: [0], rm: [0], rmdir: [0], unlink: [0], truncate: [0], utimes: [0], chmod: [0], rename: [0, 1], copyFile: [1], cp: [1], symlink: [1], link: [1] };
  for (const [name, indexes] of Object.entries(takes)) {
    for (const [holder, key] of [[fs, name], [fs, name + 'Sync'], [fs.promises, name]]) {
      const real = holder[key];
      if (typeof real !== 'function') continue;
      holder[key] = function (...args) { wrote(key, ...indexes.map((i) => args[i])); return real.apply(this, args); };
    }
  }
  const forWriting = fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_TRUNC | fs.constants.O_APPEND;
  const writing = (flags) => (typeof flags === 'number' ? (flags & forWriting) !== 0 : typeof flags === 'string' && /[wa+]/.test(flags));
  for (const [holder, key] of [[fs, 'open'], [fs, 'openSync'], [fs.promises, 'open']]) {
    const real = holder[key];
    holder[key] = function (...args) { if (writing(args[1])) wrote(key, args[0]); return real.apply(this, args); };
  }
  const stream = fs.createWriteStream;
  fs.createWriteStream = function (target, ...rest) { wrote('createWriteStream', target); return stream.call(this, target, ...rest); };

  require('node:module').syncBuiltinESMExports();   // so that an .mjs file's named imports are these functions
}
`;

// ---- the sandbox and a run of the command ----

/** A temp folder of this test's own with a home, a temp folder and the folder the script is started in. */
function sandbox(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'replay-spec-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sb = { dir, home: join(dir, 'home'), tmp: join(dir, 'tmp'), cwd: join(dir, 'cwd'), root: join(dir, 'root'), out: join(dir, 'out'), record: join(dir, 'record.jsonl'), guard: join(dir, 'guard.cjs') };
  for (const folder of [sb.home, sb.tmp, sb.cwd]) mkdirSync(folder);
  writeFileSync(sb.guard, GUARD);
  return sb;
}

/** The environment of a run: no variable of this session or of the real home reaches the script. */
function environment(sb, extra = {}) {
  const env = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (!/^(HOME|HOMEDRIVE|HOMEPATH|USERPROFILE|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|NODE_OPTIONS|NODE_TEST_CONTEXT|XDG_|CLAUDE|AGENT_SWARM|REPLAY_)/i.test(name)) env[name] = value;
  }
  return Object.assign(env, {
    HOME: sb.home, USERPROFILE: sb.home, APPDATA: join(sb.home, 'AppData', 'Roaming'), LOCALAPPDATA: join(sb.home, 'AppData', 'Local'), XDG_CONFIG_HOME: join(sb.home, '.config'),
    TEMP: sb.tmp, TMP: sb.tmp, TMPDIR: sb.tmp,
    NODE_OPTIONS: `--require "${sb.guard.replaceAll('\\', '/')}"`, REPLAY_SPEC_RECORD: sb.record,
  }, extra);
}

/** Runs a script under the guard and returns its end, its output and what the guard recorded. */
function node(sb, script, args, extra) {
  rmSync(sb.record, { force: true });
  const began = performance.now();
  const r = spawnSync(process.execPath, [script, ...args], { env: environment(sb, extra), cwd: sb.cwd, encoding: 'utf8', timeout: 90_000 });
  const ms = performance.now() - began;
  const record = existsSync(sb.record) ? readFileSync(sb.record, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [];
  assert.ok(record.some((e) => e.kind === 'loaded'), `the guard was not loaded into the process: ${r.stderr}`);
  const of = (kind) => record.filter((e) => e.kind === kind);
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, ms, calls: of('program'), writes: of('write'), net: of('net') };
}

/** A run of the command. `platform`: what the script reads in process.platform; `browser`: how an opening ends. */
function run(sb, args, { platform, browser, env = {} } = {}) {
  assert.ok(existsSync(SCRIPT), `the command is not there: ${SCRIPT}`);
  return node(sb, SCRIPT, args, { ...(platform ? { REPLAY_SPEC_PLATFORM: platform } : {}), ...(browser ? { REPLAY_SPEC_BROWSER: browser } : {}), ...env });
}

/** A run that has to end with exit code 0. */
function ran(sb, args, options) {
  const r = run(sb, args, options);
  assert.equal(r.status, 0, `replay.mjs ${args.join(' ')} ended with ${r.status}:\n${r.stdout}\n${r.stderr}`);
  return r;
}

/** The usual run: the sandbox's root and out folder, no browser. */
const show = (sb, options) => ran(sb, ['--root', sb.root, '--out', sb.out, '--no-open'], options);

// ---- made logs ----

const START = Date.parse('2026-02-03T08:00:00Z');
const cycles = (n, steps) => Array.from({ length: n }, () => steps).flat();
const UNDER = [30_000, 90_000, 150_000, 210_000, 245_000];     // one stretch between two compactions, under 250k
const OVER = [120_000, 240_000, 360_000, 480_000, 600_000];    // one that runs far past it
/** The contexts of a session of n replies. */
const grow = (n) => Array.from({ length: n }, (_, i) => 20_000 + i * 3_000);
const idOf = (n) => `${String(n).repeat(8)}-1111-4222-8333-${String(n).repeat(12)}`;
const SECRET_CWD = 'C:\\Users\\zelda\\secret-client';

/**
 * The lines of a log as Claude Code writes one: a reply a minute with a typed message before every fifth and a
 * compaction where the context drops. `tag` keeps the message ids of two logs apart. With `agentId` it is an agent's
 * log. `pad` characters of text stand in each reply. `tools`: what the first reply calls.
 */
function lines({ sid, tag = sid.slice(0, 8), contexts, agentId = null, pad = 0, text = 'ok', typed = 'Go on', tools = [], started = null }) {
  const records = [];
  let n = 0;
  const push = (record) => records.push({ sessionId: sid, cwd: SECRET_CWD, gitBranch: 'feature/secret-branch', ...(agentId ? { isSidechain: true, agentId } : {}), timestamp: new Date(START + n++ * 60_000).toISOString(), ...record });
  contexts.forEach((context, i) => {
    if (i && context < contexts[i - 1]) push({ type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto', preTokens: contexts[i - 1], postTokens: 20_000 } });
    if (i % 5 === 0) push({ type: 'user', ...(agentId ? {} : { origin: { kind: 'human' } }), message: { role: 'user', content: typed } });
    const read = i && context > contexts[i - 1] ? contexts[i - 1] : 0;
    const write = context - read - 5;
    push({ type: 'assistant', message: { id: `${tag}-m${i}`, model: 'claude-opus-5-6', role: 'assistant',
      content: i === 0 && tools.length ? tools : [{ type: 'text', text: text + 'x'.repeat(pad) }],
      usage: { input_tokens: 5, cache_creation_input_tokens: write, cache_read_input_tokens: read, output_tokens: 500, cache_creation: { ephemeral_5m_input_tokens: write, ephemeral_1h_input_tokens: 0 } } } });
    for (const one of i === 0 ? [started ?? []].flat() : []) push({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: one.tool, content: 'started' }] }, toolUseResult: { status: 'async_launched', agentId: one.agentId } });
  });
  return records.map((record) => JSON.stringify(record));
}

/** Writes a log. `tail`: whether a line end stands behind the last line. */
function put(path, list, { used = null, eol = '\n', tail = true } = {}) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, list.join(eol) + (tail ? eol : ''));
  if (used) utimesSync(path, used, used);
  return path;
}

const mainLog = (sb, id, project = 'p', root = sb.root) => join(root, project, `${id}.jsonl`);
const agentLog = (sb, id, name, project = 'p') => join(sb.root, project, id, 'subagents', `${name}.jsonl`);

/** A main log of n replies, in the root given. */
const session = (sb, number, n, { project, root } = {}) => put(mainLog(sb, idOf(number), project, root), lines({ sid: idOf(number), contexts: grow(n) }));

/** What a log is in sessions.js: the reader's numbers through bare(). */
const expected = (path) => JSON.parse(JSON.stringify(bare(readSession(readFileSync(path, 'utf8').split('\n')))));

/** What the sessions.js of an out folder sets in SwarmSessions. */
function handed(out) {
  const path = join(out, 'sessions.js');
  assert.ok(existsSync(path), `no sessions.js in ${out}`);
  const page = {};
  page.window = page.self = page;
  vm.createContext(page);
  vm.runInContext(readFileSync(path, 'utf8'), page);
  assert.ok(Array.isArray(page.SwarmSessions), 'sessions.js sets no list SwarmSessions');
  return JSON.parse(JSON.stringify(page.SwarmSessions));
}

/** The replies of each handed session's main log, smallest first: what tells the made sessions apart. */
const repliesOf = (list) => list.map((s) => s.main.calls.length).sort((a, b) => a - b);
const agentsOf = (list, replies) => {
  const found = list.find((s) => s.main.calls.length === replies);
  assert.ok(found, `no session with ${replies} replies among ${JSON.stringify(repliesOf(list))}`);
  return found.agents.map((a) => a.calls.length).sort((a, b) => a - b);
};

// ---- what a run printed ----

/** The file: address ending #log that the run printed. */
function addressIn(r) {
  const found = /file:\S*#log(?![\w&=/])/.exec(r.stdout);
  assert.ok(found, `no file: address ending #log on stdout:\n${r.stdout}`);
  return found[0];
}

const samePath = (a, b) => {
  const form = (p) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p));
  return form(a) === form(b);
};

/** Whether a recorded call's words hold the file, as a path or as a file: address. */
function holds(call, file) {
  const form = (s) => s.replace(/[\^"']/g, '').replaceAll('\\', '/').toLowerCase();
  const words = form(call.words.join(' '));
  return [file, pathToFileURL(file).href].some((one) => words.includes(form(one)));
}

const printedLines = (text) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/** Every file and folder under `dir`, a file with its time of writing and its bytes' hash. */
function snapshot(dir) {
  const found = {};
  const walk = (at) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, entry.name);
      if (entry.isDirectory()) { found[`${relative(dir, path)}${sep}`] = 'folder'; walk(path); }
      else found[relative(dir, path)] = `${statSync(path).mtimeMs} ${createHash('sha256').update(readFileSync(path)).digest('hex')}`;
    }
  };
  if (existsSync(dir)) walk(dir);
  return found;
}

/** Makes a file one this account cannot read; false where it still can. */
function lock(t, path) {
  if (process.platform === 'win32') {
    const who = userInfo().username;
    spawnSync('icacls', [path, '/deny', `${who}:(RD)`], { stdio: 'ignore' });
    t.after(() => spawnSync('icacls', [path, '/remove:d', who], { stdio: 'ignore' }));
  } else {
    chmodSync(path, 0o000);
    t.after(() => { try { chmodSync(path, 0o600); } catch { /* removed with the sandbox */ } });
  }
  try { readFileSync(path); return false; } catch { return true; }
}

// ---- the skill ----

function skill() {
  const path = join(dirname(SCRIPT), 'SKILL.md');
  assert.ok(existsSync(path), `no SKILL.md beside the script: ${path}`);
  const parts = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(readFileSync(path, 'utf8'));
  assert.ok(parts, 'SKILL.md has no front matter');
  return { head: parts[1], body: parts[2] };
}

test('section 7, the skill: SKILL.md says name: replay and disable-model-invocation: true', () => {
  const { head } = skill();
  assert.match(head, /^name:[ \t]*replay[ \t]*\r?$/m);
  assert.match(head, /^disable-model-invocation:[ \t]*true[ \t]*\r?$/m);
});

test('section 7, the skill: SKILL.md has Claude run node "${CLAUDE_SKILL_DIR}/replay.mjs"', () => {
  assert.ok(skill().body.includes('node "${CLAUDE_SKILL_DIR}/replay.mjs"'), 'SKILL.md does not hold the command');
});

test('section 7, the skill: for no node, SKILL.md says what setup\'s says: Node.js 22, https://nodejs.org, and to type /agent-swarm:replay again', () => {
  const { body } = skill();
  assert.match(body, /Node\.js 22/);
  assert.match(body, /https:\/\/nodejs\.org/);
  assert.match(body, /\/agent-swarm:replay/);
});

// ---- replay.mjs [--root <folder>] [--out <folder>] [--no-open] ----

test('section 7, --root: the sessions are read from the folder it names, not from CLAUDE_CONFIG_DIR or the home folder', (t) => {
  const sb = sandbox(t);
  const config = join(sb.dir, 'config');
  session(sb, 1, 13);
  session(sb, 2, 5, { root: join(config, 'projects') });
  session(sb, 3, 7, { root: join(sb.home, '.claude', 'projects') });
  show(sb, { env: { CLAUDE_CONFIG_DIR: config } });
  assert.deepEqual(repliesOf(handed(sb.out)), [13]);
});

test('section 7, --root: by default it is `projects` under the folder CLAUDE_CONFIG_DIR names', (t) => {
  const sb = sandbox(t);
  const config = join(sb.dir, 'config');
  session(sb, 1, 13, { root: join(config, 'projects') });
  put(join(config, `${idOf(2)}.jsonl`), lines({ sid: idOf(2), contexts: grow(5) }));      // beside projects, not in it
  session(sb, 3, 7, { root: join(sb.home, '.claude', 'projects') });
  ran(sb, ['--out', sb.out, '--no-open'], { env: { CLAUDE_CONFIG_DIR: config } });
  assert.deepEqual(repliesOf(handed(sb.out)), [13]);
});

test('section 7, --root: with no CLAUDE_CONFIG_DIR it is .claude/projects in the home folder, by one rule on Windows, a Mac and Linux', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 13, { root: join(sb.home, '.claude', 'projects') });
  put(join(sb.home, '.claude', `${idOf(2)}.jsonl`), lines({ sid: idOf(2), contexts: grow(5) }));
  session(sb, 3, 7, { root: join(sb.home, '.claude', 'todos') });
  session(sb, 4, 9, { root: join(sb.home, '.config', 'claude', 'projects') });
  session(sb, 5, 11, { root: join(sb.home, 'AppData', 'Roaming', 'Claude', 'projects') });
  for (const platform of ['win32', 'darwin', 'linux']) {
    const out = join(sb.dir, `out-${platform}`);
    ran(sb, ['--out', out, '--no-open'], { platform });
    assert.deepEqual(repliesOf(handed(out)), [13], `as on ${platform}`);
  }
});

test('section 7, --out: by default it is .agent-swarm/replay in the home folder, and the printed address points there', (t) => {
  const sb = sandbox(t);     // the home is under the temp folder, so the default out folder is too
  session(sb, 1, 13);
  const r = ran(sb, ['--root', sb.root, '--no-open']);
  const out = join(sb.home, '.agent-swarm', 'replay');
  assert.deepEqual(repliesOf(handed(out)), [13]);
  const index = fileURLToPath(new URL(addressIn(r)));
  assert.ok(samePath(index, join(out, 'index.html')), `the address is of ${index}`);
});

// ---- what it reads ----

test('section 7, what it reads: a main log <id>.jsonl is one session, with the logs under <id>/subagents/ as its agents, whatever their names and sessionId', (t) => {
  const sb = sandbox(t);
  put(mainLog(sb, idOf(1)), lines({ sid: idOf(1), contexts: grow(3) }));
  put(agentLog(sb, idOf(1), 'agent-a1'), lines({ sid: idOf(1), tag: 'a1', agentId: 'a1', contexts: grow(4) }));
  put(agentLog(sb, idOf(1), 'x1'), lines({ sid: idOf(2), tag: 'x1', agentId: 'x1', contexts: grow(5) }));   // the folder says whose it is
  put(join(sb.root, 'p', idOf(1), 'subagents', 'workflows', 'w1', 'agent-a2.jsonl'), lines({ sid: idOf(1), tag: 'a2', agentId: 'a2', contexts: grow(6) }));
  put(mainLog(sb, idOf(2)), lines({ sid: idOf(2), contexts: grow(7) }));
  show(sb);
  const list = handed(sb.out);
  assert.deepEqual(repliesOf(list), [3, 7]);
  assert.deepEqual(agentsOf(list, 3), [4, 5, 6]);
  assert.deepEqual(agentsOf(list, 7), []);
});

test('section 7, what it reads: a log named agent-* that stands elsewhere is an agent of the session its sessionId names', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3);
  session(sb, 2, 7);
  put(join(sb.root, 'p', 'agent-old1.jsonl'), lines({ sid: idOf(2), tag: 'old1', agentId: 'old1', contexts: grow(8) }));
  show(sb);
  const list = handed(sb.out);
  assert.deepEqual(repliesOf(list), [3, 7]);
  assert.deepEqual(agentsOf(list, 7), [8]);
  assert.deepEqual(agentsOf(list, 3), []);
});

test('section 7, what it reads (page.js:746-747): agents\' logs of an id with no main log are one session, the largest of them its main log', (t) => {
  const sb = sandbox(t);
  put(agentLog(sb, idOf(1), 'agent-small'), lines({ sid: idOf(1), tag: 's', agentId: 's', contexts: grow(2) }));
  put(agentLog(sb, idOf(1), 'agent-large'), lines({ sid: idOf(1), tag: 'l', agentId: 'l', contexts: grow(9), pad: 500 }));
  show(sb);
  const list = handed(sb.out);
  assert.deepEqual(repliesOf(list), [9]);
  assert.deepEqual(agentsOf(list, 9), [2]);
});

test('section 7, what it reads: the .jsonl files of every project folder under the root, and no other file', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3, { project: 'C--work-one' });
  session(sb, 2, 7, { project: 'C--work-two' });
  for (const [number, name] of [[3, 'notes.json'], [4, `${idOf(4)}.jsonl.bak`], [5, `${idOf(5)}.txt`]]) {
    put(join(sb.root, 'C--work-two', name), lines({ sid: idOf(number), contexts: grow(number) }));
  }
  show(sb);
  assert.deepEqual(repliesOf(handed(sb.out)), [3, 7]);
});

test('section 7, what it reads (page.js:764): an agent\'s log with no reply is not among the session\'s agents', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3);
  put(agentLog(sb, idOf(1), 'agent-none'), [JSON.stringify({ type: 'user', sessionId: idOf(1), isSidechain: true, agentId: 'n', timestamp: new Date(START).toISOString(), message: { role: 'user', content: 'a piece' } })]);
  put(agentLog(sb, idOf(1), 'agent-one'), lines({ sid: idOf(1), tag: 'one', agentId: 'one', contexts: grow(4) }));
  show(sb);
  assert.deepEqual(agentsOf(handed(sb.out), 3), [4]);
});

test('section 7, what it reads: a log still being written is read as far as it stands: a half-written last line, and a last line with no line end', (t) => {
  const sb = sandbox(t);
  const half = lines({ sid: idOf(1), contexts: grow(7) });
  half[half.length - 1] = half.at(-1).slice(0, half.at(-1).indexOf('"usage"') + 20);     // the seventh reply, cut off
  put(mainLog(sb, idOf(1)), half, { eol: '\r\n', tail: false });
  put(mainLog(sb, idOf(2)), lines({ sid: idOf(2), contexts: grow(5) }), { tail: false });
  put(agentLog(sb, idOf(2), 'agent-a1'), half.map((l) => l.replaceAll(`${idOf(1).slice(0, 8)}-m`, 'a1-m')), { tail: false });
  show(sb);
  const list = handed(sb.out);
  assert.deepEqual(repliesOf(list), [5, 6]);
  assert.deepEqual(agentsOf(list, 5), [6]);
});

test('section 7, what it reads: a log of long lines, far longer than one piece of a file that is read, keeps every reply', (t) => {
  const sb = sandbox(t);
  const list = lines({ sid: idOf(1), contexts: grow(80), pad: 30_000 });
  const long = JSON.parse(list.at(-1));
  long.message.content[0].text = 'y'.repeat(400_000);
  list[list.length - 1] = JSON.stringify(long);
  put(mainLog(sb, idOf(1)), list);
  show(sb);
  assert.deepEqual(repliesOf(handed(sb.out)), [80]);
});

test('section 7, what it reads and what it prints: a log that does not read is left out and counted: the line says 4 sessions read (7 logs) and 2 left out', (t) => {
  const sb = sandbox(t);
  for (const [number, replies] of [[1, 3], [2, 5], [3, 7], [4, 9]]) session(sb, number, replies);
  for (const name of ['agent-a', 'agent-b', 'agent-c']) put(agentLog(sb, idOf(1), name), lines({ sid: idOf(1), tag: name, agentId: name, contexts: grow(2) }));
  const locked = [session(sb, 5, 11), session(sb, 6, 13)].map((path) => lock(t, path));
  if (locked.includes(false)) return t.skip('this account reads a file it was denied');
  const r = show(sb);
  assert.deepEqual(repliesOf(handed(sb.out)), [3, 5, 7, 9]);
  const counts = printedLines(r.stdout).filter((l) => !l.includes('file:')).map((l) => l.replaceAll(sb.dir, ''));
  assert.ok(counts.some((l) => /\b4\b/.test(l) && /\b2\b/.test(l)), `no line on stdout with 4 and 2:\n${r.stdout}`);
});

test('section 7, what it reads: an agent\'s log that does not read is left out, and its session stays with the other agents', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3);
  put(agentLog(sb, idOf(1), 'agent-ok'), lines({ sid: idOf(1), tag: 'ok', agentId: 'ok', contexts: grow(4) }));
  const path = put(agentLog(sb, idOf(1), 'agent-locked'), lines({ sid: idOf(1), tag: 'locked', agentId: 'locked', contexts: grow(6) }));
  if (!lock(t, path)) return t.skip('this account reads a file it was denied');
  show(sb);
  assert.deepEqual(agentsOf(handed(sb.out), 3), [4]);
});

// ---- what it writes ----

test('section 7, what it writes: the out folder holds the five files of the plugin\'s site/ that index.html loads and sessions.js, index.html with the script tag in the place of the comment', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3);
  // The folder the user stands in has a site of its own: the page's files are the plugin's, not those.
  for (const name of ['index.html', 'page.js']) put(join(sb.cwd, 'site', name), ['<!-- sessions --> not the plugin\'s']);
  show(sb);
  assert.deepEqual(readdirSync(sb.out).sort(), PAGE_FILES);
  for (const name of ['page.css', 'page.js', 'site.css', 'site.js']) {
    assert.ok(readFileSync(join(sb.out, name)).equals(readFileSync(join(SITE, name))), `${name} is not the plugin's`);
  }
  const index = readFileSync(join(SITE, 'index.html'), 'utf8');
  assert.equal(index.split('<!-- sessions -->').length, 2, 'control: the plugin\'s index.html holds the comment once');
  assert.equal(readFileSync(join(sb.out, 'index.html'), 'utf8'), index.replace('<!-- sessions -->', '<script src="sessions.js"></script>'));
});

test('section 7, what it writes: the out folder\'s files are replaced at a run', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3);
  show(sb);
  const first = Object.fromEntries(PAGE_FILES.map((name) => [name, readFileSync(join(sb.out, name), 'utf8')]));
  for (const name of PAGE_FILES) writeFileSync(join(sb.out, name), 'stale '.repeat(100_000));
  rmSync(sb.root, { recursive: true });
  session(sb, 2, 7);
  show(sb);
  assert.deepEqual(repliesOf(handed(sb.out)), [7]);
  for (const name of PAGE_FILES.filter((n) => n !== 'sessions.js')) assert.ok(readFileSync(join(sb.out, name), 'utf8') === first[name], `${name} was not written again`);
});

/** A session with agent calls, tool targets and typed words, and two agents. */
function fullSession(sb, project = 'p') {
  const id = idOf(7);
  const tools = [
    { type: 'tool_use', id: 'toolu_read', name: 'Read', input: { file_path: `${SECRET_CWD}\\secret-plan-Q7.md` } },
    { type: 'tool_use', id: 'toolu_bash', name: 'Bash', input: { command: 'deploy-secret-K9 --now' } },
    { type: 'tool_use', id: 'toolu_own', name: 'Agent', input: { subagent_type: 'agent-swarm:agent-swarm-helper', description: 'Audit the Vortex contract', prompt: 'PROMPT-SECRET-ZZ' } },
    { type: 'tool_use', id: 'toolu_plain', name: 'Agent', input: { subagent_type: 'general-purpose', description: 'Read the Nimbus ledger', prompt: 'PROMPT-SECRET-YY' } },
  ];
  const main = put(mainLog(sb, id, project), lines({ sid: id, contexts: cycles(3, UNDER), tools, typed: 'please fix the SECRET-TYPED thing', text: 'ASSISTANT-SECRET-TEXT', started: { tool: 'toolu_own', agentId: 'a7f3k9q' } }));
  const agents = [4, 6].map((n) => put(agentLog(sb, id, `agent-a7f3k9q${n}`, project), lines({ sid: id, tag: `n${n}`, agentId: `a7f3k9q${n}`, contexts: grow(n), typed: 'PROMPT-SECRET-ZZ', text: 'ASSISTANT-SECRET-TEXT' })));
  return { id, main, agents };
}

test('section 7, what it writes (section 3, the page\'s own hooks): sessions.js sets SwarmSessions, each with name, main, agents, day and bytes, main and each agent as bare() keeps them', (t) => {
  const sb = sandbox(t);
  const made = fullSession(sb);
  show(sb);
  const list = handed(sb.out);
  assert.equal(list.length, 1);
  assert.deepEqual(Object.keys(list[0]).sort(), ['agents', 'bytes', 'day', 'main', 'name']);
  assert.deepEqual(list[0].main, expected(made.main));
  const byReplies = (a, b) => a.calls.length - b.calls.length;
  assert.deepEqual([...list[0].agents].sort(byReplies), made.agents.map(expected).sort(byReplies));
});

test('section 7, what it writes: sessions.js holds no text of a session, no path and no session id', (t) => {
  const sb = sandbox(t);
  const project = 'C--Users-zelda-secret-client';
  const made = fullSession(sb, project);
  show(sb);
  const written = readFileSync(join(sb.out, 'sessions.js'), 'utf8');
  const source = [made.main, ...made.agents].map((path) => `${path}\n${readFileSync(path, 'utf8')}`).join('\n');
  const private_ = ['SECRET-TYPED', 'ASSISTANT-SECRET-TEXT', 'secret-plan-Q7', 'deploy-secret-K9', 'Vortex', 'Nimbus', 'PROMPT-SECRET', 'agent-swarm-helper', 'general-purpose',
    'zelda', 'secret-client', 'secret-branch', made.id, made.id.slice(0, 8), 'a7f3k9q', 'toolu_', project, 'subagents', '.jsonl', 'replay-spec-'];
  assert.deepEqual(private_.filter((word) => !source.includes(word)), [], 'control: the logs and their paths hold these');
  assert.deepEqual(private_.filter((word) => written.includes(word)), [], 'sessions.js holds these');
});

/** Noon of a day of 2026 in local time: the day a made log was last written. */
const noon = (month, day) => new Date(2026, month - 1, day, 12);

/** Three sessions whose order by the size of their logs, by the main log alone and by date differ. */
function three(sb) {
  const a =put(mainLog(sb, idOf(1), 'p'), lines({ sid: idOf(1), contexts: grow(40), pad: 1_000 }), { used: noon(5, 17) });
  const b = put(mainLog(sb, idOf(2), 'q'), lines({ sid: idOf(2), contexts: grow(5) }), { used: noon(4, 3) });
  const agents = ['one', 'two'].map((name) => put(agentLog(sb, idOf(2), `agent-${name}`, 'q'), lines({ sid: idOf(2), tag: name, agentId: name, contexts: grow(30), pad: 3_000 }), { used: noon(7, 30) }));
  const c = put(mainLog(sb, idOf(3), 'p'), lines({ sid: idOf(3), contexts: grow(20), pad: 300 }), { used: noon(6, 21) });
  return [{ logs: [b, ...agents], day: '2026-04-03' }, { logs: [a], day: '2026-05-17' }, { logs: [c], day: '2026-06-21' }];   // largest first
}

test('section 7, what it writes: the sessions stand largest first by the size of their logs, the first named "Your largest session" and the others "Your session"', (t) => {
  const sb = sandbox(t);
  three(sb);
  show(sb);
  const list = handed(sb.out);
  assert.deepEqual(list.map((s) => s.main.calls.length), [5, 40, 20]);
  assert.deepEqual(list.map((s) => s.name), ['Your largest session', 'Your session', 'Your session']);
});

test('section 7, what it writes (section 3, the page\'s own hooks): day is the day the session\'s log was last written, as 2026-12-23, and bytes the size of its logs', (t) => {
  const sb = sandbox(t);
  const made = three(sb);
  show(sb);
  const list = handed(sb.out);
  assert.deepEqual(list.map((s) => s.day), made.map((s) => s.day));
  assert.deepEqual(list.map((s) => s.bytes), made.map((s) => s.logs.reduce((sum, path) => sum + statSync(path).size, 0)));
});

// ---- what it prints ----

test('section 7, what it prints: with none left out, a line gives the count of sessions read, 3, not of the 5 logs', (t) => {
  const sb = sandbox(t);
  for (const [number, replies] of [[1, 2], [2, 4], [4, 6]]) session(sb, number, replies);
  for (const name of ['agent-a', 'agent-b']) put(agentLog(sb, idOf(1), name), lines({ sid: idOf(1), tag: name, agentId: name, contexts: grow(2) }));
  const r = show(sb);
  const counts = printedLines(r.stdout).filter((l) => !l.includes('file:')).map((l) => l.replaceAll(sb.dir, ''));
  assert.ok(counts.some((l) => /\b3\b/.test(l)), `no line on stdout with the count 3:\n${r.stdout}`);
});

test('section 7, what it prints: a line with the written index.html as a file: address ending #log, right for a folder with a space, a # and a non-ASCII letter in its name, and for a relative --out', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3);
  for (const out of [join(sb.dir, 'o ut #1 é桌'), 'out-relative']) {
    const r = ran(sb, ['--root', sb.root, '--out', out, '--no-open']);
    const address = addressIn(r);
    assert.equal(new URL(address).hash, '#log');
    const index = fileURLToPath(new URL(address));
    assert.ok(samePath(index, resolve(sb.cwd, out, 'index.html')), `--out ${out}: the address is of ${index}`);
    assert.ok(existsSync(index), `no file at ${index}`);
  }
});

test('section 7, what it prints: on 60 sessions stderr gets at most a line a second, and stdout no line per session', (t) => {
  const sb = sandbox(t);
  for (let n = 0; n < 60; n++) {
    const id = `${String(10 + n).repeat(4)}-1111-4222-8333-444444444444`;
    put(mainLog(sb, id), lines({ sid: id, contexts: grow(3) }));
  }
  const r = show(sb);
  const updates = printedLines(r.stderr.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replaceAll('\r', '\n'));
  const most = Math.ceil(r.ms / 1000) + 1;
  assert.ok(updates.length <= most, `${updates.length} lines on stderr in ${Math.round(r.ms)} ms, at most ${most}:\n${r.stderr.slice(0, 600)}`);
  assert.ok(printedLines(r.stdout).length <= 5, `stdout has ${printedLines(r.stdout).length} lines:\n${r.stdout.slice(0, 600)}`);
});

// ---- the browser ----

test('section 7, the browser: without --no-open the script starts a program with the written index.html, on Windows, a Mac and Linux', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3);
  for (const platform of ['win32', 'darwin', 'linux']) {
    const r = ran(sb, ['--root', sb.root, '--out', sb.out], { platform });
    const index = join(sb.out, 'index.html');
    assert.ok(r.calls.some((call) => holds(call, index)), `as on ${platform}: no call of node:child_process holds ${index}: ${JSON.stringify(r.calls)}`);
  }
});

test('section 7, the browser: with --no-open the script starts no program', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3);
  const opened = ran(sb, ['--root', sb.root, '--out', sb.out]);
  assert.ok(opened.calls.some((call) => holds(call, join(sb.out, 'index.html'))), `control: without the flag a call holds index.html: ${JSON.stringify(opened.calls)}`);
  for (const platform of ['win32', 'darwin', 'linux']) {
    assert.deepEqual(show(sb, { platform }).calls, [], `as on ${platform}`);
  }
});

test('section 7, the browser: where no browser opens (the program is not there, or ends with an error) the exit code stays 0 and the address is printed', (t) => {
  const sb = sandbox(t);
  session(sb, 1, 3);
  for (const platform of ['win32', 'darwin', 'linux']) {
    for (const browser of ['missing', 'fails']) {
      const r = ran(sb, ['--root', sb.root, '--out', sb.out], { platform, browser });
      assert.ok(r.calls.length, `control, as on ${platform}: an opening was tried`);
      assert.ok(samePath(fileURLToPath(new URL(addressIn(r))), join(sb.out, 'index.html')), `as on ${platform}, ${browser}: ${r.stdout}`);
    }
  }
});

// ---- what stops it ----

/** The files (not the folders) under a folder; none where it is not there. */
const filesIn = (dir) => Object.keys(snapshot(dir)).filter((name) => !name.endsWith(sep));

/** A run that stops: exit code 1, a line with the root's path, no stack trace, no file written. */
function stops(sb, args, root) {
  const r = run(sb, args);
  assert.equal(r.status, 1, `exit ${r.status}:\n${r.stdout}\n${r.stderr}`);
  const form = (s) => s.replaceAll('\\\\', '/').replaceAll('\\', '/').toLowerCase();
  const all = printedLines(`${r.stdout}\n${r.stderr}`);
  assert.ok(all.some((l) => form(l).includes(form(root))), `no line names ${root}:\n${all.join('\n')}`);
  assert.ok(!all.some((l) => /^at \S/.test(l)), `a stack trace:\n${all.join('\n')}`);
  assert.ok(printedLines(r.stdout).length <= 1 && all.length <= 2, `more than one plain line:\n${all.join('\n')}`);
  assert.deepEqual(r.writes.filter((w) => !/^(mkdir|rm|unlink)/.test(w.how)), [], 'the script wrote');
  assert.deepEqual(r.calls, [], 'the script started a program');
  return all;
}

test('section 7, what stops it: no folder at the root (nothing there, or a file): one line with the root\'s path, exit code 1, no file written', (t) => {
  const sb = sandbox(t);
  const nothing = join(sb.dir, 'no-such-folder');
  const file = put(join(sb.dir, 'a-file.jsonl'), lines({ sid: idOf(1), contexts: grow(3) }));
  for (const root of [nothing, file]) {
    const all = stops(sb, ['--root', root, '--out', sb.out, '--no-open'], root);
    assert.equal(all.length, 1, `one line:\n${all.join('\n')}`);
    assert.deepEqual(filesIn(sb.out), [], 'files in the out folder');
  }
});

test('section 7, what stops it: no session with a reply under the root: one line with the root\'s path, exit code 1, no file written', (t) => {
  const sb = sandbox(t);
  const said = lines({ sid: idOf(1), contexts: grow(1) });
  put(mainLog(sb, idOf(1)), [said[0]]);                                                  // a typed message and no reply
  put(mainLog(sb, idOf(2)), [lines({ sid: idOf(2), contexts: grow(1) })[1].replace('claude-opus-5-6', '<synthetic>')]);   // the program's error line
  put(join(sb.root, 'p', 'notes.txt'), said);
  mkdirSync(join(sb.root, 'empty-project'));
  stops(sb, ['--root', sb.root, '--out', sb.out, '--no-open'], sb.root);
  assert.deepEqual(filesIn(sb.out), [], 'files in the out folder');
});

test('section 7, what stops it: with no --root and no .claude in the home folder: the line names .claude/projects there, exit code 1, no file written', (t) => {
  const sb = sandbox(t);
  stops(sb, ['--no-open'], join(sb.home, '.claude', 'projects'));
  assert.deepEqual(filesIn(sb.home), [], 'files in the home folder');
});

// ---- what it does not do ----

test('section 7, what it does not do: no network request', (t) => {
  const sb = sandbox(t);
  fullSession(sb);
  const control = put(join(sb.dir, 'control.mjs'), ['await fetch("http://127.0.0.1:9/").catch(() => {});']);
  assert.deepEqual(node(sb, control, []).net.map((e) => e.how), ['fetch'], 'control: the guard records a request');
  assert.deepEqual(show(sb).net, []);
});

test('section 7, what it does not do: no write outside the out folder', (t) => {
  const sb = sandbox(t);
  fullSession(sb);
  const places = () => [sb.home, sb.tmp, sb.cwd, sb.root].map(snapshot);
  const before = places();
  const r = show(sb);
  const inside = (path) => { const to = relative(sb.out, path); return !to.startsWith('..') && !isAbsolute(to); };
  assert.ok(r.writes.some((w) => inside(w.path)), 'control: the guard records the writes into the out folder');
  const above = (w) => w.how.startsWith('mkdir') && sb.out.startsWith(w.path + sep);      // making the folders over the out folder
  assert.deepEqual(r.writes.filter((w) => !inside(w.path) && !above(w)), [], 'writes outside the out folder');
  assert.deepEqual(places(), before, 'the home, the temp folder, the folder it was started in and the root');
});

test('section 7, what it does not do: no change of a log', (t) => {
  const sb = sandbox(t);
  fullSession(sb);
  three(sb);
  const before = snapshot(sb.root);
  show(sb);
  assert.ok(existsSync(join(sb.out, 'sessions.js')), 'control: the run wrote its page');
  assert.deepEqual(snapshot(sb.root), before);
});

// ---- the written page, opened ----

const SKIP = findBrowser() ? false : 'no Edge, Chrome or Chromium found (set SITE_BROWSER to its path)';
let started;
after(async () => { await (await started?.catch(() => null))?.close(); });

/** Makes three sessions, the largest with two agent calls and their logs, runs the command and opens the address it printed. */
async function writtenPage(t) {
  const sb = sandbox(t);
  const agents = [['one', 10], ['two', 12]];
  const tools = agents.map(([name]) => ({ type: 'tool_use', id: `toolu_${name}`, name: 'Agent', input: { subagent_type: 'general-purpose', description: 'a piece', prompt: 'a piece' } }));
  const results = agents.map(([name]) => ({ tool: `toolu_${name}`, agentId: name }));
  put(mainLog(sb, idOf(1)), lines({ sid: idOf(1), contexts: cycles(24, UNDER), pad: 2_000, tools, started: results }), { used: noon(5, 17) });
  for (const [name, n] of agents) put(agentLog(sb, idOf(1), `agent-${name}`), lines({ sid: idOf(1), tag: name, agentId: name, contexts: grow(n) }));
  put(mainLog(sb, idOf(2)), lines({ sid: idOf(2), contexts: cycles(12, UNDER) }), { used: noon(4, 3) });
  put(mainLog(sb, idOf(3)), lines({ sid: idOf(3), contexts: cycles(6, OVER) }), { used: noon(6, 21) });
  const address = addressIn(show(sb));
  started ??= launch({ limit: 300_000 }).then(async (browser) => { await browser.viewport(1440, 900); return browser; });
  const browser = await started;
  await browser.open('about:blank');
  browser.errors.length = 0;
  browser.requests.length = 0;
  await browser.open(address);
  await browser.waitFor('document.body?.dataset.ready === "true"', { timeout: 20_000 })
    .catch(() => assert.fail(`no body[data-ready="true"] 20 s after ${address} was opened; console: ${browser.errors.join(' | ') || 'no error'}`));
  return browser;
}

test('section 7, what it writes (section 3, the page\'s own hooks): the written page, opened at the printed address, plays the largest session and lists the three in #sessions', { skip: SKIP }, async (t) => {
  const browser = await writtenPage(t);
  // An option has its figure, data-side, data-state and data-bill once the page has counted its session: with #all done.
  await browser.waitFor('document.querySelector("#all")?.getAttribute("data-state") === "done"', { timeout: 30_000 })
    .catch(() => assert.fail('the page has not counted the handed sessions 30 s after it was opened: #all is not data-state="done"'));
  await browser.waitFor('document.querySelector("#log-name")?.textContent.includes("replies")', { timeout: 20_000 });
  const seen = await browser.evaluate(`({
    sample: document.querySelector('#log-name').getAttribute('data-sample'),
    name: document.querySelector('#log-name').textContent.replace(/\\s+/g, ' ').trim(),
    options: [...document.querySelectorAll('#sessions option')].map((o) => ({ text: o.textContent.replace(/\\s+/g, ' ').trim(),
      id: o.getAttribute('data-id'), side: o.getAttribute('data-side'), state: o.getAttribute('data-state'), bill: o.getAttribute('data-bill') })),
    pick: document.querySelector('#pick').checkVisibility(),
  })`);
  assert.equal(seen.sample, 'false', `#log-name: "${seen.name}"`);
  assert.match(seen.name, /Your largest session/);
  assert.match(seen.name, /\b142 replies\b/);      // the main log's 120 and its agents' 10 and 12: the line counts them all
  assert.equal(seen.options.length, 3, JSON.stringify(seen.options));
  const days = ['2026-05-17', '2026-04-03', '2026-06-21'];      // the day each made log was last written, largest session first
  seen.options.forEach((option, i) => {
    assert.match(option.text, new RegExp(`^${i ? '' : 'Largest: '}${days[i]}, [\\d.,]+ (KB|MB|GB)\\b`), `option ${i}: its day and size`);
    assert.match(option.text, /· .*\$\d/, `option ${i}: its own figure`);
    assert.deepEqual([option.id, option.side, option.state], [String(i), 'noskill', 'ok'], `option ${i}: data-id, data-side, data-state`);
    assert.match(option.bill ?? '', /^-?\d+(\.\d{1,2})?$/, `option ${i}: data-bill`);
  });
  assert.match(seen.options[0].text, /\b2 agents\b/);
  assert.equal(seen.pick, true, '#pick with three sessions');
  assert.deepEqual(browser.requests.map((q) => q.url).filter((url) => !/^(file|data|blob|about):/.test(url)), [], 'requests of the page');
});

test('section 7, what it writes (section 3, #all): the written page shows the sessions together: #all in view, data-state done, a figure in #all-hero\'s data-value', { skip: SKIP }, async (t) => {
  const browser = await writtenPage(t);
  await browser.waitFor('document.querySelector("#all")?.getAttribute("data-state") === "done"', { timeout: 30_000 })
    .catch(async () => assert.fail(`#all data-state is "${await browser.evaluate('document.querySelector("#all")?.getAttribute("data-state")')}" after 30 s, not "done"`));
  const seen = await browser.evaluate(`({
    hidden: document.querySelector('#all').hasAttribute('hidden'),
    shown: document.querySelector('#all-hero').checkVisibility(),
    value: document.querySelector('#all-hero').getAttribute('data-value'),
  })`);
  assert.deepEqual([seen.hidden, seen.shown], [false, true], '#all is in view');
  assert.ok(seen.value !== null && seen.value.trim() !== '' && Number.isFinite(Number(seen.value)), `#all-hero data-value: ${seen.value}`);
});
