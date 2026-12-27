// The fourth Check: the Documents and Decision Records can be found and tied to the model as
// clarity.toml says. What they say is for people to judge, so nothing here reads that.

import { surveyDocuments } from "@clarity/architecture/documents";
import type { CheckAdapter } from "./checks.ts";

export const DOCUMENTS = "documents";

export const documents: CheckAdapter = {
  check: DOCUMENTS,
  summary: "clarity.toml can be read, and every Decision Record names contexts the model has.",
  run: (input) => surveyDocuments(input).findings,
};
