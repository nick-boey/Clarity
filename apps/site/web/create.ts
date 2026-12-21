import type { App } from "./app.ts";
import type { Term } from "@clarity/model";
import type { GlossaryEdit } from "@clarity/authoring/glossary-edit";
import { h } from "./dom.ts";
import { definitionEditor } from "./definition.ts";
import { selection, submit, quantities } from "./editing.ts";
import { icon } from "./geographic/explore-icons.js";

function modal(title: string) {
  const dialog = h("dialog", { class: "edit-dialog", "aria-label": title });
  const form = h("form", { autocomplete: "off" });
  const warning = h("p", { class: "edit-warning", role: "alert" });
  dialog.append(
    h(
      "header",
      {},
      h("h2", {}, title),
      h("button", { "aria-label": "Close", onclick: () => dialog.close() }, icon("close")),
    ),
    form,
  );
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  function show(action?: string, run?: () => GlossaryEdit, app?: App) {
    if (action && run && app) {
      form.append(
        warning,
        h(
          "footer",
          {},
          h("button", { type: "button", onclick: () => dialog.close() }, "Cancel"),
          h("button", { class: "primary", type: "submit" }, action),
        ),
      );
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        submit(app, run(), dialog);
      });
    }
    dialog.showModal();
    form.querySelector<HTMLElement>("input:not([type=hidden]),select,button")?.focus();
  }
  return { dialog, form, show, warning };
}
function field(form: HTMLElement, label: string, control: HTMLElement) {
  form.append(h("label", {}, h("span", {}, label), control));
}
function input(form: HTMLElement, label: string, value = "", optional = false) {
  const control = h("input", { value, required: !optional });
  field(form, label, control);
  return control;
}
function select(form: HTMLElement, label: string, options: string[][], value?: string) {
  const control = h(
    "select",
    {},
    options.map(([id, name]) => h("option", { value: id, selected: id === value }, name)),
  );
  field(form, label, control);
  return control;
}

async function folderTree(form: HTMLElement, warning: HTMLElement) {
  const search = input(form, "Filter folders", "", true);
  search.type = "search";
  const tree = h("div", { role: "tree", class: "folder-tree", "aria-label": "Repository folders" });
  form.append(tree);
  const response = await fetch("/api/folders").catch(() => null);
  if (!response?.ok) {
    warning.textContent = "Unable to load folders.";
    search.setCustomValidity(warning.textContent);
    return () => "";
  }
  const choices: string[] = await response.json();
  let selected = choices[0];
  function draw() {
    const query = search.value.toLowerCase();
    const shown = new Set(choices.filter((f) => (f || "Repository root").toLowerCase().includes(query)));
    if (!shown.has(selected)) selected = shown.values().next().value ?? "";
    const folders = new Set([""]);
    for (const path of shown) {
      let prefix = "";
      for (const part of path.split("/")) {
        prefix = prefix ? prefix + "/" + part : part;
        folders.add(prefix);
      }
    }
    tree.replaceChildren();
    for (const path of folders) {
      const available = shown.has(path);
      const depth = path ? path.split("/").length : 0;
      const button = h(
        "button",
        {
          type: "button",
          role: "treeitem",
          "aria-level": depth + 1,
          "aria-selected": String(path === selected),
          disabled: !available,
          title: path || "Repository root",
          tabindex: path === selected ? 0 : -1,
        },
        icon("folder"),
        path.split("/").at(-1) || "Repository root",
      );
      button.style.paddingLeft = 10 + depth * 15 + "px";
      button.addEventListener("click", () => {
        selected = path;
        draw();
        tree.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
      });
      tree.append(button);
    }
    if (!shown.size) tree.textContent = "No available folders";
    search.setCustomValidity(shown.size ? "" : "Choose an available folder.");
    tree.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }
  search.addEventListener("input", draw);
  function step(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const rows = [...tree.querySelectorAll<HTMLButtonElement>("button:enabled")];
    const index = rows.findIndex((b) => b.getAttribute("aria-selected") === "true");
    const next = rows[index + (e.key === "ArrowDown" ? 1 : -1)];
    next?.click();
    if (e.target === search) search.focus();
  }
  search.addEventListener("keydown", step);
  tree.addEventListener("keydown", step);
  draw();
  return () => selected;
}
const kinds = [
  ["c", "Bounded Context"],
  ["g", "Group"],
  ["t", "Term"],
  ["r", "Relationship"],
];
export function createDialog(app: App) {
  cancelPick();
  const { dialog, form, show } = modal("Create");
  function choose(key: string) {
    dialog.close();
    if (key === "r") relationshipDialog(app);
    else void newItem(app, key);
  }
  for (const [key, name] of kinds)
    form.append(
      h(
        "button",
        { class: "create-choice", type: "button", onclick: () => choose(key) },
        name,
        h("kbd", {}, key.toUpperCase()),
      ),
    );
  dialog.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (!e.metaKey && !e.ctrlKey && !e.altKey && kinds.some(([k]) => k === key)) {
      e.preventDefault();
      choose(key);
    }
  });
  show();
}
function groupSelect(
  app: App,
  form: HTMLElement,
  context: HTMLSelectElement,
  initial: { context?: string; group?: string | null },
) {
  const group = select(form, "Group", []);
  const populate = () =>
    group.replaceChildren(
      h("option", { value: "" }, "No group"),
      ...(app.ix.contextsById.get(context.value)?.groups ?? []).map((g) =>
        h("option", { selected: context.value === initial.context && initial.group === g }, g),
      ),
    );
  context.addEventListener("change", populate);
  populate();
  return group;
}
export function promoteDialog(app: App, context: string, group: string) {
  const { form, show } = modal("Promote to Nested Bounded Context");
  const count = app.model.terms.filter((t) => t.context === context && t.group === group).length;
  form.append(
    h(
      "p",
      {},
      `${group} will have its own language inside ${app.ix.contextsById.get(context)!.name}. Its ${count === 1 ? "Term moves" : count + " Terms move"} into a new part of the same Glossary. Clarity updates references and declares Outside Terms. You can add Context Relationships separately.`,
    ),
  );
  show("Promote", () => ({ kind: "promote", context, group }), app);
}

export async function extractDialog(app: App, context: string) {
  const { form, show, warning } = modal("Extract to Glossary");
  form.append(
    h(
      "p",
      {},
      `Choose a folder for ${app.ix.contextsById.get(context)!.name}’s GLOSSARY.md. Its parent and ids stay the same.`,
    ),
  );
  const folder = await folderTree(form, warning);
  show("Extract", () => ({ kind: "extract", context, folder: folder() }), app);
}

export function moveDialog(app: App, term: Term) {
  const { form, show } = modal("Move " + term.name);
  const context = select(
    form,
    "Bounded Context",
    app.model.contexts.map((c) => [c.id, c.name]),
    term.context,
  );
  const group = groupSelect(app, form, context, term);
  show("Move", () => ({ kind: "move", term: term.id, context: context.value, group: group.value || null }), app);
}
async function newItem(app: App, key: string) {
  const { form, show, warning } = modal("New " + kinds.find(([k]) => k === key)![1]);
  const name = input(form, "Name");
  if (key === "c") {
    const summary = input(form, "Summary (optional)", "", true);
    const folder = await folderTree(form, warning);
    show("Create", () => ({ kind: "context", name: name.value, summary: summary.value, folder: folder() }), app);
    return;
  }
  const initial = selection(app);
  const context = select(
    form,
    "Bounded Context",
    app.model.contexts.map((c) => [c.id, c.name]),
    initial.context,
  );
  if (key === "g") {
    show("Create", () => ({ kind: "group", group: name.value, context: context.value }), app);
    return;
  }
  const group = groupSelect(app, form, context, initial);
  const editor = definitionEditor(app);
  field(form, "Definition", editor.host);
  form.append(h("small", {}, "Type @ to mention a Term. New Terms are Proposed."));

  show(
    "Create",
    () => ({ kind: "term", name: name.value, context: context.value, group: group.value || null, ...editor.read() }),
    app,
  );
}

let picking: ((term: Term) => void) | null = null;
export function cancelPick() {
  if (!picking) return false;
  picking = null;
  document.querySelector(".explore")?.dispatchEvent(new Event("endpick"));
  document.querySelector(".map-pick")?.remove();
  return true;
}
export function pickTerm(term: Term) {
  if (!picking) return false;
  picking(term);
  return true;
}
function pickOnMap(app: App) {
  document.querySelector(".explore")?.dispatchEvent(new Event("beginpick"));
  const label = h("span", {}, "Choose the first Term");
  const prompt = h(
    "div",
    { class: "map-pick" },
    label,
    h(
      "button",
      {
        onclick: () => {
          cancelPick();
          relationshipDialog(app, undefined, true);
        },
      },
      "Use list",
    ),
    h("button", { onclick: cancelPick }, "Cancel", h("kbd", {}, "Esc")),
  );
  document.body.append(prompt);
  let from: Term | undefined;
  picking = (term) => {
    if (!from) {
      if (!app.ix.contextsById.has(term.context)) {
        label.textContent = "Start with a Term in a Bounded Context";
        return;
      }
      from = term;
      label.textContent = from.name + " → Choose the second Term";
    } else {
      cancelPick();
      relationshipDialog(app, { term: from.id, target: term.id, verb: "", quantity: "", kind: "relationship" }, true);
    }
  };
}

type Relationship = Extract<GlossaryEdit, { kind: "relationship" }>;
export function relationshipDialog(app: App, edit?: Relationship, list = false) {
  const map = document.querySelector(".explore");
  if (map && !edit && !list) {
    pickOnMap(app);
    return;
  }
  const existing = edit?.index !== undefined;
  const { dialog, form, show } = modal(existing ? "Term Relationship" : "New Relationship");
  if (!existing)
    form.append(
      h(
        "button",
        {
          class: "other-kind",
          type: "button",
          onclick: () => {
            dialog.close();
            contextRelationship(app);
          },
        },
        "Between Bounded Contexts",
      ),
    );
  const options = app.model.terms.map((t) => [t.id, t.name + " · " + app.ix.homesById.get(t.context)?.name]);
  const current = selection(app).term;
  const from = select(
    form,
    "From",
    options.filter(([id]) => app.ix.contextsById.has(app.ix.termsById.get(id)!.context)),
    edit?.term ?? current?.id,
  );

  const to = select(form, "To", options, edit?.target ?? options.find(([id]) => id !== from.value)?.[0]);
  const verb = input(form, "Verb", edit?.verb);
  const verbs = new Set([
    "Is a",
    "State of",
    ...app.model.terms.flatMap((t) => t.relations.flatMap((r) => r.label ?? [])),
  ]);
  form.append(
    h(
      "datalist",
      { id: "verbs" },
      [...verbs].map((v) => h("option", { value: v })),
    ),
  );
  verb.setAttribute("list", "verbs");
  const quantity = select(
    form,
    "Quantity",
    [["", "Unspecified"], ...Object.values(quantities).map((q) => [q, q])],
    edit?.quantity,
  );
  show(
    existing ? "Save" : "Create",
    () => ({
      kind: "relationship",
      term: from.value,
      target: to.value,
      index: edit?.index,
      previousTerm: edit?.term,
      verb: verb.value,
      quantity: quantity.value,
    }),
    app,
  );
  (edit ? verb : from).focus();
}
function contextRelationship(app: App) {
  const { form, show } = modal("Context Relationship");
  const options = app.model.contexts.map((c) => [c.id, c.name]);
  const from = select(form, "From", options, selection(app).context);
  const to = select(
    form,
    "Needs",
    [...options, ...app.model.externalSystems.map((c) => [c.id, c.name])],
    options.find(([id]) => id !== from.value)?.[0],
  );
  const description = input(form, "What crosses the boundary");
  const mutual = h("input", { type: "checkbox" });
  field(form, "Each needs the other", mutual);
  function fill() {
    const current = app.model.contextRelationships.find((r) => r.upstream === to.value && r.downstream === from.value);
    description.value = current?.description ?? "";
    mutual.checked = !!current?.mutual;
  }
  from.addEventListener("change", fill);
  to.addEventListener("change", fill);
  fill();
  show(
    "Save",
    () => ({
      kind: "crossing",
      downstream: from.value,
      upstream: to.value,
      description: description.value,
      mutual: mutual.checked,
    }),
    app,
  );
}
