---
title: Commands
description: Arguments, flags and sample output for each Clarity command.
---

This page writes the command as `clarity`. Type `npx clarity` if you [installed it in a repository](/Clarity/install/), and `npx clarity-ddd` if you didn’t. Run `clarity help` for the command list. The sample output comes from Clarity’s own model.

```text
Usage: clarity <command> [options]
```

Put flags before or after the command. All commands accept `--model <dir>` to read a different directory. For a model kept in `docs`, run `clarity lint --model docs`.

`clarity --version` prints the version of the package and the versions of the Glossary Format it reads. `clarity --help` prints the command list.

```text
clarity 0.1.0
Glossary Format 1
```

## init

`clarity init [directory]` starts a model. It writes `GLOSSARY-MAP.md` and a first `GLOSSARY.md` with two example terms, in the directory you name or beside the map. Where glossaries exist and no map does, it writes a map that lists them. It never overwrites a file: where there is already a map it writes nothing and returns 1. Use `--dry-run` to see the files without writing them.

```text
Wrote GLOSSARY-MAP.md
Wrote routing/GLOSSARY.md
```

## lint

`clarity lint` lists [findings](/Clarity/findings/) with file and line numbers. Exit status 1 means there were errors. Warnings and notes alone return 0. Use `--json` for an array of findings or `--github` for workflow annotations. JSON takes precedence.

```text
0 errors, 0 warnings, 0 notes  [Glossary Format]
```

## check

`clarity check` runs the Checks the model asks for against the code. A model asks for one in the front matter of its map, as in `checks: avoided-words`; with none asked for, nothing runs. `checks: module-map` compares the code with `MODULE-MAP.md`, and `checks: architecture` compares a LikeC4 model with that map. `checks: documents` checks `clarity.toml` and the Decision Records it finds. Each finding has the file and line of what it is about. Exit status 1 means there were errors. Use `--json` for an array of findings. See [Checks](/Clarity/spec/checks/).

```text
The model asks for no Check, so none was run.
```

## contexts

`clarity contexts` lists context names, IDs, roles and term counts, followed by external systems. A nested context names its immediate parent. Each count covers only the terms defined in that context.

```text
Viewing  (viewing, core, 15 terms)
  How people and agents read, explore and question a domain model through its views.

Map Geography in Viewing  (geography, core, 3 terms)
  How the landscape locates each part of the model and shows what crosses its boundaries.

Visibility in Viewing  (visibility, core, 6 terms)
  What the reader can see at each scale and how to reveal or fold parts of the map.
```

## map

`clarity map` prints one sentence per relationship between contexts or external systems. Under each it counts what crosses the boundary each way: the relationships between terms, and the mentions in definitions that no relationship states.

```text wrap
- Authoring needs Domain Modelling: The Domain Model that the Glossary Format records.
    Authoring to Domain Modelling: 5 relationships, 32 mentions; Domain Modelling to Authoring: 0 relationships, 0 mentions
```

## crossing

`clarity crossing checking model` shows what crosses between two contexts. It prints the map's sentence for the pair, then each way in turn: every relationship as a sentence, and every mention.

```text
# Checking to Domain Modelling: 3 relationships, 14 mentions

## Relationships
- A Rule works on a Domain Model (Domain Modelling).
```

## terms

`clarity terms [context]` lists terms in their glossary groups, in Narrative Order. Omit the context to include them all. After a context's own terms it lists the Outside Terms the context takes from others, each with its definition, so you can read the context without leaving it. Add `--order dependency` to list each context's terms in Dependency Order, from the most primitive to the most advanced, each with its group in brackets. The first lines of `clarity terms history` are:

```text
# History

## Reading the past
```

## term

`clarity term Revision -c history` shows the definition, open questions, term relationships and mentions. Use `-c` or `--context` to distinguish names shared by multiple contexts. Use `--json` for matching term records.

```text
Revision  [History / Reading the past]  (concept)
```

## sentences

`clarity sentences [context]` reads each term relationship back in words. Try `clarity sentences history`.

```text
# History
- A History follows exactly one Mainline.
```

## questions

`clarity questions [context]` lists the open questions, under the context whose Domain Owner can answer each, with its id, file and line. Name a context to see those it holds and those asked of it. Add `--json` for the records.

```text
# For a Domain Owner of Voyage Scheduling

- Swapped ship: whether a Leg is still one when another ship sails its Voyage.
    routing/4752d0ab  routing/GLOSSARY.md:40

1 open.
```

## review

`clarity review` gathers proposals, open questions, deprecated terms, errors, warnings and names shared across contexts.

```text
Deprecated (1)
  - Relation Type [Domain Modelling] -> model/verb
```

## verbs

`clarity verbs` counts uses of each verb. Add a verb to see all its uses, for example `clarity verbs "comes from"`. Add `--json` for an array of verbs.

```text
18 verbs tell 114 term relationships; 6 are used once.
```

## mermaid

`clarity mermaid` and `clarity mermaid map` print the context map. Pass a context instead, as in `clarity mermaid routing`, for its terms.

```text
flowchart LR
  model["Domain Modelling"]:::core
```

## stats

`clarity stats` counts files, lines, bytes, contexts, terms and relationships. Add `--json` for a single object.

```text
contexts               6
terms                  93
relations              116
contextRelationships   17
```

## export

`clarity export > model.json` writes the [domain model](/Clarity/spec/model/) as JSON. The first field names the domain.

```text
{
  "name": "Clarity",
```

To publish a browsable copy with history, you need a [checkout of Clarity](/Clarity/install/#install-from-source). Install the [documentation dependencies](https://github.com/nick-boey/Clarity/tree/main/website), then run `node website/scripts/export.mjs PATH_TO_MODEL dist/example` in the checkout. Serve that directory over HTTP. For one offline HTML file, run `node website/scripts/standalone.mjs dist/example model.html`. An optional context ID after the filename opens the map at that context. The copy also holds your module map, architecture diagrams and [documents](/Clarity/spec/architecture-format/), if you have them. The files include glossary sources, the text of those documents, the names of types in your code and Git authors, so check the contents before sharing them.

## history

`clarity history --limit 1` shows the latest revision. Omit `--limit <n>` for the full list. Use `--changes` for individual changes, `--branch <name>` to follow another branch, or `--rebuild` to reread the commits. `--json` emits the full history, including lineages, regardless of the display limit.

```text
    93 terms added, 116 term relationships added, 26 changes to the context map
```

## timeline

`clarity timeline Revision` follows a term through its former names. Use `-c history` or `--context history` to narrow the results, `--branch <name>` to follow a branch and `--json` for lineage records.

```text
Revision  [History]  3 changes in 1 commit
```

## comparison

`clarity comparison` shows what changed between HEAD and the working copy. Give one commit to change the starting point or two to compare commits directly, as in `clarity comparison HEAD~1 HEAD`. Use `clarity comparison --base origin/main` to start where your branch diverged, and optionally add the ending commit. `--json` includes both revisions and the changes.

```text
Nothing in the model changed.
```

## rename

`clarity rename Leg Passage` gives a term a new name everywhere the model uses it: its definition, the term relationships that point at it and each mention in bold. It adds a `_Renamed from_` line, so the term's history carries on. Use `-c` or `--context` when several contexts share the name, and `--dry-run` to see what would change without changing anything. Plain-word uses are listed for you to check by hand.

```text
Renamed "Leg" to "Passage" in Routing: 12 lines in 2 files.
```

## declare

`clarity declare` writes into each glossary the Outside Terms its context uses, under `## From other contexts`. It adds the terms the context relates to or mentions and has not declared, and takes out those it no longer uses. A note you wrote after a term is kept. Use `--dry-run` to see what would change.

```text
Declared the Outside Terms each context uses: 1 file.
```

## upgrade

`clarity upgrade` rewrites a model written in format version 1 or 2 as version 3. The map states the new version and writes each relationship from the context that needs to the one that is needed, with no pattern. Each glossary declares the Outside Terms it uses. Use `--dry-run` first, and read the result before you commit it.

```text
Upgraded the model to the newest format version: 8 files.
```

## serve

`clarity serve` opens the [Geographic Map View](/Clarity/geographic-map-view/) on a local server. The map reloads when the files change. Use `--port 4601` to change the port and `--branch <name>` to choose the branch for History. The default port is 4600. The `PORT` environment variable sets the fallback port and `HOST` sets the listening address. Keep the default loopback address for local use.

```text
Clarity  http://localhost:4600/
```

Press Ctrl+C to stop the server.

## skills

`clarity skills` lists the Skills that come with Clarity, and `clarity skills show maintain` prints one in full. `clarity skills install` copies them into `.agents/skills/` and `.claude/skills/` of the repository in the current directory, and brings them up to date when run again. Use `--repository <dir>` to install into another repository and `--dir <dir>` to choose the directory they go in. `clarity skills instructions` prints the standing instructions, which an agent puts in the repository's own file when it sets Clarity up.

```text
added     .agents/skills/clarity-maintain/SKILL.md
```

## format

`clarity format` prints the Glossary Format in full: how a glossary and a map are written, and what the Translator reports. It is what an agent reads before it writes a model. `clarity format architecture` prints how the architecture beside it is written: `MODULE-MAP.md`, the LikeC4 link, `ARCHITECTURE.md`, Decision Records and `clarity.toml`.

```text
# The Glossary Format
```

