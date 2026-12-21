import { createHash, randomUUID } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { GLOSSARY_FILE, MAP_FILE, read } from "@clarity/authoring";
import { editGlossary } from "@clarity/authoring/edit";
import type { GlossaryEdit } from "@clarity/authoring/glossary-edit";
import { check } from "@clarity/checking";
import type { ModelFiles } from "@clarity/model";

export const MAX_SOURCE_BYTES = 4 * 1024 * 1024;

type Contents = Map<string, string | null>;
function modelFiles(contents: Contents): ModelFiles {
  return {
    paths: () => [...contents.keys()].filter((p) => contents.get(p) !== null),
    read: (p) => contents.get(p) ?? null,
  };
}

/** Only regular model files and real directories in this model are addressable.
 * In particular a path supplied by a map on disk is never trusted as a filesystem path. */
export function snapshot(root: string) {
  const contents: Contents = new Map();
  const folders: string[] = [];
  function walk(folder: string) {
    const entries = readdirSync(join(root, folder), { withFileTypes: true }).toSorted((a, b) =>
      a.name.localeCompare(b.name),
    );
    if (folder && entries.some((e) => e.name === MAP_FILE)) return;
    if (!entries.some((e) => e.name === GLOSSARY_FILE)) folders.push(folder);
    for (const e of entries) {
      if (e.name.startsWith(".") || e.name === "node_modules" || /[\\\r\n]/.test(e.name)) continue;
      const path = folder ? folder + "/" + e.name : e.name;
      if (e.isDirectory()) walk(path);
      else if (e.isFile() && (e.name === GLOSSARY_FILE || e.name === MAP_FILE))
        contents.set(path, readFileSync(join(root, path), "utf8"));
    }
  }
  walk("");
  const revision = createHash("sha256")
    .update(JSON.stringify([...contents]))
    .digest("hex");
  return { contents, folders, revision };
}

export async function editableRevision(root: string, before: ReturnType<typeof snapshot>) {
  if (!before.contents.has(MAP_FILE)) return undefined;
  const translated = await read(modelFiles(before.contents));
  if (translated.formatVersion !== "3" || translated.files.some((path) => !before.contents.has(path))) return undefined;
  return snapshot(root).revision === before.revision ? before.revision : undefined;
}

const stale = "The model changed on disk. Reload before trying again.";
function write(root: string, changes: Contents, expected: Contents) {
  const prepared = new Map<string, string>();
  const applied: string[] = [];
  try {
    for (const [path, text] of changes) {
      const file = join(root, path);
      const dir = dirname(file);
      if (realpathSync(dir) !== dir || (path !== MAP_FILE && basename(file) !== GLOSSARY_FILE))
        throw new Error("Invalid Glossary path.");
      const stat = lstatSync(file, { throwIfNoEntry: false });
      if (stat && !stat.isFile()) throw new Error("Expected a regular file.");
      if ((stat ? readFileSync(file, "utf8") : null) !== (expected.get(path) ?? null)) throw new Error(stale);
      if (text !== null) {
        const temp = join(dir, ".clarity-" + randomUUID());
        writeFileSync(temp, text, { flag: "wx", mode: stat?.mode });
        prepared.set(path, temp);
      }
    }
    for (const [path, text] of changes) {
      const file = join(root, path);
      if (text === null) unlinkSync(file);
      else renameSync(prepared.get(path)!, file);
      prepared.delete(path);
      applied.push(path);
    }
  } catch (error) {
    for (const path of applied.toReversed()) {
      const original = expected.get(path);
      if (original == null) unlinkSync(join(root, path));
      else writeFileSync(join(root, path), original);
    }
    throw error;
  } finally {
    for (const temp of prepared.values()) unlinkSync(temp);
  }
}

/** A command owns both sides of one change, including files created or taken away.
 * Redo restores the exact text, without resolving a selection a second time. */
class GlossaryCommand {
  before: Contents;
  after: Contents;
  constructor(before: Contents, after: Contents) {
    this.before = before;
    this.after = after;
  }
  execute(root: string) {
    write(root, this.after, this.before);
  }
  undo(root: string) {
    write(root, this.before, this.after);
  }
}

export class Commands {
  root: string;
  undoStack: GlossaryCommand[] = [];
  redoStack: GlossaryCommand[] = [];
  revision?: string;
  constructor(root: string) {
    this.root = realpathSync(root);
  }
  async run(revision: string, edit: GlossaryEdit | "undo" | "redo") {
    const current = snapshot(this.root);
    if (current.revision !== revision) throw new Error(stale);
    if (this.revision !== revision) {
      this.undoStack = [];
      this.redoStack = [];
    }
    if (edit === "undo" || edit === "redo") {
      const undo = edit === "undo";
      const stack = undo ? this.undoStack : this.redoStack;
      const command = stack.at(-1);
      if (!command) throw new Error("Nothing to " + edit + ".");
      if (undo) command.undo(this.root);
      else command.execute(this.root);
      stack.pop();
      (undo ? this.redoStack : this.undoStack).push(command);
    } else {
      const files = modelFiles(current.contents);
      if ((edit.kind === "context" || edit.kind === "extract") && !current.folders.includes(edit.folder))
        throw new Error("Choose an unused folder inside this model.");
      const changes = await editGlossary(files, edit);
      const before: Contents = new Map();
      for (const [path, value] of changes) {
        if (
          !current.contents.has(path) &&
          ((edit.kind !== "context" && edit.kind !== "extract") ||
            path !== [edit.folder, GLOSSARY_FILE].filter(Boolean).join("/"))
        )
          throw new Error("Unknown file.");
        if (edit.kind === "source" && value !== null && Buffer.byteLength(value) > MAX_SOURCE_BYTES)
          throw new Error("The source is too large to save.");
        const previous = files.read(path);
        if (previous === value) changes.delete(path);
        else before.set(path, previous);
      }
      if (!changes.size) return revision;
      const next = modelFiles(new Map([...current.contents, ...changes]));
      const errors = async (source: ModelFiles) => {
        const loaded = await read(source);
        if (edit.kind === "source" && loaded.formatVersion !== "3")
          throw new Error("Editing requires a version 3 Glossary Map.");
        return check(loaded).diagnostics.filter((d) => d.severity === "error" || d.code === "duplicate-annotation");
      };
      const previous = await errors(files);
      for (const d of await errors(next)) {
        const match = previous.findIndex((old) => old.code === d.code && old.message === d.message);
        if (match < 0) throw new Error(d.message);
        previous.splice(match, 1);
      }
      if (snapshot(this.root).revision !== revision) throw new Error(stale);
      const command = new GlossaryCommand(before, changes);
      command.execute(this.root);
      this.undoStack.push(command);
      if (this.undoStack.length > 100) this.undoStack.shift();
      this.redoStack = [];
    }
    this.revision = snapshot(this.root).revision;
    return this.revision;
  }
}
