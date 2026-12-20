// The Site supplies identities and new words. Only the Writer chooses files and line numbers.
import { normalise, slug } from "@clarity/model";
import type { ModelFiles, Term } from "@clarity/model";
import {
  CARDINALITY_WORDS,
  GLOSSARY_FILE,
  KEYS,
  MAP_FILE,
  declareOutsideTerms,
  read,
  rename,
} from "./glossary-format.ts";
import { parseGlossaryMap, readFrontMatter } from "./glossary-md.ts";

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
function insert(lines: string[], at: number, ...content: string[]) {
  while (at && !lines[at - 1].trim()) at--;
  lines.splice(at, 0, ...content);
}
function termLines(lines: string[], term: Term) {
  const start = term.source!.line! - 1;
  let stop = start + 1;
  while (stop < lines.length && !heading.test(lines[stop]) && !/^\s*\*\*.+?\*\*\s*:/.test(lines[stop])) stop++;
  while (stop > start + 1 && !lines[stop - 1].trim()) stop--;
  if (lines.slice(start, stop).some((l) => l.trim().startsWith("```")))
    throw new Error("This paragraph contains a code block. Change it in the Glossary.");
  return { start, stop };
}

export async function editGlossary(files: ModelFiles, edit: GlossaryEdit): Promise<Map<string, string | null>> {
  const translated = await read(files);
  const { model } = normalise(translated.model);
  const mapText = files.read(MAP_FILE);
  if (!mapText || translated.formatVersion !== "3") throw new Error("Editing requires a Glossary Map in version 3.");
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
      (found.path !== GLOSSARY_FILE && !found.path.endsWith("/" + GLOSSARY_FILE)) ||
      map.contexts.filter((c) => c.path === found.path).length !== 1
    )
      throw new Error("Choose a Bounded Context with its own Glossary in this model.");
    return found;
  };
  const linesOf = (path: string) => {
    const text = files.read(path);
    if (text === null) throw new Error("Could not find the Glossary.");
    const lines = text.split(/\r?\n/);
    return { lines, save: () => changes.set(path, lines.join(text.includes("\r\n") ? "\r\n" : "\n")) };
  };
  // Moving the start of a Term Relationship uses its old identity for removal,
  // then the new Term's Source Location in the intermediate model.
  if (edit.kind === "relationship" && edit.previousTerm !== undefined && edit.previousTerm !== edit.term) {
    if (edit.index === undefined) throw new Error("Choose an existing Term Relationship.");
    const removed = await editGlossary(files, {
      kind: "deleteRelationship",
      term: edit.previousTerm,
      index: edit.index,
    });
    const moved = await editGlossary(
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
  if (edit.kind === "context") {
    const name = nameOf(edit.name);
    if (/[,()<>→↔]/.test(name) || homes.some((h) => h.id === slug(name) || h.name.toLowerCase() === name.toLowerCase()))
      throw new Error("Choose a unique Bounded Context name without punctuation used by the Context Map.");
    const folder = words(edit.folder, "a folder", true);
    if (
      folder &&
      (/[\\():`]/.test(folder) || folder.split("/").some((p) => !p || p.startsWith(".") || p === "node_modules"))
    )
      throw new Error("Choose a folder inside the model.");
    const path = folder ? folder + "/" + GLOSSARY_FILE : GLOSSARY_FILE;
    if (files.read(path) !== null) throw new Error("This folder already has a Glossary.");
    const summary = words(edit.summary, "a summary", true);
    if (summary.startsWith("#")) throw new Error("A summary cannot be a heading.");
    changes.set(path, `# ${name}\n\n${summary ? summary + "\n\n" : ""}## Language\n`);
    if (!mapLines.some((l) => /^## contexts$/i.test(l.trim()))) mapLines.push("", "## Contexts", "");
    insert(mapLines, block(mapLines, "## Contexts", heading).stop, `- [${name}](${path}) \`${slug(name)}\``);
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
      mapLines.splice(line - 1, 1, ...others);
    } else {
      if (typeof edit.mutual !== "boolean") throw new Error("Choose the direction.");
      const text = `- **${from.name} ${edit.mutual ? "<->" : "->"} ${to.name}**: ${words(edit.description, "what crosses the boundary")}`;
      if (line) mapLines.splice(line - 1, 1, text, ...others);
      else {
        if (!mapLines.some((l) => /^## relationships$/i.test(l.trim()))) mapLines.push("## Relationships", "");
        insert(mapLines, block(mapLines, "## Relationships", heading).stop, text);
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

    const result = await rename(files, { term: edit.term, to: nameOf(edit.name) });
    if (result.refused) throw new Error(result.refused);
    return new Map(Object.entries(result.files));
  }
  const owner = "term" in edit ? term(edit.term) : undefined;
  const id = "context" in edit ? edit.context : owner!.context;
  const context = home(id);
  const { path, source } = listed(id);
  const { lines, save } = linesOf(path);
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
  }
  if (edit.kind === "deleteContext") {
    if (!source?.line) throw new Error("This context has no line in the Glossary Map.");
    const remove = new Set([source.line]);
    for (const r of model.contextRelationships) {
      if ((r.upstream === id || r.downstream === id) && r.source?.line) remove.add(r.source.line);
    }
    for (const line of [...remove].toSorted((a, b) => b - a)) {
      const keep = crossingLines(line, (up, down) => up === id || down === id);
      if (keep.length && /every other context/i.test(mapLines[line - 1])) continue;
      mapLines.splice(line - 1, 1, ...keep);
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
      insert(lines, lang.stop, "", "### " + group);
    } else {
      if (group && !context.groups.includes(group)) throw new Error("Choose a Group in this Bounded Context.");
      const range = block(part, group ? "### " + group : "## Language", heading);
      if (edit.kind === "deleteGroup") {
        lines.splice(lang.start + range.start, range.stop - range.start);
      } else {
        const name = nameOf(edit.name);
        if (model.terms.some((t) => t.context === id && slug(t.name) === slug(name)))
          throw new Error("This Term already exists in the context.");
        insert(
          lines,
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
      lines.splice(start, end - start, `**${owner.name}**: ${words(edit.definition, "a Definition")}${avoid}`);
    } else if (edit.kind === "deleteTerm") {
      lines.splice(start, stop - start);
    } else if (edit.kind === "relationship" || edit.kind === "deleteRelationship") {
      const index = edit.index;
      const existing = index === undefined ? undefined : owner.relations[index];
      const line = existing?.source?.line;
      if (
        (edit.kind === "deleteRelationship" || index !== undefined) &&
        (!Number.isInteger(index) || !line || line <= start + 1 || line > stop)
      )
        throw new Error("Choose an existing Term Relationship.");
      if (edit.kind === "deleteRelationship") lines.splice(line! - 1, 1);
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
        else lines.splice(stop, 0, text);
      }
    } else throw new Error("Unknown change.");
  } else throw new Error("Unknown change.");
  save();
  if (edit.kind === "group") return changes;
  if (edit.kind === "deleteTerm" || edit.kind === "deleteGroup") {
    // The declaration Writer normally finds a Glossary through one of its Terms.
    // A deletion can leave a context with no Terms at all.
    const remains = model.terms.some(
      (t) => t.context === id && (edit.kind === "deleteTerm" ? t !== owner : t.group !== edit.group),
    );
    if (!remains && lines.some((l) => l.trim() === "## From other contexts")) {
      const outside = block(lines, "## From other contexts", /^\s*##\s/);
      lines.splice(outside.start, outside.stop - outside.start);
      save();
      return changes;
    }
  }
  // An explicit choice from @ can disambiguate the same name in several contexts.
  if (edit.kind === "definition" || edit.kind === "term") {
    if (/(?:^|\s)_Avoid_\s*:/.test(edit.definition))
      throw new Error("Keep Avoided Words separate from the Definition.");
    for (const selected of new Set(edit.mentions ?? [])) {
      const target = term(selected);
      if (target.context === id || !edit.definition.includes("**" + target.name + "**")) continue;
      if (model.terms.some((t) => t.context === id && t.name.toLowerCase() === target.name.toLowerCase()))
        throw new Error("A local Term already has that name.");
      if (model.outsideTerms.some((o) => o.context === id && o.target === target.id)) continue;
      if (!lines.includes("## From other contexts")) lines.push("## From other contexts", "");
      const end = block(lines, "## From other contexts", /^\s*##\s/).stop;
      insert(lines, end, "", "### " + home(target.context).name, "", "- **" + target.name + "**");
    }
    save();
  }
  const declared = await declareOutsideTerms({
    paths: () => files.paths(),
    read: (file) => changes.get(file) ?? files.read(file),
  });
  if (declared.files[path]) changes.set(path, declared.files[path]);
  return changes;
}
