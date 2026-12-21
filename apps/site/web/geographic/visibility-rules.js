import { h } from "../dom.ts";

// Columns are applied in order. A blank selector means the condition cannot
// apply to that element. Zoom is independent of the camera's continuous motion.
const columns = [
  "≤10%",
  ">10–<50%",
  "50–<100%",
  "≥100%",
  "Term",
  "Term Relationship",
  "Region",
  "Outside Focus",
  "Hover",
];
const filters = [
  ["deprecatedTerms", "Show deprecated Terms"],
  ["groupBoundaries", "Show group boundaries"],
  ["mentions", "Show Mentions"],
  ["outsideRelationships", "Show Outside Term Relationships"],
];
const bands = [".overview-scale", ":not(.overview-scale,.term-scale)", ".term-scale:not(.full-scale)", ".full-scale"];
const termAndNeighbours = ".focus,.adjacent,.crossing-heading,.crossing-more,.folded-term.local-neighbour > .node";
const rows = [
  [
    "contexts",
    "BC titles",
    ".context-heading",
    ".active-plot .context-heading",
    "",
    ".active-plot .context-heading",
    ".model-context:not(.in-focus) .context-heading",
    ".context-heading:hover",
  ],
  [
    "borders",
    "BC boundaries",
    ".context-border",
    ".context-border.selected",
    "",
    ".context-border.selected",
    ".context-border:not(.in-focus)",
    "",
  ],
  [
    "groups",
    "Group titles",
    ".group-heading",
    ".terrace.selected .group-heading",
    "",
    ".terrace.selected .group-heading",
    ".terrace:not(.in-focus) .group-heading",
    ".group-heading:hover",
  ],
  [
    "divisions",
    "Group boundaries",
    ":is(.division,.group-border)",
    ".group-border.selected",
    "",
    ".group-border.selected",
    "g:not(.in-focus) > [data-divisions] .division",
    "",
  ],
  [
    "terms",
    "Terms",
    ".node",
    `.node:is(${termAndNeighbours})`,
    ".node.endpoint",
    ".node.member",
    ".node.outside",
    ".node.hot",
  ],
  [
    "singles",
    "Single-relationship Terms",
    ".node.single-relation-term",
    `.node.single-relation-term:is(${termAndNeighbours})`,
    ".node.single-relation-term.endpoint",
    ".node.single-relation-term.member",
    ".node.single-relation-term.outside",
    ".node.single-relation-term.hot",
  ],
  [
    "relations",
    "Term Relationships",
    ".edge",
    ".edge.direct",
    ".edge.direct",
    ".edge.area-route",
    ".edge.outside",
    ".edge.hot",
  ],
  [
    "crossings",
    "Paths between BCs",
    ":is(.highway,.rim-crossing,.junction,.highway-count)",
    ":is(.highway,.rim-crossing,.highway-count).open",
    ":is(.highway,.rim-crossing,.highway-count).open",
    ":is(.highway,.rim-crossing,.highway-count).open",
    ":is(.highway.ghost,.junction.ghost,.rim-crossing.ghost)",
    ":is(.highway,.rim-crossing,.highway-count):is(:hover,:focus-visible,.pointed,.focused)",
  ],
  [
    "labels",
    "Term Relationship labels",
    ".edge-label",
    ".edge-label.direct",
    ".edge-label.direct",
    "",
    ".edge-label.outside",
    ".edge-label:is(.hot,.bundle-current,:hover)",
  ],
];
const defaults = {
  reclaimSingles: true,
  deprecatedTerms: false,
  groupBoundaries: true,
  mentions: true,
  outsideRelationships: true,
  singles: columns.map(() => "Inherit"),
  contexts: ["Show", "Show", "Show", "Show", "Highlight", null, "Highlight", "Ghost", "Highlight"],
  borders: ["Show", "Show", "Show", "Show", "Highlight", null, "Highlight", "Ghost", null],
  groups: ["Hide", "Show", "Show", "Show", "Highlight", null, "Highlight", "Ghost", "Highlight"],
  divisions: ["Hide", "Show", "Show", "Show", "Highlight", null, "Highlight", "Ghost", null],
  terms: ["Ghost", "Ghost", "Show", "Show", "Highlight", "Highlight", "Show", "Ghost", "Highlight"],
  relations: ["Ghost", "Ghost", "Show", "Show", "Highlight", "Highlight", "Show", "Ghost", "Highlight"],
  crossings: ["Show", "Show", "Show", "Show", "Show", "Show", "Show", "Ghost", "Highlight"],
  labels: ["Hide", "Hide", "Hide", "Show", "Show", "Show", null, "Hide", "Show"],
};
function choices(id, i) {
  if (id === "singles") return ["Inherit", ...choices("terms", i)];
  if (i === 7 && (id === "terms" || id === "relations" || id === "crossings")) return ["Ghost", "Hide"];
  if (i === 7 && id === "labels") return ["Hide", "Ghost"];
  if (i === 8 && id !== "labels") return ["Show", "Highlight"];
  return ["Hide", "Ghost", "Show", "Highlight"];
}
function preset(name) {
  const rules = structuredClone(defaults);
  if (name === "quiet") {
    rules.labels[3] = "Hide";
    rules.relations[0] = rules.relations[1] = "Hide";
    rules.relations[7] = "Hide";
  }
  if (name === "detail") {
    rules.terms[1] = rules.relations[1] = rules.labels[2] = "Show";
    rules.groups[1] = "Hide";
  }
  return rules;
}

// Only fixed selectors and validated choices enter this sheet. Let CSS resolve
// the active columns without visiting every card on each camera frame.
function sheet(rules) {
  const css = columns.map(() => []);
  const conditions = [".term-selection", ".relation-selection", ".region-selection", ".focused", ""];
  for (const [id, , base, ...targets] of rows) {
    if (id === "singles" && rules.reclaimSingles) continue;
    const scope = ".explore-map" + (id === "labels" ? '[data-labels="auto"]' : "");
    rules[id].forEach((value, i) => {
      if (!value || value === "Inherit") return;
      const selector = i < 4 ? base : targets[i - 4];
      const override = id === "terms" && !rules.reclaimSingles && rules.singles[i] !== "Inherit";
      const target = override ? selector + ":not(.single-relation-term)" : selector;
      const condition = i < 4 ? "" : conditions[i - 4];
      const band = i < 4 ? bands[i] : "";
      const ghost = value === "Ghost";
      const hidden = value === "Hide";
      const bright = value === "Highlight";
      const prefix = condition ? scope + ":where(" + condition + ")" : scope;
      const match = `${prefix} :where(.model-world${band} ${target})`;
      const opacity = ghost ? (i === 0 ? 0.045 : i === 1 ? 0.1 : 0.27) : 1;
      const filter = bright ? "brightness(1.12) drop-shadow(0 0 1px var(--accent))" : "none";
      css[i].push(`${match} {
        visibility: ${hidden ? "hidden" : "inherit"} !important;
        opacity: ${opacity} ${ghost || i >= 4 ? "!important" : ""};
        filter: ${filter};
      }`);
      // Keep distant ghost cards from intercepting a click on a heading.
      if ((id === "terms" || id === "singles") && i < 4 && ghost) {
        const distant = `${match}:not(${termAndNeighbours},.endpoint,.member)`;
        css[i].push(`${distant}, ${distant} * {pointer-events:none!important}`);
      }
      if (id === "labels" && i === 3)
        css[i].push(scope + ":where(.focus-enabled) :where(.full-scale .edge-label){visibility:hidden!important}");
    });
  }
  return css.flat().join("\n");
}

export function visibilityRules(root, model, outside, redraw) {
  const key = "clarity:visibility:v1:" + model;
  const style = h("style");
  let rules = preset("default");
  function setOutside(value) {
    rules.terms[7] = value === "hide" || value === "terms" ? "Hide" : "Ghost";
    rules.relations[7] = value === "ghost" || value === "terms" ? "Ghost" : "Hide";
    if (rules.relations[7] === "Hide") rules.labels[7] = "Hide";
  }
  setOutside(outside.value);
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (typeof saved?.reclaimSingles === "boolean") rules.reclaimSingles = saved.reclaimSingles;
    for (const [name] of filters) if (typeof saved?.[name] === "boolean") rules[name] = saved[name];
    for (const [id] of rows)
      rules[id].forEach((v, i) => {
        const next = saved?.[id]?.[i];
        if (v && choices(id, i).includes(next)) rules[id][i] = next;
      });
  } catch {}
  const controls = filters.map(([name, label]) => {
    const input = h("input", {
      type: "checkbox",
      onchange: () => {
        rules[name] = input.checked;
        apply(true, name === "deprecatedTerms" || name === "groupBoundaries");
      },
    });
    return { name, label, input };
  });
  function apply(save, layoutChanged = false) {
    for (const { name, input } of controls) input.checked = rules[name];
    style.textContent = sheet(rules);
    outside.value =
      rules.terms[7] === "Hide"
        ? rules.relations[7] === "Hide"
          ? "hide"
          : "terms"
        : rules.relations[7] === "Hide"
          ? "relations"
          : "ghost";
    if (!save) return;
    try {
      localStorage.setItem(key, JSON.stringify(rules));
    } catch {}
    redraw(layoutChanged);
  }
  outside.addEventListener("change", () => {
    setOutside(outside.value);
    apply(true);
  });
  const dialog = h("dialog", { class: "map-dialog visibility-editor", "aria-labelledby": "visibility-title" });
  root.append(style, dialog);
  apply(false);
  function open() {
    let draft = structuredClone(rules);
    const body = h("tbody");
    const presets = h(
      "select",
      {
        "aria-label": "Visibility preset",
        onchange: () => {
          draft = preset(presets.value);
          draw();
        },
      },
      ...[
        ["custom", "Custom"],
        ["default", "Default"],
        ["quiet", "Quiet overview"],
        ["detail", "Early detail"],
      ].map(([value, label]) => h("option", { value, disabled: value === "custom" }, label)),
    );
    function draw() {
      presets.value =
        ["default", "quiet", "detail"].find((name) => JSON.stringify(preset(name)) === JSON.stringify(draft)) ??
        "custom";
      const compact = h("input", {
        type: "checkbox",
        checked: draft.reclaimSingles,
        "aria-label": "Reclaim space for single-relationship Terms",
        onchange: () => {
          draft.reclaimSingles = compact.checked;
          draw();
          body.querySelector("input").focus({ preventScroll: true });
        },
      });
      body.replaceChildren(
        ...rows.map(([id, title]) =>
          h(
            "tr",
            {},
            h(
              "th",
              { scope: "row" },
              title,
              id === "singles" && h("label", { class: "reclaim-singles" }, compact, "Reclaim space"),
            ),
            id === "singles" && draft.reclaimSingles
              ? h(
                  "td",
                  { colspan: columns.length, class: "single-rule-description" },
                  "Terms with exactly one incoming or outgoing Term Relationship take no space. Select one in navigation or Details to reveal it.",
                )
              : draft[id].map((v, i) => {
                  if (!v) return h("td", {}, "—");
                  const select = h(
                    "select",
                    {
                      "aria-label": title + " · " + columns[i],
                      dataset: { rule: v },
                      onchange: () => {
                        draft[id][i] = select.dataset.rule = select.value;
                        presets.value = "custom";
                        if (i === 7 && id === "relations" && select.value === "Hide") {
                          draft.labels[7] = "Hide";
                          draw();
                          body.querySelector('[aria-label="Term Relationships · Outside Focus"]').focus();
                        } else if (i === 7 && id === "relations")
                          body.querySelector('[aria-label="Term Relationship labels · Outside Focus"]').disabled =
                            false;
                      },
                      disabled: id === "labels" && i === 7 && draft.relations[7] === "Hide",
                    },
                    ...choices(id, i).map((value) => h("option", { selected: value === v }, value)),
                  );
                  return h("td", {}, select);
                }),
          ),
        ),
      );
    }
    draw();
    dialog.replaceChildren(
      h("header", {}, h("h2", { id: "visibility-title" }, "Visibility rules"), h("label", {}, "Preset ", presets)),
      h(
        "p",
        {},
        "Zoom sets the starting view. Selection, Outside Focus and Hover override it from left to right. A dash keeps the earlier rule. Inherit follows the Terms row.",
      ),
      h(
        "div",
        { class: "rule-scroll" },
        h(
          "table",
          {},
          h(
            "thead",
            {},
            h(
              "tr",
              {},
              h("th", { rowspan: 2 }, "Map element"),
              h("th", { colspan: 4 }, "Zoom"),
              h("th", { colspan: 3 }, "Selection"),
              h("th", { colspan: 2 }, "Interaction"),
            ),
            h("tr", {}, ...columns.map((name) => h("th", { scope: "col" }, name))),
          ),
          body,
        ),
      ),
      h(
        "p",
        {},
        "Term includes its neighbours and Term Relationships. Term Relationship includes both endpoints. Region means a Group or BC. Focus suppresses automatic labels at 100% and above. Manual filters and label modes take priority.",
      ),
      h(
        "footer",
        {},
        h(
          "button",
          {
            onclick: () => {
              draft = preset("default");
              draw();
            },
          },
          "Restore defaults",
        ),
        h("button", { onclick: () => dialog.close() }, "Cancel"),
        h(
          "button",
          {
            class: "apply-rules",
            onclick: () => {
              const layoutChanged =
                rules.groupBoundaries !== draft.groupBoundaries ||
                rules.reclaimSingles !== draft.reclaimSingles ||
                rules.deprecatedTerms !== draft.deprecatedTerms;
              rules = draft;
              dialog.close();
              apply(true, layoutChanged);
            },
          },
          "Apply rules",
        ),
      ),
    );
    dialog.showModal();
  }
  return {
    open,
    controls,
    toggle(name) {
      controls.find((control) => control.name === name)?.input.click();
    },
    get current() {
      return rules;
    },
  };
}
