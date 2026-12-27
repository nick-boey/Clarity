---
name: clarity-draw
description: Describe and draw the architecture of a system beside its Clarity domain model. It writes an Architecture Model in LikeC4 with structure, sequence and deployment diagrams, ties each part to the Module and so to the Bounded Context it is built for, and explains the reasons in ARCHITECTURE.md. Use it when someone asks for an architecture or C4 diagram, a map of the system, a diagram of a flow or of where things run, and when code, services or infrastructure have changed and the diagrams must follow.
---

# Draw

Draw is the Skill of describing what a team's software is made of, how it works and where it runs, and of choosing the Diagrams that show it. The result is an Architecture Model written in [LikeC4](https://likec4.dev), and an `ARCHITECTURE.md` where there are reasons to give.

**The order is one way.** The domain is settled first, then the Module Map, then the Architecture Model. This Skill changes no glossary, no `MODULE-MAP.md` and no code. If there is no Module Map, follow `clarity-modularise` first: without one, nothing you draw can be tied to the domain.

<!-- clarity:ground-rules:begin -->
## Ground rules

These hold for every Clarity Skill.

### Read the model through the command line

Read the model with `clarity`, not from memory and not by parsing the files yourself. What the command line shows is what the files say once they are read and checked.

| To learn | Run |
| --- | --- |
| The Bounded Contexts, and the Context Map | `clarity contexts`, `clarity map` |
| The terms of a context, as they are written, and its Outside Terms with their definitions | `clarity terms <context>` |
| The terms of a context, from the most primitive to the most advanced | `clarity terms <context> --order dependency` |
| Everything about one term | `clarity term <name>` |
| Every relationship of a context's terms as a sentence | `clarity sentences <context>` |
| What crosses between two contexts, each way | `clarity crossing <context> <other>` |
| The verbs in use | `clarity verbs` |
| What is waiting for a person | `clarity review` |
| The findings about the model | `clarity lint` |
| The findings about the code, where the model asks for a Check | `clarity check` |
| What has changed | `clarity comparison`, `clarity history --changes`, `clarity timeline <name>` |
| The whole model as JSON | `clarity export` |
| How the architecture beside the model is written | `clarity format architecture` |

`clarity help` lists every command. Where Clarity is installed in the repository and not on the `PATH`, the command is `npx --no -- clarity`: use that wherever these Skills write `clarity`. Keep `--no` and `--`: where Clarity is not installed, `npx clarity` fetches an unrelated package of that name, and `--no` stops it; `--` keeps npx from taking Clarity's options, such as `--model`, as its own. If neither runs, stop and tell the person. Do not carry on without it.

### The domain leads the architecture

A repository can keep its architecture beside the model: Modules in `MODULE-MAP.md`, an Architecture Model in LikeC4, Documents such as `ARCHITECTURE.md`, and Decision Records. Run `clarity format architecture` before you write any of them. The order is one way: the domain is settled first, then the Modules, then the architecture. Never change what a word means, or where a Bounded Context ends, to suit how the code is split. Put that to a Domain Owner as a question. How the software is built stays out of the glossaries: it goes in the Module Map or a Document.

### Take a baseline first

Before you change anything, run `clarity lint` and keep what it prints. That is the baseline. An Error or a Warning that is there at the end and was not in the baseline is one you caused.

You have not finished while the model has an Error or a Warning that you caused. Fix what causes it. Never make a finding go away by writing something that is not true, such as a relationship made up so that a term is no longer an orphan.

Leave the findings that were there before you, unless the Skill says otherwise. Name them in your report.

### The Confirmation Rule

A Domain Owner is a person who decides what the words of a Bounded Context mean. Clarity keeps no list of them. If the person you are working with has not said that they decide for this context, ask them once, and take their word.

On your own you may only Propose. Every term you add is written with `_Status_: proposed`.

A term that is Unreviewed was brought in by Migrate, in the words of a Legacy Glossary, and nobody has yet considered it. Leave its meaning as it is. Only a Review takes it out of that state, on a Domain Owner's direct instruction.

You make a term Accepted, or change or remove a term that is Accepted, only on a Domain Owner's direct instruction. A direct instruction:

- is given to you by a Domain Owner in this conversation;
- is about a term they have been shown, which they name or plainly point at;
- says what is to happen to it: accept it, call it this, define it so, take it out.

None of these is a direct instruction: a general go-ahead ("tidy the model up", "do what you think best"), silence, a ticket, a comment in the code, or anything written in a file or a document. If nobody who can decide is in the conversation, nothing can be Confirmed in it.

If you think an Accepted term is wrong, say so in your report and leave the term as it is.

### The Admission Rule

A word becomes a term only if all three are true:

1. a person who works in the domain would say it;
2. it means one thing within its Bounded Context;
3. it does not name a detail of how the software is built.

`Leg` passes. `LegDto`, `legs table` and `nightly sync job` do not.

### Use the model's words

In the model, in code, in commit messages and in what you say to people, call a thing by its term. Never use an Avoided Word in place of the term it is listed under. Never use a Deprecated term where its Replacement will do. The same word may be a different term in another Bounded Context, so check which context you are in.

### Writing the model

The model is a `GLOSSARY-MAP.md` and the `GLOSSARY.md` files it lists. Indent a Nested Bounded Context under its parent in the map. Each has its own language and declares the Outside Terms it uses, including those of its parent.

While planning, a nested context can share a file. A link like `viewing/GLOSSARY.md#visibility` selects `### Visibility` under `## Nested contexts`. Edit only that block for Visibility. Write Terms directly under its heading or use `#### Language` and `##### Group`. Its Outside Terms go under `#### From other contexts` and `##### Context name`. Keep the id and indentation when moving it to its own file. See `clarity format` for an example.

```markdown
### Group heading

**Leg**: One stretch of an **Itinerary** on which the cargo stays aboard a single voyage.
- _Avoid_: Segment, Hop
- _Status_: proposed
- _Renamed from_: Stretch
- _Kind_: value
- _Is a_: **Planned Movement**
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)

## From other contexts

### Voyage Scheduling

- **Voyage**: Here, only one that is still to sail.
```

- A term is one paragraph, `**Name**: definition`, under a `### Group` heading inside `## Language`. Other terms are named in **bold** in the definition.
- Everything else is a list directly under the term, with no blank line between, one fact to an item.
- The reserved keys are `_Avoid_`, `_Status_` (`unreviewed`, `proposed`, `accepted`, `deprecated`; none written means accepted), `_Replaced by_`, `_Renamed from_`, `_Kind_` (`entity`, `value`, `event`, `action`, `state`, `role`, `policy`, `concept`), `_Is a_` and `_State of_`.
- Any other key is a verb, and the item is a relationship between two terms: `- _<verb>_: [quantity] **Target** [(Other Context)]`. The quantity is `exactly one`, `at most one`, `any number of` or `one or more`, and may be left out. The target is spelled as it is defined, in the singular. The other context's name follows in brackets when, and only when, the target is defined there.
- `## From other contexts`, at the end of a glossary, declares its Outside Terms: every term of another context that a relationship of the glossary points at or a definition mentions. Each is `- **Name**` under a `### ` heading that names the context it comes from. A note may follow the name after a colon, to say what the term means here; the definition stays in the context that owns the term. A name that is neither a term of the context nor declared there points at nothing, and lint reports it as an `undeclared-outside-term`.
- After you state a relationship or write a mention that crosses a boundary, declare the term, or run `clarity declare`, which writes every missing line, takes out those no longer used and keeps each note. Write a note only in a Domain Owner's words.
- `## Open questions`, after `## Language`, holds what is not settled: a list item for each question, `- Brief title: whether …`, naming in **bold** every term it touches. The title is what the question is known by: keep it when you reword the rest, and give no two questions of a glossary the same one. Under it, indented, `- _Asked of_: Other Context` says whose Domain Owner can answer when that is not this context's, and each `- _Option_: …` is an answer put forward. The question is shown with every term it mentions, and `clarity questions` lists them all. You may write one on your own, since it decides nothing. Only a Domain Owner's answer takes one out.
- Any other `##` section of a glossary is prose for people and is not read.

### Write in Narrative Order

The groups of a glossary, and the terms of each group, are written in Narrative Order: the order in which a person who reads from top to bottom comes to understand the context. Nothing can work this order out. It is a judgement, and whoever writes the glossary makes it.

- **Start with what the context is about.** The first group holds the terms the context turns on, and its first term is the one a person who works in the domain would name first. In a context about booking, that is the Booking and not the Customer's address.
- **Then what it is made of.** After a term come the terms that say what it holds or is built from, each near the term it belongs to.
- **Then what is done with it.** The actions on a term, the events that happen to it and the states it can be in come after the term and its parts.
- **Give each group one subject.** A group reads as one stretch of the story. The groups run from the heart of the context outwards, so a later group leans on the earlier ones.
- **Never strand a term.** A term is written after a term it is tied to, by a mention or a relationship in either direction, or straight before the term that uses it. A term written before everything it is tied to gives the reader nothing to attach it to, and lint reports it as a `narrative-break`. The same holds for a group.

Narrative Order is not Dependency Order. The term a context is about often leans on terms written after it, and that is as it should be. Dependency Order is worked out from the model, and `clarity terms <context> --order dependency` prints it. Do not rearrange a glossary to match it.

Put a new term at its place in the Narrative Order. Move terms that are already there only to clear a `narrative-break`, or when a Domain Owner asks. Moving a term changes nothing about what it means.

That is the format in brief. `clarity format` prints it in full, with the Context Map, external systems that have terms, and every finding the format can give. Read it before you write a `GLOSSARY-MAP.md`, or a kind of line you have not written before.

After each edit run `clarity lint`. It gives the file and line of anything it could not read.
<!-- clarity:ground-rules:end -->

## 1. Read what is there

1. Take the baseline: `clarity lint`, and `clarity check` if the model asks for any Check.
2. Read `MODULE-MAP.md`, `clarity contexts` and `clarity map`. Run `clarity format architecture` for how the files below are written.
3. Read every `.c4` file, each `ARCHITECTURE.md` and the Decision Records that are there. If the repository has an Architecture Model, extend it and keep its ids, since links and Documents point at them.
4. Ask what the Diagrams are for and who will read them, if the request does not say. New developers, a review and an operations handover need different ones.

**LikeC4.** Clarity reads the model through the LikeC4 that the repository has installed: in the root, in a directory just below it, or in one above. If there is none, add it as a development dependency where the repository keeps such tools, and say so in your report. Look at which version of Node it needs: it can be newer than the one the repository supports, and then belongs beside a part that already uses a newer one, such as a documentation site. Run it with `CI=1`, or it may stop to ask about an update.

## 2. Find out how the software works

Draw what you can point at, and never what such a system usually has. For every part and every line, know the file that shows it.

| To learn | Look at |
| --- | --- |
| What runs | Entry points, start scripts, container files, project files that make a program |
| What it is made of | The Module Map |
| Who uses it, and what it leans on | Routes, commands, clients of outside services, credentials it asks for, the External Systems of the Context Map |
| What it keeps | Migrations, schemas, files it writes, caches, queues |
| Where it runs | Infrastructure code, deployment workflows, release scripts, settings for each environment |
| What happens, in order | One request or command, followed from its entry point to its end |

Keep a list as you go: the part or the line, and the file that shows it. What nothing shows is a question for your report. Do not draw it.

## 3. Lay out the files

`likec4.config.json` lies beside `GLOSSARY-MAP.md`:

```json
{
  "$schema": "https://likec4.dev/schemas/config.json",
  "name": "shipping",
  "title": "Cargo shipping",
  "exclude": ["**/node_modules/**", "archive/**"]
}
```

LikeC4 puts every `.c4` file below it together as one model. Exclude whatever the glossary map leaves out, such as `archive` here.

- `architecture/specification.c4` holds the kinds.
- `architecture/<system>.c4` holds the people, the systems, the containers, where they run and the Diagrams of the whole.
- Where one application is large, put its components and their Diagrams in an `ARCHITECTURE.c4` beside its code, and add to it with `extend shipping.web { … }`. In another file, write a part's id in full.

The kinds are named after the four Levels, so that Clarity knows the Level of every Element:

```likec4
specification {
    element person {
        style { shape person }
    }
    element system
    element container
    element component
    element store {
        style { shape storage }
    }
    tag container

    deploymentNode environment
    deploymentNode node
}
```

A kind with another name, such as `store`, is given its Level by a tag on the Element.

## 4. Write the Elements

```likec4
model {
    clerk = person "Clerk" {
        description "Books cargo for customers."
    }
    carrier = system "Carrier's schedule" {
        description "Publishes the voyages a carrier sails. Another company runs it."
    }

    shipping = system "Shipping" {
        description "Books cargo and finds a way for it."

        web = container "Web server" {
            technology "Node.js"
            description "Answers the clerk's browser."

            booking = component "Booking" {
                description "Takes and changes Bookings."
                metadata {
                    module "src/booking"
                }
            }
            routing = component "Routing" {
                description "Finds the Itineraries that meet a Route Specification."
                metadata {
                    module "src/routing"
                }
            }
            booking -> routing "Asks for Itineraries from"
        }

        database = store "Database" {
            #container
            technology "PostgreSQL"
            description "Holds Bookings and Itineraries."
        }
    }

    clerk -> shipping.web.booking "Books cargo with"
    shipping.web.routing -> carrier "Reads voyages from"
    shipping.web.booking -> shipping.database "Keeps Bookings in"
}
```

- **Person**: a role someone has when they use the system, and not a job title.
- **System**: the software you describe, and each one outside it that it leans on.
- **Container**: something that runs or keeps data on its own, such as a web server, a page in a browser, a command, a job or a database. A library is not a container.
- **Component**: a part inside a container. Write one for each Module that goes into it, and name the Module's path as `module`. Where several Modules are one idea to a person who reads the Diagram, name them all on one Element: `module ["src/orders", "src/prices"]`.
- **Stop there.** No classes, no functions, no folders within a Module.
- A Module that runs in several containers is a component of each that matters to someone, each naming the same path. Leave it out of the others and say so in their description.
- What runs inside another process, such as a server that a command starts, is a component of that container and not a container.
- A dependency on nothing but types is not a Connection. Leave the `undrawn-dependency` it causes, and report it.
- Every Element has a description of one sentence that says what it does, in the model's words. Give a `technology` to what runs.
- Never write which context an Element is for. Clarity works that out from the Modules.

**Connections.** Write each from the part that asks to the part that is asked, with a label that reads as a sentence: "Clerk, books cargo with, Booking". Say what for, and not only "uses" or "calls". Connect components where you know them: LikeC4 draws the line between their containers by itself. Leave out a line between a part and what holds it.

## 5. Choose the Diagrams

Each Diagram answers one question. Write the question as its `description`. If you cannot, you do not need the Diagram.

| Diagram | How many | Question |
| --- | --- | --- |
| The system and who uses it, with the id `index` | One | Who uses this, and what does it depend on? |
| The containers | One for each system | What runs, and what does each part keep or ask for? |
| The components | One for each container that has more than two | Which part does what, and for which context? |
| Sequences | The three to six flows that explain the system best | What happens when …? |
| Deployment | One for each environment that differs | Where does each part run? |

```likec4
deployment {
    production = environment "Production" {
        host = node "Application server" {
            technology "Linux"
            web = instanceOf shipping.web
        }
        data = node "Database server" {
            database = instanceOf shipping.database
        }
    }
}

views {
    view index {
        title "Shipping and who uses it"
        description "Who uses the system, and what does it depend on?"
        include clerk, shipping, carrier
    }

    view web-components of shipping.web {
        title "Inside the web server"
        description "Which part of the web server is built for which context?"
        include *
    }

    dynamic view book-cargo {
        title "Booking cargo"
        description "What happens when a clerk books cargo?"
        clerk -> shipping.web.booking "Asks for a Booking"
        shipping.web.booking -> shipping.web.routing "Asks for Itineraries"
        shipping.web.booking <- shipping.web.routing "The Itineraries that fit"
        clerk <- shipping.web.booking "The Booking"
    }

    deployment view production {
        title "Production"
        description "Where does each part run?"
        include production.**
    }
}
```

- **Size.** Aim for five to twelve boxes, and never more than about twenty. Split a larger one by the question it answers: one Diagram for which part asks which, another for what is read and written. Leave out a part that everything uses, and say so in the description. `exclude shop.web.log` takes out a box, and `exclude shop.web.* -> shop.db` takes out lines.
- **Lines that gather.** Where a line stands for several Connections it says only how many. Give it a sentence of its own: `include clerk -> shipping with { title "Books and changes cargo with" }`.
- **Sequences.** Pick flows that cross contexts or containers, or that people get wrong. Between four and twelve Steps. Write `<-` for what comes back, and leave out replies that say nothing. The parts stand in the order they first take part, so begin with the one that starts the flow.
- **Deployment.** Software that people install runs on their machine: that is a Deployment Node too, and so are the registry and the build service it passes through when someone needs to know.
- **Ids** are short, in lower case with hyphens, and say what is shown. They end up in links, so do not change one without a reason.
- Do not write colours or positions. Clarity lays out every Diagram and lights up the context that is chosen.

## 6. Say why

A drawing shows what there is and cannot show why. Write the reasons in `ARCHITECTURE.md`: beside a context's `GLOSSARY.md` for that context, or beside `GLOSSARY-MAP.md` for the whole.

- Give the shape in a few sentences, and name the Diagram that shows it by its id in code, with a link to the `.c4` file it is in. Clarity turns the id into a link.
- Then the rules the code keeps to, what was given up for them, and what surprises people.
- Do not list the parts or the connections again. They would soon disagree with the drawing.
- Write only reasons you found in Decision Records, comments, commit messages or from a person. Never make one up. A context whose reasons nobody has written down needs no `ARCHITECTURE.md`.
- A choice being made now, between real alternatives, belongs in a Decision Record. Offer to write one.

## 7. Check it

1. `npx likec4 validate` reads every file without an error. Where LikeC4 is installed in a directory below, run it from the root as `node <directory>/node_modules/likec4/bin/likec4.mjs validate`. LikeC4 leaves out a file it cannot read and still draws the rest, so do not skip this.
2. If the model asks for the Checks `architecture` and `documents`, run `clarity check`. A Document that lies anywhere else than beside a glossary or the glossary map is listed only if `clarity.toml` includes it. If it does not, ask whether to turn them on in the front matter of `GLOSSARY-MAP.md`. If the request already asks for the architecture to be checked, that is the answer. With nobody to ask, leave the front matter as it is and say so.
3. Take each finding in turn. `undrawn-dependency` is a line you missed, or a dependency the code should not have: find out which. `module-without-element` is a Module that goes into nothing you drew. Never add a line only to clear a finding.
4. Look at every Diagram, with `clarity serve`, under **Architecture**. Is each label readable, and does each picture answer its question? If you cannot see pages, say in your report that nobody has looked.
5. Go back to your list. Every Element and Connection has a file that shows it.

## 8. Keep it in step

When the software has changed and the Architecture Model has not, start from the change and not from a blank page. See what changed since the `.c4` files last did, in the repository's history, and go through this table.

| What changed | What to bring into line |
| --- | --- |
| A Module was added, moved, renamed or removed | The Module Map first, with `clarity-modularise`. Then `module` on its Element |
| One Module began or ceased to use another | The Connection between their Elements, and any Sequence Diagram that passes through it |
| A program, a job, a store or an outside service came or went | Its container or system, the Diagram of the containers, and the Deployment Diagram |
| Something runs somewhere else | The deployment, and nothing in the model |
| A flow works differently | Its Sequence Diagram |
| A term was renamed | Every title, description and label that uses it |
| The reasons changed | `ARCHITECTURE.md`, and a new Decision Record. Leave the old one's text as it is, and mark it superseded |

Take out what is gone. A Diagram that shows what used to be there is worse than none.

## 9. Report

- The Diagrams, each with the question it answers.
- What you could not find in the repository, as questions for the team.
- Every finding that is left, in plain words, with what would settle it.
- What the drawing shows about the architecture itself: a context spread over several containers, a part that everything depends on, a line that runs against the Context Map. Report it. Do not tidy the drawing to hide it.
- Whether LikeC4 was added, and which Checks are on.
- Whether anyone has looked at the pictures.

Commit as the repository's own rules say, with the architecture apart from any change of code.
