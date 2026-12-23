# Open questions: a prototype

`clarity-review` writes what a Domain Owner leaves open under `## Open questions`, and Clarity does not read it. So `clarity term` shows a definition as settled when its glossary says, further down, that part of it is not.

This tries three ways of writing a question so that Clarity can read it. Nothing in Clarity uses it, and the format, the model and the Skills are unchanged.

## Try it

```sh
P=prototypes/open-questions
node $P/clarity.ts section questions --model $P/examples/section
node $P/clarity.ts beside term Transshipment --model $P/examples/beside
node $P/clarity.ts record serve --model $P/examples/record
node --test $P/questions.test.ts
```

The first word is the way the questions are written. After it every `clarity` command works, on any model. `questions [context]` is added, and lists them by who can answer. `term` shows the open questions about a term, or that name it, under its definition. Each is also a Note, `open-question`, which `lint` and the Site show with no change to either.

## The three ways

**`section`** reads the list that is written today. A question may also be about a relationship, stated or not, and may say who is asked.

```markdown
## Open questions

- **Minimum Connection Time**: how long it is, and whether every port has the same one.
- **Leg** -> **Voyage**: whether a **Leg** goes on being one when its ship is swapped for another.
  - _Asked of_: Voyage Scheduling
```

**`beside`** puts the question under the term, or indented under the relationship, that it is about.

```markdown
**Leg**: One stretch of an **Itinerary** on which the cargo stays aboard one **Voyage**.
- _is sailed on_: exactly one **Voyage** (Voyage Scheduling)
  - _Question_: whether a **Leg** goes on being one when its ship is swapped for another.
```

**`record`** keeps every question of the model in a `QUESTIONS.md` beside the map, answered ones included.

```markdown
## Does a Leg go on being one when its ship is swapped for another?

- _About_: **Leg** (Routing) -> **Voyage** (Voyage Scheduling)
- _Asked of_: Voyage Scheduling
- _Answer_: It does not. (Only once it is settled.)
```

| | `section` | `beside` | `record` |
| --- | --- | --- | --- |
| Reads questions already written by `clarity-review` | yes | no | no |
| A Clarity without this feature | ignores it | reports Errors | ignores it |
| Seen by someone reading the term in the file | no | yes | no |
| About a relationship the model states | yes | yes | yes |
| About one it does not state | yes | only in the question's words | yes |
| About several terms at once | yes | no | yes |
| Stays with its term when the term is moved | no | yes | no |
| Keeps the answer | no, Git does | no, Git does | yes |

## What it does not do

- A question is not part of the Domain Model here, so `history` and `comparison` do not see one asked or settled.
- `clarity rename` does not reword a question. It lists the line as left alone, and a `dangling-question` Warning then says that the question's subject is not a term.
- In `section`, a question in a file that holds nested contexts is read as the file owner's. Name a nested context's term with the context in brackets.
- An Outside Term that only a question uses is still reported as unused.

- `lint` and the Site attach a question to the first term it is about. Only `term` also shows it on the other end of the relationship and on the terms it names. The Site prints the bold names with their asterisks.

## The words

"Open question", "asked of" and "answer" are not terms of Clarity's own model. They are used here to try the idea, and are for a Domain Owner to accept, change or refuse before any of this is built.
