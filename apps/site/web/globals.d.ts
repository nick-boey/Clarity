// The ELK layout library. index.html loads it from /vendor/elk.js with a classic script tag,
// which leaves its constructor in the global `ELK`.

import type { ELK as ElkLayout, ELKConstructorArguments } from "elkjs";

declare global {
  var ELK: new (args?: ELKConstructorArguments) => ElkLayout;
}
