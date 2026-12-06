"""score_considerations.py --json: the app's results file, from committed outputs and logs, with a test key (built
from the engine's own codes, never the answer key)."""
import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import score_considerations as sc  # noqa: E402
from test_answer_key_scorer import fake_key  # noqa: E402

import pandas as pd  # noqa: E402


class ResultsJsonTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.outputs = sc.load_outputs()
        key = pd.concat([fake_key([f for f in cls.outputs if f["split"] == s], "C") for s in ("development", "held_out")])
        cls.r = sc.results_json(cls.outputs, key)

    def test_label_and_structure(self):
        self.assertEqual(self.r["label"], "AI-drafted key, not blind, not clinician-reviewed")
        self.assertIn("7 of 8 raised", self.r["urgent_caveat"])
        self.assertEqual(list(self.r["development"]["conditions"]), ["A", "B", "C", "D"])
        self.assertEqual(list(self.r["held_out"]["conditions"]), ["A", "B", "C"])
        self.assertTrue(self.r["development"]["conditions"]["D"]["keyword_coded"])
        self.assertEqual([c["case_id"] for c in self.r["development"]["cases"]], [f"SAN-00{i}" for i in range(1, 6)])
        self.assertEqual([c["case_id"] for c in self.r["development"]["cases"] if c["d_tuning_case"]], ["SAN-001"])

    def test_no_held_out_case_content(self):
        self.assertNotIn("held_out", {k for c in self.r["development"]["cases"] for k in c})
        self.assertNotRegex(json.dumps(self.r), r"EVAL-0")

    def test_checks_come_from_committed_logs_and_the_d_run(self):
        for split, conds in (("development", "ABC"), ("held_out", "ABC")):
            for c in conds:
                b = self.r[split]["conditions"][c]
                self.assertEqual(b["fabrication_findings"], 0)
                self.assertIn("5_output_checks.txt", b["fabrication_source"])
        d = self.r["development"]["conditions"]["D"]
        self.assertEqual(d["wording_findings"], 13)
        self.assertEqual((d["citations"]["verified"], d["citations"]["rejected"]), (118, 4))
        self.assertIn("condition D run", d["fabrication_source"])

    def test_precision_counts_found_over_scored_raised(self):
        c = self.r["development"]["conditions"]["C"]  # the test key is exactly C's codes
        self.assertEqual(c["precision"]["found"], c["precision"]["raised"])
        self.assertEqual(c["considerations"]["pct"], 100.0)


if __name__ == "__main__":
    unittest.main()
