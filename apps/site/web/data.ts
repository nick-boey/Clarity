// A published example has no server. Its assets are relative to the example's URL,
// so a model also works beneath a GitHub Pages project path.
import type { DocumentPayload, ErrorPayload, SourcePayload } from "../payload.ts";

export const published = document.documentElement.hasAttribute("data-static");

/** What an exported copy holds besides its model, as the exporter wrote it. */
const held = new Set((document.documentElement.getAttribute("data-static") ?? "").split(" "));

/** Whether there can be any architecture, or any Documents, to show here. A server always can have some. */
export const holds = (part: "architecture" | "documents"): boolean => !published || held.has(part);

function snapshot(name: string): Promise<Response> {
  const data = document.getElementById("snapshot-" + name);
  return data ? Promise.resolve(new Response(data.textContent)) : fetch(`./${name}.json`);
}

export function fetchPayload(name: "history" | "model"): Promise<Response> {
  return published ? snapshot(name) : fetch(`/api/${name}`);
}

async function answer<T extends object>(response: Response): Promise<T> {
  const payload: T | ErrorPayload = await response.json();
  if ("error" in payload) throw new Error(payload.error);
  return payload;
}

/** What lies beside the model: the Module Map, the Architecture Model, or the Documents. */
export async function fetchBeside<T extends object>(name: "modules" | "architecture" | "documents"): Promise<T> {
  return answer<T>(published ? await snapshot(name) : await fetch(`/api/${name}`));
}

/** Every Document an exported copy holds, by its path, and the pictures in them as `data:` addresses. */
interface Contents {
  documents: Record<string, DocumentPayload>;
  pictures: Record<string, string>;
}

let contents: Contents | null = null;

export async function fetchDocument(path: string): Promise<DocumentPayload> {
  if (!published) return answer<DocumentPayload>(await fetch(`/api/document?${new URLSearchParams({ path })}`));
  contents ??= await answer<Contents>(await snapshot("contents"));
  if (!Object.hasOwn(contents.documents, path)) throw new Error(`This copy does not hold ${path}.`);
  return contents.documents[path];
}

/** Whether a link to a Document leads anywhere. Asked only while one is open, so the contents are there. */
export const canOpen = (path: string): boolean => !published || Object.hasOwn(contents?.documents ?? {}, path);

/** Where the picture in a file is found. Null when an exported copy does not hold it. */
export function pictureAddress(file: string): string | null {
  if (!published) return `/api/document-image?${new URLSearchParams({ path: file })}`;
  return contents?.pictures[file] ?? null;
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
