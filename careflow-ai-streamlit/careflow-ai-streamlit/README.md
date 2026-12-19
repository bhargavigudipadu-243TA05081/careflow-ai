# CareFlow AI — Streamlit Edition

A standalone Python + Streamlit version of **CareFlow AI** (*Care that moves with you.* — **CARE • CONNECT • CONTINUE**).

## Features Included
- **Multilingual UI**: Switch between English, Telugu (`తెలుగు`), and Hindi (`हिंदी`)
- **5 Role Views**: Patient, Doctor, Staff, Admin, and Caregiver (demo login included)
- **AI Report & Care Assistant**: Upload **images (JPG/PNG/WEBP), PDFs, or TXT** reports to get plain-language summaries, lab findings table, questions for the doctor, and next steps
- **Human-Friendly AI Chat + Voice**:
  - Simple everyday language replies strictly in EN / TE / HI
  - **Speak-to-type** microphone recording (`st.audio_input`) transcribed via Gemini
  - **Listen aloud** audio playback (EN / TE / HI) with `gTTS`
  - Automatic emergency symptom detection & urgent alert chime
- **Clinical Continuity Tools**: Patient journey & appointments, Care Tasks, Urgent Alerts with editable alert notes, Doctor Worklog & Handover Notes with voice dictation, Discharge Drafts, Feedback, and Audit Log
- **Persistent JSON Storage**: Saves records locally to `streamlit/careflow_db.json`

## Run Locally

```bash
pip install -r streamlit/requirements.txt
export GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
streamlit run streamlit/app.py
```

## Deploy on Streamlit Community Cloud

1. Push this repository to GitHub.
2. Open [share.streamlit.io](https://share.streamlit.io) and select your repository.
3. Set **Main file path** to `streamlit/app.py`.
4. Open **Advanced settings → Secrets** and add:
   ```toml
   GEMINI_API_KEY = "your-real-gemini-api-key"
   ```
5. Click **Deploy**.
