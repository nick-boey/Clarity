import type { ModelChange } from "@clarity/history/changes";
import type { Term } from "@clarity/model";
import type { App } from "./app.ts";
import { h } from "./dom.ts";
import { picker } from "./geographic/explore-picker.js";
import { termOfLineage } from "./past.ts";
import type { Past } from "./past.ts";

// A Group belongs to one Bounded Context even when another uses the same heading.
const groupOf = (t: Term) => t.context + "/" + (t.group ?? "");
const byName = (a: { text: string }, b: { text: string }) => a.text.localeCompare(b.text);
export function historyFilters(app: App, past: Past, route: URLSearchParams, changed: () => void) {
  const { model, ix } = app;
  const contextName = (id: string) => ix.homesById.get(id)?.name ?? id;
  const initial = route.has("at") ? new URLSearchParams() : route;
  const contexts = [...model.contexts, ...model.externalSystems.filter((x) => x.groups.length)]
    .map((c) => ({ value: c.id, text: c.name }))
    .toSorted(byName);
  let context = initial.get("context") ?? "";
  let group = initial.get("group") ?? "";
  let term = initial.get("term") ?? "";
  if (!ix.homesById.has(context)) context = "";
  const reset = h(
    "button",
    {
      type: "button",
      class: "reset-filters",
      onclick: () => {
        context = group = term = "";
        draw();
        changed();
        element.querySelector("button")?.focus();
      },
    },
    "Clear filters",
  );
  const element = h("div", { class: "page-filters history-filters" });
  function draw() {
    const terms = model.terms.filter((t) => !context || t.context === context);
    const groups = Array.from(
      new Map(
        terms.map((t) => [
          groupOf(t),
          {
            value: groupOf(t),
            text: (t.group ?? "Ungrouped") + (context ? "" : " · " + contextName(t.context)),
          },
        ]),
      ).values(),
    ).toSorted(byName);
    if (!groups.some((g) => g.value === group)) group = "";
    const options = terms
      .filter((t) => !group || groupOf(t) === group)
      .map((t) => ({
        value: t.id,
        text:
          t.name +
          (!context && !group && app.sharedNames.has(t.name.toLowerCase()) ? " · " + contextName(t.context) : ""),
      }))
      .toSorted(byName);
    if (!options.some((o) => o.value === term)) term = "";
    const bc = picker(null, "Bounded Context", [{ value: "", text: "All contexts" }, ...contexts], context);
    const headings = picker(null, "Group", [{ value: "", text: "All groups" }, ...groups], group, groups.length > 12);
    const names = picker(null, "Term", [{ value: "", text: "All terms" }, ...options], term, true);
    function update(label: string) {
      draw();
      element.querySelector<HTMLButtonElement>(`[data-picker="${label}"] button`)?.focus({ preventScroll: true });
      changed();
    }
    bc.addEventListener("change", () => {
      context = bc.dataset.value ?? "";
      update("Bounded Context");
    });
    headings.addEventListener("change", () => {
      group = headings.dataset.value ?? "";
      update("Group");
    });
    names.addEventListener("change", () => {
      term = names.dataset.value ?? "";
      update("Term");
    });
    reset.hidden = !(term || group || context);
    element.replaceChildren(bc, headings, names, reset);
  }
  draw();

  // Match current membership through the Lineage, including the other end of
  // a Relation just as the Geographic Map does for a selected Term.
  function includes(id: string | null, lineage?: string) {
    const current = lineage ? termOfLineage(app, past, lineage) : id ? ix.termsById.get(id) : undefined;
    if (term) return current?.id === term;
    if (group) return current && groupOf(current) === group;
    return current?.context === context || id?.startsWith(context + "/");
  }
  function matches(c: ModelChange) {
    if (!context && !term && !group) return true;
    if (c.kind === "context-map-changed") {
      if (term || group) return false;
      const name = contextName(context);
      if (c.what === "context") return c.subject === name;
      return (
        c.what === "relationship" && (c.subject.startsWith(name + " → ") || c.subject.includes(" → " + name + " ("))
      );
    }
    if ("mentions" in c)
      return (!term && !group && c.context === context) || c.mentions.some((m) => includes(m.term, m.lineage));
    return (
      includes(c.term, c.lineage) ||
      ("relation" in c && includes(c.relation.target, c.targetLineage)) ||
      (!term && !group && c.kind === "term-moved" && c.from === context)
    );
  }
  return {
    element,
    matches,
    get active() {
      return Boolean(context || group || term);
    },
    get query() {
      return { context: context || null, group: group || null, term: term || null };
    },
  };
}
