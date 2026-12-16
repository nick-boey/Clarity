# Skills

A Skill is a written procedure that an Agent follows to do one job on a Domain Model.
Clarity comes with four, with one more that sets Clarity up in a repository, and with the standing instructions that tell an agent the model is there.
The words used here are defined in [`packages/stewardship/GLOSSARY.md`](../packages/stewardship/GLOSSARY.md).

| Skill | The job | Changes |
| --- | --- | --- |
| [`clarity-setup`](../skills/clarity-setup/SKILL.md) | Make a repository ready: the command runs, the standing instructions are in, the model has a place to start. | The standing instructions, and an empty model if there is none. No terms. |
| [`clarity-migrate`](../skills/clarity-migrate/SKILL.md) | Bring a Legacy Glossary into the Glossary Format, one step each time it is asked: first the map and the split into Bounded Contexts, then one context at a time. | The model. Every term comes in Proposed. |
| [`clarity-maintain`](../skills/clarity-maintain/SKILL.md) | Change the model when the people who own the domain change their language. | The model. The code follows. |
| [`clarity-synchronise`](../skills/clarity-synchronise/SKILL.md) | Bring the code into line with the model. | The code, never the model. |
| [`clarity-review`](../skills/clarity-review/SKILL.md) | Take a Domain Owner through one context, and record each decision. | The model, on the owner's word. |

## Installing them

There are two ways. Both put the same files in the repository.

**With `npx skills`**, which needs nothing of Clarity's installed:

```sh
npx skills add nick-boey/clarity
```

Then ask the agent to set Clarity up. It follows `clarity-setup`, which checks that the `clarity` command runs and puts the standing instructions in.

**With `clarity`:**

```sh
clarity skills install        # into the repository in the current directory
clarity skills                # list the Skills
clarity skills show maintain  # print one in full
```

`clarity skills install` writes two things.

- **The Skills**, each as `<name>/SKILL.md`, into `.agents/skills/` and `.claude/skills/`. `--dir <dir>` names another directory, and may be given more than once.
- **The standing instructions**, into `AGENTS.md`, which is made if it is not there. If the repository has a `CLAUDE.md`, they go into it too, unless it reads `AGENTS.md` in with a line `@AGENTS.md`. `--instructions <file>` names another file, and `--instructions-only` leaves the Skills alone, for a repository where another tool looks after them.

Run it again to bring both up to date. A Skill's file is replaced whole, so change a Skill in Clarity and not in the copy. In a file of instructions only the lines between `<!-- clarity:begin -->` and `<!-- clarity:end -->` are replaced, and everything else in the file is left as it was. The files are meant to be committed.

Clarity is not yet published. From a checkout, install into another repository with:

```sh
npm run clarity -- skills install --repository ../other-repository
```

The Skills call the command `clarity`. Until Clarity can be installed, put a script of that name on the `PATH` that runs `node <checkout>/apps/cli/bin/clarity.ts "$@"`.

## The decisions

**Form: one directory to a Skill, holding a `SKILL.md`.**
The file starts with two lines of front matter, `name` and `description`, and the procedure follows in Markdown.
This is the Agent Skills form, which the common coding agents read: an agent is shown each description, and opens the file when the work matches it.
The description therefore says what the Skill does and when to reach for it.
The names start with `clarity-`, so that `clarity-review` is not mistaken for a review of code.
The text names no agent's tools. It says "search the code" and "run `clarity lint`", and leaves how to the agent.

**Home: `skills/`, at the root of the repository.**
That is where `npx skills` and the tools like it look, so the Skills can be installed straight from the repository with nothing of Clarity's running.
What the Skills share, the code that installs them and their evals belong to the Stewardship context, and are in `packages/stewardship`. The command is in `apps/cli`.

**Installation: copies in the repository, put there by `npx skills` or by `clarity skills install`.**
A copy in the repository is found by every agent that reads the shared directory, needs no plugin system, and shows up in a pull request when it changes.
`.agents/skills/` is the directory most agents share. `.claude/skills/` is written as well because Claude Code reads its own.
Only `clarity skills install` writes the standing instructions, which is why there is a Skill that sets Clarity up: it is what an agent reaches for when the Skills are there and nothing else is.

**What every Skill shares is written once**, in [`ground-rules.md`](../packages/stewardship/ground-rules.md): read the model through the command line, take a baseline first and do not finish with an Error or a Warning the work caused, only a Domain Owner confirms, the Admission Rule, use the model's words, and the Glossary Format in brief.
Each Skill holds them between `<!-- clarity:ground-rules:begin -->` and `<!-- clarity:ground-rules:end -->`, so that a Skill is one whole file wherever it is copied to, and an agent does not have to open a second.
After changing the ground rules, `npm run skills:sync` writes them into every Skill. A test fails while a Skill has them otherwise.

**Migrate is a ratchet.**
Each time it is asked, it does one step and stops: first the map and the split of the Legacy Glossary into Bounded Contexts, then any change to the split a person asks for, then one context at a time.
Where the migration stands is written in the repository: each glossary keeps the entries that are not yet terms in a `## To migrate` section, which Clarity does not read and which only shrinks. A person can therefore combine, rename or delete glossaries between steps, and any agent can take the next step.

**The standing instructions** are [`standing-instructions.md`](../packages/stewardship/standing-instructions.md): under thirty lines that say where the model is, how to read it, to use its words, the two rules, and which Skill to reach for.

**A Review is marked with a Git tag**, `reviewed/<context id>/<date>`, on the commit that records it.
"Since the last Review" is then `clarity compare <tag>`.
The History is read from Git and from nothing else, and Clarity keeps no record of who owns what, so the mark is kept in Git too and the model's files say nothing about it.

## Checking that a Skill still works

1. **`npm test`** checks the form: each Skill has its front matter and the ground rules as they are written, the standing instructions are short, installing leaves the rest of a file alone and is safe to repeat, and every Skill has evals. [`test/skills.test.ts`](../test/skills.test.ts) checks that every `clarity` command and option a Skill names is one the command line has, so a command that is renamed fails the build until the Skills follow.
2. **Evals** check that an agent follows the Skill. Each Skill has its own in [`packages/stewardship/evals`](../packages/stewardship/evals/README.md): the request to give a fresh agent in a scratch repository, and what to look for in the result. `node packages/stewardship/evals/run.ts <skill> --model <model>` runs them. Run a Skill's evals after changing it.
