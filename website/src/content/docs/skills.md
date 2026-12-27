---
title: Working with an agent
description: Install the Skills, ask your agent for each job and decide who may change an accepted term.
---

Clarity comes with seven Skills. A Skill is a written procedure that a coding agent follows to do one job on the model. You ask in your own words, and the agent picks the Skill that fits.

## Install the Skills

```sh
clarity skills install
```

That copies them into `.agents/skills/` and `.claude/skills/`. Commit them. Then ask your agent to set Clarity up. It checks the command, starts the model, and offers to write standing instructions into `AGENTS.md` or `CLAUDE.md`, so every later session knows the model is there. [Install](/Clarity/install/#set-up-your-agent) has the steps for each agent.

## What to ask for

| You say | The Skill | What changes |
| --- | --- | --- |
| “Set Clarity up in this repository.” | Set up | The standing instructions, and an empty model if there is none. |
| “Migrate our glossary into Clarity.” | Migrate | The model's files. Every term comes in unreviewed, every context under review. |
| “We call a Stop a Port Call now.” | Maintain | The model first. The code follows. |
| “Bring the code into line with the glossary.” | Synchronise | The code, never the model. |
| “Take me through the Routing context.” | Review | The model, on the owner’s word. |
| “Which modules are built for which context?” | Modularise | `MODULE-MAP.md`. |
| “Draw the architecture.” “Draw what happens when a clerk books cargo.” | Draw | The architecture model and `ARCHITECTURE.md`. |

Where your agent has short commands, each Skill has one, such as `/clarity-review` in Claude Code. `clarity skills show maintain` prints a Skill in full.

## Who decides

A domain owner is a person who decides what a word means in a particular context. An agent can propose a term on its own. It needs a direct instruction from an owner to change an accepted definition or confirm a proposal.

So a term your agent adds arrives marked `proposed`, and stays that way until an owner confirms it. Run `clarity review` to see what’s waiting for you. These roles are defined in Clarity’s own [Stewardship glossary](/Clarity/examples/clarity/#/explore?context=stewardship).

What follows is each Skill in brief.

## Migrate

Migrate brings every existing glossary into the Glossary Format in one pass, so that Clarity can read and check it. It decides nothing about what the words mean: it keeps the owners' definitions, groups, order and split into contexts, marks every term `unreviewed`, and lists every context under `## To review` in the map. While a context is there, its [Design Warnings](/Clarity/findings/#under-review), such as orphan terms and breaks in the reading order, are held back, and `clarity lint` gives one note for the context instead.

The design work is the Review's. An owner goes through one context at a time: each unreviewed term is accepted, reworded or taken out, and each held-back warning settled. When none of either is left, `clarity lint` says so, and the context's line moves to `## Contexts`.

## Maintain

When the language changes, edit the glossary first. Use `clarity rename` for a new name with the same meaning; it adds `_Renamed from_`. If the old term remains in use but should be phased out, mark it `deprecated` and name its replacement. When a term comes to use a term of another context, run `clarity declare` so that the glossary lists it under `## From other contexts`.

```markdown
**Stop**: A scheduled visit to a port.
- _Status_: deprecated
- _Replaced by_: **Port Call**
```

## Synchronise

Look up the accepted term with `clarity term "Port Call"`. Find uses of Stop in that context, rename the ones that refer to a port visit and run the code tests. Leave the glossary unchanged. Ask about ambiguous uses before editing them.

## Review

Run `clarity review routing` and `clarity sentences routing`. Take one unreviewed or proposed term, held-back warning or doubtful sentence at a time. Read the terms the context takes from outside, and [what crosses each boundary](/Clarity/boundaries/), with `clarity terms routing` and `clarity crossing routing voyages`. For example, “Can an itinerary have no legs?” Record the answer in the glossary. An owner can reword a proposal, accept it or remove it.

## Modularise

Modularise writes `MODULE-MAP.md`, which says which modules your code is split into and which contexts each is built for. It follows the contexts and never changes them. Where the code and the domain disagree, such as one module that speaks for two contexts, it reports that and asks.

## Draw

Draw describes your software in [LikeC4](https://likec4.dev) and chooses the diagrams worth having: who uses the system, what runs, what it is made of, what happens in a few important flows, and where it is deployed. It draws only what it can point at in the repository. Each part names its module, so Clarity can light up everything built for the context you choose. The reasons go in `ARCHITECTURE.md`. Ask again when the software changes.

LikeC4 needs to be installed in your repository. The agent adds it if it is missing, and tells you.

Finish each task with `clarity lint`. Resolve the errors and warnings introduced by the change. Check `clarity comparison` before committing and use [History](/Clarity/history/) to see who recorded a decision.
