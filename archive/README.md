# Archive

How the Glossary Format was chosen.
Nothing here is used by Clarity any more.

Five ways of storing the same domain model on disk were built and compared: YAML, Context Mapper Language, `GLOSSARY.md` with relations, `GLOSSARY.md` with Mermaid, and `GLOSSARY.md` with LikeC4.
[The assessment](assessment.md) is the comparison and its recommendation, and records the decisions the owner made afterwards.
[`prototypes/`](prototypes/CONTRACT.md) holds each prototype as it was built: the example model in that format, the code that read it, and its findings.

The prototypes shared a core that has since been reorganised into `packages/` and `apps/`, so they no longer run from this directory.
To run them, check out commit `6f9c856`, the last one in which they did, and follow the README there.

The format that came out of this is specified in [`docs/glossary-format.md`](../docs/glossary-format.md).
It differs from prototype 02 in two ways, both listed at the end of that document.
The example model lives on, in the current format, in [`examples/cargo-shipping`](../examples/cargo-shipping/README.md).
