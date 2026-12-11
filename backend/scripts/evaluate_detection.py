from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

# Make the backend package importable when invoked as a script from backend/.
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.services.detection_evaluation import evaluate_csv


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Evaluate URL detection offline against a labelled CSV dataset."
    )
    parser.add_argument("dataset", help="CSV file containing the fields required for the selected scan type")
    parser.add_argument("--type", choices=("url", "sms", "email"), default="url", help="Detection engine to evaluate")
    parser.add_argument(
        "--include-results",
        action="store_true",
        help="Include per-URL scores and reason details in JSON output",
    )
    args = parser.parse_args()
    try:
        report = evaluate_csv(args.dataset, scan_type=args.type)
    except (OSError, UnicodeError, ValueError) as exc:
        print(f"Evaluation failed: {exc}", file=sys.stderr)
        return 2

    if not args.include_results:
        report.pop("results", None)
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
