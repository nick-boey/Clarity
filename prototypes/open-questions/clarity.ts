// The clarity command with questions in it, for trying the prototype on any model:
//
//   node prototypes/open-questions/clarity.ts <section|beside|record> <command> --model <directory>
//
// Every command of clarity works. "questions [context]" is added, and "term" shows the open questions.

import { homeName } from "@clarity/model";
import { termCard } from "@clarity/viewing";
import { main } from "../../apps/cli/src/cli.ts";
import type { CommandContext } from "../../apps/cli/src/cli.ts";
import { FORMS, concerns, isOpen, questionsIn, subjectText, withQuestions } from "./questions.ts";
import type { OpenQuestion } from "./questions.ts";

const [asked, ...argv] = process.argv.slice(2);
const form = FORMS.find((f) => f === asked);
if (!form) {
  process.stderr.write(`Say how the questions are written: ${FORMS.join(", ")}\n`);
  process.exit(2);
}

const read = (dir: string) => questionsIn(form, dir);

async function questions({ model, args, modelDir, print }: CommandContext): Promise<void> {
  const all = (await read(modelDir)).questions;
  const context = args[0]?.toLowerCase();
  const open = all.filter((q) => isOpen(q) && (!context || q.askedOf === context));
  for (const id of new Set(open.map((q) => q.askedOf))) {
    print(`For a Domain Owner of ${homeName(model, id)}\n`);
    for (const q of open.filter((o) => o.askedOf === id)) {
      print(`  ? ${q.about.map((s) => subjectText(model, s)).join(", ") || "(about no term)"}`);
      print(`    ${q.text}`);
      for (const option of q.options) print(`      - ${option}`);
      if (q.touches.length)
        print(`    Also names: ${q.touches.map((t) => model.terms.find((x) => x.id === t)?.name).join(", ")}`);
      print(`    ${q.source.file}:${q.source.line}\n`);
    }
  }
  const answered = all.filter((q) => !isOpen(q)).length;
  print(`${open.length} open${answered ? `, ${answered} answered` : ""}`);
}

async function term({ model, args, modelDir, print }: CommandContext): Promise<number> {
  const found = model.terms.filter((t) => t.name.toLowerCase() === args.join(" ").toLowerCase());
  const all = (await read(modelDir)).questions.filter(isOpen);
  const line = (q: OpenQuestion): string => `    ? ${q.about.map((s) => subjectText(model, s)).join(", ")}: ${q.text}`;
  for (const t of found) {
    const here = all.filter((q) => concerns(q, t.id));
    const card = termCard(model, t);
    // Straight after the definition, so that it is read before the definition is relied on.
    const at = card.indexOf(t.definition) + t.definition.length;
    print(here.length ? `${card.slice(0, at)}\n\n  Not settled:\n${here.map(line).join("\n")}${card.slice(at)}` : card);
  }
  if (!found.length) print(`No term "${args.join(" ")}".`);
  return found.length ? 0 : 1;
}

await main({ translator: withQuestions(form), modelDir: process.cwd(), argv, commands: { questions, term } });
