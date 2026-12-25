// Checking a model: normalise what a Translator read and apply every Rule to it.
// The Findings come back in one list, the worst first, each with where it applies.

import { UNREVIEWED, normalise } from "@clarity/model";
import type { Finding, Model, Severity, Translated } from "@clarity/model";
import { applyRules } from "./rules.ts";

export { applyRules };
export { runChecks, scopeOf, codeFiles } from "./checks.ts";
export type { CheckAdapter, CheckInput, ChecksRun, CodeFile, RunChecksOptions } from "./checks.ts";
import { avoidedWords } from "./avoided-words.ts";
import type { CheckAdapter } from "./checks.ts";
export { AVOIDED_WORDS, DEFAULT_EXTENSIONS, avoidedWords } from "./avoided-words.ts";
import { moduleMap } from "./module-survey.ts";
export { MODULE_MAP, moduleMap, surveyModules } from "./module-survey.ts";
import { architecture } from "./architecture-survey.ts";
import { documents } from "./documents.ts";
export { DOCUMENTS, documents } from "./documents.ts";
export { ARCHITECTURE, architecture, surveyArchitecture } from "./architecture-survey.ts";
export type { ArchitectureSurvey } from "./architecture-survey.ts";

/** The Check Adapters built into Clarity. A Check runs only when the model's files ask for it. */
export const CHECK_ADAPTERS: readonly CheckAdapter[] = [avoidedWords, moduleMap, architecture, documents];

const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

/**
 * The codes of the Design Warnings: Warnings about how the model is designed rather than how its
 * files are written. Settling them is a matter for Review, so they are held back while the context
 * they are about is under Review. A Warning about the form of the files is never held back.
 */
export const DESIGN_WARNINGS: readonly string[] = [
  "context-parent-mismatch",
  "orphan-term",
  "unrelated-mention",
  "undefined-mention",
  "avoid-collides",
  "narrative-break",
  "ungrouped-term",
  "uses-deprecated",
  "deprecated-without-replacement",
  "relationship-points-downstream",
  "renamed-from-current",
];

/** Takes what a Translator handed over. */
export function check({ model: raw, diagnostics: fromTranslator }: Translated): {
  model: Model;
  diagnostics: Finding[];
  /** The Design Warnings about contexts under Review, held back from `diagnostics`. */
  heldBack: Finding[];
} {
  const { model, diagnostics, areRelated } = normalise(raw);
  const all = [...fromTranslator, ...diagnostics, ...applyRules(model, areRelated)];
  const { shown, heldBack } = holdBack(model, all);
  for (const list of [shown, heldBack])
    list.sort(
      (a, b) =>
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
        (a.file ?? "").localeCompare(b.file ?? "") ||
        (a.line ?? 0) - (b.line ?? 0),
    );
  return { model, diagnostics: shown, heldBack };
}

/**
 * Takes the Design Warnings about each context under Review out of the Findings, and puts in their
 * place one Note for the context: how many Unreviewed Terms and Design Warnings it still has, or
 * that it has none left and can leave "To review".
 */
function holdBack(model: Model, findings: Finding[]): { shown: Finding[]; heldBack: Finding[] } {
  const underReview = model.contexts.filter((c) => c.underReview);
  if (!underReview.length) return { shown: findings, heldBack: [] };
  const contextOfTerm = new Map(model.terms.map((t) => [t.id, t.context]));
  const contextOfFile = new Map(model.terms.flatMap((t) => (t.source?.file ? [[t.source.file, t.context]] : [])));
  const contextOf = (f: Finding): string | undefined =>
    f.context ?? (f.term ? contextOfTerm.get(f.term) : undefined) ?? (f.file ? contextOfFile.get(f.file) : undefined);
  const reviewing = new Set(underReview.map((c) => c.id));
  const shown: Finding[] = [];
  const heldBack: Finding[] = [];
  for (const f of findings) {
    const context = contextOf(f);
    if (f.severity === "warning" && DESIGN_WARNINGS.includes(f.code) && context && reviewing.has(context))
      heldBack.push({ ...f, context });
    else shown.push(f);
  }
  const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
  for (const c of underReview) {
    const unreviewed = model.terms.filter((t) => t.context === c.id && t.status === UNREVIEWED).length;
    const warnings = heldBack.filter((f) => f.context === c.id).length;
    const at = c.source ? { file: c.source.file, ...(c.source.line ? { line: c.source.line } : {}) } : {};
    shown.push(
      unreviewed || warnings
        ? {
            severity: "info",
            code: "under-review",
            message: `${c.name} is under Review: ${[
              unreviewed ? `${plural(unreviewed, "Unreviewed Term is", "Unreviewed Terms are")} left` : "",
              warnings ? `${plural(warnings, "Design Warning is", "Design Warnings are")} held back` : "",
            ]
              .filter(Boolean)
              .join(", and ")}. "clarity review ${c.id}" lists them.`,
            ...at,
            context: c.id,
          }
        : {
            severity: "info",
            code: "review-finished",
            message: `${c.name} has no Unreviewed Term and no Design Warning left. Move its line from "To review" to "Contexts" in the map.`,
            ...at,
            context: c.id,
          },
    );
  }
  return { shown, heldBack };
}
