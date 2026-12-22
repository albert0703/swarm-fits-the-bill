// The driver leaves no browser behind: after close(), after a script that failed without it, after a script that was
// killed, and at the time limit. Each case looks for the browser's processes by their ids. Skipped with no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { findBrowser, launch, runs, sleep } from './cdp.mjs';

const OPTIONS = { skip: findBrowser() ? false : 'no Edge, Chrome or Chromium found (set SITE_BROWSER to its path)', timeout: 240_000 };

/** The ids that still run after at most `wait` ms: the system ends the processes under a browser a moment after it. */
async function left(ids, wait = 20_000) {
  for (const until = Date.now() + wait; ;) {
    const still = ids.filter((pid) => runs({ pid }));
    if (!still.length || Date.now() > until) return still;
    await sleep(100);
  }
}

/** Runs a script in a Node of its own that starts a browser, prints the ids of its processes and then does `then`. */
async function script(then) {
  const node = spawn(process.execPath, ['--input-type=module', '-e', `import { launch } from ${JSON.stringify(new URL('./cdp.mjs', import.meta.url).href)};
    const browser = await launch(); console.log(JSON.stringify(await browser.processes())); ${then}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let errors = '';
  node.stderr.on('data', (data) => { errors += data; });
  const ended = new Promise((done) => node.on('close', (code) => done({ code, errors })));
  const ids = JSON.parse(await new Promise((done, fail) => { node.stdout.once('data', done); ended.then(() => fail(new Error(errors))); }));
  assert.ok(ids.length > 1, 'the browser and the processes under it');
  return { node, ids, ended };
}

test('after close() the browser has ended', OPTIONS, async () => {
  const browser = await launch(), ids = await browser.processes();
  assert.ok(ids.length > 1);
  assert.equal(runs({ pid: ids[0] }), true, 'it runs before close()');
  await browser.close();
  assert.equal(runs({ pid: ids[0] }), false);
  assert.deepEqual(await left(ids), []);
  await assert.rejects(browser.evaluate('1'), /has ended|closed the connection/);
});

test('a script that fails without close() takes its browser with it', OPTIONS, async () => {
  const { ids, ended } = await script(`throw new Error('the test failed');`);
  const { code, errors } = await ended;
  assert.notEqual(code, 0);
  assert.match(errors, /the test failed/);
  assert.deepEqual(await left(ids), []);
});

test('a script that is killed takes its browser with it', OPTIONS, async () => {
  const { node, ids } = await script('await new Promise((done) => setTimeout(done, 200_000));');
  node.kill('SIGKILL');
  assert.deepEqual(await left(ids.slice(0, 1)), []);   // those under it: see the head of cdp.mjs
});

test('a browser that gives no first answer in time is started one more time, and no more often', OPTIONS, async () => {
  // 1 ms is too short for any browser: the first start fails, as it does on a machine under load.
  const browser = await launch({ waits: [1, 60_000] });
  assert.equal(await browser.evaluate('1 + 1'), 2);
  await browser.close();
  await assert.rejects(launch({ waits: [1, 1] }), /Target\.getTargets: no answer in 0\.001 s/);
});

test('at its time limit the browser is ended, and what waited for it fails', OPTIONS, async () => {
  const browser = await launch(), ids = await browser.processes();
  browser.setLimit(1000);   // from here on, since a busy machine can take longer than a short limit to start a browser
  await assert.rejects(browser.evaluate('new Promise(() => {})'), /past its limit of 1 s|closed the connection/);
  assert.deepEqual(await left(ids), []);
  await browser.close();
});
