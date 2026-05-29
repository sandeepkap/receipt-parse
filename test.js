// test.js — pure-logic unit tests (no API key needed). Run: node test.js
import assert from "node:assert";

// Mirror of toCSV / scoring helpers so logic is testable in isolation.
function toCSV(r) {
  const rows = [["description", "quantity", "unit_price", "amount"]];
  (r.line_items || []).forEach((li) => rows.push([li.description, li.quantity, li.unit_price, li.amount]));
  rows.push([], ["subtotal", "", "", r.subtotal], ["tax", "", "", r.tax],
    ["shipping", "", "", r.shipping], ["total", "", "", r.total]);
  return rows.map((row) => row.map((c) => (c == null ? "" : `"${String(c).replace(/"/g, '""')}"`)).join(",")).join("\n");
}
const num = (a, b) => a == null && b == null ? 1 : a == null || b == null ? 0 : Math.abs(a - b) < 0.01 ? 1 : 0;
const str = (a, b) => a == null && b == null ? 1 : a == null || b == null ? 0 : String(a).trim().toLowerCase() === String(b).trim().toLowerCase() ? 1 : 0;

let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log(`  ok  ${name}`); };

t("CSV escapes quotes in description", () => {
  const csv = toCSV({ line_items: [{ description: 'Pot 12"', quantity: 1, unit_price: 5, amount: 5 }], total: 5 });
  assert.ok(csv.includes('"Pot 12"""'));
});
t("CSV handles null totals as empty", () => {
  const csv = toCSV({ line_items: [], subtotal: null, total: 10 });
  assert.ok(csv.includes('"subtotal","","",\n'));
  assert.ok(csv.includes('"total","","","10"'));
});
t("num matcher tolerates float noise", () => {
  assert.strictEqual(num(1055.0, 1055.004), 1);
  assert.strictEqual(num(1055, 1056), 0);
  assert.strictEqual(num(null, null), 1);
  assert.strictEqual(num(null, 5), 0);
});
t("str matcher is case/space insensitive", () => {
  assert.strictEqual(str("  Lanka Clay  ", "lanka clay"), 1);
  assert.strictEqual(str("A", "B"), 0);
});

console.log(`\n${passed} tests passed.`);
