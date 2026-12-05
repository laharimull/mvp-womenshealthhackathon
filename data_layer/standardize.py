"""Apply standardization_rules.csv: unit conversions, NHANES code decoding, status logic.

Every rule lives in standardization_rules.csv; this module only reads and applies it.
Unknown units raise an error: a conversion is never guessed.
"""
from __future__ import annotations

import math
import re
from pathlib import Path

import pandas as pd

RULES_PATH = Path(__file__).resolve().parent / "standardization_rules.csv"

PRESENT = "present"
MISSING = "missing"
UNIT_UNCLEAR = "unit_unclear"
NOT_APPLICABLE = "not_applicable"
NOT_COLLECTED = "not_collected"  # CDC record from another domain: the question was never part of it
LAB_STATUSES = {PRESENT, MISSING, UNIT_UNCLEAR, NOT_APPLICABLE}
REPRO_STATUSES = {PRESENT, MISSING, NOT_APPLICABLE, NOT_COLLECTED}


def load_rules(path: Path = RULES_PATH) -> pd.DataFrame:
    return pd.read_csv(path, dtype=str, keep_default_na=False)


_RULES = load_rules()


def analytes() -> pd.DataFrame:
    """One row per lab test: name, NHANES variable, standard unit, LOINC, reference name."""
    return _RULES[_RULES.rule_type == "analyte"].reset_index(drop=True)


def analyte(test: str) -> pd.Series:
    rows = analytes()[analytes().analyte == test]
    if rows.empty:
        raise KeyError(f"No analyte rule for {test!r}")
    return rows.iloc[0]


def standard_unit(test: str) -> str:
    return analyte(test).to_value


def loinc(test: str) -> str | None:
    return analyte(test).loinc or None


def field_map() -> pd.DataFrame:
    return _RULES[_RULES.rule_type == "field_map"].reset_index(drop=True)


def normalize_unit(unit: str) -> str:
    return unit.strip().replace("µ", "u").replace("μ", "u")


def is_unclear(unit) -> bool:
    return isinstance(unit, str) and unit.strip().lower().startswith("unclear")


def is_blank(x) -> bool:
    return x is None or (isinstance(x, float) and math.isnan(x)) or (isinstance(x, str) and x.strip() == "")


def convert(test: str, value: float, unit: str) -> float:
    """Convert value from `unit` to the test's standard unit using a rule from the CSV."""
    u = normalize_unit(unit)
    conv = _RULES[(_RULES.rule_type == "unit_conversion") & (_RULES.analyte == test)
                  & (_RULES.from_value.map(normalize_unit) == u)]
    if conv.empty:
        raise ValueError(f"No conversion rule for {test} from {unit!r}; refusing to guess")
    rule = conv.iloc[0]
    factor = float(rule.factor)
    return value * factor if rule.operation == "multiply" else value / factor


def standardize_lab(test: str, value, unit_reported) -> dict:
    """Return {value, unit, unit_reported, status} for one lab value.

    - blank value             -> status missing, value/unit null
    - unit reported 'unclear' -> value kept as given, unit null, status unit_unclear
    - known unit              -> converted to the standard unit, status present
    """
    unit_reported = None if is_blank(unit_reported) else str(unit_reported)
    if is_blank(value):
        return {"value": None, "unit": None, "unit_reported": unit_reported, "status": MISSING}
    value = float(value)
    if is_unclear(unit_reported):
        return {"value": value, "unit": None, "unit_reported": unit_reported, "status": UNIT_UNCLEAR}
    if unit_reported is None:
        raise ValueError(f"{test}: value {value} has no unit; refusing to guess")
    converted = convert(test, value, unit_reported)
    return {"value": converted,"unit": standard_unit(test), "unit_reported": unit_reported, "status": PRESENT}


def decode(variable: str, code) -> str | int | None:
    """Decode an NHANES answer code to words. RHQ060 ages without a special code stay numbers."""
    if is_blank(code):
        return None
    code_str = str(int(float(code)))
    rows = _RULES[(_RULES.rule_type == "code_decode") & (_RULES.variable == variable)
                  & (_RULES.from_value == code_str)]
    if not rows.empty:
        return rows.iloc[0].to_value
    if variable == "RHQ060":
        return int(code_str)
    raise ValueError(f"Unknown code {code_str} for {variable}")


def split_list(cell) -> list[str]:
    """'Fatigue; heavy periods' -> ['Fatigue', 'heavy periods']."""
    if is_blank(cell):
        return []
    return [part.strip() for part in str(cell).split(";") if part.strip()]


# ---------- duration ----------

_UNIT_MONTHS = {"week": 12 / 52, "month": 1.0, "year": 12.0}
# Buckets: under 3 months, 3 to under 6, 6 to 12 (inclusive), over 12
DURATION_CONCEPTS = [(3, "DUR_UNDER_3MO"), (6, "DUR_3_TO_6MO"), (12.0001, "DUR_6_TO_12MO"),
                     (float("inf"), "DUR_OVER_12MO")]


def duration_months(text: str) -> float:
    """'4 months' -> 4.0, '6 weeks' -> 1.38, '2 years' -> 24.0. Anything else raises."""
    m = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*(week|month|year)s?\s*", str(text), flags=re.IGNORECASE)
    if not m:
        raise ValueError(f"Cannot read duration {text!r}")
    return float(m.group(1)) * _UNIT_MONTHS[m.group(2).lower()]


def duration_concept(text: str) -> str:
    months = duration_months(text)
    return next(cid for upper, cid in DURATION_CONCEPTS if months < upper)
