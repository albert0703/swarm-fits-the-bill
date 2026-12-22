// The guard of the version in .claude-plugin/plugin.json. Claude Code keeps a user on the copy they have until that string changes
// (https://code.claude.com/docs/en/plugins/loading.md, "Versions and updates"), and tells nobody. So: when a file that runs at the user's
// differs from origin/main, which is what users have, the version is above the one there. One raise holds until the next push.
// Tests and the documents outside the folders below need no raise. No origin/main (a copy without its history): skipped.
// Run: node --test skills/agent-swarm/scripts/tests/version.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const MANIFEST = '.claude-plugin/plugin.json';
const RUNS = ['.claude-plugin', 'agents', 'claude-code', 'hooks', 'skills', ':(exclude)*.test.mjs', ':(exclude,glob)**/tests/**'];
const git = (...args) => spawnSync('git', ['-C', ROOT, ...args], { encoding: 'utf8' });

const numbers = (version) => version.split('.').map(Number);
const above = (a, b) => {
  const [x, y] = [numbers(a), numbers(b)];
  const i = x.findIndex((n, at) => n !== y[at]);
  return i !== -1 && x[i] > y[i];
};

test('a change that users run comes with a version above the one on origin/main', (t) => {
  const there = git('show', `origin/main:${MANIFEST}`);
  if (there.status !== 0) { t.skip('no origin/main here'); return; }
  const changed = git('diff', '--name-only', 'origin/main', '--', ...RUNS).stdout.split('\n').filter(Boolean);
  if (changed.length === 0) return;
  const [now, old] = [readFileSync(new URL(`../../../../${MANIFEST}`, import.meta.url), 'utf8'), there.stdout].map((text) => JSON.parse(text).version);
  assert.ok(above(now, old), `${changed.length} files that run at the user's differ from origin/main (${changed.slice(0, 3).join(', ')}), and the version is ${now} here and ${old} there: a user who has ${old} would not get them. Raise "version" in ${MANIFEST}.`);
});
