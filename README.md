# affordable-agent-swarm

Context management is all you need: a balance between token price, time, human load and accuracy.

A repo that respects your token price and your attention, where others, like superpowers or grill-me, treat one as free.

## Context is the price

Context is the biggest factor in token price. A call sends the whole history again, and as the context grows, accuracy drops dramatically.

| Context | Token cost | Accuracy (MRCR, Claude Opus 5) |
|---|---|---|
| 128k | 0.25× | 91% |
| 256k | 1× | 66% |
| 512k | 4× | 43% |

Token cost: by the numbers of one measured session in [CALCULATION.md](CALCULATION.md).

Accuracy: the MRCR test of [Context Arena](https://contextarena.ai/), as reported in [Opus 5 and the 1M Promise](https://gabrielmoraru.com/opus-5-1m-context-window/).

Context accuracy is hard to raise: the memory, GPUs and compute behind it grow only steadily, and a model provider will not give you unlimited thinking tokens or time to keep a long context accurate. A model that stays capable across a 1M window is not coming soon.

Therefore, this skill gives a structure, with clean agent and task division, that lets an agent swarm run reliably at a 250k-token setting.

## The cost of one task

The cost of one task is its base work plus three costs that depend on how the task is run:

```math
\text{Total Cost} = \underbrace{C_{\text{base}}(W)}_{\text{Base work}} + \underbrace{C_{\text{exec}}(N, k)}_{\text{History + re-reads + reviews}} + \underbrace{C_{\text{redo}}(A + B + C + D)}_{\text{Local + mismatch + downstream + intent redo}} + \underbrace{C_{\text{human}}(K, S, \tau)}_{\text{Switch floor + focus time}}
```

| Term | What it is |
|---|---|
| Base work, W | The work itself. Splitting does not change it. |
| Execution overhead, N and k | What splitting into N agents with k compactions each adds: history carried along, files read again, reviews. |
| Redo, A to D | Work done again: A a miss inside one piece, B two pieces that do not fit, C work built on a wrong result, D work built on a wrong reading of you. |
| Human load, K, S and τ | Your attention: K blocks of focus, S the cost of a switch, τ your focus time. |

Those three trade against one another across token price, accuracy, human load and time. More reviews raise accuracy but cost tokens and time; fewer questions to you lower your load but risk building the wrong thing. Lowering one alone raises another, so a good setup makes a good trade-off between them.

Generally, if your hourly pay is 10 to 100 USD, A and B redo is not worth your time, and C and D redo is. If you are curious and want to see the calculation, see [`CALCULATION.md`](CALCULATION.md) or run `node calculate.mjs`.

## The approach

1. **Divide by limits.** Build the structure in advance to fit each session's context, instead of giving a session a token count to guess how much it can hold and hoping the model provider saves tokens for you.
2. **Guard the costly C and D mistakes.** A wrong result or a wrong reading of you is caught before work builds on it.
3. **Decide, don't babysit.** Sessions solve what they can and bring you what is yours to decide.

## Top five designs that save the most

Percentages are of a job's token cost, by the cost equation above.

**1. Division by the 250k limit.** The work is divided and orchestrated to respect a session's 250k limit, how many sessions run in parallel, and how the tasks differ, with no duplication. A task's size is named in advance from the cost equation, instead of a session guessing blind and hoping the model thinks it through.
Token price **27% lower**; time lower; human load slightly higher; accuracy higher.

**2. Self-managing sessions.** The session routes the work to the right part by itself, instead of you triggering a command per stage. A session is given the context and warnings it needs, when it needs them, and no more.
Token price **9% lower**; time lower; human load lower.

**3. Custom compaction.** A compaction stops being a second copy of the session's plan, and stops writing a false, shrunken version of your skill and rules. They stay in their files, and the summary carries what is new.
Token price **11% lower**; time lower; human load lower; accuracy higher.

**4. Direction check.** The main session gathers the facts it needs, then settles the direction with you. Then a Haiku check (not built yet) detects when the work drifts from your intention, and a subagent double checks that the main session read you right and prevents the main session from overbinding it, instead of agents building on a wrong reading of you.
Token price **40% lower**; human load higher; accuracy higher.

**5. Work with plan files.** An orchestrator session actively maintains the plan and spec during its work, instead of guessing it at the start without the facts, or writing it at the end from memory when a long context has dropped its accuracy. So work is dispatched and handed off cleanly to subagent or recover after compact.
Token price **31% lower**; time **33% lower**; human load **27% lower**; accuracy higher: **70%** of what you asked for comes out right instead of **35%**.
This sets a job of 5M tokens of content against the same job with no plan files and a normal compaction, until nothing you asked for is lost. Its first bill is 7% higher. At 25M it is 64% instead of 8%.

## Install

It needs [Claude Code](https://code.claude.com/docs/en/setup), [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com). In Claude Code, type these three lines, one at a time:

```
/plugin marketplace add albert0703/affordable-agent-swarm
```

```
/plugin install agent-swarm@affordable-agent-swarm
```

```
/agent-swarm:setup
```

The third line shows what it would change in your files, asks, and then:

- adds a few lines to your own `~/.claude/CLAUDE.md`, from [`claude-code/CLAUDE.md`](claude-code/CLAUDE.md); they tell a session when to load the skill;
- sets auto-compaction to 250k or 300k if you pick one, and leaves it as you have it if you do not. To set it yourself, run `/autocompact 250k` or `/autocompact 300k` for each model you use;
- checks the install.

Then start a new session and give it a job. `/agent-swarm:setup undo` puts your files back.

If Claude Code does not know `/agent-swarm:setup`, type `/reload-plugins` and then the third line again.

## Uninstall

Type `/agent-swarm:setup undo` in Claude Code first. Then:

```
claude plugin marketplace remove affordable-agent-swarm
```

## In the repository

`harness-note/` explains how each design works and why the other ways lose.

## Licence

MIT, in `LICENSE`.
