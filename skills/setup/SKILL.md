---
name: setup
description: 'Set up agent-swarm once after the install: the lines for your CLAUDE.md and, when you pick a size, when Claude Code compacts. With the word undo it puts your files back.'
argument-hint: '[undo]'
disable-model-invocation: true
---

The user typed this command, once after the install, or again to change an answer. They may not program: write short, plain sentences, and leave out code and file contents they did not ask for. The word after the command: "$ARGUMENTS".

`setup.mjs` below is `node "${CLAUDE_SKILL_DIR}/setup.mjs"`. When the shell finds no `node`, tell the user that the plugin needs Node.js 22 or newer: install it from https://nodejs.org, close this window, open a new one, start Claude Code there and type `/agent-swarm:setup` again. Stop there. When Claude Code refuses one of these commands, do not look for a way around it: give the user the whole command, to type here after a `!`.

**The word is undo.** Run `setup.mjs --undo`. Tell the user what it says per file. End.

**Otherwise:**

1. Run `setup.mjs`. It changes nothing and prints what it would change.
2. Tell the user what it printed, in your own words, with what their size is now. Then ask with one question box: at what size Claude Code compacts, that is, sums up a long session to make room: leave it as it is (the first answer); 250k, which compacts near 220k; 300k, which compacts near 270k.
3. When they picked a size, run `setup.mjs --compact <size>`, which changes nothing either.
4. When the last run said that their CLAUDE.md names the skill already, those lines are their own and the setup adds no line to them, with either answer on the rules. When that run also ended with `So there is nothing to change`, no answer changes a file: ask no box and go to 8. Otherwise tell the user the changes, a line per file. For settings.json give what the last run printed for it: what their size is, what it would be, and each note, since a note says what wins over the size they picked. With leave it as it is, say that settings.json is not written. Then ask with one question box whether to make the changes: yes; yes, and with the plugin author's general working rules in CLAUDE.md too (`--rules full`, about 21 lines more that each session reads); a part of them; or no. When what is in place already holds those rules, the second answer is: yes, and without them (`--rules short`). When their CLAUDE.md names the skill already, the box has two answers: yes, and no.
5. On a yes, run `setup.mjs --apply`, with `--compact 250k` or `--compact 300k` only when they picked that size, and `--rules full` when they picked the author's rules too. With no `--compact` their size is not written. With no `--rules`, what an earlier setup put in their CLAUDE.md stays. For a part: `--rules none` leaves their CLAUDE.md as it is, and no `--compact` leaves settings.json as it is. On a no, say that nothing was changed, and end.
6. Tell the user what it printed: what is set, a fault with its fix, that `/agent-swarm:setup undo` puts their files back and has to run before the plugin is removed, and that a new session is needed. When it stops with a line on one file, tell them the lines it printed on the other files too. A note on a model with a value of its own stays open until they act: give them the line to type for it.
7. End with a job they could give that new session, taken from what lies in the folder they are in: in a folder with code a feature, a bug that needs a search, or a refactor; in another folder a report or a study that reads many files or pages. Say that such a job starts the swarm, and that they will see a plan with its direction to agree on, then agents at work; a small question is answered as before.
8. With no file to change and a CLAUDE.md that names the skill already: run `setup.mjs --apply --rules none`. With no size and with `--rules none` it writes no file, and it checks the install. Tell the user what it printed: what stays as it is, per file, and a fault of the install with its fix. Say that the lines in their CLAUDE.md that name the skill are not the setup's: `/agent-swarm:setup undo` leaves them, and they take them out by hand if they remove the plugin. Then end as in 7, with a job for the session they are in.
