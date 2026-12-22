// Bar P8 of the page's spec: site.js is what build.mjs makes from the modules, and it sets Swarm.
// SITE_DIR names a folder to test in place of site/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const SITE = process.env.SITE_DIR ? resolve(process.env.SITE_DIR) : fileURLToPath(new URL('..', import.meta.url));
const lines = (text) => text.replace(/\r\n/g, '\n').split('\n');

// The names a browser has that a script may touch when it loads.
function browserNames() {
  const element = () => ({ style: {}, dataset: {}, append() {}, setAttribute() {}, addEventListener() {}, getContext: () => null });
  const context = {
    console, setTimeout, clearTimeout, URL, Blob, TextDecoder, TextEncoder,
    document: { documentElement: element(), body: element(), addEventListener() {}, createElement: element, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    navigator: { language: 'en-US' }, location: { href: 'file:///index.html', search: '', hash: '' },
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, requestAnimationFrame: () => 0,
  };
  context.window = context.self = context;
  return context;
}

test('P8: site.js is what build.mjs makes, and it sets Swarm', async () => {
  const { build } = await import(pathToFileURL(join(SITE, 'build.mjs')).href);
  const written = readFileSync(join(SITE, 'site.js'), 'utf8');
  const made = lines(build()), there = lines(written);
  const first = made.findIndex((line, i) => line !== there[i]);
  assert.ok(first === -1 && made.length === there.length,
    `site.js is not what build() returns, from line ${(first === -1 ? Math.min(made.length, there.length) : first) + 1} on: run node site/build.mjs`);
  const context = vm.createContext(browserNames());
  vm.runInContext(written, context, { filename: 'site.js' });
  for (const name of ['bill', 'bills', 'termOf', 'questionsOf', 'sampleSession', 'readSession', 'analyse']) {
    assert.equal(typeof context.Swarm?.[name], 'function', `Swarm.${name}`);
  }
});
