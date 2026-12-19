---
title: Explore a proposed term
description: Follow a proposal from an agent, check the definition against its neighbours and see how it changed over time.
---

When an agent proposes a new term, start by asking where it belongs and which existing meanings it would change. The **Geographic Map View** keeps the model beside the definition as you follow those questions. Contour lines form plateaus around the bounded contexts. By default, the outer outlines and internal divisions stay fixed when you fold or unfold one of them.

## Try a review

1. Open [Geographic Map View in Clarity’s model](/Clarity/examples/clarity/#/explore?term=exploration/geographic-map-view&panel=review). The proposed definition appears beside the term on the map. In a local project, run `clarity serve` and open **Review** at the top right.
2. Read **Directly related**. Follow **Model Map** to see what the view shows. Hover over a term on the map for a quick definition, or select it to examine its own connections. Choose **Return to proposal** to pick up where you left off.
3. Select the **Exploration** heading. Under **Connections**, open **Viewing** to see what it supplies. A path on the map represents a relation between terms. A context can also have a declared dependency without a path. The **Context Map** under **Map preferences** lists these dependencies and external systems.
4. Choose a term and open **Timeline** in the bottom toolbar. Hover over a point for the change and date. Switch from **Term lifetime** to **Model history** to compare it with the rest of the model.

In **Proposed terms**, expand **Sentences** to check how the proposal relates to other terms. Write a note under **Feedback for an agent** and use **Copy feedback** to copy the definition and your note. Drafts last while this map is open. **Skip** moves a proposal to the end of this review. **Previous** and **Next proposal** move through the queue without changing any term’s status.

Use **Copy link to selection** to share a precise starting point with someone who can open the same site. For example, an agent can append `#/explore?term=exploration/geographic-map-view&panel=review` to the site address. A Domain Owner decides what to accept. Edit the glossary in the repository to record that decision.

## Switch between Map and Page

Choose **Page** in the map navigation to read the selected term or bounded context on its own page. For a group, the page opens at its heading within the bounded context. The page icon beside the name in **Details** does the same thing. On a phone, open the navigation at the top left to find the switch.

Choose **Map** in the page header to locate the same item on the map. With nothing selected, switching between views takes you between the whole landscape and the **Context Map**.

## Read the map

The [Clarity model](/Clarity/examples/clarity/) opens with every context folded. The [cargo shipping model](/Clarity/examples/cargo/) opens on the proposed **Misdirection Alert** in **Tracking**. Drag to pan. Scroll vertically or pinch to zoom at the pointer, or drag the zoom slider. Select the percentage to return to 100%.

- **Bounded Context Boundaries** are blue outlines. **Group Boundaries** follow shallow valleys marked with ochre dashes. The contour lines curve around the higher ground on either side.
- Folded contexts show as much of their introduction as fits. Hover over a context name or reach it by keyboard for the full introduction and counts. Choose a name to read its details. Use the adjacent plus or minus to unfold or fold the region without moving its neighbours.
- **Auto** changes the level of detail as you zoom. Select a heading or Relation to fit its contents on screen. The plus and minus controls keep the camera in place. Use **Previous map view** to return to the earlier zoom and folds. Choose **Domain**, **Group** or **Terms** to hold a level. After expanding or folding individual regions, **Reset folds** restores the selected level at the same position and zoom. On a phone these controls are under **Map options**.
- Click empty map space or press **Escape** to clear the selection and close the information panel without moving the map.
- Press **Shift+F** to centre the selection at the current zoom. Use **F** to toggle Focus. The selected term, its direct neighbours, and the Relations between them stay prominent. Selecting a group or bounded context keeps its terms and their incoming and outgoing Relations prominent. Other terms and Relations appear as non-interactive ghosts. You can also choose **Explore neighbours** in a term’s details. With a Relation selected, Focus shows its label and the two connected Terms.
- Use **Navigation depth** above the tree to list bounded contexts, groups, or terms. Type in **Filter** or press **/** to focus it. Matching branches expand as you type. Clearing the filter restores the previous tree expansion.
- Use the eye beside a context to grey it out and hide its relations. Its contents stay in place and cannot be selected. Use the eye again to restore it, or **Show all** to restore every context.
- Under **Map preferences**, set **Hidden contexts** to **Ghosts** (the default) or **Remove** to clear them from the map completely.
- **Bundled Relations** share a path between the same two bounded contexts. Each relation retains its own direction and endpoints. Hover anywhere on a shared path to preview its Sentences. Use **Tab** and **Shift+Tab** to move between them, then **Enter** to select one. Select it and choose **Focus on this Relation** to isolate one of them.
- Every relation runs from the term that states it to the term it points at. An arrowhead marks the term pointed at, and chevrons along the path point the same way. Point at a relation or select it and dashes move along its path in that direction. A path shared by relations that run both ways has an arrowhead at each end.
- Select a circular arrow at the edge of the map to see the connected terms beyond the screen. In **Map preferences** you can turn off **Bundled Relations**. The same preferences let you choose which relations and labels appear. Choose **Changes** in the toolbar to highlight changes. Select a relation's path or label to read it as a sentence in the panel, with where it is stated.

[Inspect Exploration](/Clarity/examples/clarity/#/explore?context=exploration) for the terms that describe this interface.

## Try different Term cards

Open **Map preferences** and expand **Term cards**. Each option starts off. The map remembers your choices for this model in the current tab. Changing a preference can resize the map. By default, opening a row on a card keeps the surrounding terms in place.

- **Show Term Kinds** adds a symbol and a name for each Kind, including Concept for a term with no Kind specified.
- **Show identifiers on Entities** puts a Value on the Entity that **is identified by** it. In the [shipping example](/Clarity/examples/cargo/#/explore?term=booking/cargo&panel=term&focus=1), choose the key beside Tracking ID on Cargo. The Value has its own definition, Timeline and incoming path from Tracking Query.
- **Fold types** groups terms that say `_Is a_` under the term they name. Try [Model Change](/Clarity/examples/clarity/#/explore?term=history/model-change&panel=term&focus=1) and select the count to expand or collapse its types. Faint dashed outlines mark the original positions of folded terms. Hover over an outline or focus it with the keyboard to highlight the parent. Select the outline or choose the child from the tree to reveal it.
- **Fold states** does the same for `_State of_`. Expanding the row opens the regions containing the states, including those in other bounded contexts.
- **Reclaim space for folded Terms** clears the faint outlines and rearranges the map around the remaining terms. Groups with no remaining terms disappear from the map and stay available in the tree. Expand the row to bring them back. The row stays under your pointer as the surrounding map moves. This option also reclaims the original space of Values shown inside Entity cards.
- **Show component Values** recognises an Entity that **is composed of** a Value or a Value that **is part of** an Entity.
- **Preview single Values with “has”** also shows Values an Entity has exactly one or at most one of. For example, Cargo has exactly one Route Specification. This preview makes no claim about ownership.

With the default animation, types and states fly out from their parent row to fill the faint outlines or take their places in the rearranged map. Fold the row to draw them back in. The map respects your motion preferences.

These preferences work with ordinary glossary entries. For example, Cargo in Booking uses the following Relation.

```markdown
- _is identified by_: exactly one **Tracking ID**
```

Identifiers and components stay separate when they cross a bounded context boundary or have more than one possible parent. The map keeps paths to the original terms. The Page View, glossary and exported model are unchanged by the preferences.
