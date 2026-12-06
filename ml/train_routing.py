"""Train and export the civic routing classifier from the NYC 311 Kaggle ZIP."""
import argparse
from collections import Counter
import csv
from hashlib import file_digest
import io
import json
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_recall_fscore_support
from sklearn.model_selection import StratifiedGroupKFold

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://www.kaggle.com/datasets/samyakrajbayar/nyc-311-service-requests"
VERSION = "311-tfidf-logreg-v3"
HOLDOUT_START = "2026-11-18"
ROUTING = {
    "Roads": {"Street Condition", "Sidewalk Condition", "Highway Condition", "Curb Condition", "Traffic Signal Condition", "Traffic"},
    "Sanitation": {"Dirty Condition", "Illegal Dumping", "Missed Collection", "Street Sweeping Complaint", "Residential Disposal Complaint", "Litter Basket Request"},
    "Streetlights": {"Street Light Condition"},
    "Water": {"Water Maintenance", "Sewer Maintenance", "Water Conservation", "WATER LEAK", "PLUMBING", "Plumbing"},
    "Parks": {"Maintenance or Facility", "Damaged Tree", "Overgrown Tree/Branches", "Dead/Dying Tree", "Animal in a Park", "Illegal Tree Damage", "Violation of Park Rules"},
}


def features(text):
    words = re.findall("[a-z0-9]+", text.lower())
    for word in words:
        yield "w:" + word
        framed = "^" + word + "$"
        for i in range(len(framed) - 2):
            yield "c:" + framed[i:i + 3]


def load_examples(archive):
    mapping = {name: label for label, names in ROUTING.items() for name in names}
    counts = Counter()
    dated_counts = Counter()
    with ZipFile(archive) as dataset, dataset.open("nyc_311_requests.csv") as data:
        for row in csv.DictReader(io.TextIOWrapper(data, encoding="utf-8-sig")):
            kind = row["complaint_type"]
            text = " ".join(re.findall("[a-z0-9]+", row["descriptor"].lower()))
            if not text or not any(char.isalpha() for char in text) or not kind:
                continue
            label = "Noise" if kind == "Noise" or kind.startswith("Noise - ") else mapping.get(kind, "Other")
            counts[text, label] += 1
            dated_counts[row["created_date"][:10], text, label] += 1
    return counts, dated_counts


def score(labels, predictions):
    return {
        "accuracy": round(accuracy_score(labels, predictions), 4),
        "macroF1": round(f1_score(labels, predictions, average="macro", zero_division=0), 4),
    }


def fit(examples, counts, previous_config=False):
    texts, labels = map(np.array, zip(*examples))
    vectorizer = TfidfVectorizer(analyzer=features, sublinear_tf=True)
    estimator = LogisticRegression(
        max_iter=500, class_weight="balanced" if previous_config else None, C=20 if previous_config else 4,
    )
    weights = np.array([counts[example] ** 0.25 for example in examples])
    estimator.fit(vectorizer.fit_transform(texts), labels, sample_weight=weights)
    return vectorizer, estimator


def temporal_metrics(dated_counts):
    early, late = Counter(), Counter()
    for (date, text, label), count in dated_counts.items():
        target = early if date < HOLDOUT_START else late
        target[text, label] += count
    train_examples = sorted(early)
    test_examples = sorted(late)
    texts, labels = map(np.array, zip(*test_examples))
    weights = np.array([late[example] for example in test_examples])
    vectorizer, estimator = fit(train_examples, early)
    old_vectorizer, old_estimator = fit(train_examples, early, previous_config=True)
    predictions = estimator.predict(vectorizer.transform(texts))
    old_predictions = old_estimator.predict(old_vectorizer.transform(texts))
    seen = np.isin(texts, [text for text, _ in train_examples])
    novel_count = int(weights[~seen].sum())
    metrics = {
        "testStart": HOLDOUT_START,
        "testEnd": max(date for date, _, _ in dated_counts),
        "trainRows": sum(early.values()),
        "testRows": int(weights.sum()),
        "seenRows": int(weights[seen].sum()),
        "accuracy": round(accuracy_score(labels, predictions, sample_weight=weights), 4),
        "priorAccuracy": round(accuracy_score(labels, old_predictions, sample_weight=weights), 4),
        "macroF1": round(f1_score(labels, predictions, average="macro", sample_weight=weights, zero_division=0), 4),
        "novelRows": novel_count,
        "novelAccuracy": round(accuracy_score(labels[~seen], predictions[~seen], sample_weight=weights[~seen]), 4) if novel_count else None,
    }
    return vectorizer, estimator, metrics


def run(archive):
    counts, dated_counts = load_examples(archive)
    examples = sorted(counts)
    texts, labels = map(np.array, zip(*examples))
    dates = sorted({date for date, _, _ in dated_counts})
    # Same normalized descriptor never appears on both sides.
    splitter = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    predictions = np.empty(len(labels), dtype=object)
    for train, test in splitter.split(texts, labels, groups=texts):
        assert set(texts[train]).isdisjoint(texts[test])
        vectorizer, estimator = fit([examples[i] for i in train], counts)
        predictions[test] = estimator.predict(vectorizer.transform(texts[test]))

    # The deployed model is the exact fit used for the later-record benchmark.
    vectorizer, estimator, temporal = temporal_metrics(dated_counts)
    baseline = subprocess.run(
        ["node", "--experimental-strip-types", "--input-type=module", "-e",
         'import { readFileSync } from "node:fs"; import { suggestCategory } from "./lib/triage.ts";'
         'console.log(JSON.stringify(JSON.parse(readFileSync(0,"utf8")).map(x=>suggestCategory(x).category)));'],
        input=json.dumps(texts.tolist()), text=True, capture_output=True, check=True, cwd=ROOT,
    )
    _, _, f1, support = precision_recall_fscore_support(
        labels, predictions, labels=estimator.classes_, zero_division=0,
    )
    with archive.open("rb") as data:
        digest = file_digest(data, "sha256").hexdigest()
    metrics = {
        "version": VERSION, "source": SOURCE, "datasetSha256": digest, "dateRange": [dates[0], dates[-1]], "temporal": temporal,
        "sourceRows": sum(counts.values()), "evaluatedExamples": len(texts), "folds": 5,
        "testPhrases": len(set(texts)), "classifier": score(labels, predictions),
        "keywordRules": score(labels, json.loads(baseline.stdout)),
        "perClass": [{"label": label, "f1": round(float(value), 4), "support": int(n)}
                     for label, value, n in zip(estimator.classes_, f1, support)],
    }
    model = {
        "version": VERSION, "classes": estimator.classes_.tolist(), "vocabulary": vectorizer.vocabulary_,
        "idf": vectorizer.idf_.round(8).tolist(), "weights": estimator.coef_.round(8).tolist(),
        "intercept": estimator.intercept_.round(8).tolist(),
    }
    for name, result in [("routing-model.json", model), ("routing-metrics.json", metrics)]:
        (ROOT / "lib" / name).write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    run(parser.parse_args().archive)
