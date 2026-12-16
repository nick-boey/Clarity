// Checking a model: normalise what a Translator read and apply every Rule to it.
// The Findings come back in one list, the worst first, each with where it applies.

import { normalise } from "@clarity/model";
import type { Finding, Model, Severity, Translated } from "@clarity/model";
import { applyRules } from "./rules.ts";

export { applyRules };
export { runChecks, scopeOf, codeFiles } from "./checks.ts";
export type { CheckAdapter, CheckInput, ChecksRun, CodeFile, RunChecksOptions } from "./checks.ts";
import { avoidedWords } from "./avoided-words.ts";
import type { CheckAdapter } from "./checks.ts";
export { AVOIDED_WORDS, DEFAULT_EXTENSIONS, avoidedWords } from "./avoided-words.ts";

/** The Check Adapters built into Clarity. A Check runs only when the model's files ask for it. */
export const CHECK_ADAPTERS: readonly CheckAdapter[] = [avoidedWords];

const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

/** Takes what a Translator handed over. */
export function check({ model: raw, diagnostics: fromTranslator }: Translated): {
  model: Model;
  diagnostics: Finding[];
} {
  const { model, diagnostics, areRelated, areApart } = normalise(raw);
  const all = [...fromTranslator, ...diagnostics, ...applyRules(model, areRelated, areApart)];
  all.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      (a.file ?? "").localeCompare(b.file ?? "") ||
      (a.line ?? 0) - (b.line ?? 0),
  );
  return { model, diagnostics: all };
}
