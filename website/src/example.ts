// The model browser is exported as a standalone page outside Starlight.
// Share its theme preference with the documentation on the same origin.
import { mountTerrain } from "./terrain";

const controls = document.querySelector<HTMLElement>(".example-controls")!;
const header = controls.parentElement!;
const main = document.querySelector("main")!;
function placeControls() {
  (main.querySelector(".explore-nav") ?? header).append(controls);
}
new MutationObserver(placeControls).observe(main, { childList: true });
placeControls();
const preference = document.querySelector<HTMLSelectElement>("#example-theme")!;
const system = matchMedia("(prefers-color-scheme: dark)");
const key = "starlight-theme";
function applyTheme() {
  document.documentElement.dataset.theme = preference.value || (system.matches ? "dark" : "light");
}
function loadTheme() {
  try {
    preference.value = localStorage.getItem(key) || "";
  } catch {
    // Offline files can run without storage.
  }
  applyTheme();
}
loadTheme();
preference.addEventListener("change", () => {
  try {
    localStorage.setItem(key, preference.value);
  } catch {
    // The preference still applies to this page.
  }
  applyTheme();
});
system.addEventListener("change", applyTheme);
window.addEventListener("pageshow", loadTheme);
mountTerrain(null, document.querySelector("main"));
