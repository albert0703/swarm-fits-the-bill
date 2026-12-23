// A small driver for an installed Edge, Chrome or Chromium over the DevTools
// protocol, with what Node has built in: no npm package.
// SITE_BROWSER names a browser binary when the usual paths do not have it.
//
// No browser stays behind: close() ends its process and throws when it does not end; a script that fails without close()
// ends it on its way out; launch() has a time limit; and the protocol runs over a pipe, not a port, since a browser
// closes itself when its pipe breaks, so it also ends when this process is killed. In that last case the processes under
// the browser end by themselves: on Windows after half a minute; with four killed at one time some still ran 170 s later.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const PROFILE_PREFIX = 'site-browser-';

/** The path of an installed browser, or null. */
export function findBrowser() {
  const env = process.env;
  if (env.SITE_BROWSER) return existsSync(env.SITE_BROWSER) ? env.SITE_BROWSER : null;
  const paths = [];
  if (process.platform === 'win32') {
    const roots = [env['ProgramFiles(x86)'], env.ProgramFiles, env.ProgramW6432, env.LOCALAPPDATA].filter(Boolean);
    for (const root of roots) paths.push(join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    for (const root of roots) paths.push(join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  } else if (process.platform === 'darwin') {
    for (const [app, binary] of [['Google Chrome', 'Google Chrome'], ['Microsoft Edge', 'Microsoft Edge'], ['Chromium', 'Chromium']]) {
      const tail = `/Applications/${app}.app/Contents/MacOS/${binary}`;
      paths.push(tail);
      if (env.HOME) paths.push(env.HOME + tail);
    }
  } else {
    for (const dir of ['/usr/bin', '/usr/local/bin', '/snap/bin']) {
      for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable']) {
        paths.push(`${dir}/${name}`);
      }
    }
  }
  return paths.find((path) => existsSync(path)) ?? null;
}

const KEYS = {
  Tab: { code: 'Tab', keyCode: 9 },
  Enter: { code: 'Enter', keyCode: 13, text: '\r' },
  Space: { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
  Escape: { code: 'Escape', keyCode: 27 },
  PageUp: { code: 'PageUp', keyCode: 33 },
  PageDown: { code: 'PageDown', keyCode: 34 },
  End: { code: 'End', keyCode: 35 },
  Home: { code: 'Home', keyCode: 36 },
  ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
  ArrowUp: { code: 'ArrowUp', keyCode: 38 },
  ArrowRight: { code: 'ArrowRight', keyCode: 39 },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
};

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Ends the browser this file started, by its process id, with the processes under it. */
function killTree(child) {
  if (!runs(child)) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  else { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* no group left */ } }
  child.kill('SIGKILL');   // taskkill can fail on a tree that is ending; this one goes by the handle of the process
}

/** Whether a process still runs. Windows can hold one that has ended for a minute before Node says 'exit': ask for its state. */
export function runs(child) {
  if (!child.pid || (child.exitCode ?? child.signalCode ?? null) !== null) return false;
  try { process.kill(child.pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; }
}

/** Removes a profile. One that Windows still holds is left for the next launch(). */
async function removeDir(dir) {
  for (const until = Date.now() + 3000; ;) {
    try { rmSync(dir, { recursive: true, force: true }); return; } catch { if (Date.now() > until) return; }
    await sleep(100);
  }
}

/** Removes what earlier runs had to leave: folders of this file's own prefix, untouched for an hour. */
function sweep() {
  for (const name of readdirSync(tmpdir())) {
    const dir = join(tmpdir(), name);
    try { if (name.startsWith(PROFILE_PREFIX) && Date.now() - statSync(dir).mtimeMs > 3_600_000) rmSync(dir, { recursive: true, force: true }); } catch { /* still held */ }
  }
}

/**
 * Starts a browser with a profile of its own and returns a Browser with one tab. After `limit` ms it is ended.
 * On a machine under load a new browser can stay silent for good: with no first answer in `waits[0]` ms it is ended and
 * another one started, which gets `waits[1]` ms. Only the start is repeated, nothing a test looks at.
 */
export async function launch({ executable = findBrowser(), args = [], limit = 280_000, waits = [30_000, 60_000] } = {}) {
  if (!executable) throw new Error('no Edge, Chrome or Chromium found; set SITE_BROWSER to its path');
  sweep();
  try {
    return await start(executable, args, limit, waits[0]);
  } catch (error) {
    if (!error.silent) throw error;
    return start(executable, args, limit, waits[1]);
  }
}

async function start(executable, args, limit, wait) {
  const profile = mkdtempSync(join(tmpdir(), PROFILE_PREFIX));
  const child = spawn(executable, [
    '--headless=new',
    '--remote-debugging-pipe',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-sync',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--mute-audio',
    // As root a browser does not start with its sandbox. A runner of GitHub Actions runs the tests as another user,
    // and whether its system gives a browser the sandbox there is not known here: the flag takes the question away.
    ...(process.getuid?.() === 0 || process.env.GITHUB_ACTIONS === 'true' ? ['--no-sandbox'] : []),
    ...args,
    'about:blank',
  ], {
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],   // 3: commands to the browser, 4: its answers
    detached: process.platform !== 'win32',
    env: { ...process.env, TEMP: profile, TMP: profile, TMPDIR: profile },   // its temporary files go with the profile
  });

  // The browser ends with this process, also when a signal ends the process, and at the time limit.
  const onExit = () => killTree(child);
  const onSignal = (signal) => { onExit(); offExit(); process.kill(process.pid, signal); };
  const endAfter = (ms) => setTimeout(() => { killTree(child); browser.end(`the browser ran past its limit of ${ms / 1000} s and has ended`); }, ms).unref();
  let timer = endAfter(limit);
  const offExit = () => { clearTimeout(timer); process.off('exit', onExit); process.off('SIGINT', onSignal); process.off('SIGTERM', onSignal); };
  process.on('exit', onExit);
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  const browser = new Browser(child, profile, offExit);
  /** A new limit in ms, counted from now. */
  browser.setLimit = (ms) => { clearTimeout(timer); timer = endAfter(ms); };
  try {
    await browser.connect(wait);
    return browser;
  } catch (error) {
    await browser.close();
    throw error;
  }
}

export class Browser {
  constructor(child, profile, offExit) {
    this.child = child;
    this.profile = profile;
    this.offExit = offExit;
    this.downloadDir = join(profile, 'downloads');
    /** Network.requestWillBeSent and webSocketCreated of the tab and its workers. */
    this.requests = [];
    /** console.error, uncaught exceptions and error log entries. */
    this.errors = [];
    /** Downloads the page began. */
    this.downloads = [];
    /** Tabs or windows the page opened. */
    this.popups = [];
    this.pending = new Map();
    this.waiters = [];
    this.nextId = 0;
    this.sessionId = null;
    this.targetId = null;
  }

  /** `wait`: how many ms the browser has for its first answer. */
  async connect(wait) {
    const [, , , , answers] = this.child.stdio;
    // One message of JSON after another, each with a zero byte behind it.
    let held = [];
    answers.setEncoding('utf8');
    answers.on('data', (chunk) => {
      const parts = chunk.split('\0');
      parts.forEach((part, i) => {
        held.push(part);
        if (i < parts.length - 1) { const text = held.join(''); held = []; this.receive(JSON.parse(text)); }
      });
    });
    answers.on('close', () => this.end('the browser closed the connection'));
    for (const pipe of this.child.stdio) pipe?.on('error', () => {});   // a broken pipe is said by 'close'
    this.child.on('error', (error) => this.end(`the browser did not start: ${error.message}`));
    this.child.on('exit', () => this.end('the browser has ended'));

    const { targetInfos } = await this.send('Target.getTargets', {}, null, wait)
      .catch((error) => { throw Object.assign(error, { silent: !this.over }); });   // silent: it runs and says nothing
    const first = targetInfos.find((target) => target.type === 'page');
    this.targetId = first ? first.targetId : (await this.send('Target.createTarget', { url: 'about:blank' }, null)).targetId;
    ({ sessionId: this.sessionId } = await this.send('Target.attachToTarget', { targetId: this.targetId, flatten: true }, null));

    mkdirSync(this.downloadDir, { recursive: true });
    await this.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: this.downloadDir, eventsEnabled: true }, null);
    await this.send('Target.setDiscoverTargets', { discover: true }, null);
    for (const domain of ['Page', 'Runtime', 'Network', 'DOM', 'Log']) await this.send(`${domain}.enable`);
    await this.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  }

  /** No answer comes any more: what waits for one fails, and so does what is sent from now on. */
  end(why) {
    this.over ??= why;
    for (const { fail } of this.pending.values()) fail(new Error(this.over));
    this.pending.clear();
  }

  send(method, params = {}, sessionId = this.sessionId, timeout = 120_000) {
    const id = ++this.nextId;
    return new Promise((done, fail) => {
      if (this.over) { fail(new Error(`${method}: ${this.over}`)); return; }
      const timer = setTimeout(() => {
        this.pending.delete(id);
        fail(new Error(`${method}: no answer in ${timeout / 1000} s`));
      }, timeout);
      this.pending.set(id, {
        done: (value) => { clearTimeout(timer); done(value); },
        fail: (error) => { clearTimeout(timer); fail(error); },
      });
      this.child.stdio[3].write(`${JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })}\0`);
    });
  }

  receive(message) {
    if (message.id !== undefined) {
      const waiting = this.pending.get(message.id);
      if (!waiting) return;
      this.pending.delete(message.id);
      if (message.error) waiting.fail(new Error(`${message.error.message} ${message.error.data ?? ''}`.trim()));
      else waiting.done(message.result);
      return;
    }
    const { method, params, sessionId } = message;
    switch (method) {
      case 'Network.requestWillBeSent':
        this.requests.push({ url: params.request.url, method: params.request.method, type: params.type });
        break;
      case 'Network.webSocketCreated':
        this.requests.push({ url: params.url, method: 'GET', type: 'WebSocket' });
        break;
      case 'Runtime.consoleAPICalled':
        if (params.type === 'error' || params.type === 'assert') {
          this.errors.push(params.args.map((arg) => arg.value ?? arg.description ?? arg.type).join(' '));
        }
        break;
      case 'Runtime.exceptionThrown':
        this.errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
        break;
      case 'Log.entryAdded':
        if (params.entry.level === 'error') this.errors.push(`${params.entry.text} ${params.entry.url ?? ''}`.trim());
        break;
      case 'Browser.downloadWillBegin':
        this.downloads.push({ url: params.url, name: params.suggestedFilename });
        break;
      case 'Target.targetCreated':
        if (params.targetInfo.type === 'page' && params.targetInfo.targetId !== this.targetId && params.targetInfo.openerId) {
          this.popups.push(params.targetInfo.url);
        }
        break;
      case 'Target.attachedToTarget':
        // A worker of the page: record its requests too, then let it run.
        if (params.waitingForDebugger) {
          const child = params.sessionId;
          Promise.allSettled([this.send('Network.enable', {}, child), this.send('Runtime.enable', {}, child)])
            .then(() => this.send('Runtime.runIfWaitingForDebugger', {}, child))
            .catch(() => {});
        }
        break;
    }
    for (const waiter of this.waiters.filter((w) => w.method === method && w.sessionId === sessionId)) {
      this.waiters.splice(this.waiters.indexOf(waiter), 1);
      waiter.done(params);
    }
  }

  once(method, timeout = 30_000) {
    return new Promise((done, fail) => {
      const waiter = { method, sessionId: this.sessionId };
      const timer = setTimeout(() => {
        this.waiters.splice(this.waiters.indexOf(waiter), 1);
        fail(new Error(`no ${method} in ${timeout} ms`));
      }, timeout);
      waiter.done = (params) => { clearTimeout(timer); done(params); };
      this.waiters.push(waiter);
    });
  }

  /** Source that runs in each new document before the page's own scripts. */
  async beforeScripts(source) {
    await this.send('Page.addScriptToEvaluateOnNewDocument', { source });
  }

  /** Loads a page and waits for its load event. */
  async open(url) {
    const loaded = this.once('Page.loadEventFired');
    loaded.catch(() => {});
    const result = await this.send('Page.navigate', { url });
    if (result.errorText) throw new Error(`${url}: ${result.errorText}`);
    await loaded;
  }

  async viewport(width, height, { mobile = false, dark = false } = {}) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await this.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
  }

  /** The ids of the browser's processes: its own first, then those under it. */
  async processes() {
    const { processInfo } = await this.send('SystemInfo.getProcessInfo', {}, null);
    return [this.child.pid, ...processInfo.map((p) => p.id).filter((id) => id !== this.child.pid)];
  }

  async evaluate(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true, userGesture: true,
    });
    if (exceptionDetails) {
      throw new Error(`in the page: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    }
    return result.value;
  }

  /** Waits until the expression is truthy and returns its value. */
  async waitFor(expression, { timeout = 30_000, interval = 50 } = {}) {
    const until = Date.now() + timeout;
    for (;;) {
      const value = await this.evaluate(expression);
      if (value) return value;
      if (Date.now() > until) throw new Error(`not true after ${timeout} ms: ${expression}`);
      await sleep(interval);
    }
  }

  /** Puts files into a file input, which fires its input and change events. */
  async setFiles(selector, paths) {
    const { root } = await this.send('DOM.getDocument', { depth: 0 });
    const { nodeId } = await this.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error(`no element ${selector}`);
    await this.send('DOM.setFileInputFiles', { nodeId, files: paths.map((path) => resolve(path)) });
  }

  /** One key press: a name of KEYS, sent to the element that has the focus. */
  async press(name, { shift = false } = {}) {
    const known = KEYS[name];
    if (!known) throw new Error(`no key ${name}`);
    const event = {
      key: known.key ?? name,
      code: known.code,
      windowsVirtualKeyCode: known.keyCode,
      nativeVirtualKeyCode: known.keyCode,
      modifiers: shift ? 8 : 0,
    };
    await this.send('Input.dispatchKeyEvent', known.text
      ? { ...event, type: 'keyDown', text: known.text, unmodifiedText: known.text }
      : { ...event, type: 'rawKeyDown' });
    await this.send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
  }

  /** A PNG of the window, of the full page, or of one element. */
  async screenshot(path, { full = false, selector = null } = {}) {
    let clip;
    if (selector) {
      const box = await this.evaluate(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { x: box.left + scrollX, y: box.top + scrollY, width: box.width, height: box.height };
      })()`);
      if (!box || !box.width || !box.height) throw new Error(`no visible element ${selector}`);
      clip = { ...box, scale: 1 };
    } else if (full) {
      const { cssContentSize } = await this.send('Page.getLayoutMetrics');
      clip = { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height, scale: 1 };
    }
    const { data } = await this.send('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: Boolean(clip), ...(clip ? { clip } : {}),
    });
    mkdirSync(dirname(resolve(path)), { recursive: true });
    writeFileSync(path, Buffer.from(data, 'base64'));
    return path;
  }

  /** Ends the browser and removes its profile. */
  async close() {
    // Not by Browser.close: with eight browsers on one PC, an Edge that was asked to close took two minutes.
    for (const until = Date.now() + 60_000; runs(this.child); await sleep(100)) {
      if (Date.now() > until) throw new Error(`the browser did not end: process ${this.child.pid}`);
      killTree(this.child);
    }
    this.end('the browser has ended');
    this.offExit();
    for (const pipe of this.child.stdio) pipe?.destroy();
    this.child.unref();
    await removeDir(this.profile);
  }
}
