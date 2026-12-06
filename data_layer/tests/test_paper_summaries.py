"""Checks on data_layer/evidence/paper_summaries.csv (1-minute paper summaries for the clinician brief).

Run: python -m unittest discover -s data_layer/tests -v
"""
from __future__ import annotations

import re
import unittest
from pathlib import Path

import pandas as pd

DATA_LAYER = Path(__file__).resolve().parents[1]
REPO = DATA_LAYER.parent
SUMMARIES = DATA_LAYER / "evidence" / "paper_summaries.csv"
EVIDENCE = REPO / "drafts" / "rules_evidence" / "evidence.csv"
MAX_WORDS = 180


def words(text: str) -> int:
    return len(text.split())


class TestPaperSummaries(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = pd.read_csv(SUMMARIES, dtype=str, keep_default_na=False)
        cls.e = pd.read_csv(EVIDENCE, dtype=str, keep_default_na=False)

    def test_columns(self):
        self.assertEqual(list(self.s.columns), ["evidence_id", "summary_text", "status", "verified_by"])

    def test_every_evidence_id_exists_in_evidence_csv_and_has_one_row(self):
        self.assertEqual(sorted(self.s.evidence_id), sorted(self.e.evidence_id))
        self.assertFalse(self.s.evidence_id.duplicated().any())

    def test_no_summary_over_180_words(self):
        for _, r in self.s.iterrows():
            self.assertLessEqual(words(r.summary_text), MAX_WORDS, r.evidence_id)

    def test_status_and_verified_by(self):
        for _, r in self.s.iterrows():
            self.assertIn(r.status, {"draft", "verified"}, r.evidence_id)
            if r.status == "verified":
                self.assertTrue(r.verified_by.strip(), f"{r.evidence_id}: verified needs verified_by")
                self.assertTrue(r.summary_text.strip(), f"{r.evidence_id}: can't verify an empty summary")
            else:
                self.assertEqual(r.verified_by.strip(), "", f"{r.evidence_id}: verified_by set on a draft")

    def test_rows_from_the_same_paper_share_one_summary(self):
        paper = dict(zip(self.e.evidence_id, self.e.identifier.str.split(";").str[0]))
        by_paper: dict[str, set[str]] = {}
        for _, r in self.s.iterrows():
            by_paper.setdefault(paper[r.evidence_id], set()).add(r.summary_text)
        for p, texts in by_paper.items():
            self.assertEqual(len(texts), 1, f"{p}: rows of one paper have different summaries")

    def test_no_treatment_or_dose_wording(self):
        # Doses only: "100 mg" is flagged, a concentration like "25 μg/L" or "30 ng/mL" is not.
        banned = re.compile(r"\b(\d+(\.\d+)?\s?(mg|mcg|µg|μg)\b(?!\s*/)|you should (take|start|stop)|prescrib\w*|levothyroxine|"
                            r"minoxidil|spironolactone|finasteride|iron (tablets?|pills?|infusion))", re.I)
        for _, r in self.s.iterrows():
            self.assertIsNone(banned.search(r.summary_text), r.evidence_id)

    def test_summaries_are_plain_text_on_one_line(self):
        for _, r in self.s.iterrows():
            self.assertNotIn("\n", r.summary_text, r.evidence_id)
            self.assertEqual(r.summary_text, r.summary_text.strip(), r.evidence_id)


if __name__ == "__main__":
    unittest.main()
