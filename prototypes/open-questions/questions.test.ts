import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check } from "@clarity/checking";
import type { ModelFiles } from "@clarity/model";
import { FORMS, isOpen, questionsIn, withQuestions } from "./questions.ts";
import type { Form } from "./questions.ts";

const example = (form: Form) => fileURLToPath(new URL(`./examples/${form}`, import.meta.url));

/** The example's files, with one glossary reworded. */
function reworded(form: Form, from: string, to: string): Promise<ReturnType<typeof check>> {
  const translator = withQuestions(form);
  return import("@clarity/authoring").then(async ({ filesOnDisk }) => {
    const files = filesOnDisk(example(form));
    const changed: ModelFiles = {
      paths: () => files.paths(),
      read: (path) => files.read(path)?.replaceAll(from, to) ?? null,
    };
    return check(await translator.read(changed));
  });
}

for (const form of FORMS) {
  test(`${form}: the four questions are read, each with its subject and who is asked`, async () => {
    const { questions, findings } = await questionsIn(form, example(form));
    assert.deepEqual(findings, []);
    const open = questions.filter(isOpen).toSorted((a, b) => a.about[0].term.localeCompare(b.about[0].term));
    assert.deepEqual(
      open.map((q) => [q.about[0].term, q.askedOf, q.options.length]),
      [
        ["routing/itinerary", "routing", 0],
        ["routing/leg", "voyages", 0],
        ["routing/minimum-connection-time", "routing", 0],
        ["routing/transshipment", "routing", 2],
      ],
    );
    assert.equal(open[1].about[0].other, "voyages/voyage");
    assert.equal(open[1].about[0].relation?.label, "is sailed on");
  });

  test(`${form}: the rest of the model is read as it was, with a Note for each question`, async () => {
    const { model, diagnostics } = check(await withQuestions(form).load(example(form)));
    assert.equal(model.terms.length, 6);
    assert.deepEqual(new Set(diagnostics.map((d) => d.code)), new Set(["open-question"]));
    assert.equal(diagnostics.length, 4);
  });
}

test("only the section and the record can say that a relationship nobody has stated is in question", async () => {
  const other = async (form: Form) =>
    (await questionsIn(form, example(form))).questions.find((q) => q.about[0].term === "routing/itinerary")?.about[0];
  assert.deepEqual(await other("section"), { term: "routing/itinerary", other: "routing/transshipment" });
  assert.deepEqual(await other("record"), { term: "routing/itinerary", other: "routing/transshipment" });
  assert.deepEqual(await other("beside"), { term: "routing/itinerary" });
});

test("a question left behind when its term is renamed is reported", async () => {
  const { diagnostics } = await reworded("section", "**Minimum Connection Time**: The", "**Least Gap**: The");
  assert.deepEqual(
    diagnostics.filter((d) => d.severity === "warning").map((d) => d.code),
    ["dangling-question"],
  );
});
