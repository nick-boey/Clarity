# The architecture of Architecture

This context reads what a team wrote about its software, and draws none of it.
`check-the-code` in [the command line](../../apps/cli/ARCHITECTURE.c4) shows when it is asked.

- **LikeC4 reads its own language.** Clarity runs the LikeC4 that the team has installed, as a process of its own, and takes the model from it as JSON.
- **LikeC4 is asked twice.** It leaves out a file it cannot read and still ends without an error. So while one process exports the model, a second says what could not be read. Otherwise a Diagram could lack a part and nobody would know.
- **Its layout and its drawings are not used.** The Site draws every Diagram itself, which keeps each box a real link and lets the picture follow light and dark.
- **One plain form stands between LikeC4 and the rest.** A View and a Check need to know only that, whatever a team writes its architecture in.
- **That form and the reading of a Module Map open no file**, so the browser can use the one and a test can hand a text to the other.
- **HTML in a Document is never passed on.** Its words are kept and its tags are not, so no file can put anything into a page.

Reading an Architecture Model takes seconds, which surprises people.
The Site therefore reads it only when a page asks, and pages that ask at the same time share one answer.

[The architecture of Clarity](../../ARCHITECTURE.md) has the rules for the whole.
