"""Checks on the paper-summary files (1-minute paper summaries for the clinician brief):
data_layer/evidence/paper_summaries.csv (for drafts/rules_evidence/evidence.csv, used by the engine) and
data_layer/evidence/paper_summaries_v0.1.1.csv (for evidence_db/v0.1.1/mvp/evidence_mvp.csv, proposed).

Run: python -m unittest discover -s data_layer/tests -v
"""
from __future__ import annotations

import re
import sys
import unittest
from pathlib import Path

import pandas as pd

DATA_LAYER = Path(__file__).resolve().parents[1]
MAX_WORDS = 180

sys.path.insert(0, str(DATA_LAYER / "evidence"))
from sync_summaries import SOURCES, main as sync_main, paper_key, papers, sync  # noqa: E402

# Doses only: "100 mg" is flagged, a concentration like "25 μg/L" or "30 ng/mL" is not.
TREATMENT = re.compile(r"\b(\d+(\.\d+)?\s?(mg|mcg|µg|μg)\b(?!\s*/)|you should (take|start|stop)|prescrib\w*|levothyroxine|"
                       r"minoxidil|spironolactone|finasteride|iron (tablets?|pills?|infusion))", re.I)


def words(text: str) -> int:
    return len(text.split())


def read(path: Path) -> pd.DataFrame:
    return pd.read_csv(path, dtype=str, keep_default_na=False)


class SummariesFileChecks:
    """The same checks for each summaries file; subclasses set SOURCE."""
    SOURCE = None

    @classmethod
    def setUpClass(cls):
        cls.s = read(cls.SOURCE.summaries)
        cls.e = read(cls.SOURCE.evidence)
        cls.paper = papers(cls.SOURCE, cls.e)

    def test_columns(self):
        self.assertEqual(list(self.s.columns), ["evidence_id", "summary_text", "status", "verified_by"])

    def test_every_evidence_id_exists_in_its_database_and_has_one_row(self):
        # New evidence rows may not have a summary row yet (treated as an empty draft);
        # sync_summaries.py adds them, and `npm run save-outputs` runs it.
        self.assertTrue(set(self.s.evidence_id) <= set(self.e.evidence_id),
                        set(self.s.evidence_id) - set(self.e.evidence_id))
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
        by_paper: dict[str, set[str]] = {}
        for _, r in self.s.iterrows():
            by_paper.setdefault(self.paper[r.evidence_id], set()).add(r.summary_text)
        for p, texts in by_paper.items():
            self.assertEqual(len(texts), 1, f"{p}: rows of one paper have different summaries")

    def test_no_treatment_or_dose_wording(self):
        for _, r in self.s.iterrows():
            self.assertIsNone(TREATMENT.search(r.summary_text), r.evidence_id)

    def test_summaries_are_plain_text_on_one_line(self):
        for _, r in self.s.iterrows():
            self.assertNotIn("\n", r.summary_text, r.evidence_id)
            self.assertEqual(r.summary_text, r.summary_text.strip(), r.evidence_id)


class TestCurrentSummaries(SummariesFileChecks, unittest.TestCase):
    SOURCE = SOURCES[0]


class TestV011Summaries(SummariesFileChecks, unittest.TestCase):
    SOURCE = SOURCES[1]


class TestAcrossFiles(unittest.TestCase):
    def test_committed_files_are_in_step_with_their_databases(self):
        self.assertEqual(sync_main(["--check"]), 0)

    def test_one_paper_has_one_summary_across_both_files(self):
        texts: dict[str, set[str]] = {}
        for src in SOURCES:
            paper = papers(src, read(src.evidence))
            for _, r in read(src.summaries).iterrows():
                if r.summary_text:
                    texts.setdefault(paper[r.evidence_id], set()).add(r.summary_text)
        for p, t in texts.items():
            self.assertEqual(len(t), 1, f"{p} has different summaries in the two files")

    def test_a_summary_never_follows_a_reused_id_to_a_different_paper(self):
        # v0.1.1 reuses some IDs for different papers: e.g. EV-THY-03 was Chaker 2017 and is now another paper.
        cur, new = (papers(s, read(s.evidence)) for s in SOURCES)
        differ = [i for i in set(cur) & set(new) if cur[i] != new[i]]
        self.assertTrue(differ, "if no shared ID points to a different paper any more, this test can go")
        cur_s, new_s = (dict(zip(d.evidence_id, d.summary_text)) for d in (read(s.summaries) for s in SOURCES))
        for i in differ:
            if cur_s.get(i) and new_s.get(i):
                self.assertNotEqual(cur_s[i], new_s[i], f"{i}: a summary followed the ID to a different paper")


class TestPaperKey(unittest.TestCase):
    def test_doi_then_pmid_then_link(self):
        self.assertEqual(paper_key("DOI:10.1159/000519952; PMID:35415182"), "doi:10.1159/000519952")
        self.assertEqual(paper_key("https://doi.org/10.1016/S0140-6736(17)30703-1"), "doi:10.1016/s0140-6736(17)30703-1")
        self.assertEqual(paper_key("https://pubmed.ncbi.nlm.nih.gov/12345/", "x"), "pmid:12345")
        self.assertEqual(paper_key("https://www.nice.org.uk/guidance/ng88", "NICE NG88."), "url:https://www.nice.org.uk/guidance/ng88")
        # a DOI in the citation wins over a PubMed link
        self.assertEqual(paper_key("https://pubmed.ncbi.nlm.nih.gov/1/", "Doe. X. 2020. DOI: 10.1234/AB"), "doi:10.1234/ab")


class TestSync(unittest.TestCase):
    def frame(self, rows):
        return pd.DataFrame(rows, columns=["evidence_id", "summary_text", "status", "verified_by"], dtype=str)

    def test_new_row_of_a_summarised_paper_gets_its_text_as_a_draft(self):
        paper_of = {"A-1": "doi:x", "A-2": "doi:x", "B-1": "pmid:2"}
        out, rep = sync(paper_of, self.frame([["A-1", "Summary of x.", "verified", "Dr V"]]))
        self.assertEqual(out.values.tolist(), [["A-1", "Summary of x.", "verified", "Dr V"],
                                               ["A-2", "Summary of x.", "draft", ""],
                                               ["B-1", "", "draft", ""]])
        self.assertEqual(rep["added"], ["A-2", "B-1"])
        self.assertEqual(rep["filled"], ["A-2"])
        self.assertEqual(rep["papers_without_summary"], ["pmid:2"])

    def test_summary_from_the_other_file_fills_by_paper_not_by_id(self):
        paper_of = {"EV-THY-03": "doi:new-paper", "EV-9": "doi:chaker"}
        elsewhere = {"doi:chaker": "Chaker summary."}  # in the other file, under another ID
        out, rep = sync(paper_of, self.frame([["EV-THY-03", "", "draft", ""]]), elsewhere)
        self.assertEqual(dict(zip(out.evidence_id, out.summary_text)), {"EV-THY-03": "", "EV-9": "Chaker summary."})
        self.assertEqual(rep["filled"], ["EV-9"])

    def test_rows_with_a_summary_are_never_changed_and_this_file_wins(self):
        out, _ = sync({"A-1": "doi:x"}, self.frame([["A-1", "mine", "verified", "Dr V"]]), {"doi:x": "theirs"})
        self.assertEqual(out.values.tolist(), [["A-1", "mine", "verified", "Dr V"]])

    def test_rows_no_longer_in_the_database_are_removed_and_order_follows_it(self):
        out, rep = sync({"B-1": "pmid:2", "A-1": "pmid:1"},
                        self.frame([["A-1", "a", "draft", ""], ["GONE", "g", "draft", ""], ["B-1", "b", "draft", ""]]))
        self.assertEqual(out.evidence_id.tolist(), ["B-1", "A-1"])
        self.assertEqual(rep["removed"], ["GONE"])


if __name__ == "__main__":
    unittest.main()
