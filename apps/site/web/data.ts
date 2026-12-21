// A published example has no server. Its assets are relative to the example's URL,
// so a model also works beneath a GitHub Pages project path.
import type { SourcePayload } from "../payload.ts";

export const published = document.documentElement.hasAttribute("data-static");

function snapshot(name: string): Promise<Response> {
  const data = document.getElementById("snapshot-" + name);
  return data ? Promise.resolve(new Response(data.textContent)) : fetch(`./${name}.json`);
}

export function fetchPayload(name: "history" | "model"): Promise<Response> {
  return published ? snapshot(name) : fetch(`/api/${name}`);
}

let sources: Promise<Record<string, string[]>> | undefined;

export async function fetchSource(query: URLSearchParams): Promise<SourcePayload> {
  if (!published) {
    const response = await fetch(`/api/source?${query}`);
    const payload: SourcePayload | { error: string } = await response.json();
    if ("error" in payload) throw new Error(payload.error);
    return payload;
  }
  sources ??= snapshot("sources").then((response) => response.json());
  const file = query.get("file") ?? "";
  const all = (await sources)[file];
  if (!Array.isArray(all)) throw new Error("Source unavailable");
  const line = Number(query.get("line")) || null;
  if (query.get("full") === "1")
    return {
      file,
      line,
      from: 1,
      to: all.length,
      total: all.length,
      lines: all.map((text, i) => ({ n: i + 1, text })),
    };
  const context = Number(query.get("context") ?? 6);
  const from = Math.max(1, Number(query.get("from") ?? (line ? line - context : 1)));
  const to = Math.min(all.length, Number(query.get("to") ?? (line ? line + context : all.length)));
  const lines = all.slice(from - 1, to).map((text, i) => ({ n: from + i, text }));
  return { file, line, from, to, total: all.length, lines };
}
