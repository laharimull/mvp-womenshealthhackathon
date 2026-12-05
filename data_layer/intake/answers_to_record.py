"""Turn a filled intake questionnaire into a record with the same structure as data_layer/records/.

    python data_layer/intake/answers_to_record.py answers.json [-o record.json]

Answers file: {"record_id": "...", "answers": {question_id: answer}} (see questionnaire.json
"answer_format"). The record gets record_type "intake", no labs (lab domains are not_collected),
concepts in the same order as built records, and a data_completeness summary.
Unknown questions, unknown option labels and answers to skipped questions are errors.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import standardize as S  # noqa: E402
from completeness import data_completeness  # noqa: E402

QUESTIONNAIRE = json.loads((HERE / "questionnaire.json").read_text())
REPRO_FIELDS = ["period_past_12mo", "reason_no_regular_period", "age_at_last_period",
                "ever_used_female_hormones", "hysterectomy"]
# Concept order in built records: life stage, hair, duration, symptoms, history, care, referral, labs, reproductive
CONCEPT_ORDER = ["patient.life_stage", "patient_reported.hair_concern", "patient_reported.duration",
                 "patient_reported.symptoms", "patient_reported.history", "patient_reported.prior_care",
                 "patient_reported.referral_status"] + [f"reproductive.{f}" for f in REPRO_FIELDS] + ["concepts"]
# Fields that collect several answers (prior_care is joined with "; " at the end)
LIST_FIELDS = {"patient_reported.symptoms", "patient_reported.history", "patient_reported.prior_care"}
AGE_BANDS = [(25, 34, "25-34"), (35, 44, "35-44"), (45, 54, "45-54"), (55, 60, "55-60")]


def age_band(age: int | None) -> str | None:
    return next((band for lo, hi, band in AGE_BANDS if age is not None and lo <= age <= hi), None)


def _shown(question: dict, answers: dict) -> bool:
    cond = question.get("show_if")
    return cond is None or answers.get(cond["question_id"]) == cond["equals"]


def _option(question: dict, label: str) -> dict:
    for o in question["options"]:
        if o["label"] == label:
            return o
    raise ValueError(f"{question['question_id']}: {label!r} is not an option "
                     f"({[o['label'] for o in question['options']]})")


def _duration_text(answer) -> str:
    if not isinstance(answer, dict) or set(answer) != {"value", "unit"}:
        raise ValueError(f"hair_duration must be {{'value': n, 'unit': 'months'}}, got {answer!r}")
    value, unit = answer["value"], str(answer["unit"]).lower().rstrip("s")
    value = int(value) if float(value).is_integer() else value
    return f"{value} {unit}" + ("" if value == 1 else "s")


def convert(doc: dict) -> dict:
    answers = doc.get("answers", {})
    questions = {q["question_id"]: q for q in QUESTIONNAIRE["questions"]}
    unknown = set(answers) - set(questions)
    if unknown:
        raise ValueError(f"Unknown question_ids: {sorted(unknown)}")

    values: dict[str, object] = {}            # maps_to -> value (str, int) or list of str
    concepts: dict[str, list[str]] = {k: [] for k in CONCEPT_ORDER}

    def put(target: str, text, concept_id: str | None, append: bool) -> None:
        if append:
            values.setdefault(target, [])
            if text:
                values[target].append(text)
        elif text is not None:
            values[target] = text
        if concept_id:
            concepts[target].append(concept_id)

    for q in QUESTIONNAIRE["questions"]:
        qid, target, kind = q["question_id"], q["maps_to"], q["answer_type"]
        if qid not in answers or answers[qid] in (None, "", []):
            continue
        if not _shown(q, answers):
            raise ValueError(f"{qid} was answered but is skipped by {q['show_if']}")
        a = answers[qid]
        if kind == "single_choice":
            o = _option(q, a)
            t = o.get("maps_to", target)
            put(t, o["record_text"], o["concept_id"], t in LIST_FIELDS)
        elif kind == "multi_choice":
            if not isinstance(a, list):
                raise ValueError(f"{qid}: expected a list of labels")
            for label in a:
                o = _option(q, label)
                put(o.get("maps_to", target), o["record_text"], o["concept_id"], True)
        elif kind == "yes_no":
            if a not in ("Yes", "No"):
                raise ValueError(f"{qid}: answer must be 'Yes' or 'No'")
            if a == "Yes":
                o = q["options"][0]
                put(target, None if target == "concepts" else o["record_text"], o["concept_id"], target in LIST_FIELDS)
        elif kind == "number":
            if qid == "hair_duration":
                text = _duration_text(a)
                put(target, text, S.duration_concept(text), False)
            else:
                put(target, int(a) if float(a).is_integer() else float(a), q.get("concept_id"), False)
        elif kind == "free_text":
            put(target, str(a).strip(), None, q.get("mode") == "append")

    reproductive = {}
    for field in REPRO_FIELDS:
        q = questions[field]
        if f"reproductive.{field}" in values:
            reproductive[field] = {"value": values[f"reproductive.{field}"], "code": None, "status": S.PRESENT}
        elif not _shown(q, answers):
            reproductive[field] = {"value": None, "code": None, "status": S.NOT_APPLICABLE}
        else:
            reproductive[field] = {"value": None, "code": None, "status": S.MISSING}

    age = values.get("patient.age")
    prior_care = values.get("patient_reported.prior_care", [])
    intake_source = {"source": "intake questionnaire", "nhanes_cycle": None, "seqn": None, "files": None}
    record = {
        "record_id": doc.get("record_id"),
        "record_type": "intake",
        "split": None,
        "patient": {"age": age, "age_band": age_band(age), "life_stage": values.get("patient.life_stage"),
                    "pregnancy_status": None},
        "patient_reported": {
            "hair_concern": values.get("patient_reported.hair_concern"),
            "duration": values.get("patient_reported.duration"),
            "symptoms": values.get("patient_reported.symptoms", []),
            "history": values.get("patient_reported.history", []),
            "prior_care": "; ".join(prior_care) if prior_care else None,
            "referral_status": values.get("patient_reported.referral_status"),
        },
        "reproductive": reproductive,
        "biological": [],
        "timeline": [],
    }
    ordered = [c for target in CONCEPT_ORDER for c in concepts[target]]
    record["concepts"] = list(dict.fromkeys(ordered))
    record["data_completeness"] = data_completeness(record)
    record["provenance"] = {
        "record": "Built from intake questionnaire answers (data_layer/intake/answers_to_record.py).",
        "patient": intake_source, "patient_reported": intake_source,
        "reproductive": intake_source if any(v["status"] == S.PRESENT for v in reproductive.values()) else None,
        "biological": {}, "timeline": None,
    }
    return record


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("answers", help="answers JSON file")
    ap.add_argument("-o", "--output", help="write the record here instead of printing it")
    args = ap.parse_args(argv)
    record = convert(json.loads(Path(args.answers).read_text()))
    text = json.dumps(record, indent=2, ensure_ascii=False) + "\n"
    if args.output:
        Path(args.output).write_text(text)
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
