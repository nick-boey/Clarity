---
title: Getting started
description: Write two terms in Markdown, fix a broken relation and browse the result in a local site.
---

Clarity checks the words your team uses in code. People and coding agents can read the same definitions in Git. This guide takes about ten minutes. You’ll describe a shipping itinerary, fix a mistake and see the result in a browser.

To explore a larger model first, open the [Clarity Domain Map](/Clarity/examples/clarity/).

## Install from source

You’ll need Git and Node.js 22.18 or later. Run these commands in a terminal on macOS or Linux, or in Git Bash on Windows.

```sh
git clone https://github.com/nick-boey/Clarity.git
npm ci --prefix Clarity
clarity() { node "$CLARITY_CLI" "$@"; }
export CLARITY_CLI="$PWD/Clarity/apps/cli/bin/clarity.ts"
clarity help
```

The shell function gives you a `clarity` command for this terminal. Keep the checkout outside your project so the two models stay separate.

## Start a repository

```sh
git init shipping
cd shipping
mkdir routing
```

The current source checkout uses two Markdown files. If your version lists `init` in `clarity help`, you can use `clarity init routing` to create starter files, then replace their contents with the examples below.

Save the map at the top of `shipping`. Routing is a *bounded context*, the part of the business where these definitions apply.

```markdown title="GLOSSARY-MAP.md"
---
glossary-format: 1
---

# Shipping

## Contexts

- [Routing](routing/GLOSSARY.md) `routing` (core)
```

## Write two terms

Create the glossary below. Leave the plural **Legs** in place for the first check.

```markdown title="routing/GLOSSARY.md"
# Routing

How cargo travels from one port to another.

## Language

### Itineraries

**Itinerary**: A plan for moving cargo.
- _has_: one or more **Legs**

**Leg**: One stretch of the journey on a single voyage.
```

## Fix the first finding

Run `clarity lint`. The first finding is [dangling-relation](/Clarity/findings/#dangling-relation). The glossary defines **Leg**, but the relation points to **Legs**. With no link between them, both terms also get an orphan warning.

Change just the relation line.

```diff
-- _has_: one or more **Legs**
+- _has_: one or more **Leg**
```

```sh
clarity lint
clarity sentences routing
```

Clarity checks the singular name and adds the plural when it reads the sentence back.

```text
0 errors, 0 warnings, 0 notes  [Glossary Format]
# Routing
- An Itinerary has one or more Legs.
```

## Browse the model

Run `clarity serve` and open `http://localhost:4600/`. Choose **Routing** in the sidebar, then **Sentences** to check the wording. Edit either definition and save the file. The page reloads.

![The Routing glossary in the local site with an arrow from Itinerary to Leg](../../first-model.png)

Stop the server with Ctrl+C. Commit the two files to start the [history](/Clarity/history/) of your model.

```sh
git add GLOSSARY-MAP.md routing/GLOSSARY.md
git commit -m "Describe itineraries and legs"
clarity history
```

Next, [add another context](/Clarity/format/) or [bring in an existing glossary](/Clarity/adopting/).
