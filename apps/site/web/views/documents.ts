// The Documents and Decision Records of a repository: those of one Bounded Context on its own
// page, all of them on a page of theirs, and what one of them says.

import type { Block, DecisionRecord, DocumentSummary, Inline, Target } from "@clarity/architecture/document";
import type { DocumentPayload, DocumentsPayload } from "../../payload.ts";
import type { App } from "../app.ts";
import { fold } from "../changes.ts";
import { canOpen, fetchBeside, fetchDocument, pictureAddress } from "../data.ts";
import { append, h } from "../dom.ts";
import type { Child } from "../dom.ts";
import { contextHref } from "../graphs.ts";
import { drawMermaid } from "../mermaid.ts";
import { contextLink, finding, joinList, pageHeading, selectionHeading } from "../ui.ts";
import { diagramHrefs } from "./architecture.ts";

/** What the server last answered with, for one load of the model. Any change to a Markdown file loads it again. */
let kept: { version: number; survey: Promise<DocumentsPayload>; ready?: DocumentsPayload } | null = null;
let opened: { version: number; path: string; ready: DocumentPayload } | null = null;

/** Fill a place from the survey: at once where it has been read, and otherwise when it has. */
export function withDocuments(app: App, draw: (survey: DocumentsPayload) => Child[]): HTMLDivElement {
  const place = h("div", {});
  if (kept?.version !== app.data.version)
    kept = { version: app.data.version, survey: fetchBeside<DocumentsPayload>("documents") };
  const now = kept;
  if (now.ready) return append(place, draw(now.ready));
  place.append(h("p", { class: "loading", role: "status" }, "Looking for Documents…"));
  void app.wait(
    now.survey.then(
      (survey) => {
        now.ready = survey;
        place.replaceChildren();
        append(place, draw(survey));
      },
      (error: unknown) => {
        if (kept === now) kept = null;
        place.replaceChildren(failed(error));
      },
    ),
  );
  return place;
}

const failed = (error: unknown): HTMLElement =>
  h(
    "p",
    { class: "alarm", role: "alert" },
    `The Documents could not be read. ${error instanceof Error ? error.message : String(error)}`,
  );

/** The id a heading of a Document has on the page, which no part of the page itself can have. */
const headingId = (id: string): string => `doc-${id}`;

export function documentHref(path: string, at?: string): string {
  const address = `#/document/${path.split("/").map(encodeURIComponent).join("/")}`;
  return at ? `${address}?${new URLSearchParams({ at: headingId(at) })}` : address;
}

/** The number or the date a Decision Record is filed under, and its status where that is not simply accepted. */
const filedAs = (path: string): string =>
  /^(\d{4}-\d{2}-\d{2}|\d+)(?=\D)/.exec(path.slice(path.lastIndexOf("/") + 1))?.[0] ?? "";
const isPast = (status: string): boolean => /^(superseded|deprecated|rejected)/i.test(status);
const status = (d: DecisionRecord): Child =>
  d.status && d.status.toLowerCase() !== "accepted" ? h("span", { class: "decision-status" }, d.status) : null;

const newestFirst = (decisions: DecisionRecord[]): DecisionRecord[] => decisions.toReversed();

function decisionRow(app: App, d: DecisionRecord, withContexts: boolean): HTMLLIElement {
  return h(
    "li",
    { class: isPast(d.status) ? "past" : null },
    h("span", { class: "filed-as" }, filedAs(d.path)),
    h(
      "span",
      {},
      h("a", { href: documentHref(d.path), title: d.path }, d.title),
      " ",
      status(d),
      withContexts && d.contexts.length
        ? h("span", { class: "row-meta" }, joinList(d.contexts.map((c) => contextLink(app, c))))
        : null,
    ),
  );
}

/** A list with a box to narrow it. The words typed are kept in the address, so a link and Back keep them. */
function decisionList(app: App, decisions: DecisionRecord[], withContexts = false): Child[] {
  const list = h("ol", { class: "decision-list" });
  const count = h("p", { class: "hint", role: "status" });
  const draw = (typed: string): void => {
    const wanted = typed.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = newestFirst(decisions).filter((d) => {
      const names = withContexts ? d.contexts.map((c) => app.ix.contextsById.get(c)?.name ?? "") : [];
      const all = [d.title, d.path, d.status, ...names].join(" ").toLowerCase();
      return wanted.every((word) => all.includes(word));
    });
    list.replaceChildren(...shown.map((d) => decisionRow(app, d, withContexts)));
    count.textContent = wanted.length ? `${shown.length} of ${decisions.length}` : "";
  };
  const typed = app.route.query.get("find") ?? "";
  draw(typed);
  if (decisions.length <= 8) return [list];
  const box = h("input", {
    type: "search",
    class: "decision-find",
    value: typed,
    placeholder: "Find a Decision Record",
    "aria-label": "Find a Decision Record",
  });
  box.addEventListener("input", () => {
    app.replaceQuery({ find: box.value || null });
    draw(box.value);
  });
  return [h("div", { class: "decision-tools" }, box, count), list];
}

const documentList = (documents: DocumentSummary[]): HTMLElement | null =>
  documents.length
    ? h(
        "ul",
        { class: "document-list" },
        documents.map((d) =>
          h("li", {}, h("a", { href: documentHref(d.path) }, d.title), h("span", { class: "row-meta" }, d.path)),
        ),
      )
    : null;

const section = (title: string, count: number, ...body: Child[]): HTMLElement =>
  h("section", { class: "documents-section" }, h("h2", {}, title, " ", h("span", { class: "tally" }, count)), ...body);

const howTo = (): Child[] => [
  h(
    "p",
    { class: "hint" },
    "Clarity shows the Markdown files beside each GLOSSARY.md, and the Decision Records in docs/adr. Say otherwise in a file named clarity.toml beside GLOSSARY-MAP.md:",
  ),
  h(
    "pre",
    {},
    [
      "[documents]",
      'include = ["*.md", "docs/**/*.md"]',
      "",
      "[decisions]",
      'include = ["architecture/decisions/*.md"]',
    ].join("\n"),
  ),
];

/** What is written about one Bounded Context. */
export function contextDocuments(app: App, id: string): HTMLElement {
  return withDocuments(app, ({ documents, decisions }) => {
    const own = documents.filter((d) => d.contexts.includes(id));
    const decided = decisions.filter((d) => d.contexts.includes(id));
    if (!own.length && !decided.length)
      return [h("p", { class: "empty" }, "Nothing is written about this context that Clarity can find."), ...howTo()];
    return [
      own.length ? section("Documents", own.length, documentList(own)) : null,
      decided.length ? section("Decision Records", decided.length, decisionList(app, decided)) : null,
    ];
  });
}

/** Links to what is written about the shape of one context's software, for its Architecture. */
export function architectureDocuments(app: App, id: string): HTMLElement {
  return withDocuments(app, ({ documents }) => {
    const own = documents.filter((d) => d.contexts.includes(id) && /(^|\/)architecture[^/]*$/i.test(d.path));
    return own.length
      ? [
          h(
            "p",
            { class: "proposed-links" },
            h("strong", {}, "Why it is shaped this way "),
            joinList(own.map((d) => h("a", { href: documentHref(d.path), title: d.path }, d.title))),
          ),
        ]
      : [];
  });
}

/** Links to what is written about one Module: the Documents at its path, and the Decision Records that name it. */
export function moduleDocuments(app: App, module: string): HTMLElement {
  return withDocuments(app, ({ documents, decisions }) => {
    const links = (of: DocumentSummary[], label: string): Child =>
      of.length
        ? h(
            "p",
            { class: "proposed-links" },
            h("strong", {}, `${label} `),
            joinList(of.map((d) => h("a", { href: documentHref(d.path), title: d.path }, d.title))),
          )
        : null;
    return [
      links(
        documents.filter((d) => d.path.slice(0, d.path.lastIndexOf("/")) === module),
        "Documents",
      ),
      links(
        newestFirst(decisions.filter((d) => d.modules.some((m) => m.replace(/^\.\/|\/+$/g, "") === module))),
        "Decision Records",
      ),
    ];
  });
}

/** Every Document and Decision Record, with those that are about no context. */
export function documentsView(app: App): HTMLDivElement {
  return h(
    "div",
    { class: "view documents" },
    pageHeading(app, "Documents"),
    withDocuments(app, ({ documents, decisions, findings }) => [
      documents.length || decisions.length ? null : howTo(),
      documents.length
        ? section(
            "Documents",
            documents.length,
            documentList(documents.filter((d) => !d.contexts.length)),
            app.model.contexts.map((c) => {
              const own = documents.filter((d) => d.contexts.includes(c.id));
              return own.length
                ? fold(
                    app,
                    `documents|${c.id}`,
                    [h("span", {}, c.name), h("span", { class: "row-meta" }, own.length)],
                    [documentList(own)],
                    "fold-row",
                  )
                : null;
            }),
          )
        : null,
      decisions.length ? section("Decision Records", decisions.length, decisionList(app, decisions, true)) : null,
      findings.length
        ? section(
            "Findings",
            findings.length,
            h(
              "div",
              { class: "findings" },
              findings.map((f) => finding(app, f)),
            ),
          )
        : null,
    ]),
  );
}

/** The Document that is drawn, and which contexts the glossaries it may link to are of. */
interface Here {
  path: string;
  glossaries: Record<string, string>;
}

/** Where a link in a Document leads on the Site. */
function addressOf(to: Target, here: Here): string | null {
  if ("url" in to) return /^(https?|mailto):/i.test(to.url) ? to.url : null;
  if ("file" in to) return null;
  if (!("document" in to)) return documentHref(here.path, to.at);
  // The files of the model have pages that say more than their text does.
  const context = here.glossaries[to.document];
  if (context) return contextHref(context);
  if (to.document === "GLOSSARY-MAP.md") return "#/overview";
  if (to.document === "MODULE-MAP.md") return "#/modules";
  return canOpen(to.document) ? documentHref(to.document, to.at) : null;
}

function inline(content: Inline[], here: Here): Child[] {
  return content.map((c): Child => {
    if (typeof c === "string") return c;
    if (c.type === "code") return h("code", {}, c.text);
    if (c.type === "break") return h("br");
    if (c.type === "image") {
      // A picture from elsewhere would tell its server who is reading, so it is only linked to.
      if ("file" in c.from) {
        const src = pictureAddress(c.from.file);
        return src ? h("img", { src, alt: c.alt, loading: "lazy" }) : c.alt;
      }
      const href = addressOf(c.from, here);
      return href ? h("a", { href, target: "_blank", rel: "noreferrer" }, c.alt || href) : c.alt;
    }
    const inner = inline(c.content, here);
    if (c.type !== "link") return h(c.type, {}, ...inner);
    const href = addressOf(c.to, here);
    if (href) return h("a", href.startsWith("#") ? { href } : { href, target: "_blank", rel: "noreferrer" }, ...inner);
    const file = "file" in c.to ? c.to.file : "document" in c.to ? c.to.document : null;
    return h("span", { class: "file-link", title: file }, ...inner);
  });
}

function drawn(blocks: Block[], here: Here): Child[] {
  const text = (content: Inline[]): Child[] => inline(content, here);
  return blocks.map((b): Child => {
    if (b.type === "heading") {
      // The page's own title is the only heading of the first level.
      const tag = (["h2", "h2", "h3", "h4", "h5", "h6"] as const)[Math.min(b.depth, 6) - 1];
      return h(tag, { id: headingId(b.id) }, ...text(b.content));
    }
    if (b.type === "paragraph") return h("p", {}, ...text(b.content));
    if (b.type === "code")
      return h("pre", { tabindex: "0", dataset: { language: b.language.toLowerCase() } }, h("code", {}, b.text));
    if (b.type === "quote") return h("blockquote", {}, ...drawn(b.content, here));
    if (b.type === "rule") return h("hr");
    if (b.type === "list") {
      const items = b.items.map(({ done, content }) =>
        h(
          "li",
          { class: done === null ? null : "task" },
          done === null ? null : h("input", { type: "checkbox", checked: done, disabled: true }),
          // An item of one paragraph is a line of its list, and not a paragraph in it.
          content.length && content[0].type === "paragraph" ? text(content[0].content) : null,
          ...drawn(content[0]?.type === "paragraph" ? content.slice(1) : content, here),
        ),
      );
      return b.start === null ? h("ul", {}, items) : h("ol", { start: b.start }, items);
    }
    const cell = (tag: "th" | "td", content: Inline[], i: number): HTMLElement =>
      h(tag, { class: b.align[i] ? `align-${b.align[i]}` : null }, ...text(content));
    return h(
      "div",
      { class: "table-frame", tabindex: "0", role: "region", "aria-label": "Table" },
      h(
        "table",
        {},
        h(
          "thead",
          {},
          h(
            "tr",
            {},
            b.head.map((c, i) => cell("th", c, i)),
          ),
        ),
        h(
          "tbody",
          {},
          b.rows.map((row) =>
            h(
              "tr",
              {},
              row.map((c, i) => cell("td", c, i)),
            ),
          ),
        ),
      ),
    );
  });
}

/** One Document, read in full. */
export function documentView(app: App, path: string): HTMLDivElement {
  const page = h("div", { class: "view document" });
  const show = (document: DocumentPayload, survey: DocumentsPayload | null): void => {
    const decision = survey?.decisions.find((d) => d.path === path);
    const listed = decision ?? survey?.documents.find((d) => d.path === path);
    const headings = document.blocks.flatMap((b) => (b.type === "heading" && b.depth <= 3 ? [b] : []));
    const body = h(
      "div",
      { class: "document-body" },
      ...drawn(document.blocks, { path, glossaries: survey?.glossaries ?? {} }),
    );
    page.replaceChildren(
      selectionHeading(
        decision ? "Decision Record" : "Document",
        [
          h("a", { href: "#/documents" }, "Documents"),
          listed?.contexts.length
            ? joinList(
                listed.contexts.map((c) =>
                  h("a", { href: `${contextHref(c)}?panel=documents` }, app.ix.contextsById.get(c)?.name ?? c),
                ),
              )
            : null,
        ].filter(Boolean),
        document.title,
        [decision ? status(decision) || decision.status : null, h("code", {}, path)],
      ),
      h(
        "div",
        { class: ["document-page", headings.length > 2 ? "outlined" : null] },
        headings.length > 2
          ? h(
              "nav",
              { class: "document-outline", "aria-label": "On this page" },
              h(
                "details",
                { open: matchMedia("(min-width: 1180px)").matches },
                h("summary", {}, "On this page"),
                h(
                  "ul",
                  {},
                  headings.map((b) =>
                    h(
                      "li",
                      { class: `depth-${b.depth}` },
                      h(
                        "a",
                        { href: documentHref(path, b.id) },
                        body.querySelector(`#${CSS.escape(headingId(b.id))}`)!.textContent,
                      ),
                    ),
                  ),
                ),
              ),
            )
          : null,
        body,
      ),
    );
    void app.wait(drawMermaid(body));
    // A Document beside an Architecture Model names its Diagrams in code, as in `shop-parts`.
    const drawings = body.querySelectorAll('.file-link[title$=".c4"], .file-link[title$=".likec4"]');
    if (drawings.length)
      void diagramHrefs(app).then((hrefs) => {
        if (hrefs.size)
          for (const file of drawings) {
            const link = h("a", { href: "#/structure", title: "Show the Diagrams" });
            link.append(...file.childNodes);
            file.replaceWith(link);
          }
        for (const code of body.querySelectorAll(":not(pre) > code")) {
          const href = hrefs.get(code.textContent);
          if (!href || code.closest("a")) continue;
          const link = h("a", { href, title: "Show this Diagram" });
          code.replaceWith(link);
          link.append(code);
        }
      });
  };
  const survey = kept?.version === app.data.version ? kept.ready : undefined;
  if (survey && opened?.version === app.data.version && opened.path === path) {
    show(opened.ready, survey);
    return page;
  }
  const { version } = app.data;
  page.append(h("p", { class: "loading", role: "status" }, "Opening the Document…"));
  // Drawing the survey fills `kept`, which says what the Document is about.
  withDocuments(app, () => []);
  const surveyed = kept!.survey.catch(() => null);
  void app.wait(
    Promise.all([fetchDocument(path), surveyed]).then(
      ([document, found]) => {
        opened = { version, path, ready: document };
        show(document, found);
      },
      (error: unknown) =>
        page.replaceChildren(
          pageHeading(app, "No such Document"),
          h("p", { class: "lede" }, error instanceof Error ? error.message : String(error)),
          h("p", {}, h("a", { href: "#/documents" }, "All Documents")),
        ),
    ),
  );
  return page;
}
