# Skills

A Skill is a written procedure that an Agent follows to do one job on a Domain Model.
Clarity comes with four, and with the standing instructions that tell an agent the model is there.
The words used here are defined in [`packages/stewardship/GLOSSARY.md`](../packages/stewardship/GLOSSARY.md).

| Skill | The job | Changes |
| --- | --- | --- |
| [`clarity-migrate`](../packages/stewardship/skills/clarity-migrate/SKILL.md) | Bring a Legacy Glossary into the Glossary Format, one Bounded Context at a time. | The model. Every term comes in Proposed. |
| [`clarity-maintain`](../packages/stewardship/skills/clarity-maintain/SKILL.md) | Change the model when the people who own the domain change their language. | The model. The code follows. |
| [`clarity-synchronise`](../packages/stewardship/skills/clarity-synchronise/SKILL.md) | Bring the code into line with the model. | The code, never the model. |
| [`clarity-review`](../packages/stewardship/skills/clarity-review/SKILL.md) | Take a Domain Owner through one context, and record each decision. | The model, on the owner's word. |

## Installing them

```sh
clarity skills install        # into the repository in the current directory
clarity skills                # list the Skills
clarity skills show maintain  # print one in full
```

`clarity skills install` writes two things.

- **The Skills**, each as `<name>/SKILL.md`, into `.agents/skills/` and `.claude/skills/`. `--dir <dir>` names another directory, and may be given more than once.
- **The standing instructions**, into `AGENTS.md`, which is made if it is not there. If the repository has a `CLAUDE.md`, they go into it too, unless it reads `AGENTS.md` in with a line `@AGENTS.md`. `--instructions <file>` names another file.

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

**Home: `packages/stewardship/skills/`.**
The Skills belong to the Stewardship context, so they sit beside its glossary.
The code that reads and installs them is `packages/stewardship/src/skills.ts`, and the command is in `apps/cli`.

**Installation: a `clarity` command that copies them in.**
A copy in the repository is found by every agent that reads the shared directory, needs no plugin system, and shows up in a pull request when it changes.
`.agents/skills/` is the directory most agents share. `.claude/skills/` is written as well because Claude Code reads its own.

**What every Skill shares is written once**, in [`ground-rules.md`](../packages/stewardship/skills/ground-rules.md): read the model through the command line, take a baseline first and do not finish with an Error or a Warning the work caused, only a Domain Owner confirms, the Admission Rule, use the model's words, and the Glossary Format in brief.
Each Skill's source has the line `<!-- clarity:ground-rules -->` where they go.
They are put in when a Skill is read, so an installed Skill is one file with everything in it, and an agent does not have to open a second.

**The standing instructions** are [`standing-instructions.md`](../packages/stewardship/skills/standing-instructions.md): under thirty lines that say where the model is, how to read it, to use its words, the two rules, and which Skill to reach for.

**A Review is marked with a Git tag**, `reviewed/<context id>/<date>`, on the commit that records it.
"Since the last Review" is then `clarity compare <tag>`.
The History is read from Git and from nothing else, and Clarity keeps no record of who owns what, so the mark is kept in Git too and the model's files say nothing about it.

## Checking that a Skill still works

Three checks, from the cheapest to the dearest.

1. **`npm test`** checks the form: each Skill has its front matter and the ground rules once, the standing instructions are short and name every Skill, installing leaves the rest of a file alone and is safe to repeat. [`test/skills.test.ts`](../test/skills.test.ts) checks that every `clarity` command and option a Skill names is one the command line has, so a command that is renamed fails the build until the Skills follow.
2. **A scratch repository.** `node packages/stewardship/trials/setup.ts <directory>` builds three, with the Skills installed: one with a Legacy Glossary of 118 entries, and two with the example model and a little code.
3. **A trial.** A fresh agent is given one request in a scratch repository and nothing else. [`packages/stewardship/trials/README.md`](../packages/stewardship/trials/README.md) gives the request for each Skill and what to look for in the result. Run the trial of a Skill after changing it.
