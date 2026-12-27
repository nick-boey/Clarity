---
title: Install
description: Add Clarity to a repository, set it up for your coding agent and keep it up to date.
---

Most people need two commands. The rest of this page is for when you need something else.

```sh
npm install --save-dev clarity-ddd
npx clarity skills install
```

## What you need

- Node.js 22.18 or later.
- Git, for [History](/Clarity/history/). Checking and browsing a model work without it.

## Try it without installing

`npx` fetches Clarity and runs it, with nothing added to the repository:

```sh
npx clarity-ddd init
npx clarity-ddd lint
```

Each run uses the latest release. Write `npx clarity-ddd`, not `npx clarity`: without Clarity installed, `npx clarity` fetches an unrelated package called `clarity`.

To keep Clarity, add it to the repository, below. Your agent and your CI need that, because the Skills and the pull request workflow run it as `npx clarity`.

## Add it to a repository

```sh
npm install --save-dev clarity-ddd
npx clarity --version
```

This records Clarity in `package.json`, so everyone on the team and every CI run uses the same version. Run it as `npx clarity`.

Your repository doesn’t have to be a JavaScript project. If it has no `package.json`, npm writes one, and you can commit it with `package-lock.json`.

## Other ways to run it

To have `clarity` on your path in every repository:

```sh
npm install --global clarity-ddd
clarity --version
```

A team is better served by the install in the repository, because it fixes the version for everyone.

## Set up your agent

Install the Skills once in each repository.

```sh
npx clarity skills install
```

This copies seven Skills into `.agents/skills/` and `.claude/skills/` and writes nothing else. Commit them. Then ask your agent to set Clarity up.

| Agent | Where it finds the Skills | What to say |
| --- | --- | --- |
| Claude Code | `.claude/skills/` | `/clarity-setup` |
| Claude Desktop | `.claude/skills/`, once you open the repository in the Code tab | Type `/` in the prompt box and choose `clarity-setup` |
| Codex | `.agents/skills/` | `$clarity-setup` |
| Cursor | `.agents/skills/` | Type `/` in the Agent chat and choose `clarity-setup` |
| GitHub Copilot | `.agents/skills/` or `.claude/skills/` | In VS Code, type `/` in the chat and choose `clarity-setup`. Elsewhere, “Set Clarity up in this repository.” |
| Gemini CLI | `.agents/skills/` | “Set Clarity up in this repository.” Gemini picks the Skill from what you ask. |
| Another agent | `.agents/skills/` in most cases | “Set Clarity up in this repository.” |

Plain words work in every agent. The short forms save typing where an agent has them. If a Skill doesn’t show up, start a new session so the agent reads the directory again.

If your agent reads Skills from a different directory, name it. You can give `--dir` more than once.

```sh
npx clarity skills install --dir .github/skills
```

When your agent sets Clarity up, it:

- checks that `clarity` runs
- starts the model, from your existing glossary if you have one
- asks whether you want standing instructions in `AGENTS.md` or `CLAUDE.md`, so that every later session knows the model is there

[Working with an agent](/Clarity/skills/) explains what each Skill does.

### Without an agent

Skip the Skills. Start a model yourself and check it.

```sh
npx clarity init
npx clarity lint
```

## Check pull requests

Once Clarity is in `package.json`, a workflow needs only `npm ci` and `npx clarity lint --github`. [Adopting Clarity](/Clarity/adopting/#check-pull-requests) has a workflow to copy.

## Update

```sh
npm install --save-dev clarity-ddd@latest
npx clarity skills install
```

The second command brings the Skills up to date. It replaces each Skill’s file whole, so don’t edit the copies.

`clarity --version` prints the version of the package and the versions of the glossary format it reads. A new release still reads models written for an older format version, unless it’s a major release.

## Install from source

Use this to try a change that hasn’t been released, or to work on Clarity itself. You’ll need Git.

```sh
git clone https://github.com/nick-boey/Clarity.git
cd Clarity
npm ci
npm pack
```

`npm pack` writes a file named like `clarity-ddd-0.1.0.tgz`. Install that file in your own repository.

```sh
npm install --save-dev ../Clarity/clarity-ddd-0.1.0.tgz
npx clarity --version
```

To run Clarity inside the checkout without packing it, use `npm run clarity --`, as in `npm run clarity -- lint`. The [README](https://github.com/nick-boey/Clarity#working-on-clarity) covers working on Clarity.
