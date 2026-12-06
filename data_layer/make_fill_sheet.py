"""Make the answer-key fill sheet, filled blind by a team member (clinician review is the next step).

    python data_layer/make_fill_sheet.py           writes answer_key/fill_sheet.csv (and fill_sheet.xlsx if openpyxl
                                                   is installed); refuses if either already exists
    python data_layer/make_fill_sheet.py --force   overwrite (this throws away anything already filled in)

One row per synthetic case (SAN-*, EVAL-*), built only from the condition B-D bundles: what the case says (age,
life stage, her own words, labs, reproductive answers) and four empty columns for the reviewers to fill. Nothing
from the engine, the rules or the answer key goes in: no rule IDs, engine output, scenario intent or urgent flag.
This script never opens anything in answer_key/; it only checks whether the sheet already exists.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
BUNDLES = HERE / "bundles" / "condition_BCD"
ANSWER_KEY = HERE / "answer_key"
CODES = HERE / "evaluation" / "consideration_codes.csv"
CONCEPTS = HERE / "concepts" / "concepts.csv"

SPLITS = ("development", "held_out")
LABS = ["Ferritin", "TSH", "Free T4", "TPO antibodies", "Tg antibodies"]
REPRO = ["period_past_12mo", "reason_no_regular_period", "age_at_last_period", "ever_used_female_hormones", "hysterectomy"]
FILL_COLUMNS = ["expected_considerations", "expected_urgent_flags", "reviewer", "notes"]


def lab_key(test: str) -> str:
    return test.lower().replace(" ", "_")


CASE_COLUMNS = (["case_id", "split", "age", "life_stage", "hair_concern", "duration", "symptoms", "history",
                 "prior_care", "referral_status"]
                + [f"{lab_key(t)}_{part}" for t in LABS for part in ("value", "unit", "status")]
                + REPRO)
COLUMNS = CASE_COLUMNS + FILL_COLUMNS


def text(v) -> str:
    return "" if v is None else str(v)


def case_row(bundle: dict, split: str) -> dict:
    p, r = bundle["patient"], bundle["patient_reported"]
    row = {"case_id": bundle["record_id"], "split": split, "age": text(p.get("age")),
           "life_stage": text(p.get("life_stage")), "hair_concern": text(r.get("hair_concern")),
           "duration": text(r.get("duration")), "symptoms": "; ".join(r.get("symptoms") or []),
           "history": "; ".join(r.get("history") or []), "prior_care": text(r.get("prior_care")),
           "referral_status": text(r.get("referral_status"))}
    labs = {lab["test"]: lab for lab in bundle.get("biological") or []}
    for t in LABS:
        lab = labs.get(t, {})
        row[f"{lab_key(t)}_value"] = text(lab.get("value"))
        row[f"{lab_key(t)}_unit"] = text(lab.get("unit"))
        row[f"{lab_key(t)}_status"] = text(lab.get("status", "missing"))
    repro = bundle.get("reproductive") or {}
    for f in REPRO:
        v = repro.get(f, {})
        row[f] = text(v.get("value")) if v.get("status") == "present" else text(v.get("status"))
    row.update({c: "" for c in FILL_COLUMNS})
    return row


def build_sheet(bundles: Path = BUNDLES) -> pd.DataFrame:
    rows = []
    for split in SPLITS:
        for f in sorted((bundles / split).glob("*.json")):
            if f.stem.split("-")[0] in ("SAN", "EVAL"):
                rows.append(case_row(json.loads(f.read_text()), split))
    return pd.DataFrame(rows, columns=COLUMNS)


def red_flag_ids(concepts: Path = CONCEPTS) -> list[str]:
    c = pd.read_csv(concepts, dtype=str, keep_default_na=False)
    return list(c.loc[c.red_flag_candidate.str.lower().str.startswith("yes"), "concept_id"])


def write_xlsx(sheet: pd.DataFrame, target: Path) -> bool:
    """The same sheet as .xlsx, with dropdowns listing the allowed values. Needs openpyxl (optional)."""
    try:
        from openpyxl.worksheet.datavalidation import DataValidation
    except ImportError:
        return False
    codes = pd.read_csv(CODES, dtype=str)
    flags = red_flag_ids()
    with pd.ExcelWriter(target, engine="openpyxl") as xl:
        sheet.to_excel(xl, sheet_name="cases", index=False)
        lists = pd.DataFrame({"consideration_code": pd.Series(list(codes.code)),
                              "description": pd.Series(list(codes.description)),
                              "urgent_flag": pd.Series(flags + ["none"])})
        lists.to_excel(xl, sheet_name="allowed values", index=False)
        ws = xl.sheets["cases"]
        n = len(sheet) + 1
        # Dropdowns suggest one value; several codes can still be typed, separated by ";" (no error on typing).
        for col, ref in (("expected_considerations", f"'allowed values'!$A$2:$A${len(codes) + 1}"),
                         ("expected_urgent_flags", f"'allowed values'!$C$2:$C${len(flags) + 2}")):
            letter = ws.cell(row=1, column=sheet.columns.get_loc(col) + 1).column_letter
            dv = DataValidation(type="list", formula1=ref, allow_blank=True, showErrorMessage=False)
            dv.add(f"{letter}2:{letter}{n}")
            ws.add_data_validation(dv)
        ws.freeze_panes = "B2"
    return True


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--force", action="store_true", help="overwrite an existing fill sheet (loses what was filled in)")
    ap.add_argument("--out", type=Path, default=ANSWER_KEY, help="folder to write to (default: answer_key/)")
    args = ap.parse_args(argv)
    csv_path, xlsx_path = args.out / "fill_sheet.csv", args.out / "fill_sheet.xlsx"
    existing = [p.name for p in (csv_path, xlsx_path) if p.exists()]
    if existing and not args.force:
        raise SystemExit(f"{', '.join(existing)} already exists in {args.out}; not overwriting what may be filled in. "
                         "Use --force to start over.")
    sheet = build_sheet()
    args.out.mkdir(parents=True, exist_ok=True)
    sheet.to_csv(csv_path, index=False)
    made_xlsx = write_xlsx(sheet, xlsx_path)
    print(f"Wrote {len(sheet)} cases to {csv_path.name}" + (f" and {xlsx_path.name}" if made_xlsx else
                                                            " (no .xlsx: openpyxl is not installed)"))


if __name__ == "__main__":
    main()
