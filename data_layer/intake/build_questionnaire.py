"""Generate data_layer/intake/questionnaire.json.

    python data_layer/intake/build_questionnaire.py

The question list lives here; option concept IDs are checked against concepts/concepts.csv, the
symptom checklist is generated from every symptom concept, and the cycle questions copy their
wording from the NHANES RHQ_J codebook in inputs/ (the "you" form of each question).

Besides the questions it writes: follow_ups (optional guiding questions shown when an answer
triggers them, at most 2 per section), the labs the patient can enter (units taken from
standardization_rules.csv, plus "Not sure"), and per-question flags used by the app: required,
allow_other ("Other" with a free-text box), none_option (an answer that clears the others),
severity and rank_top (symptoms).
"""
from __future__ import annotations

import html
import json
import re
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
DATA_LAYER = HERE.parent
INPUTS = DATA_LAYER.parent / "inputs"
OUT = HERE / "questionnaire.json"

CONCEPTS = pd.read_csv(DATA_LAYER / "concepts" / "concepts.csv", dtype=str, keep_default_na=False)
BY_ID = CONCEPTS.set_index("concept_id")

RULES = pd.read_csv(DATA_LAYER / "standardization_rules.csv", dtype=str, keep_default_na=False)

ANSWER_TYPES = {"single_choice", "multi_choice", "yes_no", "number", "free_text"}
MAX_FOLLOW_UPS_PER_SECTION = 2
NOT_SURE = "Not sure"
SEVERITY = ["Mild", "Moderate", "Severe"]
NONE_OF_THESE = "None of these"
# Sections without "Other": the cycle answers follow the NHANES codebook.
NO_OTHER_SECTIONS = {"cycle"}
SECTIONS = {
    "about": {"title": "About you", "in_ring": False},
    "hair": {"title": "Your hair"},
    "symptoms": {"title": "Other symptoms"},
    "cycle": {"title": "Periods and hormones",
              "note": "Wording of the NHANES questions is copied from the RHQ_J codebook (2017-2018)."},
    "history": {"title": "Health history"},
    "care": {"title": "Care so far"},
    "labs": {"title": "Lab results",
             "note": "This demo stores files on your device only. Don't upload real medical records during the demo."},
    "red_flags": {"title": "Important symptoms to check",
                  "status": "DRAFT: not reviewed by a clinician",
                  "note": "One question per concept with red_flag_candidate = Yes in concepts.csv. "
                          "Wording and red-flag status are drafts for clinicians to confirm."},
}
NHANES_ANSWERS = [("Yes", "Yes"), ("No", "No"), ("Prefer not to say", "Refused"), ("Don't know", "Don't know")]
RHD043_ANSWERS = [("Pregnancy", "Pregnancy"), ("Breast feeding", "Breast feeding"),
                  ("Hysterectomy", "Hysterectomy"), ("Menopause/Change of life", "Menopause/Change of life"),
                  ("Other", "Other"), ("Prefer not to say", "Refused"), ("Don't know", "Don't know")]


def record_text(concept_id: str) -> str:
    """Text written into the record: the concept's first match term when it is just the concept name
    (keeps records and intake identical, e.g. 'cold intolerance'), otherwise the concept name."""
    c = BY_ID.loc[concept_id]
    first = c.match_terms.split("|")[0] if c.match_terms else ""
    return first if first.lower() == c["name"].lower() else c["name"]


def opt(concept_id: str, label: str | None = None, text: str | None = None, maps_to: str | None = None) -> dict:
    if concept_id not in BY_ID.index:
        raise KeyError(f"Unknown concept_id {concept_id}")
    o = {"label": label or BY_ID.loc[concept_id, "name"], "concept_id": concept_id,
         "record_text": text if text is not None else record_text(concept_id)}
    if maps_to:
        o["maps_to"] = maps_to
    return o


def q(question_id, section, text, answer_type, maps_to, options=(), **extra) -> dict:
    return {"question_id": question_id, "section": section, "text": text, "answer_type": answer_type,
            "options": list(options), "maps_to": maps_to, **extra}


def codebook_text(variable: str) -> str:
    """English Text of an RHQ_J question, in the 'you' form ({Have you/Has SP} -> Have you)."""
    s = (INPUTS / "RHQ_J.html").read_text()
    s = re.sub(r"<script.*?</script>|<style.*?</style>", "", s, flags=re.S)
    s = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s)))
    m = re.search(variable + r" SAS Label: .*? English Text: (.*?) (?:English Instructions:|Target:)", s)
    if not m:
        raise ValueError(f"{variable} not found in RHQ_J.html")
    return re.sub(r"\{([^/}]*)/[^}]*\}", r"\1", m.group(1))


def nhanes_q(question_id, variable, answers, concept_id, **extra) -> dict:
    return q(question_id, "cycle", codebook_text(variable), "single_choice", f"reproductive.{question_id}",
             [opt(concept_id, label=label, text=value) for label, value in answers],
             source=f"NHANES RHQ_J {variable}", **extra)


def yes_no(question_id, section, text, concept_id, maps_to, **extra) -> dict:
    return q(question_id, section, text, "yes_no", maps_to, [opt(concept_id, label="Yes")], **extra)


def build() -> dict:
    symptoms = CONCEPTS[CONCEPTS.type == "symptom"].concept_id
    period_no = {"question_id": "period_past_12mo", "equals": "No"}
    # Questions her own answers already settle. "show_if" with "not_equals" hides a question once she gives that
    # answer; "when_hidden" is the answer the record then gets. Based on her periods, never on age alone: periods
    # that stopped before 40 are a safety flag (S-EARLY-MENO-01), so the menopause questions stay for anyone
    # whose periods have stopped, whatever her age.
    has_periods = {"question_id": "life_stage", "not_equals": "I have periods"}
    had_hysterectomy = {"question_id": "life_stage", "not_equals": "I have had a hysterectomy"}
    questions = [
        # about
        q("age", "about", "How old are you?", "number", "patient.age"),
        # hair
        q("hair_pattern", "hair", "Which describe the change in your hair? Select all that apply.", "multi_choice",
          "patient_reported.hair_concern",
          [opt("HAIR_DIFFUSE_SHED"), opt("HAIR_SUDDEN_SHED"), opt("HAIR_DIFFUSE_THIN"),
           opt("HAIR_CROWN_THIN", label="Thinning at the crown (top of the head)"),
           opt("HAIR_PATCHY"), opt("HAIR_RECEDING_TEMPLES", label="Receding hairline at the temples")]),
        q("hair_own_words", "hair", "In your own words, how would you describe the change? (optional)",
          "free_text", "patient_reported.hair_concern", mode="replace",
          note="If answered, this text is recorded instead of the option text; the concept still comes "
               "from hair_pattern."),
        q("hair_duration", "hair", "How long have you noticed this change?", "number",
          "patient_reported.duration", units=["weeks", "months", "years"],
          options=[opt("DUR_UNDER_3MO", label="Under 3 months", text=""),
                   opt("DUR_3_TO_6MO", label="3 to under 6 months", text=""),
                   opt("DUR_6_TO_12MO", label="6 to 12 months", text=""),
                   opt("DUR_OVER_12MO", label="Over 12 months", text="")],
          note="Answer is a number and a unit, e.g. {\"value\": 4, \"unit\": \"months\"}. The duration concept "
               "is derived from it (options list the buckets); the record keeps the exact duration."),
        # symptoms
        q("symptoms", "symptoms", "Have you had any of these? Select all that apply.", "multi_choice",
          "patient_reported.symptoms", [opt(c) for c in symptoms],
          none_option=BY_ID.loc["SYM_NONE", "name"], severity=SEVERITY, rank_top=3,
          note="Each selected symptom can get a severity; the top 3 most bothersome can be ranked."),
        # cycle
        q("life_stage", "cycle", "Which best describes your periods right now?", "single_choice",
          "patient.life_stage",
          [opt("STAGE_MENSTRUATING", label="I have periods"),
           opt("STAGE_IRREGULAR", label="My periods have become irregular"),
           opt("STAGE_POSTMENO", label="My periods have stopped (menopause)"),
           opt("STAGE_POST_HYST", label="I have had a hysterectomy")]),
        nhanes_q("period_past_12mo", "RHQ031", NHANES_ANSWERS, "REPRO_PERIOD_12MO", show_if=has_periods,
                 when_hidden="Yes"),
        nhanes_q("reason_no_regular_period", "RHD043", RHD043_ANSWERS, "REPRO_REASON_NO_PERIOD",
                 show_if=period_no),
        q("age_at_last_period", "cycle", codebook_text("RHQ060"), "number", "reproductive.age_at_last_period",
          concept_id="REPRO_AGE_LAST_PERIOD", source="NHANES RHQ_J RHQ060", show_if=period_no),
        nhanes_q("ever_used_female_hormones", "RHQ540", NHANES_ANSWERS, "REPRO_FEMALE_HORMONES"),
        nhanes_q("hysterectomy", "RHD280", NHANES_ANSWERS, "REPRO_HYSTERECTOMY", show_if=had_hysterectomy,
                 when_hidden="Yes"),
        # history
        q("diet", "history", "Do any of these describe how you eat? Select all that apply.", "multi_choice",
          "patient_reported.history",
          [opt("DIET_PLANT_BASED", label="Vegan", text="Vegan diet"),
           opt("DIET_PLANT_BASED", label="Vegetarian", text="Vegetarian diet"),
           opt("DIET_RESTRICTED", label="I limit or restrict what I eat")], none_option=NONE_OF_THESE),
        q("supplements", "history", "Do you take any vitamins or supplements, such as iron?", "single_choice",
          "patient_reported.history", [opt("HX_SUPPLEMENTS", label="Yes"), opt("HX_NO_SUPPLEMENTS", label="No")]),
        q("known_thyroid", "history", "Has a doctor ever told you that you have thyroid disease?",
          "single_choice", "patient_reported.history",
          [opt("HX_KNOWN_THYROID", label="Yes"), opt("HX_NO_KNOWN_THYROID", label="No")]),
        q("known_anemia", "history", "Has a doctor ever told you that you have anemia (low iron or low blood count)?",
          "single_choice", "patient_reported.history",
          [opt("HX_KNOWN_ANEMIA", label="Yes"), opt("HX_NO_KNOWN_ANEMIA", label="No")]),
        q("family_history", "history", "Has anyone in your close family had any of these? Select all that apply.",
          "multi_choice", "patient_reported.history",
          [opt("HX_FAMILY_THINNING", label="Hair thinning"), opt("HX_FAMILY_THYROID", label="Thyroid disease")],
          none_option=NONE_OF_THESE),
        yes_no("recent_illness", "history",
               "In the past few months, have you had a severe illness with a high fever (for example flu)?",
               "HX_RECENT_ILLNESS", "patient_reported.history"),
        q("medication", "history", "Do you take any medication regularly?", "single_choice",
          "patient_reported.history", [opt("HX_MEDICATION", label="Yes"), opt("HX_NO_MEDICATION", label="No")]),
        # care
        q("provider_visit", "care", "Have you seen a health care provider about your hair change?",
          "single_choice", "patient_reported.prior_care",
          [opt("CARE_VISIT_DONE", label="Yes"), opt("CARE_NO_VISIT", label="No")]),
        q("blood_tests", "care", "Have you had blood tests for your hair change?", "single_choice",
          "patient_reported.prior_care",
          [opt("CARE_LABS_AVAILABLE", label="Yes, and I have the results"),
           opt("HX_NO_LABS", label="No", maps_to="patient_reported.history")]),
        q("lab_results", "care", "If you have lab results, do any of these apply? Select all that apply.",
          "multi_choice", "patient_reported.prior_care",
          [opt("CARE_NORMAL_LABS", label="I was told the results were normal"),
           opt("CARE_RESULTS_UNEXPLAINED", label="The results were not explained to me"),
           opt("CARE_UNIT_AMBIGUOUS", label="The units on the lab report were unclear")],
          none_option=NONE_OF_THESE),
        q("scalp_exam", "care", "Has a provider looked closely at your scalp?", "single_choice",
          "patient_reported.prior_care",
          [opt("CARE_SCALP_EXAM_DONE", label="Yes"), opt("CARE_NO_SCALP_EXAM", label="No")]),
        q("referral", "care", "Have you been referred to a specialist for your hair?", "single_choice",
          "patient_reported.referral_status",
          [opt("REF_DERM_PENDING", label="Yes, a dermatology referral is pending"),
           opt("REF_NONE", label="No")]),
    ]
    red_flag_text = {
        "HAIR_RAPID_THIN_TEMPLES": "Is your hair thinning quickly, with your hairline pulling back at the temples?",
        "HAIR_PATCHY_INFLAMED": "Do you have patches of hair loss where the scalp is red, sore or painful?",
        "SYM_VERY_HEAVY_BLEEDING": "Are your periods so heavy that you soak through a pad or tampon every hour?",
        "SYM_POSTMENO_BLEEDING": "Have you had any vaginal bleeding after your periods stopped for good (after menopause)?",
        "SYM_FAINTING": "Have you fainted or nearly fainted recently?",
        "SYM_SOB_EXERTION": "Do you get short of breath with light activity, like climbing stairs?",
        "SYM_HIRSUTISM": "Have you noticed new coarse, dark hair on your face, chest or belly?",
        "SYM_VOICE_DEEPENING": "Has your voice become deeper recently?",
    }
    flagged = list(CONCEPTS.loc[CONCEPTS.red_flag_candidate == "Yes", "concept_id"])
    missing_text = set(flagged) - set(red_flag_text)
    if missing_text:
        raise ValueError(f"Red-flag concepts without a question: {sorted(missing_text)}")
    # Bleeding after periods stopped for good can't apply while she still has periods.
    red_flag_show_if = {"SYM_POSTMENO_BLEEDING": has_periods}
    for cid in flagged:
        extra = {"show_if": red_flag_show_if[cid]} if cid in red_flag_show_if else {}
        questions.append(yes_no(f"rf_{cid.lower()}", "red_flags", red_flag_text[cid], cid, "concepts", **extra))

    order = [x["question_id"] for x in questions]
    for question in questions:
        assert question["answer_type"] in ANSWER_TYPES and question["section"] in SECTIONS, question
        cond = question.get("show_if")
        if cond:
            # The condition is on an earlier question; "when_hidden" only with "not_equals" (hidden = answered).
            assert order.index(cond["question_id"]) < order.index(question["question_id"]), question
            assert ("equals" in cond) != ("not_equals" in cond), question
            assert "when_hidden" not in question or "not_equals" in cond, question
        choice = question["answer_type"] in ("single_choice", "multi_choice")
        if choice and question["section"] not in NO_OTHER_SECTIONS:
            question["allow_other"] = True
        # Required for the section to count as complete; "(optional)" questions never are.
        question["required"] = "(optional)" not in question["text"]
    by_qid = {x["question_id"]: x for x in questions}
    follow_ups = build_follow_ups(by_qid)
    return {
        "title": "Hair and scalp intake questionnaire",
        "version": "0.2 (draft)",
        "answer_format": ANSWER_FORMAT,
        "sections": [{"section": k, **v} for k, v in SECTIONS.items()],
        "questions": questions,
        "follow_ups": follow_ups,
        "labs": build_labs(),
    }


ANSWER_FORMAT = (
    "answers file: {\"record_id\": ..., \"answers\": {question_id: answer}, \"other\": {question_id: text}, "
    "\"severity\": {symptom label: Mild|Moderate|Severe}, \"rank\": [up to 3 symptom labels, most bothersome "
    "first], \"follow_ups\": {follow_up_id: answer}, \"labs\": {test: {\"value\", \"unit\", \"date\"} or null}, "
    "\"lab_history\": [earlier results {\"test\", \"value\", \"unit\", \"date\"}], "
    "\"lab_files\": [names of lab report files she saved on her device]}. Only record_id and answers are required. single_choice and yes_no: the "
    "option label (yes_no: \"Yes\" or \"No\"); multi_choice: a list of labels; number: a number (hair_duration: "
    "{\"value\", \"unit\"}); free_text: a string. \"Other\" (allow_other) is answered with the label \"Other\" "
    "and its text in \"other\". A question whose show_if is unmet is skipped (show_if \"equals\": shown only for "
    "that answer; \"not_equals\": hidden once that answer is given) and must not be answered; if it has "
    "\"when_hidden\", the record gets that answer instead. none_option is answered like an option and clears the others. A lab unit of "
    "\"Not sure\" is recorded as unit_unclear; a lab that is null or left out is missing. A lab or earlier result "
    "imported from her health record carries \"source\": \"health_record\".")


def build_follow_ups(by_qid: dict) -> list[dict]:
    """Optional guiding questions. Plain language: no diagnosis, no advice."""
    def fu(follow_up_id, question_id, any_of, text, answer_type, **extra):
        return {"follow_up_id": follow_up_id, "section": by_qid[question_id]["section"],
                "trigger": {"question_id": question_id, "any_of": any_of},
                "text": text, "answer_type": answer_type, **extra}

    follow_ups = [
        fu("fu_shedding_pillow", "hair_pattern", ["Diffuse shedding", "Sudden diffuse shedding"],
           "Do you notice more hair on your pillow or in the shower than before?", "yes_no"),
        fu("fu_patches_changing", "hair_pattern", ["Patchy hair loss"],
           "Have the patches changed in size recently?", "yes_no"),
        fu("fu_period_days", "symptoms", ["Heavy periods"],
           "About how many days does your period last?", "number", units=["days"]),
        fu("fu_fatigue_daily", "symptoms", ["Fatigue"],
           "Does the tiredness get in the way of your usual day?", "yes_no"),
        fu("fu_cycle_gap", "life_stage", ["My periods have become irregular"],
           "About how many weeks are there usually between your periods?", "number", units=["weeks"]),
        fu("fu_supplements_which", "supplements", ["Yes"],
           "Which vitamins or supplements do you take?", "free_text"),
        fu("fu_medication_which", "medication", ["Yes"],
           "Which medicines do you take regularly?", "free_text"),
        fu("fu_provider_kind", "provider_visit", ["Yes"],
           "What kind of provider did you see?", "free_text"),
    ]
    per_section: dict[str, int] = {}
    for f in follow_ups:
        labels = {o["label"] for o in by_qid[f["trigger"]["question_id"]]["options"]}
        missing = set(f["trigger"]["any_of"]) - labels
        if missing:
            raise ValueError(f"{f['follow_up_id']}: trigger labels {sorted(missing)} are not options")
        per_section[f["section"]] = per_section.get(f["section"], 0) + 1
        if per_section[f["section"]] > MAX_FOLLOW_UPS_PER_SECTION:
            raise ValueError(f"More than {MAX_FOLLOW_UPS_PER_SECTION} follow-ups in section {f['section']}")
    return follow_ups


LAB_TESTS = [("TSH", "TSH (thyroid-stimulating hormone)"), ("Free T4", "Free T4 (free thyroxine)"),
             ("TPO antibodies", "TPO antibodies (thyroid peroxidase)"),
             ("Tg antibodies", "Tg antibodies (thyroglobulin antibodies)"), ("Ferritin", "Ferritin")]


def build_labs() -> list[dict]:
    """Labs the patient can type in. Units: every unit standardization_rules.csv can convert, plus Not sure."""
    out = []
    for test, label in LAB_TESTS:
        units = list(RULES.loc[(RULES.rule_type == "unit_conversion") & (RULES.analyte == test), "from_value"])
        if not units:
            raise ValueError(f"No unit rules for {test}")
        concept = CONCEPTS.loc[CONCEPTS.data_field == f"biological[test={test}]", "concept_id"]
        out.append({"test": test, "label": label, "units": units + [NOT_SURE],
                    "concept_id": concept.iloc[0] if len(concept) else None})
    return out


def main() -> None:
    OUT.write_text(json.dumps(build(), indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(DATA_LAYER.parent)}")


if __name__ == "__main__":
    main()
