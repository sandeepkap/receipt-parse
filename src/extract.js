// extract.js — standalone Node extractor (no browser required).
// Usage: ANTHROPIC_API_KEY=sk-... node extract.js path/to/receipt.png
import fs from "node:fs";
import path from "node:path";

const SYSTEM_PROMPT = `You are a precise receipt and invoice data extraction engine.
Given an image or PDF of a receipt or invoice, extract structured data.
Return ONLY a JSON object, no preamble, no markdown fences. Schema:
{
  "document_type": "receipt" | "invoice" | "unknown",
  "vendor": { "name": string|null, "address": string|null, "tax_id": string|null },
  "invoice_number": string|null,
  "date": string|null,
  "currency": string|null,
  "line_items": [{ "description": string, "quantity": number|null, "unit_price": number|null, "amount": number|null }],
  "subtotal": number|null, "tax": number|null, "shipping": number|null, "total": number|null,
  "confidence": number
}
Rules:
- Numbers are plain (no symbols/separators). Missing/illegible -> null. Never invent values.`;

const MEDIA = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".pdf": "application/pdf" };

export async function extract(filePath, apiKey = process.env.ANTHROPIC_API_KEY) {
  const ext = path.extname(filePath).toLowerCase();
  const media = MEDIA[ext];
  if (!media) throw new Error(`Unsupported file type: ${ext}`);
  const b64 = fs.readFileSync(filePath).toString("base64");
  const block = media === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: media, data: b64 } }
    : { type: "image", source: { type: "base64", media_type: media, data: b64 } };

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514", max_tokens: 1000, system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: [block, { type: "text", text: "Extract the structured data." }] }],
    }),
  });
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error("Usage: node extract.js <file>"); process.exit(1); }
  extract(file).then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error(e.message); process.exit(1); });
}
