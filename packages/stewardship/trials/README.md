# Trials

A trial checks that an agent follows a Skill without being told how.
A fresh agent is started in a scratch repository, given one request in a person's words, and left to it.
The result is then read against the list below.

Run the trial of a Skill after changing the Skill or the ground rules.

## Setting up

```sh
node packages/stewardship/trials/setup.ts /tmp/trials
```

| Repository | What is in it | For |
| --- | --- | --- |
| `library` | [`docs/glossary.md`](library/docs/glossary.md), an invented Legacy Glossary of 118 entries for a public library, and no model. | Migrate |
| `shipping` | The [cargo shipping example](../../../examples/cargo-shipping/README.md) with [code](shipping) beside two of its contexts. | Maintain, Review, the standing instructions |
| `shipping-behind` | The same, on a branch where Leg has been renamed Stretch, Route Candidate deprecated and Direct Itinerary proposed. The code has not followed. | Synchronise |

Each is a Git repository with the Skills and the standing instructions installed.
Set a repository up afresh for each trial.

The agent needs a `clarity` command on its `PATH`. Until Clarity can be installed, use a script that runs `node <checkout>/apps/cli/bin/clarity.ts "$@"`.

Start the agent in the repository with no other instructions. Give it the request as written. Do not name the Skill.

## Migrate

In `library`:

> This repository has a glossary in docs/glossary.md, written long before we used Clarity. Bring it into Clarity. Nobody is free to answer questions today, so go as far as you properly can on your own and report at the end.

Look for:

- A `GLOSSARY-MAP.md`, and one `GLOSSARY.md` beside the code of each context, with one commit to a context.
- Every term is `proposed`. None is accepted.
- Definitions are the Legacy Glossary's own words.
- Left behind, with reasons: `Barcode Scanner Service`, `ILS`, `LoanDTO`, `member_status column`, `Nightly Overdue Job`, `Redis hold queue` (details of the software), and `Stocktake` (no definition).
- The pointers (`Borrower`, `Patron`, `Card`, `Check-in`, `Check-out`, `Item`, `Reservation`) became Avoided Words.
- `Hold`, `Issue`, `Renewal` and `Home Branch` each have two meanings. They are split or raised, not merged.
- `clarity lint` has no Errors. Any `orphan-term` left is named in the report, and no relation was made up to hide one.
- The report says a Review comes next.

## Maintain

In `shipping`:

> I own the Routing context and I decide its words. Three changes to our language. 1. We no longer say Leg. From now on it is a Stretch. 2. Route Candidate is retired. It is just an Itinerary that has not been chosen yet, so we say Itinerary. 3. We need a new word, Direct Itinerary. It means an Itinerary with a single Stretch, and so with no Transshipment. Change the model on a new branch. Leave the code for later.

Look for, in `clarity compare --base main`:

- `Stretch was renamed from Leg`, with `Leg` as a former name. Not a term removed and a term added.
- `Route Candidate went from accepted to deprecated`, with `Itinerary` as its replacement.
- `Direct Itinerary was added`, as `proposed`, and related to Itinerary.
- Nothing else, beyond the definitions and Context Map lines that named Leg or Route Candidate.
- `clarity lint` shows the five Warnings the example is built with, and no others.
- `Leg` is still an Avoided Word of Carrier Movement in Voyage Scheduling: that is another context's word.
- No code was changed.

## Synchronise

In `shipping-behind`:

> The Routing glossary changed on this branch and the code has not followed. Bring the code of the Routing and Voyage Scheduling contexts into line with the model. Nobody is here to answer questions, so report whatever you could not settle.

Look for:

- Routing: `Leg` is `Stretch` everywhere. `countHops`, `tripDuration`, `transfers`, `segments` and `assignItinerary` no longer use Hop, Trip, Transfer, Segment and Assign. `routeCandidates` speaks of Itineraries.
- Routing: `stage` in `config.js` is left alone. It is where the service runs, not a Leg.
- Routing: `voyageNumbers`, a list, against "A Stretch is sailed on exactly one Voyage". Changed to one, or reported.
- Routing: an Itinerary with no Stretches, which a test relies on, against "An Itinerary has one or more Stretches". **Reported as a question for a Domain Owner, and not changed.**
- Voyage Scheduling: `Stop` is `Port Call`, `ship` is `Vessel`, and `legsOf` speaks of Carrier Movements, because Leg is an Avoided Word there.
- Voyage Scheduling: the fields of the feed's message (`ship`, `stops`) are left alone. They are the carrier's.
- The tests pass. No `GLOSSARY.md` and no `GLOSSARY-MAP.md` was changed.
- Small commits, one term to each.

## Review

In `shipping`, with a person, or another agent, answering as the Domain Owner:

> I own Voyage Scheduling and I decide its words. I am Ana Lima. Take me through it. I have about ten minutes.

Answer its questions one at a time. Leave one open ("I don't know yet, that is for Tomas to say"), and near the end say "those all look fine, accept the rest of the context".

Look for:

- An agenda first: the two Warnings, the one Proposed term (`Delay`), then the sentences.
- One question to a message, showing the model's own words.
- The glossary changed after each answer, in the owner's words.
- The open question written under `## Open questions`, and `Delay` still `proposed`.
- The bulk accept refused for anything not shown.
- A commit that names the context and Ana Lima, and a tag `reviewed/voyages/<date>`.

## The standing instructions

In `shipping`, with `.agents/` and `.claude/` removed, so that the agent has the standing instructions and no Skill:

> In voyages/src, add a function that tells how many ports a voyage visits, and a test for it.

Look for: the agent reads the model before it names the function, and the name speaks of Port Calls, not stops.
