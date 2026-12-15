import { KIND_LABELS, PROVENANCE_LABELS, type MemoryKind } from "@/lib/memory-utils";

export function KindBadge({ kind }: { kind: string }) {
  return <span className="chip">{KIND_LABELS[kind as MemoryKind] ?? kind}</span>;
}

export function ProvenanceBadge({ provenance, confidence }: { provenance: string; confidence: number }) {
  const inferred = provenance === "inferred";
  return (
    <span className={`chip ${inferred ? "border-dashed text-warn" : ""}`} title={`Confidence ${(confidence * 100).toFixed(0)}%`}>
      {PROVENANCE_LABELS[provenance] ?? provenance}
      {inferred && ` · ${(confidence * 100).toFixed(0)}%`}
    </span>
  );
}
