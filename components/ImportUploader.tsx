"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { chunkDocument, detectJson, IMPORT_SOURCES, MAX_ITEMS_PER_IMPORT, type ImportItem, type ImportSource } from "@/lib/importers";

type Parsed = { key: string; filename: string; source: ImportSource; items: ImportItem[]; note?: string };
type Range = "all" | "12" | "3";

async function parseFile(file: File): Promise<Parsed[]> {
  const name = file.name;
  const lower = name.toLowerCase();
  if (lower.endsWith(".zip")) {
    const { unzipSync, strFromU8 } = await import("fflate");
    const buf = new Uint8Array(await file.arrayBuffer());
    const files = unzipSync(buf, {
      filter: (f) => /(^|\/)conversations\.json$/i.test(f.name) || (/my ?activity\.json$/i.test(f.name) && f.originalSize < 200e6),
    });
    const out: Parsed[] = [];
    for (const [path, bytes] of Object.entries(files)) {
      try {
        const det = detectJson(JSON.parse(strFromU8(bytes)), path);
        if (det && det.items.length) out.push({ key: `${name}/${path}`, filename: `${name} › ${path.split("/").slice(-2).join("/")}`, ...det });
      } catch {}
    }
    if (!out.length) throw new Error(`${name}: no ChatGPT, Claude or Google "My Activity" JSON found inside. For Google Takeout, choose JSON format.`);
    return out;
  }
  if (lower.endsWith(".json")) {
    let data: unknown;
    try { data = JSON.parse(await file.text()); } catch { throw new Error(`${name} isn't valid JSON.`); }
    const det = detectJson(data, name);
    if (!det) throw new Error(`${name}: not a recognized ChatGPT, Claude or Google activity export.`);
    return [{ key: name, filename: name, ...det }];
  }
  if (lower.endsWith(".pdf")) {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    const { text } = await extractText(pdf, { mergePages: true });
    const items = chunkDocument(name, text as string, new Date(file.lastModified));
    if (!items.length) throw new Error(`${name}: no readable text (scanned PDFs aren't supported yet).`);
    return [{ key: name, filename: name, source: "file", items }];
  }
  if (/\.(txt|md|markdown)$/.test(lower)) {
    const items = chunkDocument(name, await file.text(), new Date(file.lastModified));
    if (!items.length) throw new Error(`${name} is empty.`);
    return [{ key: name, filename: name, source: "file", items }];
  }
  throw new Error(`${name}: unsupported file type. Use .zip, .json, .pdf, .txt or .md.`);
}

function inRange(items: ImportItem[], r: Range) {
  if (r === "all") return items;
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - Number(r));
  const c = cutoff.toISOString().slice(0, 10);
  return items.filter((i) => i.date >= c);
}

export function ImportUploader() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<Parsed[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [range, setRange] = useState<Range>("all");
  const [drag, setDrag] = useState(false);

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setErrors([]); setBusy("Reading your files on this device…");
    const out: Parsed[] = [];
    const errs: string[] = [];
    for (const f of Array.from(list)) {
      try { out.push(...(await parseFile(f))); } catch (e) { errs.push(e instanceof Error ? e.message : `${f.name}: couldn't read file.`); }
    }
    setParsed((p) => [...p.filter((x) => !out.some((o) => o.key === x.key)), ...out]);
    setErrors(errs); setBusy(null);
  }

  async function start() {
    let firstId: string | null = null;
    try {
      for (const p of parsed) {
        const items = inRange(p.items, range).sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_ITEMS_PER_IMPORT);
        if (!items.length) continue;
        let importId: string | undefined;
        for (let i = 0; i < items.length; i += 25) {
          setBusy(`Uploading ${p.filename}: ${Math.min(i + 25, items.length)} of ${items.length}…`);
          const res = await fetch("/api/imports", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ importId, source: p.source, filename: p.filename, items: items.slice(i, i + 25), finished: i + 25 >= items.length }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Upload failed");
          importId = data.importId;
        }
        firstId ??= importId ?? null;
      }
      const uploaded = parsed.filter((p) => inRange(p.items, range).length > 0).length;
      if (firstId) {
        setParsed([]); setBusy(null);
        if (uploaded > 1) router.refresh(); else router.push(`/imports/${firstId}`);
      }
      else { setBusy(null); setErrors(["Nothing to import in that date range."]); }
    } catch (e) {
      setBusy(null); setErrors([e instanceof Error ? e.message : "Upload failed"]);
    }
  }

  const totalItems = parsed.reduce((n, p) => n + Math.min(inRange(p.items, range).length, MAX_ITEMS_PER_IMPORT), 0);

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(e.dataTransfer.files); }}
        onClick={() => input.current?.click()}
        className={`card flex cursor-pointer flex-col items-center justify-center border-dashed px-6 py-12 text-center transition ${drag ? "border-accent bg-accent-soft" : "hover:bg-paper"}`}>
        <svg viewBox="0 0 24 24" className="h-8 w-8 text-muted" fill="none" stroke="currentColor" strokeWidth={1.5}><path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
        <p className="h-display mt-3 text-xl">Drop your export or documents here</p>
        <p className="mt-1 text-sm text-muted">ChatGPT or Claude export (.zip or conversations.json), Google Takeout My Activity (.zip or .json), PDF, .txt, .md</p>
        <input ref={input} type="file" multiple hidden accept=".zip,.json,.pdf,.txt,.md,.markdown" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
      </div>
      <p className="text-xs text-muted">Files are read on your device. For chat histories, only your own messages are sent to Clone, never the assistant&apos;s replies.</p>

      {errors.map((e) => <p key={e} className="text-sm text-warn">{e}</p>)}

      {parsed.length > 0 && (
        <div className="card divide-y divide-line">
          {parsed.map((p) => {
            const items = inRange(p.items, range);
            const dates = items.map((i) => i.date).sort();
            return (
              <div key={p.key} className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.filename}</p>
                  <p className="text-sm text-muted">
                    {IMPORT_SOURCES[p.source]} · {items.length.toLocaleString()} {p.source === "file" ? "parts" : p.source === "google" ? "days" : "conversations"}
                    {dates.length > 0 && p.source !== "file" && ` · ${dates[0]} to ${dates[dates.length - 1]}`}
                    {items.length > MAX_ITEMS_PER_IMPORT && ` · newest ${MAX_ITEMS_PER_IMPORT.toLocaleString()} will be imported`}
                  </p>
                </div>
                <button className="btn-ghost text-xs" onClick={() => setParsed((all) => all.filter((x) => x.key !== p.key))}>Remove</button>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <label className="flex items-center gap-2 text-sm text-muted">
              Include
              <select value={range} onChange={(e) => setRange(e.target.value as Range)} className="input w-auto py-1.5">
                <option value="all">everything</option>
                <option value="12">the last 12 months</option>
                <option value="3">the last 3 months</option>
              </select>
            </label>
            <button onClick={start} disabled={!!busy || totalItems === 0} className="btn-primary">
              Import {totalItems.toLocaleString()} {totalItems === 1 ? "item" : "items"}
            </button>
          </div>
        </div>
      )}
      {busy && <p className="text-sm text-muted">{busy}</p>}
    </div>
  );
}
