# CareFlow AI – Complete Streamlit Prototype

A demonstration hospital journey and continuity-of-care application with a premium dark glassmorphism interface.

## Included
- Five role-specific workspaces: Admin, Doctor, Hospital Staff, Patient, Caregiver.
- Role-specific sidebar navigation.
- Patient/caregiver demo views scoped to one selected patient account.
- Patient registration, symptom intake, medical report uploads, hospital journey, handover, discharge, follow-up, continuity score and alerts.
- English, Telugu and Hindi speech-to-text input (browser/microphone support required).
- Browser text-to-speech for module descriptions and symptom-assessment responses.
- Domain-specific healthcare background images.
- Synthea CSV import and synthetic ML demonstrations from the base prototype.

## Run locally
```bash
pip install -r requirements.txt
streamlit run app.py
```

## Deploy to Streamlit Community Cloud
1. Upload the contents of this folder to your GitHub repository.
2. Set the main file path to `app.py` (or the correct nested path).
3. Deploy from Streamlit Community Cloud.

## Important prototype limitations
- The role selector is a **demo role switcher**, not secure authentication. Do not use real patient data. Production deployment requires verified login, server-side role/permission checks, audit logs, secure file storage, and a managed database.
- Patient and caregiver views are filtered in the application for demonstration; this is not a substitute for backend authorization.
- Voice input uses browser microphone/speech recognition through `streamlit-mic-recorder`; browser and language support vary. Spoken replies use browser text-to-speech. This is not a fully generative conversational AI agent.
- Symptom department suggestions are simple demonstration rules, not diagnosis or clinical triage. A qualified healthcare professional must review all clinical information.
- Uploaded reports are stored as files; OCR is not implemented in this starter build.
- Synthea data is synthetic. Operational labels and ML demonstrations must not be presented as validated clinical models.
- Streamlit local SQLite storage may not be durable across cloud restarts/redeployments. Use a managed database for production.
- Background images load from remote image URLs and require internet access.


## Added in this update
- Added patient-facing AI Care Assistant chat with safe, non-diagnostic responses.
- Added PDF/TXT report text extraction and saved extracted report text to the patient's record. Scanned-image OCR is not enabled; image-only PDFs need OCR integration.
- Added doctor availability status (Available / In consultation / On leave / Unavailable).
- Added doctor daily worklog to record completed, in-progress and pending work.
- Added urgent workflow alerts for red-flag symptom keywords and urgent-case view for doctor/admin/staff.
- Added patient/staff feedback capture and admin feedback review.
- Extended runtime UI translation wrappers and translated dashboard banner text for English, Telugu and Hindi. Translation uses an internet translation service; offline fallback can leave original text unchanged.
- Medication prescribing is intentionally not automated. The assistant directs patients to their treating clinician and advises emergency care for red-flag symptoms.
