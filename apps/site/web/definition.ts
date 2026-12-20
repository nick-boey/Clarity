import type { JSONContent } from "@tiptap/core";
import type { Term } from "@clarity/model";
import type { App } from "./app.ts";
import { h } from "./dom.ts";
import { Editor, Node, Text, Mark, Bold, Italic, Code, UndoRedo } from "./tiptap.ts";

// A Definition is one paragraph. Its inline marks correspond to exactly the ones shown by prose().
const paragraph = Node.create({ name: "doc", topNode: true, content: "text*" });
const url = Mark.create({
  name: "url",
  inclusive: false,
  addAttributes: () => ({ href: { default: "" } }),
  renderHTML: () => ["span", { class: "edit-url" }, 0],
});
const mention = Bold.extend({
  inclusive: false,
  addAttributes: () => ({ id: { default: null }, status: { default: "" } }),
  renderHTML: ({ mark }) => ["span", { class: "term-link mention " + mark.attrs.status }, 0],
});
const emphasis = Italic.extend({ addAttributes: () => ({ delimiter: { default: "*" } }) });

export const prosePattern =
  /\*\*([^*]+)\*\*|`([^`]+)`|(?<![\w*])\*([^*\s][^*]*)\*(?![\w*])|(?<!\w)_([^_\s][^_]*)_(?!\w)|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
type Prose = Pick<Term, "definition" | "context" | "mentions">;
function content(app: App, term?: Prose) {
  const nodes: JSONContent[] = [];
  const text = term?.definition ?? "";
  let cursor = 0;
  for (const match of text.matchAll(prosePattern)) {
    if (match.index > cursor) nodes.push({ type: "text", text: text.slice(cursor, match.index) });
    const [, bold, code, star, underscore, label, href] = match;
    const id = term?.mentions.find((m) => m.text === bold)?.target;
    const status = id ? app.ix.termsById.get(id)?.status : "";
    const mark = bold
      ? { type: "bold", attrs: { id, status } }
      : code
        ? { type: "code" }
        : label
          ? { type: "url", attrs: { href } }
          : { type: "italic", attrs: { delimiter: underscore ? "_" : "*" } };
    nodes.push({ type: "text", text: bold ?? code ?? star ?? underscore ?? label, marks: [mark] });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) nodes.push({ type: "text", text: text.slice(cursor) });
  return { type: "doc", content: nodes };
}
function readDefinition(editor: Editor) {
  const mentions: string[] = [];
  const definition = ((editor.getJSON().content as JSONContent[]) ?? [])
    .map((node) => {
      let text = node.text ?? "";
      for (const mark of node.marks ?? []) {
        if (mark.type === "url") text = `[${text}](${mark.attrs?.href})`;
        else {
          if (mark.type === "bold" && mark.attrs?.id) mentions.push(mark.attrs.id);
          const delimiter = mark.type === "bold" ? "**" : mark.type === "code" ? "`" : (mark.attrs?.delimiter ?? "*");
          text = delimiter + text + delimiter;
        }
      }
      return text;
    })
    .join("")
    .trim();
  return { definition, mentions };
}

// Map Details and Page View are replaced on navigation. Tear down the editor and any
// open suggestions when their host leaves the document.
class DefinitionField extends HTMLElement {
  dispose?: () => void;
  disconnectedCallback() {
    queueMicrotask(() => {
      if (!this.isConnected) this.dispose?.();
    });
  }
}
customElements.define("clarity-definition", DefinitionField);

export function definitionEditor(
  app: App,
  term?: Prose,
  save?: (value: ReturnType<typeof readDefinition>) => void,
  label = "Definition",
) {
  const host = new DefinitionField();
  host.className = "definition-editor";
  const list = h("div", { class: "mention-list", role: "listbox", "aria-label": "Terms" });
  let active = 0,
    from = 0;
  let options: Term[] = [];
  function accept(target: Term) {
    list.remove();
    editor
      .chain()
      .focus()
      .insertContentAt({ from, to: editor.state.selection.from }, [
        { type: "text", text: target.name, marks: [{ type: "bold", attrs: { id: target.id, status: target.status } }] },
        { type: "text", text: " " },
      ])
      .run();
  }
  function suggest() {
    const { from: cursor, empty } = editor.state.selection;
    const query = empty && /(?:^|\s|\()@([^@.,;!?]*)$/.exec(editor.state.doc.textBetween(0, cursor));
    if (!query) return list.remove();
    from = cursor - query[1].length - 1;
    const search = query[1].toLowerCase();
    options = app.model.terms
      .filter((t) => t.name.toLowerCase().includes(search))
      .toSorted(
        (a, b) =>
          Number(b.name.toLowerCase().startsWith(search)) - Number(a.name.toLowerCase().startsWith(search)) ||
          Number(b.context === term?.context) - Number(a.context === term?.context),
      );
    if (!options.length) return list.remove();
    active = 0;
    list.replaceChildren(
      ...options.map((t, i) =>
        h(
          "div",
          {
            role: "option",
            "aria-selected": String(!i),
            onmousedown: (e) => {
              e.preventDefault();
              accept(t);
            },
          },
          t.name,
          h("small", {}, app.ix.homesById.get(t.context)?.name),
        ),
      ),
    );
    const rect = editor.view.coordsAtPos(cursor);
    (host.closest("dialog") ?? document.body).append(list);
    list.scrollTop = 0;
    list.style.left = Math.max(8, Math.min(rect.left, innerWidth - list.offsetWidth - 8)) + "px";
    list.style.top =
      (rect.bottom + list.offsetHeight > innerHeight ? Math.max(8, rect.top - list.offsetHeight) : rect.bottom + 4) +
      "px";
  }
  let changed = false;
  const editor = new Editor({
    element: host,
    injectCSS: false,
    extensions: [paragraph, Text, mention, emphasis, Code, url, UndoRedo],
    content: content(app, term),
    enableInputRules: false,
    enablePasteRules: false,
    editorProps: {
      attributes: { role: "textbox", "aria-label": label, class: "inline-field" },
      transformPastedText: (text) => text.replace(/\s+/g, " "),
      handleKeyDown(view, event) {
        if (event.isComposing) return false;
        if (list.isConnected) {
          if (["ArrowUp", "ArrowDown"].includes(event.key)) {
            list.children[active].setAttribute("aria-selected", "false");
            active = (active + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
            list.children[active].setAttribute("aria-selected", "true");
            list.children[active].scrollIntoView({ block: "nearest" });
            return true;
          }
          if (event.key === "Tab" || event.key === "Enter") {
            accept(options[active]);
            return true;
          }
          if (event.key === "Escape") {
            list.remove();
            return true;
          }
        }
        if (event.key === "Escape" || event.key === "Enter") {
          view.dom.blur();
          if (!term && event.key === "Enter") host.closest("form")?.requestSubmit();
          return true;
        }
        return false;
      },
    },
    onUpdate: () => {
      changed = true;
      suggest();
    },
    onBlur() {
      list.remove();
      if (save && changed) {
        const result = readDefinition(editor);
        if (result.definition !== term?.definition) save(result);
      }
    },
  });
  host.dispose = () => {
    list.remove();
    editor.destroy();
  };
  return { host, read: () => readDefinition(editor) };
}
