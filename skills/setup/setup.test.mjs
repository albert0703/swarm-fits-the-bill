// Tests of setup.mjs: each case runs it as a process in a home folder of its own under the temp folder (HOME and USERPROFILE), and
// holds the whole tree of that home, folders and bytes, against the tree before.
// Run: node --test skills/setup/setup.test.mjs
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SETUP = join(HERE, 'setup.mjs');
const RULES = readFileSync(join(HERE, '..', '..', 'claude-code', 'CLAUDE.md'), 'utf8').trimEnd();

const homes = [];
after(() => { for (const h of homes) rmSync(h, { recursive: true, force: true }); });

/** A home with the given files (path from the home -> text). */
function home(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'agent-swarm-setup-'));
  homes.push(dir);
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}

function runIn(dir, homeEnv, ...args) {
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, ...homeEnv };
  for (const name of ['CLAUDE_CONFIG_DIR', 'PLAN_FILE_STATE_DIR', 'CLAUDE_CODE_AUTO_COMPACT_WINDOW']) delete env[name];
  const r = spawnSync(process.execPath, [SETUP, ...args], { env, encoding: 'utf8' });
  return { status: r.status, out: r.stdout, err: r.stderr };
}
const run = (dir, ...args) => runIn(dir, {}, ...args);
function ok(dir, ...args) {
  const r = run(dir, ...args);
  assert.equal(r.status, 0, r.err);
  return r.out;
}

/** The folders and files under `dir`: path -> bytes in base64, or `folder`. */
function tree(dir, at = '') {
  const out = {};
  for (const entry of readdirSync(join(dir, at), { withFileTypes: true })) {
    const rel = at === '' ? entry.name : `${at}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(out, { [rel]: 'folder' }, tree(dir, rel));
    else out[rel] = readFileSync(join(dir, rel)).toString('base64');
  }
  return out;
}
const file = (dir, rel) => readFileSync(join(dir, rel), 'utf8');
const settings = (dir) => JSON.parse(file(dir, '.claude/settings.json'));
const setSize = (dir, size) => writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify({ ...settings(dir), autoCompactWindow: size }));

const USED = {
  '.claude/settings.json': '{\r\n    "model": "opus",\r\n    "autoCompactWindow": "auto",\r\n    "hooks": {}\r\n}',
  '.claude/CLAUDE.md': '# Mine\r\n\r\nAnswer in French.',
  '.agent-swarm/state/x.jsonl': '{}\n',
};

test('files there before: a setup, a second one with a size, the undo: the tree is as before, byte for byte', () => {
  const dir = home(USED);
  const before = tree(dir);
  assert.match(ok(dir, '--apply', '--rules', 'full'), /The install is fine: \d+ checks passed\./);
  assert.equal(file(dir, '.claude/settings.json'), USED['.claude/settings.json'], 'no size picked: settings.json is not written');
  assert.ok(file(dir, '.claude/CLAUDE.md').startsWith(USED['.claude/CLAUDE.md']));
  assert.ok(file(dir, '.claude/CLAUDE.md').replace(/\r\n/g, '\n').includes(RULES.replace(/\r\n/g, '\n').replace('## This machine', '## The plugin agent-swarm')));
  ok(dir, '--apply', '--compact', '250k');
  assert.equal(settings(dir).autoCompactWindow, 250000);
  assert.equal(settings(dir).model, 'opus');
  ok(dir, '--apply', '--compact', '300k');
  assert.equal(settings(dir).autoCompactWindow, 300000);
  ok(dir, '--apply');
  assert.equal(settings(dir).autoCompactWindow, 300000, 'a size picked at an earlier setup stays');
  assert.ok(file(dir, '.claude/CLAUDE.md').includes('Scope words'), 'the lines left out at a later setup stay');
  assert.equal(file(dir, '.claude/CLAUDE.md').split('agent-swarm: end').length, 2, 'the lines stand once');
  ok(dir, '--undo');
  assert.deepEqual(tree(dir), before);
});

test('no file there before: a setup, a second one, the undo: the home is empty again', () => {
  const dir = home();
  ok(dir, '--apply');
  assert.ok(!existsSync(join(dir, '.claude/settings.json')), 'no size picked: no settings.json is made');
  ok(dir, '--apply', '--compact', '250k');
  assert.equal(settings(dir).autoCompactWindow, 250000);
  ok(dir, '--apply');
  assert.ok(!file(dir, '.claude/CLAUDE.md').includes('Scope words'));
  assert.ok(file(dir, '.claude/CLAUDE.md').includes('agent-swarm:agent-swarm'));
  assert.equal(settings(dir).autoCompactWindow, 250000, 'a second setup with no size keeps it');
  ok(dir, '--undo');
  assert.deepEqual(tree(dir), {});
});

test('the show changes nothing, names both files, and names no size that nobody picked or set', () => {
  const dir = home(USED);
  const before = tree(dir);
  const out = ok(dir);
  for (const name of ['settings.json', 'CLAUDE.md']) assert.ok(out.includes(name), name);
  assert.match(out, /Nothing is changed yet/);
  assert.match(out, /When Claude Code compacts: left as it is \(auto\)\./);
  assert.doesNotMatch(out, /near \d|\d+k\b/);
  assert.match(ok(home()), /left as it is \(no size set\)/);
  assert.match(ok(dir, '--compact', '250k'), /near 220k tokens, by setting its window to 250k, .*\(before: auto\)/);
  assert.deepEqual(tree(dir), before);
});

test('what was changed after the setup stays after the undo, and the setup\'s part goes', () => {
  const dir = home(USED);
  ok(dir, '--apply', '--compact', '250k');
  const mine = file(dir, '.claude/CLAUDE.md').replace('Answer in French.', 'Answer in German.');
  writeFileSync(join(dir, '.claude/CLAUDE.md'), `${mine}\r\nMore of mine.\r\n`);
  writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify({ ...settings(dir), theme: 'dark' }, null, 2));
  ok(dir, '--apply', '--compact', '300k'); // and a setup after the change keeps it too
  assert.ok(file(dir, '.claude/CLAUDE.md').includes('More of mine.'));
  ok(dir, '--undo');
  const left = file(dir, '.claude/CLAUDE.md');
  assert.ok(left.includes('Answer in German.') && left.includes('More of mine.'));
  assert.ok(!left.includes('agent-swarm'));
  assert.deepEqual(settings(dir), { model: 'opus', autoCompactWindow: 'auto', hooks: {}, theme: 'dark' });
  assert.ok(!existsSync(join(dir, '.agent-swarm/setup')));
});

test('a line of the user between the two marks stays, after the undo and after a second setup', () => {
  const dir = home(USED);
  const add = (line) => writeFileSync(join(dir, '.claude/CLAUDE.md'), file(dir, '.claude/CLAUDE.md').replace('<!-- agent-swarm: end -->', `${line}\r\n<!-- agent-swarm: end -->`));
  ok(dir, '--apply');
  add('- Python is at C:\\Python312.');
  ok(dir, '--apply', '--rules', 'full');
  add('- Node is at C:\\node.');
  ok(dir, '--undo');
  assert.equal(file(dir, '.claude/CLAUDE.md'), `${USED['.claude/CLAUDE.md']}\r\n- Python is at C:\\Python312.\r\n- Node is at C:\\node.\r\n`);
});

test('a second setup with the same answers says what is in place and changes nothing', () => {
  const dir = home(USED);
  ok(dir, '--apply', '--compact', '250k');
  const before = tree(dir);
  assert.match(ok(dir, '--compact', '250k'), /set to 250k already, which compacts near 220k[\s\S]*in place already/);
  assert.match(ok(dir), /left as it is \(250k\)[\s\S]*in place already[\s\S]*So there is nothing to change/);
  ok(dir, '--apply');
  ok(dir, '--apply', '--compact', '250k');
  assert.deepEqual(tree(dir), before);
});

test('a user whose CLAUDE.md names the skill in their own words is told so at the undo', () => {
  const dir = home({ '.claude/CLAUDE.md': 'Load agent-swarm:agent-swarm first.\n' });
  assert.match(ok(dir, '--apply'), /names the skill already/);
  assert.match(ok(dir, '--undo'), /still names the skill agent-swarm/);
  const other = home(USED);
  ok(other, '--apply');
  assert.doesNotMatch(ok(other, '--undo'), /still names/);
});

test('an answer can be taken back or given in part, with the options SKILL.md names', () => {
  const skill = readFileSync(join(HERE, 'SKILL.md'), 'utf8');
  const dir = home(USED);
  ok(dir, '--apply', '--rules', 'full');
  assert.match(file(dir, '.claude/CLAUDE.md'), /Scope words/);
  ok(dir, '--apply', '--rules', 'short');
  assert.doesNotMatch(file(dir, '.claude/CLAUDE.md'), /Scope words/);
  const part = home(USED);
  ok(part, '--apply', '--compact', 'none', '--rules', 'none');
  assert.equal(file(part, '.claude/settings.json'), USED['.claude/settings.json']);
  assert.equal(file(part, '.claude/CLAUDE.md'), USED['.claude/CLAUDE.md']);
  for (const m of skill.matchAll(/(--(?:compact|rules)) (\w+)/g)) ok(home(), m[1], m[2]);
});

test('the size question of SKILL.md has leaving the size as it is for its first answer', () => {
  assert.match(readFileSync(join(HERE, 'SKILL.md'), 'utf8'), /leave it as it is \(the first answer\); 250k; 300k/);
});

test('the author\'s rules, once taken, stay at a later setup for a size, and the show names what is in place and what goes out', () => {
  const dir = home(USED);
  ok(dir, '--apply', '--rules', 'full', '--compact', '250k');
  assert.match(ok(dir, '--compact', '300k'), /in place already, with the author's general working rules/);
  ok(dir, '--apply', '--compact', '300k');
  assert.match(file(dir, '.claude/CLAUDE.md'), /Scope words/);
  assert.equal(settings(dir).autoCompactWindow, 300000);
  assert.match(ok(dir, '--rules', 'short'), /general working rules go out/);
});

test('a later setup with no size picked does not put back a size the user took out since', () => {
  const dir = home(USED);
  ok(dir, '--apply', '--compact', '250k');
  setSize(dir, undefined);
  assert.match(ok(dir), /left as it is \(no size set\)/);
  ok(dir, '--apply');
  assert.ok(!('autoCompactWindow' in settings(dir)));
});

test('the setup takes no hourly rate: that option is one it does not know, it writes no user.json, and one that is there stays', () => {
  const dir = home();
  const r = run(dir, '--apply', '--pay', '50');
  assert.equal(r.status, 1);
  assert.match(r.err, /does not know --pay\. It takes --apply, --undo, --compact and --rules\./);
  assert.deepEqual(tree(dir), {});
  ok(dir, '--apply', '--compact', '250k');
  assert.ok(!existsSync(join(dir, '.agent-swarm/user.json')));
  const mine = home({ '.agent-swarm/user.json': '{ "theirs": 1 }' });
  const before = tree(mine);
  ok(mine, '--apply', '--compact', '250k');
  assert.equal(file(mine, '.agent-swarm/user.json'), '{ "theirs": 1 }');
  ok(mine, '--undo');
  assert.deepEqual(tree(mine), before);
});

test('the copies go to the home folder as settings.mjs takes it: USERPROFILE, else HOME', () => {
  const [profile, other] = [home(), home()];
  assert.equal(runIn(profile, { HOME: other }, '--apply').status, 0);
  assert.ok(existsSync(join(profile, '.agent-swarm/setup/state.json')));
  assert.deepEqual(tree(other), {});
  assert.equal(runIn(other, { USERPROFILE: '' }, '--apply').status, 0);
  assert.ok(existsSync(join(other, '.agent-swarm/setup/state.json')));
});

test('a second setup that is refused a write (a read-only file) leaves the undo and a third setup whole', () => {
  for (const [rel, args] of [['.claude/CLAUDE.md', ['--rules', 'full']], ['.claude/settings.json', ['--compact', '300k']]]) {
    for (const next of [['--undo'], ['--apply', ...args]]) {
      const dir = home(USED);
      const before = tree(dir);
      ok(dir, '--apply', '--compact', '250k');
      chmodSync(join(dir, rel), 0o444);
      const r = run(dir, '--apply', ...args);
      chmodSync(join(dir, rel), 0o666);
      if (r.status === 0) return; // a user whom no read-only file stops (root)
      assert.match(r.err, /cannot be written/);
      ok(dir, ...next);
      if (next[0] === '--apply') ok(dir, '--undo');
      assert.deepEqual(tree(dir), before, `${rel}, then ${next.join(' ')}`);
    }
  }
});

test('a CLAUDE.md in UTF-16 is refused with a line that says what to do', () => {
  const dir = home({ '.claude/CLAUDE.md': Buffer.from('\uFEFF# Mine\r\n', 'utf16le') });
  const before = tree(dir);
  const r = run(dir, '--apply');
  assert.equal(r.status, 1);
  assert.match(r.err, /Save it as UTF-8/);
  assert.deepEqual(tree(dir), before);
});

test('a value the user set after the setup is theirs: the undo keeps it', () => {
  const dir = home(USED);
  ok(dir, '--apply', '--compact', '250k');
  setSize(dir, 200000);
  ok(dir, '--undo');
  assert.equal(settings(dir).autoCompactWindow, 200000);
});

test('what the user has set up by hand stays: a compaction at 300k, a CLAUDE.md that names the skill', () => {
  const dir = home({
    '.claude/settings.json': '{ "autoCompactWindow": 300000, "modelSettings": { "claude-opus-5-6": { "autoCompactWindow": 900000 } } }',
    '.claude/CLAUDE.md': RULES,
  });
  const before = tree(dir);
  const out = ok(dir, '--apply');
  assert.match(out, /compacts: left as it is \(300k\)/);
  assert.match(out, /names the skill already/);
  assert.doesNotMatch(out, /Note:/);
  assert.deepEqual(tree(dir), before);
  const picked = ok(dir, '--compact', '300k');
  assert.match(picked, /set to 300k already, which compacts near 270k/);
  assert.match(picked, /claude-opus-5-6 has a value of its own, 900k, and keeps it\. To change it, run \/autocompact 300k /);
});

test('with a size picked, the note on the variable names that size', () => {
  const dir = home({ '.claude/settings.json': '{ "env": { "CLAUDE_CODE_AUTO_COMPACT_WINDOW": "400000" } }' });
  assert.match(ok(dir, '--compact', '250k'), /is set to 400000,.*To use 250k, set it to 250000 or take it out\./);
  assert.doesNotMatch(ok(dir), /Note:/);
});

test('a settings.json that is not JSON: a line that says so, exit code 1, no file changed', () => {
  const dir = home({ '.claude/settings.json': '{ "model": ' });
  const before = tree(dir);
  const r = run(dir, '--apply');
  assert.equal(r.status, 1);
  assert.match(r.err, /settings\.json is not JSON/);
  assert.deepEqual(tree(dir), before);
});

test('an undo with nothing to undo, and arguments that are wrong', () => {
  const dir = home(USED);
  assert.match(ok(dir, '--undo'), /nothing to undo/);
  for (const args of [['--compact', '50k'], ['--compact', 'x'], ['--rules', 'all'], ['--wat']]) {
    const r = run(dir, ...args);
    assert.equal(r.status, 1, args.join(' '));
    assert.ok(!r.err.includes('    at '), 'no stack');
  }
  assert.deepEqual(tree(dir), tree(home(USED)));
});
