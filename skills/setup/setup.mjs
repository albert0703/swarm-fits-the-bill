// setup.mjs - the one-time setup of the plugin, and its undo. The skill beside it (`/agent-swarm:setup`) runs it; a user can too.
//
//   node setup.mjs                     shows what would change, and changes nothing
//   node setup.mjs --apply [options]   changes it, after a copy of each file
//   node setup.mjs --undo              puts the files back
//   options (they work with the show too):
//     --compact 250k        the window of Claude Code's /autocompact; it compacts about 33k before the window is full, so 250k
//                           compacts near 220k. `none`, or left out, leaves it as it is
//     --rules short         the lines for your CLAUDE.md: `short` is the first part of this plugin's claude-code/CLAUDE.md, which says
//                           when a session loads the skill; `full` is the whole file, with its author's general working rules;
//                           `none` leaves CLAUDE.md as it is
//   --rules left out at a later setup keeps the answer of the one before.
//
// It changes two files of the user, both in the Claude Code folder ($CLAUDE_CONFIG_DIR, else ~/.claude):
//   settings.json  the key autoCompactWindow at the top, which holds for the models with no value of their own. It is written
//                  only with a size that --compact names.
//   CLAUDE.md      the lines at the end of the file, between two marks. A file that names the skill already stays as it is.
//
// The copies and state.json, which says per file whether it was there, its hash before and its hash after, lie in ~/.agent-swarm/setup.
// A second --apply starts from the copy when the file is as the setup left it, else from the file with the setup's own part taken
// out, so the copy stays the file without the setup. --undo puts the copy back, byte for byte, when the file is as the setup left it;
// a file the user or Claude Code changed since keeps that change, and the setup's own part alone goes out of it.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ccFilePath } from '../agent-swarm/scripts/settings.mjs';

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url)))); // skills/setup/ -> the plugin's root
const RULES_FILE = join(ROOT, 'claude-code', 'CLAUDE.md');
const DOCTOR = join(ROOT, 'skills', 'agent-swarm', 'scripts', 'doctor.mjs');

// Claude Code compacts before the window it is given is full. In the logs of the author's PC, 300 automatic compactions under a
// window of 300k came at a median of 268k, and 5 under the usual 400k at 368k. Its docs name 367k for 400k and 967k for 1M.
const COMPACT_BEFORE = 33_000;
const COMPACT_MOST = 300_000; // a window up to here is a small one already
const COMPACT_KEY = 'autoCompactWindow';
const START = '<!-- agent-swarm: /agent-swarm:setup put the lines from here to the end mark; /agent-swarm:setup undo takes them out. The plugin is gone? Then delete them by hand -->';
const END = '<!-- agent-swarm: end -->';

const SETTINGS = ccFilePath(process.env);
const CLAUDE_MD = join(dirname(SETTINGS), 'CLAUDE.md');
const HOME = process.env.USERPROFILE || process.env.HOME || homedir();
const KEEP = join(HOME, '.agent-swarm', 'setup'); // the copies and state.json
const STATE = join(KEEP, 'state.json');

class Stop extends Error {} // a message for the user; no stack

const hash = (bytes) => (bytes === null ? null : createHash('sha256').update(bytes).digest('hex'));
const read = (file) => {
  try { return readFileSync(file); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
};
const textOf = (bytes) => (bytes === null ? '' : bytes.toString('utf8'));
const k = (tokens) => `${tokens / 1000}k`;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');

// ---- the three parts ------------------------------------------------------------------------------------------------

function parseJson(file, text) {
  if (text.replace(/^\uFEFF/, '').trim() === '') return {};
  let json;
  try { json = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { throw new Stop(`${file} is not JSON (${e.message}). Mend it, then run this again.`); }
  if (!isObject(json)) throw new Stop(`${file} holds no JSON object. Mend it, then run this again.`);
  return json;
}
const parseSettings = (text) => parseJson(SETTINGS, text);

/** The text of settings.json with the key set to `value` (undefined: taken out), in the indent and the line ends the text has. */
function settingsWith(text, value) {
  const json = parseSettings(text);
  if (value === undefined) delete json[COMPACT_KEY]; else json[COMPACT_KEY] = value;
  const indent = /^\uFEFF?\s*\{\r?\n([ \t]+)"/.exec(text)?.[1] ?? '  ';
  const eol = eolOf(text);
  const end = text === '' || /\n$/.test(text) ? eol : '';
  return `${text.startsWith('\uFEFF') ? '\uFEFF' : ''}${JSON.stringify(json, null, indent).replace(/\n/g, eol)}${end}`;
}

/**
 * claude-code/CLAUDE.md, or its first part alone: up to the second paragraph that opens with a bold name. Its heading, "This machine",
 * is changed: under that one a user, or a session told to remember something, would write facts of the computer between the marks.
 */
function rulesText(kind) {
  const text = readFileSync(RULES_FILE, 'utf8').replace(/\r\n/g, '\n').trimEnd().replace(/^## This machine$/m, '## The plugin agent-swarm');
  if (kind === 'full') return text;
  const second = [...text.matchAll(/^\*\*/gm)][1];
  return second === undefined ? text : text.slice(0, second.index).trimEnd();
}

const withRules = (text, kind) => {
  const eol = eolOf(text);
  const gap = text === '' ? '' : (/\n$/.test(text) ? eol : eol + eol);
  return `${text}${gap}${[START, rulesText(kind), END].join('\n').replace(/\n/g, eol)}${eol}`;
};

/** The text without the marks and the lines the setup wrote between them (`written`). Another line between the marks is the user's and stays. */
function withoutRules(text, written) {
  const from = text.indexOf(START);
  const to = text.indexOf(END, from);
  if (from === -1 && !text.includes(END)) return text; // the user took them out
  if (from === -1 || to === -1) throw new Stop(`${CLAUDE_MD} holds one of the two agent-swarm marks and not the other: take the setup's lines out by hand.`);
  const eol = eolOf(text);
  const theirs = text.slice(from + START.length, to).split(/\r?\n/).filter((line) => line.trim() !== '' && !written.includes(line));
  return text.slice(0, from).replace(/(\r?\n)\r?\n$/, '$1') + theirs.map((line) => line + eol).join('') + text.slice(to + END.length).replace(/^\r?\n/, '');
}

/** The size a session has when it compacts under a window, to the nearest 10k. */
const compactsAt = (window) => k(Math.round((window - COMPACT_BEFORE) / 10_000) * 10_000);

/**
 * A size is written only when --compact names one in this run, and settings.json holds another value now; `keep` says why the
 * file stays. So a value the user set after an earlier setup stays at a later one that names no size.
 */
function compactPlan(options, now) {
  const value = options.compact ?? 'none';
  if (value === 'none') return { keep: `left as it is (${typeof now === 'number' ? k(now) : (now ?? 'no size set')}). To set it: --compact and a size, or /autocompact and a size for each model you use` };
  return now === value ? { keep: `it is set to ${k(value)} already, which compacts near ${compactsAt(value)}` } : { value };
}

/** What wins over the size picked: the models with a value of their own, the variable, auto-compact turned off. */
function compactNotes(base, size) {
  const json = parseSettings(base);
  const notes = [];
  for (const [model, own] of Object.entries(isObject(json.modelSettings) ? json.modelSettings : {})) {
    const value = isObject(own) ? own[COMPACT_KEY] : undefined;
    if (value === undefined || (typeof value === 'number' && value <= COMPACT_MOST)) continue;
    notes.push(`${model} has a value of its own, ${typeof value === 'number' ? k(value) : value}, and keeps it. To change it, run /autocompact ${k(size)} while you use that model.`);
  }
  const variable = process.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW ?? (isObject(json.env) ? json.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW : undefined);
  if (variable !== undefined) notes.push(`The variable CLAUDE_CODE_AUTO_COMPACT_WINDOW is set to ${variable}, and Claude Code takes it over this value. To use ${k(size)}, set it to ${size} or take it out.`);
  if (json.autoCompactEnabled === false) notes.push('Auto-compact is turned off in your settings, so the size has no effect. Turn it on in /config.');
  return notes;
}

/** The parts to change, in the order they are shown: { file, what, notes, write(base) } or { file, keep }. `base` is the file without the setup. */
function partsOf(options) {
  const settingsBase = textOf(baseOf(SETTINGS)); // before the parse below, so that a UTF-16 file gets the line that names it
  const nowAt = parseSettings(textOf(read(SETTINGS)))[COMPACT_KEY];
  const compact = compactPlan(options, nowAt);
  const rulesBase = textOf(baseOf(CLAUDE_MD));
  const rules = options.rules ?? readState().files[CLAUDE_MD]?.value ?? 'short';
  const lines = rules === 'none' ? 0 : rulesText(rules).split('\n').length;
  const hadFull = readState().files[CLAUDE_MD]?.value === 'full';
  return [
    {
      title: 'When Claude Code compacts',
      file: SETTINGS,
      notes: typeof options.compact === 'number' ? compactNotes(settingsBase, options.compact) : [],
      keep: compact.keep,
      what: compact.value === undefined ? undefined : `near ${compactsAt(compact.value)} tokens, by setting its window to ${k(compact.value)}, for each model with no value of its own (before: ${typeof nowAt === 'number' ? k(nowAt) : (nowAt ?? 'no value')}). A smaller context costs less per call and is read more exactly.`,
      write: (base) => writeFileSync(SETTINGS, settingsWith(base, compact.value)),
    },
    {
      title: 'When a session uses the skill',
      file: CLAUDE_MD,
      notes: [],
      keep: rules === 'none' ? 'left as it is, as you asked'
        : (rulesBase.includes('agent-swarm:agent-swarm') ? 'your CLAUDE.md names the skill already, so it stays as it is'
          : (withRules(rulesBase, rules) === textOf(read(CLAUDE_MD)) ? `the lines are in place already${rules === 'full' ? ', with the author\'s general working rules' : ''}` : undefined)),
      what: hadFull && rules === 'short' ? `the author's general working rules go out, and the ${lines} lines that tell a session when to load it stay. Your own text stays.`
        : `${lines} lines go to its end, between two marks. They tell a session when to load it${rules === 'full' ? ', and hold its author\'s general working rules' : ' (--rules full adds its author\'s general working rules)'}. Your own text stays.`,
      value: rules,
      write: (base) => writeFileSync(CLAUDE_MD, withRules(base, rules)),
    },
  ];
}

// ---- the copies -----------------------------------------------------------------------------------------------------

function readState() {
  const bytes = read(STATE);
  if (bytes === null) return { files: {}, made: [] };
  try { return JSON.parse(bytes.toString('utf8')); } catch { throw new Stop(`${STATE} cannot be read. The copies of your files lie beside it.`); }
}
const writeState = (state) => writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`);

/** Makes a folder and notes the ones this run made, so that the undo can take them away when they are empty. */
function makeFolder(folder, state) {
  for (let at = folder; !existsSync(at) && at !== dirname(at); at = dirname(at)) {
    if (!state.made.includes(at)) state.made.push(at);
  }
  mkdirSync(folder, { recursive: true });
}

/** The file with the setup's own part taken out; for a file the user or Claude Code changed after the setup. */
function stripped(file, bytes, record) {
  if (file === CLAUDE_MD) return Buffer.from(withoutRules(textOf(bytes), record.lines));
  const before = record.existed ? textOf(read(join(KEEP, record.copy))) : '';
  if (parseSettings(textOf(bytes))[COMPACT_KEY] !== record.value) return bytes; // the user set another value since: it is theirs
  return Buffer.from(settingsWith(textOf(bytes), parseSettings(before)[COMPACT_KEY]));
}

const isEmptyNow = (bytes) => ['', '{}'].includes(textOf(bytes).trim());

/** The bytes of a file without the setup: the copy when the file is as the setup left it, else the file with the setup's part taken out. */
function baseOf(file) {
  const bytes = read(file);
  if (bytes?.[0] === 0xff && bytes[1] === 0xfe) throw new Stop(`${file} is saved as UTF-16. Save it as UTF-8 (in Notepad: Save as, Encoding), then run the setup again.`);
  const record = readState().files[file];
  if (record === undefined || bytes === null || hash(bytes) === record.before) return bytes;
  if (hash(bytes) === record.after) return record.existed ? read(join(KEEP, record.copy)) : null;
  const rest = stripped(file, bytes, record);
  return !record.existed && isEmptyNow(rest) ? null : rest;
}

// ---- show, apply, undo ----------------------------------------------------------------------------------------------

function show(parts, done) {
  const out = [];
  parts.forEach((part, i) => {
    out.push(`${i + 1}. ${part.title}: ${part.keep ?? part.what}`, `   ${part.file}`, ...part.notes.map((n) => `   Note: ${n}`));
  });
  if (parts.every((p) => p.keep !== undefined)) return [...out, '', 'So there is nothing to change.'];
  out.push('', done ? `The files as they were lie in ${KEEP}. To put them back: /agent-swarm:setup undo. Do that before you remove the plugin, since the undo is a part of it.`
    : `Nothing is changed yet. A copy of these files is kept, and /agent-swarm:setup undo puts them back.`);
  return out;
}

function apply(parts) {
  for (const part of parts.filter((p) => p.keep === undefined)) {
    const { file } = part;
    const base = baseOf(file);
    const state = readState();
    makeFolder(KEEP, state);
    makeFolder(dirname(file), state);
    const copy = `${Object.keys(state.files).indexOf(file) === -1 ? Object.keys(state.files).length + 1 : Object.keys(state.files).indexOf(file) + 1}-${file.replace(/^.*[\\/]/, '')}`;
    if (base === null) rmSync(join(KEEP, copy), { force: true }); else writeFileSync(join(KEEP, copy), base);
    const old = state.files[file]; // of an earlier setup: when the write below is refused, the file is still as that one left it
    const record = { ...old, existed: base !== null, copy, before: hash(base), after: old?.after ?? null };
    if (file === CLAUDE_MD) record.lines = [...(old?.lines ?? []), ...rulesText(part.value).split('\n')];
    state.files[file] = record;
    writeState(state); // the copy and its record stand before the file changes
    if (base === null) rmSync(file, { force: true }); else writeFileSync(file, base);
    part.write(textOf(base));
    const bytes = read(file);
    record.after = hash(bytes);
    if (file === SETTINGS) record.value = parseSettings(textOf(bytes))[COMPACT_KEY];
    if (file === CLAUDE_MD) Object.assign(record, { value: part.value, lines: rulesText(part.value).split('\n') });
    writeState(state);
  }
}

function undo() {
  const state = readState();
  const files = Object.entries(state.files);
  if (files.length === 0) return ['There is nothing to undo: the setup changed no file, or its undo ran already.', ...ownLines()];
  const out = [];
  for (const [file, record] of files) {
    const bytes = read(file);
    const asLeft = hash(bytes) === record.after;
    if (hash(bytes) === record.before) out.push(`${file}: it was as before the setup already.`);
    else if (bytes === null) {
      if (record.existed) writeFileSync(file, read(join(KEEP, record.copy)));
      out.push(`${file}: it was gone; ${record.existed ? 'the copy from before the setup is back' : 'it was not there before the setup'}.`);
    } else {
      const base = baseOf(file);
      if (base === null) rmSync(file); else writeFileSync(file, base);
      out.push(`${file}: ${base === null ? 'taken away; it was not there before the setup' : (asLeft ? 'as it was before the setup, byte for byte' : "the setup's part is out; what was changed there since stays")}.`);
    }
    delete state.files[file];
    writeState(state);
  }
  rmSync(KEEP, { recursive: true, force: true });
  for (const folder of [...state.made].sort((a, b) => b.length - a.length)) {
    if (existsSync(folder) && readdirSync(folder).length === 0) rmdirSync(folder);
  }
  return [...out, ...ownLines()];
}

/** A line for the user whose CLAUDE.md names the skill in words the setup did not write: with the plugin gone, a session still looks for it. */
function ownLines() {
  if (!textOf(read(CLAUDE_MD)).includes('agent-swarm:agent-swarm')) return [];
  return [`${CLAUDE_MD} still names the skill agent-swarm, in lines the setup did not write. If you remove the plugin, take them out by hand.`];
}

/** The doctor's lines in one: all fine, or its faults with their fixes. */
function checkInstall() {
  const r = spawnSync(process.execPath, [DOCTOR], { encoding: 'utf8', windowsHide: true });
  const lines = `${r.stdout ?? ''}`.split(/\r?\n/).filter(Boolean);
  const faults = lines.filter((l) => l.startsWith('fault '));
  if (r.status === 0) return [`The install is fine: ${lines.length} checks passed.`];
  return ['The install has a fault:', ...(faults.length > 0 ? faults : [`doctor.mjs ended with code ${r.status}: ${(r.stderr ?? '').trim()}`]).map((l) => `   ${l}`)];
}

// ---- the command ----------------------------------------------------------------------------------------------------

function optionsOf(args) {
  const options = { mode: 'show' };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--apply' || arg === '--undo') { options.mode = arg.slice(2); continue; }
    const value = args[++i];
    if (arg === '--compact') {
      const m = /^(\d+)(k?)$/i.exec(value ?? '');
      const tokens = m ? Number(m[1]) * (m[2] ? 1000 : 1) : 0;
      if (value !== 'none' && tokens < 100_000) throw new Stop(`--compact takes a size of 100k or more, as 250k, or none; got ${value}.`);
      options.compact = value === 'none' ? 'none' : tokens;
    } else if (arg === '--rules') {
      if (!['full', 'short', 'none'].includes(value)) throw new Stop(`--rules takes full, short or none; got ${value}.`);
      options.rules = value;
    } else throw new Stop(`setup.mjs does not know ${arg}. It takes --apply, --undo, --compact and --rules.`);
  }
  return options;
}

function main() {
  const options = optionsOf(process.argv.slice(2));
  if (options.mode === 'undo') return undo();
  const parts = partsOf(options);
  if (options.mode === 'show') return ['agent-swarm setup, what it would change:', '', ...show(parts, false)];
  const lines = show(parts, true);
  apply(parts);
  return ['agent-swarm setup, done:', '', ...lines, '', ...checkInstall(), '', 'Start a new Claude Code session: the lines in CLAUDE.md are read at its start. Then give it a job of an hour or more of work. A small question is answered as before, with no swarm.'];
}

try {
  process.stdout.write(`${main().join('\n')}\n`);
} catch (e) {
  const refused = ['EACCES', 'EPERM', 'EROFS', 'EBUSY'].includes(e.code);
  process.stderr.write(e instanceof Stop ? `${e.message}\n`
    : (refused ? `${e.path} cannot be written (${e.code}). Close the programs that use it, check that it is not read-only, then run this again.\n` : `setup.mjs: ${e.stack}\n`));
  process.exitCode = 1;
}
