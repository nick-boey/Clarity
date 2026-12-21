# A model in several repositories

**Status: a proposal. Nothing here is built.**
The terms it uses that are new (Model Part, Neighbouring Context, Assemble) are in [Authoring's glossary](../packages/authoring/GLOSSARY.md) as `proposed`.

The Repository term already says a Domain Model is meant to be able to span several Repositories, each holding the Glossaries of the Bounded Contexts whose code it holds.
This document says how that could work, and what would be built first.
It answers four questions:

1. Where does the Glossary Map live?
2. How does a Term in one Repository refer to a Term in another?
3. What is History for a model whose parts change in different Repositories?
4. How does a Check run where only some contexts are held?

## How it works today

- A model is the `GLOSSARY-MAP.md` in one directory and the `GLOSSARY.md` files it lists. Every path in the map is below the map's directory.
- A directory below the map that has a map of its own is another model, and is left alone.
- A term relationship that crosses a boundary names the other context in brackets: `- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)`. The name is resolved against the contexts the map lists. A name the map does not list is an Error (`unknown-context`).
- A Glossary declares each Term it uses from another context under `## From other contexts`, by name, under the name of that context. A name is looked for among the context's own Terms and those it declares.
- The Rules test the whole model at once: a term relationship that points at nothing, a mention of a Deprecated Term, two contexts the Context Map does not relate.
- History follows one Mainline in one Repository and reads the model's files from its Commits.
- A Context Scope is the directory a Glossary sits in, and everything below it.

So today a model cannot name a context it does not hold, and nothing reads more than one Repository.

## What is being decided

A team splits its code across Repositories.
The Glossary of a context should stay beside that context's code, because that is the point of the format.
The contexts still form one Domain Model: they share a Context Map, and Terms in one point at Terms in another.

Three things should hold whatever is chosen:

- **A Repository reads on its own.** `clarity lint` works in one checkout, with no network and no credentials. This is what runs in an editor, in a commit hook and in most build pipelines.
- **The files stay the source of truth.** Nothing is stored anywhere but in Glossaries and Glossary Maps.
- **Nothing changes for a model in one Repository.**

## 1. Where the map lives

### Options

**A. One Repository holds the map.**
One `GLOSSARY-MAP.md` lists every context. For a context held elsewhere it gives a Repository and a path in place of a local path.
The other Repositories hold only Glossaries.

- For: the whole Context Map is in one file. One place to review a change to it.
- Against: a Repository that holds only Glossaries cannot be read on its own. It has no map, so today it is `map-missing`, and it cannot resolve a context name in brackets. Every lint needs the map Repository to hand. One Repository becomes special, and a change that touches a context and the map is two changes in two places that cannot be made together.

**B. Each Repository holds a part, with a map of its own.**
Each Repository has a `GLOSSARY-MAP.md` that lists the contexts it holds, names the contexts it refers to that are held elsewhere, and holds the Context Relationships its own contexts take part in.
The whole model is the parts read together.

- For: every Repository reads on its own, with today's tooling and one new map section. No Repository is special. A change to a context and to its relationships is one Commit.
- Against: no single file shows the whole Context Map. A relationship between contexts in two Repositories can be written in both maps, and the two can disagree. Seeing the whole needs every part to hand.

**C. A Repository of its own for the model.**
The map and every Glossary move to one Repository, away from the code.

- For: nothing to build. It is a model in one Repository.
- Against: the Glossary is no longer beside the code, a Context Scope has no code in it, and a change to the code and to its language can no longer be one Commit. It gives up what the format is for.

### Recommendation: B

Each Repository holds a **Model Part**: the Glossaries of the contexts whose code it holds, and one Glossary Map.
A context held in another Repository is a **Neighbouring Context**: the map names it and says which Repository holds it.
To **Assemble** is to read several Model Parts into one Clarity Domain Model.

The reason is the first of the three things above.
Most of the time a person or an agent works in one checkout, and the model must read there.
B also costs least to reverse: a single map for the whole model can be printed from assembled parts at any time, while going from A to B means writing maps that do not exist.

What it costs: a Rule for the assembled model that reports two parts that disagree (see below), and a command that needs the other parts to hand to show the whole.

### What the format would need

One new section in the map, and nothing new in a glossary.

```markdown
---
glossary-format: 4
---

# Shipping

## Contexts

- [Routing](routing/GLOSSARY.md) `routing` (core)

## Held elsewhere

- **Voyage Scheduling** `voyages` (supporting) — `https://example.org/shipping/voyages`

## Relationships

- **Routing -> Voyage Scheduling**: Voyages and their schedules.
```

- An item under `## Held elsewhere` is a name in bold, an id in backticks, optionally a role, and after the dash the Repository that holds the context, in backticks. It is written like an external system, because that is how it is used: as an end of a relationship, as a name in brackets and as a heading under `## From other contexts`.
- The location names a Repository, not a file. That Repository's own map says where the Glossary is, so a Glossary can move within its Repository without any neighbour changing.
- A Neighbouring Context differs from an External System. An External System is outside the model, and has only the words the model takes from it. A Neighbouring Context is a context of the model, with all its Terms, kept somewhere else.
- The parts of one model give the same name in the `#` title of their maps. That, and naming each other, is what makes them parts of one model.
- A context id is unique across the whole model, as it is today within one map.
- An older Clarity would report the new section as `unknown-map-section`, so this is a new format version: 4, since version 2 added `## To review` and version 3 turned the relationships round and added `## From other contexts`. Version 3 files read unchanged.

### Where a relationship is written

A Context Relationship is written in the map of every part that holds one of its ends.
One between two contexts in different Repositories is therefore written twice.

When the parts are assembled, the two must agree on the ends and on which end needs which.
Where they disagree, or where only one side states it, a Rule reports a Warning against both maps.
The descriptions may differ: each side may say what crosses the boundary in its own words.

The alternative is to write it once, in the map of the end that needs the other.
That is less to keep in step, but the Repository of the needed end then does not say who needs it, and its own Rules would report `unrelated-mention` for a Term that mentions one of the other end's.
Writing it twice keeps each part readable alone.

## 2. How a Term refers to a Term elsewhere

### The line does not change

```markdown
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
```

The name in brackets is resolved against the map, as now.
The map now knows two sorts of context: one it holds, and one held elsewhere.
The Term is declared under `## From other contexts`, under the name of the Neighbouring Context, as an Outside Term of any other context is.
A bold Mention in a Definition works the same way.

A Glossary never names a Repository. Only the map does.
So moving a context to another Repository changes one line in each neighbour's map and no Glossary.

### What is checked when the other Repository is not to hand

**Options**

- **Check nothing across the boundary.** A term relationship into a Neighbouring Context is taken as written.
- **Fetch the neighbour when linting.** Always complete, but lint then needs a network and credentials, and gives different answers on different days for the same Commit.
- **Keep a copy.** A committed file lists the neighbour's Term names and their Status as of some Commit, and a command refreshes it. Lint is complete and repeatable, at the price of a file that goes stale and a second place the words are written down.
- **Check when the neighbour is to hand.** The neighbour's checkout is named on the command line. Without it, lint checks what it can and says what it did not.

**Recommendation: check when to hand, and say what was not checked.**

On its own, a Model Part is checked as follows.

| What | On its own | Assembled |
| --- | --- | --- |
| A name in brackets that the map lists nowhere | Error, as now | Error |
| An Outside Term declared from a Neighbouring Context, and each term relationship and Mention that uses it | Not checked. One Note for each Neighbouring Context says how many term relationships and Mentions point into it. | `dangling-outside-term`, `uses-deprecated` as now |
| A bold word that is neither a Term here nor a declared Outside Term | `undefined-mention`, as now | `undefined-mention` or `undeclared-outside-term`, as now |
| `unrelated-mention` | Applied, from this part's own map | Applied |
| `orphan-term` | A Term is not an orphan here if this part mentions it. A Term only a neighbour uses is reported. | Applied to the whole |
| Two maps that disagree | Cannot be seen | Warning |

`clarity lint --with ../voyages` assembles this part with the one in that directory, and with any others named, and applies every Rule to the whole.
A build pipeline that wants the whole model checked checks out the neighbours and passes them.

The Note matters. Without it a clean lint on one part would look like a clean model.

A kept copy can be added later without changing anything above. It should wait until a team asks for it, because it is a second copy of words that the format says are kept in one place.
The Outside Terms a Glossary declares already give the names it takes from a neighbour, and what it says of each. They do not give the neighbour's Definitions or the Status of its Terms.

## 3. History

The Mainline term already says a Domain Model kept in more than one Repository would have a Mainline in each.
There is no order between the Commits of two Repositories except their times, and times are whatever the author's machine said.

### Options

- **A History for each part.** Each Repository's History is what it is today: its Mainline, its Revisions, its Model Changes, its History Store.
- **One History, merged by time.** The Commits of every Mainline are put in one line by their time. A Revision of the whole at any moment is each part at its newest Commit up to then.
- **A Repository that pins the others.** One Repository records which Commit of each part belongs together, and its Mainline is the model's. This is exact, and it is a release process most teams do not have.

### Recommendation: a History for each part, and a merged reading later as a View only

- **History is of a Model Part.** `clarity history` in a Repository tells that Repository's part, exactly as now. A Revision is the part at one Commit. Nothing about the History Store changes.
- **A Revision Comparison is within one Repository.** Its two sides are Commits of the same Repository, or a Commit and the Working Copy. Reviewing a branch stays what it is.
- **A Lineage stays within one Repository at first.** A Term moved to a context in another Repository is a Term Removed in one History and a Term Added in the other. The `_Renamed from_` line already takes a context in brackets, so `- _Renamed from_: Sailing (Voyage Scheduling)` can name a Neighbouring Context. That is enough for a later, merged reading to join the two Lineages.
- **A term relationship into a Neighbouring Context** is the same one for as long as it names the same Term and context. A rename made by the neighbour does not show in this part's History until this part's own line is changed to match.

A merged reading can come later: `clarity history --with ../voyages` puts the Revisions of several parts in one list by time, each marked with its Repository.
It would be a View, worked out when asked and never stored, and it would say that the order between Repositories is by time and is not exact.
It should not be built until the per-part History has been used on a real split model.

What this costs: nobody can ask "what did the whole model look like on the first of March" and get an exact answer. The honest answer is one Revision for each part.

## 4. Checks

A Check holds code to the words of a context, and a Context Scope says which code: the directory a Glossary sits in and everything below.
A Glossary sits in the Repository that holds its context's code.
So a Context Scope is always in the Repository where its Glossary is, and never reaches into another.

### Recommendation

- **A Check runs on a Model Part.** It works on the Context Scopes of the contexts held in the Repository it runs in, with the Avoided Words and Deprecated Terms of those contexts. It needs nothing from a neighbour.
- **A Neighbouring Context has no Context Scope here.** Its words are not enforced on this Repository's code.
- **Code outside every Context Scope is not checked**, as now.

The alternative is to hold code here to a neighbour's words wherever it speaks them, such as where it translates them into its own.
That needs the neighbour to hand, and a way to say which code speaks which language beyond "the directory the Glossary is in".
It is a second kind of Context Scope and should be its own decision.

One case to note: a Deprecated Term in a Neighbouring Context that this part still points at.
That is a matter for the Rules, not for a Check, and is found when the parts are assembled.

## What stays the same

- A model in one Repository. It has no `## Held elsewhere` section and reads as version 3.
- The Glossary. No new key and no new syntax. A Neighbouring Context is a heading under `## From other contexts` like any other.
- The Clarity Domain Model. An assembled model is an ordinary one. A Model Part read on its own is an ordinary one too, with a context that has no Terms for each Neighbouring Context and a mark on it that says so.
- The Translator contract. `read(files)` already takes any set of files, so assembling is reading the files of several directories.
- History, the History Store and Revision Comparison, within a Repository.

## Definitions that would change on acceptance

None is changed by this proposal. If it is accepted, these accepted definitions would need a small change:

- **Repository**: "For now a Domain Model is kept whole in one Repository" would go.
- **Glossary Format**: it "has exactly one Glossary Map". That would become one for each Model Part.
- **Glossary Map**: it would also name the Neighbouring Contexts.
- **History**, **Revision** and **Working Copy**: each would be said of a Model Part where the model is in several Repositories.
- **External System**: a sentence to tell it from a Neighbouring Context.

## The smallest first step

1. Read `## Held elsewhere` in the map. A context named there can be an end of a relationship and can be named in brackets after a target.
2. Do not report Outside Terms declared from a Neighbouring Context, or the term relationships and Mentions that use them. Report one Note for each Neighbouring Context with the count.
3. Draw a Neighbouring Context in the context map diagram, marked as held elsewhere.

That is a change to the Translator's Parser, to `normalise` and to two Rules.
It lets a split model lint in each Repository, which is what blocks adoption.
`--with`, the Rule for maps that disagree, and the merged History are each a later step that can be judged on its own.

## Open questions for the owner

1. **Is a relationship written on both sides?** This proposal says yes, with a Warning when they disagree. Writing it once, at the end that needs the other, is the alternative.
2. **What names a Repository?** A URL is proposed. A short name that each machine maps to a checkout would also work, and would not tie the files to a host.
3. **Is "Neighbouring Context" the right word?** It was chosen over "Remote Context" and "Foreign Context", which say something about distance or ownership that is not meant.
4. **Should a kept copy of a neighbour's Term names exist at all?** It makes a lone lint complete. It also writes the words down twice.
5. **May two parts each hold a map and also sit in one Repository?** Today a directory with a map of its own is another model. Under this proposal two such directories could name each other as neighbours, which would give a large single Repository the same split. It seems to follow for free, and should be confirmed.
6. **Who owns a Context Relationship between two Repositories?** A Domain Owner owns a Bounded Context. A relationship has two ends, and may have two sets of owners.
