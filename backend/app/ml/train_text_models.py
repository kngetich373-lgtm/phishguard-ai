"""Train separate SMS and email phishing classifiers from public datasets.

Run from backend/:
    python -m app.ml.train_text_models --output-dir app/ml/text_models

Raw messages are downloaded into the runner cache and are not committed.
Thresholds are selected on validation data; final metrics use held-out data.
"""
from __future__ import annotations

import argparse
import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
from datasets import load_dataset
from huggingface_hub import hf_hub_download
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score, average_precision_score, brier_score_loss,
    classification_report, f1_score, precision_recall_curve,
    precision_score, recall_score, roc_auc_score,
)
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.pipeline import FeatureUnion, Pipeline

from app.ml.text_preprocessing import prepare_text

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
LOGGER = logging.getLogger("phishguard.text_training")
MODEL_VERSION = "1.0.0"
SMS_DATASET = "rasheq/scam-shield-sms"
EMAIL_DATASET = "kudzaiprichard/aura-phishing-email-corpus"
EMAIL_FILES = [
    "CEAS_08.csv", "Nazario.csv", "Nazario_5.csv", "Nigerian_5.csv",
    "Nigerian_Fraud.csv", "SpamAssasin.csv", "TREC_07.csv",
]


def _label(value):
    if isinstance(value, (int, np.integer)):
        return int(value) if int(value) in (0, 1) else None
    normalized = str(value or "").strip().lower()
    if normalized in {"safe", "ham", "legitimate", "benign", "0"}:
        return 0
    if normalized in {"scam", "smish", "smishing", "phishing", "spam", "malicious", "1"}:
        return 1
    return None


def _make_pipeline() -> Pipeline:
    features = FeatureUnion([
        ("word", TfidfVectorizer(
            analyzer="word", ngram_range=(1, 2), min_df=2,
            max_features=100_000, sublinear_tf=True, strip_accents="unicode",
            token_pattern=r"(?u)\b\w+\b",
        )),
        ("char", TfidfVectorizer(
            analyzer="char_wb", ngram_range=(3, 5), min_df=3,
            max_features=100_000, sublinear_tf=True, dtype=np.float32,
        )),
    ])
    return Pipeline([
        ("features", features),
        ("classifier", LogisticRegression(
            C=3.0, class_weight="balanced", max_iter=400,
            solver="liblinear", random_state=42,
        )),
    ])


def _select_threshold(y_true, probabilities):
    precision, recall, thresholds = precision_recall_curve(y_true, probabilities)
    if len(thresholds) == 0:
        return 0.5
    candidates = []
    for index, threshold in enumerate(thresholds):
        p, r = float(precision[index]), float(recall[index])
        f1 = (2 * p * r / (p + r)) if p + r else 0.0
        candidates.append((f1, float(threshold), p, r))
    high_precision = [item for item in candidates if item[2] >= 0.90]
    pool = high_precision or candidates
    return max(pool, key=lambda item: (item[0], item[2]))[1]


def _metrics(y_true, probabilities, threshold):
    predictions = (probabilities >= threshold).astype(int)
    report = classification_report(
        y_true, predictions, labels=[0, 1],
        target_names=["legitimate", "phishing"], output_dict=True, zero_division=0,
    )
    return {
        "rows": int(len(y_true)),
        "accuracy": round(float(accuracy_score(y_true, predictions)), 4),
        "precision_phishing": round(float(precision_score(y_true, predictions, zero_division=0)), 4),
        "recall_phishing": round(float(recall_score(y_true, predictions, zero_division=0)), 4),
        "f1_phishing": round(float(f1_score(y_true, predictions, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, probabilities)), 4) if len(set(y_true)) == 2 else None,
        "average_precision": round(float(average_precision_score(y_true, probabilities)), 4),
        "brier_score": round(float(brier_score_loss(y_true, probabilities)), 4),
        "classification_report": report,
    }


def _fit_and_save(channel, train_texts, train_labels, val_texts, val_labels,
                  test_texts, test_labels, output_dir, dataset_metadata):
    LOGGER.info("Training %s classifier with %s training rows", channel, len(train_texts))
    model = _make_pipeline()
    model.fit(train_texts, train_labels)

    positive_index = list(model.classes_).index(1)
    val_probabilities = model.predict_proba(val_texts)[:, positive_index]
    threshold = _select_threshold(val_labels, val_probabilities)
    test_probabilities = model.predict_proba(test_texts)[:, positive_index]
    metrics = _metrics(test_labels, test_probabilities, threshold)

    bundle = {
        "model": model,
        "model_name": "TF-IDF word+character LogisticRegression",
        "model_version": MODEL_VERSION,
        "channel": channel,
        "threshold": threshold,
        "positive_class": 1,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "dataset": dataset_metadata,
        "validation": {
            "rows": int(len(val_labels)),
            "threshold_selection": "best F1 among thresholds with at least 0.90 precision when available",
        },
        "test_metrics": metrics,
    }
    output_dir.mkdir(parents=True, exist_ok=True)
    artifact = output_dir / f"{channel}_text_model.joblib"
    joblib.dump(bundle, artifact, compress=3)
    summary = {key: metrics[key] for key in (
        "rows", "accuracy", "precision_phishing", "recall_phishing",
        "f1_phishing", "roc_auc", "average_precision", "brier_score",
    )}
    LOGGER.info("%s held-out test metrics: %s", channel, json.dumps(summary))
    return {
        "channel": channel,
        "artifact": artifact.name,
        "model_name": bundle["model_name"],
        "model_version": MODEL_VERSION,
        "threshold": round(float(threshold), 4),
        "dataset": dataset_metadata,
        "validation_rows": int(len(val_labels)),
        "test_metrics": metrics,
    }


def train_sms(output_dir: Path):
    dataset = load_dataset(SMS_DATASET)
    required = {"train", "validation", "test"}
    if not required.issubset(set(dataset.keys())):
        raise RuntimeError(f"{SMS_DATASET} must provide train, validation and test splits")

    def convert(split):
        texts, labels = [], []
        for row in dataset[split]:
            label = _label(row.get("label"))
            text = prepare_text(row.get("text", ""))
            if label is None or len(text) < 3:
                continue
            texts.append(text)
            labels.append(label)
        if len(set(labels)) != 2:
            raise RuntimeError(f"SMS {split} split must contain both classes")
        return texts, np.asarray(labels, dtype=int)

    train_x, train_y = convert("train")
    val_x, val_y = convert("validation")
    test_x, test_y = convert("test")
    return _fit_and_save(
        "sms", train_x, train_y, val_x, val_y, test_x, test_y, output_dir,
        {
            "id": SMS_DATASET,
            "license": "CC-BY-4.0",
            "citation": "Agarwal et al., IMC 2025; Mishra & Soni, Mendeley Data 2022",
            "notes": "English-only corpus. Validation/test safe examples are mainly personal chats, not modern service notifications.",
            "split_policy": "upstream train/validation/test; no messages or message templates cross splits",
            "rows": {"train": len(train_y), "validation": len(val_y), "test": len(test_y)},
        },
    )


def train_email(output_dir: Path):
    texts, labels, groups = [], [], []
    for filename in EMAIL_FILES:
        LOGGER.info("Downloading email source %s", filename)
        path = hf_hub_download(
            repo_id=EMAIL_DATASET, filename=filename, repo_type="dataset",
        )
        frame = load_dataset("csv", data_files=path, split="train")
        for row in frame:
            label = _label(row.get("label"))
            subject = str(row.get("subject") or "")
            body = str(row.get("body") or "")
            text = prepare_text(f"Subject: {subject} Body: {body}")
            if label is None or len(text) < 3:
                continue
            texts.append(text)
            labels.append(label)
            groups.append(filename)

    # Remove exact normalized duplicates before any split to prevent leakage.
    seen = set()
    unique_texts, unique_labels, unique_groups = [], [], []
    for text, label, group in zip(texts, labels, groups):
        key = re.sub(r"\s+", " ", text).strip()
        if key in seen:
            continue
        seen.add(key)
        unique_texts.append(text)
        unique_labels.append(label)
        unique_groups.append(group)
    texts = np.asarray(unique_texts, dtype=object)
    labels = np.asarray(unique_labels, dtype=int)
    groups = np.asarray(unique_groups, dtype=object)

    # Hold out complete source files for the final test set. This is stricter
    # than a random row split and better tests cross-corpus generalization.
    splitter = GroupShuffleSplit(n_splits=60, test_size=0.28, random_state=42)
    chosen = None
    for train_idx, test_idx in splitter.split(texts, labels, groups):
        if len(set(labels[train_idx])) == 2 and len(set(labels[test_idx])) == 2:
            test_prevalence = float(labels[test_idx].mean())
            if 0.10 <= test_prevalence <= 0.90:
                chosen = train_idx, test_idx
                break
    if chosen is None:
        raise RuntimeError("Could not create a source-held-out email test split with both labels")

    train_idx, test_idx = chosen
    x_train, y_train = texts[train_idx], labels[train_idx]
    x_test, y_test = texts[test_idx], labels[test_idx]
    x_train, x_val, y_train, y_val = train_test_split(
        x_train, y_train, test_size=0.18, random_state=42, stratify=y_train,
    )
    return _fit_and_save(
        "email", x_train.tolist(), y_train, x_val.tolist(), y_val,
        x_test.tolist(), y_test, output_dir,
        {
            "id": EMAIL_DATASET,
            "license": "CC-BY-4.0",
            "citation": "Champa, Rabbi & Zibran, Phishing Email Curated Datasets, Zenodo, DOI 10.5281/zenodo.8339691",
            "files": EMAIL_FILES,
            "deduplication": "exact normalized text duplicates removed before split",
            "split_policy": "entire source CSV files held out for final test; validation stratified from training sources",
            "rows": {
                "train": int(len(y_train)), "validation": int(len(y_val)),
                "test": int(len(y_test)),
            },
            "test_sources": sorted(set(groups[test_idx].tolist())),
            "train_sources": sorted(set(groups[train_idx].tolist())),
        },
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", type=Path, default=Path("app/ml/text_models"))
    args = parser.parse_args()

    results = [train_sms(args.output_dir), train_email(args.output_dir)]
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "model_version": MODEL_VERSION,
        "results": results,
    }
    args.output_dir.mkdir(parents=True, exist_ok=True)
    report_path = args.output_dir / "training_report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
