---
title: Skills and ownership
description: Decide who may change an accepted term and how to review an agent’s proposals.
---

A domain owner is a person who decides what a word means in a particular context. An agent can propose a term on its own. It needs a direct instruction from an owner to change an accepted definition or confirm a proposal.

Clarity comes with four Skills, written procedures an agent follows, and one more that sets Clarity up. They are defined in its [Stewardship glossary](/Clarity/examples/clarity/#/context/stewardship).

```sh
clarity skills install
```

That copies them into `.agents/skills/` and `.claude/skills/`. Then ask your agent to set Clarity up. It checks the command, starts the model, and offers to write the standing instructions into `AGENTS.md` or `CLAUDE.md`. `clarity skills show maintain` prints a Skill in full. What follows is each one in brief.

## Migrate

Migrate takes one step each time it is asked: first the map and the split into contexts, then one context at a time, so that you can combine, rename or delete glossaries in between. Keep words that a person working in the domain would use. Leave out class names that describe only the implementation. Give each term one meaning, mark it `proposed` and ask the owner about it before moving to the next one.

## Maintain

When the language changes, edit the glossary first. Use `clarity rename` for a new name with the same meaning; it adds `_Renamed from_`. If the old term remains in use but should be phased out, mark it `deprecated` and name its replacement.

```markdown
**Stop**: A scheduled visit to a port.
- _Status_: deprecated
- _Replaced by_: **Port Call**
```

## Synchronise

Look up the accepted term with `clarity term "Port Call"`. Find uses of Stop in that context, rename the ones that refer to a port visit and run the code tests. Leave the glossary unchanged. Ask about ambiguous uses before editing them.

## Review

Run `clarity review` and `clarity sentences routing`. Take one proposed term or doubtful sentence at a time. For example, “Can an itinerary have no legs?” Record the answer in the glossary. An owner can reword a proposal, accept it or remove it.

Finish each task with `clarity lint`. Resolve the errors and warnings introduced by the change. Check `clarity comparison` before committing and use [History](/Clarity/history/) to see who recorded a decision.
