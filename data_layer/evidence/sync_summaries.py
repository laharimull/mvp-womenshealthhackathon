"""Keep the paper-summary files in step with the evidence databases.

Two databases, one summaries file each (same columns: evidence_id, summary_text, status, verified_by):
  current  drafts/rules_evidence/evidence.csv          -> data_layer/evidence/paper_summaries.csv      (the engine uses this)
  db       evidence_db/<CURRENT>/mvp/evidence_mvp.csv  -> data_layer/evidence/paper_summaries_<CURRENT>.csv
           (<CURRENT> = the version named in evidence_db/CURRENT, the same pointer the engine uses)

Evidence IDs are NOT shared between the two databases (the evidence database reuses some IDs for different papers), so summaries are
matched by PAPER: its DOI, else PMID, else link. For each file:
- adds a row for every evidence row that has none;
- fills an EMPTY row with the paper's summary if this file or the other file already has one for the same paper
  (as a draft: the closing "In this app it is cited for ..." sentence was written for the other row's claims,
  so a clinician re-checks it);
- never changes a row that already has a summary;
- removes rows whose evidence_id is no longer in the database; keeps the database's row order;
- lists papers that still have no summary (draft them with `cd server && npm run draft-summaries`).

Run:  python data_layer/evidence/sync_summaries.py           (writes both files)
      python data_layer/evidence/sync_summaries.py --check   (exit 1 if a file is out of step; writes nothing)
`npm run save-outputs` (server) runs this first.
"""
from __future__ import annotations

import argparse
import re
import sys
from dataclasses import dataclass
from pathlib import Path

import pandas as pd

DATA_LAYER = Path(__file__).resolve().parents[1]
REPO = DATA_LAYER.parent
COLUMNS = ["evidence_id", "summary_text", "status", "verified_by"]
DB_VERSION = (REPO / "evidence_db" / "CURRENT").read_text(encoding="utf-8").strip()


@dataclass(frozen=True)
class Source:
    name: str
    evidence: Path
    summaries: Path
    id_column: str
    paper_columns: tuple[str, ...]  # where to find the DOI / PMID / link, in order


SOURCES = [
    Source("current", REPO / "drafts" / "rules_evidence" / "evidence.csv",
           DATA_LAYER / "evidence" / "paper_summaries.csv", "evidence_id", ("identifier",)),
    Source("db", REPO / "evidence_db" / DB_VERSION / "mvp" / "evidence_mvp.csv",
           DATA_LAYER / "evidence" / f"paper_summaries_{DB_VERSION}.csv", "evidence_id", ("link", "citation")),
]

DOI = re.compile(r"10\.\d{4,9}/[^\s;,]+", re.I)
PMID = re.compile(r"(?:PMID:?\s*|pubmed\.ncbi\.nlm\.nih\.gov/)(\d+)", re.I)


def paper_key(*fields: str) -> str:
    """The paper an evidence row cites: doi:<lowercase DOI>, else pmid:<n>, else url:<link>."""
    for f in fields:
        m = DOI.search(f or "")
        if m:
            return "doi:" + m.group(0).rstrip(".)").lower()
    for f in fields:
        m = PMID.search(f or "")
        if m:
            return "pmid:" + m.group(1)
    link = next((f.strip() for f in fields if (f or "").strip().startswith("http")), "")
    return "url:" + link if link else "unknown:" + (fields[0] or "").strip()


def papers(source: Source, evidence: pd.DataFrame) -> dict[str, str]:
    return {r[source.id_column]: paper_key(*(r[c] for c in source.paper_columns)) for _, r in evidence.iterrows()}


def known_texts(paper_of: dict[str, str], summaries: pd.DataFrame) -> dict[str, str]:
    """paper -> summary text, from the rows of one summaries file."""
    out: dict[str, str] = {}
    for r in summaries.itertuples(index=False):
        p = paper_of.get(r.evidence_id)
        if p and r.summary_text and p not in out:
            out[p] = r.summary_text
    return out


def sync(paper_of: dict[str, str], summaries: pd.DataFrame, elsewhere: dict[str, str] | None = None
         ) -> tuple[pd.DataFrame, dict]:
    """paper_of: evidence_id -> paper, in database order. elsewhere: paper -> text from the other file(s)."""
    texts = {**(elsewhere or {}), **known_texts(paper_of, summaries)}  # this file's own text wins
    existing = {r.evidence_id: r for r in summaries.itertuples(index=False) if r.evidence_id in paper_of}
    rows, added, filled = [], [], []
    for eid, paper in paper_of.items():
        r = existing.get(eid)
        if r is not None and r.summary_text:
            rows.append([eid, r.summary_text, r.status, r.verified_by])
            continue
        text = texts.get(paper, "")
        if r is None:
            added.append(eid)
        if text:
            filled.append(eid)
        rows.append([eid, text, "draft", ""])
    out = pd.DataFrame(rows, columns=COLUMNS)
    removed = sorted(set(summaries.evidence_id) - set(paper_of))
    missing = sorted({paper_of[e] for e, t in zip(out.evidence_id, out.summary_text) if not t})
    return out, {"added": added, "filled": filled, "removed": removed, "papers_without_summary": missing}


def read(path: Path) -> pd.DataFrame:
    return pd.read_csv(path, dtype=str, keep_default_na=False) if path.exists() else pd.DataFrame(columns=COLUMNS)


def main(argv: list[str] | None = None, sources: list[Source] = SOURCES) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="exit 1 if a file is out of step; write nothing")
    args = ap.parse_args(argv)
    present = [s for s in sources if s.evidence.exists()]
    paper_ofs = {s.name: papers(s, read(s.evidence)) for s in present}
    current = {s.name: read(s.summaries) for s in present}
    status = 0
    for s in present:
        elsewhere: dict[str, str] = {}
        for o in present:
            if o.name != s.name:
                elsewhere.update(known_texts(paper_ofs[o.name], current[o.name]))
        out, rep = sync(paper_ofs[s.name], current[s.name], elsewhere)
        before = current[s.name]
        changed = not (list(before.columns) == COLUMNS and before.reset_index(drop=True).equals(out))
        n_papers = len(set(paper_ofs[s.name].values()))
        if args.check:
            if changed:
                print(f"{s.summaries.name} is out of step with {s.evidence.name} ({s.name}): missing rows "
                      f"{rep['added']}, rows to fill {rep['filled']}, extra rows {rep['removed']}. "
                      f"Run: python data_layer/evidence/sync_summaries.py")
                status = 1
            else:
                print(f"{s.summaries.name} is in step with {s.evidence.name} ({s.name})")
            continue
        if changed:
            out.to_csv(s.summaries, index=False)
            current[s.name] = out
        print(f"{s.summaries.name} ({s.name}): {len(out)} rows, {n_papers - len(rep['papers_without_summary'])} of "
              f"{n_papers} papers summarised; added {len(rep['added'])} row(s), filled {len(rep['filled'])} from an "
              f"existing summary of the same paper, removed {len(rep['removed'])}")
        if rep["papers_without_summary"]:
            print(f"  No summary yet ({len(rep['papers_without_summary'])}): " + ", ".join(rep["papers_without_summary"]))
    return status


if __name__ == "__main__":
    sys.exit(main())
