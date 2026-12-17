---
title: Explore a proposed term
description: Follow a proposal from an agent, check the definition against its neighbours and see how it changed over time.
---

When an agent proposes a new term, start by asking where it belongs and which existing meanings it would change. Clarity’s **Standard View** keeps a map beside the definition as you follow those questions.

## Try a review

1. Open [Standard View in Clarity’s model](/Clarity/examples/clarity/#/explore?term=exploration/standard-view&panel=review). The proposed definition appears beside the term on the map. In a local project, run `clarity serve` and open **Review** at the top right.
2. Read **How it relates**. Follow **Model Map** to see what the view shows. Hover over a term for a quick definition, or select it to examine its own connections. Use the back arrow in the panel to return.
3. Select the **Exploration** heading. Under **Connections**, open **Viewing** to see what it supplies. A path on the map represents a relation between terms. A context can also have a declared dependency without a path. The **Context Map** under **View settings** lists these dependencies and external systems.
4. Choose a term and open **Term timeline** in the bottom toolbar. Hover over a point for the change, date and author. Switch from **Term lifetime** to **Model history** to compare it with the rest of the model.

Use **Copy link to selection** to share a precise starting point with someone who can open the same site. For example, an agent can append `#/explore?term=exploration/standard-view&panel=review` to the site address. A Domain Owner decides what to accept. Edit the glossary in the repository to record that decision.

## Read the map

The [Clarity model](/Clarity/examples/clarity/) and [cargo shipping model](/Clarity/examples/cargo/) start with every context folded. Drag the map or scroll to move. Pinch or hold Ctrl and scroll to zoom. On a phone, use the menu at the top left to search.

- **Blue borders** mark bounded contexts. **Ochre dashes** divide groups inside a context.
- Choose a name to read its details. Use the adjacent plus or minus to unfold or fold the region without moving its neighbours.
- Change the navigation depth to list groups or terms. The eye beside a context hides it. **Fit entire model** brings all contexts back.
- Select a circular arrow at the edge of the map to see the connected terms beyond the screen. In **View settings** you can separate bundled routes, show all route labels or highlight changes.

[Inspect Exploration](/Clarity/examples/clarity/#/explore?context=exploration) for the six terms that describe this interface.
