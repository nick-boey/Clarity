// Checking a model: normalise what a Translator read and apply every Rule to it.
// The Findings come back in one list, the worst first, each with where it applies.

import { normalise } from "@clarity/model";
import { applyRules } from "./rules.mjs";

export { applyRules };

const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 };

/** @param {{ model: object, diagnostics?: object[] }} read   What a Translator handed over. */
export function check({ model: raw, diagnostics: fromTranslator = [] }) {
  const { model, diagnostics, areRelated, areApart } = normalise(raw);
  const all = [...fromTranslator, ...diagnostics, ...applyRules(model, areRelated, areApart)];
  all.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || (a.file ?? "").localeCompare(b.file ?? "") || (a.line ?? 0) - (b.line ?? 0));
  return { model, diagnostics: all };
}
