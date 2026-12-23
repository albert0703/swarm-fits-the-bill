# swarm-fits-the-bill

A repo that respects your token price and your attention.

Most agent repos optimize one factor by charging the half you aren't tracking. `superpowers` spends your token quota, `grill-me` spends your attention, and no skill quietly costs the most of both.

Tokens and attention on one bill, with your time at $40/hr:

<a href="https://albert0703.github.io/swarm-fits-the-bill/site/"><picture><source media="(prefers-color-scheme: dark)" srcset="site/bill-dark.png"><img src="site/bill-light.png" width="720" alt="Your pay and the bill: one job with no skill, a light skill, a heavy skill and this skill, in dollars, the job’s time and your time"></picture></a>

> [!TIP]
> **Generally, if your hourly pay is 10 to 100 USD, preventing a session guessing you wrong is worth your time.**

Plug in your task size and hourly pay on the [website](https://albert0703.github.io/swarm-fits-the-bill/site/) to calculate your own bill.

## Common pitfalls of a swarm

Spawning is the easy part: one prompt in Claude Code can start [dozens of agents](https://code.claude.com/docs/en/workflows). The hard part is what happens next:

- **"Spawn 10 agents", and each one guesses.** They read the same files again and build the wrong thing.
- **Reviews of everything, or of nothing.** A reviewer on a trivial edit costs more than the miss it finds; a wrong result nobody checks gets built on.
- **Overbinding.** The task an agent gets comes out narrower than what you asked.
- **Agents in each other's way.** Merge conflicts, and the same work done twice.

The skill handles them for you.

## Install

It needs [Claude Code](https://code.claude.com/docs/en/setup), [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com). In Claude Code, type these three lines, one at a time:

```
/plugin marketplace add albert0703/swarm-fits-the-bill
```

```
/plugin install agent-swarm@swarm-fits-the-bill
```

```
/agent-swarm:setup
```

The third line shows what it would change in your files, asks, and then:

- adds a few lines to your own `~/.claude/CLAUDE.md`, from [`claude-code/CLAUDE.md`](claude-code/CLAUDE.md); they tell a session when to load the skill;
- sets auto-compaction to 250k or 300k if you pick one, and leaves it as you have it if you do not. To set it yourself, run `/autocompact 250k` or `/autocompact 300k` for each model you use;
- checks the install.

> [!NOTE]
> - **Recommended for the main session: Fable.** Type `/model` and switch to Fable.
> - **Want the swarm to work by itself?** Tell the session you are away, and a reviewer subagent checks the plan in your place.

**To see your own sessions on the [website](https://albert0703.github.io/swarm-fits-the-bill/site/), type `/agent-swarm:replay`.**

## The cost of one task

The cost of one task is its base work plus three costs that depend on how the task is run:

```math
\text{Total Cost} = \underbrace{C_{\text{base}}(W)}_{\text{Base work}} + \underbrace{C_{\text{exec}}(N, k)}_{\text{History + re-reads + reviews}} + \underbrace{C_{\text{redo}}(A + B + C + D)}_{\text{Local + mismatch + downstream + intent redo}} + \underbrace{C_{\text{human}}(K, S, \tau)}_{\text{Switch floor + focus time}}
```

| Term | What it is |
|---|---|
| Base work, W | The work itself. Splitting does not change it. |
| Execution overhead, N and k | What splitting into N agents with k compactions each adds: history carried along, files read again, reviews. |
| Redo, A to D | Work done again:<br>**A** local: a miss inside one piece<br>**B** mismatch: two pieces that do not fit<br>**C** downstream: work built on a wrong result<br>**D** intent: work built on a wrong reading of you |
| Human load, K, S and τ | Your attention: K blocks of focus, S the cost of a switch, τ your focus time. |

Those three trade against one another across token price, accuracy, human load and time. More reviews raise accuracy but cost tokens and time; fewer questions to you lower your load but risk building the wrong thing. Lowering one alone raises another, so a good setup makes a good trade-off between them.

The working is in [`CALCULATION.md`](CALCULATION.md).

## Context is the price

Context is the biggest factor in token price. A call sends the whole history again, and as the context grows, accuracy drops dramatically.

| Context | Token cost (SWE-bench Verified, 4 models) | Accuracy (MRCR, Claude Opus 5) |
|---|---|---|
| 128k | 0.21× | 91% |
| 256k | 1× | 66% |
| 512k | 4.8× | 43% |

Token cost: half the calls took 79% fewer tokens at similar accuracy, in [How Do AI Agents Spend Your Money?](https://arxiv.org/abs/2604.22750v4).

Accuracy: the MRCR test of [Context Arena](https://contextarena.ai/), as reported in [Opus 5 and the 1M Promise](https://gabrielmoraru.com/opus-5-1m-context-window/).

**Bigger context: pay more, get less.** Cost per right answer ≈ context² ÷ accuracy.

**A model upgrade does not solve this.** At 256k and 512k, Opus 5 is only a few points ahead of the older Opus 4.8. Context accuracy is hard to raise: the memory, GPUs and compute behind it grow only steadily, and a **model provider will not give you unlimited resources** to keep a long context accurate. A model that stays capable across a 1M window is not coming soon.

Therefore, this skill gives a workflow, with clean agent and task division, that runs a swarm reliably at 250k.

**Think you need 1M?** A bigger window still loses your requirements and decisions: at 512k, accuracy is 43%. The skill moves them out of the window into plan and spec files ([When the Specification Emerges](https://arxiv.org/abs/2603.17104)): subagents build from the files in fresh windows, reviewers check against them, and a compaction cannot drop them.

## The approach

1. **Divide by limits.** Build the workflow in advance to fit each session's context, instead of giving a session a token count to guess how much it can hold and hoping the model provider saves tokens for you.
2. **Guard the costly downstream and intent mistakes.** A wrong result or a wrong reading of you is caught before work builds on it.
3. **Decide, don't babysit.** Sessions solve what they can and bring you what is yours to decide.

## Top five designs that save the most

Percentages are of a job's token cost, by the cost equation above.

**1. Division by the 250k limit.** The skill sets up the orchestration cycle for you, from main session to reviewer: who defines the work, who builds which piece and who reviews it. The pieces are cut to respect a session's 250k limit.<br>
Token price **27% lower**; time lower; human load slightly higher; accuracy higher.

**2. Self-managing sessions.** The session routes the work to the right part by itself, instead of relying on a human. A session is given the context and warnings it needs, when it needs them, and no more. It is given no unrealistic target and no bare metric to comply with: give a session a token or context number to stay under, and it tends to skip the review and drop work to meet it.<br>
Token price **9% lower**; time lower; human load lower.

**3. Custom compaction.** A compaction stops being a second copy of the session's plan, and stops writing a false, shrunken version of your skill and rules. They stay in their files, and the summary carries what is new.<br>
Token price **11% lower**; time lower; human load lower; accuracy higher.

**4. Direction check.** The main session gathers the facts it needs, then settles the direction with you. Then a subagent double checks that the main session read you right and prevents the main session from overbinding it, instead of agents building on a wrong reading of you.<br>
Token price **40% lower**; human load higher; accuracy higher.

**5. Work with plan files.** An orchestrator session actively maintains the plan and spec during its work, instead of guessing it at the start without the facts, or writing it at the end from memory when a long context has dropped its accuracy. So work is dispatched and handed off cleanly to subagent or recover after compact.<br>
Token price **25% lower**; time **17% lower**; human load lower; accuracy higher.

## Uninstall

Type `/agent-swarm:setup undo` in Claude Code first. Then:

```
claude plugin marketplace remove swarm-fits-the-bill
```

## In the repository

`harness-note/` explains how each design works and why the other ways lose.

## Licence

MIT, in `LICENSE`.
