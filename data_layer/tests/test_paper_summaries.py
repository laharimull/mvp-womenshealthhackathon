"""Checks on data_layer/evidence/paper_summaries.csv (1-minute paper summaries for the clinician brief).

Run: python -m unittest discover -s data_layer/tests -v
"""
from __future__ import annotations

import re
import unittest
from pathlib import Path

import sys

import pandas as pd

DATA_LAYER = Path(__file__).resolve().parents[1]
REPO = DATA_LAYER.parent
SUMMARIES = DATA_LAYER / "evidence" / "paper_summaries.csv"
EVIDENCE = REPO / "drafts" / "rules_evidence" / "evidence.csv"
MAX_WORDS = 180

sys.path.insert(0, str(DATA_LAYER / "evidence"))
from sync_summaries import main as sync_main, sync  # noqa: E402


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
        # New evidence rows may not have a summary row yet (the engine treats them as an empty draft);
        # sync_summaries.py adds them, and `npm run save-outputs` runs it.
        self.assertTrue(set(self.s.evidence_id) <= set(self.e.evidence_id),
                        set(self.s.evidence_id) - set(self.e.evidence_id))
        self.assertFalse(self.s.evidence_id.duplicated().any())

    def test_committed_file_is_in_step_with_evidence_csv(self):
        self.assertEqual(sync_main(["--check"]), 0)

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


def frame(rows, cols):
    return pd.DataFrame(rows, columns=cols, dtype=str)


EV_COLS = ["evidence_id", "identifier"]
S_COLS = ["evidence_id", "summary_text", "status", "verified_by"]


class TestSync(unittest.TestCase):
    def test_new_row_of_a_summarised_paper_gets_its_text_as_a_draft(self):
        ev = frame([["A-1", "DOI:10.1/x; PMID:1"], ["A-2", "DOI:10.1/x; PMID:1"], ["B-1", "PMID:2"]], EV_COLS)
        s = frame([["A-1", "Summary of x.", "verified", "Dr V"]], S_COLS)
        out, rep = sync(ev, s)
        self.assertEqual(out.values.tolist(), [["A-1", "Summary of x.", "verified", "Dr V"],
                                               ["A-2", "Summary of x.", "draft", ""],
                                               ["B-1", "", "draft", ""]])
        self.assertEqual(rep["added"], ["A-2", "B-1"])
        self.assertEqual(rep["copied"], ["A-2"])
        self.assertEqual(rep["papers_without_summary"], ["PMID:2"])

    def test_rows_no_longer_in_evidence_are_removed_and_order_follows_evidence(self):
        ev = frame([["B-1", "PMID:2"], ["A-1", "PMID:1"]], EV_COLS)
        s = frame([["A-1", "a", "draft", ""], ["GONE", "g", "draft", ""], ["B-1", "b", "draft", ""]], S_COLS)
        out, rep = sync(ev, s)
        self.assertEqual(out.evidence_id.tolist(), ["B-1", "A-1"])
        self.assertEqual(rep["removed"], ["GONE"])
        self.assertEqual(rep["added"], [])

    def test_existing_rows_are_never_changed(self):
        ev = frame([["A-1", "PMID:1"], ["A-2", "PMID:1"]], EV_COLS)
        s = frame([["A-1", "first", "draft", ""], ["A-2", "", "draft", ""]], S_COLS)
        out, _ = sync(ev, s)
        self.assertEqual(out.summary_text.tolist(), ["first", ""])  # an existing empty row is not filled silently


if __name__ == "__main__":
    unittest.main()
