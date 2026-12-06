"""Score engine output against answer_key/cdc_gold_standard.csv.

    SCORING_ANSWER_KEY=1 python data_layer/score_cdc.py engine_output.csv [--split Development|"Held out"] [--gold PATH]

The gold standard lives in answer_key/, which only scoring may read: the scorer refuses to open it unless
SCORING_ANSWER_KEY=1 is set. The engine has no such setting and never reads answer_key/ (server/src/engine/load.ts).

Engine output uses the gold-standard columns: record_id, field, expected_value,
expected_unit, expected_status (other columns are ignored). A gold row counts as correct when:
  - status matches exactly,
  - unit matches exactly (blank = blank),
  - value matches: numbers are compared after rounding the engine value to the number of
    decimals in the gold value (half-up); text is compared exactly; blank must be blank.
A gold row with no engine row counts as wrong.
"""
from __future__ import annotations

import argparse
import os
import sys
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from pathlib import Path

import pandas as pd

GOLD_PATH = Path(__file__).resolve().parent / "answer_key" / "cdc_gold_standard.csv"
KEY = ["record_id", "field"]
COMPARED = ["expected_value", "expected_unit", "expected_status"]


def read(path) -> pd.DataFrame:
    return pd.read_csv(path, dtype=str, keep_default_na=False)


class AnswerKeyLocked(PermissionError):
    pass


def load_gold(path, env=None) -> pd.DataFrame:
    """Reads the gold standard, only when SCORING_ANSWER_KEY=1 (scoring is the one place the answer key is read)."""
    if (env if env is not None else os.environ).get("SCORING_ANSWER_KEY") != "1":
        raise AnswerKeyLocked("Scoring reads the answer key: set SCORING_ANSWER_KEY=1 to run it "
                              "(never set it for the engine)")
    return read(path)


def _decimal(text: str) -> Decimal | None:
    try:
        return Decimal(text)
    except InvalidOperation:
        return None


def value_matches(expected: str, got: str) -> bool:
    expected, got = expected.strip(), got.strip()
    exp_num = _decimal(expected) if expected else None
    if exp_num is None or not exp_num.is_finite():
        return expected == got
    got_num = _decimal(got)
    if got_num is None or not got_num.is_finite():
        return False
    places = Decimal(1).scaleb(exp_num.as_tuple().exponent)  # e.g. '102.0' -> Decimal('0.1')
    return got_num.quantize(places, rounding=ROUND_HALF_UP) == exp_num


def score(gold: pd.DataFrame, engine: pd.DataFrame) -> dict:
    missing_cols = [c for c in KEY + COMPARED if c not in engine.columns]
    if missing_cols:
        raise ValueError(f"Engine output is missing columns: {missing_cols}")
    engine = engine[KEY + COMPARED].drop_duplicates(subset=KEY, keep="first")
    merged = gold.merge(engine, on=KEY, how="left", suffixes=("", "_engine"), indicator=True)

    def row_ok(r) -> bool:
        if r["_merge"] != "both":
            return False
        return (r["expected_status"] == r["expected_status_engine"].strip()
                and r["expected_unit"] == r["expected_unit_engine"].strip()
                and value_matches(r["expected_value"], r["expected_value_engine"]))

    merged["correct"] = merged.apply(row_ok, axis=1) if len(merged) else []

    def summary(df) -> dict:
        n, k = len(df), int(df["correct"].sum())
        return {"correct": k, "total": n, "pct": 100.0 * k / n if n else 0.0}

    return {"overall": summary(merged),
            "by_domain": {d: summary(g) for d, g in merged.groupby("domain", sort=True)},
            "wrong": merged.loc[~merged["correct"], KEY + ["domain"]]}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("engine_output", help="CSV with record_id, field, expected_value, expected_unit, expected_status")
    ap.add_argument("--gold", default=GOLD_PATH)
    ap.add_argument("--split", help="Score only this split, e.g. Development or 'Held out'")
    args = ap.parse_args(argv)

    try:
        gold = load_gold(args.gold)
    except AnswerKeyLocked as e:
        ap.error(str(e))
    if args.split:
        gold = gold[gold["split"] == args.split]
        if gold.empty:
            ap.error(f"No gold rows for split {args.split!r}")
    result = score(gold, read(args.engine_output))

    o = result["overall"]
    print(f"Overall: {o['pct']:.2f}% ({o['correct']}/{o['total']})")
    for domain, s in result["by_domain"].items():
        print(f"  {domain}: {s['pct']:.2f}% ({s['correct']}/{s['total']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
