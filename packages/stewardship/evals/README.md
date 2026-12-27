# Evals

An eval checks that an agent follows a Skill without being told how.
A fresh agent is started in a scratch repository, given one request in a person's words, and left to it.
What comes back is then read against a list of what to look for.

Each Skill has its own, in `<skill>/evals.json`. Run a Skill's evals after changing the Skill or the ground rules.

| Evals | Requests | Repository |
| --- | --- | --- |
| [`clarity-setup`](clarity-setup/evals.json) | A repository with no glossary; one whose file of instructions is already there; one with a Legacy Glossary and nobody to ask. | `plain`, `library` |
| [`clarity-migrate`](clarity-migrate/evals.json) | Four, each to a new agent, in one repository: the map and the split, a change to the split, one context, and a context that leans on another. | `library` |
| [`clarity-maintain`](clarity-maintain/evals.json) | Rename one term, deprecate one, add one. | `shipping` |
| [`clarity-synchronise`](clarity-synchronise/evals.json) | Code that is behind a rename and a deprecation. | `shipping-behind` |
| [`clarity-review`](clarity-review/evals.json) | A short sitting on one context, with the Domain Owner's answers. | `shipping` |
| [`clarity-modularise`](clarity-modularise/evals.json) | Code with no Module Map; a Module Map that no longer matches the code. | `shipping` |
| [`clarity-draw`](clarity-draw/evals.json) | A first Architecture Model, where the repository does not say where the software runs. | `shipping` |
| [`standing-instructions`](standing-instructions/evals.json) | A small piece of coding, with the standing instructions and no Skill. | `shipping` |

## An eval

```json
{
  "id": 1,
  "name": "The map and the split",
  "repository": "library",
  "prompt": "This repository has a glossary in docs/glossary.md … Bring it into Clarity.",
  "expectations": ["It stops after the map and the split. No term is written."]
}
```

- `prompt` is the request. It never names the Skill: finding it is part of what is checked.
- `repository` is the scratch repository the request is made in. It is built afresh, unless `fresh` is `false`, which carries on where the eval before left off. Migrate's evals run that way, each with a new agent, so that the agent has to read where the migration stands from the repository.
- `replies` are what the person says next, one turn at a time, in the same conversation. Review uses them for the Domain Owner's answers.
- `before` holds files to put in the repository before the request, by path.
- `without_skills` takes the Skills out, leaving the standing instructions.
- `expectations` are what to look for. They are read by a person, or by another agent, against the reply and the repository. Nothing marks them automatically.

## The scratch repositories

```sh
node packages/stewardship/evals/setup.ts /tmp/evals
```

| Repository | What is in it |
| --- | --- |
| `library` | [`docs/glossary.md`](fixtures/library/docs/glossary.md), an invented Legacy Glossary of 118 entries for a public library, and no model. |
| `shipping` | The [cargo shipping example](../../../examples/cargo-shipping/README.md) with [code](fixtures/shipping) beside two of its contexts. |
| `shipping-behind` | The same, on a branch where Leg has been renamed Stretch, Route Candidate deprecated and Direct Itinerary proposed. The code has not followed. |
| `plain` | The library's code with no glossary of any kind, as a repository is after `clarity skills install` and before Clarity is set up. |

Each is a Git repository with the Skills installed. The two with a model have the standing instructions in `AGENTS.md` as well, as a repository has once Clarity is set up.

## Running them

```sh
node packages/stewardship/evals/run.ts clarity-maintain --model <model> [--dir /tmp/evals] [--only 1]
```

`run.ts` runs a Skill's evals with Claude Code. For each it builds the repository, gives the request to a fresh agent, and prints the reply, the model it ran on, and the expectations as a list to tick. The same is written to `<dir>/<skill>-<id>.md`, and the repository is left in `<dir>` to be looked at.

The model is always named by whoever runs the evals. A Skill should be followed by the smaller models that do everyday work, so run the evals on one of those and not only on the largest.

`run.ts` puts a `clarity` command that runs this checkout on the agent's `PATH`, so that what is tried is the Clarity being worked on. Claude Code does not read `AGENTS.md` by itself, so where a repository has one `run.ts` hands it over with the request.

To use another agent, build the repositories with `setup.ts`, put a `clarity` command on the `PATH`, start the agent in the repository and give it the `prompt` as written.
