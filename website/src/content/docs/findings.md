---
title: Findings
description: Look up a lint code, see what caused it and fix the glossary or map.
---

Run `clarity lint` and follow the link beside a finding. Start with errors in the map. A missing glossary can cause several errors in files that refer to it.

Errors make `lint` exit with status 1. Warnings flag decisions to check with the domain owner. Notes call attention to proposals and shared names that may be intentional. Use `clarity lint --json` to get the severity, file and line for each finding.

## Files and map

### map-missing

Clarity found no `GLOSSARY-MAP.md` in the model root. If you ran it inside `routing/`, move up to the directory with the map or pass `--model ..`. For a new model, run `clarity init` or [write the map](/Clarity/first-model/#start-a-model).

### glossary-missing

A map link points to a missing file, for example `route/GLOSSARY.md` after a move to `routing/`. Correct the path in the map or restore the file.

### glossary-unlisted

Clarity found a file such as `billing/GLOSSARY.md` outside the map. List it under `## Contexts`. If it’s a test fixture, list its directory under `## Left out` instead.

### duplicate-context

Two map entries use the same ID, for example `routing`. Give each context its own ID. Without a map, two directories named `routing` can cause the same conflict. Create a map with distinct IDs.

### unknown-format-version

The map declares a version this CLI cannot read, such as `glossary-format: 99`. Use a compatible CLI or convert the files to the [supported format](/Clarity/spec/glossary-format/) before declaring a version it reads.

### old-format-version

The model is written in format version 1 or 2, which this CLI still reads. Version 3 writes a relationship from the context that needs to the one that is needed, with no pattern, and has each glossary declare the terms it takes from other contexts. Run `clarity upgrade` to rewrite the files, and read the result before you commit it.

### unknown-check

The map's front matter asks for a Check that does not exist, such as `checks: avoided-word`. Correct the name; the message lists the Checks there are. `clarity check` reports this, not `clarity lint`.

### format-version-misplaced

The version appears below the map title or inside a glossary. Put `glossary-format: 3` between two lines of `---` at the very top of the map and remove the other declaration.

### unknown-map-section

A heading such as `## Context` has a list Clarity cannot place. Use `## Contexts`, `## To review`, `## External systems`, `## Relationships` or `## Left out`. `## To review` is read from version 2: a map that states `glossary-format: 1` is told to state version 2, which keeps the way version 1 writes its relationships.

### title-mismatch

The map names a context Routing but its glossary starts with `# Routes` or has no title. Make the heading and the map label match. Clarity uses the map label.

### summary-mismatch

The map says “Planning voyages” while the glossary says “Planning routes”. Agree on one summary. Keep it in the glossary and remove the optional summary from the map.

### unknown-context

The map, a relationship, a former name or a heading under `## From other contexts` points to an unknown context. Change `**Voyage** (Schedules)` to `**Voyage** (Voyage Scheduling)` if that’s its name in the map. Add a missing context or external system before referring to it.

A Translator can also report this error when a context’s `parent` names a missing context or an external system. Use the ID of a bounded context in the same model.

### context-parent-mismatch

The [Glossary Map](/Clarity/format/#nest-a-bounded-context) indents a context beneath one parent while the nearest enclosing glossary belongs to another. Clarity uses the parent in the map. Check the child’s indentation and link. Remove the indentation to use the folder hierarchy, or keep the explicit parent if the difference is intentional.

A glossary in a separate folder with no enclosing context causes no warning. During Review, `clarity review <context>` lists this Design Warning for the child.

### context-cycle

A context would contain itself. For example, the map puts B inside A while A’s glossary is in a subdirectory of B’s folder. Clarity drops the inferred link that closes the loop. Check the indentation and paths, then run `clarity contexts`. For another Translator, follow the `parent` IDs and correct the link that closes the loop.

### pattern-written

A relationship in the map has a pattern in brackets, as in `- **Booking → Routing** (customer-supplier): Cargo.`, or the front matter has `allow-patterns`. Format version 3 writes no pattern. Take the brackets out and write the relationship from the context that needs to the one that is needed: `- **Routing -> Booking**: Cargo.` That is the other way round from versions 1 and 2, so check each line. `clarity upgrade` rewrites a whole version 1 or version 2 map.

### unrecognised-pattern

A relationship in a version 1 or version 2 map names a word that is no pattern, such as `(translation)`. It is what the owners said, so say it in the relationship's note before `clarity upgrade` takes the brackets away. Then ask a domain owner which of the two contexts needs the other.

## Terms and annotations

### syntax

A line doesn’t fit its section. For example, `- Routing` under Contexts lacks a path and ID. Replace it with a complete [context entry](/Clarity/format/#choose-a-boundary). If the message flags prose after annotations, move it into the definition.

### no-language-section

The glossary contains `## Terms` instead of `## Language`. Use the required heading above the term groups so Clarity can read them.

### ungrouped-term

A term sits directly under `## Language` in a glossary that uses Groups. Place it under the appropriate Group heading.

### duplicate-term

Two entries define **Leg** in Routing, possibly with different capitalisation. Combine them or choose distinct names if they describe different things.

### missing-definition

An entry such as `**Leg**:` has no explanation. Add a definition after the colon, for example “One stretch of a journey on a single voyage.”

### invalid-value

A value falls outside the allowed set. For example, change `- _Status_: draft` to `- _Status_: proposed`. Check [the allowed keys and values](/Clarity/spec/glossary-format/) for other values.

### annotation-layout

A line such as `_Avoid_: Hop` is plain text. Make it a list item by writing `- _Avoid_: Hop` immediately below the definition.

### unknown-annotation

A key is a slip in a reserved key. Change `- _Staus_: proposed` to `- _Status_: proposed`, and `- _is a kind of_: **Copy**` to `- _Is a_: **Copy**`. A word such as `extends` is a verb when the line reads as a term relationship: write the target in bold, as in `- _extends_: exactly one **Loan**`, and it is not reported. Another spelling of a reserved key, such as `is-a` or `state-of`, is reported even with a target in bold.

### duplicate-annotation

A term has two status, kind or replacement lines, or repeats the same term relationship. If it has both proposed and accepted status, ask the owner which applies and keep one line.

### avoid-collides

Leg lists Hop under `_Avoid_`, but Hop is also a term in Routing. Remove Hop from the avoid list if it has a distinct meaning. Otherwise merge the definitions and update references.

### narrative-break

A glossary is written in Narrative Order, so that it explains its context to a person who reads from top to bottom. Dwell Time is written before In Port, the only term of Tracking its definition leans on, and the term after Dwell Time does not use it. Move Dwell Time after In Port, or straight before a term that uses it. The same is reported for a group that is written before every group its terms are tied to. Narrative Order is a judgement, so this is the one break in it that can be seen: a term the context is about may well come before the terms it is made of.

### orphan-term

No term relationship connects a term and no other definition mentions it. If Leg stands alone, add `- _has_: one or more **Leg**` to Itinerary when that is true. Check whether an unused term still belongs in the glossary.

### proposed-term

A term has `- _Status_: proposed`. Ask the owner to confirm, revise or remove it. Leave it proposed while the decision is open.

### open-question

A glossary has a question under `## Open questions`. Ask a Domain Owner of the context it names. When it is answered, write the answer into the model and take the question out.

### untitled-question

An open question has nothing before its first colon, or no colon. Give it a brief title, for example `- Change of ship: whether it starts a new **Leg**.` History follows a question by its title, so without one any rewording looks like a new question.

### duplicate-question

Two open questions in one glossary have the same title. Give each its own so History can tell them apart.

### unreviewed-term

A term has `- _Status_: unreviewed`, and its context is listed under `## Contexts` rather than `## To review`. Migrate brings terms in Unreviewed, and Review takes each out of that state. If the context's review has not finished, move its line back under `## To review`. Otherwise go through the term with the owner: accept it, reword it, deprecate it or take it out.

### shared-name

Two contexts define the same name, such as Customer in Booking and Billing. Compare the definitions. Keep both if the difference is deliberate and qualify references that cross the boundary.

## Term relationships and mentions

### target-not-bold

A term relationship names its target as plain text. Change `- _has_: one or more Leg` to `- _has_: one or more **Leg**`.

### malformed-relation

A line contains extra prose or multiple targets, such as `- _has_: **Leg** and **Stop**`. Give each target its own line. Put the verb in the key and only a quantity before the target.

### dangling-relation

A term relationship or replacement points to a term that doesn’t exist. If the glossary defines Leg, change `**Legs**` to `**Leg**`. Check for a recent rename before adding a definition.

### ambiguous-target

Multiple contexts define a target such as Customer, and the current context cannot resolve it. Specify which one you mean, for example `**Customer** (Billing)`.

### undefined-mention

A definition mentions `**TEU**` but no glossary defines it. Define the term or remove the bold markup if it is ordinary text. An open question that mentions a term you have since taken out is reported too: if the question is settled, take it out as well.

### unqualified-target

Only one other context defines the target, but the line omits its name. In Routing, write `**Voyage** (Voyage Scheduling)` so readers can see the boundary.

### redundant-qualifier

A relationship in Routing says `**Leg** (Routing)` although Leg is local. Remove the parentheses and context name.

### unrelated-mention

Billing refers to a Handling term with no relationship between the contexts. Write the relationship in the map, with a note of what crosses the boundary, or remove the incorrect reference.

### relationship-points-downstream

The map says Routing needs Booking, and Cargo in Booking is assigned an Itinerary in Routing. A context that is needed should not need the words of the one that needs it. State the relationship from Itinerary in Routing. If each context does need the other, write the map's line with `<->`.

### undeclared-outside-term

A term of Routing relates to Voyage in Voyage Scheduling, or its definition mentions `**Voyage**`, and Routing does not declare Voyage under `## From other contexts`. A mention of a name that is not declared points at nothing. Add `- **Voyage**` under `### Voyage Scheduling` in that section, or run `clarity declare` to write every missing line.

### unused-outside-term

A glossary declares `- **Voyage**` under `## From other contexts`, and none of its terms or open questions relates to Voyage or mentions it. Take the line out, or run `clarity declare`.

### dangling-outside-term

A glossary declares `- **Sailing**` under `### Voyage Scheduling`, and Voyage Scheduling has no term of that name. Check for a recent rename, and write the name as it is defined there.

### ambiguous-outside-term

A glossary declares the same name from two contexts, such as Customer from Booking and from Billing. A definition that mentions `**Customer**` cannot say which is meant. Declare one, and give the other meaning a term of the glossary's own.

### duplicate-outside-term

A glossary declares the same term from the same context twice. Keep one line.

### redundant-outside-term

A glossary declares a term under a heading that names its own context. An Outside Term comes from another context. Take the line out.

### unused-external-term

The glossary of an external system defines a term that no bounded context relates to or mentions. An external system holds only the words the model takes from it. Take the term out, or state the relationship or mention that uses it.

### is-a-cycle

Leg is a kind of Stage and Stage is a kind of Leg. Remove the incorrect direction. If the words are synonyms, choose one term and list the other under `_Avoid_`.

### prose-relationship

A glossary’s Relationships section says “An Itinerary has one or more Legs.” Put `- _has_: one or more **Leg**` under Itinerary. If the sentence already repeats a term relationship, delete the duplicate prose and use `clarity sentences`.

## Renaming and retirement

### renamed-from-current

Leg says it was renamed from Stretch, but Stretch still exists in the old context. Remove the old definition for a true rename. If both names must remain, deprecate Stretch and name Leg as its replacement instead.

### replacement-without-deprecation

A current term says `- _Replaced by_: **Port Call**`. If the term is retired, add `- _Status_: deprecated`. Otherwise remove the replacement.

### deprecated-without-replacement

Stop is deprecated but readers have no alternative. When Port Call takes its place, add `- _Replaced by_: **Port Call**`. If nothing replaces Stop, review the warning with the owner.

### uses-deprecated

A current definition or term relationship still points at a deprecated term. If Schedule mentions the old `**Stop**`, update the wording to use `**Port Call**` and run the check again.

## Modules

`clarity check` reports these, not `clarity lint`, and only where the model asks for the `module-map` Check. See [Checks](/Clarity/spec/checks/).

### module-map-missing

The model asks for the Check and there is no `MODULE-MAP.md` beside `GLOSSARY-MAP.md`. Write one, or take `module-map` out of `checks:`.

### module-syntax

A line of the Module Map starts as a Module and does not go on as one. After the link come the role, `for` and the contexts in bold, and then a colon and a note. See [the format](/Clarity/spec/checks/).

### unknown-module-role

A Module has a role such as `service`. Use `domain`, `contract`, `adapter`, `client` or `host`.

### unknown-module-context

A Module is built for a context the model does not have. Correct the name, or add the context to `GLOSSARY-MAP.md` first: the domain leads.

### unknown-module-group

A Module is built for a Group its context does not have. Use the heading as the glossary writes it.

### duplicate-module

Two Modules lie in the same directory. List it once.

### missing-module-path

A Module is said to lie in a directory that is not there. Correct the path after a move.

### mixed-module

One Module in the domain role is built for two contexts, for example Routing and Billing. Split it along the contexts, or ask the owner whether the two are one context. A context and one nested in it count as one.

### unmapped-context

Types of a Module are named for several terms of a context it is not said to be built for. Move them to a Module of that context, or say in the Module Map that this one is built for it too.

### split-context

Several Modules in the domain role are built for the same context. Say which Groups each is built for, or bring them together. A Module that only stores, shows or passes on what another decides has another role.

### shared-group

Several Modules in the domain role are built for the same Group. This is often right. Check that each decides something different.

### term-in-several-modules

Several Modules in the domain role each declare a type named exactly for one term, such as `Voyage`. Keep one, or use another word where the meaning is different.

### undeclared-dependency

A project or package of one Module refers to one of another, and the Context Map does not say that its context needs the other's. Add the relationship if the owner agrees it is meant, or take the reference out.

### code-outside-modules

Projects that lie in no Module. Add the ones that matter to the Module Map.

### context-without-module

Contexts that no Module is built for. The domain may be ahead of the code, or the map may not be finished.

## Architecture

These come from the Check `architecture`, which sets an Architecture Model written in LikeC4 beside the Module Map.

### architecture-missing

There is no LikeC4 configuration beside `GLOSSARY-MAP.md`. Add a `likec4.config.json` there, or stop asking for the Check.

### architecture-unreadable

LikeC4 is not installed in the repository, or it could not read a file. A file it cannot read is missing from every Diagram. Run `npx likec4 validate` to see everything LikeC4 says about it.

### architecture-unchecked

LikeC4 handed over the Architecture Model and did not say whether it could read every file, so parts may be missing. Run `npx likec4 validate`.

### several-architectures

There are several LikeC4 projects, and only the one with most Elements is read.

### unknown-element-module

An Element names a Module that the Module Map does not have. Write the path as `MODULE-MAP.md` has it.

### misplaced-element

An Element lies in one that cannot hold it. A system holds containers and components, a container holds components, and nothing but a system holds a container. Move the Element, or correct the tag that gives its Level.

### component-without-container

Components that lie straight in a system, so nothing says what runs them. Put each in the container that does.

### module-without-element

Modules that no Element is built from. Name each in the metadata of the Element that its code goes into.

### undrawn-dependency

The code of one Module depends on another, and the Architecture Model has no Connection between their Elements. Add the Connection, or take the dependency out of the code.

## Documents and Decision Records

These come from the [`documents` Check](/Clarity/spec/checks/), and the Site lists them under **Documents**.

### settings-unreadable

`clarity.toml` is not valid TOML. Clarity uses the defaults until you correct the line it names.

### unknown-setting

`clarity.toml` has a setting that Clarity does not know, or one with the wrong kind of value. That setting keeps its default. [Architecture format](/Clarity/spec/architecture-format/#claritytoml) lists them all. Patterns for a context the model does not have are reported here too. Use the context's id, as `clarity contexts` shows it.

### unknown-decision-context

The front matter of a Decision Record names a context the model does not have. Write the id or the name of one it has.

### decision-without-context

Decision Records that are tied to no context, so no context's page shows them. Add `contexts` to their front matter, or link to them from a Document beside the glossary. One that is about the whole repository can stay as it is.

## Review

### under-review

A context is listed under `## To review` in the map, and still has Unreviewed terms or Design Warnings. Its Design Warnings, such as `orphan-term` and `narrative-break`, are held back so that `lint` shows only this note for them. `clarity review <context>` lists the terms and the warnings. Work through them with the owner until none is left.

### review-finished

A context listed under `## To review` has no Unreviewed term and no Design Warning left. Move its line from `## To review` to `## Contexts`. From then on its warnings are shown like any other context's.
