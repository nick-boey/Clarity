import type { GlossaryEdit } from "@clarity/authoring/glossary-edit";
import { slug } from "@clarity/model";
import type { Term, Relation, ContextRelationship } from "@clarity/model";
import type { App } from "./app.ts";
import { h, frag } from "./dom.ts";
import { definitionEditor } from "./definition.ts";
import { contextHref, termHref } from "./graphs.ts";
import { icon } from "./geographic/explore-icons.js";
import { isTyping } from "./geographic/explore-shortcuts.ts";
import {
  promoteDialog,
  extractDialog,
  moveDialog,
  createDialog,
  relationshipDialog,
  pickTerm,
  cancelPick,
} from "./create.ts";
import { published } from "./data.ts";

let enabled = false;
export const writable = (app: App) => !published && Boolean(app.data.revision);
export const editing = (app: App) => enabled && writable(app);
let redraw: () => void;
let refresh: () => Promise<void>;
let deferred = false;
let pending = 0;
let queue = Promise.resolve();
let revision: string | undefined;
let lastRead: string | undefined;
// Tabbing straight from a name into its Definition keeps the current DOM alive.
// Its Term id can change before the next blur reaches the command queue.
const renamed = new Map<string, string>();
let selectedRemoval: HTMLElement | null = null;
function rememberSelection(target: EventTarget | null) {
  if (!(target instanceof Element)) return;
  const scope = target.closest(
    ".sentence,.crossing,article.entry,.relationships li,.group-title,.selection-heading,.view > h1,.relation-card",
  );
  selectedRemoval = scope?.querySelector<HTMLElement>("[data-removal]") ?? null;
}
const undo: { before: string; after: string }[] = [];
const redo: typeof undo = [];
const map = () => document.querySelector<HTMLElement>(".explore");
export function selection(app: App) {
  const params = new URLSearchParams(map()?.dataset.selection);
  const [kind, ...parts] = app.route.parts;
  const term = app.ix.termsById.get(params.get("term") ?? (kind === "term" ? parts.join("/") : ""));
  const context = params.get("context") || term?.context || (kind === "context" ? parts[0] : undefined);
  return { term, context, group: params.get("group") || term?.group };
}
function notice(text: string, error = false) {
  document.querySelector(".edit-notice")?.remove();
  const el = h("div", { class: ["edit-notice", error && "failed"], role: error ? "alert" : "status" }, text);
  document.body.append(el);

  setTimeout(() => el.remove(), error ? 10000 : 1900);
}
// Opening the full file immediately after a blur must include the just-saved lines.
export function pendingEdits() {
  return queue;
}
function locked() {
  return pending > 0 || !!document.querySelector(".edit-dialog[open], .inline-field:focus, .map-pick");
}
export function deferRefresh() {
  if (!locked()) return false;
  deferred = true;
  return true;
}
function resume() {
  if (!locked() && deferred) {
    deferred = false;
    void refresh();
  }
}
function destination(app: App, edit: GlossaryEdit) {
  const { term } = selection(app);
  const isMap = !!map();
  const target = (id: string) =>
    isMap ? "#/explore?" + new URLSearchParams({ term: id, panel: "term" }) : termHref(id);
  const context = (id: string, group?: string) =>
    isMap
      ? "#/explore?" + new URLSearchParams({ context: id, group: group ?? "", panel: "term" })
      : contextHref(id) + (group ? "?at=at-" + group.toLowerCase().replace(/[^a-z0-9]+/g, "-") : "");
  switch (edit.kind) {
    case "context":
      return context(slug(edit.name));
    case "promote":
      return context(slug(edit.group));
    case "move":
      return target(edit.context + "/" + edit.term.split("/").at(-1));
    case "renameGroup":
      return context(edit.context, edit.name);
    case "group":
      return context(edit.context, edit.group);
    case "term":
      return target(edit.context + "/" + slug(edit.name));
    case "rename":
      if (term?.id === edit.term) return target(term.context + "/" + slug(edit.name));
      break;
    case "deleteTerm":
      if (term?.id === edit.term) return context(term.context);
      break;
    case "deleteContext":
      return isMap ? "#/" : "#/overview";
    case "deleteGroup":
      return context(edit.context);
    case "relationship":
      if (edit.index === undefined || (edit.previousTerm && edit.previousTerm !== edit.term)) return target(edit.term);
      break;
  }
  return location.hash;
}

export function submit(app: App, edit: GlossaryEdit | "undo" | "redo", dialog?: HTMLDialogElement) {
  if (lastRead !== app.data.revision) renamed.clear();
  if (!pending && lastRead !== app.data.revision && revision !== app.data.revision) {
    revision = app.data.revision;
    undo.length = redo.length = 0;
  }
  lastRead = app.data.revision;
  pending++;
  const before = location.hash;
  const submitButton = dialog?.querySelector<HTMLButtonElement>("button.primary,button.danger");
  if (submitButton) submitButton.disabled = true;
  const after = typeof edit === "string" ? before : destination(app, edit);
  queue = queue.then(async () => {
    try {
      const action = typeof edit === "string" ? (edit === "undo" ? undo : redo).at(-1) : null;
      if (typeof edit === "string" && !action) {
        notice("Nothing to " + edit);
        return;
      }
      const current = (id: string) => renamed.get(id) ?? id;
      const change =
        typeof edit !== "string" && "term" in edit
          ? {
              ...edit,
              term: current(edit.term),
              ...(edit.kind === "relationship"
                ? {
                    target: current(edit.target),
                    previousTerm: edit.previousTerm ? current(edit.previousTerm) : undefined,
                  }
                : {}),
            }
          : typeof edit !== "string" && "group" in edit && edit.group
            ? { ...edit, group: renamed.get("group/" + edit.context + "/" + edit.group) ?? edit.group }
            : edit;
      const response = await fetch("/api/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ revision, edit: change }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      let route = after;
      if (typeof edit !== "string" && edit.kind === "rename") {
        renamed.set(edit.term, edit.term.split("/")[0] + "/" + slug(edit.name));
      }
      if (typeof edit !== "string" && edit.kind === "renameGroup") {
        renamed.set("group/" + edit.context + "/" + edit.group, edit.name);
      }
      if (action) {
        renamed.clear();
        if (edit === "undo") {
          redo.push(undo.pop()!);
          route = action.before;
        } else {
          undo.push(redo.pop()!);
          route = action.after;
        }
      } else if (result.revision !== revision) {
        undo.push({ before, after });
        if (undo.length > 100) undo.shift();
        redo.length = 0;
      }
      revision = result.revision;
      if (before === location.hash && route !== before) history.replaceState(null, "", route || "#/");
      dialog?.close();
      notice(edit === "undo" ? "Undone" : edit === "redo" ? "Redone" : "Saved");
      deferred = true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const warning = dialog?.querySelector(".edit-warning");
      if (warning) warning.textContent = message;
      else {
        notice("Could not save. " + message, true);
        // Keep the rejected text available to correct or copy.
        deferred = false;
      }
    } finally {
      if (submitButton) submitButton.disabled = false;
      pending--;
      resume();
    }
  });
}

function toggle() {
  enabled = !enabled;
  cancelPick();
  const current = map();
  // The Map owns its camera, trail and selected paths. Keep it mounted.
  if (current) current.dispatchEvent(new Event("editmode"));
  else redraw();
}
export function modeControls(app: App) {
  if (!writable(app)) return frag();
  const on = editing(app);
  return frag(
    h(
      "button",
      {
        type: "button",
        class: "mode-toggle",
        "aria-label": "Edit Mode",
        "aria-pressed": String(on),
        title: on ? "Return to View Mode (E)" : "Enter Edit Mode (E)",
        onclick: () => toggle(),
      },
      icon("edit"),
    ),
    on
      ? h(
          "button",
          {
            type: "button",
            class: "new-item",
            "aria-label": "Create",
            title: "Create (C)",
            onclick: () => createDialog(app),
          },
          icon("plus"),
        )
      : null,
  );
}

export function installEditing(get: () => App | null, repaint: () => void, reload: () => Promise<void>) {
  redraw = repaint;
  refresh = reload;
  for (const event of ["focusin", "pointerdown"]) document.addEventListener(event, (e) => rememberSelection(e.target));
  document.addEventListener("focusout", () => setTimeout(resume, 0));
  document.addEventListener("close", () => setTimeout(resume, 0), true);
  document.addEventListener(
    "keydown",
    (e) => {
      const app = get();
      if (
        !app ||
        !writable(app) ||
        e.defaultPrevented ||
        e.isComposing ||
        isTyping(e.target) ||
        document.querySelector("dialog[open]")
      )
        return;
      const key = e.key.toLowerCase();
      if (e.altKey) return;
      if (e.metaKey || e.ctrlKey) {
        if (!enabled || !["z", "y"].includes(key)) return;
        e.preventDefault();
        submit(app, e.shiftKey || key === "y" ? "redo" : "undo");
        return;
      }
      if (key === "escape" && cancelPick()) {
        e.preventDefault();
        resume();
        return;
      }
      if (e.shiftKey || e.repeat) return;
      if (key === "e") {
        e.preventDefault();
        toggle();
      } else if (key === "c") {
        e.preventDefault();
        if (!enabled) toggle();
        createDialog(app);
      } else if (enabled && ["delete", "backspace"].includes(key)) {
        e.preventDefault();
        const focused = selectedRemoval?.isConnected ? selectedRemoval : null;
        const group = app.route.query.get("at");
        const anchored = group ? document.getElementById(group)?.querySelector<HTMLElement>("[data-removal]") : null;
        const selected =
          map()?.querySelector<HTMLElement>("[data-selected-removal]") ??
          anchored ??
          document.querySelector<HTMLElement>(
            "main > :is(.view.term,.view.context) > .selection-heading h1 [data-removal]",
          );
        (focused ?? selected)?.click();
      }
    },
    true,
  );
}

export function removal(app: App, edit: GlossaryEdit, label: string, selected = false) {
  if (!editing(app)) return null;
  return h(
    "button",
    {
      type: "button",
      class: "remove-item",
      "aria-label": "Delete " + label,
      title: "Delete " + label,
      "data-removal": true,
      "data-selected-removal": selected,
      onclick: () => {
        const dialog = h("dialog", { class: "edit-dialog", "aria-label": "Delete " + label });
        const confirm = h("button", { class: "danger", onclick: () => submit(app, edit, dialog) }, "Delete");
        let detail = "You can undo this change with Ctrl or ⌘ Z.";
        if (edit.kind === "deleteContext" || edit.kind === "deleteGroup") {
          const count = app.model.terms.filter(
            (t) => t.context === edit.context && (edit.kind === "deleteContext" || t.group === edit.group),
          ).length;
          detail =
            (edit.kind === "deleteContext"
              ? app.ix.contextsById.get(edit.context)?.inline
                ? "This deletes the nested heading, its contents and its Context Relationships. The shared Glossary stays in place."
                : "This deletes the entire Glossary file, including other Markdown, its Groups and its Context Relationships."
              : "This deletes the Group and its contents.") +
            " Terms removed: " +
            count +
            ". " +
            detail;
        }
        dialog.append(
          h("h2", {}, "Delete " + label + "?"),
          h("p", {}, detail),
          h("p", { class: "edit-warning", role: "alert" }),
          h("footer", {}, h("button", { onclick: () => dialog.close() }, "Cancel"), confirm),
        );
        dialog.addEventListener("close", () => dialog.remove());
        document.body.append(dialog);
        dialog.showModal();
        confirm.focus();
      },
    },
    icon("trash"),
  );
}
function inline(label: string, value: string, save: (text: string) => void) {
  const field = h(
    "span",
    {
      class: "inline-field",
      contenteditable: "plaintext-only",
      role: "textbox",
      "aria-label": label,
      spellcheck: "false",
    },
    value,
  );
  field.addEventListener("keydown", (e) => {
    if (!e.isComposing && ["Enter", "Escape"].includes(e.key)) {
      e.preventDefault();
      field.blur();
    }
  });
  field.addEventListener("blur", () => {
    const text = field.textContent.trim();
    if (text !== value) {
      if (!text) {
        field.textContent = value;
        notice("This field cannot be empty.", true);
      } else save(text);
    }
  });
  return field;
}
export function editableTerm(app: App, term: Term) {
  return editing(app) && app.ix.contextsById.has(term.context);
}
export function termName(app: App, t: Term, original: string | Node = t.name, selected = false) {
  if (!editableTerm(app, t)) return original;
  const field = inline("Term name", t.name, (name) => submit(app, { kind: "rename", term: t.id, name }));
  if (original instanceof HTMLAnchorElement) field.classList.add("term-link");
  return frag(field, removal(app, { kind: "deleteTerm", term: t.id }, t.name, selected));
}
export function definition(app: App, t: Term, original: DocumentFragment) {
  if (!editableTerm(app, t)) return original;
  return definitionEditor(app, t, (value) => submit(app, { kind: "definition", term: t.id, ...value })).host;
}
export function termActions(app: App, term: Term) {
  if (!editableTerm(app, term)) return null;
  return h(
    "span",
    { class: "term-actions" },
    h("button", { type: "button", title: "Move " + term.name, onclick: () => moveDialog(app, term) }, "Move…"),
    term.status === "proposed"
      ? h(
          "button",
          {
            type: "button",
            class: "accept-term",
            title: "Accept " + term.name,
            onclick: () => submit(app, { kind: "accept", term: term.id }),
          },
          "Accept",
        )
      : null,
  );
}
export function contextNameField(app: App, id: string, name: string, group = false, selected = false) {
  if (!editing(app) || !app.ix.contextsById.has(id)) return name;
  const field = inline(group ? "Group name" : "Bounded Context name", name, (value) =>
    submit(
      app,
      group
        ? { kind: "renameGroup", context: id, group: name, name: value }
        : { kind: "renameContext", context: id, name: value },
    ),
  );
  const action =
    group || app.ix.contextsById.get(id)?.inline
      ? h(
          "span",
          { class: "term-actions" },
          h(
            "button",
            {
              type: "button",
              title: group ? "Promote to Nested Bounded Context" : "Extract to Glossary",
              onclick: () => (group ? promoteDialog(app, id, name) : void extractDialog(app, id)),
            },
            group ? "Promote…" : "Extract to Glossary…",
          ),
        )
      : null;
  return frag(field, areaRemoval(app, id, group ? name : null, selected), action);
}
export function descriptionField(app: App, id: string, group: string | null = null) {
  const context = app.ix.contextsById.get(id);
  if (!editing(app) || !context) return null;
  const text = group ? (context.groupDescriptions?.[group] ?? "") : context.summary;
  const label = group ? "Group description" : "Bounded Context description";
  const { host } = definitionEditor(
    app,
    { definition: text, context: id, mentions: [] },
    ({ definition: description }) => submit(app, { kind: "description", context: id, group, description }),
    label,
  );
  host.classList.add("description-field");
  return host;
}
function areaRemoval(app: App, id: string, group?: string | null, selected = false) {
  const home = app.ix.contextsById.get(id);
  if (!home) return null;
  return removal(
    app,
    group ? { kind: "deleteGroup", context: id, group } : { kind: "deleteContext", context: id },
    group || home.name,
    selected,
  );
}
export const quantities: Record<string, string> = {
  "1": "exactly one",
  "0..1": "at most one",
  "0..*": "any number of",
  "1..*": "one or more",
};
export function relationshipEdit(term: Term, r: Relation) {
  return {
    kind: "relationship" as const,
    term: term.id,
    index: term.relations.indexOf(r),
    target: r.target ?? "",
    verb: r.label ?? (r.type === "is-a" ? "Is a" : "State of"),
    quantity: quantities[r.cardinality ?? ""] ?? "",
  };
}
export function editableSentence(app: App, term: Term, r: Relation, span: HTMLSpanElement) {
  if (!editableTerm(app, term) || !term.relations.includes(r)) return span;
  const edit = relationshipEdit(term, r);
  const open = () => relationshipDialog(app, edit);
  span.addEventListener("click", (event) => {
    if (event.target === span) open();
  });
  span.tabIndex = 0;
  span.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target === span) open();
  });
  for (const child of Array.from(span.childNodes)) {
    if (child instanceof HTMLAnchorElement) {
      child.addEventListener("click", (e) => {
        e.preventDefault();
        open();
      });
      child.title = "Choose the Terms and Quantity";
    } else if (child instanceof Text && r.label && child.data.startsWith(" " + r.label + " ")) {
      child.replaceWith(
        " ",
        inline("Verb", r.label, (verb) => submit(app, { ...edit, verb })),
        child.data.slice(r.label.length + 1),
      );
    }
  }
  span.append(
    removal(
      app,
      { kind: "deleteRelationship", term: term.id, index: edit.index },
      span.textContent ?? "Term Relationship",
    )!,
  );
  return span;
}
export function crossingText(app: App, r: ContextRelationship, original: Node | string) {
  if (!editing(app)) return original;
  const { downstream, upstream } = r;
  return inline("What crosses the boundary", r.description, (description) =>
    submit(app, { kind: "crossing", description, downstream, upstream, mutual: !!r.mutual }),
  );
}
export function crossingRemoval(app: App, r: ContextRelationship, selected = false) {
  const { upstream, downstream } = r;
  return removal(app, { kind: "deleteCrossing", upstream, downstream }, "Context Relationship", selected);
}
export { pickTerm };
