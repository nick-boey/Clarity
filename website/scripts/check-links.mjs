// Check rendered pages, including template links and the exported examples.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "parse5";

const root = resolve(import.meta.dirname, "../dist");
const base = new URL("https://nick-boey.github.io/Clarity/");
const pages = new Map();
const links = [];

for (const file of readdirSync(root, { recursive: true })) {
  if (!file.endsWith(".html")) continue;
  const path = file.replaceAll("\\", "/");
  const page = new URL(path.replace(/index\.html$/, ""), base);
  const ids = new Set();
  pages.set(path, ids);
  const elements = [parse(readFileSync(join(root, file), "utf8"))];
  for (const element of elements) {
    elements.push(...(element.childNodes ?? []));
    // Astro emits a directory-style canonical URL even for the special 404.html page.
    if (
      path === "404.html" &&
      element.tagName === "link" &&
      element.attrs.some((a) => a.name === "rel" && a.value === "canonical")
    )
      continue;
    for (const { name, value } of element.attrs ?? []) {
      if (name === "id") ids.add(value);
      if (name === "src" || name === "href") links.push({ page, value });
    }
  }
}

function valid(url) {
  if (url.origin !== base.origin) return true;
  if (!url.pathname.startsWith(base.pathname)) return false;
  const path = decodeURIComponent(url.pathname.slice(base.pathname.length));
  const file = !path || path.endsWith("/") ? path + "index.html" : path;
  const ids = pages.get(file);
  if (!ids) return existsSync(join(root, file));
  if (!url.hash) return true;
  const fragment = decodeURIComponent(url.hash.slice(1));
  if (path.startsWith("examples/") && fragment.startsWith("/")) {
    if (["/", "/history", "/review", "/verbs"].includes(fragment)) return true;
    const model = JSON.parse(readFileSync(join(root, path, "model.json"), "utf8")).model;
    if (fragment.startsWith("/explore?")) {
      const query = new URLSearchParams(url.hash.split("?")[1]);
      const context = model.contexts.find((c) => c.id === query.get("context"));
      return (
        (!query.has("term") || model.terms.some((t) => t.id === query.get("term"))) &&
        (!query.has("context") || !!context) &&
        (!query.get("group") || context?.groups.includes(query.get("group"))) &&
        (!query.has("panel") || ["review", "term", "history"].includes(query.get("panel")))
      );
    }
    return (
      model.contexts.some((c) => fragment === "/context/" + c.id) ||
      model.terms.some((t) => fragment === "/term/" + t.id)
    );
  }
  return ids.has(fragment);
}

const broken = links.filter(({ page, value }) => !valid(new URL(value, page)));
for (const { page, value } of broken) console.error(`${page.pathname} → ${value}`);
if (broken.length) throw new Error(`${broken.length} broken links`);
console.log(`Checked ${links.length} references in ${pages.size} HTML files`);
