// The steps from one term to the next and the previous in an Order, for the views that show a term.
// Which Order is followed, and whether through the whole context or one group, is the reader's
// choice. It is kept in the browser so that it holds from term to term and from view to view.

import { ORDERS, step, termsInOrder } from "@clarity/model";
import type { OrderScope, Term } from "@clarity/model";
import { ORDER_NAMES } from "@clarity/viewing";
import type { App } from "./app.ts";
import { h } from "./dom.ts";
import { termHref } from "./graphs.ts";

const ORDER_KEY = "clarity-order";
const WITHIN_KEY = "clarity-order-within";

const ORDER_HELP: Record<string, string> = {
  narrative: "As the glossary is written: what the context is about first.",
  dependency: "Worked out from the model: each term after the terms it depends on.",
};

/** The Order the reader last chose, or the Narrative Order. */
export function chosenOrder(): string {
  const saved = localStorage.getItem(ORDER_KEY) ?? "";
  return ORDERS.includes(saved) ? saved : "narrative";
}

/** What the reader last chose to step through: the group of a term that has one, or its whole context. */
function chosenScope(term: Term): OrderScope {
  const group = term.group !== null && localStorage.getItem(WITHIN_KEY) === "group";
  return { context: term.context, ...(group ? { group: term.group } : {}) };
}

/** The term a step leads to from one term in the chosen Order, or null at either end. */
export function stepFrom(app: App, term: Term, by: 1 | -1): Term | null {
  const at = step(termsInOrder(app.model, chosenOrder(), chosenScope(term)), term.id);
  return (by > 0 ? at?.next : at?.previous) ?? null;
}

/** Previous and Next in the chosen Order, with the choice of Order and of what to step through. */
export function orderSteps(app: App, term: Term): HTMLElement {
  const nav = h("nav", { class: "order-steps", "aria-label": "Steps through the terms in an Order" });
  const draw = (): void => {
    const order = chosenOrder();
    const scope = chosenScope(term);
    const at = step(termsInOrder(app.model, order, scope), term.id);
    const context = app.ix.contextsById.get(term.context);
    const link = (to: Term | null, rel: "prev" | "next"): HTMLElement => {
      const label = rel === "prev" ? "Previous" : "Next";
      const text = [h("small", {}, label), h("strong", {}, to?.name ?? (rel === "prev" ? "First term" : "Last term"))];
      return to
        ? h(
            "a",
            { class: ["order-step", rel], rel, href: termHref(to.id), title: `${label} in ${ORDER_NAMES[order]}` },
            text,
          )
        : h("span", { class: ["order-step", rel], "aria-disabled": "true" }, text);
    };
    const pick = (label: string, key: string, value: string, options: [string, string][]): HTMLSelectElement => {
      const select = h(
        "select",
        {
          "aria-label": label,
          onchange: () => {
            localStorage.setItem(key, select.value);
            draw();
            nav.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)?.focus();
          },
        },
        options.map(([id, name]) => h("option", { value: id, selected: id === value }, name)),
      );
      return select;
    };
    nav.replaceChildren(
      link(at?.previous ?? null, "prev"),
      h(
        "span",
        { class: "order-choice" },
        pick(
          "Order",
          ORDER_KEY,
          order,
          ORDERS.map((id) => [id, ORDER_NAMES[id]]),
        ),
        term.group !== null
          ? pick("Step through", WITHIN_KEY, scope.group === undefined ? "context" : "group", [
              ["context", context?.name ?? term.context],
              ["group", term.group],
            ])
          : null,
        h("small", { class: "order-place", title: ORDER_HELP[order] }, at ? `${at.position} of ${at.of}` : ""),
      ),
      link(at?.next ?? null, "next"),
    );
  };
  draw();
  return nav;
}
