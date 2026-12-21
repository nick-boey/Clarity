// Generate a public, disposable order fulfilment model. No customer data or existing repository is used.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const contexts = [
  "Orders",
  "Picking",
  "Packing",
  "Dispatch",
  "Returns",
  "Billing",
  "Payments",
  "Accounts",
  "Inventory",
  "Transfers",
  "Warehousing",
  "Procurement",
  "Shipping",
  "Delivery",
  "Claims",
  "Reporting",
];
const labels = [
  "Order",
  "Pick",
  "Package",
  "Dispatch",
  "Return",
  "Invoice",
  "Payment",
  "Account",
  "Stock",
  "Transfer",
  "Bin",
  "Purchase",
  "Shipment",
  "Delivery",
  "Claim",
  "Report",
];
const groups = [
  [
    "Identification",
    "Number",
    "Reference",
    "Label",
    "Barcode",
    "Code",
    "Batch",
    "Record",
    "Type",
    "Owner",
    "Channel",
    "Origin",
  ],
  [
    "Planning",
    "Request",
    "Deadline",
    "Priority",
    "Cost",
    "Estimate",
    "Limit",
    "Quantity",
    "Schedule",
    "Window",
    "Address",
    "Zone",
  ],
  [
    "Processing",
    "Status",
    "Instruction",
    "Approval",
    "Check",
    "Hold",
    "Exception",
    "Delay",
    "Attempt",
    "Alert",
    "Notice",
    "Confirmation",
  ],
  [
    "Completion",
    "Receipt",
    "Result",
    "Total",
    "Adjustment",
    "Correction",
    "Reversal",
    "Cancellation",
    "Expiry",
    "Archive",
    "Summary",
    "Log",
  ],
];

function glossary(index: number, revision: number, empty: boolean) {
  const noun = labels[index];
  const lines = [
    "# " + contexts[index],
    "",
    "How the team handles each " + noun.toLowerCase() + ".",
    "",
    "## Language",
    "",
  ];
  for (const [group, ...fields] of groups) {
    lines.push("### " + group, "");
    for (const [i, field] of fields.entries()) {
      const name = noun + " " + field;
      const meaning =
        index === 0 && field === "Expiry"
          ? "An order expires after " + revision + " hours without approval."
          : "The " +
            field.toLowerCase() +
            " recorded for the " +
            noun.toLowerCase() +
            " during " +
            group.toLowerCase() +
            ".";
      lines.push("**" + name + "**: " + meaning);
      if (!empty) {
        if (field === "Alert" && index % 4 === 0) lines.push("- _Status_: proposed");
        if (index < 12 && i > 0)
          lines.push(
            "- _" + (i === 1 ? "identifies" : "has") + "_: exactly one **" + noun + " " + fields[i - 1] + "**",
          );
        if (index === 1 && field === "Owner") lines.push("- _requires_: exactly one **Missing Authorisation**");
      }
      lines.push("");
    }
  }
  if (!empty) {
    if (index === 0 && revision === 1) lines.push("**Order Slip**: A copy of the order for the picker.");
    if (index === 0 && revision === 2)
      lines.push("**Picking Slip**: A copy of the order for the picker.", "- _Renamed from_: Order Slip");
    if (index === 1 && revision >= 3)
      lines.push("**Picking Slip**: A copy of the order for the picker.", "- _Renamed from_: Picking Slip (Orders)");
  }
  return lines.join("\n") + "\n";
}

/** Use git fast-import so that hundreds of Revisions take one process to write. */
export function largeModel(revisions = 60, empty = false): string {
  const dir = mkdtempSync(join(tmpdir(), "clarity-fulfilment-"));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  const map = [
    "---",
    "glossary-format: 1",
    "---",
    "",
    "# Order Fulfilment",
    "",
    "From placing an order to delivering it and handling returns.",
    "",
    "## Contexts",
    "",
    ...contexts.map((c) => "- [" + c + "](" + c.toLowerCase() + "/GLOSSARY.md) `" + c.toLowerCase() + "` (core)"),
    "",
    "## Relationships",
    "",
    ...contexts
      .slice(1)
      .map((c, i) => "- **" + contexts[i] + " → " + c + "** (published-language): A handover between teams."),
    "",
  ].join("\n");
  const data = (text: string) => "data " + Buffer.byteLength(text) + "\n" + text + "\n";
  const file = (path: string, text: string) => "M 100644 inline " + path + "\n" + data(text);
  let stream = "";
  for (let i = 1; i <= revisions; i++) {
    stream +=
      "commit refs/heads/main\ncommitter Sam <sam@example.org> " +
      (1704067200 + i * 86400) +
      " +0000\n" +
      data(i === 1 ? "Record the fulfilment model" : "Set order expiry to " + i + " hours");
    if (i === 1) stream += file("GLOSSARY-MAP.md", map);
    for (const [n, c] of contexts.entries()) {
      const path = c.toLowerCase() + "/GLOSSARY.md";
      if (n === 2 && (i === 6 || i === 12)) stream += "D " + path + "\n";
      else if (i === 1 || n === 0 || (n === 1 && i === 3) || (n === 2 && (i === 7 || i === 13)))
        stream += file(path, glossary(n, i, empty));
    }
    stream += "\n";
  }
  execFileSync("git", ["fast-import", "--quiet"], { cwd: dir, input: stream });
  git("checkout", "-q", "main");
  return dir;
}
if (import.meta.main) console.log(largeModel(500, process.argv.includes("--empty")));
