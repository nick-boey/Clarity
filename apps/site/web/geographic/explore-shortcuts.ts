import { h } from "../dom.ts";
import { tool } from "./explore-icons.js";

const shortcuts = [
  ["E", "Switch View Mode and Edit Mode on the local Site"],
  ["C then C / G / T / R", "Create a Bounded Context, Group, Term or Relationship"],
  ["Delete / Backspace", "Delete the selection in Edit Mode"],
  ["Ctrl/⌘ Z / Shift Z", "Undo or redo a change in Edit Mode"],
  ["W A S D", "Pan the map (focus the map canvas for S and D)"],
  ["− / =", "Zoom out / in"],
  ["[ / ]", "Frame the next level up / down and keep the selection"],
  ["Cmd/Ctrl + [ / ]", "Go to the previous / next selection"],
  ["K / J", "Step to the previous / next term in the chosen Order"],
  ["← / →", "Step to the previous / next term in Narrative Order"],
  ["M", "Show or hide Mentions"],
  ["O", "Show or hide relationships to Outside Terms"],
  ["D", "Show or hide Details (Shift+D from the map canvas)"],
  ["Shift + H", "Show or hide History"],
  ["H", "Hide or show the selection"],
  ["N", "Show or hide navigation"],
  ["S", "Solo the selection or exit solo (Shift+S from the map canvas)"],
  ["G", "Toggle Group Boundaries and rearrange Terms within each Bounded Context"],
  ["Shift + G", "Switch between Ghosts and Remove"],
  ["F", "Toggle Focus and ghost terms and Term Relationships outside the neighbourhood"],
  ["Shift + F", "Centre the selection at the current zoom"],
  ["Cmd/Ctrl + K", "Open the quick switcher"],
  ["P", "Switch between Map and Page View"],
  ["?", "Show keyboard shortcuts"],
  ["/", "Filter the navigation tree"],
  [
    "Arrow keys / 0",
    "Pan / fit visible contexts when the map canvas has focus. Left and Right pan when no term is selected.",
  ],
  ["Esc", "Close a dialog or clear the map selection"],
];

type Choice = {
  name: string;
  detail: string;
  keywords?: string;
  run: () => void;
};

export function isTyping(target: EventTarget | null): boolean {
  return (
    (target instanceof HTMLElement && target.isContentEditable) ||
    (target instanceof Element && !!target.closest("input, textarea, select, [role='textbox']"))
  );
}

export function mapDialogs(root: HTMLElement, choices: () => Choice[]) {
  function modal(title: string, id: string) {
    const dialog = h("dialog", { class: "map-dialog", "aria-labelledby": id });
    const close = tool("close", "Close " + title.toLowerCase(), () => dialog.close());
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      dialog.close();
    });
    dialog.append(h("header", {}, h("h2", { id }, title), close));
    root.append(dialog);
    return dialog;
  }

  const help = modal("Keyboard shortcuts", "map-shortcuts-title");
  help.append(
    h(
      "dl",
      {},
      shortcuts.map(([key, action]) => [h("dt", {}, h("kbd", {}, key)), h("dd", {}, action)]),
    ),
  );

  const switcher = modal("Quick switcher", "map-switcher-title");
  const search = h("input", {
    type: "search",
    role: "combobox",
    "aria-label": "Search map settings, bounded contexts, groups and terms",
    "aria-autocomplete": "list",
    "aria-controls": "map-switcher-results",
    "aria-expanded": "false",
    placeholder: "Search settings and the model…",
    autocomplete: "off",
    autofocus: true,
  });
  const results = h("div", { id: "map-switcher-results", role: "listbox", "aria-label": "Search results" });
  const empty = h("p", { role: "status", hidden: true }, "No matches");
  switcher.append(search, results, empty);
  let all: Choice[] = [];
  let matches: Choice[] = [];
  let active = -1;

  function highlight(index: number, scroll = false) {
    results.children[active]?.setAttribute("aria-selected", "false");
    active = index;
    const item = results.children[active];
    if (!item) {
      search.removeAttribute("aria-activedescendant");
      return;
    }
    item.setAttribute("aria-selected", "true");
    search.setAttribute("aria-activedescendant", item.id);
    if (scroll) item.scrollIntoView({ block: "nearest" });
  }

  function run(choice?: Choice) {
    if (!choice) return;
    switcher.close();
    choice.run();
  }

  function showMatches() {
    const query = search.value.trim().toLocaleLowerCase();
    const tokens = query.split(/\s+/);
    matches = all.filter(({ name, detail, keywords }) => {
      const text = [name, detail, keywords].join(" ").toLocaleLowerCase();
      return tokens.every((token) => text.includes(token));
    });
    if (query) {
      const rank = ({ name }: Choice) => {
        const label = name.toLocaleLowerCase();
        return label === query ? 0 : label.startsWith(query) ? 1 : label.includes(query) ? 2 : 3;
      };
      matches.sort((a, b) => rank(a) - rank(b));
    }
    results.replaceChildren(
      ...matches.map((choice, index) =>
        h(
          "div",
          { id: "map-choice-" + index, role: "option", "aria-selected": "false", onclick: () => run(choice) },
          h("strong", {}, choice.name),
          h("small", {}, choice.detail),
        ),
      ),
    );
    results.scrollTop = 0;
    results.hidden = !matches.length;
    empty.hidden = !results.hidden;
    search.setAttribute("aria-expanded", String(!results.hidden));
    highlight(matches.length ? 0 : -1);
  }

  search.addEventListener("input", showMatches);
  search.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      run(matches[active]);
    } else if (matches.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      highlight((active + step + matches.length) % matches.length, true);
    }
  });
  switcher.addEventListener("close", () => search.setAttribute("aria-expanded", "false"));

  return {
    showHelp: () => help.showModal(),
    showSwitcher() {
      all = choices();
      search.value = "";
      showMatches();
      switcher.showModal();
    },
  };
}
