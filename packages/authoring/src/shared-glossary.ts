import { posix } from "node:path";
import { slug, type Finding, type ModelFiles, type Written } from "@clarity/model";
import { parseGlossaryMap, readFrontMatter } from "./glossary-md.ts";
import { MAP_FILE } from "./glossary-format.ts";

type Changes = Map<string, string | null>;
const nested = /^##\s+Nested contexts$/i;

// Keep line endings and fenced examples intact while changing the heading depth.
function linesOf(text: string) {
  let fenced = false;
  return (text.match(/[^\n]*\n|[^\n]+$/g) ?? []).map((raw) => {
    if (raw.trimStart().startsWith("```")) fenced = !fenced;
    return { raw, heading: !fenced && /^#{1,6}\s/.test(raw.trim()) ? raw.trim() : "" };
  });
}

function deepen(text: string, compact: boolean) {
  const lines = linesOf(text);
  const language = lines.findIndex((l) => l.heading === "## Language");
  const implicit = compact && language === 1;
  return lines
    .map(({ raw, heading }, i) => {
      if (implicit && i === language) return "";
      return heading ? raw.replace(/^(\s*)#/, "$1###") : raw;
    })
    .join("");
}

/** Each child uses the ordinary Glossary grammar two heading levels deeper.
 * A bare list of Terms is shorthand for a child with an implicit Language heading.
 * The reader pads each part to retain the physical line numbers. The Writer
 * uses the same parts without padding, addressed by the map's path and fragment. */
export function splitGlossary(text: string, file: string, diagnostics: Finding[]) {
  if (!/##\s+Nested contexts/i.test(text)) return null;
  const lines = linesOf(text);
  const start = lines.findIndex((l) => nested.test(l.heading));
  if (start < 0) return null;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const slice = (a: number, b?: number) =>
    lines
      .slice(a, b)
      .map((l) => l.raw)
      .join("");
  const children = new Map<
    string,
    { text: string; original: string; line: number; offset: number; compact: boolean }
  >();
  let end = start + 1;
  while (end < lines.length && !/^#{1,2}\s/.test(lines[end].heading)) end++;
  const report = (line: number, message: string) =>
    diagnostics.push({ severity: "error", code: "syntax", file, line, message });
  if (lines.slice(end).some((l) => nested.test(l.heading)))
    report(start + 1, "Use one ## Nested contexts heading per Glossary.");
  let first = start + 1;
  while (first < end && !/^###\s/.test(lines[first].heading)) first++;
  for (let i = first; i < end;) {
    const anchor = slug(lines[i].heading.slice(3));
    let stop = i + 1;
    while (stop < end && !/^###\s/.test(lines[stop].heading)) stop++;
    if (!anchor || children.has(anchor))
      report(i + 1, "Give each Nested Bounded Context a unique heading with letters or numbers.");
    else {
      const body = lines.slice(i, stop);
      const compact = !body.some((l) => /^####\s+Language$/.test(l.heading));
      const standalone = body
        .map(({ raw, heading }, n) => {
          if (!heading) return raw;
          const line = raw.replace(/^(\s*)##/, "$1");
          return n === 0 && compact ? line.trimEnd() + eol + "## Language" + eol : line;
        })
        .join("");
      children.set(anchor, {
        text: standalone,
        original: slice(i, stop),
        line: i + 1,
        offset: i - Number(compact),
        compact,
      });
    }
    i = stop;
  }
  const before = slice(0, start),
    after = slice(end);
  const intro = slice(start + 1, first);
  if (/^\s*\*\*.+?\*\*\s*:/m.test(intro))
    report(start + 1, "Give Terms under ## Nested contexts a ### context heading.");
  return { children, before, after, start, end, header: slice(start, first), intro, eol };
}

/** A command can touch both sides of a boundary in the same file. Keep the
 * parts independent until every edit succeeds, then write each file once. */
export function sharedGlossaries(files: ModelFiles) {
  const map = files.read(MAP_FILE);
  const layouts = new Map<string, NonNullable<ReturnType<typeof splitGlossary>>>();
  const parts = new Map<string, string>();
  const diagnostics: Finding[] = [];
  if (map) {
    const entries = parseGlossaryMap(readFrontMatter(map, MAP_FILE).body, MAP_FILE, "3").contexts;
    for (const path of new Set(entries.map((c) => posix.normalize(c.path.split("#")[0])))) {
      const text = files.read(path);
      if (text !== null) parts.set(path, text);
      const layout = text && splitGlossary(text, path, diagnostics);
      if (!layout) continue;
      layouts.set(path, layout);
      parts.set(path, layout.before + layout.after);
      for (const [anchor, child] of layout.children) parts.set(path + "#" + anchor, child.text);
    }
  }
  const source: ModelFiles = {
    paths: () => files.paths(),
    read: (path) => parts.get(path) ?? (path.includes("#") ? null : files.read(path)),
  };
  function combine(changes: Changes) {
    if (diagnostics.length) throw new Error(diagnostics[0].message);
    const out: Changes = new Map(changes);
    const paths = new Set(
      [...changes.keys()].filter((p) => p.includes("#") || layouts.has(p)).map((p) => p.split("#")[0]),
    );
    for (const path of paths) {
      const layout = layouts.get(path);
      const parent = changes.has(path) ? changes.get(path) : source.read(path);
      if (parent == null && layout && !layout.children.size) continue;
      if (parent == null)
        throw new Error("Extract the nested contexts to their own Glossaries before removing this Glossary.");
      const eol = layout?.eol ?? (parent.includes("\r\n") ? "\r\n" : "\n");
      const anchors = new Set(layout?.children.keys());
      for (const key of changes.keys()) if (key.startsWith(path + "#")) anchors.add(key.slice(path.length + 1));
      let nestedText = "";
      for (const anchor of anchors) {
        const key = path + "#" + anchor;
        out.delete(key);
        const child = layout?.children.get(anchor);
        const next = changes.get(key);
        if (next === null) continue;
        const body =
          next === undefined || next === child?.text ? child!.original : deepen(next, child?.compact ?? false);
        if (nestedText && !nestedText.endsWith("\n")) nestedText += eol;
        if (!child && nestedText && !nestedText.endsWith(eol + eol)) nestedText += eol;
        nestedText += body;
      }
      if (!nestedText && !layout?.intro.trim()) {
        out.set(path, parent);
        continue;
      }
      const header = layout?.header ?? "## Nested contexts" + eol + eol;
      // Keep an existing block where it was. For a new block, put the
      // definitions before the parent's Outside Term headings so Markdown
      // links to the new context land on its definition.
      let at = parent.length;
      if (!layout) {
        const lines = linesOf(parent);
        const outside = lines.findIndex((l) => /^##\s+From other contexts$/i.test(l.heading));
        if (outside >= 0) at = lines.slice(0, outside).reduce((n, l) => n + l.raw.length, 0);
      }
      if (layout?.after && parent.endsWith(layout.after)) at -= layout.after.length;
      else if (layout?.after && parent.startsWith(layout.before)) at = layout.before.length;
      const prefix = parent.slice(0, at);
      function gapAfter(text: string) {
        if (!text) return "";
        if (!text.endsWith("\n")) return layout ? eol : eol + eol;
        return layout || text.endsWith(eol + eol) ? "" : eol;
      }
      const content = header + (header.endsWith("\n") ? "" : eol) + nestedText;
      const separator = at === parent.length ? "" : gapAfter(content);
      out.set(path, prefix + gapAfter(prefix) + content + separator + parent.slice(at));
    }
    return out;
  }
  function written(result: Written): Written {
    if (result.refused) return result;
    if (diagnostics.length) return { files: {}, changed: [], leftAlone: [], refused: diagnostics[0].message };
    for (const item of [...result.changed, ...result.leftAlone]) {
      const [file, anchor] = item.file.split("#");
      const layout = layouts.get(file);
      if (!layout) continue;
      item.file = file;
      if (anchor) item.line += layout.children.get(anchor)?.offset ?? 0;
      else if (item.line > layout.start) item.line += layout.end - layout.start;
    }
    const updated: Record<string, string> = {};
    for (const [path, text] of combine(new Map(Object.entries(result.files)))) {
      if (text !== null) updated[path] = text;
    }
    return { ...result, files: updated };
  }
  return { source, combine, written };
}
