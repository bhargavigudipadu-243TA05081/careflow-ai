# CareFlow AI — Streamlit deployment

## Deploy on Streamlit Community Cloud
1. Extract this ZIP.
2. Upload the `CareFlow_AI_Prototype` folder contents to a GitHub repository (keep `app.py`, `requirements.txt`, and `.streamlit/config.toml`).
3. In Streamlit Community Cloud, choose **New app** and select the repository, branch, and `app.py` as the main file.
4. Deploy.

## Run locally
```bash
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
streamlit run app.py
```

## Demo staff accounts
- Admin: `admin` / `admin123`
- Doctor: `doctor` / `doctor123`
- Hospital Staff: `staff` / `staff123`
- Caregiver: `caregiver` / `caregiver123`

Patients can create their own demo account from the login page.

## Important limitations
This is a demonstration prototype using synthetic data and local SQLite. Streamlit Community Cloud may not preserve local SQLite data reliably across restarts/redeployments. Do not enter real patient information. Replace demo authentication, local storage, and AI/clinical workflows with secured, validated production services before real-world use.

The current language selector uses a runtime translation service for much of the Streamlit interface; translations require network access and some custom HTML, chart/table contents, or generated content may remain untranslated. This ZIP is deployable as a prototype, but full end-to-end Telugu/Hindi localization has not been verified.
