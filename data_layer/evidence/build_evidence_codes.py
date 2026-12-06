"""Build server/src/evaluation/evidence_codes.csv: the consideration code for each evidence-database lab threshold.

Condition C can add a consideration "suggested by evidence" when she meets a database row's lab threshold
(server/src/engine/evidence_adjust.ts). The scorer maps each suggestion to a code with this file, alongside
signal_codes.csv. Built only from the database's own tables (claim_thresholds.csv, the MVP manifest) and
data_layer/concepts/concepts.csv: the threshold's biomarker -> its LAB_* concept -> that concept's domain -> code.
Never from answer_key/.

    python data_layer/evidence/build_evidence_codes.py
"""
from pathlib import Path
import re

import pandas as pd

REPO = Path(__file__).resolve().parents[2]
DB = REPO / "evidence_db" / "v0.1.1"
CONCEPTS = REPO / "data_layer" / "concepts" / "concepts.csv"
OUT = REPO / "server" / "src" / "evaluation" / "evidence_codes.csv"
# A concept domain -> the consideration code for that domain (consideration_codes.csv).
DOMAIN_CODE = {"Iron": "IRON_STATUS", "Thyroid": "THYROID_FUNCTION", "Midlife": "MIDLIFE_TRANSITION"}
COLUMNS = ["evidence_id", "threshold_id", "biomarker", "lab_concept", "concept_domain", "consideration_code", "activation_status"]


def build() -> pd.DataFrame:
    concepts = pd.read_csv(CONCEPTS, dtype=str).fillna("")
    lab = {}
    for c in concepts.itertuples():
        m = re.fullmatch(r"biological\[test=(.+)\]", c.data_field)
        if c.concept_id.startswith("LAB_") and m:
            lab[m.group(1)] = (c.concept_id, c.domain_draft)
    thresholds = pd.read_csv(DB / "tables" / "claim_thresholds.csv", dtype=str).fillna("")
    manifest = pd.read_csv(DB / "mvp" / "evidence_mvp_manifest.csv", dtype=str).fillna("").set_index("evidence_id")
    rows = []
    for t in thresholds.itertuples():
        if t.biomarker not in lab or lab[t.biomarker][1] not in DOMAIN_CODE:
            continue
        concept, domain = lab[t.biomarker]
        status = manifest.activation_status.get(t.evidence_id, "missing_from_manifest")
        rows.append([t.evidence_id, t.threshold_id, t.biomarker, concept, domain, DOMAIN_CODE[domain], status])
    return pd.DataFrame(rows, columns=COLUMNS).sort_values(["evidence_id", "threshold_id"])


if __name__ == "__main__":
    df = build()
    df.to_csv(OUT, index=False)
    print(f"Wrote {len(df)} rows to {OUT.relative_to(REPO)}")
