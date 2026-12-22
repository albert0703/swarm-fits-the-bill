# Tuning

The plugin runs with no setting of yours. The 16 options below change which model an agent runs on, how much effort it may use, and when its timer speaks.

To change one, type `/plugin configure agent-swarm` in Claude Code, fill in the options you want, and leave the others empty. From a terminal:

```
echo '{"helper_model":"haiku"}' | claude plugin configure agent-swarm@affordable-agent-swarm --values-stdin
```

(In cmd.exe, leave the single quotes out.) A new session takes the change.

## Models

`opus`, `sonnet`, `haiku` or `fable`. A model you set also holds when a session names another one in its call.

| Option | Who it is | Default |
|---|---|---|
| `designer_model` | weighs a decision with trade-offs and returns a pick | the model of your session |
| `lead_model` | runs a piece whose parts are not known before reading | opus |
| `investigator_model` | finds a missing fact or a cause | opus |
| `implementer_model` | writes code from a complete spec | sonnet |
| `test_writer_model` | writes the tests from the same spec | sonnet |
| `reviewer_model` | judges a finished product | opus |
| `helper_model` | does the same small step over a list | sonnet |

To spend less, start with `helper_model`, whose work is mechanical. A cheaper `reviewer_model` or `investigator_model` saves tokens on the calls whose mistakes cost the most.

## Effort

`low`, `medium`, `high`, `xhigh` or `max`. The value is the most an agent of that type uses: a call the skill makes at a lower effort keeps the lower one.

| Option | Default |
|---|---|
| `designer_effort` | xhigh |
| `lead_effort` | xhigh |
| `investigator_effort` | xhigh |
| `implementer_effort` | xhigh |
| `test_writer_effort` | xhigh |
| `reviewer_effort` | xhigh |
| `helper_effort` | xhigh |

## The agent timer

| Option | What happens at that minute of an agent's run | Default |
|---|---|---|
| `check_minutes` | the agent says whether the rest ends in time, or how to split it | 30 |
| `close_minutes` | the agent hands back what it has, and the rest goes out as smaller pieces | 60 |

Both are minutes above 0, and `check_minutes` is the smaller one. Lower them for small jobs. Higher ones let an agent run longer in one context, which is what the 250k limit is there to prevent.

## See the values in force

In the plugin's folder:

```
node skills/agent-swarm/scripts/settings.mjs --print cc
```

It prints a line per agent type with its model and effort, each marked `set` or `default`, then the timer, and a line per value it cannot use, with the fix. `claude plugin list --json` shows where the plugin lies (`installPath`).

## What is set elsewhere

- **When Claude Code compacts, and the lines in your CLAUDE.md**: `/agent-swarm:setup`, again with other answers. `/agent-swarm:setup undo` puts your files back.
- **How many agents run at one time**: the variable `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` of Claude Code, 64 when it is not set. Put it into the `env` part of `~/.claude/settings.json`, such as `"env": { "CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS": "4" }`, and start a new session. The other pieces then wait for a slot: the job takes longer and reaches your plan's limit later, and the tokens it sends in all stay about the same.
