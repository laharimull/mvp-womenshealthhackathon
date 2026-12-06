// The evidence databases that have paper-summary files, and how a row maps to a paper. Mirrors
// data_layer/evidence/sync_summaries.py: summaries are matched by PAPER (DOI, else PMID, else link), never by
// evidence ID, because the evidence database reuses some IDs for different papers. The database version comes from
// evidence_db/CURRENT (the same pointer the engine uses).
import { readFileSync } from "node:fs";
import path from "node:path";

import { DATA_LAYER, parseCsv } from "../data.ts";
import { DB_DIR, DB_VERSION } from "../engine/evidence_db.ts";

const REPO = path.resolve(DATA_LAYER, "..");

export interface KbRow { evidence_id: string; citation: string; claim: string; key: string }

export interface Source {
  name: "current" | "db";
  evidence: string;
  summaries: string;
  row: (r: Record<string, string>) => KbRow;
}

const DOI = /10\.\d{4,9}\/[^\s;,]+/i;
const PMID = /(?:PMID:?\s*|pubmed\.ncbi\.nlm\.nih\.gov\/)(\d+)/i;

/** doi:<lowercase DOI>, else pmid:<n>, else url:<link>. */
export function paperKey(...fields: string[]): string {
  for (const f of fields) {
    const m = (f ?? "").match(DOI);
    if (m) return "doi:" + m[0].replace(/[.)]+$/, "").toLowerCase();
  }
  for (const f of fields) {
    const m = (f ?? "").match(PMID);
    if (m) return "pmid:" + m[1];
  }
  const link = fields.find((f) => (f ?? "").trim().startsWith("http"))?.trim();
  return link ? "url:" + link : "unknown:" + (fields[0] ?? "").trim();
}

/** The identifier the full-text fetcher understands, or null for a web page that isn't a journal article. */
export function identifierFor(key: string): string | null {
  if (key.startsWith("doi:")) return "DOI:" + key.slice(4);
  if (key.startsWith("pmid:")) return "PMID:" + key.slice(5);
  return null;
}

export const SOURCES: Record<Source["name"], Source> = {
  current: {
    name: "current",
    evidence: path.join(REPO, "drafts", "rules_evidence", "evidence.csv"),
    summaries: path.join(DATA_LAYER, "evidence", "paper_summaries.csv"),
    row: (r) => ({ evidence_id: r.evidence_id, citation: r.citation, claim: r.claim_supported, key: paperKey(r.identifier) }),
  },
  db: {
    name: "db",
    evidence: path.join(DB_DIR, "mvp", "evidence_mvp.csv"),
    summaries: path.join(DATA_LAYER, "evidence", `paper_summaries_${DB_VERSION}.csv`),
    row: (r) => ({ evidence_id: r.evidence_id, citation: r.citation, claim: r["one-line claim"], key: paperKey(r.link, r.citation) }),
  },
};

export const loadRows = (s: Source): KbRow[] => parseCsv(readFileSync(s.evidence, "utf8")).map(s.row);

export function loadSummaryTexts(file: string): Map<string, string> {
  return new Map(parseCsv(readFileSync(file, "utf8")).map((r) => [r.evidence_id, (r.summary_text ?? "").trim()]));
}
