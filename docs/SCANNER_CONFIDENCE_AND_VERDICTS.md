# URL Scanner Confidence and Verdicts

The scanner combines deterministic heuristics with the bundled
`HistGradientBoostingClassifier`. A model probability is not presented as a
calibrated probability until an independent evaluation supports calibration.

## Verdict contract

All scanners use the same four verdicts:

| Verdict | Risk score |
|---|---:|
| Safe | exactly 0 |
| Suspicious | greater than 0 and below 65 |
| Malicious | 65 to below 85 |
| Very Malicious | 85 to 100 |

A positive risk score is never labeled Safe. Scores are retained to one
decimal place; a positive value smaller than the display precision is shown
as 0.1 rather than rounded down to 0.0.

Known official registrable domains are matched against an explicit allowlist
using parsed domain boundaries, not brand-name substring matching. This
reduces false positives for official services such as PayPal, Google, and
ChatGPT. Lookalike domains (for example, paypa1.com or
paypal.com.attacker.example) do not receive this treatment.

## Confidence and limitations

- `confidence` indicates evidence availability, not proof of correctness.
- Offline scans use no live network signals and are confidence-qualified.
- A missing network signal is unavailable evidence, never negative or positive evidence.
- The API exposes `degraded`, `network_status`, and `unavailable_signals`.
- Private, loopback, link-local, reserved, and unsupported URLs are rejected.
- Official-domain recognition is a false-positive mitigation, not a guarantee
  that every page, account, or redirect on a large provider can never be abused.

The repository does not contain a reproducible source dataset or evaluation
artifacts. Consequently, no accuracy, precision, recall, or false-positive
rate is claimed as verified, and the existing 96.9% statement is not
reproducible.
