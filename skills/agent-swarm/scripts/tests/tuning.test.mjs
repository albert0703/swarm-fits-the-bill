// TUNING.md names the plugin's options and their defaults: this holds it against settings.mjs and plugin.json.
// Run: node --test skills/agent-swarm/scripts/tests/tuning.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { DEFAULTS } from '../settings.mjs';

const ROOT = new URL('../../../../', import.meta.url);
const text = readFileSync(new URL('TUNING.md', ROOT), 'utf8');

test('TUNING.md has a row per option of plugin.json, with the default of settings.mjs', () => {
  const rows = {};
  for (const [, key, value] of text.matchAll(/^\| `(\w+)` \|(?:.*\|)? ([^|]+) \|$/gm)) rows[key] = value.trim();
  const wanted = Object.fromEntries(Object.entries(DEFAULTS)
    .map(([key, value]) => [key, value === 'inherit' ? 'the model of your session' : String(value)]));
  assert.deepEqual(rows, wanted);
  const plugin = JSON.parse(readFileSync(new URL('.claude-plugin/plugin.json', ROOT), 'utf8'));
  assert.deepEqual(Object.keys(rows).sort(), Object.keys(plugin.userConfig).sort());
});

test('the command that prints the values, which the options\' texts point to, runs as TUNING.md gives it', () => {
  const [, script, ...args] = /^node (\S+) (--print) (cc)$/m.exec(text);
  const r = spawnSync(process.execPath, [script, ...args], { cwd: fileURLToPath(ROOT), encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: tmpdir() } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /helper/);
});
