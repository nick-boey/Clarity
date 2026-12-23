// The Site supplies identities and new words. Only the Writer chooses files and line numbers.
import { normalise, slug } from "@clarity/model";
import type { Model, ModelFiles, Term } from "@clarity/model";
import { CARDINALITY_WORDS, GLOSSARY_FILE, KEYS, MAP_FILE, fileLines, read, readParts } from "./glossary-format.ts";
import { sharedGlossaries } from "./shared-glossary.ts";
import { renameParts } from "./writer.ts";
import { contextIndent, parseGlossaryMap, readFrontMatter } from "./glossary-md.ts";

import { updateOutsideTerms } from "./outside-terms.ts";
import type { GlossaryEdit } from "./glossary-edit.ts";
function words(value: string, label: string, optional = false) {
  if (typeof value !== "string" || /[\r\n\0]/.test(value) || (!optional && !value.trim()))
    throw new Error(`Enter ${label} on one line.`);
  return value.trim();
}
function nameOf(value: string) {
  const name = words(value, "a name");
  if (!slug(name) || /[*[\]`]/.test(name))
    throw new Error("Choose a name with letters or numbers and no Markdown delimiters.");
  return name;
}
const heading = /^\s*#{1,6}\s/;
const annotation = /^\s*(?:[-+*]\s+)?_[^_]+_\s*:/;
function block(lines: string[], title: string, end: RegExp) {
  // Examples inside fenced code are never destinations for an insertion or deletion.
  // The reader treats every heading below level two in Language as a Group.
  let fenced = false;
  const headings = lines.map((line) => {
    if (line.trimStart().startsWith("```")) fenced = !fenced;
    return fenced ? "" : line.trim().replace(/^#{3,6}\s+/, "### ");
  });
  const matches = (line: string) =>
    title.startsWith("### ") || title === "## Language" ? line === title : line.toLowerCase() === title.toLowerCase();
  const start = headings.findIndex(matches);
  if (start < 0) throw new Error(`Could not find ${title}.`);
  if (headings.slice(start + 1).some(matches)) throw new Error(`More than one heading matches ${title}.`);
  const stop = headings.findIndex((l, i) => i > start && end.test(l));
  return { start, stop: stop < 0 ? lines.length : stop };
}
function groupRange(lines: string[], group: string | null) {
  const lang = block(lines, "## Language", /^\s*#{1,2}\s/);
  const range = block(lines.slice(lang.start, lang.stop), group ? "### " + group : "## Language", heading);
  return { start: lang.start + range.start, stop: lang.start + range.stop };
}
const startsTerm = /^\s*\*\*.+?\*\*\s*:/;
const opaque = /^\s*(?:<!--|```|~~~|\||> |\[[^\]]+\]:)/;
function termLines(lines: string[], term: Term) {
  const start = term.source!.line! - 1;
  let stop = start + 1;
  while (stop < lines.length && !heading.test(lines[stop]) && !startsTerm.test(lines[stop])) stop++;
  // Only take the paragraph and its annotations. Trailing notes stay in place.
  let annotated = false;
  for (let i = start + 1; i < stop; i++) {
    if (annotation.test(lines[i])) annotated = true;
    else if (opaque.test(lines[i]) || (annotated && lines[i].trim())) {
      if (lines.slice(i, stop).some((l) => annotation.test(l)))
        throw new Error("Cannot safely separate annotations from the surrounding Markdown.");
      stop = i;
      break;
    }
  }
  while (stop > start + 1 && !lines[stop - 1].trim()) stop--;
  return { start, stop };
}

/** Replace the selected lines only. Textareas normalise newlines to LF. Keep the
 * original terminators on the unchanged prefix, suffix and end of the selection. */
function sourceChange(text: string, edit: Extract<GlossaryEdit, { kind: "source" }>) {
  const { from, to, original } = edit;
  const { lines } = fileLines(text);
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 1 ||
    to < from ||
    to > lines.length ||
    typeof edit.text !== "string" ||
    /[\r\0]/.test(edit.text)
  )
    throw new Error("Invalid source lines.");
  const selected = lines.slice(from - 1, to);
  if (selected.map((l) => l.text).join("\n") !== original)
    throw new Error("These lines changed. Reopen the source before saving.");
  const next = edit.text.split("\n");
  const eol = selected.find((l) => l.eol)?.eol || lines.find((l) => l.eol)?.eol || "\n";
  let suffix = 0;
  while (suffix < next.length && suffix < selected.length && next.at(-1 - suffix) === selected.at(-1 - suffix)!.text)
    suffix++;
  const replacement = next
    .map((value, i) => {
      const old = i >= next.length - suffix ? selected[i + selected.length - next.length] : selected[i];
      return value + (i === next.length - 1 ? selected.at(-1)!.eol : old?.eol || eol);
    })
    .join("");
  const raw = (line: (typeof lines)[number]) => line.text + line.eol;
  return (
    lines
      .slice(0, from - 1)
      .map(raw)
      .join("") +
    replacement +
    lines.slice(to).map(raw).join("")
  );
}

export async function editGlossary(files: ModelFiles, edit: GlossaryEdit): Promise<Map<string, string | null>> {
  if (edit.kind === "source") return editParts(files, edit);
  const shared = sharedGlossaries(files);
  return shared.combine(await editParts(shared.source, edit));
}
async function editParts(files: ModelFiles, edit: GlossaryEdit): Promise<Map<string, string | null>> {
  const translated = edit.kind === "source" ? await read(files) : await readParts(files);
  const { model } = normalise(translated.model);
  const mapText = files.read(MAP_FILE);
  if (!mapText || translated.formatVersion !== "3") throw new Error("Editing requires a Glossary Map in version 3.");
  if (edit.kind === "source") {
    const file = edit.file;
    if (
      typeof file !== "string" ||
      file.split("/").some((part) => !part || part === "." || part === ".." || part.includes("\\")) ||
      !translated.files.includes(file) ||
      !(file === MAP_FILE || file === GLOSSARY_FILE || file.endsWith("/" + GLOSSARY_FILE))
    )
      throw new Error("Choose a Glossary or the Glossary Map of this model.");
    const text = files.read(file);
    if (text === null) throw new Error("The source file was removed.");
    const changed = sourceChange(text, edit);
    if (!changed.trim()) throw new Error("The source file cannot be empty.");
    return new Map([[file, changed]]);
  }
  const map = parseGlossaryMap(readFrontMatter(mapText, MAP_FILE).body, MAP_FILE, "3");
  const changes = new Map<string, string | null>();
  const homes = [...model.contexts, ...model.externalSystems];
  function home(id: string) {
    const found = homes.find((c) => c.id === id);
    if (!found) throw new Error("Choose a Bounded Context.");
    return found;
  }
  function term(id: string) {
    const found = model.terms.find((t) => t.id === id);
    if (!found?.source?.line) throw new Error("Choose a Term.");
    return found;
  }
  const listed = (id: string) => {
    const found = map.contexts.find((c) => c.id === id);
    if (
      !found ||
      !/(?:^|\/)GLOSSARY\.md(?:#[a-z0-9-]+)?$/.test(found.path) ||
      map.contexts.filter((c) => c.path === found.path).length !== 1
    )
      throw new Error("Choose a Bounded Context with its own Glossary link in this model.");
    return found;
  };
  const staged: ModelFiles = {
    paths: () => files.paths(),
    read: (path) => (changes.has(path) ? changes.get(path)! : files.read(path)),
  };
  const readStaged = async () => normalise((await readParts(staged)).model).model;
  const opened = new Map<string, ReturnType<typeof fileLines>>();
  function open(path: string) {
    let file = opened.get(path);
    if (!file) {
      const text = staged.read(path);
      if (text === null) throw new Error("Could not find the Glossary.");
      file = fileLines(text);
      opened.set(path, file);
    }
    return file;
  }
  function flush() {
    for (const [path, file] of opened) {
      const text = file.text();
      if (text !== staged.read(path)) changes.set(path, text);
    }
    opened.clear();
  }
  async function declarations(desired?: Model, chosen: Term[] = [], context?: string) {
    const current = await readStaged();
    updateOutsideTerms(model, current, desired ?? current, (id) => open(listed(id).path), chosen, context);
    flush();
  }
  const linesOf = (path: string) => {
    const text = files.read(path);
    if (text === null) throw new Error("Could not find the Glossary.");
    const original = fileLines(text).lines;
    const lines = original.map((l) => l.text);
    const endings = original.map((l) => l.eol);
    const usual = endings.find(Boolean) ?? "\n";
    // A splice keeps the exact terminators on both sides, including a missing final newline.
    function splice(at: number, count: number, ...content: string[]) {
      const replacement = content.map((_, i) => (i < count ? endings[at + i] : usual));
      if (at + count === lines.length && content.length) {
        replacement[content.length - 1] = endings.at(-1) ?? "";
        if (at && !endings[at - 1]) endings[at - 1] = usual;
      }
      lines.splice(at, count, ...content);
      endings.splice(at, count, ...replacement);
    }
    function insert(at: number, ...content: string[]) {
      while (at && !lines[at - 1].trim()) at--;
      splice(at, 0, ...content);
    }
    return { lines, splice, insert, save: () => changes.set(path, lines.map((line, i) => line + endings[i]).join("")) };
  };
  // Moving the start of a Term Relationship uses its old identity for removal,
  // then the new Term's Source Location in the intermediate model.
  if (edit.kind === "relationship" && edit.previousTerm !== undefined && edit.previousTerm !== edit.term) {
    if (edit.index === undefined) throw new Error("Choose an existing Term Relationship.");
    const removed = await editParts(files, {
      kind: "deleteRelationship",
      term: edit.previousTerm,
      index: edit.index,
    });
    const moved = await editParts(
      { paths: () => files.paths(), read: (path) => removed.get(path) ?? files.read(path) },
      { ...edit, previousTerm: undefined, index: undefined },
    );
    return new Map([...removed, ...moved]);
  }
  const mapFile = linesOf(MAP_FILE);
  const mapLines = mapFile.lines;
  function crossingLines(line: number, skip: (upstream: string, downstream: string) => boolean) {
    return model.contextRelationships
      .filter((r) => r.source?.line === line && !skip(r.upstream, r.downstream))
      .map(
        (r) => `- **${home(r.downstream).name} ${r.mutual ? "<->" : "->"} ${home(r.upstream).name}**: ${r.description}`,
      );
  }
  function contextName(value: string) {
    const name = nameOf(value);
    if (/[,()<>→↔]/.test(name) || homes.some((h) => h.id === slug(name) || h.name.toLowerCase() === name.toLowerCase()))
      throw new Error("Choose a unique Bounded Context name without punctuation used by the Context Map.");
    return name;
  }
  function newPath(value: string) {
    const folder = words(value, "a folder", true);
    if (
      folder &&
      (/[\\()#:`]/.test(folder) || folder.split("/").some((p) => !p || p.startsWith(".") || p === "node_modules"))
    )
      throw new Error("Choose a folder inside the model.");
    const path = folder ? folder + "/" + GLOSSARY_FILE : GLOSSARY_FILE;
    if (files.read(path) !== null) throw new Error("This folder already has a Glossary.");
    return path;
  }
  if (edit.kind === "extract") {
    const entry = listed(edit.context);
    if (!entry.path.includes("#")) throw new Error("Choose a context in a shared Glossary.");
    const path = newPath(edit.folder);
    const text = files.read(entry.path);
    if (text === null) throw new Error("Could not find the nested heading.");
    const at = entry.source.line - 1;
    mapLines[at] = mapLines[at].replace("](" + entry.path + ")", () => "](" + path + ")");
    mapFile.save();
    changes.set(entry.path, null);
    changes.set(path, text);
    return changes;
  }
  if (edit.kind === "context") {
    const name = contextName(edit.name),
      path = newPath(edit.folder);
    const summary = words(edit.summary, "a summary", true);
    if (summary.startsWith("#")) throw new Error("A summary cannot be a heading.");
    changes.set(path, `# ${name}\n\n${summary ? summary + "\n\n" : ""}## Language\n`);
    if (!mapLines.some((l) => /^## contexts$/i.test(l.trim())))
      mapFile.splice(mapLines.length, 0, "", "## Contexts", "");
    mapFile.insert(block(mapLines, "## Contexts", heading).stop, `- [${name}](${path}) \`${slug(name)}\``);
    mapFile.save();
    return changes;
  }
  if (edit.kind === "crossing" || edit.kind === "deleteCrossing") {
    const { upstream, downstream } = edit;
    listed(downstream);
    const from = home(downstream),
      to = home(upstream);
    if (from === to) throw new Error("Choose two different contexts.");
    const existing = model.contextRelationships.find((r) => r.downstream === downstream && r.upstream === upstream);
    const line = existing?.source?.line;
    const others = line ? crossingLines(line, (up, down) => up === upstream && down === downstream) : [];
    if (edit.kind === "deleteCrossing") {
      if (!line) throw new Error("Choose an existing Context Relationship.");
      mapFile.splice(line - 1, 1, ...others);
    } else {
      if (typeof edit.mutual !== "boolean") throw new Error("Choose the direction.");
      const text = `- **${from.name} ${edit.mutual ? "<->" : "->"} ${to.name}**: ${words(edit.description, "what crosses the boundary")}`;
      if (line) mapFile.splice(line - 1, 1, text, ...others);
      else {
        if (!mapLines.some((l) => /^## relationships$/i.test(l.trim())))
          mapFile.splice(mapLines.length, 0, "## Relationships", "");
        mapFile.insert(block(mapLines, "## Relationships", heading).stop, text);
      }
    }
    mapFile.save();
    return changes;
  }
  if (edit.kind === "rename") {
    const old = term(edit.term);
    listed(old.context);
    if (model.terms.some((t) => t !== old && t.context === old.context && slug(t.name) === slug(nameOf(edit.name))))
      throw new Error("That Term name is already taken.");

    const result = await renameParts(files, { term: edit.term, to: nameOf(edit.name) });
    if (result.refused) throw new Error(result.refused);
    return new Map(Object.entries(result.files));
  }
  if (edit.kind === "accept") {
    const t = term(edit.term);
    if (t.status !== "proposed") throw new Error("Only a Proposed Term can be accepted.");
    const file = open(listed(t.context).path);
    const { start, stop } = termLines(
      file.lines.map((l) => l.text),
      t,
    );
    const status = /^(\s*(?:[-*+]\s+)?_Status_\s*:\s*)proposed(\s*)$/i;
    const matches = file.lines.slice(start + 1, stop).filter((l) => status.test(l.text));
    if (matches.length !== 1) throw new Error("Could not identify a single Proposed Status.");
    matches[0].text = matches[0].text.replace(status, "$1accepted$2");
    flush();
    return changes;
  }
  if (edit.kind === "renameContext" || edit.kind === "renameGroup" || edit.kind === "description") {
    const id = edit.context,
      context = home(id),
      entry = listed(id);
    let renamedPath: string | undefined;
    const file = open(entry.path);
    const lines = file.lines.map((l) => l.text);
    const group = edit.kind === "renameContext" ? null : edit.group;
    if (group !== null && !context.groups.includes(group)) throw new Error("Choose a Group in this Bounded Context.");
    const range = group !== null ? groupRange(lines, group) : null;
    const title = range?.start ?? lines.findIndex((l) => /^\s*#\s+/.test(l));
    const mapLine = open(MAP_FILE).lines[entry.source.line - 1];
    if (edit.kind === "description") {
      const text = words(edit.description, "a description", true);
      if (heading.test(text) || startsTerm.test(text) || annotation.test(text) || opaque.test(text))
        throw new Error("Enter a paragraph of prose.");
      const end = range?.stop ?? lines.findIndex((l) => /^\s*##\s+/.test(l));
      const body = [];
      for (let i = title + 1; i < end; i++) {
        if (startsTerm.test(lines[i]) && group) break;
        if (lines[i].trim()) body.push(i);
      }
      const original = body.map((i) => lines[i].trim()).join(" ");
      const expected = group ? (context.groupDescriptions?.[group] ?? "") : context.summary;
      if (body.some((i) => opaque.test(lines[i]) || heading.test(lines[i])) || (original && original !== expected))
        throw new Error("Cannot safely separate the description from the surrounding Markdown.");
      if (!group && entry.summary) {
        if (original && original !== entry.summary)
          throw new Error("The Glossary and Glossary Map have different descriptions. Reconcile them before editing.");
        const suffix = mapLine.text.trimEnd();
        if (!suffix.endsWith(entry.summary)) throw new Error("Could not locate the description in the Glossary Map.");
        const prefix = suffix.slice(0, -entry.summary.length);
        mapLine.text = (text ? prefix + text : prefix.replace(/\s*[—–-]+\s*$/, "")) + mapLine.text.slice(suffix.length);
      }
      if (body.length) {
        for (const i of body) file.lines[i].removed = true;
        if (text) {
          const first = file.lines[body[0]];
          delete first.removed;
          first.text = text;
        }
      } else if (text && (group || !entry.summary)) {
        if (title < 0) throw new Error("The Glossary has no title.");
        file.lines[title].added = ["", text];
      }
    } else if (edit.kind === "renameGroup") {
      const name = words(edit.name, "a Group name");
      if (context.groups.some((g) => g !== group && g.toLowerCase() === name.toLowerCase()))
        throw new Error("That Group already exists.");
      file.lines[title].text = lines[title].replace(
        /^(\s*#{3,6}\s+).*?(\s*)$/,
        (_, prefix, end) => prefix + name + end,
      );
    } else {
      const name = nameOf(edit.name);
      if (
        /[,()<>→↔]/.test(name) ||
        homes.some((c) => c.id !== id && [c.name.toLowerCase(), c.id.toLowerCase()].includes(name.toLowerCase()))
      )
        throw new Error("Choose a unique Bounded Context name without Context Map punctuation.");
      const same = (v: string) => v.trim().toLowerCase() === context.name.toLowerCase();
      if (title < 0 || !same(lines[title].replace(/^\s*#\s+/, "")))
        throw new Error("The Glossary title must match the Glossary Map before renaming.");
      file.lines[title].text = lines[title].replace(/^(\s*#\s+).*?(\s*)$/, (_, prefix, end) => prefix + name + end);
      if (entry.path.includes("#")) {
        const next = entry.path.split("#")[0] + "#" + slug(name);
        if (next !== entry.path) {
          if (files.read(next) !== null) throw new Error("This Glossary already has that nested heading.");
          mapLine.text = mapLine.text.replace("](" + entry.path + ")", () => "](" + next + ")");
          renamedPath = next;
        }
      }
      mapLine.text = mapLine.text.replace(/\[.+?\]\(/, () => "[" + name + "](");
      for (const n of new Set(map.contextRelationships.map((r) => r.source.line))) {
        const line = open(MAP_FILE).lines[n - 1];
        line.text = line.text.replace(
          /\*\*(.+?)\*\*/,
          (_, ends: string) =>
            "**" +
            ends
              .split(/(\s*(?:<->|->|→|↔|,)\s*)/)
              .map((s) => (same(s) ? name : s))
              .join("") +
            "**",
        );
      }
      // Change context names only in recognised qualifiers and declaration headings.
      for (const path of new Set([...map.contexts, ...map.externalSystems].map((c) => c.path))) {
        if (!path || !files.read(path)) continue;
        let fenced = false,
          language = false,
          questions = false,
          outside = false;
        const relations = new Set(
          model.terms.filter((t) => t.source?.file === path).flatMap((t) => t.relations.map((r) => r.source?.line)),
        );
        for (const [i, l] of open(path).lines.entries()) {
          const trimmed = l.text.trim();
          if (trimmed.startsWith("```")) fenced = !fenced;
          if (fenced) continue;
          if (/^##\s+/.test(trimmed)) {
            language = /^##\s+Language$/.test(trimmed);
            questions = /^##\s+Open questions$/i.test(trimmed);
            outside = /^##\s+From other contexts$/i.test(trimmed);
          } else if (outside && /^#{3,6}\s+/.test(trimmed) && same(trimmed.replace(/^#+\s+/, ""))) {
            l.text = l.text.replace(/^(\s*#+\s+).*?(\s*)$/, (_, prefix, end) => prefix + name + end);
          } else if (questions) {
            l.text = l.text.replace(
              /^(\s*(?:[-*+]\s+)?_Asked of_\s*:\s*)(.*?)(\s*)$/i,
              (all, prefix: string, asked: string, end: string) => (same(asked) ? prefix + name + end : all),
            );
          } else if (
            language &&
            annotation.test(l.text) &&
            (relations.has(i + 1) || /^\s*(?:[-*+]\s+)?_(?:Renamed from|Replaced by)_\s*:/i.test(l.text))
          ) {
            l.text = l.text.replace(/\(([^()]+)\)(?=\s*(?:,|$))/g, (all, v) => (same(v) ? "(" + name + ")" : all));
          }
        }
      }
    }
    flush();
    if (renamedPath) {
      changes.set(entry.path, null);
      changes.set(renamedPath, file.text());
    }
    return changes;
  }
  if (edit.kind === "move" || edit.kind === "promote") {
    const contexts = [...model.contexts];
    const single = edit.kind === "move" ? term(edit.term) : undefined;
    const from = listed(single?.context ?? edit.context);
    const group = edit.kind === "move" ? edit.group : null;
    const members = single ? [single] : model.terms.filter((t) => t.context === from.id && t.group === edit.group);
    if (edit.kind === "promote") {
      const name = contextName(edit.group),
        id = slug(name);
      if (!home(from.id).groups.includes(edit.group)) throw new Error("Choose a Group in this Bounded Context.");
      const path = from.path.split("#")[0] + "#" + id;
      if (files.read(path) !== null) throw new Error("This Glossary already has that nested heading.");
      const line = from.source.line;
      // Match existing children even if the author uses tabs or four spaces.
      // A shallower new first row would adopt the entire sibling branch.
      const sibling = map.contexts.find((c) => c.parent === from.id);
      const indent = " ".repeat(
        sibling ? contextIndent(mapLines[sibling.source.line - 1]) : contextIndent(mapLines[line - 1]) + 2,
      );
      mapFile.splice(line, 0, indent + "- [" + name + "](" + path + ") `" + id + "`");
      mapFile.save();
      map.contexts.push({
        name,
        id,
        path,
        role: null,
        summary: "",
        parent: from.id,
        source: { file: MAP_FILE, line: line + 1 },
      });
      contexts.push({ name, id, role: null, summary: "", groups: [], parent: from.id, inline: true });
      homes.push(contexts.at(-1)!);
    }
    const to = listed(edit.kind === "move" ? edit.context : slug(edit.group));
    const destination = home(to.id);
    if (group !== null && !destination.groups.includes(group))
      throw new Error("Choose a Group in this Bounded Context.");
    if (single && from.id === to.id && single.group === group) return changes;
    const ids = new Map(members.map((t) => [t.id, to.id + "/" + slug(t.name)]));
    const targets = new Set(ids.values());
    if (model.terms.some((t) => !ids.has(t.id) && targets.has(t.id)))
      throw new Error("That Term already exists in the destination.");
    const relocate = (id: string | null) => id && (ids.get(id) ?? id);
    const projected: Model = {
      ...model,
      contexts,
      terms: model.terms.map((t) => ({
        ...t,
        ...(ids.has(t.id) ? { id: ids.get(t.id)!, context: destination.id, group } : {}),
        relations: t.relations.map((r) => ({ ...r, target: relocate(r.target) })),
        mentions: t.mentions.map((m) => ({ ...m, target: relocate(m.target) })),
        replacedBy: relocate(t.replacedBy),
      })),
      openQuestions: model.openQuestions.map((q) => ({
        ...q,
        mentions: q.mentions.map((m) => ({ ...m, target: relocate(m.target) })),
      })),
    };
    if (from.id !== destination.id) {
      // Patch only the affected ends. A moved Term can both use and be used by others.
      for (const t of model.terms) {
        if (!t.source?.line) continue;
        const qualify = (line: number, target: string | null) => {
          if (!target || (!ids.has(t.id) && !ids.has(target))) return;
          const source = ids.has(t.id) ? destination.id : t.context;
          const other = ids.has(target) ? destination.id : term(target).context;
          const at = open(t.source!.file).lines[line - 1];
          if (!/\*\*.+?\*\*(?:\s*\([^()]+\))?\s*$/.test(at.text))
            throw new Error("Could not locate a Term Relationship.");
          at.text = at.text.replace(
            /(\*\*.+?\*\*)(?:\s*\([^()]+\))?(\s*)$/,
            (_, bold, end) => bold + (source === other ? "" : " (" + home(other).name + ")") + end,
          );
        };
        for (const r of t.relations) if (r.source?.line) qualify(r.source.line, r.target);
        if ((t.replacedBy && (ids.has(t.id) || ids.has(t.replacedBy))) || (ids.has(t.id) && t.renamedFrom.length)) {
          const f = open(t.source.file);
          const { start, stop } = termLines(
            f.lines.map((l) => l.text),
            t,
          );
          for (let i = start + 1; i < stop; i++) {
            const line = f.lines[i];
            if (/^\s*(?:[-*+]\s+)?_Replaced by_\s*:/i.test(line.text)) qualify(i + 1, t.replacedBy);
            if (ids.has(t.id) && /^\s*(?:[-*+]\s+)?_Renamed from_\s*:/i.test(line.text)) {
              line.text = line.text.replace(
                /(_Renamed from_\s*:\s*)(.+)/i,
                (_, prefix, names: string) =>
                  prefix +
                  names
                    .split(",")
                    .map((n) => (n.includes("(") ? n : n.trimEnd() + " (" + home(from.id).name + ")"))
                    .join(","),
              );
            }
          }
        }
      }
    }
    const source = open(from.path);
    if (edit.kind === "promote") {
      // Move the whole Group at once so internal references stay local and
      // comments, term order and the opening description travel with it.
      const { start, stop } = groupRange(
        source.lines.map((l) => l.text),
        edit.group,
      );
      const body = source.lines.splice(start, stop - start).slice(1);
      const eol = source.lines.find((l) => l.eol)?.eol || "\n";
      const at = members.length ? members[0].source!.line! - start - 2 : body.length;
      const raw = (l: (typeof body)[number]) => l.text + l.eol;
      const summary = body.slice(0, at).map(raw).join("").trim();
      const terms = body.slice(at).map(raw).join("");
      changes.set(
        to.path,
        ["# " + destination.name, "", ...(summary ? [summary, ""] : []), "## Language", "", terms].join(eol),
      );
    } else {
      const moving = single!;
      const dest = open(to.path);
      const { start, stop } = termLines(
        source.lines.map((l) => l.text),
        moving,
      );
      const content = source.lines.splice(start, stop - start);
      const { stop: end } = groupRange(
        dest.lines.map((l) => l.text),
        edit.group,
      );
      let at = end;
      while (at && !dest.lines[at - 1].text.trim()) at--;
      const eol = dest.lines.find((l) => l.eol)?.eol || "\n";
      if (at && !dest.lines[at - 1].eol) dest.lines[at - 1].eol = eol;
      dest.lines.splice(at, 0, { text: "", eol }, ...content.map((l) => ({ text: l.text, eol })));
    }
    flush();
    if (from.id !== destination.id) await declarations(projected);
    const actual = await readStaged();
    // Never silently rebind a Mention to a namesake, or lose a relationship.
    for (const expected of projected.terms) {
      const t = actual.terms.find((other) => other.id === expected.id);
      if (
        !t ||
        t.group !== expected.group ||
        t.replacedBy !== expected.replacedBy ||
        t.relations.length !== expected.relations.length ||
        t.relations.some((r, i) => r.target !== expected.relations[i].target) ||
        expected.mentions.some((m) => m.target && !t.mentions.some((n) => n.text === m.text && n.target === m.target))
      )
        throw new Error(
          "Moving this Term would change what " + expected.name + " refers to. Resolve the conflicting names first.",
        );
    }
    projected.openQuestions.forEach((expected, i) => {
      const found = actual.openQuestions[i]?.mentions ?? [];
      if (expected.mentions.some((m) => m.target && !found.some((n) => n.text === m.text && n.target === m.target)))
        throw new Error(
          `Moving this Term would change what an Open Question of ${home(expected.context).name} refers to. Resolve the conflicting names first.`,
        );
    });
    return changes;
  }
  const owner = "term" in edit ? term(edit.term) : undefined;
  const id = "context" in edit ? edit.context : owner!.context;
  const context = home(id);
  const { path, source } = listed(id);
  const { lines, save, insert, splice } = linesOf(path);
  if (edit.kind === "deleteContext" || edit.kind === "deleteGroup" || edit.kind === "deleteTerm") {
    const removing = new Set(
      model.terms
        .filter(
          (t) =>
            t.context === id &&
            (edit.kind === "deleteContext" || (edit.kind === "deleteGroup" ? t.group === edit.group : t === owner)),
        )
        .map((t) => t.id),
    );
    const uses = (target: string | null) => target !== null && removing.has(target);
    const ref = model.terms.find(
      (t) =>
        !removing.has(t.id) &&
        (uses(t.replacedBy) || t.mentions.some((m) => uses(m.target)) || t.relations.some((r) => uses(r.target))),
    );
    if (ref) throw new Error(`Remove the reference from ${ref.name} in ${home(ref.context).name} first.`);
    // A question outlives a Term it mentions, but not the context its Outside Terms are declared from.
    const asked = model.openQuestions.find((q) => q.context !== id && q.mentions.some((m) => uses(m.target)));
    if (asked && edit.kind === "deleteContext")
      throw new Error(`Settle the Open Question of ${home(asked.context).name} that mentions this context first.`);
  }
  if (edit.kind === "deleteContext") {
    if (!source?.line) throw new Error("This context has no line in the Glossary Map.");
    // Promote each child branch one level. Leaving its indentation in place
    // could make the previous sibling its new parent.
    const indent = contextIndent(mapLines[source.line - 1]);
    const shifts = new Map<string, number>();
    for (const child of map.contexts) {
      if (!child.parent) continue;
      const at = child.source.line - 1;
      const row = mapLines[at];
      const shift = child.parent === id ? contextIndent(row) - indent : shifts.get(child.parent);
      if (shift === undefined) continue;
      shifts.set(child.id, shift);
      mapLines[at] = " ".repeat(contextIndent(row) - shift) + row.trimStart();
    }
    const remove = new Set([source.line]);
    for (const r of model.contextRelationships) {
      if ((r.upstream === id || r.downstream === id) && r.source?.line) remove.add(r.source.line);
    }
    for (const line of [...remove].toSorted((a, b) => b - a)) {
      const keep = crossingLines(line, (up, down) => up === id || down === id);
      if (keep.length && /every other context/i.test(mapLines[line - 1])) continue;
      mapFile.splice(line - 1, 1, ...keep);
    }
    mapFile.save();
    changes.set(path, null);
    return changes;
  }
  if (edit.kind === "group" || edit.kind === "deleteGroup" || edit.kind === "term") {
    const lang = block(lines, "## Language", /^\s*#{1,2}\s/);
    const part = lines.slice(lang.start, lang.stop);
    const group = edit.group === null && edit.kind === "term" ? null : words(edit.group!, "a Group name");
    if (edit.kind === "group") {
      if (context.groups.some((g) => g.toLowerCase() === group!.toLowerCase()))
        throw new Error("That Group already exists.");
      insert(lang.stop, "", "### " + group);
    } else {
      if (group && !context.groups.includes(group)) throw new Error("Choose a Group in this Bounded Context.");
      const range = block(part, group ? "### " + group : "## Language", heading);
      if (edit.kind === "deleteGroup") {
        const first = lang.start + range.start;
        const last = lang.start + range.stop;
        const members = model.terms.filter((t) => t.context === id && t.group === group);
        const known = new Set<number>([first]);
        for (const t of members) {
          const { start, stop } = termLines(lines, t);
          for (let i = start; i < stop; i++) known.add(i);
        }
        for (let i = first + 1; i < last && !startsTerm.test(lines[i]) && !opaque.test(lines[i]); i++) known.add(i);
        if (lines.slice(first, last).some((l, i) => l.trim() && !known.has(first + i)))
          throw new Error("This Group includes additional Markdown. Move it before deleting the Group.");
        const boundary = last === lines.length && lines[first - 1] === "" ? first - 1 : first;
        splice(boundary, last - boundary);
      } else {
        const name = nameOf(edit.name);
        if (model.terms.some((t) => t.context === id && slug(t.name) === slug(name)))
          throw new Error("This Term already exists in the context.");
        insert(
          lang.start + range.stop,
          "",
          `**${name}**: ${words(edit.definition, "a Definition")}`,
          "- _Status_: proposed",
        );
      }
    }
  } else if (owner) {
    const { start, stop } = termLines(lines, owner);
    if (edit.kind === "definition") {
      let end = start + 1;
      while (end < stop && !annotation.test(lines[end])) end++;
      while (end > start + 1 && !lines[end - 1].trim()) end--;
      const avoid = lines[start].match(/\s+_Avoid_\s*:.*$/)?.[0] ?? "";
      const prefix = lines[start].match(/^\s*\*\*.+?\*\*\s*:\s*/)?.[0];
      if (!prefix) throw new Error("Could not locate the Definition.");
      splice(start, end - start, prefix + words(edit.definition, "a Definition") + avoid);
    } else if (edit.kind === "deleteTerm") {
      splice(start, stop - start);
    } else if (edit.kind === "relationship" || edit.kind === "deleteRelationship") {
      const index = edit.index;
      const existing = index === undefined ? undefined : owner.relations[index];
      const line = existing?.source?.line;
      if (
        (edit.kind === "deleteRelationship" || index !== undefined) &&
        (!Number.isInteger(index) || !line || line <= start + 1 || line > stop)
      )
        throw new Error("Choose an existing Term Relationship.");
      if (edit.kind === "deleteRelationship") splice(line! - 1, 1);
      else {
        const target = term(edit.target);
        const verb = words(edit.verb, "a Verb");
        const quantity = words(edit.quantity, "a Quantity", true);
        const reserved = KEYS.find((k) => k.toLowerCase() === verb.toLowerCase());
        if (
          !/^[\p{L}\p{N}][\p{L}\p{N} '’-]*$/u.test(verb) ||
          (reserved && (!["Is a", "State of"].includes(reserved) || quantity))
        )
          throw new Error("Use a Verb, or Is a or State of without a Quantity.");
        if (quantity && !Object.hasOwn(CARDINALITY_WORDS, quantity)) throw new Error("Choose a valid Quantity.");
        const outside = target.context !== id ? ` (${home(target.context).name})` : "";
        const text = `- _${reserved ?? verb}_: ${quantity ? quantity + " " : ""}**${target.name}**${outside}`;
        if (line) lines[line - 1] = text;
        else splice(stop, 0, text);
      }
    } else throw new Error("Unknown change.");
  } else throw new Error("Unknown change.");
  save();
  if (edit.kind === "group") return changes;
  const chosen: Term[] = [];
  if (edit.kind === "definition" || edit.kind === "term") {
    if (/(?:^|\s)_Avoid_\s*:/.test(edit.definition))
      throw new Error("Keep Avoided Words separate from the Definition.");
    for (const selected of new Set(edit.mentions ?? [])) {
      const target = term(selected);
      if (target.context === id || !edit.definition.includes("**" + target.name + "**")) continue;
      if (model.terms.some((t) => t.context === id && t.name.toLowerCase() === target.name.toLowerCase()))
        throw new Error("A local Term already has that name.");
      chosen.push(target);
    }
  }
  await declarations(undefined, chosen, id);
  return changes;
}
