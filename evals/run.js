// evals/run.js — measures extraction accuracy against labeled ground truth.
// Usage: ANTHROPIC_API_KEY=sk-... node evals/run.js
//
// Each case in evals/cases/ pairs an image (foo.png) with foo.json (expected).
// We report field-level accuracy, total-amount error, and line-item recall.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extract } from "../src/extract.js";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "cases");

const num = (a, b) => a == null && b == null ? 1 : a == null || b == null ? 0 : Math.abs(a - b) < 0.01 ? 1 : 0;
const str = (a, b) => a == null && b == null ? 1 : a == null || b == null ? 0 : String(a).trim().toLowerCase() === String(b).trim().toLowerCase() ? 1 : 0;

function score(pred, truth) {
  const fields = {
    vendor: str(pred.vendor?.name, truth.vendor?.name),
    invoice_number: str(pred.invoice_number, truth.invoice_number),
    date: str(pred.date, truth.date),
    currency: str(pred.currency, truth.currency),
    subtotal: num(pred.subtotal, truth.subtotal),
    tax: num(pred.tax, truth.tax),
    total: num(pred.total, truth.total),
  };
  const expected = truth.line_items || [];
  const got = pred.line_items || [];
  const matched = expected.filter((e) =>
    got.some((g) => str(g.description, e.description) && num(g.amount, e.amount))).length;
  const lineRecall = expected.length ? matched / expected.length : 1;
  const fieldAcc = Object.values(fields).reduce((a, b) => a + b, 0) / Object.keys(fields).length;
  return { fields, fieldAcc, lineRecall };
}

async function main() {
  const cases = fs.readdirSync(DIR).filter((f) => /\.(png|jpg|jpeg|pdf)$/i.test(f));
  if (!cases.length) { console.log("No eval cases in evals/cases/. Add <name>.<ext> + <name>.json pairs."); return; }

  let fieldSum = 0, lineSum = 0, n = 0;
  for (const file of cases) {
    const base = file.replace(/\.[^.]+$/, "");
    const truthPath = path.join(DIR, `${base}.json`);
    if (!fs.existsSync(truthPath)) { console.warn(`skip ${file}: no ${base}.json`); continue; }
    const truth = JSON.parse(fs.readFileSync(truthPath, "utf8"));
    try {
      const pred = await extract(path.join(DIR, file));
      const s = score(pred, truth);
      fieldSum += s.fieldAcc; lineSum += s.lineRecall; n++;
      const fails = Object.entries(s.fields).filter(([, v]) => v === 0).map(([k]) => k);
      console.log(`${file.padEnd(22)} fields ${(s.fieldAcc * 100).toFixed(0)}%  lines ${(s.lineRecall * 100).toFixed(0)}%${fails.length ? `  miss: ${fails.join(",")}` : ""}`);
    } catch (e) { console.error(`${file}: ERROR ${e.message}`); }
  }
  if (n) {
    console.log("─".repeat(48));
    console.log(`MEAN  field accuracy ${(fieldSum / n * 100).toFixed(1)}%   line recall ${(lineSum / n * 100).toFixed(1)}%   (n=${n})`);
  }
}
main();
