---
title: Skills and ownership
description: Decide who may change an accepted term and how to review an agent’s proposals.
---

A domain owner is a person who decides what a word means in a particular context. An agent can propose a term on its own. It needs a direct instruction from an owner to change an accepted definition or confirm a proposal.

Clarity describes four procedures in its [Stewardship glossary](/Clarity/examples/clarity/#/context/stewardship). This version has no bundled skill files. Use these procedures as instructions for an agent or follow them yourself.

## Migrate

Work through one legacy glossary at a time. Keep words that a person working in the domain would use. Leave out class names that describe only the implementation. Give each term one meaning, mark it `proposed` and ask the owner about it before moving to the next one.

## Maintain

When the language changes, edit the glossary first. Use `_Renamed from_` for a new name with the same meaning. If the old term remains in use but should be phased out, mark it `deprecated` and name its replacement.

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
