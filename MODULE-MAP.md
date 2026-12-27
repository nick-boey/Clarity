# Modules

## Packages

- [Domain Modelling](packages/model) `domain` for **Domain Modelling**: What a Domain Model is made of, the Orders its Terms are read in, and what a Translator and a Writer have to give.
- [Authoring](packages/authoring) `domain` for **Authoring**: Reads the Glossary Format into the Clarity Domain Model, and writes a change back into the Glossaries.
- [History](packages/history) `domain` for **History**: Reads the Revisions from Git, works out the Model Changes and Lineages, and keeps them in the History Store.
- [Architecture](packages/architecture) `domain` for **Architecture**: Reads the Module Map, the Architecture Model, the Documents and the Decision Records.
- [Checking](packages/checking) `domain` for **Checking**: Applies the Rules to a Domain Model, runs the Checks on what follows it, and gives the Findings.
- [Viewing](packages/viewing) `domain` for **Viewing**: Reads Term Relationships and Model Changes back as Sentences, and draws Mermaid from the model, for every View.
- [Stewardship](packages/stewardship) `domain` for **Stewardship** (People and agents, Deciding what a word means, Skills): Holds what every Skill shares and the Standing Instructions, puts the Skills into a Repository, and tests how well an Agent follows them.
- [Skills](skills) `domain` for **Stewardship** (Skills): The Skills themselves, each a written procedure that an Agent follows.

## Applications

- [Command line](apps/cli) `host` for **Viewing**: Puts the others together, runs each command, prints the JSON View and starts the Site.
- [Site server](apps/site) `adapter` for **Viewing**: Sends the Site to the browser, watches the model's files, and writes to them in Edit Mode.
- [Site pages](apps/site/web) `client` for **Viewing**: Draws the Page View and every other page of the Site, and is where a person edits.
- [Geographic map](apps/site/web/geographic) `domain` for **Map Geography**, **Visibility**: Settles where each boundary and Crossing lies on the Geographic Map View and what is visible at each Level of Detail, and draws it.

## Publishing

- [Build and release](scripts) `host`: Builds the package that people install, and checks that a version is ready to be released.
- [Documentation website](website) `host`: Builds the documentation, with a copy of the Site beside it for each example.
