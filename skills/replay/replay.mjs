// replay.mjs - the command /agent-swarm:replay. It reads the Claude Code sessions on this computer, writes the plugin's page
// with their numbers into a folder of its own and opens it in the browser. The skill beside it runs it; a user can too.
//
//   node replay.mjs [--root <folder>] [--out <folder>] [--no-open]
//     --root     the folder of the sessions; left out: `projects` under $CLAUDE_CONFIG_DIR, else under ~/.claude
//     --out      the folder it writes; left out: ~/.agent-swarm/replay
//     --no-open  leaves the browser closed
//
// The out folder gets index.html, the files it loads from the plugin's site/, and sessions.js. That file holds per session
// what bare() of site/src/replay-core.mjs keeps of each log (times, token counts, model names, which agent calls are the
// plugin's), a name made here, the day its main log was last written and the size of its logs: no text of a session, no
// path, no session id. The logs are read and not written, and nothing goes over the network.
//
// A session with no reply in its main log is left out, as is one whose main log does not read. A folder with no session to
// show writes no file and ends with code 1.
import { spawn } from 'node:child_process';
import { closeSync, createReadStream, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createReader } from '../../log-core.mjs';
import { bare } from '../../site/src/replay-core.mjs';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'site'); // skills/replay/ -> the plugin's site/
const COMMENT = '<!-- sessions -->'; // where index.html takes the script tag of sessions.js
// The files beside index.html that its script tags and stylesheet links name (a value with a `:` is not such a file).
const LOADS = /<(?:script|link\b(?=[^>]*\srel="stylesheet"))\b[^>]*\s(?:src|href)="([^":]+)"/g;

class Stop extends Error {} // a line for the user; no stack

function optionsOf(args) {
  const options = { open: true };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--no-open') { options.open = false; continue; }
    if (arg !== '--root' && arg !== '--out') throw new Stop(`replay.mjs does not know ${arg}. It takes --root <folder>, --out <folder> and --no-open.`);
    const value = args[++i];
    if (!value) throw new Stop(`${arg} needs a folder after it.`);
    options[arg.slice(2)] = value;
  }
  const claude = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
  return { open: options.open, root: resolve(options.root ?? join(claude, 'projects')), out: resolve(options.out ?? join(homedir(), '.agent-swarm', 'replay')) };
}

// ---- the logs -------------------------------------------------------------------------------------------------------

/** The .jsonl files under `root` with a byte or more: { path, at, size, written }, `at` the path from the root's own name on. */
function logsUnder(root) {
  const logs = [], seen = new Set();
  let unread = 0;
  const walk = (folder, at) => {
    let entries;
    try {
      const real = realpathSync(folder);
      if (seen.has(real)) return; // a link back to a folder that was walked
      seen.add(real);
      entries = readdirSync(folder, { withFileTypes: true });
    } catch { unread++; return; }
    for (const entry of entries) {
      const path = join(folder, entry.name), from = `${at}/${entry.name}`, log = entry.name.endsWith('.jsonl');
      if (entry.isDirectory()) { walk(path, from); continue; }
      if (!log && !entry.isSymbolicLink()) continue;
      let stat;
      try { stat = statSync(path); } catch { if (log) unread++; continue; }
      if (stat.isDirectory()) walk(path, from);
      else if (log && stat.isFile() && stat.size > 0) logs.push({ path, at: from, size: stat.size, written: stat.mtimeMs });
    }
  };
  walk(root, basename(root));
  return { logs, unread };
}

/** The session a log names in its first 200,000 bytes, or null. */
function sessionIdOf(path) {
  const file = openSync(path, 'r');
  try {
    const start = Buffer.alloc(200000);
    return /"sessionId":"([^"]+)"/.exec(start.toString('utf8', 0, readSync(file, start, 0, start.length, 0)))?.[1] ?? null;
  } finally { closeSync(file); }
}

/** The logs as sessions, largest first, grouped as the page grouped a folder's files: a main log <id>.jsonl; the logs under
 *  <id>/subagents/ as its agents; a log named agent-* elsewhere by the sessionId it holds. A group with no main log gives
 *  its largest log that place. */
function group(logs) {
  const by = new Map();
  const of = (id) => { if (!by.has(id)) by.set(id, { main: null, agents: [] }); return by.get(id); };
  let unread = 0;
  for (const log of logs) {
    const name = basename(log.path), folder = /([^\\/]+)[\\/]subagents[\\/]/.exec(log.at)?.[1];
    if (folder) of(folder).agents.push(log);
    else if (name.startsWith('agent-')) {
      try { of(sessionIdOf(log.path) ?? 'unknown').agents.push(log); } catch { unread++; }
    } else of(name.slice(0, -'.jsonl'.length)).main = log;
  }
  for (const session of by.values()) {
    session.main ??= session.agents.sort((a, b) => b.size - a.size).shift();
    session.bytes = session.agents.reduce((n, log) => n + log.size, session.main.size);
  }
  return { sessions: [...by.values()].sort((a, b) => b.bytes - a.bytes), unread };
}

/** A log as log-core.mjs reads it, a line at a time. A log still being written is read as far as it stands. */
async function readLog(path, targets, tick) {
  const reader = createReader({ targets });
  let rest = [];
  for await (const piece of createReadStream(path, { encoding: 'utf8', highWaterMark: 1 << 20 })) {
    let from = 0, end;
    while ((end = piece.indexOf('\n', from)) >= 0) {
      const part = piece.slice(from, end);
      if (rest.length) { rest.push(part); reader.push(rest.join('')); rest = []; } else if (part) reader.push(part);
      from = end + 1;
    }
    if (from < piece.length) rest.push(piece.slice(from));
    tick();
  }
  if (rest.length) reader.push(rest.join(''));
  return reader.done();
}

/** The sessions with a reply in their main log, in the order given, as sessions.js holds them but for their names. */
async function readSessions(sessions) {
  const kept = [];
  let unread = 0, done = 0, told = Date.now();
  const tick = () => {
    if (Date.now() - told < 1000) return;
    told = Date.now();
    process.stderr.write(`Reading your sessions: ${done} of ${sessions.length}\n`);
  };
  for (const session of sessions) {
    let main = null;
    try { main = await readLog(session.main.path, true, tick); } catch { unread++; }
    if (main?.calls.length) {
      const agents = [];
      for (const log of session.agents) {
        try {
          const agent = await readLog(log.path, false, tick);
          if (agent.calls.length) agents.push(bare(agent));
        } catch { unread++; }
      }
      kept.push({ main: bare(main), agents, day: new Date(session.main.written).toLocaleDateString('en-CA'), bytes: session.bytes });
    }
    done++;
    tick();
  }
  return { kept, unread };
}

// ---- the page -------------------------------------------------------------------------------------------------------

/** Writes the page into `out`, over what an earlier run wrote there. `sessions` come largest first. */
function writePage(out, sessions) {
  const index = readFileSync(join(SITE, 'index.html'), 'utf8');
  if (!index.includes(COMMENT)) throw new Stop(`${join(SITE, 'index.html')} holds no ${COMMENT}. Update the plugin, then run this again.`);
  mkdirSync(out, { recursive: true });
  for (const [, file] of index.matchAll(LOADS)) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), readFileSync(join(SITE, file)));
  }
  writeFileSync(join(out, 'index.html'), index.replace(COMMENT, '<script src="sessions.js"></script>'));
  // A session at a time, so the whole of sessions.js is not built as one string.
  const file = openSync(join(out, 'sessions.js'), 'w');
  try {
    writeFileSync(file, 'SwarmSessions = [');
    sessions.forEach(({ main, agents, day, bytes }, i) => {
      const name = i === 0 ? 'Your largest session' : 'Your session';
      writeFileSync(file, `${i === 0 ? '' : ','}\n${JSON.stringify({ name, main, agents, day, bytes })}`);
    });
    writeFileSync(file, '\n];\n');
  } finally { closeSync(file); }
}

/** Opens the written page with what the system opens such a file with; where nothing opens, the printed address is the way.
 *  Windows gets the file's path and not its address: in a run on Windows 11, the shell's open (ShellExecute) found no file
 *  by a file: address that ends in #log, nor by one that writes a folder outside ASCII with %. With no hash the page moves
 *  to the replay itself. */
function openPage(path, address) {
  const [command, args, options] = process.platform === 'win32'
    ? [process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'start', '""', `"${path}"`], { windowsVerbatimArguments: true, windowsHide: true }]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [address], { detached: true }];
  try {
    const child = spawn(command, args, { ...options, stdio: 'ignore' });
    child.on('error', () => {});
    // On Windows a child that is not detached ends with this script, so the script waits for `start`, for 10 s at most.
    if (options.detached) child.unref(); else setTimeout(() => child.unref(), 10_000).unref();
  } catch { /* the printed address is the way */ }
}

// ---- the command ----------------------------------------------------------------------------------------------------

async function main() {
  const { root, out, open } = optionsOf(process.argv.slice(2));
  const none = (unread) => new Stop(`There is no session with a reply under ${root}, so there is nothing to show.${unread ? ` Logs or folders that could not be read: ${unread}.` : ''}`);
  if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) throw new Stop(`There is no folder at ${root}, so there are no sessions to show.`);
  const { logs, unread: atList } = logsUnder(root);
  const { sessions, unread: atGroup } = group(logs);
  const { kept, unread: atRead } = await readSessions(sessions);
  const unread = atList + atGroup + atRead;
  if (!kept.length) throw none(unread);
  writePage(out, kept);

  const path = join(out, 'index.html'), address = `${pathToFileURL(path).href}#log`, left = sessions.length - kept.length;
  process.stdout.write(`Sessions read: ${kept.length}, left out: ${left}${left ? ' (no reply of a model, or not readable)' : ''}.${unread ? ` Logs or folders that could not be read: ${unread}.` : ''}\n`);
  process.stdout.write(`Your page: ${address}\n`);
  if (open) openPage(path, address);
}

try {
  await main();
} catch (e) {
  const refused = ['EACCES', 'EPERM', 'EROFS', 'EBUSY'].includes(e.code);
  process.stderr.write(e instanceof Stop ? `${e.message}\n`
    : (refused ? `${e.path} cannot be opened (${e.code}). Close the programs that use it, check its rights, then run this again.\n` : `replay.mjs: ${e.stack}\n`));
  process.exitCode = 1;
}
