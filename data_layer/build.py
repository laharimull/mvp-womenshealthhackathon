"""Build the data layer from inputs/.

    python data_layer/build.py

Writes records/, bundles/ and the two generated answer-key files (records/ and bundles/ are wiped and rebuilt;
in answer_key/ only GENERATED_KEY_FILES are replaced, so the clinicians' fill sheet and README survive a rebuild).
Reads inputs/ and concepts/ (never writes to either).
"""
from __future__ import annotations

import json
import re
import shutil
import sys
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import standardize as S  # noqa: E402
from completeness import data_completeness  # noqa: E402

INPUTS = HERE.parent / "inputs"
RECORDS = HERE / "records"
BUNDLES = HERE / "bundles"
ANSWER_KEY = HERE / "answer_key"
# The only files build.py writes in answer_key/. Everything else there (fill_sheet.*, README.md) is made by hand or by
# make_fill_sheet.py and must survive a rebuild.
GENERATED_KEY_FILES = ("synthetic_answer_key.csv", "cdc_gold_standard.csv")

SYNTHETIC_TESTS = ["TSH", "Free T4", "TPO antibodies", "Tg antibodies", "Ferritin"]
CDC_DOMAIN_TESTS = {
    "Thyroid (hormone + autoimmune)": ["TSH", "Free T4", "Free T3", "Total T3", "Total T4",
                                       "Thyroglobulin", "TPO antibodies", "Tg antibodies"],
    "Iron status": ["Ferritin"],
    "Reproductive history": [],
}
REPRO_DOMAIN = "Reproductive history"
THYROID_SYNTH = {"TSH", "Free T4", "TPO antibodies", "Tg antibodies"}

# Synthetic lab units: two columns carry the reported unit; the rest are fixed by the column name.
SYNTH_UNIT = {"TSH": "mIU/L", "TPO antibodies": "IU/mL", "Tg antibodies": "IU/mL",
              "Free T4": "free_t4_unit_reported", "Ferritin": "ferritin_unit_reported"}

ANSWER_KEY_EXACT = ["scenario_intent", "urgent_case_by_design", "data_type", "patient_age_source"]
TIMELINE_SOURCES = {
    "Synthetic trajectory": "synthetic trajectory",
    "Case value (real NHANES donor result)": "NHANES result (same as this record's lab value)",
}
SPLIT_FOLDER = {"Development": "development", "Evaluation": "held_out", "Held out": "held_out"}

CONCEPTS_DIR = HERE / "concepts"
CONDITION_A_CONCEPT_TYPES = {"hair_pattern", "duration", "symptom", "history", "life_stage", "care"}


# ---------- helpers ----------

def read(name: str) -> pd.DataFrame:
    return pd.read_csv(INPUTS / name, dtype=str, keep_default_na=False, na_values=[""])


def clean(x):
    """NaN -> None so JSON never contains NaN."""
    return None if S.is_blank(x) else x


def semicolon_set(cell) -> set[str]:
    return set(S.split_list(cell))


def source(name: str, cycle=None, seqn=None, files=None) -> dict:
    return {"source": name, "nhanes_cycle": cycle, "seqn": seqn, "files": files}


def nhanes_source_from_text(text, files: str) -> dict | None:
    """'NHANES 2011-2012 SEQN 71422 (age 37)' -> NHANES source; anything else -> None."""
    m = re.match(r"NHANES (\d{4}-\d{4}) SEQN (\d+)", text or "")
    return source("NHANES", m.group(1), int(m.group(2)), files) if m else None


REFS = read("nhanes_reference_ranges_women25_60.csv")


def reference(test: str, age_band: str) -> dict | None:
    ref_name = S.analyte(test).reference_analyte
    if not ref_name:
        return None
    rows = REFS[(REFS.analyte == ref_name) & (REFS.age_band == age_band)]
    if rows.empty:
        return None
    r = rows.iloc[0]
    n = int(float(r.n_women)) if not S.is_blank(r.n_women) else 0
    if n == 0 or S.is_blank(r["p50"]):
        return None  # e.g. ferritin 55-60: NHANES did not measure ferritin above age 49
    return {"age_band": age_band, "p2.5": float(r["p2.5"]), "median": float(r["p50"]),
            "p97.5": float(r["p97.5"]), "n": n,
            "source": f"NHANES {r.nhanes_cycle}, women aged 25-60 (nhanes_reference_ranges_women25_60.csv)"}


def lab(test: str, value, unit_reported, age_band: str) -> dict:
    std = S.standardize_lab(test, value, unit_reported)
    if std["status"] == S.MISSING:
        std["unit_reported"] = None
    return {"test": test, **std, "loinc": S.loinc(test), "reference": reference(test, age_band)}


def timeline_rows(rows: pd.DataFrame) -> list[dict]:
    out = []
    for _, r in rows.iterrows():
        if r.value_source not in TIMELINE_SOURCES:
            raise ValueError(f"Unknown timeline value_source {r.value_source!r}")
        if r.category == "Lab":
            std = S.standardize_lab(r.measure, r.value, r.unit)
        else:
            value = clean(r.value)
            if value is not None and re.fullmatch(r"-?\d+", value):
                value = int(value)
            elif value is not None and re.fullmatch(r"-?\d+\.\d+", value):
                value = float(value)
            std = {"value": value, "unit": clean(r.unit), "unit_reported": clean(r.unit),
                   "status": S.PRESENT if value is not None else S.MISSING}
        out.append({"month": int(r.month), "date": r.date, "category": r.category,
                    "measure": r.measure, **std, "source": TIMELINE_SOURCES[r.value_source]})
    return out


# ---------- synthetic ----------

def synthetic_reproductive(r) -> dict:
    had_period = clean(r.had_period_past_12mo)
    out = {}
    for _, fm in S.field_map().iterrows():
        value = clean(r[fm.synthetic_column])
        if fm.to_value in ("reason_no_regular_period", "age_at_last_period") and had_period == "Yes":
            status = S.NOT_APPLICABLE  # same skip pattern as the NHANES questionnaire
            value = None
        else:
            status = S.PRESENT if value is not None else S.MISSING
        if fm.to_value == "age_at_last_period" and value is not None:
            value = int(float(value))
        out[fm.to_value] = {"value": value, "code": None, "status": status}
    return out


def synthetic_record(r, timeline: pd.DataFrame) -> dict:
    labs = []
    for test in SYNTHETIC_TESTS:
        col = S.analyte(test).synthetic_column
        unit = SYNTH_UNIT[test]
        unit = r[unit] if unit in r.index else unit
        labs.append(lab(test, r[col], unit, r.age_band))

    biological_src = {}
    for item in labs:
        if item["status"] == S.MISSING:
            biological_src[item["test"]] = None
        elif item["test"] in THYROID_SYNTH:
            biological_src[item["test"]] = nhanes_source_from_text(r.thyroid_donor, "THYROD_G")
        else:
            biological_src[item["test"]] = nhanes_source_from_text(r.ferritin_donor, "FERTIN_L")

    tl = timeline_rows(timeline[timeline.case_id == r.case_id])
    return {
        "record_id": r.case_id,
        "record_type": "synthetic",
        "split": r.split,
        "patient": {"age": int(r.age), "age_band": r.age_band, "life_stage": clean(r.life_stage),
                    "pregnancy_status": None},
        "patient_reported": {
            "hair_concern": clean(r.hair_concern),
            "duration": clean(r.duration),
            "symptoms": S.split_list(r.symptoms),
            "history": S.split_list(r.history),
            "prior_care": clean(r.prior_care),
            "referral_status": clean(r.referral_status),
        },
        "reproductive": synthetic_reproductive(r),
        "biological": labs,
        "timeline": tl,
        "provenance": {
            "record": "Synthetic case. Patient-reported fields are written for this case; lab and "
                      "reproductive values are real NHANES results from age-matched women.",
            "patient": source("synthetic"),
            "patient_reported": source("synthetic"),
            "reproductive": nhanes_source_from_text(r.cycle_donor, "RHQ_J"),
            "biological": biological_src,
            "timeline": source("synthetic trajectory") if tl else None,
        },
    }


# ---------- CDC ----------

def cdc_record(r) -> tuple[dict, list[dict]]:
    """Return the record and its gold-standard rows."""
    missing = semicolon_set(r.missing_values)
    not_applicable = semicolon_set(r.not_applicable_skipped)
    prov = source("NHANES", r.nhanes_cycle, int(r.SEQN), r.source_files)
    gold = []

    def gold_row(field, value, unit, status):
        gold.append({"record_id": r.record_id, "split": r.split, "domain": r.domain, "field": field,
                     "expected_value": "" if value is None else str(value),
                     "expected_unit": unit or "", "expected_status": status})

    labs, biological_src = [], {}
    for test in CDC_DOMAIN_TESTS[r.domain]:
        a = S.analyte(test)
        raw = clean(r[a.variable])
        if a.variable in missing:
            assert raw is None, f"{r.record_id}: {a.variable} listed missing but has a value"
        elif a.variable in not_applicable:
            raise ValueError(f"{r.record_id}: lab {a.variable} marked not applicable")
        else:
            assert raw is not None, f"{r.record_id}: {a.variable} blank but not listed missing"
        item = lab(test, raw, a.from_value, r.age_band)
        labs.append(item)
        biological_src[test] = prov if item["status"] == S.PRESENT else None
        gold_row(test, raw, item["unit"], item["status"])

    reproductive = {}
    for _, fm in S.field_map().iterrows():
        if r.domain != REPRO_DOMAIN:
            reproductive[fm.to_value] = {"value": None, "code": None, "status": S.NOT_COLLECTED}
            continue
        raw = clean(r[fm.variable])
        if fm.variable in not_applicable:
            assert raw is None, f"{r.record_id}: {fm.variable} not applicable but has a value"
            entry = {"value": None, "code": None, "status": S.NOT_APPLICABLE}
        elif fm.variable in missing:
            assert raw is None, f"{r.record_id}: {fm.variable} listed missing but has a value"
            entry = {"value": None, "code": None, "status": S.MISSING}
        else:
            assert raw is not None, f"{r.record_id}: {fm.variable} blank but not listed"
            entry = {"value": S.decode(fm.variable, raw), "code": int(float(raw)), "status": S.PRESENT}
        reproductive[fm.to_value] = entry
        gold_row(fm.to_value, entry["value"], "", entry["status"])

    if len(gold) != int(r.n_expected_values):
        raise ValueError(f"{r.record_id}: {len(gold)} gold rows, expected {r.n_expected_values}")

    record = {
        "record_id": r.record_id,
        "record_type": "cdc",
        "split": r.split,
        "patient": {"age": int(float(r.age)), "age_band": r.age_band, "life_stage": None,
                    "pregnancy_status": clean(r.RIDEXPRG_label)},
        "patient_reported": {},
        "reproductive": reproductive,
        "biological": labs,
        "timeline": [],
        "provenance": {
            "record": f"Real NHANES (CDC) participant, {r.nhanes_cycle}, files {r.source_files}. "
                      f"Domain: {r.domain}.",
            "patient": prov,
            "patient_reported": None,
            "reproductive": prov if r.domain == REPRO_DOMAIN else None,
            "biological": biological_src,
            "timeline": None,
        },
    }
    return record, gold


# ---------- concepts ----------

def load_concepts() -> tuple[pd.DataFrame, pd.DataFrame]:
    concepts = pd.read_csv(CONCEPTS_DIR / "concepts.csv", dtype=str, keep_default_na=False)
    case_concepts = pd.read_csv(CONCEPTS_DIR / "case_concepts.csv", dtype=str, keep_default_na=False)
    unknown = set(case_concepts.concept_id) - set(concepts.concept_id)
    if unknown:
        raise ValueError(f"case_concepts.csv uses unknown concept_ids: {sorted(unknown)}")
    return concepts, case_concepts


def structured_concept_maps(concepts: pd.DataFrame) -> tuple[dict, dict]:
    """From data_field: 'biological[test=TSH]' -> {'TSH': 'LAB_TSH'}, 'reproductive.hysterectomy' -> {...}."""
    labs, repro = {}, {}
    for _, c in concepts.iterrows():
        m = re.fullmatch(r"biological\[test=(.+)\]", c.data_field)
        if m:
            labs[m.group(1)] = c.concept_id
        elif c.data_field.startswith("reproductive."):
            repro[c.data_field.split(".", 1)[1]] = c.concept_id
    return labs, repro


def structured_concepts(rec: dict, lab_map: dict, repro_map: dict) -> list[str]:
    """LAB_ concept per lab with status present; REPRO_ concept per reproductive field with status present."""
    ids = [lab_map[b["test"]] for b in rec["biological"]
           if b["status"] == S.PRESENT and b["test"] in lab_map]
    ids += [repro_map[f] for f, v in rec["reproductive"].items()
            if v["status"] == S.PRESENT and f in repro_map]
    return ids


def with_concepts(rec: dict, concept_ids: list[str]) -> dict:
    """Insert 'concepts' (IDs only) and 'data_completeness' just before 'provenance'."""
    out = {k: v for k, v in rec.items() if k != "provenance"}
    out["concepts"] = list(dict.fromkeys(concept_ids))  # de-duplicate, keep order
    out["data_completeness"] = data_completeness(rec)
    out["provenance"] = rec["provenance"]
    return out


# ---------- output ----------

def write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False, allow_nan=False) + "\n")


def split_folder(split: str) -> str:
    if split not in SPLIT_FOLDER:
        raise ValueError(f"Unknown split {split!r}")
    return SPLIT_FOLDER[split]


def answer_key_columns(columns) -> list[str]:
    return [c for c in columns if c in ANSWER_KEY_EXACT or c.endswith("_donor") or c.endswith("_rule")]


def check_all_synthetic_columns_used(columns) -> None:
    used = {"case_id", "split", "age", "life_stage", "hair_concern", "duration", "symptoms", "history",
            "prior_care", "referral_status", "age_band", "free_t4_unit_reported", "ferritin_unit_reported"}
    used |= set(S.analytes().synthetic_column) | set(S.field_map().synthetic_column)
    used |= set(answer_key_columns(columns))
    used |= {c for c in columns if c.startswith("ref_")}  # replaced by the reference-range file
    unused = [c for c in columns if c not in used]
    if unused:
        raise ValueError(f"Columns not handled: {unused}")


def reset_answer_key(folder: Path = ANSWER_KEY) -> None:
    """Remove only the files build.py generates in answer_key/ (never opens or deletes anything else)."""
    folder.mkdir(parents=True, exist_ok=True)
    for name in GENERATED_KEY_FILES:
        (folder / name).unlink(missing_ok=True)


def main() -> None:
    patients = read("synthetic_patients_wide.csv")
    timeline = read("synthetic_timeline_development.csv")
    cdc = read("cdc_test_records_100.csv")
    check_all_synthetic_columns_used(patients.columns)
    concepts, case_concepts = load_concepts()
    lab_map, repro_map = structured_concept_maps(concepts)
    condition_a_ids = set(concepts.loc[concepts.type.isin(CONDITION_A_CONCEPT_TYPES), "concept_id"])
    missing_cases = set(patients.case_id) - set(case_concepts.case_id)
    if missing_cases:
        raise ValueError(f"No concepts in case_concepts.csv for: {sorted(missing_cases)}")

    for folder in (RECORDS, BUNDLES):
        shutil.rmtree(folder, ignore_errors=True)
    reset_answer_key()

    for _, r in patients.iterrows():
        rec = synthetic_record(r, timeline)
        # case_concepts.csv, plus a DUR_ concept and REPRO_ concepts by the same rule as CDC (LAB_ already listed)
        case_ids = list(case_concepts.loc[case_concepts.case_id == r.case_id, "concept_id"])
        # duration bucket concept, placed right after the hair-pattern concept
        hair_at = next(i for i, c in enumerate(case_ids) if c.startswith("HAIR_"))
        case_ids.insert(hair_at + 1, S.duration_concept(rec["patient_reported"]["duration"]))
        repro_ids = [c for c in structured_concepts(rec, lab_map, repro_map) if c in repro_map.values()]
        rec = with_concepts(rec, case_ids + repro_ids)
        folder = split_folder(rec["split"])
        write_json(RECORDS / folder / f"{rec['record_id']}.json", rec)
        bundle_a = {k: rec[k] for k in ("record_id", "record_type", "split", "patient", "patient_reported")}
        bundle_a["concepts"] = [c for c in rec["concepts"] if c in condition_a_ids]
        write_json(BUNDLES / "condition_A" / folder / f"{rec['record_id']}.json", bundle_a)
        write_json(BUNDLES / "condition_BCD" / folder / f"{rec['record_id']}.json", rec)

    gold = []
    for _, r in cdc.iterrows():
        rec, rows = cdc_record(r)
        rec = with_concepts(rec, structured_concepts(rec, lab_map, repro_map))
        folder = split_folder(rec["split"])
        write_json(RECORDS / folder / f"{rec['record_id']}.json", rec)
        # Conditions B-D see the full record (no condition A bundle: CDC records have no patient-reported data).
        write_json(BUNDLES / "condition_BCD" / folder / f"{rec['record_id']}.json", rec)
        gold.extend(rows)

    key = patients[["case_id", "split"] + answer_key_columns(patients.columns)].rename(
        columns={"case_id": "record_id"})
    key["expected_considerations"] = ""
    key["expected_urgent_flags"] = ""
    key.to_csv(ANSWER_KEY / "synthetic_answer_key.csv", index=False)
    pd.DataFrame(gold).to_csv(ANSWER_KEY / "cdc_gold_standard.csv", index=False)

    print(f"synthetic records: {len(patients)}  cdc records: {len(cdc)}  gold rows: {len(gold)}")


if __name__ == "__main__":
    main()
