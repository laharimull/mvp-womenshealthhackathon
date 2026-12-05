"""Data completeness summary: per domain, each expected item with its status and, for missing or
unclear items, a plain-language line. Lines never state or imply a value (no digits at all)."""
from __future__ import annotations

NOT_COLLECTED = "not_collected"

# Domain -> expected items. Extra CDC thyroid labs are added to "thyroid" when the record has them.
DOMAINS = {
    "iron": ["Ferritin"],
    "thyroid": ["TSH", "Free T4"],
    "autoimmune_thyroid": ["TPO antibodies", "Tg antibodies"],
    "reproductive": ["period_past_12mo", "reason_no_regular_period", "age_at_last_period",
                     "ever_used_female_hormones", "hysterectomy"],
}
EXTRA_THYROID = ["Free T3", "Total T3", "Total T4", "Thyroglobulin"]

# Plain-language names, written without digits
PLAIN = {
    "Ferritin": "ferritin", "TSH": "TSH (thyroid-stimulating hormone)", "Free T4": "free thyroxine",
    "Free T3": "free triiodothyronine", "Total T3": "total triiodothyronine", "Total T4": "total thyroxine",
    "Thyroglobulin": "thyroglobulin", "TPO antibodies": "TPO (thyroid peroxidase) antibody",
    "Tg antibodies": "thyroglobulin antibody",
    "period_past_12mo": "whether you had a period in the past year",
    "reason_no_regular_period": "the reason periods stopped",
    "age_at_last_period": "age at last period",
    "ever_used_female_hormones": "use of female hormones",
    "hysterectomy": "whether you had a hysterectomy",
}


def _line(item: str, status: str, is_lab: bool) -> str | None:
    name = PLAIN[item]
    if status == "missing":
        return f"No {name} result on file" if is_lab else f"No answer on file for {name}"
    if status == "unit_unclear":
        return f"{name[0].upper()}{name[1:]} unit unclear; confirm with the lab report"
    return None


def data_completeness(record: dict) -> dict:
    labs = {b["test"]: b["status"] for b in record["biological"]}
    out = {}
    for domain, items in DOMAINS.items():
        if domain == "thyroid":
            items = items + [t for t in EXTRA_THYROID if t in labs]
        rows = []
        for item in items:
            is_lab = domain != "reproductive"
            status = labs.get(item, NOT_COLLECTED) if is_lab else record["reproductive"][item]["status"]
            rows.append({"item": item, "status": status, "line": _line(item, status, is_lab)})
        out[domain] = rows
    return out
