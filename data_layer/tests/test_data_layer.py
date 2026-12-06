"""Tests for the data layer. Run after building:

    python data_layer/build.py
    python -m unittest discover -s data_layer/tests -v
"""
import html
import json
import math
import re
import sys
import unittest
from pathlib import Path

import pandas as pd

DATA_LAYER = Path(__file__).resolve().parents[1]
INPUTS = DATA_LAYER.parent / "inputs"
sys.path.insert(0, str(DATA_LAYER))
import score_cdc  # noqa: E402
import standardize as S  # noqa: E402

RECORD_KEYS = ["record_id", "record_type", "split", "patient", "patient_reported", "reproductive",
               "biological", "timeline", "concepts", "data_completeness", "provenance"]
PATIENT_KEYS = {"age", "age_band", "life_stage", "pregnancy_status"}
REPORTED_KEYS = {"hair_concern", "duration", "symptoms", "history", "prior_care", "referral_status"}
REPRO_KEYS = {"period_past_12mo", "reason_no_regular_period", "age_at_last_period",
              "ever_used_female_hormones", "hysterectomy"}
LAB_KEYS = {"test", "value", "unit", "unit_reported", "status", "loinc", "reference"}
REF_KEYS = {"age_band", "p2.5", "median", "p97.5", "n", "source"}
TIMELINE_KEYS = {"month", "date", "category", "measure", "value", "unit", "unit_reported", "status", "source"}
PROVENANCE_KEYS = {"record", "patient", "patient_reported", "reproductive", "biological", "timeline"}
SOURCE_KEYS = {"source", "nhanes_cycle", "seqn", "files"}
CDC_TESTS = {"Thyroid (hormone + autoimmune)": ["TSH", "Free T4", "Free T3", "Total T3", "Total T4",
                                                "Thyroglobulin", "TPO antibodies", "Tg antibodies"],
             "Iron status": ["Ferritin"], "Reproductive history": []}
SYNTH_TESTS = ["TSH", "Free T4", "TPO antibodies", "Tg antibodies", "Ferritin"]
BANNED = re.compile(r"\b(urgent|scenarios?|donors?|eligible|rules?)\b", re.IGNORECASE)
LAB_WORDS = re.compile(r"\b(TSH|T3|T4|TPO|ferritin|thyroglobulin|antibod\w*|mIU|ng/mL|ng/dL|IU/mL)\b",
                       re.IGNORECASE)


def load_dir(folder: Path) -> dict[str, dict]:
    return {p.stem: json.loads(p.read_text()) for p in sorted(folder.rglob("*.json"))}


def csv(name):
    return pd.read_csv(INPUTS / name, dtype=str, keep_default_na=False, na_values=[""])


RECORDS = load_dir(DATA_LAYER / "records")
BUNDLE_A = load_dir(DATA_LAYER / "bundles" / "condition_A")
BUNDLE_BCD = load_dir(DATA_LAYER / "bundles" / "condition_BCD")
PATIENTS = csv("synthetic_patients_wide.csv")
CDC = csv("cdc_test_records_100.csv")
GOLD = score_cdc.read(DATA_LAYER / "answer_key" / "cdc_gold_standard.csv")


def split_folder_name(split: str) -> str:
    return "development" if split == "Development" else "held_out"


class TestStructure(unittest.TestCase):
    def test_counts_and_split_folders(self):
        self.assertEqual(len(RECORDS), 118)
        self.assertEqual(sum(r["record_type"] == "synthetic" for r in RECORDS.values()), 18)
        self.assertEqual(sum(r["record_type"] == "cdc" for r in RECORDS.values()), 100)
        for path in (DATA_LAYER / "records").rglob("*.json"):
            rec = json.loads(path.read_text())
            want = "development" if rec["split"] == "Development" else "held_out"
            self.assertIn(rec["split"], {"Development", "Evaluation", "Held out"})
            self.assertEqual(path.parent.name, want, path.name)
            self.assertEqual(path.stem, rec["record_id"])
        self.assertEqual(len(list((DATA_LAYER / "records" / "development").glob("*.json"))), 25)
        self.assertEqual(len(list((DATA_LAYER / "records" / "held_out").glob("*.json"))), 93)

    def test_every_record_matches_schema(self):
        for rid, rec in RECORDS.items():
            with self.subTest(rid):
                self.assertEqual(list(rec), RECORD_KEYS)
                self.assertIn(rec["record_type"], {"synthetic", "cdc"})
                self.assertEqual(set(rec["patient"]), PATIENT_KEYS)
                self.assertIsInstance(rec["patient"]["age"], int)
                if rec["record_type"] == "cdc":
                    self.assertEqual(rec["patient_reported"], {})
                    self.assertIsNone(rec["patient"]["life_stage"])
                    self.assertEqual(rec["timeline"], [])
                else:
                    self.assertEqual(set(rec["patient_reported"]), REPORTED_KEYS)
                    self.assertIsInstance(rec["patient_reported"]["symptoms"], list)
                    self.assertIsInstance(rec["patient_reported"]["history"], list)
                    self.assertEqual([b["test"] for b in rec["biological"]], SYNTH_TESTS)
                self.assertEqual(set(rec["reproductive"]), REPRO_KEYS)
                for field in rec["reproductive"].values():
                    self.assertEqual(set(field), {"value", "code", "status"})
                    self.assertIn(field["status"], S.REPRO_STATUSES)
                    self.assertEqual(field["value"] is None, field["status"] != S.PRESENT)
                for lab in rec["biological"]:
                    self.assertEqual(set(lab), LAB_KEYS)
                    self.assertIn(lab["status"], S.LAB_STATUSES)
                    self.assertEqual(lab["value"] is None, lab["status"] == S.MISSING)
                    self.assertEqual(lab["unit"] is None, lab["status"] in {S.MISSING, S.UNIT_UNCLEAR})
                    if lab["reference"] is not None:
                        self.assertEqual(set(lab["reference"]), REF_KEYS)
                        self.assertGreater(lab["reference"]["n"], 0)
                for row in rec["timeline"]:
                    self.assertEqual(set(row), TIMELINE_KEYS)
                self.assertEqual(set(rec["provenance"]), PROVENANCE_KEYS)
                self.assertEqual(set(rec["provenance"]["biological"]), {b["test"] for b in rec["biological"]})
                for src in [rec["provenance"]["patient"], rec["provenance"]["reproductive"],
                            *rec["provenance"]["biological"].values()]:
                    if src is not None:
                        self.assertEqual(set(src), SOURCE_KEYS)

    def test_cdc_labs_by_domain(self):
        for _, row in CDC.iterrows():
            rec = RECORDS[row.record_id]
            self.assertEqual([b["test"] for b in rec["biological"]], CDC_TESTS[row.domain], row.record_id)

    def test_timeline_only_for_development_synthetic(self):
        timeline = csv("synthetic_timeline_development.csv")
        for _, p in PATIENTS.iterrows():
            rec = RECORDS[p.case_id]
            self.assertEqual(len(rec["timeline"]), int((timeline.case_id == p.case_id).sum()), p.case_id)

    def test_reference_ranges_match_wide_file(self):
        """References come from the reference file; check they agree with ref_* columns of the patients file."""
        cols = {"TSH": "tsh", "Free T4": "free_t4", "TPO antibodies": "tpo", "Tg antibodies": "tg_ab",
                "Ferritin": "ferritin"}
        for _, p in PATIENTS.iterrows():
            for lab in RECORDS[p.case_id]["biological"]:
                prefix = cols[lab["test"]]
                wide = [p[f"ref_{prefix}_{k}"] for k in ("p2.5", "median", "p97.5")]
                ref = lab["reference"]
                with self.subTest(p.case_id, test=lab["test"]):
                    if ref is None:
                        self.assertTrue(all(pd.isna(w) for w in wide))
                    else:
                        self.assertEqual([ref["p2.5"], ref["median"], ref["p97.5"]], [float(w) for w in wide])


class TestNoLeaks(unittest.TestCase):
    def test_no_answer_key_text_in_records_or_bundles(self):
        for name, docs in {"records": RECORDS, "condition_A": BUNDLE_A, "condition_BCD": BUNDLE_BCD}.items():
            for rid, doc in docs.items():
                text = json.dumps(doc)
                with self.subTest(name, record=rid):
                    self.assertIsNone(BANNED.search(text), BANNED.search(text))

    def test_answer_key_columns_not_in_records(self):
        moved = [c for c in pd.read_csv(DATA_LAYER / "answer_key" / "synthetic_answer_key.csv").columns
                 if c not in {"record_id", "split", "expected_considerations", "expected_urgent_flags"}]
        for rid, rec in RECORDS.items():
            text = json.dumps(rec)
            for col in moved:
                self.assertNotIn(f'"{col}"', text, rid)

    def test_condition_a_has_no_labs(self):
        self.assertEqual(len(BUNDLE_A), 18)
        for rid, doc in BUNDLE_A.items():
            with self.subTest(rid):
                self.assertEqual(set(doc), {"record_id", "record_type", "split", "patient", "patient_reported",
                                            "concepts"})
                self.assertIsNone(LAB_WORDS.search(json.dumps(doc)))

    def test_condition_bcd_is_full_record(self):
        # 18 synthetic cases and the 100 CDC records (so the engine can load CDC records for the gold-standard test)
        self.assertEqual(len(BUNDLE_BCD), 118)
        self.assertEqual(set(BUNDLE_BCD), set(RECORDS))
        for rid, doc in BUNDLE_BCD.items():
            self.assertEqual(doc, RECORDS[rid])

    def test_cdc_records_have_no_condition_a_bundle(self):
        self.assertFalse([rid for rid in BUNDLE_A if rid.startswith("CDC-")])

    def test_cdc_bundles_in_their_split_folder(self):
        for folder in ("development", "held_out"):
            on_disk = {p.stem for p in (DATA_LAYER / "bundles" / "condition_BCD" / folder).glob("CDC-*.json")}
            in_split = {rid for rid, r in RECORDS.items() if rid.startswith("CDC-") and split_folder_name(r["split"]) == folder}
            self.assertEqual(on_disk, in_split, folder)

    def test_synthetic_answer_key(self):
        key = pd.read_csv(DATA_LAYER / "answer_key" / "synthetic_answer_key.csv", dtype=str, keep_default_na=False)
        self.assertEqual(len(key), 18)
        for col in ["scenario_intent", "urgent_case_by_design", "data_type", "patient_age_source",
                    "thyroid_donor", "thyroid_rule", "ferritin_donor", "ferritin_rule", "cycle_donor",
                    "cycle_rule", "expected_considerations", "expected_urgent_flags"]:
            self.assertIn(col, key.columns)
        self.assertTrue((key.expected_considerations == "").all())
        self.assertTrue((key.expected_urgent_flags == "").all())
        self.assertEqual(sorted(key.loc[key.urgent_case_by_design == "Yes", "record_id"]),
                         ["EVAL-010", "EVAL-011", "EVAL-012", "EVAL-013"])


CONCEPTS = pd.read_csv(DATA_LAYER / "concepts" / "concepts.csv", dtype=str, keep_default_na=False)
CASE_CONCEPTS = pd.read_csv(DATA_LAYER / "concepts" / "case_concepts.csv", dtype=str, keep_default_na=False)
CONCEPT_TYPE = dict(zip(CONCEPTS.concept_id, CONCEPTS.type))
CONDITION_A_TYPES = {"hair_pattern", "duration", "symptom", "history", "life_stage", "care"}
CONCEPT_ONLY_COLUMNS = ["red_flag", "domain_draft", "needs_clinician_review", "evidence_ids", "match_terms",
                        "cases_using"]


def structured_expected(rec):
    """LAB_ per present lab and REPRO_ per present reproductive field, read from concepts.csv data_field."""
    by_field = dict(zip(CONCEPTS.data_field, CONCEPTS.concept_id))
    ids = [by_field[f"biological[test={b['test']}]"] for b in rec["biological"]
           if b["status"] == "present" and f"biological[test={b['test']}]" in by_field]
    ids += [by_field[f"reproductive.{f}"] for f, v in rec["reproductive"].items()
            if v["status"] == "present" and f"reproductive.{f}" in by_field]
    return ids


class TestConcepts(unittest.TestCase):
    def test_every_patient_reported_term_maps_via_match_terms(self):
        for rid, rec in RECORDS.items():
            if rec["record_type"] != "synthetic":
                continue
            pr = rec["patient_reported"]
            terms = [("patient.life_stage", rec["patient"]["life_stage"]),
                     ("patient_reported.hair_concern", pr["hair_concern"])]
            terms += [("patient_reported.symptoms", s) for s in pr["symptoms"]]
            terms += [("patient_reported.history", h) for h in pr["history"]]
            for field in ("prior_care", "referral_status"):  # may hold several items separated by ';'
                terms += [(f"patient_reported.{field}", t) for t in S.split_list(pr[field])]
            for field, term in terms:
                with self.subTest(rid, field=field, term=term):
                    hits = [c.concept_id for _, c in CONCEPTS.iterrows()
                            if term.lower() in [t.lower() for t in c.match_terms.split("|") if t]
                            and field.split(".")[1] in c.data_field]
                    self.assertTrue(hits, f"no concept matches {term!r}")
                    self.assertTrue(set(hits) & set(rec["concepts"]), f"{hits} not in record concepts")

    def test_every_concept_id_exists(self):
        known = set(CONCEPTS.concept_id)
        for name, docs in {"records": RECORDS, "condition_A": BUNDLE_A, "condition_BCD": BUNDLE_BCD}.items():
            for rid, doc in docs.items():
                with self.subTest(name, record=rid):
                    self.assertIsInstance(doc["concepts"], list)
                    self.assertTrue(all(isinstance(c, str) for c in doc["concepts"]))
                    self.assertEqual(len(doc["concepts"]), len(set(doc["concepts"])))
                    self.assertLessEqual(set(doc["concepts"]), known)

    def test_condition_a_has_no_lab_or_repro_concepts(self):
        for rid, doc in BUNDLE_A.items():
            with self.subTest(rid):
                self.assertFalse([c for c in doc["concepts"] if c.startswith(("LAB_", "REPRO_"))])
                self.assertTrue(all(CONCEPT_TYPE[c] in CONDITION_A_TYPES for c in doc["concepts"]))
                full = RECORDS[rid]["concepts"]
                self.assertEqual(doc["concepts"], [c for c in full if CONCEPT_TYPE[c] in CONDITION_A_TYPES])

    def test_synthetic_concepts_are_case_concepts_plus_repro(self):
        for rid, rec in RECORDS.items():
            if rec["record_type"] != "synthetic":
                continue
            listed = list(CASE_CONCEPTS.loc[CASE_CONCEPTS.case_id == rid, "concept_id"])
            hair_at = next(i for i, c in enumerate(listed) if c.startswith("HAIR_"))
            with_duration = listed[:hair_at + 1] + [S.duration_concept(rec["patient_reported"]["duration"])] \
                + listed[hair_at + 1:]
            repro = [c for c in structured_expected(rec) if c.startswith("REPRO_")]
            with self.subTest(rid):
                self.assertEqual(rec["concepts"], with_duration + repro)
                # LAB_ concepts listed in case_concepts.csv agree with the record's labs (blank labs have none)
                labs_with_value = [c for c in structured_expected(rec) if c.startswith("LAB_")]
                unit_unclear = {f"LAB_{b['test']}" for b in rec["biological"] if b["status"] == "unit_unclear"}
                self.assertEqual(len([c for c in listed if c.startswith("LAB_")]),
                                 len(labs_with_value) + len(unit_unclear))

    def test_cdc_concepts_from_present_values(self):
        for rid, rec in RECORDS.items():
            if rec["record_type"] == "cdc":
                with self.subTest(rid):
                    self.assertEqual(rec["concepts"], structured_expected(rec))

    def test_no_concept_attributes_copied(self):
        for name, docs in {"records": RECORDS, "condition_A": BUNDLE_A, "condition_BCD": BUNDLE_BCD}.items():
            for rid, doc in docs.items():
                text = json.dumps(doc)
                for word in CONCEPT_ONLY_COLUMNS:
                    self.assertNotIn(word, text, f"{name}/{rid}")


class TestCdcValues(unittest.TestCase):
    def test_lab_values_equal_input(self):
        for _, row in CDC.iterrows():
            labs = {b["test"]: b for b in RECORDS[row.record_id]["biological"]}
            for test in CDC_TESTS[row.domain]:
                raw = row[S.analyte(test).variable]
                with self.subTest(row.record_id, test=test):
                    if pd.isna(raw):
                        self.assertIsNone(labs[test]["value"])
                        self.assertEqual(labs[test]["status"], S.MISSING)
                    else:
                        self.assertEqual(labs[test]["value"], float(raw))
                        self.assertEqual(labs[test]["status"], S.PRESENT)

    def test_reproductive_values_equal_input(self):
        for _, row in CDC.iterrows():
            repro = RECORDS[row.record_id]["reproductive"]
            na = set(S.split_list(row.not_applicable_skipped))
            missing = set(S.split_list(row.missing_values))
            for _, fm in S.field_map().iterrows():
                got = repro[fm.to_value]
                with self.subTest(row.record_id, field=fm.to_value):
                    if row.domain != "Reproductive history":
                        self.assertEqual(got["status"], S.NOT_COLLECTED)
                    elif fm.variable in na:
                        self.assertEqual(got["status"], S.NOT_APPLICABLE)  # skipped, never "missing"
                    elif fm.variable in missing:
                        self.assertEqual(got["status"], S.MISSING)
                    else:
                        self.assertEqual(got["code"], int(float(row[fm.variable])))
                        label = row[f"{fm.variable}_label"]
                        if fm.variable == "RHQ060":
                            self.assertEqual(got["value"], int(float(label)))
                        else:
                            self.assertEqual(got["value"], label)

    def test_gold_standard_rows(self):
        self.assertEqual(len(GOLD), int(CDC.n_expected_values.astype(int).sum()))
        self.assertEqual(list(GOLD.columns[:3]), ["record_id", "split", "domain"])
        for col in ["field", "expected_value", "expected_unit", "expected_status"]:
            self.assertIn(col, GOLD.columns)
        n_na = sum(len(S.split_list(x)) for x in CDC.not_applicable_skipped)
        n_missing = sum(len(S.split_list(x)) for x in CDC.missing_values)
        self.assertEqual(int((GOLD.expected_status == "not_applicable").sum()), n_na)
        self.assertEqual(int((GOLD.expected_status == "missing").sum()), n_missing)


class TestStandardization(unittest.TestCase):
    def test_known_conversions(self):
        self.assertEqual(round(S.convert("Free T4", 7.74, "pmol/L"), 2), 0.60)
        self.assertEqual(S.convert("TSH", 2.5, "uIU/mL"), 2.5)
        self.assertEqual(S.convert("TSH", 2.5, "µIU/mL"), 2.5)
        self.assertEqual(S.convert("Ferritin", 14.5, "ug/L"), 14.5)
        self.assertEqual(S.convert("Ferritin", 14.5, "µg/L"), 14.5)
        self.assertEqual(S.standard_unit("TSH"), "mIU/L")

    def test_unclear_unit_is_kept_not_converted(self):
        out = S.standardize_lab("Free T4", "0.61", "unclear (ng/dL or pmol/L)")
        self.assertEqual(out, {"value": 0.61, "unit": None, "unit_reported": "unclear (ng/dL or pmol/L)",
                               "status": S.UNIT_UNCLEAR})
        san5 = {b["test"]: b for b in RECORDS["SAN-005"]["biological"]}
        self.assertEqual(san5["Free T4"]["status"], S.UNIT_UNCLEAR)
        eval9 = {b["test"]: b for b in RECORDS["EVAL-009"]["biological"]}
        self.assertEqual(eval9["Ferritin"]["status"], S.UNIT_UNCLEAR)
        self.assertEqual(eval9["Ferritin"]["value"], 21.8)

    def test_unknown_unit_refuses_to_guess(self):
        with self.assertRaises(ValueError):
            S.convert("Ferritin", 10, "pmol/L")
        with self.assertRaises(ValueError):
            S.standardize_lab("TSH", "1.0", None)

    def test_codebook_factors_match_real_cdc_values(self):
        thyroid = CDC[CDC.LBXT4F.notna()]
        for _, r in thyroid.iterrows():
            self.assertAlmostEqual(S.convert("Free T4", float(r.LBDT4FSI), "pmol/L"), float(r.LBXT4F), delta=0.01)
        iron = CDC[CDC.LBXFER.notna()]
        for _, r in iron.iterrows():
            self.assertEqual(S.convert("Ferritin", float(r.LBDFERSI), "ug/L"), float(r.LBXFER))

    def test_every_rule_quotes_its_codebook(self):
        texts = {}
        for path in INPUTS.glob("*.html"):
            t = re.sub(r"<script.*?</script>|<style.*?</style>", "", path.read_text(), flags=re.S)
            texts[path.name] = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t)))
        rules = S.load_rules()
        for _, rule in rules[rules.codebook_evidence != ""].iterrows():
            with self.subTest(rule.rule_type, variable=rule.variable or rule.analyte, value=rule.from_value):
                self.assertIn(rule.codebook_evidence, texts[rule.codebook_file])

    def test_decode(self):
        self.assertEqual(S.decode("RHQ031", "1.0"), "Yes")
        self.assertEqual(S.decode("RHQ540", 9), "Don't know")
        self.assertEqual(S.decode("RHD043", 7), "Menopause/Change of life")
        self.assertEqual(S.decode("RHD043", 2), "Breast feeding")
        self.assertEqual(S.decode("RHQ060", "52.0"), 52)
        self.assertEqual(S.decode("RHQ060", 999), "Don't know")
        self.assertIsNone(S.decode("RHD280", math.nan))
        with self.assertRaises(ValueError):
            S.decode("RHD280", 5)

    def test_symptom_lists(self):
        self.assertEqual(RECORDS["SAN-001"]["patient_reported"]["symptoms"], ["Fatigue", "heavy periods"])

    def test_loinc_codes_are_null_until_verified(self):
        for test in S.analytes().analyte:
            self.assertIsNone(S.loinc(test))


class TestScorer(unittest.TestCase):
    def test_answer_key_needs_scoring_setting(self):
        gold_path = DATA_LAYER / "answer_key" / "cdc_gold_standard.csv"
        for env in ({}, {"ENGINE_HELD_OUT": "1"}, {"EVAL_MODE": "1"}, {"SCORING_ANSWER_KEY": "0"}):
            with self.assertRaises(score_cdc.AnswerKeyLocked, msg=str(env)):
                score_cdc.load_gold(gold_path, env)
        self.assertEqual(len(score_cdc.load_gold(gold_path, {"SCORING_ANSWER_KEY": "1"})), len(GOLD))

    def test_cli_refuses_without_the_setting(self):
        import os
        import subprocess
        import tempfile
        with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False) as f:
            self.engine_copy().to_csv(f, index=False)
        env = {k: v for k, v in os.environ.items() if k != "SCORING_ANSWER_KEY"}
        cmd = [sys.executable, str(DATA_LAYER / "score_cdc.py"), f.name, "--split", "Development"]
        locked = subprocess.run(cmd, env=env, capture_output=True, text=True)
        self.assertNotEqual(locked.returncode, 0)
        self.assertIn("SCORING_ANSWER_KEY=1", locked.stderr)
        ok = subprocess.run(cmd, env={**env, "SCORING_ANSWER_KEY": "1"}, capture_output=True, text=True)
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertIn("Overall: 100.00%", ok.stdout)
        os.unlink(f.name)

    def engine_copy(self):
        return GOLD[["record_id", "field", "expected_value", "expected_unit", "expected_status"]].copy()

    def test_gold_scores_100(self):
        result = score_cdc.score(GOLD, self.engine_copy())
        self.assertEqual(result["overall"]["pct"], 100.0)
        for s in result["by_domain"].values():
            self.assertEqual(s["pct"], 100.0)

    def test_ten_errors(self):
        eng = self.engine_copy()
        present_lab = eng.index[(eng.expected_status == "present") & (eng.expected_unit != "")]
        present_repro = eng.index[(eng.expected_status == "present") & (eng.expected_unit == "")]
        missing = eng.index[eng.expected_status == "missing"]
        na = eng.index[eng.expected_status == "not_applicable"]
        eng.loc[present_lab[0], "expected_value"] = "999"                 # wrong number
        eng.loc[present_lab[1], "expected_value"] = str(float(eng.loc[present_lab[1], "expected_value"]) + 0.1)
        eng.loc[present_lab[2], "expected_unit"] = "pmol/L"               # wrong unit
        eng.loc[present_lab[3], "expected_unit"] = ""                     # unit dropped
        eng.loc[present_lab[4], "expected_status"] = "unit_unclear"       # wrong status
        eng.loc[missing[0], "expected_status"] = "not_applicable"         # missing vs skipped
        eng.loc[na[0], "expected_status"] = "missing"                     # skipped vs missing
        eng.loc[present_repro[0], "expected_value"] = "Maybe"             # wrong decoded word
        eng = eng.drop(index=[present_lab[5], present_repro[1]])          # two rows left out
        result = score_cdc.score(GOLD, eng)
        self.assertEqual(result["overall"]["correct"], len(GOLD) - 10)
        self.assertAlmostEqual(result["overall"]["pct"], 100 * 460 / 470, places=6)  # 97.87%
        self.assertEqual(len(result["wrong"]), 10)
        reasons = sorted(result["misses"].reason)
        self.assertEqual(reasons, sorted([
            "number differs", "number differs", "unit differs", "unit blank on one side", "status differs",
            "status differs", "status differs", "value text differs", "no engine row", "no engine row"]))

    def test_miss_reasons(self):
        row = {"_merge": "both", "expected_status": "present", "expected_status_engine": "present",
               "expected_unit": "", "expected_unit_engine": ""}
        def reason(exp, got):
            return score_cdc.miss_reason({**row, "expected_value": exp, "expected_value_engine": got})
        self.assertEqual(reason("Yes", "yes"), "text case differs")
        self.assertEqual(reason("Yes", ""), "value blank on one side")
        self.assertEqual(reason("1.23", "1.22"), "rounding")
        self.assertEqual(reason("1.23", "2"), "number differs")

    def test_rounding_to_reported_decimals(self):
        self.assertTrue(score_cdc.value_matches("0.84", "0.8372"))
        self.assertTrue(score_cdc.value_matches("102.0", "102"))
        self.assertFalse(score_cdc.value_matches("0.84", "0.83"))
        self.assertFalse(score_cdc.value_matches("0.84", ""))
        self.assertTrue(score_cdc.value_matches("", ""))
        self.assertTrue(score_cdc.value_matches("Yes", "Yes"))
        self.assertFalse(score_cdc.value_matches("Yes", "yes"))


if __name__ == "__main__":
    unittest.main()
