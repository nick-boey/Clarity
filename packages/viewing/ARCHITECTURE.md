# The architecture of Viewing

This package writes Sentences, and the command line and the Site show them.
`site` in [the Site](../../apps/site/ARCHITECTURE.c4) shows what runs in the browser, and `open-the-site` how a page follows the files.

- **The browser runs the same code as the command line.** The Site imports this package and Domain Modelling unchanged, so a Term Relationship reads the same in both. That is why neither may use anything that only Node has.
- **The Site is for the person at this machine.** It listens on this machine's own address unless told otherwise, and Edit Mode works only there.
- **An edit is refused rather than merged.** `edit-a-term`, in [the Site](../../apps/site/ARCHITECTURE.c4), shows it. An edit carries the state of the files it was made on, and is refused if they have changed since or if it would bring a new Error.
- **An edit is saved whole.** Every new file is written beside the old one before any takes its place, and those already replaced are put back if one fails.
- **A failed read does not empty the page.** The Site keeps the last model that could be read, and says what went wrong.
- **The Site draws its own pictures.** Each box is then a real link, and the picture follows light and dark.

The code for Map Geography and Visibility is not beside their Glossaries, in this package.
It lies with the Site, in `apps/site/web/geographic`.

[The architecture of Clarity](../../ARCHITECTURE.md) has the rules for the whole.
