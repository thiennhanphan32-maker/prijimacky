// Prints a question bank for human review. Blind mode hides answers and rules.
// Usage: node tools/print-bank.mjs <file> [--blind]
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { richToText } from "../js/lib/rich.js";

export function formatBankForReview(bank, { blind = false } = {}) {
  return bank.questions
    .map((q) => {
      const options = q.gaps.map((g) => `[${g.options.join(" / ")}]`).join(" ");
      let line = `${q.id}  ${richToText(q.prompt)}  ${options}`;
      if (!blind) line += `  → ${q.gaps.map((g) => g.correct).join(", ")}  | ${q.rule ?? ""}`;
      return line;
    })
    .join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) {
    console.error("Usage: node tools/print-bank.mjs <file> [--blind]");
    process.exit(1);
  }
  const bank = JSON.parse(readFileSync(file, "utf8"));
  console.log(formatBankForReview(bank, { blind: args.includes("--blind") }));
}
