import type { Source } from "@clarity/model";
import type { SourceLine } from "../payload.ts";
import type { App } from "./app.ts";
import { fetchSource, published } from "./data.ts";
import { h } from "./dom.ts";
import { editing, pendingEdits, submit } from "./editing.ts";
import { icon } from "./geographic/explore-icons.js";

/** Which lines of a model file to show: `context` lines either side of `line`, or the lines from `from` to `to`. */
export interface SourceWindow {
  file: string;
  line?: number;
  from?: number;
  to?: number;
  context?: number;
}

/** "booking.yaml:12" as a button that unfolds the lines it points at, in place. */
export function sourceRef(
  app: App,
  source: Source | null | undefined,
  { context = 3, label: buttonLabel }: { context?: number; label?: string } = {},
): HTMLSpanElement | null {
  if (!source?.file) return null;
  const label = `${source.file}${source.line ? `:${source.line}` : ""}`;
  // An exported copy holds the Markdown it shows, and never the code.
  if (published && !source.file.endsWith(".md"))
    return h("span", { class: "source-ref" }, h("code", {}, buttonLabel ?? label));
  const id = `${app.route.path}|${label}`;
  const holder = h("span", { class: "source-ref" });
  const panel = h("div", { class: "source-inline" });
  const button = h(
    "button",
    { type: "button", class: "source-button", title: "Show these lines as they are on disk", "aria-expanded": "false" },
    buttonLabel ?? label,
  );
  const show = (open: boolean): void => {
    button.setAttribute("aria-expanded", String(open));
    holder.classList.toggle("open", open);
    if (open) {
      app.openSources.add(id);
      panel.replaceChildren(
        ...(buttonLabel ? [h("code", {}, label)] : []),
        sourceLines(app, { file: source.file, line: source.line, context: source.line ? context : 20 }),
      );
    } else {
      app.openSources.delete(id);
      panel.replaceChildren();
    }
  };
  button.addEventListener("click", () => show(button.getAttribute("aria-expanded") !== "true"));
  holder.append(button);
  const full = sourceFileButton(app, source);
  if (full) holder.append(full);
  holder.append(panel);
  if (app.openSources.has(id)) show(true);
  return holder;
}

const glossary = (file: string) => /(^|\/)GLOSSARY(?:-MAP)?\.md$/.test(file);

function numbered(rows: SourceLine[], line?: number) {
  return h(
    "pre",
    { class: "source-lines" },
    rows.map((row) =>
      h(
        "span",
        { class: ["source-line", row.n === line && "hit"] },
        h("span", { class: "source-n" }, row.n),
        h("span", { class: "source-text" }, row.text || " "),
      ),
    ),
  );
}

function markdown(app: App, file: string, rows: SourceLine[], dialog?: HTMLDialogElement) {
  const original = rows.map((row) => row.text).join("\n");
  const field = h(
    "textarea",
    {
      class: "inline-field source-lines source-editor",
      "aria-label": dialog ? "Full Markdown" : "Source Markdown",
      spellcheck: "false",
      autocapitalize: "off",
      autocomplete: "off",
      wrap: "soft",
      rows: rows.length,
    },
    original,
  );
  const save = () => {
    if (field.value === original) {
      dialog?.close();
      return;
    }
    if (dialog?.querySelector("button.primary:disabled")) return;
    submit(app, { kind: "source", file, from: rows[0].n, to: rows.at(-1)!.n, original, text: field.value }, dialog);
  };
  field.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const shortcut = (event.metaKey || event.ctrlKey) && (event.key.toLowerCase() === "s" || event.key === "Enter");
    if (!shortcut && event.key !== "Escape") return;
    event.preventDefault();
    if (shortcut && dialog) save();
    else field.blur();
  });
  if (!dialog) field.addEventListener("blur", save);
  return { field, save };
}

export function sourceLines(app: App, { file, line, from, to, context }: SourceWindow) {
  const result = h("div", { class: "source-window" }, h("span", { class: "source-wait" }, " "));
  const query = new URLSearchParams({ file });
  for (const [key, value] of Object.entries({ line, from, to, context }))
    if (value != null) query.set(key, String(value));
  void app.wait(
    fetchSource(query)
      .then((body) => {
        const rows = body.lines;
        while (rows.length > 1 && rows.at(-1)?.text.trim() === "" && rows.at(-1)?.n !== line) rows.pop();
        result.replaceChildren(
          editing(app) && glossary(file) && rows.length ? markdown(app, file, rows).field : numbered(rows, line),
        );
      })
      .catch((error: unknown) =>
        result.replaceChildren(
          h(
            "span",
            { class: "source-error" },
            `Could not read ${file}: ${error instanceof Error ? error.message : String(error)}`,
          ),
        ),
      ),
  );
  return result;
}

export function sourceFileButton(app: App, source: Source) {
  if (!glossary(source.file)) return null;
  const label = "Open full " + source.file.split("/").at(-1);
  return h(
    "button",
    {
      type: "button",
      class: "source-full",
      title: label,
      "aria-label": label,
      "aria-haspopup": "dialog",
      onclick: () => void openSource(app, source),
    },
    icon("source"),
  );
}

async function openSource(app: App, { file, line }: Source) {
  const editable = editing(app);
  const dialog = h("dialog", { class: "edit-dialog source-dialog", "aria-label": file });
  const body = h("div", { class: "source-body" }, "Loading…");
  const warning = h("p", { class: "edit-warning", role: "alert" });
  const footer = h("footer", {});
  const close = () => dialog.close();
  dialog.append(
    h("header", {}, h("h2", {}, file), h("button", { "aria-label": "Close", onclick: close }, icon("close"))),
    body,
    warning,
    footer,
  );
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove());
  dialog.showModal();
  try {
    await pendingEdits();
    const { lines } = await fetchSource(new URLSearchParams({ file, full: "1" }));
    if (!dialog.open) return;
    if (!editable) {
      const pre = numbered(lines, line);
      pre.tabIndex = 0;
      body.replaceChildren(pre);
      pre.focus();
      pre.querySelector(".hit")?.scrollIntoView({ block: "center" });
      return;
    }
    const { field, save } = markdown(app, file, lines, dialog);
    body.replaceChildren(field);
    footer.append(
      h("small", {}, "Ctrl / ⌘ S to save"),
      h("button", { onclick: close }, "Cancel"),
      h("button", { class: "primary", onclick: save }, "Save"),
    );
    field.focus();
    const at = lines.findIndex((l) => l.n === line);
    if (at >= 0) {
      // Measure the wrapped prefix with the editor's actual width and font.
      const start = lines.slice(0, at).reduce((n, l) => n + l.text.length + 1, 0);
      const text = field.value;
      field.value = text.slice(0, start);
      const height = field.scrollHeight;
      field.value = text;
      field.setSelectionRange(start, start + lines[at].text.length);
      field.scrollTop = height > field.clientHeight ? height - field.clientHeight / 2 : 0;
    }
  } catch (error) {
    body.replaceChildren();
    warning.textContent = error instanceof Error ? error.message : String(error);
  }
}
