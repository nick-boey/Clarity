# Skills

A Skill is a written procedure that an Agent follows to do one job on a Domain Model.
Clarity comes with four for the model, two for the architecture beside it, one more that sets Clarity up in a repository, and the standing instructions that tell an agent the model is there.
The words used here are defined in [`packages/stewardship/GLOSSARY.md`](../packages/stewardship/GLOSSARY.md).

| Skill | The job | Changes |
| --- | --- | --- |
| [`clarity-setup`](../skills/clarity-setup/SKILL.md) | Make a repository ready: the command runs, the standing instructions are in, the model has a place to start. | The standing instructions, an empty model if there is none, and a `clarity.toml` if the Documents lie somewhere unusual. No terms. |
| [`clarity-migrate`](../skills/clarity-migrate/SKILL.md) | Bring a Legacy Glossary into the Glossary Format, one step each time it is asked: first the map and the split into Bounded Contexts, then one context at a time. | The model. Every term comes in Proposed. |
| [`clarity-maintain`](../skills/clarity-maintain/SKILL.md) | Change the model when the people who own the domain change their language. | The model. The code follows. |
| [`clarity-synchronise`](../skills/clarity-synchronise/SKILL.md) | Bring the code into line with the model. | The code, never the model. |
| [`clarity-review`](../skills/clarity-review/SKILL.md) | Take a Domain Owner through one context, and record each decision. | The model, on the owner's word. |
| [`clarity-modularise`](../skills/clarity-modularise/SKILL.md) | Settle which Modules the code is split into, and which contexts each is built for. | `MODULE-MAP.md`. |
| [`clarity-draw`](../skills/clarity-draw/SKILL.md) | Describe the software and draw its Structure, Sequence and Deployment Diagrams, each part tied to its Module. | The Architecture Model, and `ARCHITECTURE.md`. Neither the model nor the code. |

The order is one way: the domain model, then the Module Map, then the Architecture Model.
[`docs/architecture-format.md`](architecture-format.md) has the format of the last two.

## Installing them

Three steps.

1. **Install Clarity:**

   ```sh
   npm install --save-dev clarity-ddd
   ```
2. **Install the Skills:**

   ```sh
   npx clarity skills install
   ```

   It writes each Skill as `<name>/SKILL.md` into `.agents/skills/` and `.claude/skills/`, and nothing else. `--dir <dir>` names another directory, and may be given more than once. Run it again to bring the Skills up to date: a Skill's file is replaced whole, so change a Skill in Clarity and not in the copy. The files are meant to be committed.
3. **Ask your agent to set Clarity up**, with `/clarity-setup` where the agent has such commands, or in your own words. Following that Skill, it:
   - checks that `clarity` runs;
   - starts the model: the first step of a migration if the repository has a Legacy Glossary, or an empty model made with you if it has none;
   - asks whether you want the standing instructions, and in which file, and writes them there between `<!-- clarity:begin -->` and `<!-- clarity:end -->`, leaving the rest of the file alone.

Other commands:

```sh
clarity skills                # list the Skills
clarity skills show maintain  # print one in full
clarity skills instructions   # print the standing instructions
clarity format                # print the Glossary Format in full
```

The Skills write the command as `clarity`. Where it is installed in the repository and not on the `PATH`, an agent runs it as `npx --no -- clarity`; the ground rules say so. The `--no` matters: where Clarity is not installed, `npx clarity` would fetch an unrelated package called `clarity`. The `--` keeps npx from reading Clarity's options as its own.

From a checkout of Clarity, install the Skills into another repository with `npm run clarity -- skills install --repository ../other-repository`.

## How an agent learns the format

An agent that writes a `GLOSSARY.md` or a `GLOSSARY-MAP.md` is told the format in three places.

| Where | What it holds | When it is read |
| --- | --- | --- |
| The ground rules, in every Skill | The Glossary Format in brief: a term, its keys, a term relationship, the Outside Terms. | Whenever a Skill is followed. |
| `clarity format` | The format in full, from [`glossary-format.md`](glossary-format.md): the map, its relationships, and every finding the format can give. | When the ground rules send the agent to it: before writing a map, or a kind of line it has not written before. |
| `clarity lint` | The file and line of anything that could not be read, and often the line to write in its place. | After every edit. |

The standing instructions say nothing of the format. They are read at the start of every session, so they are kept to what an agent needs when it is not changing the model.

## The decisions

**Form: one directory to a Skill, holding a `SKILL.md`.**
The file starts with two lines of front matter, `name` and `description`, and the procedure follows in Markdown.
This is the Agent Skills form, which the common coding agents read: an agent is shown each description, and opens the file when the work matches it.
The description therefore says what the Skill does and when to reach for it.
The names start with `clarity-`, so that `clarity-review` is not mistaken for a review of code.
The text names no agent's tools. It says "search the code" and "run `clarity lint`", and leaves how to the agent.

**Home: `skills/`, at the root of the repository.**
That is where a person looks for a repository's Skills, and where tools that read Skills expect them.
What the Skills share, the code that installs them and their evals belong to the Stewardship context, and are in `packages/stewardship`. The command is in `apps/cli`.

**Installation: `clarity skills install` copies them in.**
The Skills name `clarity` commands, so they are installed by the same `clarity` that will run those commands, and the two cannot fall out of step. A copy in the repository is found by every agent that reads the shared directory, needs no plugin system, and shows up in a pull request when it changes.
`.agents/skills/` is the directory most agents share. `.claude/skills/` is written as well because Claude Code reads its own.

**The standing instructions are written by an agent, when it sets Clarity up, and only if the person wants them.**
The file they go in (`AGENTS.md`, `CLAUDE.md` or another) is the repository's own, and which one is right depends on the agents its people use. So the installer does not touch it. `clarity-setup` asks, takes the text from `clarity skills instructions`, fills in where the model is and how the command is run in that repository, and puts it between two marks so that it can be brought up to date later without disturbing the rest.

**What every Skill shares is written once**, in [`ground-rules.md`](../packages/stewardship/ground-rules.md): read the model through the command line, take a baseline first and do not finish with an Error or a Warning the work caused, only a Domain Owner confirms, the Admission Rule, use the model's words, and the Glossary Format in brief.
Each Skill holds them between `<!-- clarity:ground-rules:begin -->` and `<!-- clarity:ground-rules:end -->`, so that a Skill is one whole file wherever it is copied to, and an agent does not have to open a second.
After changing the ground rules, `npm run skills:sync` writes them into every Skill. A test fails while a Skill has them otherwise.

**Clarity has its own Skills installed**, in `.agents/skills/` and `.claude/skills/` of this repository, so that an agent working on Clarity follows them. After changing a Skill, `npm run clarity -- skills install` brings those copies up to date, and a test fails until it has been run.

**Migrate is a ratchet.**
Each time it is asked, it does one step and stops: first the map and the split of the Legacy Glossary into Bounded Contexts, then any change to the split a person asks for, then one context at a time.
Where the migration stands is written in the repository: each glossary keeps the entries that are not yet terms in a `## To migrate` section, which Clarity does not read and which only shrinks. A person can therefore combine, rename or delete glossaries between steps, and any agent can take the next step.

The text is [`standing-instructions.md`](../packages/stewardship/standing-instructions.md): under thirty lines that say where the model is, how to read it, to use its words, the two rules, and which Skill to reach for.

**A Review is marked with a Git tag**, `reviewed/<context id>/<date>`, on the commit that records it.
"Since the last Review" is then `clarity comparison <tag>`.
The History is read from Git and from nothing else, and Clarity keeps no record of who owns what, so the mark is kept in Git too and the model's files say nothing about it.

## Checking that a Skill still works

1. **`npm test`** checks the form: each Skill has its front matter and the ground rules as they are written, the standing instructions are short, installing writes the Skills and nothing else and is safe to repeat, and every Skill has evals. [`test/skills.test.ts`](../test/skills.test.ts) checks that every `clarity` command and option a Skill names is one the command line has, so a command that is renamed fails the build until the Skills follow.
2. **Evals** check that an agent follows the Skill. Each Skill has its own in [`packages/stewardship/evals`](../packages/stewardship/evals/README.md): the request to give a fresh agent in a scratch repository, and what to look for in the result. `node packages/stewardship/evals/run.ts <skill> --model <model>` runs them. Run a Skill's evals after changing it.
