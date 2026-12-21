import type { Model, Term } from "@clarity/model";
import { OUTSIDE_TERMS_SECTION } from "./glossary-format.ts";
import { outsideUses, type FileLines } from "./writer.ts";

const key = (v: string) => v.trim().toLowerCase();

/** For an interactive change, patch only declarations whose uses changed.
 * An unrelated note, empty heading or unfinished declaration belongs to the author.
 * Source lines refer to the text after the command and before these patches. */
export function updateOutsideTerms(
  before: Model,
  current: Model,
  desired: Model,
  open: (context: string) => FileLines,
  chosen: Term[] = [],
  context?: string,
) {
  const previous = outsideUses(before);
  const wanted = outsideUses(desired);
  for (const term of chosen) {
    if (context && term.context !== context) wanted.get(context)?.add(term.id);
  }
  const homes = [...desired.contexts, ...desired.externalSystems];
  for (const c of desired.contexts) {
    const old = previous.get(c.id) ?? new Set<string>();
    const uses = wanted.get(c.id) ?? new Set<string>();
    const entries = current.outsideTerms.filter((o) => o.context === c.id);
    const remove = entries.filter((o) => {
      const was = before.outsideTerms.find(
        (p) => p.context === o.context && p.from === o.from && key(p.name) === key(o.name),
      );
      return was?.target && old.has(was.target) && !uses.has(was.target);
    });
    const add = desired.terms.filter(
      (t) =>
        uses.has(t.id) &&
        (!old.has(t.id) || chosen.some((item) => item.id === t.id)) &&
        !entries.some((o) => o.target === t.id),
    );
    if (!remove.length && !add.length) continue;
    const file = open(c.id);
    const lines = file.lines;
    const removed = new Map<string, string>();
    for (const entry of remove) {
      const line = lines[(entry.source?.line ?? 0) - 1];
      if (!line || !/^\s*[-*+]\s+\*\*/.test(line.text)) throw new Error("Could not locate the Outside Term.");
      line.removed = true;
      removed.set(key(entry.name), line.text);
    }
    // Never treat a heading in an example as a place to insert a declaration.
    let fenced = false;
    const headings = lines.map(({ text }) => {
      if (text.trimStart().startsWith("```")) fenced = !fenced;
      return !fenced ? /^(#{1,6})\s+(.+)$/.exec(text.trim()) : null;
    });
    if (fenced) throw new Error("Close the code block before changing Outside Terms.");
    const start = headings.findIndex((h) => h?.[1] === "##" && key(h[2]) === key(OUTSIDE_TERMS_SECTION));
    const next = headings.findIndex((h, i) => i > start && h && h[1].length <= 2);
    const stop = start < 0 || next < 0 ? lines.length : next;
    function append(at: number, ...text: string[]) {
      while (at > 1 && !lines[at - 1].text.trim()) at--;
      const line = lines[at - 1];
      line.added = [...(line.added ?? []), ...text];
    }
    const pending = new Map<string, string[]>();
    for (const t of add) {
      const name = homes.find((h) => h.id === t.context)!.name;
      const items = pending.get(name) ?? [];
      // If this use moved into a newly promoted Group's context, carry
      // the author's note along with the declaration we removed above.
      const moved =
        c.parent &&
        !before.contexts.some((oldContext) => oldContext.id === c.id) &&
        previous.get(c.parent)?.has(t.id) &&
        !wanted.get(c.parent)?.has(t.id)
          ? before.outsideTerms.find((o) => o.context === c.parent && o.target === t.id)?.note
          : undefined;
      items.push(removed.get(key(t.name)) ?? "- **" + t.name + "**" + (moved ? ": " + moved : ""));
      pending.set(name, items);
    }
    if (start >= 0) {
      for (let i = start + 1; i < stop; i++) {
        const h = headings[i];
        if (!h) continue;
        let end = i + 1;
        while (end < stop && !headings[end]) end++;
        const home = homes.find((candidate) => [key(candidate.name), key(candidate.id)].includes(key(h[2])));
        const added = home && pending.get(home.name);
        const body = lines.slice(i + 1, end);
        if (home && added) {
          append(end, ...added);
          pending.delete(home.name);
        } else if (body.some((l) => l.removed) && body.every((l) => l.removed || !l.text.trim()))
          lines[i].removed = true;
      }
      if (!add.length && lines.slice(start + 1, stop).every((l) => l.removed || !l.text.trim()))
        lines[start].removed = true;
    }
    if (pending.size) {
      if (start < 0) append(stop, "", "## " + OUTSIDE_TERMS_SECTION);
      for (const [name, items] of pending) append(stop, "", "### " + name, "", ...items);
    }
  }
}
