# The calculation

The [README](README.md#the-cost-of-one-task)'s equation, with numbers in it. One script holds the numbers. It runs with Node.js (tried with Node 18 and Node 24) and installs nothing.

```
node calculate.mjs
```

It asks your pay and prints three things: what an hour of you is worth in tokens, what a job costs under four setups, and which questions to you are worth their cost. `node calculate.mjs --designs all` prints what each of the README's [five designs](#the-five-designs) does. At 40 USD an hour:

<!-- calculate: --pay 40 -->
```
The equation in USD: your pay 40 USD an hour, a token 0.690 USD per million.

1. Your time in tokens
   An hour of you costs what 58M tokens cost: 5.7 agent sessions.

2. A job of 1.0B tokens of work, under four setups
                                    No skill   Light skill   Heavy skill   This skill
   Work, tokens                         1.1B          1.0B          1.1B         1.0B
   Reviews, tokens                         0           66M          1.4B         320M
   Redo (work done again), tokens       1.8B          1.7B          7.1B         2.0B
   Tokens, USD                         1,800         1,961         6,620        2,261
   Your time                            27 h          14 h          15 h          5 h
   Your time, USD                      1,061           572           602          206
   The bill, USD                       2,860         2,533         7,222        2,468
   Against this skill                  x1.16         x1.03         x2.93        x1.00
   Right in the result                   58%           63%          100%          79%
   The job takes                       123 h         107 h          38 h         13 h

3. When a question to you pays
   Your answer costs 1.94 USD when you are there (2.8M tokens),
   and 6.94 USD when it interrupts you (10M tokens).
                                          A guess risks            So
   A detail that one piece rests on (A)   1.20 USD (1.7M tokens)   guess
   A choice that pieces share (C)         5.16 USD (7.5M tokens)   ask when you are there
   The direction of the job or step (D)   23.11 USD (34M tokens)   ask, also by an interruption

What each design does: node calculate.mjs --designs all
How a number was picked: CALCULATION.md, or node calculate.mjs --numbers
```
<!-- /calculate -->

How to read it:

- **Work** is the base work and what splitting it adds: the history sent again, files read again, plan files. Reviews and work done again stand in rows of their own.
- **Tokens** are the tokens a job runs: a reply sends the history of its session again, and that counts each time. **USD** is their list price. The two do not move together: most of the tokens are history read from the cache, at a twentieth of the price of new text.
- **Right in the result** is the share of the work that is not wrong when the job ends. The faults a job makes are what reviewers find here when they look at a piece, taken over all the pieces; the ones a setup does not find are still in its result. 100% means that a reviewer finds no more, and it is no benchmark score of a model.
- The column "This skill" is counted in the logs of three jobs. "No skill" rests on counted sessions and on the guesses listed [below](#how-a-number-was-picked), and the two columns between them are guesses. So the table shows how the terms trade, and is no benchmark.

- **A, C and D** are the README's names for work done again: a miss inside one piece, work built on a wrong result, work built on a wrong reading of you. B, two pieces that do not fit, shows when they are joined, so there is no question to put to you before.

## Why twice the context is four times the tokens

A reply sends the whole history of its session again. Take a session that starts with 38k tokens, as the ones counted here do, and grows by the same step with each reply. By the time it holds 512k it has sent 4.1 times the tokens of one that stops at 256k: twice the replies, and each sends about twice the history. One that stops at 128k has sent 0.23 times. The README's table rounds them to 4 and 0.25.

The longer session has also done about twice the work. For the same work in shorter sessions the saving is about half, less what a new session reads again. And it is a saving in tokens: history read from the cache costs a twentieth of new text, so in USD the difference is smaller. The table of the designs shows both. Still, the context is the larger part of the money: over the three jobs, history sent again is 26% of it and what is written into the context about 36%, against about 38% for the output. The USD are the list price. On a Max plan you do not pay it, and what runs out is the plan's limit.

## Does a larger context make more faults

The README's table is a test of recall. For real work the logs here do not settle it. In three jobs, 215 sessions and 119 faults, the 108 agents whose work somebody checked had this much work done again per token of work, by the context they had when they made the fault:

| Context | Done again per token of work | 95% interval |
|---|---|---|
| under 100k | 0.19 | 0.09 to 0.31 |
| 100k to 175k | 0.50 | 0.30 to 0.75 |
| 175k to 230k | 0.69 (1.07 with one fault of 167.5M tokens) | 0.48 to 0.93 |
| 230k to 300k | 0.68 | 0.46 to 0.95 |

From the second row to the last the rate changes by a factor of 1.37, with 0.79 to 2.42 as its interval: no rise fits, and a doubling fits too. The low first row does not show that a small context is safer, since little of the checked text was written there. Counted per token of output the rise looks larger, 2.63 (1.74 to 4.09), but a session writes its product late in its run. With the faults whose passage was found, per new text written, it is 1.23 (0.78 to 1.89).

So the calculation holds the rate level up to 300k. Over 300k the logs hold too few sessions for a rate, and there it takes the rise of the README's table, as a guess. [Guesses](#how-a-number-was-picked) shows the result with half and with twice that rise.

## The five designs

"No skill" is what a person on a Max plan does today: the same work in sessions of their own, one after another, that compact where Claude Code compacts by itself. The job holds 5M tokens of content of its own, counted once: about 200M tokens run, which is what 17 agents and their share of the main session send. With the reviews and the work done again the five together send 656M, by 57 agents. "No skill" takes 25 hours for the job, and 21 when its sessions compact at 266k.

The designs lean on one another, so one of them alone does not show why it is there. The table takes the five together, and then takes out one at a time: a row says what the job loses with that design out. A lower number in one column can stand beside a loss in another: with design 1 out the bill is lower, the job takes six times as long, and more of the result is wrong.

<!-- calculate: --designs all -->
```
One job of 200M tokens of work, 5M of content of its own, your pay 40 USD an hour
                           Tokens      USD      As right      USD      Time       Your time       Right Again
   No skill                  586M      360          1.3B      806      25 h             5 h         58%   62%
   The five together         656M +12% 452 +26%     656M -50% 452 -44%  3 h  -90%    62 min  -81%   79%   60%
   Less 1. Division          481M -27% 296 -35%     762M +16% 468  +3% 16 h +533%    43 min  -31%   61%   51%
   Less 2. Self-managing     656M  +0% 473  +5%     656M  +0% 473  +5%  7 h +166%       7 h +575%   79%   60%
   Less 3. Compaction        669M  +2% 461  +2%     669M  +2% 461  +2%  3 h   +2%    63 min   +2%   79%   61%
   Less 4. Direction check   881M +34% 607 +34%     924M +41% 637 +41%  3 h  +34%    56 min   -9%   78%   70%
   Less 5. Plan files        639M  -3% 441  -3%     686M  +5% 473  +5%  3 h   -3%    60 min   -3%   76%   59%
   The five together stand against the job with no skill. A row "Less" is the five with that design taken
   out, against the five together: a plus is what the job loses with it out, and a minus is what the design
   costs.
   Tokens, USD: the bill to the end of the job, at the list price. As right: the same two until the result is
   as right as the one of the five. It takes somebody to find the faults that are left in it, and has them
   done again.
   Right: the share of the work that is right in the result. Again: the share of the tokens that is work done
   again.

What a design loses when another one is out
   1 out, you: The session that did the work checks it, so more of what it gets wrong stays in your result.
      Most reviews are of the work of another session: with none, what they found here is in no bill, and the
      result is less right.
   1 out, you: A session runs on past 300k, and errs more often there. A guess: the logs hold no rate for it,
      and the README's table gives the rise.
   1 out, 2: There is no mechanical part to give to a cheaper model. The share of the tokens on Sonnet goes
      back to none.
   2 out, 1: Its sessions do not start by themselves, so the pieces wait for you. Two messages of yours per
      session, a request and a reading of the reply. A divided job has more sessions, one ends every few
      minutes, you stay beside them, and you serve them one at a time.
   2 out, you: You start each session and read what it brings back. Two messages per session, where a
      person's own longer sessions take the work of two or more of them with the same two.
   5 out, 1: Its cut is not written down, so the next session finds out again what is done. A guess: sessions
      read twice as often what another session has read.
   5 out, 1: What two pieces share is written nowhere, so no review holds one against the other. The reviews
      of whether two pieces fit need both designs, and what they found stays in the result.
   5 out, 3: Its summary leaves the plan to a file, and there is no file. A guess: half of what a custom
      compaction keeps is the plan.
   3 out, 1: A divided session still fills its window, and then loses part of its task. The compactions of
      the divided sessions, times what a plain one makes a session do again.
   4 out, 1: Several sessions build on a wrong reading of you before you see it. The late wrong readings,
      times the work done again after one, counted in jobs that ran divided. Undivided it is taken to be the
      same: you read the result of a session of your own after about as much work.
   4 out, you: You find the wrong readings yourself, and each one interrupts you. The late wrong readings,
      times a switch and an answer of yours.

The five together, by the size at which the sessions of "No skill" compact, and by the size of the job
                                      No skill                      The five together
                                        tokens as right   USD right            tokens as right  USD right
   266k, a window of 300k                 477M     1.0B   356   59%              +38%     -36% +27%   79%
   367k, Claude Code as it comes          586M     1.3B   360   58%              +12%     -50% +26%   79%
   967k, a window of 1M                   1.4B   no end   568   49%              -54%        - -20%   79%
   367k, a job of 1.0B tokens of work     2.9B     6.6B 1,800   58%              +12%     -50% +26%   79%
   No end: the faults left in it are so many that mending them makes about as many again.

What a design moves, from "No skill" to "This skill", and why its figures go that way
   The reviews stand under the designs they need. All of them together move reviews per piece: 0 -> 0.49;
   misses found at their piece (A): 9.86 -> 78; misses built on (C): 29.58 -> 15.
   1. Division by the 250k limit
      The five with it, against the five without it: tokens 36% higher, until the result is as right 14%
      lower; USD 53% higher, until as right 3% lower; time 84% lower; your time 45% higher; right 61% -> 79%.
      The limit by itself, against the five with sessions that compact at 367k: tokens 23% lower, USD 9%
      lower. The reviews of this design put more back on the bill.
      sessions at one time: 1 -> 7.53
      size at which a session compacts: 367k -> 261k
      compactions per 1M of content: 2.52 -> 2.17
      tokens a reply sends: 215k -> 171k
      how often a session errs: x1.02 -> x1
      content read again: 6.7% -> 18.1%
      work that does not fit (B): 0 -> 9
      messages on the agents: 0 -> 0.02
      reviews of the work of a piece: 57 of the 70, 86% of their tokens, 79% of the misses they found
      reviews of whether two pieces fit (with 5): 5 of the 70, 6% of their tokens, 5% of the misses they found
      - Token price: up on the bill, down until the result is as right. Other sessions review the work, and a
        fault they find is done again on this bill. Without them it stays in your result, or later work is
        built on it, which costs three times as much to mend. A fresh session also reads some things again,
        and the work of two can fail to fit. A reply sends a shorter history, which saves tokens and little
        money: a token of history costs a twentieth of a new one.
      - Time: down. Sessions run beside one another in place of one after the other.
      - Your time: a little up. There are more sessions, and some of your messages are on the agents.
      - Accuracy: up. A session that did not do the work reviews it, and finds faults that its author does
        not see. And a session stays out of the contexts over 300k, where the README's table has it err more.
   2. Self-managing sessions
      The five with it, against the five without it: tokens the same, until the result is as right the same;
      USD 4% lower, until as right 4% lower; time 62% lower; your time 85% lower; right 79% -> 79%.
      messages that keep it going: 0.87 -> 0.03
      messages per sitting: 2 -> 10.67
      tokens on Sonnet: 0% -> 10.5%
      - Token price: down in USD, with the same tokens. Mechanical work goes to a cheaper model by itself.
      - Time: down. The next piece starts when it can, and does not wait until you have read the last one.
      - Your time: down. The main session starts the next piece and reads its result, where you would write a
        request and read a reply per session.
      - Accuracy: the same. That a session is given what it needs when it needs it has no figure here.
   3. Custom compaction
      The five with it, against the five without it: tokens 2% lower, until the result is as right 2% lower;
      USD 2% lower, until as right 2% lower; time 2% lower; your time 2% lower; right 79% -> 79%.
      done again per compaction: 0.12M -> 0.01M
      - Token price: a little down. Plan, rules and prompt stay in their files, so a session does not work on
        from a short copy of them and do that work again. The more often a session compacts, the more this
        saves.
      - Time: down with the tokens.
      - Your time: down with the tokens.
      - Accuracy: the same in the result, with less work done again on the way.
   4. Direction check
      The five with it, against the five without it: tokens 26% lower, until the result is as right 29%
      lower; USD 26% lower, until as right 29% lower; time 26% lower; your time 10% higher; right 78% -> 79%.
      wrong readings found late (D): 16 -> 6
      messages on the direction: 0 -> 0.25
      reviews of whether you were read right: 5 of the 70, 5% of their tokens, 7% of the misses they found
      - Token price: down. A wrong reading of you is found before agents build on it, and a late one costs
        about ten times an early one. Settling the direction with you is what finds it; of the 16 here a
        review found 1. That all 16 are late without this design is a guess.
      - Time: down with the tokens.
      - Your time: a little up. You answer more questions, and correct less work that was built on a wrong
        reading.
      - Accuracy: a little up. The subagent that checks the reading also finds other faults of a plan. A
        wrong reading itself is found in the end, so it shows as work done again.
   5. Work with plan files
      The five with it, against the five without it: tokens 3% higher, until the result is as right 4% lower;
      USD 3% higher, until as right 4% lower; time 3% higher; your time 3% higher; right 76% -> 79%.
      plan files: 0% -> 2.4%
      reviews of whether two pieces fit (with 1): 5 of the 70, 6% of their tokens, 5% of the misses they found
      reviews of a plan, before its pieces go out: 3 of the 70, 4% of their tokens, 8% of the misses they found
      - Token price: a little up on the bill, down until the result is as right. Writing and reading the
        files costs about what they save: a session reads less again and loses less at a compaction, and how
        much is a guess. The rest is the reviews of a plan and of what its pieces share: a fault they find is
        done again on this bill, and less work is built on one.
      - Time: a little up, with the tokens.
      - Your time: a little up, with the tokens. That you align once, in the plan, and do not explain it
        again to the next session has no figure here.
      - Accuracy: up. A fault of the plan is found before sessions build on it, and what two pieces share is
        written down, so a review can hold one against the other.
```
<!-- /calculate -->

Claude Code compacts by itself at about 367k tokens on current models ([model configuration](https://code.claude.com/docs/en/model-config), read 2026-12-22, version 2.1.334; Anthropic can change it).

`node calculate.mjs --designs direction,compaction` computes a set of your own.

## How a number was picked

<!-- calculate: --numbers -->
A number stands here with its reason: what it is made of, or why it has its size. The counted values come from the logs of 3 jobs done with this skill on this repository (212 agent sessions, 2,456M tokens; "the jobs" below). `node count-logs.mjs <main session's log>` counts the same in a log of yours; the work done again was sorted by reading the logs. Read a value as an example of the size, not as a proof: a job of yours has its own.

**What the work is made of**

| Number | Value | Why it has this size |
|---|---|---|
| Tokens of an agent session | 10.1M | A session sends its history again on a reply. An agent makes about 60 replies, and a reply sends about 169k tokens: what the agent has read and written so far. Its own writing is 1% of them. |
| Tokens run per token of content | 32.9 | Content is what a session takes in, counted once: the jobs' 74.69M. A token of content is sent again with the replies that follow it, so it is run about 33 times. 5M of content of the work's own, with what dividing and planning add, come to about 200M tokens run the first time. |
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
| Price of a million tokens, per model | Opus 0.574, Fable 1.854, Sonnet 0.276 USD | Anthropic's list price (https://platform.claude.com/docs/en/about-claude/pricing) of Opus 5.5, Fable 5.2 and Sonnet 5.5, read 2026-12-22, for the tokens the jobs ran on each: over all 94.9% are history read from the cache at the lowest price, 4.1% are written to the cache, 1.1% are output. So a million tokens of a session cost a small part of what a million output tokens cost. Fable's is higher since it ran main sessions, which write more. Of the mix, 0.18 USD per million is the history: a longer history adds tokens at that price alone, so twice the history is twice the tokens and not twice the dollars. |

**Guesses**

| Number | Value | Why this value |
|---|---|---|
| A switch of context of the human | 7.5 minutes | A switch has two parts: getting into the job, which is reading what the session wrote while you were away and recalling where the job stands, and getting back into the work you left. The author puts his own at 5 to 10 minutes in one place and at about 20 in his notes. The script takes the middle of the lower one, so that the table leans less on this value; at 40 to 100 USD an hour the three answers below are the same with 20. `--switch` sets yours. An answer you give while you are there costs no switch, and one that interrupts you costs a whole one. |
| An hour of the human's waiting | a quarter of the pay | While a build runs the human does other work, at a loss. |
| What a compaction writes | 4k tokens | The summary, from a reply that reads the whole history once more. The logs do not list that reply, so it is added here, for each setup alike: 265k tokens a compaction for this skill, 371k with no skill. |
| What a plain compaction loses | in 45% of them, 0.275M tokens of work | A plain summary holds a short copy of the plan, the rules and the prompt, and a session acts on the copy. The jobs ran with this skill's compaction, so the logs hold no count of the plain one. With this guess the design saves 2% of the tokens, with half of it 1% and with twice 4%. |
| Wrong readings found late with no direction check | 16, in place of 6 | Nothing is put to you before the work, so each of the 16 is built on. The logs hold no large job without this skill. With it design 4 saves 26% of the tokens, and with half of it (11 late) 11%. At 40 USD an hour the bill of "No skill" is under this skill's when it is 11 or fewer. A late one is given the size counted here, where several sessions ran: a session of your own runs 27M tokens before you read its result, and a late one costs 23M. |
| How much more often a session errs over 300k | x1.02 for sessions that run to 367k, x1.23 to 967k | Up to 300k the logs give the level and do not settle a rise: between 138k and 251k of context the tokens done again per token of work change by a factor of 1.37, with 0.79 to 2.42 as its 95% interval, so no rise fits and a doubling does too. The level is held flat there. Over 300k the logs give no rate. There the rise is the one of the README's table, a test score and no count of real work: its share of wrong answers against the one at 300k, on what a session writes over 300k alone. The result of "No skill" is then right to 58% at 367k and 49% at 967k; with half the rise 58% and 54%, with twice 57% and 39%. So it says little about Claude Code as it comes, and it decides that the longest sessions do not come out best. |
| Which reviews keep a fault out of later work | by the misses they found at their piece | With no review 29.58 faults are built on in place of 15, and on a miss found at its piece nothing is built. Shared by the faults the reviews found when work stood on them already (13 by reviews of the work, 1 by one of the fit), design 1 costs 29% of the tokens in place of 36%, design 4 saves 22% in place of 26%, and design 5 costs 6% in place of 3%. |
| What is lost with no plan file | sessions read x2 as often what another one has read; 50% of what the compaction design keeps | The next session finds out again what is done, and the summary has no file to leave the plan to. No job here ran without plan files. With this guess design 5 costs 3% of the tokens, and with neither loss 7%. It saves tokens on the bill when sessions read x2.8 as often or more. Until the result is as right it saves 4%. |
| Your messages to a session of your own | 2, in one sitting | A request, and a read of what came back. With 1 the bill of "No skill" at 40 USD an hour is 2,646 USD, with 3 it is 3,074, against 2,860 with 2 and 2,468 for this skill. |

**The four setups**

This skill's column is counted in the jobs. "No skill" is a person who does the same work in sessions of their own, one after another, in Claude Code as it comes. 24 sessions the author typed in (17.46M of content) give its sizes: they ran with a window of 300k, so their growth is replayed, reply by reply, to the 367k at which Claude Code compacts by itself (version 2.1.334, December 2026; Anthropic can change it). Its faults are what this skill's pieces with no review met, over all the pieces. A fault that only a review finds stays in the result there: the bill does not hold it, and the row "Right in the result" does. The light and the heavy skill are guesses by the same rule.

| Number | No skill | Light skill | Heavy skill | This skill |
|---|---|---|---|---|
| What it is | Claude Code as it comes: your own sessions, one after another | Roles or commands in a prompt, a plan written once, no hook | A pipeline of roles with two reviewers on a piece, a small piece too; its plan is put to the human as here | This repository |
| Reviews per piece of work | 0 | 0.1 | 2 | 0.49 |
| Text a session carries from its start | 38k | 43k | 48k | 38k |
| Content read again | 6.7% | 18.1% | 18.1% | 18.1% |
| Plan files, share of the content | 0% | 0% | 2.4% | 2.4% |
| Tokens a reply sends | 215k | 171k | 171k | 171k |
| Size at which a session compacts | 367k | 261k | 261k | 261k |
| Compactions per 1M of content | 2.52 | 2.17 | 2.17 | 2.17 |
| Tokens done again per compaction | 0.124M | 0.124M | 0.124M | 0.006M |
| Sessions running at one time | 1 | 1 | 7.53 | 7.53 |
| Share of the tokens on Sonnet | 0% | 0% | 0% | 10.5% |
| A, in 212 agent sessions | 9.86 | 23.68 | 148.09 | 78 |
| B, in 212 agent sessions | 0 | 13.5 | 13.5 | 9 |
| C, in 212 agent sessions | 29.58 | 26.63 | 3.75 | 15 |
| D found late, in 212 agent sessions | 16 | 11 | 6 | 6 |
| How often a session errs, by its context | 1.02 | 1 | 1 | 1 |
| Messages that keep the work going, per agent session | 0.87 | 0.5 | 0.03 | 0.03 |
| Messages on the agents, per agent session | 0 | 0 | 0.02 | 0.02 |
| Messages on the direction, per agent session | 0 | 0 | 0.25 | 0.25 |
| Messages per sitting | 2 | 2 | 10.67 | 10.67 |

Why the guesses differ:

- **Reviews per piece of work:** No review; a review role used on one piece in ten; two reviewers on a piece; here a review where a mistake multiplies, 70 for 142 pieces. 62 of them go by the piece; the 8 of a plan or of the reading of you go by the step of a plan.
- **Text a session carries from its start:** The harness's own prompt, the skill's text and the task. A skill's text is sent again on a reply; 5k and 10k more are guesses. Sessions here that did not load the skill started no smaller.
- **Content read again:** What a fresh session reads that another had read, per token of the work's own content: first contexts, files, dispatches. Here 11.2% of the content are first contexts of agents and 3.4% are reads of a part another session had read. A person's own sessions are fewer and longer; the two other skills divide as this one does.
- **Plan files, share of the content:** Written and read, per token of the work's own content. No plan file; a plan written once and kept in the history; the heavy skill is given this skill's value.
- **Tokens a reply sends:** The mean context of the sessions. The replay of the author's own sessions gives "No skill"; compacted at 266k, as they were, it gives 171k, and the logs hold 183k.
- **Size at which a session compacts:** What Claude Code does by itself, against the sessions of the jobs, which ran with a window of 300k and compacted near 266k. The setup of this skill sets 280k, which compacts near 250k.
- **Compactions per 1M of content:** Here 162 times in 74.69M, the main sessions with them. In the replay 44 times in 17.46M: a session of a person goes on until it is full, and a piece cut to the limit compacts once or not at all.
- **Tokens done again per compaction:** Here 1.04M over 162 compactions. The three others compact the plain way, by the guess above.
- **Sessions running at one time:** Agents run together when their pieces wait for no other piece. It is the mean over the time when at least one ran. A person's own sessions and a command per stage run one after another; the heavy skill is given this skill's value.
- **Share of the tokens on Sonnet:** The agent types for mechanical work run on Sonnet; without them the work runs on the model of the session.
- **A, in 212 agent sessions:** Of this skill's 78, reviewers found 73 in 70 reviews; the other 5 came from the 72 pieces with none. With no review the 5 are taken over all 142 pieces, and what a reviewer would have found stays in the result. With a review on each piece the 73 are taken over all of them.
- **B, in 212 agent sessions:** One session after another meets what the one before left, so its work fits: 0. Roles and stages hand work over more often, and a handover is where work stops fitting: 1.5 times, a guess.
- **C, in 212 agent sessions:** Later work was built on a piece that no check had seen. This skill's 15, over all the pieces when none has a review; a quarter of them when each has two reviewers, a guess.
- **D found late, in 212 agent sessions:** With no direction put to the human before the work, the 10 that were caught early here are found late too: a guess. A plan shown once catches a wrong reading made before the work starts and misses one made at a later message: half of them, a guess. A reviewer checks the work against its task, and the wrong reading is in the task: reviews leave D as it is.
- **How often a session errs, by its context:** It multiplies A, C and the faults that stay in the result. Sessions that compact under 300k are given the level of the logs; the rise over it is the guess above.
- **Messages that keep the work going, per agent session:** A request and a read at the end of each session of your own (one of them takes in what 2.3 agent sessions do; a guess); a command per stage, a guess; the heavy skill as here, where the main session starts the next piece itself.
- **Messages on the agents, per agent session:** Which agents may run, on which model, and when to report: 4 of the 64 messages here. With no agents there are none.
- **Messages on the direction, per agent session:** What the human says on what to build: 53 of the 64 messages here. Without a direction check nobody asks, and the wrong reading is found late, under D.
- **Messages per sitting:** A sitting is a run of messages with less than 20 minutes between two, and a switch of context is paid per sitting, not per message: here 64 messages in 6. A session of your own runs for about 54 minutes, so you come once to read its result and ask for the next: 2, a guess.
<!-- /calculate -->

## What the order of the four rests on

Change a value and run it again: `--set` changes one value of one setup, and `node calculate.mjs --help` lists the names.

- **Against no skill, the bill:** the guess that, with nothing put to you before the work, each of the 16 wrong readings of you is found late. With 11 in place of 16 the two bills are about level at 40 USD an hour; with fewer, no skill is the lower one, for a result that is right to 58% in place of 79%:

  ```
  node calculate.mjs --pay 40 --set noskill.D=11
  ```

- **Against no skill, the USD of the tokens alone:** no skill is the cheaper one, also with all 16 late. What this skill saves on the bill is your time. For its tokens you get the result sooner, and more of it is right.
- **Against a light skill:** its column is guesses. Under 33 USD an hour its bill is the lower one, for a result that is right to 63% in place of 79%.
- **Against a heavy skill:** what two reviewers on a piece cost. It has the fewest faults that later work was built on, and it runs three times the tokens.
- **Your pay:** under 22 USD an hour no skill has the lower bill, since what this skill saves is mostly your time. `node calculate.mjs --by pay` prints the bill from 30 to 100 USD an hour.

## Why you are not asked about a detail

Twelve agents were drawn at random (a fixed seed) from the 142 that did a piece of the three jobs, and three readers went through their logs. The twelve settled 94 details by themselves, and 31 of them, a third, were changed later because they were wrong. That sounds like a case for asking. But a wrong detail is mended inside its piece, and at 40 USD an hour the risk of it costs less than an answer of yours. So the session guesses, and a check finds it. Under 24 USD an hour a detail is worth an answer when you are there anyway, and from 7 USD on it is not worth an interruption. A wrong direction is built on by the sessions that follow, so that one goes to you.

The readers counted what a log shows: a detail settled inside a script, and named nowhere, is in no count.

## What is not in it

- A fault that no check finds, and that ships, has no cost in the bill. It is in "Right in the result", and what it costs you later depends on the work.
- The values come from three jobs of one person on one harness: texts, models and scripts for this repository, reviewed hard. A job of yours has its own rates.
- The price of a token is the list price. On a subscription plan what runs out is the plan's limit.
- A cache that ran out during a pause: the history is then stored again at the price of new text. The prices per model hold the pauses of the three jobs, and the plain job is given the same.
- The hours the agents run are printed and are not priced.
- Four parts of the designs have no figure. Design 5 lets you align once, in the plan, and the next session or one after a compaction goes on from the file without asking you again; the logs hold no job without it, so the table has your time in keeping the plan and not the time it saves you. Design 3 keeps a shortened copy of your rules out of the summary; the logs hold no count of the faults such a copy makes, so its accuracy stands as the same. Design 2 also gives a session the context and warnings it needs when it needs them, and no log says what it would have done without. The Haiku check of design 4 is newer than the logs, so its figures hold no stop of it.
