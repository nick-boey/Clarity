// Feedback for a pull request on GitHub: each Finding as a workflow command, which GitHub shows
// as an annotation against the file and line the Finding is about.
// https://docs.github.com/en/actions/reference/workflow-commands-for-github-actions

import { relative, resolve, sep } from "node:path";
import type { Finding, Severity } from "@clarity/model";

/** What GitHub calls each severity. A Note is a notice there. */
const LEVEL: Record<Severity, "error" | "warning" | "notice"> = {
  error: "error",
  warning: "warning",
  info: "notice",
};

/** The text of an annotation. A command is one line, so the line breaks are written as GitHub asks. */
const data = (text: string): string => text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");

/** The value of one property of a command, in which a colon or a comma would end it early. */
const property = (text: string): string => data(text).replace(/:/g, "%3A").replace(/,/g, "%2C");

export interface AnnotationOptions {
  /** The directory the model was read from, which a Finding's file is relative to. */
  modelDir: string;
  /** The top of the repository as GitHub checked it out, which an annotation's file is relative to. */
  workspace: string;
}

/** The Findings as workflow commands, one line each, in the order given. */
export function githubAnnotations(findings: Finding[], { modelDir, workspace }: AnnotationOptions): string[] {
  return findings.map((finding) => {
    const properties: string[] = [];
    if (finding.file) {
      const path = relative(resolve(workspace), resolve(modelDir, finding.file)).split(sep).join("/");
      properties.push(`file=${property(path)}`);
      if (finding.line) properties.push(`line=${finding.line}`);
    }
    properties.push(`title=${property(finding.code)}`);
    return `::${LEVEL[finding.severity]} ${properties.join(",")}::${data(finding.message)}`;
  });
}
