// The smallest DOM helper that keeps the views readable: h("a", { href }, "text", child, …).

const SVG_NS = "http://www.w3.org/2000/svg";

/** What an element may be given to hold: a node, text, a number, or a list of these. Null, undefined and false are left out. */
export type Child = Node | string | number | false | null | undefined | Child[];

/**
 * The value of one attribute. Null, undefined and false leave the attribute out and true sets it empty.
 * "class" also takes a list of names, "dataset" an object, and a name that starts with "on" a listener.
 */
export type AttrValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | (string | false | null | undefined)[]
  | Record<string, string>
  | ((event: Event) => void);

export type Attrs = Record<string, AttrValue>;

function fill<E extends HTMLElement | SVGElement>(el: E, attrs: Attrs | null | undefined, children: Child[]): E {
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value == null || value === false) continue;
    if (name.startsWith("on") && typeof value === "function") el.addEventListener(name.slice(2), value);
    else if (Array.isArray(value)) el.setAttribute(name, value.filter(Boolean).join(" "));
    else if (typeof value === "object") {
      if (name === "dataset") Object.assign(el.dataset, value);
    } else if (typeof value !== "function") el.setAttribute(name, value === true ? "" : String(value));
  }
  append(el, children);
  return el;
}

export function append<E extends ParentNode>(el: E, children: Child[]): E {
  for (const child of children) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** An HTML element. */
export const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Attrs | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] => fill(document.createElement(tag), attrs, children);

/** An SVG element. */
export const s = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Attrs | null,
  ...children: Child[]
): SVGElementTagNameMap[K] => fill(document.createElementNS(SVG_NS, tag), attrs, children);

/** A fragment of several nodes. */
export const frag = (...children: Child[]): DocumentFragment => append(document.createDocumentFragment(), children);
