// Draws the Mermaid in a Document as pictures. Pele (https://pele.run) reads and draws it. It is
// fetched only when a Document has some, since most have none.

import type { Mounted } from "pele";
import { h } from "./dom.ts";

/** The pictures on the page that is open. Each watches the width it has, until it is let go. */
let drawn: Mounted[] = [];

/** The SVG as nodes, with every link opened apart from the Site or, where it leads nowhere from here, taken off. */
function nodes(svg: string): Node {
  const picture = new DOMParser().parseFromString(svg, "text/html").body.firstElementChild;
  if (!picture) return document.createDocumentFragment();
  const kind = picture.getAttribute("aria-roledescription");
  if (kind && !picture.hasAttribute("aria-labelledby")) picture.setAttribute("aria-label", kind);
  for (const link of picture.querySelectorAll("a")) {
    if (/^(https?|mailto):/i.test(link.getAttribute("href") ?? "")) {
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noreferrer");
    } else link.removeAttribute("href");
  }
  return document.importNode(picture, true);
}

/** Put a picture in place of each piece of Mermaid in `body`. One that cannot be drawn stays as text, with why. */
export async function drawMermaid(body: HTMLElement): Promise<void> {
  for (const picture of drawn) picture.destroy();
  drawn = [];
  const written = [...body.querySelectorAll<HTMLElement>('pre[data-language="mermaid"]')];
  if (!written.length) return;
  const say = (text: HTMLElement, why: string): void => text.before(h("p", { class: "hint" }, why));
  let pele: typeof import("pele");
  try {
    pele = await import("pele");
  } catch {
    for (const text of written) say(text, "This is a Mermaid diagram, and what draws it could not be fetched.");
    return;
  }
  for (const text of written) {
    const place = h("div", { class: "mermaid-picture" });
    text.replaceWith(place);
    const picture = pele.mount(place, text.textContent, {
      // A picture from elsewhere would tell its server who is reading.
      images: false,
      sanitize: nodes,
      onError: (error) => {
        if (!place.parentNode) return;
        place.replaceWith(text);
        say(text, `This Mermaid could not be drawn. ${error instanceof Error ? error.message.split("\n")[0] : ""}`);
      },
    });
    if (picture.error) picture.destroy();
    else drawn.push(picture);
  }
}
