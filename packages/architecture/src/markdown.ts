// Takes a Markdown file apart into plain values that a page can be drawn from. HTML in the file is
// never passed on: its words are kept and its tags are not, so no file can put anything into a page.

import { marked } from "marked";
import type { Token, Tokens } from "marked";
import type { Block, Inline, Target } from "./document.ts";

/** The front matter of a file, as far as names and lists of names go, and what comes after it. */
export function frontMatter(text: string): { values: Record<string, string[]>; body: string } {
  const found = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!found) return { values: {}, body: text };
  const values: Record<string, string[]> = {};
  const bare = (value: string): string => value.trim().replace(/^(["'])(.*)\1$/, "$2");
  let last: string | null = null;
  for (const line of found[1].split(/\r?\n/)) {
    const entry = /^([\w-]+):[ \t]*(.*?)[ \t]*$/.exec(line);
    const item = /^[ \t]*-[ \t]+(.*)$/.exec(line);
    if (entry) {
      last = entry[1];
      const list = /^\[(.*)\]$/.exec(entry[2]);
      values[last] = (list ? list[1].split(",") : [entry[2]]).map(bare).filter(Boolean);
    } else if (item && last) values[last].push(bare(item[1]));
  }
  return { values, body: text.slice(found[0].length) };
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00A0",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  middot: "·",
  times: "×",
  rarr: "→",
  larr: "←",
  copy: "©",
};
const decoded = (text: string): string =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, decimal, hex, name) => {
    if (name) return ENTITIES[name] ?? whole;
    const code = parseInt(decimal ?? hex, decimal ? 10 : 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
const withoutTags = (html: string): string =>
  decoded(html.replace(/<!--[\s\S]*?(?:-->|$)/g, "").replace(/<[^>]*>/g, ""));

/** The words of some content, without how they are set. */
export const words = (content: Inline[]): string =>
  content
    .map((c) =>
      typeof c === "string"
        ? c
        : c.type === "code"
          ? c.text
          : c.type === "image"
            ? c.alt
            : c.type === "break"
              ? " "
              : words(c.content),
    )
    .join("");

/** What GitHub calls a heading in an address, so that links written for GitHub hold here too. */
const slug = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-");

const isList = (token: Token): token is Tokens.List => token.type === "list";
const isTable = (token: Token): token is Tokens.Table => token.type === "table";

export interface MarkdownOptions {
  /** Where an address written in the file leads. */
  target: (href: string) => Target;
  /** Links to put into plain text, such as the mention of a Decision Record. */
  mentions?: (text: string) => Inline[];
}

/** Take Markdown apart. The front matter is to be off it already. */
export function parseMarkdown(body: string, { target, mentions = (text) => [text] }: MarkdownOptions): Block[] {
  const used = new Map<string, number>();
  const inline = (tokens: Token[] = [], linked = false): Inline[] =>
    tokens.flatMap((token): Inline[] => {
      const inner = (): Inline[] => inline("tokens" in token ? token.tokens : [], linked);
      switch (token.type) {
        case "text":
        case "escape": {
          if ("tokens" in token && token.tokens) return inner();
          const text = token.type === "text" ? decoded(token.text) : token.text;
          return linked ? [text] : mentions(text);
        }
        case "strong":
        case "em":
        case "del":
          return [{ type: token.type, content: inner() }];
        case "codespan":
          return [{ type: "code", text: token.text }];
        case "br":
          return [{ type: "break" }];
        case "link":
          return [{ type: "link", to: target(token.href), content: inline(token.tokens, true) }];
        case "image":
          return [{ type: "image", from: target(token.href), alt: decoded(token.text) }];
        case "html":
          return /^<br\s*\/?>$/i.test(token.raw.trim())
            ? [{ type: "break" }]
            : [withoutTags(token.raw)].filter(Boolean);
        default:
          return [];
      }
    });
  const block = (tokens: Token[]): Block[] =>
    tokens.flatMap((token): Block[] => {
      switch (token.type) {
        case "heading": {
          const content = inline(token.tokens);
          const name = slug(words(content));
          const times = used.get(name) ?? 0;
          used.set(name, times + 1);
          return [{ type: "heading", depth: token.depth, id: times ? `${name}-${times}` : name, content }];
        }
        case "paragraph":
        case "text":
          return [{ type: "paragraph", content: inline(token.tokens ?? [token]) }];
        case "code":
          return [{ type: "code", language: (token.lang ?? "").split(/\s/)[0], text: token.text }];
        case "blockquote":
          return [{ type: "quote", content: block(token.tokens ?? []) }];
        case "list": {
          if (!isList(token)) return [];
          const { ordered, start, items } = token;
          return [
            {
              type: "list",
              start: ordered ? Number(start) : null,
              items: items.map((i) => ({ done: i.task ? Boolean(i.checked) : null, content: block(i.tokens) })),
            },
          ];
        }
        case "table": {
          if (!isTable(token)) return [];
          const { align, header, rows } = token;
          return [
            {
              type: "table",
              align,
              head: header.map((c) => inline(c.tokens)),
              rows: rows.map((row) => row.map((c) => inline(c.tokens))),
            },
          ];
        }
        case "html": {
          const text = withoutTags(token.raw).trim();
          return text ? [{ type: "paragraph", content: [text] }] : [];
        }
        case "hr":
          return [{ type: "rule" }];
        default:
          return [];
      }
    });
  return block(marked.lexer(body));
}

/** The words of the first heading of a file, without taking the rest of it apart. */
export function titleOf(body: string): string | null {
  const heading = /^#[ \t]+.+$/m.exec(body)?.[0];
  if (!heading) return null;
  const [block] = parseMarkdown(heading, { target: (url) => ({ url }) });
  return block?.type === "heading" ? words(block.content) : null;
}

/** Every link in some blocks. */
export function linksIn(blocks: Block[]): Target[] {
  const found: Target[] = [];
  const inline = (content: Inline[]): void => {
    for (const c of content) {
      if (typeof c === "string") continue;
      if (c.type === "link") found.push(c.to);
      if ("content" in c) inline(c.content);
    }
  };
  const block = (list: Block[]): void => {
    for (const b of list) {
      if (b.type === "quote") block(b.content);
      else if (b.type === "list") b.items.forEach((i) => block(i.content));
      else if (b.type === "table") [b.head, ...b.rows].forEach((row) => row.forEach(inline));
      else if ("content" in b) inline(b.content);
    }
  };
  block(blocks);
  return found;
}
