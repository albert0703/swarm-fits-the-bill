// plan-make.mjs - the command with which a session makes its own plan. Run by the session with its shell tool, in
// the folder it works in: node "<the skill's base directory>/scripts/plan-make.mjs" [--id <id>]
// For a session that plans: a subagent that is to keep a plan (the
// plan hooks make no file for a subagent), and a session the human talks to: the skill has main run it, in the folder of
// the work, also after it removed its plan and has new work. A message makes no plan (hook A); hook B makes one at an
// `Agent` call of a session the human talks to with none.
//   The session id is `--id <id>`, else `session-` and CLAUDE_CODE_SESSION_ID (in a called agent it is the main session's id); it must match
//   ^(session-)?([0-9a-f]{8}). The folder is the one the command is started in.
//   Makes `plan\<id8>\PLAN.md` from plan-template.md when it is absent (no spec file is made: the session writes
//   `SPEC-<id>.md` itself), appends the `made` record to the session's state file, prints `Plan of this session: <path>
//   (made now).`. A file that is there is not changed: the line says `(it was there)`.
//   That one line is all it prints.
//   No id, one that does not match, or a file that cannot be written: one line on stderr, exit 1.
import { makeOwnPlan } from './plan-lib.mjs';

const r = makeOwnPlan(process.env, process.cwd(), process.argv.slice(2));
if (r.out.length > 0) process.stdout.write(`${r.out.join('\n')}\n`);
if (r.err) process.stderr.write(`${r.err}\n`);
process.exitCode = r.code;
