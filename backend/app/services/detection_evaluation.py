"""Offline, reproducible evaluation for URL, SMS, and email detection.

CSV labels are binary: legitimate or phishing. All URL sub-checks are forced
offline so benchmark runs never perform DNS, WHOIS, CT, redirect, or provider
lookups.
"""
from __future__ import annotations

import csv
from pathlib import Path
from typing import Callable, Iterable

from app.services.email_detection import score_email
from app.services.sms_detection import score_sms
from app.services.url_detection import classify_score, score_url


VALID_LABELS = {"legitimate", "phishing"}
VERDICTS = ("safe", "suspicious", "malicious", "very_malicious")


def _evaluate(
    rows: Iterable[dict[str, str]],
    required_fields: tuple[str, ...],
    scorer: Callable[[dict[str, str]], tuple[float, list[str]]],
    record_builder: Callable[[dict[str, str], str, float, str, list[str]], dict],
) -> dict:
    confusion = {
        "true_positive": 0,
        "false_positive": 0,
        "true_negative": 0,
        "false_negative": 0,
    }
    verdict_counts = {verdict: 0 for verdict in VERDICTS}
    results = []
    total = 0
    exact_zero = 0

    for line_number, row in enumerate(rows, start=2):
        label = (row.get("label") or "").strip().lower()
        missing = [field for field in required_fields if not (row.get(field) or "").strip()]
        if missing or label not in VALID_LABELS:
            raise ValueError(
                f"Invalid dataset row {line_number}: required fields {required_fields} "
                f"must be non-empty and label must be one of {sorted(VALID_LABELS)}"
            )

        score, reasons = scorer(row)
        score = max(0.0, min(100.0, float(score)))
        verdict = classify_score(score)
        predicted_phishing = score > 0
        actual_phishing = label == "phishing"

        if actual_phishing and predicted_phishing:
            confusion["true_positive"] += 1
        elif not actual_phishing and predicted_phishing:
            confusion["false_positive"] += 1
        elif not actual_phishing and not predicted_phishing:
            confusion["true_negative"] += 1
        else:
            confusion["false_negative"] += 1

        verdict_counts[verdict] += 1
        exact_zero += int(score == 0)
        total += 1
        results.append(record_builder(row, label, score, verdict, reasons))

    tp, fp = confusion["true_positive"], confusion["false_positive"]
    tn, fn = confusion["true_negative"], confusion["false_negative"]
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if precision + recall else 0.0
    accuracy = (tp + tn) / total if total else 0.0

    return {
        "total": total,
        "confusion": confusion,
        "metrics": {
            "accuracy": round(accuracy, 4),
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "false_positive_rate": round(fp / (fp + tn), 4) if fp + tn else 0.0,
            "false_negative_rate": round(fn / (fn + tp), 4) if fn + tp else 0.0,
        },
        "verdict_counts": verdict_counts,
        "exact_zero_scores": exact_zero,
        "safe_verdict_invariant": verdict_counts["safe"] == exact_zero,
        "results": results,
    }


def evaluate_rows(rows: Iterable[dict[str, str]]) -> dict:
    """Evaluate URL rows with url,label columns."""
    return _evaluate(
        rows,
        ("url",),
        lambda row: score_url(row["url"].strip(), check_domain_age=False),
        lambda row, label, score, verdict, reasons: {
            "url": row["url"].strip(), "actual": label, "score": score,
            "verdict": verdict, "reasons": reasons,
        },
    )


def evaluate_sms_rows(rows: Iterable[dict[str, str]]) -> dict:
    """Evaluate SMS rows with message,label and optional sender columns."""
    return _evaluate(
        rows,
        ("message",),
        lambda row: score_sms(
            row["message"].strip(), (row.get("sender") or "").strip() or None,
            check_live_signals=False,
        ),
        lambda row, label, score, verdict, reasons: {
            "message": row["message"].strip(), "sender": (row.get("sender") or "").strip(),
            "actual": label, "score": score, "verdict": verdict, "reasons": reasons,
        },
    )


def evaluate_email_rows(rows: Iterable[dict[str, str]]) -> dict:
    """Evaluate email rows with body,label and optional subject/sender columns."""
    return _evaluate(
        rows,
        ("body",),
        lambda row: score_email(
            (row.get("subject") or "").strip(), row["body"].strip(),
            (row.get("sender") or "").strip() or None, check_live_signals=False,
        ),
        lambda row, label, score, verdict, reasons: {
            "subject": (row.get("subject") or "").strip(), "body": row["body"].strip(),
            "sender": (row.get("sender") or "").strip(), "actual": label,
            "score": score, "verdict": verdict, "reasons": reasons,
        },
    )


def evaluate_csv(path: str | Path, scan_type: str = "url") -> dict:
    dataset_path = Path(path)
    with dataset_path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None or "label" not in reader.fieldnames:
            raise ValueError("Dataset must contain a label column")
        evaluators = {
            "url": ({"url", "label"}, evaluate_rows),
            "sms": ({"message", "label"}, evaluate_sms_rows),
            "email": ({"body", "label"}, evaluate_email_rows),
        }
        if scan_type not in evaluators:
            raise ValueError("scan_type must be one of: url, sms, email")
        required, evaluator = evaluators[scan_type]
        if not required.issubset(reader.fieldnames):
            raise ValueError(f"{scan_type} dataset must contain columns: {', '.join(sorted(required))}")
        return evaluator(reader)
