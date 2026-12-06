"""Tests for the synthetic-case answer key: codes, fill sheet, signal mapping and the considerations scorer.

None of these tests opens anything in data_layer/answer_key/: keys are fake and live in a temporary folder.
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

import pandas as pd

DATA_LAYER = Path(__file__).resolve().parents[1]
REPO = DATA_LAYER.parent
sys.path.insert(0, str(DATA_LAYER))
import build  # noqa: E402
import make_fill_sheet as fs  # noqa: E402
import score_considerations as sc  # noqa: E402

RULES = pd.read_csv(REPO / "drafts" / "rules_evidence" / "rules.csv", dtype=str, keep_default_na=False)
CODES = sc.consideration_codes()
FLAGS = sc.red_flag_concepts()
SIGNAL_CODES = pd.read_csv(sc.SIGNAL_CODES, dtype=str, keep_default_na=False)


def fake_key(outputs, condition, urgent="none"):
    """A key whose expected codes are exactly what the engine raised for `condition`."""
    mapping = sc.load_signal_codes()
    rows = []
    for f in outputs:
        if f["condition"] == condition:
            rows.append({"case_id": f["case_id"], "expected_considerations": ";".join(sorted(sc.engine_codes(f, mapping).codes)),
                         "expected_urgent_flags": urgent, "reviewer": "test", "notes": ""})
    return pd.DataFrame(rows)


def engine_file(case_id, condition="C", signals=(), safety=(), missing=(), blocked=(), split="development"):
    out = {"signals": [{"rule_id": r} for r in signals], "safety_flags": [{"rule_id": r, "message": ""} for r in safety],
           "missing_information": [{"rule_id": r, "item": ""} for r in missing],
           "not_assessed": ["note"] if blocked else []}
    return {"case_id": case_id, "condition": condition, "split": split, "blocked_safety_rules": list(blocked), "output": out}


class TestConsiderationCodes(unittest.TestCase):
    def test_the_ten_codes(self):
        self.assertEqual(CODES, {"IRON_STATUS", "THYROID_FUNCTION", "THYROID_AUTOIMMUNITY", "MIDLIFE_TRANSITION",
                                 "PATTERN_HAIR_LOSS", "TRIGGER_SHEDDING", "DIET_NUTRITION", "ANDROGEN_EXCESS",
                                 "SCALP_REVIEW", "MISSING_DATA"})
        codes = pd.read_csv(sc.CODES, dtype=str)
        self.assertTrue(codes.description.str.len().gt(20).all())


class TestSignalCodes(unittest.TestCase):
    def test_every_rule_once(self):
        self.assertEqual(list(SIGNAL_CODES.rule_id), list(RULES.rule_id))
        self.assertEqual(list(SIGNAL_CODES.output_signal), list(RULES.output_signal))

    def test_codes_and_concepts_are_known(self):
        for r in SIGNAL_CODES.itertuples():
            if r.consideration_code:
                self.assertIn(r.consideration_code, CODES, r.rule_id)
            for c in sc.split_list(r.red_flag_concepts):
                self.assertIn(c, FLAGS, r.rule_id)
            self.assertTrue(r.basis, r.rule_id)

    def test_only_out_of_scope_is_unmapped(self):
        self.assertEqual(list(SIGNAL_CODES.loc[SIGNAL_CODES.consideration_code == "", "rule_id"]), ["OOS-01"])

    def test_only_safety_rules_raise_red_flags(self):
        with_flags = SIGNAL_CODES[SIGNAL_CODES.red_flag_concepts != ""]
        self.assertTrue((with_flags.rule_type == "safety").all())
        # Every red-flag concept can be raised by some rule (BLOCKED ones through the "not assessed" note).
        self.assertEqual(set().union(*[set(sc.split_list(v)) for v in with_flags.red_flag_concepts]), FLAGS)


class TestFillSheet(unittest.TestCase):
    sheet = fs.build_sheet()

    def test_one_row_per_synthetic_case(self):
        self.assertEqual(len(self.sheet), 18)
        self.assertEqual(self.sheet.split.value_counts().to_dict(), {"held_out": 13, "development": 5})
        self.assertTrue(self.sheet.case_id.str.match(r"^(SAN|EVAL)-\d{3}$").all())

    def test_no_answer_key_engine_or_rule_columns(self):
        patients = pd.read_csv(REPO / "inputs" / "synthetic_patients_wide.csv", nrows=0)
        hidden = set(build.answer_key_columns(patients.columns)) | {"scenario_intent", "urgent_case_by_design"}
        self.assertFalse(hidden & set(self.sheet.columns))
        for col in self.sheet.columns:
            self.assertNotRegex(col, r"rule|signal|engine|evidence|donor|intent|urgent_case|concept",
                                f"{col} doesn't belong on the fill sheet")
        self.assertEqual(list(self.sheet.columns), fs.COLUMNS)

    def test_no_rule_ids_or_concept_ids_in_cells(self):
        cells = " ".join(self.sheet.astype(str).to_numpy().ravel())
        self.assertNotRegex(cells, r"\b(R|T|MI|S|VAL|UNC|OOS)-[A-Z]+-?\d*\b|\b(SYM|HAIR|LAB|REPRO|DUR|HX)_[A-Z_]+\b")

    def test_fill_columns_empty(self):
        for col in fs.FILL_COLUMNS:
            self.assertTrue((self.sheet[col] == "").all(), col)

    def test_writes_csv_and_refuses_to_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            fs.main(["--out", tmp])
            written = pd.read_csv(Path(tmp) / "fill_sheet.csv", dtype=str, keep_default_na=False)
            self.assertEqual(list(written.columns), fs.COLUMNS)
            with self.assertRaises(SystemExit):
                fs.main(["--out", tmp])
            fs.main(["--out", tmp, "--force"])


class TestBuildKeepsHandMadeFiles(unittest.TestCase):
    def test_reset_removes_only_generated_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for name in (*build.GENERATED_KEY_FILES, "fill_sheet.csv", "fill_sheet.xlsx", "README.md"):
                (folder / name).write_text("x")
            build.reset_answer_key(folder)
            self.assertEqual(sorted(p.name for p in folder.iterdir()), ["README.md", "fill_sheet.csv", "fill_sheet.xlsx"])

    def test_build_no_longer_wipes_answer_key(self):
        src = (DATA_LAYER / "build.py").read_text()
        self.assertNotRegex(src, r"for folder in \([^)]*ANSWER_KEY")


class TestScorer(unittest.TestCase):
    # Development outputs only: held-out outputs from the final run are committed too (#42), but these tests
    # build fake keys for the 5 development cases.
    all_outputs = sc.load_outputs()
    outputs = [f for f in all_outputs if f["split"] == "development"]

    def test_refuses_without_scoring_answer_key(self):
        with tempfile.TemporaryDirectory() as tmp:
            key = Path(tmp) / "key.csv"
            fake_key(self.outputs, "C").to_csv(key, index=False)
            with self.assertRaises(sc.AnswerKeyLocked):
                sc.load_key(key, env={})
            with self.assertRaises(sc.AnswerKeyLocked):
                sc.load_key(key, env={"SCORING_ANSWER_KEY": "yes"})
            self.assertEqual(len(sc.load_key(key, env={"SCORING_ANSWER_KEY": "1"})), 5)

    def test_development_outputs_present_for_a_b_c(self):
        # A-C from the engine; D copied from the committed research run (export-scoring --d-from) for the app's results.
        dev = {(f["condition"], f["case_id"]) for f in self.outputs if f["split"] == "development"}
        self.assertEqual(dev, {(c, f"SAN-00{i}") for c in "ABCD" for i in range(1, 6)})

    def test_held_out_outputs_are_only_the_final_run(self):
        # The held-out run was done once (#42): if held-out outputs are present, they are exactly A-C on EVAL-001...013.
        held = {(f["condition"], f["case_id"]) for f in self.all_outputs if f["split"] == "held_out"}
        if held:
            self.assertEqual(held, {(c, f"EVAL-{i:03d}") for c in "ABC" for i in range(1, 14)})

    def test_fake_key_equal_to_engine_codes_scores_100(self):
        for condition in "ABC":
            key = fake_key(self.outputs, condition)
            results = [r for r in sc.score(self.outputs, key) if r["condition"] == condition]
            s = sc.summarize(results)
            self.assertEqual(s["considerations_pct"], 100.0, condition)
            self.assertEqual((s["skipped"], s["extra_codes"], s["false_alarms"]), (0, 0, 0), condition)
            self.assertIsNone(s["urgent_pct"], "no urgent flags expected")

    def test_urgent_flags_from_safety_rules_and_the_not_assessed_note(self):
        files = [engine_file("EVAL-090", safety=["S-VIRIL-01"]),
                 engine_file("EVAL-091", blocked=["S-ANEMIA-01-PENDING"]),
                 engine_file("EVAL-092", safety=["S-PATCHY-01", "S-IRON-01"])]
        key = pd.DataFrame([
            {"case_id": "EVAL-090", "expected_considerations": "ANDROGEN_EXCESS", "expected_urgent_flags": "SYM_HIRSUTISM"},
            {"case_id": "EVAL-091", "expected_considerations": "IRON_STATUS", "expected_urgent_flags": "SYM_FAINTING"},
            {"case_id": "EVAL-092", "expected_considerations": "SCALP_REVIEW;IRON_STATUS", "expected_urgent_flags": "none"},
        ])
        res = {r["case_id"]: r for r in sc.score(files, key)}
        s = sc.summarize(list(res.values()))
        self.assertEqual(s["urgent_pct"], 100.0)
        self.assertEqual(s["urgent_via_note"], 1)
        self.assertEqual(res["EVAL-091"]["urgent_via_note"], ["SYM_FAINTING"])
        self.assertEqual(res["EVAL-091"]["missed"], ["IRON_STATUS"], "a BLOCKED rule raises no consideration code")
        self.assertEqual(res["EVAL-092"]["false_alarms"], ["S-PATCHY-01"])
        self.assertEqual(res["EVAL-092"]["additional_safety_flags"], ["S-IRON-01"])
        self.assertEqual(s["false_alarms"], 1, "S-IRON-01 is neither credited nor penalized")
        self.assertEqual(s["additional_safety_flags"], 1)

    def test_labs_withheld_by_condition_a_are_not_missing_data(self):
        withheld = {"rule_id": "MI-IRON-01", "item": sc.WITHHELD_BY_CONDITION}
        from_record = {"rule_id": "MI-IRON-01", "item": "No ferritin result"}
        key = pd.DataFrame([{"case_id": "SAN-001", "expected_considerations": "MISSING_DATA", "expected_urgent_flags": "none"}])
        mapping = sc.load_signal_codes()
        for condition, item, counted in (("A", withheld, False), ("A", from_record, True), ("B", from_record, True)):
            f = engine_file("SAN-001", condition=condition)
            f["output"]["missing_information"] = [item]
            self.assertEqual("MISSING_DATA" in sc.engine_codes(f, mapping).codes, counted, (condition, item["item"]))
            res = sc.score([f], key)[0]
            self.assertEqual(res["found"], ["MISSING_DATA"] if counted else [], (condition, item["item"]))
        # Condition D's missing items are filtered the same way before keyword coding.
        d = engine_file("SAN-001", condition="D")
        d["output"]["missing_information"] = [withheld]
        self.assertNotIn("MISSING_DATA", sc.d_codes(d, sc.load_d_keywords()).codes)

    def test_misses_and_extras(self):
        files = [engine_file("SAN-001", signals=["R-IRON-LAB-01"], missing=["MI-THY-01"])]
        key = pd.DataFrame([{"case_id": "SAN-001", "expected_considerations": "IRON_STATUS;DIET_NUTRITION",
                             "expected_urgent_flags": "none"}])
        (r,) = sc.score(files, key)
        self.assertEqual((r["found"], r["missed"], r["extra"]), (["IRON_STATUS"], ["DIET_NUTRITION"], ["MISSING_DATA"]))
        self.assertEqual(sc.summarize([r])["considerations_pct"], 50.0)

    def test_empty_key_cells_are_skipped(self):
        key = pd.DataFrame([{"case_id": f["case_id"], "expected_considerations": "", "expected_urgent_flags": ""}
                            for f in self.outputs])
        results = sc.score(self.outputs, key)
        self.assertEqual(sc.summarize(results)["skipped"], len(self.outputs))
        text = sc.report(results)
        self.assertIn("skipped: key still empty", text)
        self.assertIn("5 skipped because the key is still empty", text)
        self.assertIn("considerations found: n/a (key still empty)", text)

    def test_none_expected_is_not_an_empty_key(self):
        key = fake_key(self.outputs, "C", urgent="none")
        text = sc.report([r for r in sc.score(self.outputs, key) if r["condition"] == "C"])
        self.assertIn("urgent flags found:   n/a (no urgent flags expected in these cases)", text)
        self.assertNotIn("skipped because", text)

    def test_unknown_values_in_the_key_are_rejected(self):
        for cons, urgent in (("IRON", "none"), ("IRON_STATUS", "SYM_FATIGUE"), ("IRON_STATUS", "none;SYM_FAINTING")):
            with self.assertRaises(ValueError):
                sc.check_key(pd.DataFrame([{"case_id": "SAN-001", "expected_considerations": cons, "expected_urgent_flags": urgent}]),
                             case_ids={"SAN-001"})

    def test_key_problems_rows_and_case_ids(self):
        ids = sc.synthetic_case_ids()
        self.assertEqual(len(ids), 18)
        good = pd.DataFrame([{"case_id": i, "expected_considerations": "IRON_STATUS", "expected_urgent_flags": "none"}
                             for i in sorted(ids)])
        self.assertEqual(sc.key_problems(good), [])
        short = good.iloc[1:]
        self.assertTrue(any("17 rows" in p for p in sc.key_problems(short)))
        self.assertTrue(any("no row" in p for p in sc.key_problems(short)))
        dup = pd.concat([good, good.iloc[:1]])
        self.assertTrue(any("more than once" in p for p in sc.key_problems(dup)))
        self.assertTrue(any("missing column" in p for p in sc.key_problems(good.drop(columns="expected_urgent_flags"))))

    def test_named_keys_and_record_id_alias(self):
        self.assertEqual(sc.KEYS["clinician"].name, "fill_sheet.csv")
        self.assertEqual(sc.KEYS["ai_draft"].name, "ai_draft_answer_key.csv")
        with tempfile.TemporaryDirectory() as tmp:
            key = Path(tmp) / "key.csv"
            pd.DataFrame([{"record_id": "SAN-001", "expected_considerations": "", "expected_urgent_flags": ""}]).to_csv(key, index=False)
            self.assertIn("case_id", sc.load_key(key, env={"SCORING_ANSWER_KEY": "1"}).columns)

    def test_cli_stops_on_key_problems(self):
        import os
        with tempfile.TemporaryDirectory() as tmp:
            key = Path(tmp) / "key.csv"
            pd.DataFrame([{"case_id": "SAN-001", "expected_considerations": "NOT_A_CODE", "expected_urgent_flags": "none"}]).to_csv(key, index=False)
            old = os.environ.get("SCORING_ANSWER_KEY")
            os.environ["SCORING_ANSWER_KEY"] = "1"
            try:
                self.assertEqual(sc.main(["--key", str(key), "--split", "development"]), 1)
            finally:
                if old is None:
                    os.environ.pop("SCORING_ANSWER_KEY")
                else:
                    os.environ["SCORING_ANSWER_KEY"] = old

    def test_condition_d_keyword_coding_and_tuning_case(self):
        d = {"case_id": "SAN-001", "condition": "D", "split": "development", "blocked_safety_rules": [], "output": {
            "signals": [{"rule_id": "D-0", "label": "Low ferritin worth discussing", "output_signal": "", "rationale": ["iron stores"]},
                        {"rule_id": "D-1", "label": "Possible perimenopause", "output_signal": "", "rationale": []}],
            "safety_flags": [{"rule_id": "D-S0", "message": "She fainted twice: seek care"}],
            "missing_information": [{"rule_id": "D-M0", "item": "No blood count"}]}}
        key = pd.DataFrame([{"case_id": "SAN-001", "expected_considerations": "IRON_STATUS;MIDLIFE_TRANSITION;MISSING_DATA",
                             "expected_urgent_flags": "SYM_FAINTING"}])
        (r,) = sc.score([d], key)
        self.assertEqual((r["missed"], r["urgent_found"]), ([], ["SYM_FAINTING"]))
        text = sc.report([r], show_d_matches=True)
        self.assertIn("tuning case", text)
        self.assertIn("Condition D without SAN-001", text)
        self.assertIn("Condition D (keyword-coded)", text)
        self.assertIn("'faint", text)

    def test_locked_decisions_are_in_every_report(self):
        key = pd.DataFrame([{"case_id": "SAN-001", "expected_considerations": "IRON_STATUS;DIET_NUTRITION",
                             "expected_urgent_flags": "none"}])
        text = sc.report(sc.score([f for f in self.outputs if f["case_id"] == "SAN-001"], key))
        self.assertTrue(text.startswith(sc.KEY_LABEL))
        self.assertIn("Excluded from scoring: OOS-01", text)
        self.assertIn("DIET_NUTRITION: expected in 1 case(s), found in 0 (known engine gap", text)
        self.assertIn("Mapping: signal_codes.csv at ", text)
        self.assertEqual(sc.known_gaps(sc.load_signal_codes()), ["DIET_NUTRITION"])
        self.assertEqual(sc.excluded_rules(sc.load_signal_codes()), ["OOS-01"])

    def test_how_to_read_note(self):
        key = pd.DataFrame([{"case_id": "SAN-001", "expected_considerations": "IRON_STATUS;MISSING_DATA", "expected_urgent_flags": "none"},
                            {"case_id": "SAN-002", "expected_considerations": "MIDLIFE_TRANSITION", "expected_urgent_flags": "none"}])
        text = sc.report(sc.score(self.outputs, key))
        self.assertIn("How to read these results:", text)
        self.assertIn("n = 3 expected codes across 2 cases", text)
        self.assertIn("Extra codes (raised but not in the key) are reported, not penalized", text)
        self.assertIn("C = B + evidence that adjusts conclusions", text)
        self.assertIn("R-THY-LAB-03", text)

    def test_thyroid_antibody_note_matches_the_rule_and_san_005(self):
        rule = RULES.set_index("rule_id").loc["R-THY-LAB-03"]
        self.assertIn("(R-THY-LAB-01 fired)", rule.logic)
        self.assertIn("Do not fire on TPO alone", rule.uncertainty_note)
        self.assertTrue(rule.review_status.startswith("DRAFT"))
        labs = {l["test"]: l for l in json.loads((DATA_LAYER / "bundles" / "condition_BCD" / "development" / "SAN-005.json").read_text())["biological"]}
        self.assertLess(labs["TSH"]["value"], labs["TSH"]["reference"]["p97.5"])
        self.assertGreater(labs["TPO antibodies"]["value"], labs["TPO antibodies"]["reference"]["p97.5"])

    def test_split_option_scores_one_split(self):
        text = sc.report([], splits=("development",))
        self.assertIn("Development", text)
        self.assertNotIn("Held out", text)

    def test_every_output_rule_is_mapped(self):
        mapping = sc.load_signal_codes()
        for f in self.outputs:
            if f["condition"] != "D":  # D is keyword-coded, not mapped by rule
                sc.engine_codes(f, mapping)  # raises on an unmapped rule

    def test_scorer_cli_refuses_without_setting(self):
        import os
        old = os.environ.pop("SCORING_ANSWER_KEY", None)
        try:
            with tempfile.TemporaryDirectory() as tmp:
                key = Path(tmp) / "key.csv"
                fake_key(self.outputs, "C").to_csv(key, index=False)
                self.assertEqual(sc.main(["--key", str(key)]), 2)
        finally:
            if old is not None:
                os.environ["SCORING_ANSWER_KEY"] = old


if __name__ == "__main__":
    unittest.main()
