---
name: replay
description: 'Open the agent-swarm page with your own Claude Code sessions on it: it reads them on this computer and opens your browser.'
disable-model-invocation: true
---

The user typed this command to see their own sessions on the page. They may not program: write short, plain sentences, and leave out code and file contents they did not ask for.

Run `node "${CLAUDE_SKILL_DIR}/replay.mjs"`. It reads the sessions in their Claude Code folder, writes the page with their numbers into `.agent-swarm/replay` in their home folder and opens it in their browser; a large folder can take about a minute. Then tell them in a sentence or two what it printed: how many sessions it read, and the address of the page, to open by hand when no browser opened. When it ends with a line that says why there is nothing to show, tell them that line.

When the shell finds no `node`, tell the user that the plugin needs Node.js 22 or newer: install it from https://nodejs.org, close this window, open a new one, start Claude Code there and type `/agent-swarm:replay` again. Stop there. When Claude Code refuses the command, do not look for a way around it: give the user the whole command, to type here after a `!`.
