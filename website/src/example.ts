// The model browser is exported as a standalone page outside Starlight.
// Share its theme preference with the documentation on the same origin.
import { mountTerrain } from "./terrain";

const preference = document.querySelector<HTMLSelectElement>("#example-theme")!;
const system = matchMedia("(prefers-color-scheme: dark)");
const key = "starlight-theme";
function applyTheme() {
  document.documentElement.dataset.theme = preference.value || (system.matches ? "dark" : "light");
}
function loadTheme() {
  preference.value = localStorage.getItem(key) || "";
  applyTheme();
}
loadTheme();
preference.addEventListener("change", () => {
  localStorage.setItem(key, preference.value);
  applyTheme();
});
system.addEventListener("change", applyTheme);
window.addEventListener("pageshow", loadTheme);
mountTerrain(null, document.querySelector("main"));
