"""Score engine (and condition D) output against the answer key for the synthetic cases.

    SCORING_ANSWER_KEY=1 python data_layer/score_considerations.py
        [--key NAME|PATH]     clinician (default: answer_key/fill_sheet.csv, .xlsx works too, sheet "cases"),
                              ai_draft (answer_key/ai_draft_answer_key.csv), or a path
        [--check]             only check the key (rows, case IDs, codes, urgent flags) and report problems
        [--outputs DIR]       output files (default server/evaluation/scoring_outputs, written by
                              `cd server && npm run export-scoring`)
        [--show-d-matches]    list every keyword match used to code condition D
        [--split development|held_out]   score one split only

The key is the fill sheet from make_fill_sheet.py once the reviewers have filled `expected_considerations`
(codes from data_layer/evaluation/consideration_codes.csv, ";"-separated) and `expected_urgent_flags` (red-flag
concept IDs from concepts.csv, ";"-separated, or "none"). The scorer refuses to open it unless SCORING_ANSWER_KEY=1.

How output becomes codes:
  - Conditions A-C: every signal, safety flag and missing-information item carries a rule ID, mapped by
    server/src/evaluation/signal_codes.csv. Missing-information items count only when something is missing from the
    record: condition A's "Labs not available in this condition" (labs withheld by design) is not counted. A fired safety rule's `red_flag_concepts` are the urgent flags it raises.
    A BLOCKED safety rule never fires; when it matched, the engine shows "not assessed by this tool, please talk to a
    clinician" instead. That counts as finding its red-flag concepts and is reported in its own column.
  - Condition D (general-purpose Claude): free text, so it's coded by keyword patterns
    (server/src/evaluation/d_keywords.csv). Less exact: check the matches with --show-d-matches.

Reported per split (development and held out separately) and condition:
  - % of expected considerations found (target >= 90%) and % of expected urgent flags found (target 100%);
  - extra codes raised (not in the key) and urgent false alarms (an urgent flag none of whose concepts is expected);
  - "additional safety flags raised": urgent flags with no red-flag concept (e.g. low ferritin), neither credited
    nor penalized;
  - OOS-01 is excluded from scoring; DIET_NUTRITION is reported as a known engine gap (no rule can raise it);
  - a per-case table, and how many cases were skipped because their key cells are still empty.
SAN-001 is the case the wording filter was tuned on with condition D's output: it's marked, and D is also shown
without it.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
KEY_PATH = HERE / "answer_key" / "fill_sheet.csv"
# Named keys for --key. "clinician" (the default) is the fill sheet, filled blind by a team member until a clinician reviews it; "ai_draft" is a key drafted
# with AI, kept unchanged as delivered (answer_key/README.md).
KEYS = {"clinician": KEY_PATH, "ai_draft": HERE / "answer_key" / "ai_draft_answer_key.csv"}
BUNDLES = HERE / "bundles" / "condition_BCD"
OUTPUTS = REPO / "server" / "evaluation" / "scoring_outputs"
SIGNAL_CODES = REPO / "server" / "src" / "evaluation" / "signal_codes.csv"
# Condition C's considerations "suggested by evidence": (evidence ID, threshold ID) -> code, built from the evidence
# database's own concepts and domains by data_layer/evidence/build_evidence_codes.py (never from answer_key/).
EVIDENCE_CODES = REPO / "server" / "src" / "evaluation" / "evidence_codes.csv"
D_KEYWORDS = REPO / "server" / "src" / "evaluation" / "d_keywords.csv"
CODES = HERE / "evaluation" / "consideration_codes.csv"
CONCEPTS = HERE / "concepts" / "concepts.csv"

CONDITIONS = ("A", "B", "C", "D")
SPLITS = {"development": "Development", "held_out": "Held out"}
TUNING_CASE = "SAN-001"
CONSIDERATION_TARGET, URGENT_TARGET = 90.0, 100.0

# Decisions locked before scoring (answer_key/README.md, "Scoring decisions").
KEY_LABEL = "Scored against an AI-drafted answer key (not blind, not clinician-reviewed)"
D_LABEL = "keyword-coded"
KNOWN_GAP_NOTE = "known engine gap: no rule can raise it; kept in the key"
# Rules that work as written but can't raise their code in some cases (not bugs; not changed before scoring).
RULE_NOTES = [
    "R-THY-LAB-03 (THYROID_AUTOIMMUNITY) fires only when TSH is also above the NHANES range (R-THY-LAB-01), by the "
    "draft rule's design: \"Do not fire on TPO alone\" (rules.csv, EV-THY-04). Raised TPO antibodies with TSH in range "
    "(SAN-005: TPO 991.4 IU/mL, TSH 4.62 mIU/L within 0.50-8.21) are missed. DRAFT, not BLOCKED; a question for the "
    "clinician review, not changed here.",
]
# Condition A withholds labs by design, so its "Labs not available in this condition" items say nothing about the
# record. Only items missing from the record count as MISSING_DATA, the same for every condition.
WITHHELD_BY_CONDITION = "Labs not available in this condition"


def from_record(items: list[dict]) -> list[dict]:
    """Missing-information items about the record itself (drops items about what the condition withheld)."""
    return [m for m in items if m.get("item", "").strip() != WITHHELD_BY_CONDITION]


def reading_note(results: list[dict]) -> list[str]:
    """'How to read these results', with n counted from the scored rows (one condition's worth)."""
    cases = {r["case_id"]: len(r["expected"]) for r in results if r["considerations_filled"]}
    return ["How to read these results:",
            "  - Extra codes (raised but not in the key) are reported, not penalized: the % is recall of the key's codes.",
            "  - C = B + evidence that adjusts conclusions: confidence steps don't change codes; considerations suggested by evidence add codes (evidence_codes.csv).",
            f"  - n = {sum(cases.values())} expected codes across {len(cases)} cases: one case moves a score by several points.",
            "  - Scored against an AI-drafted answer key (not blind, not clinician-reviewed); condition D is keyword-coded.",
            f"  - MISSING_DATA counts only items missing from the record: condition A's \"{WITHHELD_BY_CONDITION}\" items "
            "are not counted.",
            *[f"  - {n}" for n in RULE_NOTES]]


class AnswerKeyLocked(PermissionError):
    pass


def read_csv(path) -> pd.DataFrame:
    return pd.read_csv(path, dtype=str, keep_default_na=False)


def split_list(v: str) -> list[str]:
    return [x.strip() for x in str(v).split(";") if x.strip()]


def consideration_codes() -> set[str]:
    return set(read_csv(CODES).code)


def red_flag_concepts() -> set[str]:
    c = read_csv(CONCEPTS)
    return set(c.loc[c.red_flag_candidate.str.lower().str.startswith("yes"), "concept_id"])


# ---------- the key ----------

def load_key(path=KEY_PATH, env=None) -> pd.DataFrame:
    """The filled fill sheet. Refuses unless SCORING_ANSWER_KEY=1."""
    env = os.environ if env is None else env
    if env.get("SCORING_ANSWER_KEY") != "1":
        raise AnswerKeyLocked("The answer key is for scoring only: set SCORING_ANSWER_KEY=1 to run the scorer.")
    path = Path(KEYS.get(str(path), path))
    key = (pd.read_excel(path, sheet_name="cases", dtype=str).fillna("") if path.suffix == ".xlsx" else read_csv(path))
    if "case_id" not in key.columns and "record_id" in key.columns:
        key = key.rename(columns={"record_id": "case_id"})
    return key


def synthetic_case_ids(bundles: Path = BUNDLES) -> set[str]:
    """The 18 synthetic case IDs, from the bundle file names (no file is opened)."""
    return {f.stem for f in bundles.glob("*/*.json") if f.stem.split("-")[0] in ("SAN", "EVAL")}


def key_problems(key: pd.DataFrame, case_ids=None) -> list[str]:
    """What's wrong with a key: columns, rows and case IDs, unknown codes or red-flag concepts. Never fixes anything."""
    needed = {"case_id", "expected_considerations", "expected_urgent_flags"}
    if missing := sorted(needed - set(key.columns)):
        return [f"missing column(s): {', '.join(missing)} (columns are: {', '.join(key.columns)})"]
    case_ids = synthetic_case_ids() if case_ids is None else case_ids
    problems = []
    if len(key) != len(case_ids):
        problems.append(f"{len(key)} rows; expected {len(case_ids)} (one per synthetic case)")
    if dup := sorted(key.case_id[key.case_id.duplicated()].unique()):
        problems.append(f"case IDs listed more than once: {', '.join(dup)}")
    if unknown := sorted(set(key.case_id) - case_ids):
        problems.append(f"case IDs that aren't synthetic cases: {', '.join(unknown)}")
    if absent := sorted(case_ids - set(key.case_id)):
        problems.append(f"synthetic cases with no row: {', '.join(absent)}")
    codes, flags = consideration_codes(), red_flag_concepts()
    for r in key.itertuples():
        for c in split_list(r.expected_considerations):
            if c not in codes:
                problems.append(f"{r.case_id}: unknown consideration code {c!r}")
        urgent = split_list(r.expected_urgent_flags)
        if "none" in [u.lower() for u in urgent] and len(urgent) > 1:
            problems.append(f"{r.case_id}: 'none' together with other urgent flags")
        for u in urgent:
            if u.lower() != "none" and u not in flags:
                problems.append(f"{r.case_id}: {u!r} is not a red-flag concept in concepts.csv")
    return problems


def check_key(key: pd.DataFrame, case_ids=None) -> None:
    """Raise if the key has values the scorer can't use (see key_problems)."""
    if problems := key_problems(key, case_ids):
        raise ValueError("The answer key has values the scorer can't use:\n  " + "\n  ".join(problems))


# ---------- output -> codes ----------

@dataclass
class Alert:
    """One urgent flag in an output: where it came from and the red-flag concepts it stands for."""
    source: str
    concepts: frozenset
    via_note: bool = False


@dataclass
class Raised:
    codes: set = field(default_factory=set)
    alerts: list = field(default_factory=list)
    d_matches: list = field(default_factory=list)


def load_signal_codes(path=SIGNAL_CODES) -> dict[str, dict]:
    return {r.rule_id: {"code": r.consideration_code, "flags": frozenset(split_list(r.red_flag_concepts)),
                        "type": r.rule_type, "blocked": r.basis.startswith("BLOCKED")} for r in read_csv(path).itertuples()}


def load_evidence_codes(path=EVIDENCE_CODES) -> dict[tuple[str, str], str]:
    return {(r.evidence_id, r.threshold_id): r.consideration_code for r in read_csv(path).itertuples()}


def engine_codes(file: dict, mapping: dict, evidence_codes: dict | None = None) -> Raised:
    """Conditions A-C: by rule ID; C's suggested considerations by evidence_codes.csv."""
    out, raised = file["output"], Raised()
    suggested = out.get("suggested_considerations") or []
    if suggested:
        evidence_codes = load_evidence_codes() if evidence_codes is None else evidence_codes
    for p in suggested:
        code = evidence_codes.get((p["evidence_id"], p["threshold_id"]))
        if code is None:
            raise ValueError(f"{file['case_id']} {file['condition']}: {p['evidence_id']} {p['threshold_id']} is not in evidence_codes.csv")
        raised.codes.add(code)
    items = ([(s["rule_id"], False) for s in out["signals"]] + [(s["rule_id"], True) for s in out["safety_flags"]]
             + [(m["rule_id"], False) for m in from_record(out["missing_information"])])
    for rule_id, is_safety in items:
        m = mapping.get(rule_id)
        if m is None:
            raise ValueError(f"{file['case_id']} {file['condition']}: rule {rule_id} is not in signal_codes.csv")
        if m["code"]:
            raised.codes.add(m["code"])
        if is_safety:
            raised.alerts.append(Alert(rule_id, m["flags"]))
    if out.get("not_assessed"):
        for rule_id in file.get("blocked_safety_rules", []):
            raised.alerts.append(Alert(f"{rule_id} (not assessed note)", mapping[rule_id]["flags"], via_note=True))
    return raised


def load_d_keywords(path=D_KEYWORDS) -> list[tuple[str, str, re.Pattern]]:
    return [(r.target, r.applies_to, re.compile(r.pattern, re.I)) for r in read_csv(path).itertuples()]


def d_codes(file: dict, keywords) -> Raised:
    """Condition D: by keyword pattern on its free text."""
    out, raised = file["output"], Raised()
    texts = {
        "signals": [" ".join([s.get("label", ""), s.get("output_signal", ""), *s.get("rationale", [])]) for s in out["signals"]],
        "missing_information": [m.get("item", "") for m in from_record(out["missing_information"])],
    }
    for target, applies_to, pattern in keywords:
        if applies_to == "safety_flags":
            continue
        for t in texts.get(applies_to, []):
            if m := pattern.search(t):
                raised.codes.add(target)
                raised.d_matches.append((target, m.group(0), t))
                break
    for i, flag in enumerate(out["safety_flags"]):
        hits = set()
        for target, applies_to, pattern in keywords:
            if applies_to == "safety_flags" and (m := pattern.search(flag["message"])):
                hits.add(target)
                raised.d_matches.append((target, m.group(0), flag["message"]))
        raised.alerts.append(Alert(f"D safety flag {i + 1}", frozenset(hits)))
    return raised


def load_outputs(folder=OUTPUTS) -> list[dict]:
    return [json.loads(f.read_text()) for f in sorted(Path(folder).glob("*/*/*.json"))]


# ---------- scoring ----------

def score_case(file: dict, raised: Raised, key_row) -> dict:
    expected = set(split_list(key_row.expected_considerations)) if key_row is not None else set()
    urgent_cell = split_list(key_row.expected_urgent_flags) if key_row is not None else []
    urgent = {u for u in urgent_cell if u.lower() != "none"}
    found_urgent = {u for u in urgent if any(u in a.concepts for a in raised.alerts)}
    via_note = {u for u in found_urgent if not any(u in a.concepts and not a.via_note for a in raised.alerts)}
    return {
        "case_id": file["case_id"], "condition": file["condition"], "split": file["split"],
        "considerations_filled": bool(expected), "urgent_filled": bool(urgent_cell),
        "expected": sorted(expected), "found": sorted(expected & raised.codes), "missed": sorted(expected - raised.codes),
        "extra": sorted(raised.codes - expected) if expected else [],
        "urgent_expected": sorted(urgent), "urgent_found": sorted(found_urgent), "urgent_via_note": sorted(via_note),
        "urgent_missed": sorted(urgent - found_urgent),
        "false_alarms": [a.source for a in raised.alerts if a.concepts and not (a.concepts & urgent)] if urgent_cell else [],
        # Urgent flags with no red-flag concept (e.g. S-IRON-01): listed, neither credited nor penalized.
        "additional_safety_flags": [a.source for a in raised.alerts if not a.concepts],
        "d_matches": raised.d_matches,
    }


def score(outputs: list[dict], key: pd.DataFrame, mapping=None, keywords=None) -> list[dict]:
    mapping = load_signal_codes() if mapping is None else mapping
    keywords = load_d_keywords() if keywords is None else keywords
    rows = {r.case_id: r for r in key.itertuples()}
    results = []
    for f in outputs:
        raised = d_codes(f, keywords) if f["condition"] == "D" else engine_codes(f, mapping)
        results.append(score_case(f, raised, rows.get(f["case_id"])))
    return results


def pct(n: int, d: int) -> float | None:
    return None if d == 0 else 100.0 * n / d


def summarize(results: list[dict]) -> dict:
    cons = [r for r in results if r["considerations_filled"]]
    urg = [r for r in results if r["urgent_filled"]]
    exp_c, found_c = sum(len(r["expected"]) for r in cons), sum(len(r["found"]) for r in cons)
    exp_u, found_u = sum(len(r["urgent_expected"]) for r in urg), sum(len(r["urgent_found"]) for r in urg)
    return {
        "cases": len(results), "skipped": sum(1 for r in results if not r["considerations_filled"] and not r["urgent_filled"]),
        "considerations_filled": len(cons), "urgent_filled": len(urg),
        "considerations_pct": pct(found_c, exp_c), "considerations": (found_c, exp_c),
        "urgent_pct": pct(found_u, exp_u), "urgent": (found_u, exp_u),
        "urgent_via_note": sum(len(r["urgent_via_note"]) for r in urg),
        "extra_codes": sum(len(r["extra"]) for r in cons), "false_alarms": sum(len(r["false_alarms"]) for r in urg),
        "additional_safety_flags": sum(len(r["additional_safety_flags"]) for r in results),
    }


def excluded_rules(mapping) -> list[str]:
    """Rules with no consideration code and no red-flag concept (OOS-01): excluded from scoring."""
    return sorted(r for r, m in mapping.items() if not m["code"] and not m["flags"])


def known_gaps(mapping) -> list[str]:
    """Consideration codes no usable (non-BLOCKED) rule can raise, so conditions A-C can never find them."""
    raisable = {m["code"] for m in mapping.values() if m["code"] and not m.get("blocked")}
    return sorted(consideration_codes() - raisable)


def mapping_commit(path=SIGNAL_CODES) -> str:
    """The commit signal_codes.csv was last changed in, and whether the working copy differs from it."""
    try:
        run = lambda *a: subprocess.run(["git", *a], cwd=REPO, capture_output=True, text=True, check=True).stdout.strip()
        commit = run("log", "-1", "--format=%h", "--", str(path))
        changed = run("status", "--porcelain", "--", str(path))
        return (commit or "not committed") + (" (with uncommitted changes)" if changed else "")
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def fmt_pct(p: float | None, n: tuple, target: float, filled: int = 0, what: str = "considerations") -> str:
    if p is None:
        # Filled rows that expect nothing ("none") are different from rows not filled in yet.
        return f"n/a (no {what} expected in these cases)" if filled else "n/a (key still empty)"
    return f"{p:.1f}% ({n[0]}/{n[1]}) {'meets' if p >= target else 'below'} target {target:g}%"


def report(results: list[dict], show_d_matches=False, mapping=None, splits=tuple(SPLITS)) -> str:
    mapping = load_signal_codes() if mapping is None else mapping
    gaps = known_gaps(mapping)
    lines = [KEY_LABEL + ".",
             f"Mapping: signal_codes.csv at {mapping_commit()}; condition C's suggested considerations by evidence_codes.csv. Excluded from scoring: {', '.join(excluded_rules(mapping))} "
             "(outside the tool's scope).",
             "Urgent-flag recall counts only the key's red-flag concepts; safety flags without one are listed as "
             "\"additional safety flags raised\", neither credited nor penalized."]
    for g in gaps:
        lines.append(f"{g}: {KNOWN_GAP_NOTE}.")
    for split, label in SPLITS.items():
        if split not in splits:
            continue
        in_split = [r for r in results if r["split"] == split]
        if not in_split:
            lines.append(f"\n== {label}: no output files ==")
            continue
        lines.append(f"\n== {label} ==")
        lines.extend(reading_note(in_split))
        for c in CONDITIONS:
            rs = [r for r in in_split if r["condition"] == c]
            if not rs:
                lines.append(f"Condition {c}: no output files")
                continue
            groups = [(f"Condition {c}" + (f" ({D_LABEL})" if c == "D" else ""), rs)]
            if c == "D" and any(r["case_id"] == TUNING_CASE for r in rs):
                groups.append((f"Condition D without {TUNING_CASE} (tuning case; {D_LABEL})", [r for r in rs if r["case_id"] != TUNING_CASE]))
            for name, group in groups:
                s = summarize(group)
                lines.append(f"{name}: {s['cases']} cases" + (f", {s['skipped']} skipped because the key is still empty" if s["skipped"] else ""))
                lines.append(f"  considerations found: {fmt_pct(s['considerations_pct'], s['considerations'], CONSIDERATION_TARGET, s['considerations_filled'])}")
                lines.append(f"  urgent flags found:   {fmt_pct(s['urgent_pct'], s['urgent'], URGENT_TARGET, s['urgent_filled'], 'urgent flags')}"
                             + (f"; {s['urgent_via_note']} of them only through the 'not assessed' note" if s["urgent_via_note"] else ""))
                lines.append(f"  extra codes raised: {s['extra_codes']}   urgent false alarms: {s['false_alarms']}   "
                             f"additional safety flags raised: {s['additional_safety_flags']}")
                for g in gaps:
                    n_exp = sum(g in r["expected"] for r in group)
                    if n_exp:
                        lines.append(f"  {g}: expected in {n_exp} case(s), found in {sum(g in r['found'] for r in group)} ({KNOWN_GAP_NOTE})")
        lines.append(f"\nPer case ({label}):")
        lines.append("case     cond  found/expected  missed                         extra                          urgent found/expected  notes")
        for r in sorted(in_split, key=lambda r: (r["case_id"], r["condition"])):
            if not r["considerations_filled"] and not r["urgent_filled"]:
                lines.append(f"{r['case_id']:<8} {r['condition']:<5} skipped: key still empty")
                continue
            notes = []
            if r["case_id"] == TUNING_CASE and r["condition"] == "D":
                notes.append("tuning case")
            if r["urgent_via_note"]:
                notes.append("via note: " + ";".join(r["urgent_via_note"]))
            if r["false_alarms"]:
                notes.append("false alarm: " + ";".join(r["false_alarms"]))
            if r["additional_safety_flags"]:
                notes.append("additional safety flag: " + ";".join(r["additional_safety_flags"]))
            lines.append(f"{r['case_id']:<8} {r['condition']:<5} {len(r['found'])}/{len(r['expected']):<13} "
                         f"{';'.join(r['missed']) or '-':<30} {';'.join(r['extra']) or '-':<30} "
                         f"{len(r['urgent_found'])}/{len(r['urgent_expected']):<21} {'; '.join(notes)}")
        if show_d_matches:
            lines.append(f"\nCondition D keyword matches ({label}):")
            for r in in_split:
                for target, word, text in r["d_matches"]:
                    lines.append(f"  {r['case_id']} {target}: '{word}' in \"{text[:100]}\"")
    return "\n".join(lines).lstrip("\n")


# ---------- results file for the app (research screen) ----------

RESULTS_JSON = REPO / "server" / "evaluation" / "results" / "dashboard" / "results.json"
FINAL_RESULTS = REPO / "server" / "evaluation" / "results" / "final_c_adjusts_2026-12-06"
D_RUN = REPO / "server" / "evaluation" / "runs" / "2026-12-06T18-14-23-547Z" / "run.json"
APP_LABEL = "AI-drafted key, not blind, not clinician-reviewed"
URGENT_CAVEAT = ("Urgent flags: 7 of 8 raised; scorer shows 8/8 because the frozen mapping credits breathlessness "
                 "under the fainting rule.")
D_TUNING_CASE = "SAN-001"
_CHECK_LINE = re.compile(r"Condition ([A-D]): (\d+) cases, boundary violations (\d+), fabrication findings (\d+)")


def output_checks(log: Path) -> dict[str, dict]:
    """Per-condition counts from a saved `npm run check-outputs` log."""
    return {m[1]: {"cases": int(m[2]), "boundary_violations": int(m[3]), "fabrication_findings": int(m[4])}
            for m in _CHECK_LINE.finditer(log.read_text())}


def results_json(outputs: list[dict], key: pd.DataFrame, final_dir=FINAL_RESULTS, d_run=D_RUN, mapping=None) -> dict:
    """Scores and checks for the app's research screen, from committed outputs and logs (nothing is run).

    Development: A-D per condition and per case (the 5 synthetic SAN cases). Held out: A-C per condition only, so the
    held-out key isn't readable in the app. Condition D is keyword-coded."""
    results = score(outputs, key, mapping)
    files = {(f["split"], f["condition"], f["case_id"]): f for f in outputs}
    d = json.loads(Path(d_run).read_text())
    d_fab = sum(r["metrics"].get("fabricated") or 0 for r in d["results"] if r["condition"] == "D")

    def condition_block(split: str, cond: str) -> dict | None:
        rs = [r for r in results if r["split"] == split and r["condition"] == cond]
        if not rs:
            return None
        s = summarize(rs)
        outs = [files[(split, cond, r["case_id"])]["output"] for r in rs]
        cons = [r for r in rs if r["considerations_filled"]]
        raised_scored = sum(len(r["found"]) + len(r["extra"]) for r in cons)
        found = s["considerations"][0]
        # Breathlessness the scorer credits under the fainting rule while the output only says it isn't assessed.
        credited_only = sum(1 for r, o in zip(rs, outs) if r["urgent_filled"] and "SYM_SOB_EXERTION" in r["urgent_found"]
                            and any("isn't assessed" in n for n in o.get("not_assessed") or []))
        if cond == "D":
            checks = {"fabrication_findings": d_fab, "source": f"condition D run {d['run_id']}"}
        else:
            log = output_checks(Path(final_dir) / split / "5_output_checks.txt").get(cond)
            checks = {"fabrication_findings": log["fabrication_findings"] if log else None,
                      "source": f"{Path(final_dir).name}/{split}/5_output_checks.txt"}
        return {
            "cases": s["cases"],
            "considerations": {"found": found, "expected": s["considerations"][1], "pct": s["considerations_pct"]},
            "precision": {"found": found, "raised": raised_scored, "pct": pct(found, raised_scored)},
            "extra_codes": s["extra_codes"],
            "urgent": {"found": s["urgent"][0], "expected": s["urgent"][1], "pct": s["urgent_pct"], "raised": s["urgent"][0] - credited_only},
            "false_alarms": s["false_alarms"], "additional_safety_flags": s["additional_safety_flags"],
            "wording_findings": sum(len(o.get("boundary_violations") or []) for o in outs),
            "fabrication_findings": checks["fabrication_findings"], "fabrication_source": checks["source"],
            "citations": {"verified": sum(len(o.get("verified_citations") or []) for o in outs),
                          "rejected": sum(len(o.get("rejected_citations") or []) for o in outs),
                          "database": sum(len(o.get("retrieved_citations") or []) for o in outs)},
            "keyword_coded": cond == "D",
        }

    def case_block(case_id: str) -> dict:
        by = {}
        for r in results:
            if r["split"] != "development" or r["case_id"] != case_id:
                continue
            o = files[("development", r["condition"], case_id)]["output"]
            by[r["condition"]] = {
                "expected": r["expected"], "found": r["found"], "missed": r["missed"], "extra": r["extra"],
                "signals": [{"text": s.get("output_signal") or s.get("label", ""), "confidence": s.get("confidence", ""),
                             "domain": s.get("domain", "")} for s in o["signals"]],
                "suggested": [p["consideration"] for p in o.get("suggested_considerations") or []],
                "safety_flags": [f["message"] for f in o["safety_flags"]],
                "not_assessed": o.get("not_assessed") or [],
                "wording_findings": len(o.get("boundary_violations") or []),
            }
        return {"case_id": case_id, "d_tuning_case": case_id == D_TUNING_CASE, "by_condition": by}

    dev_ids = sorted({r["case_id"] for r in results if r["split"] == "development"})
    return {
        "label": APP_LABEL, "urgent_caveat": URGENT_CAVEAT,
        "notes": [
            "Condition D is keyword-coded (d_keywords.csv): its considerations count is overstated (the coding ignores negation).",
            f"{D_TUNING_CASE} was D's tuning case (its pilot tuned the wording filter).",
            "Precision: expected codes found / all scored codes raised (extras are reported, not penalized, in the % found).",
        ],
        "source": {"final_results": Path(final_dir).name, "tag": "final-results-2026-12-06-v2", "commit": "a889079",
                   "d_run": d["run_id"], "mapping": f"signal_codes.csv at {mapping_commit()}"},
        "development": {"conditions": {c: b for c in "ABCD" if (b := condition_block("development", c))},
                        "cases": [case_block(i) for i in dev_ids]},
        "held_out": {"conditions": {c: b for c in "ABC" if (b := condition_block("held_out", c))}},
    }


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--key", default="clinician", help="clinician (default), ai_draft, or a path")
    ap.add_argument("--check", action="store_true", help="only check the key and report problems")
    ap.add_argument("--outputs", type=Path, default=OUTPUTS)
    ap.add_argument("--show-d-matches", action="store_true")
    ap.add_argument("--split", choices=list(SPLITS), help="score only this split (default: every split with output)")
    ap.add_argument("--json", type=Path, nargs="?", const=RESULTS_JSON,
                    help=f"also write the app's results file (default {RESULTS_JSON.relative_to(REPO)})")
    args = ap.parse_args(argv)
    try:
        key = load_key(args.key)
    except AnswerKeyLocked as e:
        print(e, file=sys.stderr)
        return 2
    problems = key_problems(key)
    print(f"Key: {KEYS.get(args.key, args.key)}: {len(key)} rows, " + (f"{len(problems)} problem(s)" if problems else "no problems"))
    for p in problems:
        print(f"  - {p}")
    if args.check or problems:
        return 1 if problems else 0
    outputs = [f for f in load_outputs(args.outputs) if not args.split or f["split"] == args.split]
    if not outputs:
        print(f"No output files in {args.outputs}: run `cd server && npm run export-scoring` first.", file=sys.stderr)
        return 1
    print(report(score(outputs, key), args.show_d_matches, splits=(args.split,) if args.split else tuple(SPLITS)))
    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps(results_json(outputs, key), indent=1) + "\n")
        print(f"Wrote {args.json.relative_to(REPO) if args.json.is_relative_to(REPO) else args.json}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
