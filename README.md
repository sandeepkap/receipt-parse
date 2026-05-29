# Receipt.Parse

Multimodal receipt & invoice extraction → structured JSON / CSV, powered by Claude.

Drop in a photo or PDF of a receipt or invoice and get back clean, typed data: vendor, line items, totals, tax, currency, plus a self-assessed confidence score. Runs as a browser app or a Node CLI, and ships with a field-level eval harness.

![demo](docs/demo.gif)

> **Why this exists.** I import handmade clay cookware from Sri Lanka and fulfill US orders through a 3PL. Reconciling supplier invoices, freight charges, and 3PL receipts by hand was the tax-season bottleneck. This tool turns a pile of mixed-format documents into a single CSV I can drop into accounting — and the same extraction core generalizes to any receipt or invoice.

## What it does

- **Multimodal input** — PNG, JPG, WebP, or PDF.
- **Typed structured output** — strict JSON schema; numbers are real numbers, missing fields are `null` (never hallucinated).
- **Confidence scoring** — model self-reports an overall 0–1 confidence so low-quality scans can be flagged for review.
- **Two interfaces** — a drag-and-drop web UI, and `node src/extract.js <file>` for batch/scripted use.
- **Evaluated, not vibes-checked** — `npm run eval` scores extractions against labeled ground truth (see below).

## Quick start

```bash
npm install            # no runtime deps; Node 18+ for built-in fetch
export ANTHROPIC_API_KEY=sk-ant-...

# extract a single document
node src/extract.js path/to/invoice.pdf

# run unit tests (no API key needed)
npm test

# run the accuracy eval against labeled cases
npm run eval
```

The web UI lives in `src/App.jsx` and calls the Anthropic Messages API directly; deploy it to Vercel/Netlify or run it inside a Claude artifact.

## Output schema

```json
{
  "document_type": "invoice",
  "vendor": { "name": "Lanka Clay Crafts (Pvt) Ltd", "address": "...", "tax_id": "..." },
  "invoice_number": "LCC-2026-0418",
  "date": "2026-04-18",
  "currency": "USD",
  "line_items": [
    { "description": "Handmade clay curry pot (large)", "quantity": 120, "unit_price": 4.5, "amount": 540 }
  ],
  "subtotal": 815, "tax": 0, "shipping": 240, "total": 1055,
  "confidence": 0.95
}
```

## Evaluation

Most extraction demos stop at "it looked right on one example." This one measures itself. Each case in `evals/cases/` pairs a document (`foo.png`) with its hand-labeled `foo.json`. The harness reports:

- **Field accuracy** — exact match on vendor, invoice number, date, currency, subtotal, tax, total (numeric fields tolerant to 0.01).
- **Line-item recall** — fraction of expected line items matched on both description and amount.

```
sample-invoice.png     fields 100%  lines 100%
blurry-receipt.jpg     fields  86%  lines  75%  miss: tax
────────────────────────────────────────────────
MEAN  field accuracy 93.0%   line recall 87.5%   (n=2)
```

To grow the eval set, drop a new image plus its `.json` ground truth into `evals/cases/`. A template label is included at `evals/cases/sample-invoice.json`.

## Design notes

- **Schema enforced in the prompt, parsed defensively in code** — markdown fences are stripped and the result is merged onto a fully-`null` template, so a partial response never throws downstream.
- **No invented values** — the prompt forbids guessing; `null` is the honest answer for an illegible field, which matters when the output feeds accounting.
- **Pure logic is unit-tested** — CSV escaping and the eval scoring functions are covered without needing network access.

## Stack

React (UI) · Node 18+ (CLI/eval) · Anthropic Messages API (Claude Sonnet 4) · zero runtime dependencies.

## License

MIT
