// The steps from one term to the next and the previous in an Order, for the views that show a term.
// Which Order is followed is the reader's choice. It is kept in the browser so that it holds from
// term to term and from view to view. The steps run through the whole of the term's context.

import { ORDERS, step, termsInOrder } from "@clarity/model";
import type { Step, Term } from "@clarity/model";
import { ORDER_NAMES } from "@clarity/viewing";
import type { App } from "./app.ts";
import { h } from "./dom.ts";
import { icon } from "./geographic/explore-icons.js";
import { termHref } from "./graphs.ts";

const ORDER_KEY = "clarity-order";

/** The icon that stands for each of ORDERS: a book for the one that is written, joined terms for the one worked out. */
const ORDER_ICONS: Record<string, string> = { narrative: "term", dependency: "edges" };

const ORDER_HELP: Record<string, string> = {
  narrative: "as the glossary is written",
  dependency: "each term after the terms it depends on",
};

/** The Order the reader last chose, or the Narrative Order. */
export function chosenOrder(): string {
  const saved = localStorage.getItem(ORDER_KEY) ?? "";
  return ORDERS.includes(saved) ? saved : "narrative";
}

function stepOf(app: App, term: Term, order = chosenOrder(), shown?: (term: Term) => boolean): Step | null {
  const ordered = termsInOrder(app.model, order, { context: term.context });
  return step(shown ? ordered.filter((candidate) => candidate.id === term.id || shown(candidate)) : ordered, term.id);
}

/** The term a step leads to from one term in the chosen Order, or null at either end. */
export function stepFrom(
  app: App,
  term: Term,
  by: 1 | -1,
  order?: string,
  shown?: (term: Term) => boolean,
): Term | null {
  const at = stepOf(app, term, order, shown);
  return (by > 0 ? at?.next : at?.previous) ?? null;
}

/** One row: back to the previous term, a button that switches the Order, and forward to the next term. */
export function orderSteps(app: App, term: Term): HTMLElement {
  const nav = h("nav", { class: "order-steps", "aria-label": "Steps through the terms in an Order" });
  const draw = (): void => {
    const order = chosenOrder();
    const other = ORDERS[(ORDERS.indexOf(order) + 1) % ORDERS.length];
    const at = stepOf(app, term);
    const link = (to: Term | null, rel: "prev" | "next"): HTMLElement => {
      const label = `${rel === "prev" ? "Previous" : "Next"} in ${ORDER_NAMES[order]}`;
      const parts = [icon(rel === "prev" ? "back" : "forward"), h("span", {}, to?.name ?? "")];
      if (rel === "next") parts.reverse();
      return to
        ? h("a", { class: ["order-step", rel], rel, href: termHref(to.id), title: label }, parts)
        : h(
            "span",
            {
              class: ["order-step", rel],
              "aria-disabled": "true",
              title: `No term ${rel === "prev" ? "before" : "after"} this one`,
            },
            parts,
          );
    };
    const place = at ? `, ${at.position} of ${at.of}` : "";
    const says = `${ORDER_NAMES[order]}: ${ORDER_HELP[order]}${place}. Switch to ${ORDER_NAMES[other]}.`;
    const toggle = h(
      "button",
      {
        type: "button",
        class: "order-switch",
        dataset: { order },
        title: says,
        "aria-label": says,
        onclick: () => {
          localStorage.setItem(ORDER_KEY, other);
          draw();
          nav.querySelector<HTMLButtonElement>(".order-switch")?.focus();
        },
      },
      icon(ORDER_ICONS[order]),
    );
    nav.replaceChildren(link(at?.previous ?? null, "prev"), toggle, link(at?.next ?? null, "next"));
  };
  draw();
  return nav;
}
