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
        self.assertEqual(sections, {"about", "hair", "symptoms", "cycle", "history", "care", "labs", "red_flags"})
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
        self.assertTrue(BY_QID["symptoms"]["allow_other"])  # replaces the old symptoms_other question
        self.assertNotIn("symptoms_other", BY_QID)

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
        self.assertEqual(section["status"], "DRAFT: not reviewed by a clinician")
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
        intake_only = {"symptom_details", "follow_ups"}
        self.assertEqual({k: v for k, v in got["patient_reported"].items() if k not in intake_only},
                         want["patient_reported"])
        self.assertEqual(got["patient_reported"]["symptom_details"], [])
        self.assertEqual(got["patient_reported"]["follow_ups"], [])
        # Intake adds LAB_ concepts by the CDC rule (status present only), so the unit_unclear
        # Free T4 has no concept; the synthetic case lists one from case_concepts.csv.
        self.assertEqual(got["concepts"], [c for c in want["concepts"] if c != "LAB_FREE_T4"])
        self.assertEqual(got["reproductive"], want["reproductive"])
        self.assertEqual(got["patient"], want["patient"])
        self.assertEqual(list(got), list(want))  # same record structure
        self.assertEqual(got["record_type"], "intake")
        key = lambda b: (b["test"], b["value"], b["unit"], b["status"], b["loinc"], b["reference"])  # noqa: E731
        self.assertEqual([key(b) for b in got["biological"]], [key(b) for b in want["biological"]])
        self.assertEqual(got["data_completeness"], want["data_completeness"])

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

    def test_questions_adapt_to_her_periods(self):
        # "I have periods": no "period in the past 12 months?" (recorded as Yes), no menopause follow-ups,
        # no post-menopausal bleeding question.
        r = convert({"age": 28, "life_stage": "I have periods"})
        self.assertEqual(r["reproductive"]["period_past_12mo"]["value"], "Yes")
        self.assertEqual(r["reproductive"]["period_past_12mo"]["status"], "present")
        self.assertEqual(r["reproductive"]["age_at_last_period"]["status"], "not_applicable")
        self.assertEqual(r["reproductive"]["reason_no_regular_period"]["status"], "not_applicable")
        for skipped in ({"period_past_12mo": "No"}, {"rf_sym_postmeno_bleeding": "No"}):
            with self.assertRaises(ValueError):
                convert({"life_stage": "I have periods", **skipped})
        # A hysterectomy is asked once: the life-stage answer settles it.
        r = convert({"life_stage": "I have had a hysterectomy"})
        self.assertEqual(r["reproductive"]["hysterectomy"]["value"], "Yes")
        with self.assertRaises(ValueError):
            convert({"life_stage": "I have had a hysterectomy", "hysterectomy": "No"})
        self.assertNotIn("hysterectomy_history", BY_QID)
        self.assertNotIn("hormone_therapy", BY_QID)

    def test_menopause_questions_stay_for_periods_stopped_at_any_age(self):
        # Never by age alone: periods that stopped before 40 are a safety flag (S-EARLY-MENO-01).
        r = convert({"age": 34, "life_stage": "My periods have stopped (menopause)", "period_past_12mo": "No",
                     "reason_no_regular_period": "Menopause/Change of life", "age_at_last_period": 33,
                     "rf_sym_postmeno_bleeding": "No"})
        self.assertEqual(r["reproductive"]["age_at_last_period"]["value"], 33)
        self.assertEqual(r["reproductive"]["period_past_12mo"]["value"], "No")
        # Nothing chosen yet: every question is still there.
        self.assertTrue(all(A._shown(q, A.effective_answers({})) or q["show_if"].get("equals") for q in QUESTIONS))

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
        r = A.convert({"record_id": "TEST", "other": {"symptoms": "brittle nails"},
                       "answers": {"blood_tests": "No", "provider_visit": "Yes", "diet": ["Vegan"],
                                   "symptoms": ["Fainting", "Other"]}})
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


FOLLOW_UPS = QUESTIONNAIRE["follow_ups"]
RULES = pd.read_csv(DATA_LAYER / "standardization_rules.csv", dtype=str, keep_default_na=False)
SYNONYMS = pd.read_csv(DATA_LAYER / "concepts" / "synonyms.csv", dtype=str, keep_default_na=False)


def doc(answers=None, **extra) -> dict:
    return {"record_id": "TEST", "answers": answers or {}, **extra}


class TestQuestionnaireV2(unittest.TestCase):
    def test_every_follow_up_trigger_is_a_real_option(self):
        self.assertTrue(FOLLOW_UPS)
        for f in FOLLOW_UPS:
            with self.subTest(f["follow_up_id"]):
                q = BY_QID[f["trigger"]["question_id"]]
                labels = {o["label"] for o in q["options"]}
                self.assertTrue(f["trigger"]["any_of"])
                self.assertLessEqual(set(f["trigger"]["any_of"]), labels)
                self.assertEqual(f["section"], q["section"])
                self.assertIn(f["answer_type"], {"yes_no", "number", "free_text"})
                self.assertTrue(f["text"].endswith("?"))
                self.assertIsNone(re.search(r"\d", f["text"]))
        self.assertEqual(len({f["follow_up_id"] for f in FOLLOW_UPS}), len(FOLLOW_UPS))

    def test_at_most_two_follow_ups_per_section_and_none_for_red_flags(self):
        counts = pd.Series([f["section"] for f in FOLLOW_UPS]).value_counts()
        self.assertLessEqual(counts.max(), 2)
        self.assertNotIn("red_flags", counts)

    def test_other_option_everywhere_except_cycle(self):
        for q in QUESTIONS:
            choice = q["answer_type"] in ("single_choice", "multi_choice")
            self.assertEqual(q.get("allow_other", False), choice and q["section"] != "cycle", q["question_id"])
            self.assertNotIn("Other", [o["label"] for o in q["options"]] if q["section"] != "cycle" else [])

    def test_multi_select_where_several_can_be_true(self):
        for qid in ("hair_pattern", "symptoms", "diet", "family_history", "lab_results"):
            self.assertEqual(BY_QID[qid]["answer_type"], "multi_choice", qid)
        self.assertEqual(BY_QID["symptoms"]["severity"], ["Mild", "Moderate", "Severe"])
        self.assertEqual(BY_QID["symptoms"]["rank_top"], 3)

    def test_required_flags(self):
        for q in QUESTIONS:
            self.assertEqual(q["required"], "(optional)" not in q["text"], q["question_id"])
        self.assertFalse(BY_QID["hair_own_words"]["required"])

    def test_lab_units_come_from_standardization_rules(self):
        self.assertEqual([lab["test"] for lab in QUESTIONNAIRE["labs"]],
                         ["TSH", "Free T4", "TPO antibodies", "Tg antibodies", "Ferritin"])
        for lab in QUESTIONNAIRE["labs"]:
            rules = RULES[(RULES.rule_type == "unit_conversion") & (RULES.analyte == lab["test"])]
            self.assertEqual(lab["units"], list(rules.from_value) + ["Not sure"], lab["test"])
            self.assertIn(lab["concept_id"], KNOWN)
        labs = next(s for s in QUESTIONNAIRE["sections"] if s["section"] == "labs")
        self.assertEqual(labs["note"], "This demo stores files on your device only. "
                                       "Don't upload real medical records during the demo.")

    def test_synonyms(self):
        self.assertEqual(list(SYNONYMS.columns), ["term", "concept_id", "note"])
        self.assertLessEqual(set(SYNONYMS.concept_id), KNOWN)
        self.assertFalse(SYNONYMS.term.str.lower().duplicated().any())
        for want in [("always cold", "SYM_COLD_INTOL"), ("passed out", "SYM_FAINTING"), ("exhausted", "SYM_FATIGUE")]:
            self.assertIn(want, set(zip(SYNONYMS.term, SYNONYMS.concept_id)))


class TestConverterV2(unittest.TestCase):
    def test_lab_not_sure_becomes_unit_unclear(self):
        r = A.convert(doc({"age": 40}, labs={"Ferritin": {"value": 12, "unit": "Not sure", "date": "2026-10-01"}}))
        ferritin = next(b for b in r["biological"] if b["test"] == "Ferritin")
        self.assertEqual((ferritin["status"], ferritin["value"], ferritin["unit"]), ("unit_unclear", 12, None))
        self.assertEqual(r["data_completeness"]["iron"][0],
                         {"item": "Ferritin", "status": "unit_unclear",
                          "line": "Ferritin unit unclear; confirm with the lab report"})
        self.assertNotIn("LAB_FERRITIN", r["concepts"])
        self.assertEqual(r["timeline"], [{"month": 0, "date": "2026-10-01", "category": "Lab",
                                          "measure": "Ferritin", "value": 12, "unit": None,
                                          "unit_reported": "unclear (not sure)", "status": "unit_unclear",
                                          "source": "entered by patient"}])

    def test_lab_known_unit_is_converted_and_others_missing(self):
        r = A.convert(doc({"age": 40}, labs={"Free T4": {"value": 12.9, "unit": "pmol/L", "date": None},
                                             "TSH": None}, lab_files=["report.pdf"]))
        by = {b["test"]: b for b in r["biological"]}
        self.assertEqual((by["Free T4"]["value"], by["Free T4"]["unit"], by["Free T4"]["status"]),
                         (1.0, "ng/dL", "present"))
        self.assertEqual(by["TSH"]["status"], "missing")
        self.assertEqual(r["concepts"], ["LAB_FREE_T4"])
        self.assertEqual(r["provenance"]["lab_files"], ["report.pdf"])
        self.assertEqual(A.convert(doc())["provenance"]["lab_files"], [])
        with self.assertRaises(ValueError):
            A.convert(doc(lab_files="report.pdf"))
        self.assertEqual(list(r["provenance"]["biological"]), ["Free T4"])

    def test_lab_history_becomes_a_dated_timeline(self):
        imported = {"source": "health_record"}
        r = A.convert(doc({"age": 40},
                          labs={"Ferritin": {"value": 19, "unit": "ng/mL", "date": "2026-11-10", **imported}},
                          lab_history=[{"test": "Ferritin", "value": 38, "unit": "ng/mL", "date": "2026-03-02", **imported},
                                       {"test": "Ferritin", "value": 19, "unit": "ng/mL", "date": "2026-11-10", **imported},
                                       {"test": "TSH", "value": 1.8, "unit": "mIU/L", "date": "2026-07-15", **imported}]))
        ferritin = [(t["month"], t["date"], t["value"]) for t in r["timeline"] if t["measure"] == "Ferritin"]
        # Months count from her earliest dated result; the latest result isn't repeated.
        self.assertEqual(ferritin, [(0, "2026-03-02", 38), (8, "2026-11-10", 19)])
        self.assertEqual([t["month"] for t in r["timeline"] if t["measure"] == "TSH"], [4])
        self.assertEqual({t["source"] for t in r["timeline"]}, {"imported from her health record (FHIR)"})
        self.assertIn("imported from her health record", r["provenance"]["biological"]["Ferritin"]["source"])
        self.assertIn("imported from her health record", r["provenance"]["timeline"]["source"])
        # An earlier result alone doesn't fill in the current lab: biological is her latest typed or imported value.
        self.assertEqual(next(b for b in r["biological"] if b["test"] == "TSH")["status"], "missing")

    def test_bad_lab_history_rejected(self):
        for history in ["Ferritin 38", [{"value": 38, "unit": "ng/mL", "date": "2026-03-02"}],
                       [{"test": "Ferritin", "value": 38, "unit": "ng/mL"}],
                       [{"test": "Vitamin D", "value": 30, "unit": "ng/mL", "date": "2026-03-02"}],
                       [{"test": "Ferritin", "value": 38, "unit": "ng/mL", "date": "2026-03-02", "source": "email"}]]:
            with self.assertRaises(ValueError, msg=history):
                A.convert(doc(lab_history=history))

    def test_bad_labs_rejected(self):
        for labs in [{"Vitamin D": {"value": 1, "unit": "ng/mL"}}, {"TSH": {"value": 1, "unit": "mg"}},
                     {"TSH": {"value": "high", "unit": "mIU/L"}}, {"TSH": {"value": 1, "unit": "mIU/L", "date": "May"}}]:
            with self.assertRaises(ValueError, msg=labs):
                A.convert(doc(labs=labs))

    def test_other_text_is_recorded_as_written_without_concept(self):
        r = A.convert(doc({"hair_pattern": ["Diffuse shedding", "Other"], "referral": "Other"},
                          other={"hair_pattern": "my parting looks wider", "referral": "Waiting to hear back"}))
        self.assertEqual(r["patient_reported"]["hair_concern"], "Diffuse shedding; my parting looks wider")
        self.assertEqual(r["patient_reported"]["referral_status"], "Waiting to hear back")
        self.assertEqual(r["concepts"], ["HAIR_DIFFUSE_SHED"])
        for bad in [doc({"referral": "Other"}), doc({"referral": "No"}, other={"referral": "x"}),
                    doc({"life_stage": "Other"}, other={"life_stage": "x"})]:
            with self.assertRaises(ValueError, msg=bad):
                A.convert(bad)

    def test_none_option(self):
        r = A.convert(doc({"diet": ["None of these"], "symptoms": ["No other symptoms reported"]}))
        self.assertEqual(r["patient_reported"]["history"], [])
        self.assertEqual(r["concepts"], ["SYM_NONE"])
        with self.assertRaises(ValueError):
            A.convert(doc({"diet": ["None of these", "Vegan"]}))

    def test_severity_and_rank(self):
        r = A.convert(doc({"symptoms": ["Fatigue", "Cold intolerance", "Dry skin", "Other"]},
                          other={"symptoms": "brittle nails"},
                          severity={"Fatigue": "Severe", "Other": "Mild"}, rank=["Other", "Fatigue"]))
        self.assertEqual(r["patient_reported"]["symptom_details"], [
            {"symptom": "Fatigue", "severity": "Severe", "rank": 2},
            {"symptom": "brittle nails", "severity": "Mild", "rank": 1}])
        for bad in [{"severity": {"Acne": "Mild"}}, {"severity": {"Fatigue": "Awful"}},
                    {"rank": ["Fatigue", "Dry skin", "Cold intolerance", "Other"]}, {"rank": ["Fatigue", "Fatigue"]}]:
            with self.assertRaises(ValueError, msg=bad):
                A.convert(doc({"symptoms": ["Fatigue", "Cold intolerance", "Dry skin", "Other"]},
                              other={"symptoms": "x"}, **bad))

    def test_follow_ups(self):
        r = A.convert(doc({"symptoms": ["Heavy periods"], "supplements": "Yes"},
                          follow_ups={"fu_period_days": 7, "fu_supplements_which": " iron "}))
        self.assertEqual(r["patient_reported"]["follow_ups"], [
            {"follow_up_id": "fu_period_days", "question": "About how many days does your period last?",
             "answer": 7, "unit": "days"},
            {"follow_up_id": "fu_supplements_which", "question": "Which vitamins or supplements do you take?",
             "answer": "iron", "unit": None}])
        with self.assertRaises(ValueError):
            A.convert(doc({"symptoms": ["Fatigue"]}, follow_ups={"fu_period_days": 7}))  # not triggered
        with self.assertRaises(ValueError):
            A.convert(doc({}, follow_ups={"fu_nope": "x"}))

    def test_unknown_doc_keys_rejected(self):
        with self.assertRaises(ValueError):
            A.convert(doc(transcript="hello"))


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
        no_labs = convert({})["data_completeness"]
        self.assertTrue(all(i["status"] == "missing" for d in DOMAINS[:3] for i in no_labs[d]))
        self.assertEqual(no_labs["iron"][0]["line"], "No ferritin result on file")


if __name__ == "__main__":
    unittest.main()


class TestConverterNeverReadsAnswerKey(unittest.TestCase):
    """The server runs answers_to_record.py for every intake: it must never open answer_key/ (or held-out data)."""

    def test_no_answer_key_or_held_out_file_is_opened(self):
        import subprocess
        probe = (
            "import sys, json\n"
            "opened = []\n"
            "sys.addaudithook(lambda e, a: opened.append(str(a[0])) if e == 'open' and a and isinstance(a[0], (str, bytes)) else None)\n"
            f"sys.argv = ['answers_to_record.py', {str(INTAKE / 'examples' / 'SAN-005_answers.json')!r}]\n"
            f"sys.path.insert(0, {str(DATA_LAYER / 'intake')!r})\n"
            "import io, contextlib\n"
            "buf = io.StringIO()\n"
            "with contextlib.redirect_stdout(buf):\n"
            "    import answers_to_record\n"
            "    answers_to_record.main()\n"
            "print(json.dumps(opened))\n"
        )
        out = subprocess.run([sys.executable, "-c", probe], capture_output=True, text=True)
        self.assertEqual(out.returncode, 0, out.stderr)
        opened = json.loads(out.stdout.strip().splitlines()[-1])
        self.assertTrue(any("questionnaire.json" in p for p in opened), "the hook saw the converter's reads")
        bad = [p for p in opened if "answer_key" in p or "held_out" in p]
        self.assertEqual(bad, [])
