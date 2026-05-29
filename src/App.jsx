import React, { useState, useRef, useCallback } from "react";
import { Upload, FileText, Loader2, Download, AlertCircle, Check, Copy } from "lucide-react";

// ---- Extraction prompt -------------------------------------------------------
const SYSTEM_PROMPT = `You are a precise receipt and invoice data extraction engine.
Given an image or PDF of a receipt or invoice, extract structured data.
Return ONLY a JSON object, no preamble, no markdown fences. Schema:
{
  "document_type": "receipt" | "invoice" | "unknown",
  "vendor": { "name": string|null, "address": string|null, "tax_id": string|null },
  "invoice_number": string|null,
  "date": string|null,            // ISO 8601 YYYY-MM-DD if determinable
  "currency": string|null,        // ISO 4217 code, e.g. "USD", "LKR"
  "line_items": [
    { "description": string, "quantity": number|null, "unit_price": number|null, "amount": number|null }
  ],
  "subtotal": number|null,
  "tax": number|null,
  "shipping": number|null,
  "total": number|null,
  "confidence": number            // 0..1 self-assessed overall confidence
}
Rules:
- Numbers must be plain numbers (no currency symbols, no thousands separators).
- If a field is absent or illegible, use null. Never invent values.
- line_items.amount should equal quantity * unit_price when both present.`;

const EMPTY = {
  document_type: "unknown", vendor: { name: null, address: null, tax_id: null },
  invoice_number: null, date: null, currency: null, line_items: [],
  subtotal: null, tax: null, shipping: null, total: null, confidence: 0,
};

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(",")[1]);
    r.onerror = () => reject(new Error("Failed to read file"));
    r.readAsDataURL(file);
  });
}

async function extract(file) {
  const b64 = await fileToBase64(file);
  const isPdf = file.type === "application/pdf";
  const block = isPdf
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
    : { type: "image", source: { type: "base64", media_type: file.type, data: b64 } };

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: [block, { type: "text", text: "Extract the structured data." }] }],
    }),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  const data = await res.json();
  const text = data.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  const clean = text.replace(/```json|```/g, "").trim();
  return { ...EMPTY, ...JSON.parse(clean) };
}

// ---- Helpers ----------------------------------------------------------------
const fmt = (n, cur) =>
  n == null ? "—" : new Intl.NumberFormat("en-US", { style: cur ? "currency" : "decimal", currency: cur || "USD" }).format(n);

function toCSV(r) {
  const rows = [["description", "quantity", "unit_price", "amount"]];
  (r.line_items || []).forEach((li) => rows.push([li.description, li.quantity, li.unit_price, li.amount]));
  rows.push([], ["subtotal", "", "", r.subtotal], ["tax", "", "", r.tax],
    ["shipping", "", "", r.shipping], ["total", "", "", r.total]);
  return rows.map((row) => row.map((c) => (c == null ? "" : `"${String(c).replace(/"/g, '""')}"`)).join(",")).join("\n");
}

// ---- Component --------------------------------------------------------------
export default function App() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [drag, setDrag] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);

  const run = useCallback(async (file) => {
    if (!file) return;
    setLoading(true); setError(null); setResult(null);
    try { setResult(await extract(file)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  const onDrop = (e) => { e.preventDefault(); setDrag(false); run(e.dataTransfer.files?.[0]); };
  const copyJSON = () => {
    navigator.clipboard.writeText(JSON.stringify(result, null, 2));
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };
  const downloadCSV = () => {
    const blob = new Blob([toCSV(result)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "receipt.csv"; a.click();
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0d0d0f", color: "#e8e8ea", fontFamily: "'Courier New', monospace", padding: "32px 20px" }}>
      <div style={{ maxWidth: 880, margin: "0 auto" }}>
        <header style={{ borderBottom: "1px solid #2a2a2e", paddingBottom: 20, marginBottom: 28 }}>
          <h1 style={{ fontFamily: "Cormorant, Georgia, serif", fontSize: 42, fontWeight: 600, margin: 0, letterSpacing: "-0.5px" }}>
            Receipt<span style={{ color: "#e8152a" }}>.</span>Parse
          </h1>
          <p style={{ color: "#8a8a90", margin: "6px 0 0", fontSize: 13 }}>
            Multimodal receipt &amp; invoice extraction → structured JSON / CSV
          </p>
        </header>

        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          style={{
            border: `1px dashed ${drag ? "#e8152a" : "#3a3a40"}`, borderRadius: 8, padding: "48px 24px",
            textAlign: "center", cursor: "pointer", background: drag ? "rgba(232,21,42,0.05)" : "transparent",
            transition: "all 0.2s",
          }}
        >
          <input ref={inputRef} type="file" accept="image/*,application/pdf" style={{ display: "none" }}
            onChange={(e) => run(e.target.files?.[0])} />
          <Upload size={28} style={{ color: "#6a6a70", marginBottom: 12 }} />
          <div style={{ fontSize: 14 }}>Drop a receipt or invoice — or click to browse</div>
          <div style={{ fontSize: 12, color: "#6a6a70", marginTop: 6 }}>PNG, JPG, or PDF</div>
        </div>

        {loading && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 24, color: "#8a8a90" }}>
            <Loader2 size={18} className="spin" /> Extracting…
          </div>
        )}
        {error && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 24, color: "#e8152a" }}>
            <AlertCircle size={18} /> {error}
          </div>
        )}

        {result && (
          <div style={{ marginTop: 28 }}>
            <div style={{ display: "flex", gap: 12, marginBottom: 18 }}>
              <button onClick={copyJSON} style={btn}>
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy JSON"}
              </button>
              <button onClick={downloadCSV} style={btn}><Download size={14} /> Export CSV</button>
            </div>

            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
              <Meta label="Vendor" value={result.vendor?.name} />
              <Meta label="Invoice #" value={result.invoice_number} />
              <Meta label="Date" value={result.date} />
              <Meta label="Type" value={result.document_type} />
              <Meta label="Confidence" value={result.confidence != null ? `${Math.round(result.confidence * 100)}%` : null} />
            </div>

            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #2a2a2e", textAlign: "left", color: "#8a8a90" }}>
                  <th style={th}>Description</th><th style={th}>Qty</th><th style={th}>Unit</th><th style={{ ...th, textAlign: "right" }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {(result.line_items || []).map((li, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid #1a1a1e" }}>
                    <td style={td}>{li.description}</td>
                    <td style={td}>{li.quantity ?? "—"}</td>
                    <td style={td}>{fmt(li.unit_price, result.currency)}</td>
                    <td style={{ ...td, textAlign: "right" }}>{fmt(li.amount, result.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ marginTop: 16, marginLeft: "auto", width: 240 }}>
              <Total label="Subtotal" value={fmt(result.subtotal, result.currency)} />
              <Total label="Tax" value={fmt(result.tax, result.currency)} />
              <Total label="Shipping" value={fmt(result.shipping, result.currency)} />
              <Total label="Total" value={fmt(result.total, result.currency)} bold />
            </div>
          </div>
        )}
      </div>
      <style>{`.spin{animation:s 1s linear infinite}@keyframes s{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

const btn = { display: "flex", alignItems: "center", gap: 6, background: "#1a1a1e", color: "#e8e8ea", border: "1px solid #3a3a40", borderRadius: 6, padding: "8px 14px", fontSize: 13, cursor: "pointer", fontFamily: "inherit" };
const th = { padding: "8px 10px", fontWeight: 400, fontSize: 12 };
const td = { padding: "9px 10px" };
const Meta = ({ label, value }) => (
  <div><div style={{ fontSize: 11, color: "#6a6a70", textTransform: "uppercase", letterSpacing: 1 }}>{label}</div>
    <div style={{ fontSize: 14, marginTop: 3 }}>{value || "—"}</div></div>
);
const Total = ({ label, value, bold }) => (
  <div style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderTop: bold ? "1px solid #2a2a2e" : "none", marginTop: bold ? 4 : 0, fontWeight: bold ? 700 : 400, color: bold ? "#e8e8ea" : "#b0b0b6" }}>
    <span>{label}</span><span>{value}</span></div>
);
