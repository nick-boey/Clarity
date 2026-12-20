import type { App } from "../app.ts";
import { h } from "../dom.ts";
import { finding } from "../ui.ts";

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
  return h(
    "section",
    { class: "view findings-panel" },
    h("h1", {}, "Findings ", h("span", { class: "tally" }, items.length)),
    filter,
    list,
  );
}
