// Writes the ground rules into every Skill:  npm run skills:sync
import { syncGroundRules } from "./skills.ts";

const changed = syncGroundRules();
process.stdout.write(
  changed.length ? `${changed.join("\n")}\n` : "Every Skill has the ground rules as they are written.\n",
);
