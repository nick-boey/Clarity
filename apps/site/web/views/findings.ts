import type { App } from "../app.ts";
import { icon } from "../geographic/explore-icons.js";
import { frag, h } from "../dom.ts";
import { finding, pageHeading } from "../ui.ts";

export function findingsPanel(app: App) {
  const items = app.data.diagnostics;
  const filter = h("input", { type: "search", placeholder: "Filter findings", "aria-label": "Filter findings" });
  const list = h("div", { class: "findings" });
  const draw = () => {
    const query = filter.value.trim().toLowerCase();
    const matches = items.filter((d) =>
      [d.code, d.message, d.file, d.term, d.severity, d.severity === "info" ? "note" : ""]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
    list.replaceChildren(...matches.map((d) => finding(app, d, { showTerm: true })));
    if (!matches.length) list.append(h("p", { class: "empty" }, items.length ? "No matches" : "No findings."));
  };
  filter.addEventListener("input", draw);
  draw();
  const title = frag("Findings ", h("span", { class: "tally" }, items.length));
  return h(
    "section",
    { class: "view findings-panel" },
    app.route.parts[0] === "explore" ? h("h1", {}, title) : pageHeading(app, title),
    h("div", { class: "page-filters" }, h("label", { class: "find-box" }, icon("search"), filter)),
    list,
  );
}
