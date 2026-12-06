"""Keep paper_summaries.csv in step with the knowledge base (drafts/rules_evidence/evidence.csv).

- Adds a row for every evidence row that has none. If another row of the same paper already has a summary,
  the new row gets the same text (one summary per paper), as a draft: the paper counts as verified again only
  once a clinician has checked the new row too.
- Removes rows whose evidence_id is no longer in evidence.csv.
- Keeps evidence.csv's row order.
- Lists the papers that still have no summary (draft them with `cd server && npm run draft-summaries`).

Run:  python data_layer/evidence/sync_summaries.py           (writes the file)
      python data_layer/evidence/sync_summaries.py --check   (exit 1 if the file is out of step; writes nothing)
`npm run save-outputs` (server) runs this first.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

DATA_LAYER = Path(__file__).resolve().parents[1]
SUMMARIES = DATA_LAYER / "evidence" / "paper_summaries.csv"
EVIDENCE = DATA_LAYER.parent / "drafts" / "rules_evidence" / "evidence.csv"
COLUMNS = ["evidence_id", "summary_text", "status", "verified_by"]


def paper_key(identifier: str) -> str:
    """The paper an evidence row cites: its first identifier (DOI, else PMID)."""
    return identifier.split(";")[0].strip()


def sync(evidence: pd.DataFrame, summaries: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    paper = dict(zip(evidence.evidence_id, evidence.identifier.map(paper_key)))
    known = {r.evidence_id: r for r in summaries.itertuples(index=False) if r.evidence_id in paper}
    text_for_paper: dict[str, str] = {}
    for eid, r in known.items():
        if r.summary_text and paper[eid] not in text_for_paper:
            text_for_paper[paper[eid]] = r.summary_text

    rows, added, copied = [], [], []
    for eid in evidence.evidence_id:
        if eid in known:
            r = known[eid]
            rows.append([eid, r.summary_text, r.status, r.verified_by])
        else:
            text = text_for_paper.get(paper[eid], "")
            rows.append([eid, text, "draft", ""])
            added.append(eid)
            if text:
                copied.append(eid)
    out = pd.DataFrame(rows, columns=COLUMNS)
    removed = sorted(set(summaries.evidence_id) - set(paper))
    missing = sorted({paper[e] for e, t in zip(out.evidence_id, out.summary_text) if not t})
    return out, {"added": added, "copied": copied, "removed": removed, "papers_without_summary": missing}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="exit 1 if the file is out of step; write nothing")
    args = ap.parse_args(argv)
    evidence = pd.read_csv(EVIDENCE, dtype=str, keep_default_na=False)
    summaries = (pd.read_csv(SUMMARIES, dtype=str, keep_default_na=False) if SUMMARIES.exists()
                 else pd.DataFrame(columns=COLUMNS))
    out, report = sync(evidence, summaries)
    changed = bool(report["added"] or report["removed"]) or list(summaries.evidence_id) != list(out.evidence_id)
    if args.check:
        if changed:
            print(f"paper_summaries.csv is out of step with evidence.csv: missing {report['added']}, "
                  f"extra {report['removed']}. Run: python data_layer/evidence/sync_summaries.py")
            return 1
        print("paper_summaries.csv is in step with evidence.csv")
        return 0
    if changed:
        out.to_csv(SUMMARIES, index=False)
    papers = evidence.identifier.map(paper_key).nunique()
    print(f"paper_summaries.csv: {len(out)} rows, {papers - len(report['papers_without_summary'])} of {papers} papers "
          f"summarised; added {len(report['added'])} row(s) ({len(report['copied'])} with an existing summary of the "
          f"same paper), removed {len(report['removed'])}")
    if report["papers_without_summary"]:
        print("No summary yet: " + ", ".join(report["papers_without_summary"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
