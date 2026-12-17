---
title: Quick start
description: Install Clarity in a repository, start a model, check it and hand it to your agent.
---

Clarity keeps the words your team uses beside the code, in Markdown. People and coding agents read the same definitions, and Clarity checks them. This page takes about five minutes.

Clarity borrows from the domain modelling glossaries in Matt Pocock’s skills. You can read about them at [AI Hero](https://www.aihero.dev/skills-domain-modeling).

To look before you install, open the [Clarity Domain Map](/Clarity/examples/clarity/). It’s the model Clarity keeps of itself.

## 1. Install

You’ll need Node.js 22.18 or later. Open a terminal at the root of your repository.

```sh
npm install --save-dev clarity-ddd
```

The package is `clarity-ddd` and the command is `clarity`. Installed this way, you run it as `npx clarity`. [Install](/Clarity/install/) covers the other ways.

## 2. Start a model

```sh
npx clarity init
```

```text
Wrote GLOSSARY-MAP.md
Wrote GLOSSARY.md
```

The map lists your glossaries. The glossary holds two example terms for you to replace. To put the glossary beside the code it describes, name a directory, as in `npx clarity init src/booking`. Clarity never overwrites a file.

Already have a glossary somewhere? Start with [Adopting Clarity](/Clarity/adopting/).

## 3. Check it

```sh
npx clarity lint
```

```text
0 errors, 0 warnings, 2 notes  [Glossary Format]
```

The two notes say the example terms are proposed. Each [finding](/Clarity/findings/) names a file and a line, and links to a page that says how to fix it.

## 4. Browse it

```sh
npx clarity serve
```

Open `http://localhost:4600/` to [explore the model](/Clarity/geographic-map-view/). Edit a definition and save the file. The page reloads. Stop the server with Ctrl+C.

## 5. Hand it to your agent

Skills are written procedures that a coding agent follows when it works on the model.

```sh
npx clarity skills install
```

Then ask your agent to set Clarity up. In Claude Code or Cursor, type `/clarity-setup`. In Codex, type `$clarity-setup`. In any agent, you can say “Set Clarity up in this repository.” [Install](/Clarity/install/#set-up-your-agent) has the steps for each agent.

Commit the new files so that your team and their agents get the same model.

## Where next

- [Write your first model](/Clarity/first-model/) to learn the format by fixing a mistake.
- [Bring in a glossary you already have](/Clarity/adopting/).
- [Work with an agent](/Clarity/skills/) to see who decides what a word means.

The rest of these pages write the command as `clarity`. Type `npx clarity` if you installed it in a repository.
