// One choice among a few, shown as its icon and the option now chosen. Opening it lists the
// options in a panel drawn like the rest of the map, in place of the browser's own menu.
import { h } from "../dom.ts";
import { icon } from "./explore-icons.js";

/**
 * @param {string | null} name The icon, or null for none.
 * @param {string} label What is being chosen. It is the tooltip and the accessible name.
 * @param {{ value: string, text: string }[]} options
 * @param {string} [initial]
 */
export function picker(name, label, options, initial = options[0]?.value) {
  let value = initial;
  const current = h("span", { class: "picker-value" });
  const button = h(
    "button",
    {
      type: "button",
      class: "atlas-tool picker-button",
      "data-tip": label,
      "aria-haspopup": "listbox",
      "aria-expanded": "false",
    },
    name ? icon(name) : null,
    h("span", { class: "picker-name" }, label),
    current,
    icon("down"),
  );
  const list = h("div", { class: "island picker-list", role: "listbox", "aria-label": label, hidden: true });
  const root = h("div", { class: "picker", dataset: { picker: label } }, button, list);
  const items = () => Array.from(list.querySelectorAll("[role=option]"));
  function choose(next) {
    if (next === value) return;
    value = next;
    draw();
    root.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function draw() {
    const chosen = options.find((o) => o.value === value);
    current.textContent = chosen?.text ?? label;
    button.setAttribute("aria-label", chosen ? label + ": " + chosen.text : label);
    root.dataset.value = value;
    list.replaceChildren(
      ...options.map((option) =>
        h(
          "button",
          {
            type: "button",
            role: "option",
            "aria-selected": String(option.value === value),
            dataset: { value: option.value },
            onclick: () => {
              close(true);
              choose(option.value);
            },
          },
          icon("check"),
          option.text,
        ),
      ),
    );
  }
  function open() {
    if (button.disabled || !list.hidden) return;
    list.hidden = false;
    button.setAttribute("aria-expanded", "true");
    // The toolbar sits at the foot of the map, so its lists open upwards. Others open where there is room.
    const box = button.getBoundingClientRect();
    root.classList.toggle(
      "opens-up",
      box.top > list.offsetHeight + 16 && innerHeight - box.bottom < list.offsetHeight + 16,
    );
    root.classList.toggle("opens-left", box.left + list.offsetWidth > innerWidth - 12);
    (list.querySelector('[aria-selected="true"]') ?? items()[0])?.focus({ preventScroll: true });
  }
  function close(focus = false) {
    if (list.hidden) return;
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (focus) button.focus({ preventScroll: true });
  }
  button.addEventListener("click", () => (list.hidden ? open() : close()));
  root.addEventListener("keydown", (event) => {
    if (list.hidden) {
      if (event.target === button && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        open();
      }
      return;
    }
    const all = items();
    const at = all.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (to !== undefined) {
      event.preventDefault();
      all[(to + all.length) % all.length]?.focus({ preventScroll: true });
    } else if (event.key === "Escape") {
      // Escape closes the list. It must not also clear the Selection.
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "Tab") close();
  });
  root.addEventListener("focusout", (event) => {
    if (!(event.relatedTarget instanceof Node) || !root.contains(event.relatedTarget)) close();
  });
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!list.hidden && event.target instanceof Node && !root.contains(event.target)) close();
    },
    true,
  );
  draw();
  return Object.defineProperties(root, {
    choices: {
      value: () =>
        options.map((option) => ({
          name: label + " — " + option.text,
          detail: option.value === value ? "Setting · Current" : "Setting",
          run: () => choose(option.value),
        })),
    },
    choose: { value: choose },
    value: {
      get: () => value,
      set(next) {
        if (next !== initial && !options.some((o) => o.value === next)) return;
        value = next;
        draw();
      },
    },
    disabled: {
      get: () => button.disabled,
      set(off) {
        button.disabled = !!off;
        if (off) close();
      },
    },
  });
}
