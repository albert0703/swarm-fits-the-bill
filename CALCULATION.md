# The calculation

The [README](README.md#the-cost-of-one-task)'s equation, with numbers in it. `calc-core.mjs` holds the numbers and `calculate.mjs` prints them. They run with Node.js (tried with Node 24) and install nothing.

```
node calculate.mjs
```

It asks your pay and prints three things: what an hour of you is worth in tokens, what a job of 5M tokens of work costs under four setups, and which questions to you are worth their cost. At 40 USD an hour:

<!-- calculate: --pay 40 -->
```
The equation in USD: your pay 40 USD an hour, a token 0.690 USD per million.

1. Your time in tokens
   An hour of you costs what 58M tokens cost: 5.7 agent sessions.

2. A job of 5M tokens of work, with you there, under four setups
                         No skill   Light skill   Heavy skill   This skill
   Tokens, USD             398.65        384.94        341.66       212.14
   The job takes           32.9 h        30.4 h         5.5 h        8.1 h
   Your time              832 min       713 min       185 min      249 min
   Your time, USD          554.94        475.16        123.62       165.90
   The bill, USD           953.59        860.09        465.28       378.04
   Right at a check-in     87.00%        93.50%        99.00%       98.00%
   The USD here stand at the ledger's own prices; --price and --switch move parts 1 and 3.

3. When a question to you pays
   Your answer costs 1.94 USD when you are there (2.8M tokens),
   and 6.94 USD when it interrupts you (10M tokens).
                                          A guess risks            So
   A detail that one piece rests on (A)   1.20 USD (1.7M tokens)   guess
   A choice that pieces share (C)         5.16 USD (7.5M tokens)   ask when you are there
   The direction of the job or step (D)   23.11 USD (34M tokens)   ask, also by an interruption

How a number was picked: CALCULATION.md, or node calculate.mjs --numbers
```
<!-- /calculate -->

How to read it:

- **Work** is the job's own content, counted once: not the history a reply sends again, not work done again, and not what a session starts with. `--work` sets the job's size in million tokens of work, and `--away` takes you away while it runs.
- **Tokens, USD** is the list price of the tokens the job runs: a reply sends the history of its session again, and that counts each time. Most of those tokens are history read from the cache, at a twentieth of the price of new text, so tokens and USD do not move together.
- **The job takes** is the job's clock: the minutes of its sessions, their waits for you and your correcting minutes. **Your time** is the minutes the job takes of you, and **the bill** is the tokens' USD and those minutes at your pay. Your waiting is not priced.
- **Your check-ins** are counted in the four setups alike: you look about once in 30 minutes of the sessions' work, and with you away your return is your look. At a look you answer, and you say again what the sessions have lost of what you gave the job. Work built on a lost part is done again, and the bill holds it.
- **Right at a check-in** is the share of what the sessions need that their compactions have not lost when you look, before you correct it; it takes off no wrong work of another kind. It is not the share at the job's end: your last check-in corrects what is left. A compaction can lose a part of what a session needs, so the share falls with the compactions between two looks, and more with no plan files.
- The four columns come from one ledger of a job's terms and that one rule. "No skill" is this skill with its five designs off: one session does the whole job. The light and the heavy skill are guesses. The figures are worked out, not measured on a job, so the table shows how the terms trade, and is no benchmark.

- **A, C and D** are the README's names for work done again: a miss inside one piece, work built on a wrong result, work built on a wrong reading of you. B, two pieces that do not fit, shows when they are joined, so there is no question to put to you before.

## Why twice the context is four times the tokens

A reply sends the whole history of its session again. Take a session that starts with 38k tokens, as the ones counted here do, and grows by the same step with each reply. By the time it holds 512k it has sent 4.1 times the tokens of one that stops at 256k: twice the replies, and each sends about twice the history. One that stops at 128k has sent 0.23 times. The README's table gives 4.8 and 0.21 in their place, as a paper measured them on runs with twice the calls (arXiv 2604.22750).

The longer session has also done about twice the work. For the same work in shorter sessions the saving is about half, less what a new session reads again. And it is a saving in tokens: history read from the cache costs a twentieth of new text, so in USD the difference is smaller. Still, the context is the larger part of the money: over the three jobs, history sent again is 26% of it and what is written into the context about 36%, against about 38% for the output. The USD are the list price. On a Max plan you do not pay it, and what runs out is the plan's limit.

## Does a larger context make more faults

The README's table is a test of recall. For real work the logs here do not settle it. In three jobs, 215 sessions and 119 faults, the 108 agents whose work somebody checked had this much work done again per token of work, by the context they had when they made the fault:

| Context | Done again per token of work | 95% interval |
|---|---|---|
| under 100k | 0.19 | 0.09 to 0.31 |
| 100k to 175k | 0.50 | 0.30 to 0.75 |
| 175k to 230k | 0.69 (1.07 with one fault of 167.5M tokens) | 0.48 to 0.93 |
| 230k to 300k | 0.68 | 0.46 to 0.95 |

From the second row to the last the rate changes by a factor of 1.37, with 0.79 to 2.42 as its interval: no rise fits, and a doubling fits too. The low first row does not show that a small context is safer, since little of the checked text was written there. Counted per token of output the rise looks larger, 2.63 (1.74 to 4.09), but a session writes its product late in its run. With the faults whose passage was found, per new text written, it is 1.23 (0.78 to 1.89).

So the four setups take no rise of faults with the context from the README's table or from these rows. They take an assumed one, not tested: 7.5% of what a session takes in while its context is past 250,000 tokens is done again, and 7.5% of what it takes in after its context's second compaction. A long session pays there for the history it sends again, and for what its compactions can lose.

## How a number was picked

<!-- calculate: --numbers -->
A number stands here with its reason: what it is made of, or why it has its size. The counted values come from the logs of 3 jobs done with this skill on this repository (212 agent sessions, 2,456M tokens; "the jobs" below). The work done again was sorted by reading the logs. Read a value as an example of the size, not as a proof: a job of yours has its own. Part 2 of the result, the four setups, comes from one ledger of a job's terms and the rule of your check-ins, under "The ledger" below; that rule also takes the minutes of your answer, your switch of context and what a compaction keeps from the two tables here.

**What the work is made of**

| Number | Value | Why it has this size |
|---|---|---|
| Tokens of an agent session | 10.1M | A session sends its history again on a reply. An agent makes about 60 replies, and a reply sends about 169k tokens: what the agent has read and written so far. Its own writing is 1% of them. |
| Tokens run per token of content | 32.9 | Content is what a session takes in, counted once: the jobs' 74.69M. A token of content is sent again with the replies that follow it, so it is run about 33 times. |
| Minutes of an agent session | 20.4 | About 60 replies at 20 seconds a reply: the model's answer and the run of a tool. |
| Share of the tokens spent by agents | 87.2% | The rest is the main session: it writes the plan and the dispatches, reads what comes back, and sends its own history again on a reply. An agent session with its share of the main session is 11.6M. |
| Tokens of a review | 0.65 of a piece | A reviewer starts with no history and reads the work from its start, as its author did: 8.51M tokens, against 13.1M of a piece with its share of the main session. |
| Redo events in the jobs' 212 agent sessions | A 78, B 9, C 15, D 16, after a compaction 1 | A: a piece of work did not stand and was done again before other work used it. B: the work of two agents did not fit together, or doubled. C: later work was built on a wrong result. D: the work was built on a wrong reading of the human. An event is one round of doing it again, not one mistake in it. One that stands in the logs of two jobs is counted once, and seven that no session made are left out: the computer had stopped, or a review was stopped. The 66.2M tokens of that stop are in the work and in no count of redo. A second reader opened 12 events in the logs, drawn at random: 5 stood whole, and the errors in the other 7 made the sum of redone tokens 2% to 8% too high. Those are mended; the events not opened may hold the same. Reviewers found 73 of the 78 A: these jobs wrote texts and models that were reviewed hard, and a job of yours has its own rate. |
| Of the 16 D, found late | 6 | Late: agents had built on the wrong reading before it was found. The other 10 were seen in the plan or the reply shown before the work, before an agent was sent. |
| Tokens done again per event | A 7.08M, B 5.85M, C 23.23M, D 22.79M late and 2.02M early, after a compaction 1.04M | The tokens of the sessions while they did the work again; for a wrong reading, the work thrown away when that is more. A token is counted once. Together they are 1112M of the jobs' 1,860M of work. One late D is most of its size: its work ran for ten hours before the human saw it. |
| Redone work errs too | x2.48 | Work that is done again is work: it has its own reviews, its own sessions and its own faults, which are done again too. With a share r of the tokens done again, the first pass grows to 1 + r + r x r + ..., which is 1 / (1 - r): a job of 5M with a share of 10% comes to 5.56M, and not to 5.5M. In the jobs r is 59.7%: A 29.7%, B 2.8%, C 18.7%, a late D 7.4%, an early D 1.1%. The reviews are not in it. With them (0.49 a piece, each 0.65 of a piece: x1.32) a token of redone work comes to 3.28 tokens here. |
| The human's messages in the jobs | 64, in 6 sittings | Counted in the logs. A sitting is a run of the human's messages with less than 20 minutes between two. The 6 sittings took 187 minutes, so a message costs the human 2.9 minutes: reading what the session wrote, and answering. |
| How often a guess proved wrong | a detail 31 of 94, a shared choice 15 of about 189, the direction 9 of 33 | A detail: 12 agents, drawn at random from the 142 that did a piece, settled 94 details by themselves (a format, a threshold, a reading of a word of their task), and 31 were changed later because they were wrong. A round of mending holds several of them, so one costs 1.51M tokens done again. A shared choice: the 12 settled 16 on which other pieces rest, so the 142 about 189; later work was done again 15 times (C above). The direction: of the human's 33 messages on what to build, 9 were first read wrong, and a wrong one costs a late D. |
| Minutes until a fault was found | a detail 18, a shared choice 55, the direction 137 | A fault in one piece shows at that piece's own check. A fault that pieces share shows when a later piece or a reviewer meets it. A wrong direction shows when the human next looks. For the last two the minutes are lost, since other work was built in the meantime; a detail costs the mending alone. |
| Share of the tokens per model | Opus 78%, Fable 11.5%, Sonnet 10.5% | The skill names a model per role: Opus where a session judges, Sonnet for mechanical work (implementer, test writer, helper); Fable ran a part of the main sessions. They give 0.690 USD per million tokens. |
| Price of a million tokens, per model | Opus 0.574, Fable 1.854, Sonnet 0.276 USD | Anthropic's list price (https://platform.claude.com/docs/en/about-claude/pricing) of Opus 5.5, Fable 5.2 and Sonnet 5.5, read 2026-12-22, for the tokens the jobs ran on each: over all 94.9% are history read from the cache at the lowest price, 4.1% are written to the cache, 1.1% are output. So a million tokens of a session cost a small part of what a million output tokens cost. Fable's is higher since it ran main sessions, which write more. |

**Guesses**

| Number | Value | Why this value |
|---|---|---|
| A switch of context of the human | 7.5 minutes | A switch has two parts: getting into the job, which is reading what the session wrote while you were away and recalling where the job stands, and getting back into the work you left. The author puts his own at 5 to 10 minutes in one place and at about 20 in his notes. The script takes the middle of the lower one, so that the table leans less on this value; at 40 to 100 USD an hour the three answers below are the same with 20. `--switch` sets yours in parts 1 and 3; part 2 does not take it. An answer you give while you are there costs no switch, and one that interrupts you costs a whole one. |
| An hour of the human's waiting | a quarter of the pay | While a build runs the human does other work, at a loss. Part 3 counts it; the bill of part 2 leaves your waiting out. |
| What a compaction keeps of a session's content | 85% in the chat, 95.5% with this skill's plan files, 97.4% with the heavy skill's | 85% is the author's assumption on the content of a session. The next summary is written from the last one, so in the chat the loss adds up: 52.2% is left after 4 compactions and 3.9% after 20. What is published for real sessions is another share: of the constraints the users gave before a compaction, 81% were kept (arXiv 2610.31778, section 4.2). With the plan and the spec kept up during the work, the session after a compaction reads them again. The two values with plan files are set so that "Right at a check-in" comes out at the author's own figures for a job of 5M tokens of work with you there: 98% with this skill, 99% with the heavy skill. One event of a loss in the logs, marked there as not sure, would give 99.9%. None of the jobs counted here ran without plan files. |

**The ledger**

Part 2 of the result is one ledger of a job's terms with the rule of your check-ins: you look about once in 30 minutes of the sessions' work, and with you away your return is the check-in. The ledger is counted at four jobs of work (1M there, 5M there, 5M away, 16M away), and a job of another size from 0.2M to 50M is worked out from them. A design's switch moves the terms that design owns, and no skill is the ledger with the five off: one session does the whole job.

The ledger's own cells stand in shared.md, and the column From names the line a figure is taken from in calc-table.md, columns.md or SPEC-16.md. Those four files are the author's working notes and are not in this repository. Below is what calc-core.mjs exports: what an earlier count measured that one design switched off adds (under 0: takes off), and what each column beside no skill and this skill holds.

| Cell | 1M there | 5M there | 5M away | 16M away | From |
|---|---|---|---|---|---|
| Design 1 off alone (Division by the 250k limit): tokens, USD | 5.67 | 68.81 | 68.81 | 16.3 | calc-table.md:22-60 |
| Design 1 off alone (Division by the 250k limit): the job, minutes | 110 | 907 | 907 | 2880 | calc-table.md:22-60 |
| Design 1 off alone (Division by the 250k limit): your time, minutes | -2.3 | -6.9 | -6.9 | -15.1 | calc-table.md:22-60 |
| Design 2 off alone (Self-managing sessions): tokens, USD | 3.51 | 16.64 | 16.64 | 80.88 | calc-table.md:22-60 |
| Design 2 off alone (Self-managing sessions): the job, minutes | 59.7 | 178.4 | 359.9 | 835.2 | calc-table.md:22-60 |
| Design 2 off alone (Self-managing sessions): your time, minutes | 4.6 | 13.4 | 103.4 | 242.5 | calc-table.md:22-60 |
| Design 3 off alone (Custom compaction): tokens, USD | 5.33 | 21.3 | 14.72 | 70.44 | calc-table.md:22-60 |
| Design 3 off alone (Custom compaction): the job, minutes | 12.33 | 49.25 | 27.85 | 152.31 | calc-table.md:22-60 |
| Design 3 off alone (Custom compaction): your time, minutes | 11.1 | 43.3 | 0 | 0 | calc-table.md:22-60 |
| Design 4 off alone (Direction check): tokens, USD | 7.78 | 75.56 | 41.88 | 156.47 | calc-table.md:22-60 |
| Design 4 off alone (Direction check): the job, minutes | -69 | 3 | 79 | 623 | calc-table.md:22-60 |
| Design 4 off alone (Direction check): your time, minutes | -46 | -87 | 23 | 54 | calc-table.md:22-60 |
| Light skill: set f | 0.5 | 0.5 | 0.5 | 0.5 | columns.md:143 (guess) |
| Heavy skill: add usd | 33.12 | 125.63 | 101.05 | 210.15 | columns.md:147 (guess) |
| Heavy skill: add usd, once a job | 4.38 | 4.38 | 4.38 | 4.38 | columns.md:147 (guess) |
| Heavy skill: add clockOff | 15.9 | 31.81 | -49.71 | -320.4 | columns.md:147 (guess) |
| Heavy skill: add clockOff, once a job | 17.5 | 17.5 | 17.5 | 17.5 | columns.md:147 (guess) |
| Heavy skill: add his | 0 | 0 | -7.74 | -12.9 | columns.md:147 (guess) |
| Heavy skill: add his, once a job | 43.5 | 43.5 | 43.5 | 43.5 | columns.md:147 (guess) |
| Heavy skill: set f | 0.9737 | 0.9737 | 0.9737 | 0.9737 | SPEC-16.md:25 (guess) |
| Heavy skill: set waits, once a job | 60.5 | 60.5 | 0 | 0 | columns.md:117 (guess) |
| Heavy skill: set waits | 0 | 0 | 46 | 91.29 | columns.md:117 (guess) |
| Heavy skill: set shared, once a job | 1 | 1 | 1 | 1 | columns.md:147 (guess) |
| Heavy skill: sessions | 5 | 20 | 20 | 40 | columns.md:147 (guess) |

- **Light skill:** the work stands in a file, a session reads that file again after a compaction.
- **Heavy skill:** after superpowers, heavy on the tokens; terms taken out of your minutes: m4_HA1, m4_HA3, m5_H1, m5_H5, m5_H6; the work stands in a file, a session reads that file again after a compaction, the job is cut into more than one session.

A `set` cell stands in place of a figure of the state and an `add` cell is added to it: `usd` the USD of the tokens, `clockOff` the minutes of the job without its waits for you, `waits` those waits, `his` your minutes, `f` the share of what a session needs that a compaction cannot take, `shared` your acts that fall on the switch of a check-in, `sessions` the sessions the job is cut into. A cell that is once a job does not grow with the job.
<!-- /calculate -->

## What the order of the four rests on

Switch a design of this skill off and run it again: `--off` takes its number or its name, and `node calculate.mjs --help` lists them. Under the table it prints what that design alone changes.

```
node calculate.mjs --pay 40 --off 5
```

- **Against no skill:** at the four jobs the ledger is counted at (1M and 5M of work with you there, 5M and 16M with you away), no skill takes more USD of tokens and more of your time than this skill, so no pay turns their order there. At 5M with you there and 40 USD an hour the bills are 953.59 and 378.04 USD, of which your time is 554.94 and 165.90.
- **A small job:** at 40 USD an hour with you there, no skill has the lower bill at 0.2M of work, and with you away at none of the sizes that `node calculate.mjs --by work --away` prints.
- **Design 5, the plan files:** with it off, at 5M with you there, this skill's bill goes from 378.04 to 535.59 USD, and its share right at a check-in from 98.00% to 51.28%. That is under no skill's 87.00%: no skill's job is slower, so it gets more of your looks per compaction.
- **Against a light or a heavy skill:** their columns are guesses, so an order that rests on them is a guess.
- **Your pay:** `node calculate.mjs --by pay` prints the bills from 30 to 100 USD an hour.

## Why you are not asked about a detail

Twelve agents were drawn at random (a fixed seed) from the 142 that did a piece of the three jobs, and three readers went through their logs. The twelve settled 94 details by themselves, and 31 of them, a third, were changed later because they were wrong. That sounds like a case for asking. But a wrong detail is mended inside its piece, and at 40 USD an hour the risk of it costs less than an answer of yours. So the session guesses, and a check finds it. Under 24 USD an hour a detail is worth an answer when you are there anyway, and from 7 USD on it is not worth an interruption. A wrong direction is built on by the sessions that follow, so that one goes to you.

The readers counted what a log shows: a detail settled inside a script, and named nowhere, is in no count.

## What is not in it

- A fault that no check finds, and that ships, is not counted: the four setups take it that your last check-in corrects what is left.
- The counted values come from three jobs of one person on one harness: texts, models and scripts for this repository, reviewed hard. Part 2 rests in part on assumed values. A job of yours has its own rates.
- The price of a token is the list price. On a subscription plan what runs out is the plan's limit.
- A cache that ran out during a pause: the history is then stored again at the price of new text. The prices per model, which parts 1 and 3 use, hold the pauses of the three jobs. Part 2 counts it for a later run of a piece, not in a job that one session does, and does not count a session's history written again after a pause of yours.
- The hours the job takes are printed and are not priced; the bill prices your own minutes.
- Some parts have no figure here, or a thin one. What plan files keep through a compaction is set from the author's own figures for "Right at a check-in", 98% with this skill and 99% with the heavy skill; the one event of the logs, marked there as not sure, gives more, and the logs hold no job without plan files. Design 3 keeps a shortened copy of your rules out of the summary; the logs hold no count of the faults such a copy makes, and at 5M with you there "Right at a check-in" does not fall when design 3 is switched off: 98.09% against 98.00%. Design 2 also gives a session the context and warnings it needs when it needs them, and no log says what it would have done without. The Haiku check of design 4 is not built, so no figure holds a stop of it. Later work built on a wrong result, and a choice that pieces share, have no term of their own in the ledger, and the main session's own bill is in it only in part.
