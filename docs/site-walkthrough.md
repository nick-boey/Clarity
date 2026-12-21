# Page View walkthrough

[CTY-5](https://linear.app/northrop-digital/issue/CTY-5), [CTY-29](https://linear.app/northrop-digital/issue/CTY-29) · Completed walkthrough

The Geographic Map View sets the visual direction. Both views share the model name, view switch, search field, Selection heading, Term details, proposal text and History. Page View keeps linked reading pages and labelled diagrams. Map keeps the camera, folds and level of detail.

Run `npm run serve -- --model examples/cargo-shipping` and open `#/overview`. For the larger runs, `node scripts/large-model.ts` prints a temporary Git directory. Pass that directory as the model. Add `--empty` to the generator for 704 Terms without Relations. The mixed example has 705 Terms across 16 Bounded Contexts, an intentional Error, Warnings and proposals. Both have 500 Revisions. All pictures use Cargo Shipping or generated data.

## Decisions for the walkthrough

The Domain Owner confirmed all ten steps. The compact header keeps navigation, the view switch and search visible while reading. [Source on a phone](screenshots/walkthrough/phone-source.png) wraps line 65 over seven lines. The [larger model on a phone](screenshots/walkthrough/phone-large.png) keeps both definitions and the Source shortcut in view. [Commit details](screenshots/walkthrough/history-commit.png) reveal the author, subject and hash independently for each Revision. The [timeline on a phone](screenshots/walkthrough/phone-history.png) shows seven days. [Picking Slip](screenshots/walkthrough/history-slip.png) has three Revisions across a rename and a move. See [the single use of requires among 481 Relations](screenshots/walkthrough/large-verbs-filtered.png), [Booking on a phone](screenshots/walkthrough/phone-verbs.png) and [a Revision with 1,217 changes](screenshots/walkthrough/large-expanded.png). See the [definition-only search](screenshots/walkthrough/search-only.png), [expanded definition matches](screenshots/walkthrough/search-definitions.png) and [Verbs without Relations](screenshots/walkthrough/empty-verbs.png).

Compare the [44-Term Orders context](screenshots/walkthrough/large-context.png), [expanded Glossary diagram](screenshots/walkthrough/glossary-open.png), [Sentence History](screenshots/walkthrough/sentence-history.png), [Sentences without Relations](screenshots/walkthrough/empty-sentences.png), [expanded Neighbourhood and History](screenshots/walkthrough/term-open.png), [two open proposals](screenshots/walkthrough/proposal.png), [Review on a phone](screenshots/walkthrough/phone-review.png) and [Order Expiry comparison](screenshots/walkthrough/large-term.png).

## Overview

`#/overview` · [CTY-54](https://linear.app/northrop-digital/issue/CTY-54), [CTY-56](https://linear.app/northrop-digital/issue/CTY-56)

Start as a Domain Owner. What business does this model describe, and which words need a decision?

The count above the summary leads to six proposals. The other counts jump past the diagram to the context table and Relationships.

![Cargo Shipping — Overview](screenshots/walkthrough/overview.png)

[The 16-context example has a tall Context Map. The links above it skip the diagram.](screenshots/walkthrough/large-overview.png)

Agreed on 18 December 2026 — Keep the domain summary above the Context Map.

## Bounded Context

`#/context/tracking` · [CTY-54](https://linear.app/northrop-digital/issue/CTY-54), [CTY-30](https://linear.app/northrop-digital/issue/CTY-30)

Open Tracking and find its proposal above the tabs. Switch to Neighbours to see what crosses each boundary.

Language opens first. Choose Glossary or Sentences, visit Neighbours, then return to Language. Your reading choice is preserved.

![Cargo Shipping — Bounded Context](screenshots/walkthrough/context.png)

[Tracking · Neighbours on the Context Map](screenshots/walkthrough/neighbours.png)

Agreed on 18 December 2026 — Put Language and Neighbours in tabs beneath the summary.

## Glossary and Sentences

`#/context/tracking?at=language` · [CTY-30](https://linear.app/northrop-digital/issue/CTY-30), [CTY-33](https://linear.app/northrop-digital/issue/CTY-33)

Open Diagram beside Delivery, then collapse it. Switch to Sentences and choose History beside the first Sentence.

History reveals the date, author, Revision and source. Select the file reference to read the original line. Enter and Space operate both controls.

![Cargo Shipping — Glossary and Sentences](screenshots/walkthrough/glossary.png)

[Tracking · Sentences in the Delivery Group](screenshots/walkthrough/sentences.png)

Agreed on 18 December 2026 — Start Glossary diagrams collapsed and reveal Sentence provenance on demand.

## Term

`#/term/tracking/misdirection-alert` · [CTY-52](https://linear.app/northrop-digital/issue/CTY-52), [CTY-53](https://linear.app/northrop-digital/issue/CTY-53), [CTY-33](https://linear.app/northrop-digital/issue/CTY-33)

Find what produces a Misdirection Alert. Open History for the Sentence, then expand Diagram below it.

The proposed decision sits below the definition. Compare Delivery, where all eight Sentences are visible before opening the diagram.

![Cargo Shipping — Term](screenshots/walkthrough/term.png)

[Tracking · Delivery with eight Relations](screenshots/walkthrough/term-delivery.png)

Agreed on 18 December 2026 — Keep Sentences visible, start Diagram collapsed, show History on demand and separate the outstanding decision from the definition.

## Review

`#/review` · [CTY-52](https://linear.app/northrop-digital/issue/CTY-52), [CTY-30](https://linear.app/northrop-digital/issue/CTY-30)

Open Misdirection Alert alongside Consignee. Switch to Warnings and back, then follow Open term to compare the decision.

Cargo Shipping has 17 items across five tabs. Review opens on Errors when present. Otherwise the first populated category opens. Switching tabs keeps your open proposals.

![Cargo Shipping — Review](screenshots/walkthrough/review.png)

[The generated model deliberately refers to Missing Authorisation. Opening the Finding reveals the exact line.](screenshots/walkthrough/large-review.png)

Agreed on 18 December 2026 — Show category counts on tabs, open the first proposal, let each expand independently and use the same decision section as the Term page.

## Search

`#/search?q=Cargo` · [CTY-50](https://linear.app/northrop-digital/issue/CTY-50)

Expand Tracking ID, then open In definitions. Search for “assigned to it” to see a definition-only match.

Cargo opens in full. The 47 definition matches start collapsed. If only definitions match, their section opens and highlights the phrase.

![Cargo Shipping — Search](screenshots/walkthrough/search.png)

[The Order search separates names from other matches across 705 Terms.](screenshots/walkthrough/large-search.png)

Agreed on 18 December 2026 — Collapse definition matches when stronger results exist. Open exact Term matches in full and show expandable previews for longer results.

## Verbs

`#/verbs` · [CTY-55](https://linear.app/northrop-digital/issue/CTY-55), [CTY-30](https://linear.app/northrop-digital/issue/CTY-30)

Search for produces. Choose Booking under Bounded Context, then open History on the first Sentence.

Cargo Shipping uses 43 Verbs across 81 Relations. The most used Verb, “has”, opens first. Filtering produces to Booking narrows six uses to two.

![Cargo Shipping — Verbs](screenshots/walkthrough/verbs.png)

[All six uses of produces across five Bounded Contexts.](screenshots/walkthrough/verb-produces.png)

Agreed on 18 December 2026 — Expand Verbs independently, search by Verb, sort by usage or alphabetically, and filter by originating Bounded Context. Show History on demand.

## History

`#/history` · [CTY-32](https://linear.app/northrop-digital/issue/CTY-32), [CTY-31](https://linear.app/northrop-digital/issue/CTY-31)

Choose Show large example and open the prototype. Select All dates, clear the filters and search for Picking Slip. Expand Commit details on the move to Picking.

History starts with the latest 30 days ending at the most recent Revision. The timeline and results follow the dates, Bounded Context, Group and Term filters. Each Revision leads with matching Model Changes.

![Cargo Shipping — History](screenshots/walkthrough/history.png)

[Order Fulfilment · Orders › Completion › Order Expiry · 9–15 April 2025](screenshots/walkthrough/history-scoped.png)

Agreed — Show commit details on demand. Keep dates, matching changes and the reason for any Unreadable Revision visible.

## Timeline and Source

`#/term/tracking/misdirection-alert?at=source` · [CTY-53](https://linear.app/northrop-digital/issue/CTY-53), [CTY-33](https://linear.app/northrop-digital/issue/CTY-33)

Read the wrapped definition on line 65. In the large example, follow View History for Order Expiry to explore earlier changes.

Working Copy changes appear first and count towards the five shown. The History link selects the Term across all dates, including earlier names and incoming Relations. Source opens on demand and preserves line numbers and highlighting.

![Cargo Shipping — Timeline and Source](screenshots/walkthrough/timeline.png)

[Order Expiry · Five of 499 changes, with Source immediately below.](screenshots/walkthrough/large-timeline.png)

Agreed — Show the five latest changes, link to History filtered to the Term and wrap Source lines by default.

## Phone and Map

`#/term/tracking/misdirection-alert` · [CTY-51](https://linear.app/northrop-digital/issue/CTY-51), [CTY-34](https://linear.app/northrop-digital/issue/CTY-34)

Scroll down to Source, then back up. Open the navigation menu and press Escape. Switch to Map and use Page in Details to return to the same Term.

At 375 pixels wide, the model name folds away on the way down. Search, navigation and the view switch stay visible. Scrolling up or opening navigation restores the model name. Both views show the definition and proposal on the first screen.

![Cargo Shipping — Phone and Map](screenshots/walkthrough/phone.png)

[Misdirection Alert in the Geographic Map View at 375 pixels.](screenshots/walkthrough/map.png)

Agreed — Collapse the model row on downward scroll. Label the link in Map Details with the page icon and the word Page.

## Checks and follow-up

- **High priority** — [CTY-51](https://linear.app/northrop-digital/issue/CTY-51), [CTY-52](https://linear.app/northrop-digital/issue/CTY-52) cover phone navigation and bringing incoming Relations into view. [Expanded navigation](screenshots/walkthrough/phone-menu.png) shows the navigation control and available destinations.
- **Medium priority** — [CTY-11](https://linear.app/northrop-digital/issue/CTY-11), [CTY-29](https://linear.app/northrop-digital/issue/CTY-29), [CTY-30](https://linear.app/northrop-digital/issue/CTY-30), [CTY-32](https://linear.app/northrop-digital/issue/CTY-32), [CTY-34](https://linear.app/northrop-digital/issue/CTY-34), [CTY-50](https://linear.app/northrop-digital/issue/CTY-50), [CTY-53](https://linear.app/northrop-digital/issue/CTY-53), [CTY-54](https://linear.app/northrop-digital/issue/CTY-54), [CTY-55](https://linear.app/northrop-digital/issue/CTY-55), [CTY-56](https://linear.app/northrop-digital/issue/CTY-56) cover the examples, walkthrough, empty states, History, accessibility, Search, Timeline, proposals, Verbs and tall diagrams. The mixed overview was 5,048 pixels tall at 1,280 × 830. The counts now jump over the diagram. The [empty Review](screenshots/walkthrough/empty-review.png) groups 16 Findings into a single disclosure. [History](screenshots/walkthrough/large-history.png) lists the newest Revisions first. The timeline starts with the latest 30 days. All dates shows the first 50 before Show all. Scroll, use the arrow keys or enter dates. Bounded Context, Group and Term follow current membership. Selecting a Term includes incoming Relations. The Working Copy appears when the range includes the latest Revision.
- **Low priority** — [CTY-33](https://linear.app/northrop-digital/issue/CTY-33) covers Relation dates. The incoming Relation on Misdirection Alert points to 5b7f764, dated 2026-12-16.
- **Keyboard** — Tab to Skip to page or navigation. Enter opens a context and its proposal. / focuses Search. Enter opens the first matching Term. Escape dismisses the phone menu and returns focus. A Group link and the Map control return to the same Group. The phone test uses keyboard activation.
- **Coverage** — `npm run test:site` exercises Page View on both bundled models, unavailable History, live reload, a failed read and recovery, selection changes, diagrams and the generated History. The axe checks cover Cargo Shipping pages in light at 1,280 px and dark at 375 px. No human screen-reader session was performed.
- **Still open** — [CTY-31](https://linear.app/northrop-digital/issue/CTY-31) is a separate change to History transfer. This prototype delays building long lists in the browser. The server still sends the full History.
