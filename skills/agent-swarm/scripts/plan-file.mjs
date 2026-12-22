// plan-file.mjs - UserPromptSubmit command hook in Claude Code's format. Hook A of the plan hooks; the logic is in plan-lib.mjs
// beside this file.
//
// At a message to a session the human talks to (`session-<uuid>`), in the folder it works in, or to a subagent session
// whose plan folder exists: it cleans up the plan folders of other sessions that were not written in for 24 hours (in a
// folder that has `plan\`; a `plan\` that this empties goes too), and answers with `additionalContext` about the plan
// `plan\<id8>\PLAN.md`. It makes no plan: plan-make.mjs does, and hook B at an `Agent` call of such a session with none. With
// the plan there, the lines say where the plan is and which spec files stand beside it, which lines of a spec file or of
// the plan are not filled in, how many items the check of a write (hook C) finds per file, the steps held for review, and,
// for the main session of Claude Code, a reminder when he has typed 5 messages since the plan or a spec last changed. For a
// session the human talks to whose last `made` or `cleaned` record is a `made` in this folder and whose plan file is gone,
// the line `This session has no plan file: ...`. With no plan and no such record, no byte.
// At a notice of Claude Code or a message of an agent, which come through the same event, the lines of the last notice are not given again. The model gets the lines as one
// extra message; the human's message is not changed. It does not deny: a deny at this event drops the human's message. An
// error prints no byte, is logged to errors.log in the plan state folder (plan-lib.mjs, stateDir), and exits 0.
// Output: Claude Code's JSON on stdout, exit 0 (https://code.claude.com/docs/en/hooks, "JSON output").
import { runHook, planFileAnswer } from './plan-lib.mjs';

runHook('plan-file.mjs', planFileAnswer);
