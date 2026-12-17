# CareFlow AI Prototype

A free, local Python + Streamlit prototype covering all eight CareFlow AI modules.

## Run locally

1. Install Python 3.10 or newer.
2. Extract this ZIP.
3. Open a terminal in the extracted `CareFlow_AI_Prototype` folder.
4. Create and activate a virtual environment (recommended).
5. Install dependencies:

```bash
pip install -r requirements.txt
```

6. Start the app:

```bash
streamlit run app.py
```

The app opens in your browser, usually at `http://localhost:8501`.

## Synthea dataset

Download CSV exports from https://synthea.mitre.org/downloads

In the app, open **Synthea Dataset Management** and upload the CSV files. Import `patients.csv` first, then related files such as `encounters.csv`, `conditions.csv`, `medications.csv`, `observations.csv`, `procedures.csv`, `careplans.csv`, `allergies.csv` and `immunizations.csv`.

Synthea export headers can vary by version. This prototype uses a flexible CSV preview/import path and preserves linked clinical rows as patient records when a patient identifier is available. Review imported rows before relying on them.

## Machine learning

Open **ML Model Training**:
- Waiting-time prediction trains on generated synthetic hospital queue data. Synthea does not contain actual queue waiting-time labels.
- Care-gap classification trains on transparently generated synthetic workflow labels. These are demonstration labels, not ground truth from Synthea.

Models are saved under `models/` as Joblib files.

## Important limitations

- Synthetic data only; do not enter real patient data.
- The symptom assistant is a simple rule-based demo, not diagnosis or validated triage.
- Uploaded files are stored locally. OCR extraction is not enabled in this starter build.
- Demo role selection is not production authentication.
- This is a hackathon prototype, not a clinical system.
- Use a secure, validated backend and clinical governance before any real-world deployment.
