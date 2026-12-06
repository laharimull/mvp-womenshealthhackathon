"""evidence_codes.csv (condition C's suggested considerations): built from the evidence database and concepts only,
up to date, and used by the scorer."""
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE / "evidence"))

import pandas as pd  # noqa: E402

import build_evidence_codes as bec  # noqa: E402
import score_considerations as sc  # noqa: E402


class EvidenceCodesTest(unittest.TestCase):
    def test_committed_file_is_up_to_date(self):
        committed = pd.read_csv(bec.OUT, dtype=str, keep_default_na=False)
        built = bec.build().reset_index(drop=True).astype(str)
        pd.testing.assert_frame_equal(committed, built)

    def test_built_without_the_answer_key(self):
        source = Path(bec.__file__).read_text()
        code = "\n".join(l for l in source.splitlines() if not l.lstrip().startswith(("#", "Never")))
        self.assertNotIn("answer_key", code)
        self.assertTrue(set(bec.build().consideration_code) <= set(bec.DOMAIN_CODE.values()))

    def _file(self, suggested):
        return {"case_id": "SAN-002", "condition": "C", "split": "development",
                "output": {"signals": [], "safety_flags": [], "missing_information": [], "not_assessed": [],
                           "suggested_considerations": suggested}}

    def test_scorer_maps_suggestions_by_evidence_codes(self):
        f = self._file([{"evidence_id": "EV-IRON-11", "threshold_id": "TH-002"}])
        self.assertEqual(sc.engine_codes(f, sc.load_signal_codes()).codes, {"IRON_STATUS"})

    def test_scorer_refuses_an_unmapped_suggestion(self):
        f = self._file([{"evidence_id": "EV-NOPE", "threshold_id": "TH-999"}])
        with self.assertRaises(ValueError):
            sc.engine_codes(f, sc.load_signal_codes())


if __name__ == "__main__":
    unittest.main()
