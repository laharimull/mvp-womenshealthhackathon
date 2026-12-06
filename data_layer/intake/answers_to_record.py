"""Turn a filled intake questionnaire into a record with the same structure as data_layer/records/.

    python data_layer/intake/answers_to_record.py answers.json [-o record.json]
    python data_layer/intake/answers_to_record.py - < answers.json     (answers from standard input)

Answers file: {"record_id", "answers": {question_id: answer}} plus optional "other", "severity", "rank",
"follow_ups", "labs", "lab_history" and "lab_files" (see questionnaire.json "answer_format"). The record gets
record_type "intake", concepts in the same order as built records, and a data_completeness summary.
Labs the patient typed in go through the same standardization as built records ("Not sure" unit ->
unit_unclear); labs not entered are missing. Earlier results ("lab_history", e.g. imported from her health
record) become timeline rows with a month counted from her earliest dated result, so trend rules can use them. "Other" text is recorded as written, never as a concept.
Intake records also carry patient_reported.symptom_details and patient_reported.follow_ups.
Unknown questions, unknown option labels and answers to skipped questions are errors.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import build as B  # noqa: E402
import standardize as S  # noqa: E402
from completeness import data_completeness  # noqa: E402

QUESTIONNAIRE = json.loads((HERE / "questionnaire.json").read_text())
REPRO_FIELDS = ["period_past_12mo", "reason_no_regular_period", "age_at_last_period",
                "ever_used_female_hormones", "hysterectomy"]
# Concept order in built records: life stage, hair, duration, symptoms, history, care, referral, labs, reproductive
CONCEPT_ORDER = ["patient.life_stage", "patient_reported.hair_concern", "patient_reported.duration",
                 "patient_reported.symptoms", "patient_reported.history", "patient_reported.prior_care",
                 "patient_reported.referral_status", "biological"] + [f"reproductive.{f}" for f in REPRO_FIELDS] \
    + ["concepts"]
# Fields that collect several answers (hair_concern and prior_care are joined with "; " at the end)
LIST_FIELDS = {"patient_reported.hair_concern", "patient_reported.symptoms", "patient_reported.history",
               "patient_reported.prior_care"}
AGE_BANDS = [(25, 34, "25-34"), (35, 44, "35-44"), (45, 54, "45-54"), (55, 60, "55-60")]
DOC_KEYS = {"record_id", "answers", "other", "severity", "rank", "follow_ups", "labs", "lab_history", "lab_files"}
OTHER = "Other"
NOT_SURE = "Not sure"
SEVERITY = {"Mild", "Moderate", "Severe"}
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
LABS = {lab["test"]: lab for lab in QUESTIONNAIRE["labs"]}
INTAKE_SOURCE = {"source": "intake questionnaire", "nhanes_cycle": None, "seqn": None, "files": None}
# Where a lab value came from: typed in (the default) or imported from her health record by the app.
LAB_SOURCES = {"typed": "entered by patient", "health_record": "imported from her health record (FHIR)"}


def age_band(age: int | None) -> str | None:
    return next((band for lo, hi, band in AGE_BANDS if age is not None and lo <= age <= hi), None)


def _shown(question: dict, answers: dict) -> bool:
    """Pass effective_answers(): a condition on a question that is itself skipped is then unmet."""
    cond = question.get("show_if")
    if cond is None:
        return True
    a = answers.get(cond["question_id"])
    return a == cond["equals"] if "equals" in cond else a != cond["not_equals"]


def effective_answers(answers: dict) -> dict:
    """Her answers as the questionnaire reads them, in question order: answers to skipped questions are left
    out, and a skipped question with "when_hidden" gets that answer (e.g. "I have periods" means a period in
    the past 12 months)."""
    eff: dict = {}
    for q in QUESTIONNAIRE["questions"]:
        qid = q["question_id"]
        if _shown(q, eff):
            if qid in answers:
                eff[qid] = answers[qid]
        elif "when_hidden" in q:
            eff[qid] = q["when_hidden"]
    return eff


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


def _number(qid: str, a):
    if isinstance(a, bool) or not isinstance(a, (int, float)):
        raise ValueError(f"{qid}: expected a number, got {a!r}")
    return int(a) if float(a).is_integer() else float(a)


def _other_text(q: dict, other: dict) -> str:
    if not q.get("allow_other"):
        raise ValueError(f"{q['question_id']}: 'Other' is not allowed")
    text = str(other.get(q["question_id"]) or "").strip()
    if not text:
        raise ValueError(f"{q['question_id']}: 'Other' needs its text in \"other\"")
    return text


def _triggered(follow_up: dict, answers: dict) -> bool:
    t = follow_up["trigger"]
    a = answers.get(t["question_id"])
    picked = a if isinstance(a, list) else [a]
    return any(label in picked for label in t["any_of"])


def _lab_entry(where: str, test: str, entry) -> tuple[float | int, str, str | None, str]:
    """Checks one lab entry and returns (value, unit as reported, date, source key)."""
    spec = LABS.get(test)
    if spec is None:
        raise ValueError(f"{where}: unknown lab {test!r}")
    if not isinstance(entry, dict) or set(entry) - {"value", "unit", "date", "source"}:
        raise ValueError(f"{where}: expected {{'value', 'unit', 'date'}}, got {entry!r}")
    value = _number(where, entry.get("value"))
    unit = entry.get("unit")
    if unit not in spec["units"]:
        raise ValueError(f"{where}: unit {unit!r} is not one of {spec['units']}")
    date = entry.get("date")
    if date is not None and not DATE.match(str(date)):
        raise ValueError(f"{where}: date must be YYYY-MM-DD, got {date!r}")
    source = entry.get("source", "typed")
    if source not in LAB_SOURCES:
        raise ValueError(f"{where}: source must be one of {sorted(LAB_SOURCES)}")
    return value, "unclear (not sure)" if unit == NOT_SURE else unit, date, source


def _months(earlier: str, later: str) -> int:
    (y1, m1), (y2, m2) = (map(int, d.split("-")[:2]) for d in (earlier, later))
    return (y2 - y1) * 12 + (m2 - m1)


def _labs(labs: dict, history, band: str | None) -> tuple[list, list, dict]:
    """biological entries for every lab in the questionnaire (missing when not entered), timeline rows for her
    latest and earlier results, and each entered test's source."""
    unknown = set(labs) - set(LABS)
    if unknown:
        raise ValueError(f"Unknown labs: {sorted(unknown)}")
    if history is None:
        history = []
    if not isinstance(history, list):
        raise ValueError("lab_history must be a list of {'test', 'value', 'unit', 'date'}")
    biological, rows, sources = [], [], {}
    for test in LABS:
        entry = labs.get(test)
        if entry is None:
            biological.append(B.lab(test, None, None, band))
            continue
        value, unit_reported, date, source = _lab_entry(f"lab {test}", test, entry)
        b = B.lab(test, value, unit_reported, band)
        biological.append(b)
        sources[test] = source
        rows.append((test, value, unit_reported, date, source))
    for i, h in enumerate(history):
        if not isinstance(h, dict) or "test" not in h:
            raise ValueError(f"lab_history[{i}]: expected {{'test', 'value', 'unit', 'date'}}, got {h!r}")
        value, unit_reported, date, source = _lab_entry(f"lab_history[{i}]", h["test"], {k: v for k, v in h.items() if k != "test"})
        if date is None:
            raise ValueError(f"lab_history[{i}]: an earlier result needs its date")
        rows.append((h["test"], value, unit_reported, date, source))
    # One row per result: the latest result is often also in the history.
    seen, unique = set(), []
    for r in rows:
        if r[:4] not in seen:
            seen.add(r[:4])
            unique.append(r)
    dated = sorted(r[3] for r in unique if r[3])
    timeline = []
    for test, value, unit_reported, date, source in sorted(unique, key=lambda r: (r[3] or "9999", r[0])):
        b = B.lab(test, value, unit_reported, band)
        timeline.append({"month": _months(dated[0], date) if date else None, "date": date, "category": "Lab",
                         "measure": test, "value": b["value"], "unit": b["unit"], "unit_reported": b["unit_reported"],
                         "status": b["status"], "source": LAB_SOURCES[source]})
    return biological, timeline, sources


def convert(doc: dict) -> dict:
    extra = set(doc) - DOC_KEYS
    if extra:
        raise ValueError(f"Unknown keys in answers file: {sorted(extra)}")
    answers = doc.get("answers", {})
    other = doc.get("other") or {}
    questions = {q["question_id"]: q for q in QUESTIONNAIRE["questions"]}
    unknown = (set(answers) | set(other)) - set(questions)
    if unknown:
        raise ValueError(f"Unknown question_ids: {sorted(unknown)}")

    eff = effective_answers(answers)
    for qid, a in answers.items():
        if a not in (None, "", []) and not _shown(questions[qid], eff):
            raise ValueError(f"{qid} was answered but is skipped by {questions[qid]['show_if']}")
    answers = eff

    values: dict[str, object] = {}            # maps_to -> value (str, int) or list of str
    concepts: dict[str, list[str]] = {k: [] for k in CONCEPT_ORDER}
    symptom_text: dict[str, str] = {}         # symptom label -> text written in the record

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
            if qid in other:
                raise ValueError(f"{qid}: \"other\" text given but 'Other' was not chosen")
            continue
        a = answers[qid]
        if kind in ("single_choice", "multi_choice"):
            labels = [a] if kind == "single_choice" else a
            if not isinstance(labels, list) or (kind == "single_choice" and not isinstance(a, str)):
                raise ValueError(f"{qid}: expected {'a label' if kind == 'single_choice' else 'a list of labels'}")
            none = q.get("none_option")
            if none in labels and len(labels) > 1:
                raise ValueError(f"{qid}: {none!r} cannot be combined with other answers")
            if OTHER not in labels and qid in other:
                raise ValueError(f"{qid}: \"other\" text given but 'Other' was not chosen")
            for label in labels:
                if label == OTHER:
                    text, o = _other_text(q, other), {"concept_id": None}
                elif label == none and none not in {x["label"] for x in q["options"]}:
                    continue  # "None of these": nothing to record
                else:
                    o = _option(q, label)
                    text = o["record_text"]
                t = o.get("maps_to", target)
                put(t, text, o["concept_id"], t in LIST_FIELDS)
                if qid == "symptoms":
                    symptom_text[label] = text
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
                put(target, _number(qid, a), q.get("concept_id"), False)
        elif kind == "free_text":
            put(target, str(a).strip(), None, q.get("mode") == "append")

    symptom_details = _symptom_details(doc, answers, questions["symptoms"], symptom_text)
    follow_ups = _follow_ups(doc.get("follow_ups") or {}, answers)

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
    band = age_band(age)
    biological, timeline, lab_sources = _labs(doc.get("labs") or {}, doc.get("lab_history"), band)
    lab_map = {lab["test"]: lab["concept_id"] for lab in QUESTIONNAIRE["labs"] if lab["concept_id"]}
    concepts["biological"] = [lab_map[b["test"]] for b in biological if b["status"] == S.PRESENT]

    def joined(field: str):
        v = values.get(field)
        return "; ".join(v) if isinstance(v, list) and v else (v or None)

    record = {
        "record_id": doc.get("record_id"),
        "record_type": "intake",
        "split": None,
        "patient": {"age": age, "age_band": band, "life_stage": values.get("patient.life_stage"),
                    "pregnancy_status": None},
        "patient_reported": {
            "hair_concern": joined("patient_reported.hair_concern"),
            "duration": values.get("patient_reported.duration"),
            "symptoms": values.get("patient_reported.symptoms", []),
            "history": values.get("patient_reported.history", []),
            "prior_care": joined("patient_reported.prior_care"),
            "referral_status": values.get("patient_reported.referral_status"),
            "symptom_details": symptom_details,
            "follow_ups": follow_ups,
        },
        "reproductive": reproductive,
        "biological": biological,
        "timeline": timeline,
    }
    ordered = [c for target in CONCEPT_ORDER for c in concepts[target]]
    record["concepts"] = list(dict.fromkeys(ordered))
    record["data_completeness"] = data_completeness(record)
    entered = [b["test"] for b in biological if b["status"] != S.MISSING]
    record["provenance"] = {
        "record": "Built from intake questionnaire answers (data_layer/intake/answers_to_record.py).",
        "patient": INTAKE_SOURCE, "patient_reported": INTAKE_SOURCE,
        "reproductive": INTAKE_SOURCE if any(v["status"] == S.PRESENT for v in reproductive.values()) else None,
        "biological": {t: {**INTAKE_SOURCE, "source": "intake questionnaire (typed in by the patient)"
                           if lab_sources.get(t, "typed") == "typed" else f"intake questionnaire ({LAB_SOURCES[lab_sources[t]]})"}
                       for t in entered},
        "timeline": ({**INTAKE_SOURCE, "source": "intake questionnaire; " + ", ".join(sorted({r["source"] for r in timeline}))}
                     if timeline else None),
        "lab_files": _lab_files(doc.get("lab_files")),
    }
    return record


def _lab_files(names) -> list[str]:
    """Names of lab report files she keeps on her device (for reference only; nothing is read from them)."""
    if names is None:
        return []
    if not isinstance(names, list) or not all(isinstance(n, str) and n.strip() for n in names):
        raise ValueError("lab_files must be a list of file names")
    return [n.strip() for n in names]


def _symptom_details(doc: dict, answers: dict, q: dict, symptom_text: dict) -> list[dict]:
    """[{symptom, severity, rank}] for symptoms with a severity or a rank, in the order she listed them."""
    severity = doc.get("severity") or {}
    rank = doc.get("rank") or []
    chosen = [label for label in answers.get("symptoms") or [] if label != q.get("none_option")]
    for label, level in severity.items():
        if label not in chosen:
            raise ValueError(f"severity given for {label!r}, which is not a selected symptom")
        if level not in SEVERITY:
            raise ValueError(f"severity for {label!r} must be one of {sorted(SEVERITY)}")
    if not isinstance(rank, list) or len(rank) > q.get("rank_top", 3) or len(set(rank)) != len(rank):
        raise ValueError(f"rank must be a list of up to {q.get('rank_top', 3)} different symptoms")
    for label in rank:
        if label not in chosen:
            raise ValueError(f"rank includes {label!r}, which is not a selected symptom")
    return [{"symptom": symptom_text[label], "severity": severity.get(label),
             "rank": rank.index(label) + 1 if label in rank else None}
            for label in chosen if label in severity or label in rank]


def _follow_ups(given: dict, answers: dict) -> list[dict]:
    defs = {f["follow_up_id"]: f for f in QUESTIONNAIRE["follow_ups"]}
    unknown = set(given) - set(defs)
    if unknown:
        raise ValueError(f"Unknown follow_up_ids: {sorted(unknown)}")
    out = []
    for fid, f in defs.items():  # questionnaire order
        if fid not in given or given[fid] in (None, ""):
            continue
        if not _triggered(f, answers):
            raise ValueError(f"{fid} was answered but its trigger {f['trigger']} was not")
        a = given[fid]
        if f["answer_type"] == "yes_no" and a not in ("Yes", "No"):
            raise ValueError(f"{fid}: answer must be 'Yes' or 'No'")
        if f["answer_type"] == "number":
            a = _number(fid, a)
        if f["answer_type"] == "free_text":
            a = str(a).strip()
        out.append({"follow_up_id": fid, "question": f["text"], "answer": a, "unit": (f.get("units") or [None])[0]})
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("answers", help="answers JSON file, or - to read it from standard input")
    ap.add_argument("-o", "--output", help="write the record here instead of printing it")
    args = ap.parse_args(argv)
    text_in = sys.stdin.read() if args.answers == "-" else Path(args.answers).read_text()
    record = convert(json.loads(text_in))
    text = json.dumps(record, indent=2, ensure_ascii=False) + "\n"
    if args.output:
        Path(args.output).write_text(text)
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
