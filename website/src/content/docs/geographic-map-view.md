---
title: Explore a proposed term
description: Follow a proposal from an agent, check the definition against its neighbours and see how it changed over time.
---

When an agent proposes a new term, start by asking where it belongs and which existing meanings it would change. The **Geographic Map View** keeps the model beside the definition as you follow those questions. Contour lines form plateaus around the bounded contexts. The outer outlines and internal divisions stay fixed when you fold or unfold one of them.

## Try a review

1. Open [Geographic Map View in Clarity’s model](/Clarity/examples/clarity/#/explore?term=exploration/geographic-map-view&panel=review). The proposed definition appears beside the term on the map. In a local project, run `clarity serve` and open **Review** at the top right.
2. Read **Directly related**. Follow **Model Map** to see what the view shows. Hover over a term on the map for a quick definition, or select it to examine its own connections. Use the back arrow at the top of the information panel to return.
3. Select the **Exploration** heading. Under **Connections**, open **Viewing** to see what it supplies. A path on the map represents a relation between terms. A context can also have a declared dependency without a path. The **Context Map** under **Map preferences** lists these dependencies and external systems.
4. Choose a term and open **Timeline** in the bottom toolbar. Hover over a point for the change and date. Switch from **Term lifetime** to **Model history** to compare it with the rest of the model.

Use **Copy link to selection** to share a precise starting point with someone who can open the same site. For example, an agent can append `#/explore?term=exploration/geographic-map-view&panel=review` to the site address. A Domain Owner decides what to accept. Edit the glossary in the repository to record that decision.

## Switch between Map and Page

Choose **Page** in the map navigation to read the selected term or bounded context on its own page. For a group, the page opens at its heading within the bounded context. The page icon beside the name in **Details** does the same thing. On a phone, open the navigation at the top left to find the switch.

Choose **Map** in the page header to locate the same item on the map. With nothing selected, switching between views takes you between the whole landscape and the **Context Map**.

## Read the map

The [Clarity model](/Clarity/examples/clarity/) opens with every context folded. The [cargo shipping model](/Clarity/examples/cargo/) opens on the proposed **Misdirection Alert** in **Tracking**. Drag to pan. Scroll or pinch to zoom at the pointer, or drag the zoom slider. Select the percentage to return to 100%.

- **Bounded Context Boundaries** are blue outlines. **Group Boundaries** follow shallow valleys marked with ochre dashes. The contour lines curve around the higher ground on either side.
- Choose a name to read its details. Use the adjacent plus or minus to unfold or fold the region without moving its neighbours.
- **Auto** changes the level of detail as you zoom. Choose **Domain**, **Group** or **Terms** to hold a level. After expanding or folding individual regions, **Reset folds** restores the selected level at the same position and zoom. On a phone these controls are under **Map options**.
- Press **Escape** to clear the selection and close the information panel without moving the map.
- Press **Shift+F** to centre the selection at the current zoom. Use **F** to toggle Focus. The selected term, its direct neighbours, and the Relations between them stay prominent. Other terms and Relations appear as non-interactive ghosts.
- Use **Navigation depth** above the tree to list bounded contexts, groups, or terms. Type in **Filter** or press **/** to focus it. Matching branches expand as you type. Clearing the filter restores the previous tree expansion.
- Use the eye beside a context to grey it out and hide its relations. Its contents stay in place and cannot be selected. Use the eye again to restore it, or **Show all** to restore every context.
- Under **Map preferences**, set **Hidden contexts** to **Ghosts** (the default) or **Remove** to clear them from the map completely.
- **Bundled Relations** share a path between the same two bounded contexts. Each relation retains its own direction and endpoints.
- Every relation runs from the term that states it to the term it points at. An arrowhead marks the term pointed at, and chevrons along the path point the same way. Point at a relation or select it and dashes move along its path in that direction. A path shared by relations that run both ways has an arrowhead at each end.
- Select a circular arrow at the edge of the map to see the connected terms beyond the screen. In **Map preferences** you can turn off **Bundled Relations**. The toolbar lets you show all relations, only those of the selection or none, show all relation labels, or highlight changes. Select a relation's path or label to read it as a sentence in the panel, with where it is stated.

[Inspect Exploration](/Clarity/examples/clarity/#/explore?context=exploration) for the terms that describe this interface.
