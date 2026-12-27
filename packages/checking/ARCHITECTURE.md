# The architecture of Checking

A Rule tests a model against itself, and a Check tests something outside it against the model.
`check-the-model` and `check-the-code` in [the command line](../../apps/cli/ARCHITECTURE.c4) show one of each.

- **The two are kept apart.** `clarity lint` reads no code, and `clarity check` runs only the Checks that the model's own files ask for.
- **A Check needs no compiler.** It takes names, declared types and what a project refers to from the text. That makes it work for many languages, and what was given up is certainty: a name is evidence and not proof. A Finding about how the code is split is therefore a Warning at most.
- **The Architecture Model is compared with the code only through the Module Map.** A change is then made once, at the highest place it belongs: the domain, then the Modules, then the Architecture Model.
- **A Check is carried out behind a Port.** A team can add one of its own beside those built in, and several may carry out one Check.

[Checks](../../docs/checks.md) lists what each one gives and what it cannot tell.
[The architecture of Clarity](../../ARCHITECTURE.md) has the rules for the whole.
