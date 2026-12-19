import io
import json
import os
import re
from typing import Any, Dict, List, Optional, Tuple

from google import genai
from google.genai import types
from gtts import gTTS

from i18n import LANG_NAMES

MODEL_NAME = "gemini-2.5-flash"


def get_api_key() -> str:
    env_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if env_key:
        return env_key
    try:
        import streamlit as st

        secret_key = str(st.secrets.get("GEMINI_API_KEY", "")).strip()
        if secret_key:
            return secret_key
    except Exception:
        pass
    return ""


def get_client() -> genai.Client:
    api_key = get_api_key()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Add it as an environment variable or in Streamlit Secrets."
        )
    return genai.Client(api_key=api_key)


def _parse_json_safe(raw: str, label: str) -> Dict[str, Any]:
    cleaned = (raw or "").strip()
    cleaned = re.sub(r"^```json\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"^```\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    try:
        return json.loads(cleaned)
    except Exception as exc:
        raise RuntimeError(f"Could not parse structured AI response for {label}.") from exc


def transcribe_audio_bytes(audio_bytes: bytes, mime_type: str, language: str) -> str:
    client = get_client()
    lang_label = LANG_NAMES.get(language, "English")
    prompt = (
        f"Transcribe this spoken audio accurately into plain text in {lang_label}. "
        f"Return only the spoken words with no extra notes, quotes, or timestamps."
    )
    resp = client.models.generate_content(
        model=MODEL_NAME,
        contents=[
            types.Part.from_bytes(data=audio_bytes, mime_type=mime_type or "audio/wav"),
            prompt,
        ],
    )
    return (resp.text or "").strip()


def synthesize_speech_mp3(text: str, language: str) -> bytes:
    cleaned = re.sub(r"[*_`#>~]+", "", text or "")
    cleaned = re.sub(r"\s*\n+\s*", ". ", cleaned)
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()[:1800]
    if not cleaned:
        raise RuntimeError("No text provided for audio playback.")
    tts_lang = {"en": "en", "te": "te", "hi": "hi"}.get(language, "en")
    buf = io.BytesIO()
    gTTS(text=cleaned, lang=tts_lang, slow=False).write_to_fp(buf)
    buf.seek(0)
    return buf.read()


def run_patient_chat(
    message: str,
    language: str,
    patient: Optional[Dict[str, Any]],
    reports: List[Dict[str, Any]],
    active_report: Optional[Dict[str, Any]],
    history: List[Dict[str, Any]],
) -> Dict[str, Any]:
    client = get_client()
    lang_label = LANG_NAMES.get(language, "English")
    script_hint = (
        "తెలుగు script only"
        if language == "te"
        else "देवनागरी Hindi script only"
        if language == "hi"
        else "simple everyday English"
    )

    focused_text = ""
    if active_report:
        findings_lines = "\n".join(
            f"- {f.get('test')}: {f.get('value')} {f.get('unit')} (Ref {f.get('referenceRange')}, {f.get('flag')})"
            for f in active_report.get("abnormalFindings", [])
        )
        focused_text = (
            f"ACTIVE REPORT: {active_report.get('title')} ({active_report.get('category')})\n"
            f"Summary: {active_report.get('summary')}\n"
            f"Findings:\n{findings_lines or 'None'}\n"
            f"Doctor Note: {active_report.get('doctorNote') or 'Pending review'}\n"
        )

    med_text = "; ".join(
        f"{m['name']} ({m['dose']}, {m['schedule']})"
        for m in (patient or {}).get("currentMedications", [])
        if m.get("active")
    )

    hist_text = "\n".join(
        f"{'User' if h['role'] == 'user' else 'Assistant'}: {h['text']}"
        for h in history[-6:]
    )

    system_instruction = f"""You are the CareFlow AI Report & Care Assistant — talk like a kind, patient, everyday human helper speaking to a family member.
LANGUAGE RULE (CRITICAL): Write EVERY word of your reply strictly in natural, everyday {lang_label} ({script_hint}). Keep "CareFlow AI", names, Patient IDs, and numeric lab values/units intact.
SIMPLE HUMAN TONE RULES:
- Use short, warm, easy-to-understand sentences.
- Avoid heavy medical jargon; explain medical terms in plain everyday words.
- Do NOT use markdown bold stars (**), headings (###), or robotic templates.
- If the user describes severe/critical symptoms (chest pain, breathing difficulty, sudden weakness, fainting, severe bleeding, high persistent fever, stroke signs, seizure), set escalated=true and clearly tell them to go to Emergency or call 108 right away.
- Never independently diagnose diseases or prescribe/stop medicines.

Patient Context:
Name: {(patient or {}).get('name', 'Patient')} ({(patient or {}).get('patientId', 'N/A')})
Allergies: {', '.join((patient or {}).get('allergies', [])) or 'None'}
Verified Medications: {med_text or 'None'}
{focused_text}
Recent Reports Count: {len(reports)}

Return ONLY valid JSON with keys: "reply" (string), "escalated" (boolean), "suggestedDepartment" (string)."""

    hist_prefix = f"Previous conversation:\n{hist_text}\n\n" if hist_text else ""
    prompt = f"{hist_prefix}User message: {message}"
    resp = client.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type="application/json",
            temperature=0.3,
        ),
    )
    parsed = _parse_json_safe(resp.text or "", "chatbot")
    return {
        "reply": str(parsed.get("reply", "")).strip(),
        "escalated": bool(parsed.get("escalated", False)),
        "suggestedDepartment": str(parsed.get("suggestedDepartment", "General Medicine")),
    }


def scan_medical_report(
    title: str,
    category: str,
    language: str,
    file_bytes: Optional[bytes],
    mime_type: str,
    raw_text: str,
) -> Dict[str, Any]:
    client = get_client()
    lang_label = LANG_NAMES.get(language, "English")

    system_instruction = f"""You are the CareFlow AI Report Scanner and Guidance Assistant. Speak like a kind, clear, everyday human helper.
LANGUAGE RULE (CRITICAL): Write "summary", "questionsForDoctor", and "nextSteps" strictly in simple, everyday {lang_label}. Keep numeric lab values, units, and standard reference ranges exact.
TONE RULES:
- Short, calm, plain words that anyone can understand.
- No markdown bold stars (**) or headings (###).
SAFETY RULES:
- Never diagnose diseases or prescribe/change medicines.
- Extract visible text in "extractedText".
- List all key test values found in "abnormalFindings" as objects with keys: test, value, unit, referenceRange, flag ("normal"|"high"|"low"|"abnormal").
- Give 3-4 practical steps in "nextSteps" and 2-3 helpful questions in "questionsForDoctor".

Return ONLY valid JSON with keys: extractedText, summary, abnormalFindings, questionsForDoctor, nextSteps."""

    contents: List[Any] = []
    combined_text = raw_text.strip()

    if file_bytes:
        if mime_type == "text/plain":
            decoded = file_bytes.decode("utf-8", errors="ignore")[:12000]
            combined_text = "\n\n".join(filter(None, [combined_text, decoded]))
        elif mime_type == "application/pdf" or mime_type.startswith("image/"):
            contents.append(types.Part.from_bytes(data=file_bytes, mime_type=mime_type))

    contents.append(
        f"Report Title: {title}\nCategory: {category}\n"
        + (
            f"Report Text / Patient Question:\n{combined_text}"
            if combined_text
            else "Please read every visible test, value, unit, reference range, and note from the attached medical image or PDF."
        )
    )

    resp = client.models.generate_content(
        model=MODEL_NAME,
        contents=contents,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type="application/json",
            temperature=0.2,
        ),
    )
    parsed = _parse_json_safe(resp.text or "", "report scan")
    return {
        "extractedText": str(parsed.get("extractedText", combined_text)),
        "summary": str(parsed.get("summary", "")),
        "abnormalFindings": parsed.get("abnormalFindings") or [],
        "questionsForDoctor": parsed.get("questionsForDoctor") or [],
        "nextSteps": parsed.get("nextSteps") or [],
    }


def translate_text(text: str, target_language: str) -> str:
    client = get_client()
    lang_label = LANG_NAMES.get(target_language, "English")
    resp = client.models.generate_content(
        model=MODEL_NAME,
        contents=text,
        config=types.GenerateContentConfig(
            system_instruction=(
                f"Translate this hospital/clinical text accurately into simple everyday {lang_label}. "
                f"Keep CareFlow AI, personal names, Patient IDs, and numeric lab values exact. Return only the translation."
            ),
            temperature=0.1,
        ),
    )
    return (resp.text or "").strip()


def generate_handover(patient: Dict[str, Any], reports: List[Dict[str, Any]], language: str) -> Dict[str, Any]:
    client = get_client()
    lang_label = LANG_NAMES.get(language, "English")
    rep_lines = "\n".join(
        f"- {r['title']}: {r['summary']}" for r in reports[:4]
    ) or "None"
    prompt = (
        f"Patient: {patient['name']} ({patient['patientId']}), {patient['age']}y {patient['gender']}\n"
        f"Allergies: {', '.join(patient.get('allergies', []))}\n"
        f"Conditions: {', '.join(patient.get('chronicConditions', []))}\n"
        f"Medications: {', '.join(m['name'] + ' ' + m['dose'] for m in patient.get('currentMedications', []))}\n"
        f"Reports:\n{rep_lines}\n"
        f"Return JSON with keys: handoverSummary (string), keyRisks (list of strings), suggestedFocus (list of strings)."
    )
    resp = client.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=f"You are a Clinical Handover Coordinator. Write strictly in {lang_label}. Stay factual and concise.",
            response_mime_type="application/json",
            temperature=0.2,
        ),
    )
    return _parse_json_safe(resp.text or "", "handover summary")


def generate_discharge_draft(patient: Dict[str, Any], reports: List[Dict[str, Any]], language: str) -> Dict[str, Any]:
    client = get_client()
    lang_label = LANG_NAMES.get(language, "English")
    meds = "\n".join(
        f"{m['name']} - {m['dose']} - {m['schedule']} (Approved by {m['approvedBy']})"
        for m in patient.get("currentMedications", [])
    ) or "None"
    rep_text = "\n".join(f"{r['title']}: {r['summary']}" for r in reports[:3]) or "None"
    prompt = (
        f"Patient: {patient['name']} ({patient['patientId']})\n"
        f"Allergies: {', '.join(patient.get('allergies', []))}\n"
        f"Verified Medications:\n{meds}\nRecent Reports:\n{rep_text}\n"
        f"Return JSON with keys: summary, patientInstructions, medicationSchedule, followUpInstructions, warningSigns."
    )
    resp = client.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=f"Prepare a DRAFT discharge summary for physician approval strictly in {lang_label}. Only include verified medications.",
            response_mime_type="application/json",
            temperature=0.2,
        ),
    )
    return _parse_json_safe(resp.text or "", "discharge draft")
