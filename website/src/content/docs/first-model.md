---
title: Your first model
description: Write two terms in Markdown, fix a broken relationship and browse the result in a local site.
---

This guide takes about ten minutes. You’ll describe a shipping itinerary, fix a mistake and see the result in a browser. It’s the quickest way to learn the format.

To explore a larger model first, open the [Clarity Domain Map](/Clarity/examples/clarity/).

## Start a model

You’ll need Git and Node.js 22.18 or later. Make a new repository and start a model in it. `npx` fetches Clarity, so there’s nothing to install.

```sh
git init shipping
cd shipping
npx clarity-ddd init routing
```

```text
Wrote GLOSSARY-MAP.md
Wrote routing/GLOSSARY.md
```

Clarity uses two kinds of Markdown file. The map at the top of `shipping` lists the glossaries. Routing is a *bounded context*, the part of the business where these definitions apply.

```markdown title="GLOSSARY-MAP.md"
---
glossary-format: 3
---

# Shipping

Say in one paragraph what this domain is.

## Contexts

- [Routing](routing/GLOSSARY.md) `routing`
```

Put a sentence of your own in place of the paragraph, such as “Moving cargo between ports.”

## Write two terms

The glossary comes with two example terms. Replace the whole file with the one below. Leave the plural **Legs** in place for the first check.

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

Run `npx clarity-ddd lint`. The first finding is [dangling-relation](/Clarity/findings/#dangling-relation). The glossary defines **Leg**, but the relationship points to **Legs**. With nothing joining them, both terms also get an orphan warning.

Change just the relationship line.

```diff
-- _has_: one or more **Legs**
+- _has_: one or more **Leg**
```

```sh
npx clarity-ddd lint
npx clarity-ddd sentences routing
```

Clarity checks the singular name and adds the plural when it reads the sentence back.

```text
0 errors, 0 warnings, 0 notes  [Glossary Format]
# Routing
- An Itinerary has one or more Legs.
```

## Browse the model

Run `npx clarity-ddd serve` and open `http://localhost:4600/`. Search for **Itinerary** in the navigation and select it. Open **Term Relationship details** to read the sentence. Edit either definition and save the file. The page reloads.

![The Routing glossary in the local site with an arrow from Itinerary to Leg](../../first-model.png)

Stop the server with Ctrl+C. Commit the two files to start the [history](/Clarity/history/) of your model.

```sh
git add GLOSSARY-MAP.md routing/GLOSSARY.md
git commit -m "Describe itineraries and legs"
npx clarity-ddd history
```

Commit `package.json` and `package-lock.json` too, so the next person gets the same version of Clarity. Leave `node_modules` out.

Next, [add another context](/Clarity/format/), [connect more terms](/Clarity/relations/) or [hand the model to your agent](/Clarity/skills/).
