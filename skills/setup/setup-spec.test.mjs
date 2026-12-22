// Tests of the setup for the requirements R2, R5 and R6 of SPEC-11.md, written from the spec with setup.mjs not opened.
// R2: the size at which Claude Code compacts stays as the user has it unless they pick one, and no line names 280k.
// R5: the setup asks no hourly pay, in its script and in SKILL.md.
// R6: the undo gives a file back byte for byte when it is as the setup left it; in a file changed since, the later change stays.
// The script under test is the one in env SETUP_SCRIPT, else setup.mjs beside this file; SKILL.md is read beside the script.
// Each test runs the script in a home of its own under the temp folder, and removes it.
// Run: node --test skills/setup/setup-spec.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(process.env.SETUP_SCRIPT || join(HERE, 'setup.mjs'));
if (!existsSync(SCRIPT)) throw new Error(`no setup script at ${SCRIPT}: put its path in SETUP_SCRIPT`);

const SETTINGS = '.claude/settings.json';
const RULES = '.claude/CLAUDE.md';
const SETUP_DIR = '.agent-swarm/setup';
const USER_FILE = '.agent-swarm/user.json';
const END_MARK = '<!-- agent-swarm: end -->';
// A line that names a pay. "Give it a job of an hour or more of work" speaks of a job's length and is none.
const PAY = /\bpay(s|ing)?\b|hourly|per hour|hour of (your|their) time|hour is worth|US dollars?|\bUSD\b|user\.json/i;
const MODEL_SIZES = { 'claude-opus-5-6': { autoCompactWindow: 900000 } };

// A file as a user on Windows may have it: CRLF, four spaces, no newline at the end.
const USED = {
  [SETTINGS]: '{\r\n    "model": "opus",\r\n    "autoCompactWindow": "auto",\r\n    "hooks": {}\r\n}',
  [RULES]: '# Mine\r\n\r\nAnswer in French.',
  '.claude/projects/p/session.jsonl': '{"type":"user"}\n',
  '.agent-swarm/state/x.jsonl': '{}\n',
  [USER_FILE]: '{ "pay_usd_per_hour": 35 }',
};

/** A temp home with the given files (path from the home -> text), removed after the test. */
function home(t, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'setup-spec-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, '.claude'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}

/** A home whose settings.json holds `settings`. */
const homeWith = (t, settings) => home(t, { [SETTINGS]: JSON.stringify(settings, null, 2) });

/** Runs the script with `dir` as the home: no variable of this session or of the real home reaches it. */
function run(dir, ...args) {
  const env = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (!/^(HOME|USERPROFILE|APPDATA|LOCALAPPDATA|XDG_|CLAUDE|AGENT_SWARM|PLAN_FILE)/i.test(name)) env[name] = value;
  }
  Object.assign(env, {
    HOME: dir,
    USERPROFILE: dir,
    APPDATA: join(dir, 'AppData', 'Roaming'),
    LOCALAPPDATA: join(dir, 'AppData', 'Local'),
    CLAUDE_CONFIG_DIR: join(dir, '.claude'),
  });
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { env, cwd: dir, encoding: 'utf8', timeout: 60000 });
  return { status: r.status, out: `${r.stdout}\n${r.stderr}`, err: r.stderr };
}

/** A run that has to end well; returns what it printed. */
function ok(dir, ...args) {
  const r = run(dir, ...args);
  assert.equal(r.status, 0, `${args.join(' ') || 'the show'} ended with ${r.status}: ${r.out}`);
  return r.out;
}

/** The files under `dir`: path -> bytes in base64. */
function files(dir, at = '') {
  const out = {};
  for (const entry of readdirSync(join(dir, at), { withFileTypes: true })) {
    const rel = at === '' ? entry.name : `${at}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(out, files(dir, rel));
    else out[rel] = readFileSync(join(dir, rel)).toString('base64');
  }
  return out;
}

const read = (dir, rel) => readFileSync(join(dir, rel), 'utf8');
const has = (dir, rel) => existsSync(join(dir, rel));
const settings = (dir) => JSON.parse(read(dir, SETTINGS));
const size = (dir) => (has(dir, SETTINGS) ? settings(dir).autoCompactWindow : undefined);
const filled = (dir, rel) => read(dir, rel).split(/\r?\n/).filter((line) => line.trim() !== '');

/** The lines of `text` that match; the home's random folder name is taken out first, so that it cannot match. */
const matching = (dir, text, what) => text.split(/\r?\n/).map((line) => line.split(basename(dir)).join('<home>')).filter((line) => what.test(line));

/** The lines of SKILL.md beside the script that match. */
function skillLines(what) {
  const path = join(dirname(SCRIPT), 'SKILL.md');
  assert.ok(existsSync(path), `no SKILL.md beside the script: ${path}`);
  return readFileSync(path, 'utf8').split(/\r?\n/).filter((line) => what.test(line));
}

const addKey = (dir, add) => writeFileSync(join(dir, SETTINGS), JSON.stringify({ ...settings(dir), ...add }, null, 2));

// ---- R2: the size at which Claude Code compacts ----

test('R2: a plain --apply leaves "autoCompactWindow": "auto"', (t) => {
  const dir = home(t, USED);
  ok(dir, '--apply');
  assert.equal(size(dir), 'auto');
});

test('R2: a plain --apply adds no size to a settings.json without one, and keeps the size of a model', (t) => {
  const mine = { model: 'opus', modelSettings: MODEL_SIZES };
  const dir = homeWith(t, mine);
  ok(dir, '--apply');
  assert.deepEqual(settings(dir), mine);
});

test('R2: a plain --apply writes no size into a home with no settings.json', (t) => {
  const dir = home(t);
  ok(dir, '--apply');
  assert.equal(size(dir), undefined);
});

// The 200000 case passes on the Opus branch's setup too: it already keeps a size of 300k or less.
for (const value of [900000, 200000]) {
  test(`R2: a plain --apply leaves the size the user set, ${value}`, (t) => {
    const dir = homeWith(t, { autoCompactWindow: value });
    ok(dir, '--apply');
    assert.equal(size(dir), value);
    ok(dir, '--apply', '--compact', '250k');
    assert.equal(size(dir), 250000, 'control: the same lookup sees a change');
  });
}

// Passes on the Opus branch's setup too.
test('R2: --apply --compact none leaves the size the user set', (t) => {
  const dir = homeWith(t, { autoCompactWindow: 900000 });
  ok(dir, '--apply', '--compact', 'none');
  assert.equal(size(dir), 900000);
  ok(dir, '--apply', '--compact', '250k');
  assert.equal(size(dir), 250000, 'control: the same lookup sees a change');
});

// Passes on the Opus branch's setup too.
test('R2: the show, with no option, changes no file', (t) => {
  const dir = home(t, USED);
  const before = files(dir);
  ok(dir);
  assert.deepEqual(files(dir), before);
  ok(dir, '--apply', '--compact', '250k');
  assert.notDeepEqual(files(dir), before, 'control: the same lookup sees a change');
});

// The next four tests, of a picked size, pass on the Opus branch's setup too: it takes a pick already.
test('R2: --apply --compact 250k sets 250000 over "auto", and the other keys stay', (t) => {
  const dir = home(t, USED);
  ok(dir, '--apply', '--compact', '250k');
  assert.deepEqual(settings(dir), { model: 'opus', autoCompactWindow: 250000, hooks: {} });
});

test('R2: --apply --compact 300k sets 300000 in a home with no settings.json', (t) => {
  const dir = home(t);
  ok(dir, '--apply', '--compact', '300k');
  assert.equal(size(dir), 300000);
});

test('R2: a picked size replaces a smaller one the user had (200000, then 300k)', (t) => {
  const dir = homeWith(t, { autoCompactWindow: 200000 });
  ok(dir, '--apply', '--compact', '300k');
  assert.equal(size(dir), 300000);
});

test('R2: a later --apply with no --compact keeps the picked size', (t) => {
  const dir = home(t, USED);
  ok(dir, '--apply', '--compact', '250k');
  ok(dir, '--apply');
  assert.equal(size(dir), 250000);
});

// A size is written in the run that picks it and in no other. On the Opus branch's setup the 900000 case fails (250000 is
// written over it) and the 200000 case passes.
for (const value of [200000, 900000]) {
  test(`R2: after a pick of 250k, a size the user set by hand (${value}) stays at a later plain --apply`, (t) => {
    const dir = home(t, USED);
    ok(dir, '--apply', '--compact', '250k');
    addKey(dir, { autoCompactWindow: value });
    ok(dir, '--apply');
    assert.equal(size(dir), value);
    ok(dir, '--apply', '--compact', '300k');
    assert.equal(size(dir), 300000, 'control: a run that picks a size writes it');
  });
}

// On the Opus branch's setup this fails: the size stays 300000.
test('R2: after a pick of 300k, a pick of the size the user had before the setup (250k) writes 250000', (t) => {
  const dir = homeWith(t, { autoCompactWindow: 250000 });
  ok(dir, '--apply', '--compact', '300k');
  assert.equal(size(dir), 300000);
  ok(dir, '--apply', '--compact', '250k');
  assert.equal(size(dir), 250000);
});

const NAMES_280 = [
  ['a home with no files', {}, [[], ['--apply'], []]],
  ['a size of "auto"', USED, [[], ['--apply'], []]],
  ['a size of 900000', { [SETTINGS]: '{ "autoCompactWindow": 900000 }' }, [[], ['--apply'], []]],
  ['300k picked', USED, [['--apply', '--compact', '300k'], [], ['--apply']]],
  ['a model with a size of its own, 250k picked', { [SETTINGS]: JSON.stringify({ modelSettings: MODEL_SIZES }) }, [[], ['--apply', '--compact', '250k'], [], ['--apply']]],
];
// The case "300k picked" passes on the Opus branch's setup too: it names the picked size there.
for (const [name, start, runs] of NAMES_280) {
  test(`R2: no line of the show or of --apply names 280: ${name}`, (t) => {
    const dir = home(t, start);
    for (const args of runs) {
      const out = ok(dir, ...args);
      assert.deepEqual(matching(dir, out, /280/), [], args.join(' ') || 'the show');
      if (args.includes('300k')) assert.notDeepEqual(matching(dir, out, /300/), [], 'control: the same lookup finds the picked size');
    }
  });
}

test('R2: SKILL.md beside the script offers 250k and 300k and names no 280', () => {
  assert.deepEqual(skillLines(/280/), []);
  for (const offered of [/\b250k\b/, /\b300k\b/]) assert.notDeepEqual(skillLines(offered), [], `no line of SKILL.md holds ${offered}`);
});

// ---- R5: no hourly pay ----

test('R5: no line of the show names a pay', (t) => {
  for (const start of [{}, { [SETTINGS]: USED[SETTINGS], [RULES]: USED[RULES] }]) {
    const dir = home(t, start);
    assert.deepEqual(matching(dir, ok(dir), PAY), []);
  }
});

test('R5: no line of --apply names a pay', (t) => {
  for (const start of [{}, { [SETTINGS]: USED[SETTINGS], [RULES]: USED[RULES] }]) {
    const dir = home(t, start);
    assert.deepEqual(matching(dir, ok(dir, '--apply'), PAY), []);
  }
});

for (const args of [['--pay', '40'], ['--apply', '--pay', '40'], ['--apply', '--compact', '250k', '--pay', '40'], ['--apply', '--pay', 'none']]) {
  test(`R5: the script takes no pay: ${args.join(' ')} ends with 1, names --pay and changes no file`, (t) => {
    const dir = home(t, USED);
    const before = files(dir);
    const r = run(dir, ...args);
    assert.equal(r.status, 1, `exit code of ${args.join(' ')}: ${r.out}`);
    assert.match(r.err, /--pay/);
    assert.deepEqual(files(dir), before);
  });
}

// Passes on the Opus branch's setup too: it writes user.json when a pay is given, and the tests above refuse one.
test('R5: after --apply the home holds no .agent-swarm/user.json', (t) => {
  const dir = home(t);
  ok(dir, '--apply', '--compact', '250k', '--rules', 'full');
  assert.ok(has(dir, `${SETUP_DIR}/state.json`), 'control: the setup writes into this home\'s .agent-swarm');
  assert.ok(!has(dir, USER_FILE));
});

test('R5: SKILL.md beside the script asks no pay', () => {
  assert.deepEqual(skillLines(PAY), []);
});

// ---- R6: the undo ----
// The tests of R6 pass on the Opus branch's setup too: its undo does this already, and the built setup has to keep it.

/** After the undo, the files that were there before have their bytes, and the folder of the setup's copies is gone. */
function assertBack(dir, before) {
  const now = files(dir);
  for (const rel of Object.keys(before)) assert.equal(now[rel], before[rel], `${rel} is not as before`);
  assert.ok(!has(dir, SETUP_DIR), `${SETUP_DIR} is still there`);
}

for (const [name, runs] of [
  ['--apply --compact 250k', [['--apply', '--compact', '250k']]],
  ['a plain --apply', [['--apply']]],
  ['two setups, 250k with --rules full and then 300k', [['--apply', '--compact', '250k', '--rules', 'full'], ['--apply', '--compact', '300k']]],
  ['two setups, 250k and then a plain --apply', [['--apply', '--compact', '250k'], ['--apply']]],
]) {
  test(`R6: ${name}, then --undo: the files are as before, byte for byte`, (t) => {
    const dir = home(t, USED);
    const before = files(dir);
    for (const args of runs) ok(dir, ...args);
    assert.notEqual(files(dir)[RULES], before[RULES], 'control: the setup changed CLAUDE.md');
    assert.ok(has(dir, SETUP_DIR), 'control: the folder of the copies is there');
    ok(dir, '--undo');
    assertBack(dir, before);
  });
}

for (const args of [['--apply', '--compact', '250k'], ['--apply']]) {
  test(`R6: ${args.join(' ')}, then --undo: a file that was not there before is gone`, (t) => {
    const dir = home(t);
    ok(dir, ...args);
    assert.ok(has(dir, RULES), 'control: the setup made CLAUDE.md');
    assert.ok(has(dir, SETUP_DIR), 'control: the folder of the copies is there');
    if (args.includes('250k')) assert.ok(has(dir, SETTINGS), 'control: the setup made settings.json');
    ok(dir, '--undo');
    assert.ok(!has(dir, SETTINGS), 'settings.json is still there');
    assert.ok(!has(dir, RULES), 'CLAUDE.md is still there');
    assert.ok(!has(dir, SETUP_DIR), `${SETUP_DIR} is still there`);
  });
}

test('R6: an empty CLAUDE.md and a {} settings.json of the user stay after --undo, with their bytes', (t) => {
  const dir = home(t, { [SETTINGS]: '{}', [RULES]: '' });
  const before = files(dir);
  ok(dir, '--apply', '--compact', '250k');
  for (const rel of [SETTINGS, RULES]) assert.notEqual(files(dir)[rel], before[rel], `control: the setup changed ${rel}`);
  assert.ok(has(dir, SETUP_DIR), 'control: the folder of the copies is there');
  ok(dir, '--undo');
  assertBack(dir, before);
});

test('R6: a key the user added stays after --undo, the size goes back to "auto", and CLAUDE.md to its bytes', (t) => {
  const dir = home(t, USED);
  const before = files(dir);
  ok(dir, '--apply', '--compact', '250k');
  addKey(dir, { theme: 'dark' });
  ok(dir, '--undo');
  assert.deepEqual(settings(dir), { model: 'opus', autoCompactWindow: 'auto', hooks: {}, theme: 'dark' });
  assert.equal(files(dir)[RULES], before[RULES]);
});

test('R6: a key the user added stays after --undo, and a settings.json that had no size has none again', (t) => {
  const dir = homeWith(t, { model: 'opus' });
  ok(dir, '--apply', '--compact', '250k');
  assert.equal(size(dir), 250000, 'control: the same lookup finds a size');
  addKey(dir, { theme: 'dark' });
  ok(dir, '--undo');
  assert.deepEqual(settings(dir), { model: 'opus', theme: 'dark' });
});

test('R6: a size the user set after the setup stays after --undo', (t) => {
  const dir = home(t, USED);
  ok(dir, '--apply', '--compact', '250k');
  addKey(dir, { autoCompactWindow: 200000 });
  ok(dir, '--undo');
  assert.equal(size(dir), 200000);
});

test('R6: a size the user set stays through a later plain --apply and the --undo', (t) => {
  const dir = home(t, USED);
  ok(dir, '--apply', '--compact', '250k');
  addKey(dir, { autoCompactWindow: 200000 });
  ok(dir, '--apply');
  ok(dir, '--undo');
  assert.equal(size(dir), 200000);
});

test('R6: what the user changed in CLAUDE.md outside the marks stays after --undo, the setup\'s lines go, and settings.json is as before', (t) => {
  const dir = home(t, USED);
  const before = files(dir);
  ok(dir, '--apply', '--compact', '250k');
  assert.ok(read(dir, RULES).includes(END_MARK), 'control: the setup\'s lines are there');
  writeFileSync(join(dir, RULES), `${read(dir, RULES).replace('Answer in French.', 'Answer in German.')}\r\nMore of mine.\r\n`);
  ok(dir, '--undo');
  assert.deepEqual(filled(dir, RULES), ['# Mine', 'Answer in German.', 'More of mine.']);
  assert.equal(files(dir)[SETTINGS], before[SETTINGS]);
});

test('R6: a line the user added between the marks stays after --undo', (t) => {
  const dir = home(t, USED);
  ok(dir, '--apply');
  assert.ok(read(dir, RULES).includes(END_MARK), 'control: the setup\'s lines are there');
  writeFileSync(join(dir, RULES), read(dir, RULES).replace(END_MARK, `- Mine, between the marks.\r\n${END_MARK}`));
  ok(dir, '--undo');
  assert.deepEqual(filled(dir, RULES), ['# Mine', 'Answer in French.', '- Mine, between the marks.']);
});

test('R6: a file the setup made and the user then added to stays after --undo, with the user\'s part alone', (t) => {
  const dir = home(t);
  ok(dir, '--apply', '--compact', '250k');
  assert.ok(read(dir, RULES).includes(END_MARK), 'control: the setup\'s lines are there');
  addKey(dir, { theme: 'dark' });
  writeFileSync(join(dir, RULES), `${read(dir, RULES)}\nMy own line.\n`);
  ok(dir, '--undo');
  assert.deepEqual(settings(dir), { theme: 'dark' });
  assert.deepEqual(filled(dir, RULES), ['My own line.']);
});

test('R6: what the user changed between two setups stays after --undo', (t) => {
  const dir = home(t, USED);
  ok(dir, '--apply', '--compact', '250k');
  assert.ok(read(dir, RULES).includes(END_MARK), 'control: the setup\'s lines are there');
  addKey(dir, { theme: 'dark' });
  writeFileSync(join(dir, RULES), `${read(dir, RULES)}\r\nMore of mine.\r\n`);
  ok(dir, '--apply', '--compact', '300k');
  ok(dir, '--undo');
  assert.deepEqual(settings(dir), { model: 'opus', autoCompactWindow: 'auto', hooks: {}, theme: 'dark' });
  assert.deepEqual(filled(dir, RULES), ['# Mine', 'Answer in French.', 'More of mine.']);
});

test('R6: --undo where no setup ran changes no file', (t) => {
  const dir = home(t, { [SETTINGS]: '{ "autoCompactWindow": 250000 }', [RULES]: 'Load agent-swarm:agent-swarm first.\n' });
  const before = files(dir);
  run(dir, '--undo');
  assert.deepEqual(files(dir), before);
  ok(dir, '--apply', '--compact', '300k');
  assert.notDeepEqual(files(dir), before, 'control: the same lookup sees a change');
});
