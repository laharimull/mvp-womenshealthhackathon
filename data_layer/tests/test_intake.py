"""Tests for the intake questionnaire, the answers converter and data_completeness. Run after building:

    python data_layer/build.py
    python data_layer/intake/build_questionnaire.py
    python -m unittest discover -s data_layer/tests -v
"""
import html
import json
import re
import sys
import unittest
from pathlib import Path

import pandas as pd

DATA_LAYER = Path(__file__).resolve().parents[1]
INTAKE = DATA_LAYER / "intake"
sys.path.insert(0, str(DATA_LAYER))
sys.path.insert(0, str(INTAKE))
import answers_to_record as A  # noqa: E402
import build_questionnaire  # noqa: E402
import standardize as S  # noqa: E402

QUESTIONNAIRE = json.loads((INTAKE / "questionnaire.json").read_text())
QUESTIONS = QUESTIONNAIRE["questions"]
BY_QID = {q["question_id"]: q for q in QUESTIONS}
CONCEPTS = pd.read_csv(DATA_LAYER / "concepts" / "concepts.csv", dtype=str, keep_default_na=False)
KNOWN = set(CONCEPTS.concept_id)
EXAMPLE = json.loads((INTAKE / "examples" / "SAN-005_answers.json").read_text())


def load_dir(folder: Path) -> dict:
    return {p.stem: json.loads(p.read_text()) for p in sorted(folder.rglob("*.json"))}


RECORDS = load_dir(DATA_LAYER / "records")
BUNDLE_A = load_dir(DATA_LAYER / "bundles" / "condition_A")
BUNDLE_BCD = load_dir(DATA_LAYER / "bundles" / "condition_BCD")
COMPLETENESS_STATUSES = {"present", "missing", "unit_unclear", "not_applicable", "not_collected"}
DOMAINS = ["iron", "thyroid", "autoimmune_thyroid", "reproductive"]
ALLOWED_MAPS_TO = {"patient.age", "patient.life_stage", "concepts"} | {
    f"patient_reported.{f}" for f in ("hair_concern", "duration", "symptoms", "history", "prior_care",
                                      "referral_status")} | {
    f"reproductive.{f}" for f in ("period_past_12mo", "reason_no_regular_period", "age_at_last_period",
                                  "ever_used_female_hormones", "hysterectomy")}


def convert(answers: dict) -> dict:
    return A.convert({"record_id": "TEST", "answers": answers})


class TestQuestionnaire(unittest.TestCase):
    def test_file_is_up_to_date_with_generator(self):
        self.assertEqual(QUESTIONNAIRE, json.loads(json.dumps(build_questionnaire.build())))

    def test_question_fields(self):
        sections = {s["section"] for s in QUESTIONNAIRE["sections"]}
        self.assertEqual(sections, {"about", "hair", "symptoms", "cycle", "history", "care", "red_flags"})
        self.assertEqual(len(BY_QID), len(QUESTIONS), "question_ids must be unique")
        for q in QUESTIONS:
            with self.subTest(q["question_id"]):
                for key in ("question_id", "section", "text", "answer_type", "options", "maps_to"):
                    self.assertIn(key, q)
                self.assertIn(q["section"], sections)
                self.assertIn(q["answer_type"], {"single_choice", "multi_choice", "yes_no", "number", "free_text"})
                self.assertIn(q["maps_to"], ALLOWED_MAPS_TO)
                if q["answer_type"] in ("single_choice", "multi_choice", "yes_no"):
                    self.assertTrue(q["options"])
                for o in q["options"]:
                    self.assertEqual({"label", "concept_id", "record_text"}, set(o) - {"maps_to"})
                    self.assertIn(o.get("maps_to", q["maps_to"]), ALLOWED_MAPS_TO)
                labels = [o["label"] for o in q["options"]]
                self.assertEqual(len(labels), len(set(labels)))

    def test_every_option_concept_exists(self):
        for q in QUESTIONS:
            ids = [o["concept_id"] for o in q["options"]] + ([q["concept_id"]] if "concept_id" in q else [])
            for cid in ids:
                with self.subTest(q["question_id"], concept=cid):
                    self.assertIn(cid, KNOWN)

    def test_hair_and_duration_options(self):
        self.assertEqual([o["concept_id"] for o in BY_QID["hair_pattern"]["options"]],
                         ["HAIR_DIFFUSE_SHED", "HAIR_SUDDEN_SHED", "HAIR_DIFFUSE_THIN", "HAIR_CROWN_THIN",
                          "HAIR_PATCHY", "HAIR_RECEDING_TEMPLES"])
        self.assertEqual([o["concept_id"] for o in BY_QID["hair_duration"]["options"]],
                         ["DUR_UNDER_3MO", "DUR_3_TO_6MO", "DUR_6_TO_12MO", "DUR_OVER_12MO"])

    def test_symptom_checklist_has_every_symptom_concept(self):
        listed = [o["concept_id"] for o in BY_QID["symptoms"]["options"]]
        self.assertEqual(sorted(listed), sorted(CONCEPTS.loc[CONCEPTS.type == "symptom", "concept_id"]))
        self.assertEqual(BY_QID["symptoms_other"]["answer_type"], "free_text")

    def test_cycle_questions_use_codebook_wording(self):
        s = (DATA_LAYER.parent / "inputs" / "RHQ_J.html").read_text()
        s = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s)))
        for qid, var in [("period_past_12mo", "RHQ031"), ("reason_no_regular_period", "RHD043"),
                         ("age_at_last_period", "RHQ060"), ("ever_used_female_hormones", "RHQ540"),
                         ("hysterectomy", "RHD280")]:
            raw = s.split(f"{var} SAS Label:", 1)[1].split("English Text:", 1)[1]
            raw = re.split(r" (?:English Instructions:|Target:)", raw, maxsplit=1)[0].strip()
            want = re.sub(r"\{([^/}]*)/[^}]*\}", r"\1", raw)  # "you" form
            with self.subTest(qid):
                self.assertEqual(BY_QID[qid]["text"], want)
                self.assertEqual(BY_QID[qid]["section"], "cycle")
                self.assertEqual(BY_QID[qid]["source"], f"NHANES RHQ_J {var}")

    def test_every_red_flag_concept_has_a_question(self):
        section = next(s for s in QUESTIONNAIRE["sections"] if s["section"] == "red_flags")
        self.assertEqual(section["status"], "DRAFT: needs clinician confirmation")
        red_qs = [q for q in QUESTIONS if q["section"] == "red_flags"]
        asked = {q["options"][0]["concept_id"] for q in red_qs}
        flagged = set(CONCEPTS.loc[CONCEPTS.red_flag_candidate == "Yes", "concept_id"])
        self.assertEqual(asked, flagged)
        self.assertEqual(len(red_qs), len(flagged))
        for q in red_qs:
            self.assertEqual(q["answer_type"], "yes_no")
            self.assertTrue(q["text"].endswith("?"))

    def test_new_concepts_are_marked(self):
        added = CONCEPTS[CONCEPTS.note == "added for intake"]
        self.assertEqual(sorted(added.concept_id), sorted([
            "HAIR_PATCHY", "HAIR_RECEDING_TEMPLES", "HX_MEDICATION", "HX_SUPPLEMENTS", "HX_KNOWN_THYROID",
            "HX_KNOWN_ANEMIA", "CARE_SCALP_EXAM_DONE", "DUR_UNDER_3MO", "DUR_3_TO_6MO", "DUR_6_TO_12MO",
            "DUR_OVER_12MO"]))
        self.assertTrue((added.type != "").all() and (added.domain_draft != "").all())
        self.assertTrue((CONCEPTS.note.isin(["", "added for intake"])).all())


class TestConverter(unittest.TestCase):
    def test_san005_example_matches_record(self):
        got = A.convert(EXAMPLE)
        want = RECORDS["SAN-005"]
        self.assertEqual(got["patient_reported"], want["patient_reported"])
        self.assertEqual(got["concepts"], [c for c in want["concepts"] if not c.startswith("LAB_")])
        self.assertEqual(got["reproductive"], want["reproductive"])
        self.assertEqual(got["patient"], want["patient"])
        self.assertEqual(list(got), list(want))  # same record structure
        self.assertEqual(got["record_type"], "intake")
        self.assertEqual(got["biological"], [])

    def test_example_answers_cover_all_red_flags(self):
        red = [q["question_id"] for q in QUESTIONS if q["section"] == "red_flags"]
        self.assertEqual({k: v for k, v in EXAMPLE["answers"].items() if k in red}, {k: "No" for k in red})

    def test_skip_logic(self):
        r = convert({"period_past_12mo": "Yes"})
        self.assertEqual(r["reproductive"]["reason_no_regular_period"]["status"], "not_applicable")
        self.assertEqual(r["reproductive"]["hysterectomy"]["status"], "missing")
        r = convert({"period_past_12mo": "No", "reason_no_regular_period": "Menopause/Change of life",
                     "age_at_last_period": 51})
        self.assertEqual(r["reproductive"]["reason_no_regular_period"],
                         {"value": "Menopause/Change of life", "code": None, "status": "present"})
        self.assertEqual(r["reproductive"]["age_at_last_period"]["value"], 51)
        self.assertIn("REPRO_AGE_LAST_PERIOD", r["concepts"])
        with self.assertRaises(ValueError):
            convert({"period_past_12mo": "Yes", "reason_no_regular_period": "Other"})

    def test_rejects_bad_answers(self):
        with self.assertRaises(ValueError):
            convert({"not_a_question": "x"})
        with self.assertRaises(ValueError):
            convert({"hair_pattern": "Bald spot"})
        with self.assertRaises(ValueError):
            convert({"rf_sym_fainting": "Maybe"})
        with self.assertRaises(ValueError):
            convert({"hair_duration": "4 months"})

    def test_red_flag_yes_adds_concept_only(self):
        r = convert({"rf_sym_fainting": "Yes", "rf_sym_voice_deepening": "No"})
        self.assertEqual(r["concepts"], ["SYM_FAINTING"])
        self.assertEqual(r["patient_reported"]["symptoms"], [])

    def test_option_maps_to_override_and_lists(self):
        r = convert({"blood_tests": "No", "provider_visit": "Yes", "diet": ["Vegan"],
                     "symptoms_other": "brittle nails", "symptoms": ["Fainting"]})
        self.assertEqual(r["patient_reported"]["history"], ["Vegan diet", "No labs done"])
        self.assertEqual(r["patient_reported"]["prior_care"], "Provider visit completed")
        self.assertEqual(r["patient_reported"]["symptoms"], ["Fainting", "brittle nails"])
        self.assertEqual(r["concepts"], ["SYM_FAINTING", "DIET_PLANT_BASED", "HX_NO_LABS", "CARE_VISIT_DONE"])

    def test_duration_buckets(self):
        cases = {"6 weeks": "DUR_UNDER_3MO", "2 months": "DUR_UNDER_3MO", "3 months": "DUR_3_TO_6MO",
                 "5 months": "DUR_3_TO_6MO", "6 months": "DUR_6_TO_12MO", "12 months": "DUR_6_TO_12MO",
                 "1 year": "DUR_6_TO_12MO", "18 months": "DUR_OVER_12MO", "2 years": "DUR_OVER_12MO"}
        for text, cid in cases.items():
            self.assertEqual(S.duration_concept(text), cid, text)
        with self.assertRaises(ValueError):
            S.duration_concept("a while")
        r = convert({"hair_duration": {"value": 1, "unit": "years"}})
        self.assertEqual(r["patient_reported"]["duration"], "1 year")
        self.assertEqual(r["concepts"], ["DUR_6_TO_12MO"])

    def test_every_synthetic_record_has_one_duration_concept(self):
        for rid, rec in RECORDS.items():
            if rec["record_type"] == "synthetic":
                durs = [c for c in rec["concepts"] if c.startswith("DUR_")]
                self.assertEqual(durs, [S.duration_concept(rec["patient_reported"]["duration"])], rid)
                self.assertIn(durs[0], BUNDLE_A[rid]["concepts"])


class TestDataCompleteness(unittest.TestCase):
    def all_completeness(self):
        docs = list(RECORDS.items()) + list(BUNDLE_BCD.items()) + [("intake-example", A.convert(EXAMPLE))]
        return [(rid, d["data_completeness"]) for rid, d in docs]

    def test_in_every_record_and_bcd_bundle_not_condition_a(self):
        for rid, rec in RECORDS.items():
            self.assertIn("data_completeness", rec, rid)
        for rid, doc in BUNDLE_BCD.items():
            self.assertEqual(doc["data_completeness"], RECORDS[rid]["data_completeness"], rid)
        for rid, doc in BUNDLE_A.items():
            self.assertNotIn("data_completeness", doc, rid)
            self.assertNotIn("completeness", json.dumps(doc), rid)

    def test_no_line_contains_a_number(self):
        for rid, dc in self.all_completeness():
            for domain, items in dc.items():
                for item in items:
                    if item["line"] is not None:
                        self.assertIsNone(re.search(r"\d", item["line"]), f"{rid}/{domain}: {item['line']}")

    def test_statuses_follow_the_record(self):
        for rid, rec in RECORDS.items():
            dc = rec["data_completeness"]
            labs = {b["test"]: b["status"] for b in rec["biological"]}
            with self.subTest(rid):
                self.assertEqual(list(dc), DOMAINS)
                for domain, items in dc.items():
                    for item in items:
                        self.assertIn(item["status"], COMPLETENESS_STATUSES)
                        if domain == "reproductive":
                            self.assertEqual(item["status"], rec["reproductive"][item["item"]]["status"])
                        else:
                            self.assertEqual(item["status"], labs.get(item["item"], "not_collected"))
                        self.assertEqual(item["line"] is not None, item["status"] in ("missing", "unit_unclear"))
                # every lab in the record appears exactly once
                listed = [i["item"] for d in DOMAINS[:3] for i in dc[d]]
                self.assertLessEqual(set(labs), set(listed))
                self.assertEqual(len(listed), len(set(listed)))

    def test_cdc_other_domains_not_collected(self):
        cdc = pd.read_csv(DATA_LAYER.parent / "inputs" / "cdc_test_records_100.csv", dtype=str)
        own = {"Iron status": {"iron"}, "Thyroid (hormone + autoimmune)": {"thyroid", "autoimmune_thyroid"},
               "Reproductive history": {"reproductive"}}
        for _, row in cdc.iterrows():
            dc = RECORDS[row.record_id]["data_completeness"]
            for domain in set(DOMAINS) - own[row.domain]:
                self.assertTrue(all(i["status"] == "not_collected" for i in dc[domain]), (row.record_id, domain))

    def test_known_lines(self):
        san5 = RECORDS["SAN-005"]["data_completeness"]
        self.assertEqual([i["line"] for i in san5["thyroid"]],
                         [None, "Free thyroxine unit unclear; confirm with the lab report"])
        eval7 = RECORDS["EVAL-007"]["data_completeness"]
        self.assertEqual(eval7["iron"], [{"item": "Ferritin", "status": "missing",
                                          "line": "No ferritin result on file"}])
        intake = A.convert(EXAMPLE)["data_completeness"]
        self.assertTrue(all(i["status"] == "not_collected" for d in DOMAINS[:3] for i in intake[d]))


if __name__ == "__main__":
    unittest.main()
