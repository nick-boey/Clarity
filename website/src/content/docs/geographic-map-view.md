---
title: Explore a proposed term
description: Follow a proposal from an agent, check the definition against its neighbours and see how it changed over time.
---

When an agent proposes a new term, start by asking where it belongs and which existing meanings it would change. The **Geographic Map View** keeps the model beside the definition as you follow those questions. Contour lines form plateaus around the bounded contexts. Zooming keeps the landscape fixed. Term Relationships connect Terms inside a context. Crossings summarise what goes beyond its boundary.

## Try a review

1. Open [Geographic Map View in Clarity’s model](/Clarity/examples/clarity/#/explore?term=viewing/geographic-map-view&panel=review). The proposed definition appears beside the term on the map. In a local project, run `clarity serve` and open **Review** at the top right.
2. Read **Directly related**. Follow **Model Map** to see what the view shows. Hover over a Term to highlight its connections. Double-click it to read its definition. Choose **Return to proposal** to pick up where you left off.
3. Select the **Viewing** heading. Select the solid **Domain Modelling** bubble on the boundary. Select an Outside Term to see which Terms in Viewing connect to it. Under **Connections**, open **Domain Modelling** and choose **Show what crosses** to read the Context Relationship, with every Crossing Relationship and Crossing Mention in each direction. The **Context Map** under **Map preferences** lists every Context Relationship and external system.
4. Choose a term and open **Timeline** in the bottom toolbar. Click a point for the change and date. Switch from **Term lifetime** to **Model history** to compare it with the rest of the model.

In **Proposed terms**, expand **Sentences** to check how the proposal relates to other terms. Write a note under **Feedback for an agent** and use **Copy feedback** to copy the definition and your note. Drafts last while this map is open. **Skip** moves a proposal to the end of this review. **Previous** and **Next proposal** move through the queue without changing any term’s status.

Use **Copy link to selection** to share a precise starting point with someone who can open the same site. For example, an agent can append `#/explore?term=viewing/geographic-map-view&panel=review` to the site address. A Domain Owner decides what to accept. Edit the glossary in the repository to record that decision.

## Switch between Map and Page

Choose **Page** in the map navigation to read the selected term or bounded context on its own page. For a group, the page opens at its heading within the bounded context. The page icon beside the name in **Details** does the same thing. On a phone, open the navigation at the top left to find the switch.

Choose **Map** in the page header to locate the same item on the map. With nothing selected, switching between views takes you between the whole landscape and the **Context Map**.

## Explore a nested context

Open [Viewing in Clarity’s map](/Clarity/examples/clarity/#/explore?context=viewing). **Map Geography** and **Visibility** sit on raised ground inside Viewing. Each has its own blue outline. The navigation tree in both Map and Page lists the two contexts under Viewing.

1. Find the dot on the upper boundary of **Visibility**. A parent and its immediate child share one Crossing here. Hover over the dot, focus it with the keyboard or tap it to see the card. The upward arrow points to Viewing and the downward arrow points to Visibility. Select the card and open **Details** to read what crosses each way.
2. Follow the path between **Visibility** and **Map Geography**. Siblings have separate boundaries. Paths between unrelated contexts go around Viewing, so you can trace the connection between **Checking** and **Stewardship** outside it.
3. Choose **−** beside **Viewing** to fold it. The outline stays in place, the nested contexts disappear inside it and their outward Crossings join Viewing’s totals. Crossings entirely inside the fold disappear. Select a combined path to inspect the original pairs in **Details**.
4. Choose **+** to unfold Viewing. The child contexts return to the same places. Choosing a nested context in the navigation tree also opens its ancestors.

A fold changes the map only. The [glossaries and their boundaries](/Clarity/format/#nest-a-bounded-context) still determine who owns each Term and which references cross between contexts.

## Read the map

The [Clarity model](/Clarity/examples/clarity/) opens with the whole landscape in view. The [cargo shipping model](/Clarity/examples/cargo/) opens on the proposed **Misdirection Alert** in **Tracking**. Drag to pan. Scroll vertically or pinch to zoom at the pointer, or drag the zoom slider. Select the percentage to return to 100%.

- **Bounded Context Boundaries** are blue outlines. **Group Boundaries** follow shallow valleys marked with ochre dashes. The contour lines curve around the higher ground on either side.
- Press **G** to hide Group Boundaries and lay out each bounded context as a whole. Press **G** again to restore the groups. **Show group boundaries** in **Map preferences** starts on and remembers your choice for this model.
- At 10% zoom or less, each bounded context shows its name and as much of its introduction as fits. Double-click its name for the full introduction and counts.
- Above 10%, Group names appear in the centre of their territories and context names move outside their boundaries. At 50%, Group names move to the top left and Terms and Term Relationships appear at full strength.
- Use **Zoom to** for **Domain**, **Groups** or **Terms**. These shortcuts move the camera. You can keep zooming freely. On a phone, look under **Map options**.
- Select a Term to fit it, its direct neighbours in the same Bounded Context and its open Crossings on screen. Select a heading or Term Relationship to fit it on screen. Use **Previous map view** to go back. Double-click a heading, Term or Term Relationship to open **Details**. Once open, it follows the selection.
- Click empty map space or press **Escape** to clear the selection. Selecting and clearing leave the navigation and Details panels as you set them.
- Press **Shift+F** to centre the selection at the current zoom. **Focus** starts on. Press **F** to toggle it. The selected term, its direct neighbours, and the Term Relationships between them stay prominent. Selecting a group or bounded context keeps its terms and their incoming and outgoing Term Relationships prominent. Other terms and Term Relationships appear as non-interactive ghosts. You can also choose **Explore neighbours** in a term’s details. With a Term Relationship selected, Focus highlights its label and the two connected Terms.
- In **Map preferences**, **Outside Focus** controls unrelated Terms and Term Relationships. **Ghost both** keeps them faintly visible. **Hide Term Relationships** leaves only the unrelated Terms faintly visible. **Hide Terms** keeps the paths faintly visible while hiding their unrelated endpoints. **Hide both** removes both from view while Focus is active.
- **Show deprecated Terms** is off by default. You can still find those Terms with **Filter** or the quick switcher. **M** toggles Mentions and **O** toggles relationships to Outside Terms. The toolbar icons show which settings are on. The grouped boxes control Group Boundaries (**G**), the outward arrow controls relationships to Outside Terms (**O**) and the @ symbol controls Mentions (**M**). Select a button to change it, or use **Map preferences**.
- With a term selected, use **Left** and **Right** to step through its Bounded Context in Narrative Order. The Map skips Terms hidden by its filters. **K** and **J** still follow the chosen Order.
- Use **Navigation depth** above the tree to list bounded contexts, groups, or terms. Type in **Filter** or press **/** to focus it. Matching branches expand as you type. Clearing the filter restores the previous tree expansion.
- Use the eye beside a context to grey it out and hide its Term Relationships and its paths to other contexts. Its contents stay in place and cannot be selected. Use the eye again to restore it, or **Show all** to restore every context.
- Under **Map preferences**, set **Hidden contexts** to **Ghosts** (the default) or **Remove** to clear them from the map completely. **Shift+G** switches between these settings.
- A **Crossing** marks what passes through a Bounded Context Boundary. Term Relationships stop at the boundary. A parent and child share one Crossing on the child’s outline. Other pairs have a path between two Crossings. More Crossing Relationships make the path wider. A dashed path means the Context Map states no Context Relationship for that pair.
- A **Context Relationship Metrics** card names both contexts. Solid arrows count Crossing Relationships and dashed arrows count Crossing Mentions in each direction. Boundary cards and path cards use the same scale. By default they appear at 50% zoom. At lower zoom, hover over or focus a marker or path to reveal its card. A selected card stays visible. Combined totals for a fold can appear above 10% zoom.
- On a path, the card follows the pointer. On a shared boundary, the card stays on the marker. With animation on, chevrons move along a path on hover or selection. Select the marker, path or card, or focus the marker or path and press **Enter**. Open **Details** to read the Context Relationship note, the Crossing Relationships as sentences and the Crossing Mentions in both directions.
- Select a group or bounded context to see the neighbouring contexts. A solid bubble on the boundary counts Crossing Relationships in both directions. A dashed bubble further out counts Crossing Mentions made by the selected Terms. Only non-zero counts appear. **O** and **M** control the two sets independently.
- Hover over a bubble to trace solid or dashed arcs to the connected local Terms. Each local Term has one arc per bubble, even when it uses several Outside Terms. Select the bubble to keep its arcs visible and open its Outside Terms above the map. Select it again or use the close button to hide the row. A dashed outline marks a Term connected only by Mentions. Select a Term in the row to keep its local connections highlighted, or select **Full details** to read both directions. **Escape** closes the expanded row first.
- Select a Term on the map to trace its arcs to the boundary and see its Outside Terms as cards under the other context’s name. Select a bubble to isolate that Crossing. Expand the count to see additional cards. Hover over an Outside Term card to see its individual path and read its definition, with the note the context’s glossary gives it. A dotted path marks a Term the definition only mentions. Select the card to go to the term in its own context. Select the context’s name above the cards to choose the whole path.
- A term’s **Details** list, under **From other contexts**, each Outside Term it uses, with the definition its own context gives.
- An external system that has terms is an island of its own, apart from the bounded contexts, with a dotted outline. Its terms reach a context at a Crossing in the same way.
- Choose **Map preferences → Advanced visibility rules** to set a Visibility Rule for each map element. Start with **Default**, **Quiet overview** or **Early detail**, then adjust individual cells. Choose **Apply rules** to save your choices for this model in this browser. **Cancel** discards edits. To reset the matrix, choose **Restore defaults** and apply.
- Read each row from left to right. Zoom sets the starting appearance. The applicable Selection, Outside Focus and Hover columns override it in turn. For example, set **Term Relationship labels** to **Hide** at the Group scale and **Show** under **Term** to reveal only the Term Relationships of a selected Term until you hover. The **Paths between BCs** row controls paths, shared boundary markers and both kinds of card. A dash leaves the previous choice in effect. Keep **Labels** on **Auto** to use the label row.
- **Hide** leaves the space in place, **Ghost** fades the element, **Show** displays it and **Highlight** adds emphasis.
- **Single-relationship Terms** have exactly one Term Relationship to another Term, incoming or outgoing, across the whole model. The map counts Term Relationships before filtering or folding. For example, an identifier that only identifies one Entity qualifies. An identifier also used by a query stays visible.
- **Reclaim space** starts on for this row. The map leaves out these Terms and their paths before sizing cards and Groups. Selecting a hidden Term through navigation or **Details** temporarily restores it. Turn off **Reclaim space** to bring these Terms back under the usual Term Fold settings and adjust individual cells. **Inherit** follows the corresponding **Terms** setting.
- Under **Map preferences**, **Labels** defaults to **Auto**. Hover over a Term Relationship to see its label in place. Selecting a Term keeps labels visible on all of its incoming and outgoing Term Relationships. At 100% zoom and above, turning off **Focus** shows every label. You can also choose **Selected**, **On hover**, **All** or **None**.
- Every Term Relationship runs from the term that states it to the term it points at. An arrowhead marks the term pointed at, and chevrons along the path point the same way. Point at a Term Relationship or select it and dashes move along its path in that direction.
- Select a circular arrow at the edge of the map to see the connected terms beyond the screen. **Map preferences** let you choose which Term Relationships and labels appear. Choose **Changes** in the toolbar to highlight changes. Select a Term Relationship’s path or label and open **Details** to read it as a sentence in the panel, with where it is stated.

[Inspect Viewing](/Clarity/examples/clarity/#/explore?context=viewing) for the Terms that describe this interface.

## Try different Term cards

Open **Map preferences** and expand **Term cards**. All options start on except **Reclaim space for folded Terms**. These options apply after the **Single-relationship Terms** rule. The map remembers your choices for this model in the current tab. Changing a preference can resize the map. By default, opening a row on a card keeps the surrounding terms in place.

- **Show Term Kinds** adds a symbol and a name for each Kind, including Concept for a term with no Kind specified.
- **Show identifiers on Entities** puts a Value on the Entity that **is identified by** it. In the [shipping example](/Clarity/examples/cargo/#/explore?term=booking/cargo&panel=term&focus=1), choose the key beside Tracking ID on Cargo. The Value has its own definition, Timeline and incoming path from Tracking Query.
- **Fold types** groups terms that say `_Is a_` under the term they name. Try [Model Change](/Clarity/examples/clarity/#/explore?term=history/model-change&panel=term&focus=1) and select the count to expand or collapse its types. Faint copies of the cards keep their original shape, kind and name. Hover over a copy or focus it with the keyboard to highlight the parent. Select the copy or choose the child from the tree to reveal it.
- **Fold states** does the same for `_State of_`. Expanding the row reveals the states in their own locations. A term folds only under a term of its own bounded context: a state that another context defines stays a term there, and reaches the term it is a state of at a Crossing.
- **Reclaim space for folded Terms** clears the faint copies and rearranges the map around the remaining terms. Groups with no remaining terms disappear from the map and stay available in the tree. Expand the row to bring them back. The row stays under your pointer as the surrounding map moves. This option also reclaims the original space of Values shown inside Entity cards.
- **Show component Values** recognises an Entity that **is composed of** a Value or a Value that **is part of** an Entity.
- **Preview single Values with “has”** also shows Values an Entity has exactly one or at most one of. For example, Cargo has exactly one Route Specification. This preview makes no claim about ownership.

With the default animation, types and states fly out from their parent row to fill their original positions or take their places in the rearranged map. Fold the row to draw them back in. The map respects your motion preferences.

These preferences work with ordinary glossary entries. For example, Cargo in Booking states the following Term Relationship.

```markdown
- _is identified by_: exactly one **Tracking ID**
```

Identifiers and components stay separate when they cross a bounded context boundary or have more than one possible parent. The Page View, glossary and exported model are unchanged by the preferences.
