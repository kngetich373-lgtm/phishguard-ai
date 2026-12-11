# PhishGuard AI: SMS and Email Text Models

PhishGuard keeps three detection channels separate:

- URL: the existing URL feature model and live reputation checks.
- SMS: the existing smishing rules plus a dedicated trained text classifier.
- Email: the existing sender, content and URL rules plus a dedicated trained text classifier.

The SMS and email classifiers use a TF-IDF word/character feature pipeline with logistic regression. They are deliberately lightweight so inference can run inside the existing FastAPI service without a separate model server.

## Training data and attribution

### SMS

Dataset: https://huggingface.co/datasets/rasheq/scam-shield-sms

- License: CC BY 4.0.
- Contains 24,072 English messages across train, validation and test splits.
- The dataset card reports that messages and message templates do not cross splits.
- Training combines public smishing reports and additional safe/scam examples.
- Important limitation: the dataset card says the safe validation/test examples are mainly personal conversations, not a representative sample of modern bank, delivery and other service notifications.

Primary research sources credited by the dataset:
- Agarwal et al., "Fishing for Smishing: Understanding SMS Phishing Infrastructure and Strategies by Mining Public User Reports", ACM IMC 2025.
- Mishra & Soni, "SMS Phishing Dataset for Machine Learning and Pattern Recognition", Mendeley Data, 2022, DOI 10.17632/f45bkkt8pr.1.

### Email

Dataset mirror: https://huggingface.co/datasets/kudzaiprichard/aura-phishing-email-corpus

- License: CC BY 4.0.
- Seven source CSVs, approximately 112,013 rows / 219 MB.
- Source record: Champa, Rabbi & Zibran, "Phishing Email Curated Datasets", Zenodo, DOI 10.5281/zenodo.8339691.
- The training script deduplicates normalized messages and holds out complete source CSV files for final testing, reducing source leakage.
- The source contains historical messages (1995–2022), so it does not represent every modern email campaign.

Raw messages are downloaded during the GitHub Actions training job. They are not committed to this repository. The script masks URLs, email addresses, phone numbers and long numeric identifiers before fitting the text model.

## Reproducible training

From the backend directory:

    python -m pip install -r requirements-train.txt
    python -m app.ml.train_text_models --output-dir app/ml/text_models

The GitHub Actions workflow named "Train SMS and Email Models" runs when the training pipeline changes in a same-repository pull request. It:

1. Downloads the public datasets.
2. Trains separate SMS and email classifiers.
3. Selects each operating threshold using validation data.
4. Reports final results on held-out test data.
5. Commits the two model artifacts and training report to the same feature branch.

The generated files are:
- sms_text_model.joblib
- email_text_model.joblib
- training_report.json

The training report records precision, recall, F1, accuracy, ROC AUC, average precision and Brier score. Do not advertise an accuracy figure until the workflow has completed and the held-out results have been reviewed.

## Runtime integration

The existing SMS and email scoring functions combine the text-model risk score with their existing deterministic rules. URL reputation checks remain in place and the URL ML model is not changed.

Model availability endpoints:
- GET /api/scan/sms/model-status
- GET /api/scan/email/model-status

If a model artifact is absent or cannot be loaded, the API safely falls back to the existing rule-based detector. The status endpoint reports rules_only in that case.

For a production release, verify both status endpoints report available: true and review the committed training_report.json. The current public corpora are English-focused; multilingual coverage (including Kiswahili and other regional languages) requires separately labelled, consented data and its own evaluation set.
