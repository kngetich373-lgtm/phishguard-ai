"""Offline, reproducible evaluation for the URL heuristic detector.

CSV format: url,label where label is legitimate or phishing.
This evaluator never performs WHOIS, DNS, CT, redirect, or provider lookups.
"""
from __future__ import annotations

import csv
from pathlib import Path
from typing import Iterable

from app.services.url_detection import score_url


VALID_LABELS = {"legitimate", "phishing"}


def evaluate_rows(rows: Iterable[dict[str, str]]) -> dict:
    confusion = {
        "true_positive": 0,
        "false_positive": 0,
        "true_negative": 0,
        "false_negative": 0,
    }
    verdict_counts = {
        "safe": 0,
        "suspicious": 0,
        "malicious": 0,
        "very_malicious": 0,
    }
    per_row = []
    total = 0
    exact_zero = 0

    for line_number, row in enumerate(rows, start=2):
        url = (row.get("url") or "").strip()
        label = (row.get("label") or "").strip().lower()
        if not url or label not in VALID_LABELS:
            raise ValueError(
                f"Invalid dataset row {line_number}: url is required and label "
                "must be legitimate or phishing"
            )

        score, reasons = score_url(url, check_domain_age=False)
        verdict = (
            "safe" if score == 0 else
            "very_malicious" if score >= 85 else
            "malicious" if score >= 65 else
            "suspicious"
        )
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
        per_row.append({
            "url": url,
            "actual": label,
            "score": score,
            "verdict": verdict,
            "reasons": reasons,
        })

    tp = confusion["true_positive"]
    fp = confusion["false_positive"]
    tn = confusion["true_negative"]
    fn = confusion["false_negative"]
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
        "results": per_row,
    }


def evaluate_csv(path: str | Path) -> dict:
    dataset_path = Path(path)
    with dataset_path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None or not {"url", "label"}.issubset(reader.fieldnames):
            raise ValueError("Dataset must contain url and label columns")
        return evaluate_rows(reader)
