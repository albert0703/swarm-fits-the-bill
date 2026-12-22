#!/usr/bin/env node
// build.mjs: writes site/site.js, the modules of the site as one classic script that sets `Swarm`.
// A page opened from a folder (file://) may not import a module, so the pages load this file.
// The calculation and the log reader in it are calc-core.mjs and log-core.mjs, the files the scripts of the repository run.
// Run `node site/build.mjs` after a change to one of them; site/tests/build.test.mjs fails until then.

import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
// In the order they need one another.
export const MODULES = ['../calc-core.mjs', '../log-core.mjs', './src/parts.mjs', './src/replay-core.mjs', './src/sample.mjs', './src/receipt.mjs'];

const nameOf = (path) => path.split('/').pop();

// A module as a function that returns its exports. Of the forms of import and export it knows the ones the modules use.
function wrap(path) {
  const names = new Set();
  let code = readFileSync(new URL(path, here), 'utf8').replace(/\r\n/g, '\n').replace(/^#!.*\n/, '');
  code = code.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?/gm, (_, list, from) => {
    if (!MODULES.some((m) => nameOf(m) === nameOf(from))) throw new Error(`${path} imports ${from}, which is not in MODULES`);
    return `const {${list.replace(/\bas\b/g, ':')}} = modules['${nameOf(from)}'];`;
  });
  code = code.replace(/^export\s+(async\s+function\*?|function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)/gm, (_, kind, name) => { names.add(name); return `${kind} ${name}`; });
  code = code.replace(/^export\s*\{([^}]*)\};?/gm, (_, list) => { for (const n of list.split(',')) if (n.trim()) names.add(n.trim()); return ''; });
  const left = /^(import|export)\b.*/m.exec(code);
  if (left) throw new Error(`${path}: build.mjs does not know this form: ${left[0]}`);
  return `modules['${nameOf(path)}'] = (() => {\n${code.trimEnd()}\nreturn { ${[...names].join(', ')} };\n})();\n`;
}

export function build() {
  return `// Made by site/build.mjs from ${MODULES.map(nameOf).join(', ')}. Change those, not this file.
(() => {
'use strict';
const modules = {};
${MODULES.map(wrap).join('\n')}
globalThis.Swarm = Object.assign({}, ...Object.values(modules));
})();
`;
}

// True when node started this file as its script. A linked folder gives argv[1] another path than import.meta.url.
function started() {
  if (typeof import.meta.main === 'boolean') return import.meta.main;
  try { return process.argv[1] !== undefined && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
}
if (started()) {
  writeFileSync(new URL('./site.js', here), build());
  console.log(`site/site.js: ${(build().length / 1024).toFixed(0)} KB`);
}
