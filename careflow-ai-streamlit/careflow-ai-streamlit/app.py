import html
import uuid
from typing import Any, Dict, List

import pandas as pd
import streamlit as st
import streamlit.components.v1 as components

from ai_service import (
    generate_discharge_draft,
    generate_handover,
    get_api_key,
    run_patient_chat,
    scan_medical_report,
    synthesize_speech_mp3,
    transcribe_audio_bytes,
    translate_text,
)
from i18n import t
from store import append_audit, days_from_now, load_db, now_iso, save_db, verify_password

st.set_page_config(
    page_title="CareFlow AI",
    page_icon="🏥",
    layout="wide",
    initial_sidebar_state="expanded",
)

CUSTOM_CSS = """
<style>
.stApp {
    background: radial-gradient(circle at top left, #0c2235 0%, #060d18 45%, #071521 100%);
    color: #e2e8f0;
}
.cf-caption-pill {
    display: inline-flex;
    align-items: center;
    border-radius: 9999px;
    border: 1px solid rgba(94, 234, 212, 0.45);
    background: rgba(19, 78, 74, 0.55);
    padding: 0.35rem 1rem;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.18em;
    color: #99f6e4;
    backdrop-filter: blur(6px);
}
.cf-hero {
    border-radius: 16px;
    border: 1px solid rgba(56, 189, 248, 0.25);
    background: linear-gradient(135deg, rgba(12, 34, 53, 0.88), rgba(8, 22, 36, 0.94));
    padding: 1.5rem 1.75rem;
    margin-bottom: 1.25rem;
}
.cf-card {
    border-radius: 12px;
    border: 1px solid rgba(148, 163, 184, 0.2);
    background: rgba(15, 28, 46, 0.72);
    padding: 1rem 1.15rem;
    margin-bottom: 0.75rem;
}
.cf-disclaimer {
    border-radius: 10px;
    border: 1px solid rgba(251, 191, 36, 0.35);
    background: rgba(120, 53, 15, 0.28);
    color: #fde68a;
    padding: 0.7rem 0.95rem;
    font-size: 0.82rem;
    margin-bottom: 1rem;
}
.cf-alert-badge {
    display: inline-block;
    border-radius: 999px;
    padding: 0.15rem 0.6rem;
    font-size: 0.72rem;
    font-weight: 600;
    background: rgba(244, 63, 94, 0.2);
    color: #fda4af;
    border: 1px solid rgba(244, 63, 94, 0.45);
}
</style>
"""
st.markdown(CUSTOM_CSS, unsafe_allow_html=True)


def play_alert_chime(priority: str = "high") -> None:
    if not st.session_state.get("sound_enabled", True):
        return
    freqs = "[880, 1174, 880]" if priority in ("high", "critical") else "[660, 880]"
    components.html(
        f"""
        <script>
        (function() {{
          try {{
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            const notes = {freqs};
            notes.forEach((f, idx) => {{
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.value = f;
              gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.16);
              gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.16 + 0.02);
              gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.15);
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start(ctx.currentTime + idx * 0.16);
              osc.stop(ctx.currentTime + idx * 0.16 + 0.16);
            }});
          }} catch (e) {{}}
        }})();
        </script>
        """,
        height=0,
    )


def init_state() -> None:
    defaults: Dict[str, Any] = {
        "lang": "en",
        "user": None,
        "sound_enabled": True,
        "last_tts_audio": None,
        "last_tts_label": "",
        "chat_voice_draft": "",
        "handover_voice_draft": "",
        "worklog_voice_draft": "",
        "translated_summaries": {},
    }
    for k, v in defaults.items():
        if k not in st.session_state:
            st.session_state[k] = v


def infer_mime_type(file_name: str, reported_mime: str) -> str:
    raw = (reported_mime or "").lower()
    if raw == "image/jpg":
        return "image/jpeg"
    if raw and raw != "application/octet-stream":
        return raw
    lower = file_name.lower()
    if lower.endswith(".pdf"):
        return "application/pdf"
    if lower.endswith((".jpg", ".jpeg")):
        return "image/jpeg"
    if lower.endswith(".png"):
        return "image/png"
    if lower.endswith(".webp"):
        return "image/webp"
    if lower.endswith(".txt"):
        return "text/plain"
    return "application/octet-stream"


def render_caption_pill(lang: str) -> None:
    st.markdown(
        f'<div class="cf-caption-pill">{html.escape(t(lang, "caption"))}</div>',
        unsafe_allow_html=True,
    )


def get_visible_patients(db: Dict[str, Any], user: Dict[str, Any]) -> List[Dict[str, Any]]:
    role = user["role"]
    if role == "patient":
        return [p for p in db["patients"] if p["patientId"] == user.get("patientId")]
    if role == "caregiver":
        allowed = set(user.get("linkedPatientIds") or [])
        return [p for p in db["patients"] if p["patientId"] in allowed]
    return db["patients"]


def get_visible_reports(db: Dict[str, Any], user: Dict[str, Any]) -> List[Dict[str, Any]]:
    allowed_ids = {p["patientId"] for p in get_visible_patients(db, user)}
    return [r for r in db["reports"] if r["patientId"] in allowed_ids]


def get_visible_alerts(db: Dict[str, Any], user: Dict[str, Any]) -> List[Dict[str, Any]]:
    allowed_ids = {p["patientId"] for p in get_visible_patients(db, user)}
    return [a for a in db["alerts"] if a["patientId"] in allowed_ids]


def render_login(db: Dict[str, Any]) -> None:
    lang = st.session_state["lang"]
    top_l, top_r = st.columns([4, 1.5])
    with top_l:
        st.markdown(f"### 🏥 {t(lang, 'brand_name')}")
    with top_r:
        choice = st.selectbox(
            "Language",
            options=["en", "te", "hi"],
            index=["en", "te", "hi"].index(lang),
            format_func=lambda x: {"en": "English", "te": "తెలుగు", "hi": "हिंदी"}[x],
            label_visibility="collapsed",
            key="login_lang_select",
        )
        if choice != lang:
            st.session_state["lang"] = choice
            st.rerun()

    left, right = st.columns([1.35, 1], gap="large")
    with left:
        st.markdown(
            f"""
            <div class="cf-hero">
              <div class="cf-caption-pill">{html.escape(t(lang, "caption"))}</div>
              <h1 style="margin: 1rem 0 0.5rem 0; font-size: 2.35rem; line-height: 1.15; color: #ffffff;">
                {html.escape(t(lang, "login_heading"))}
              </h1>
              <p style="color: #67e8f9; font-weight: 600; margin-bottom: 0.6rem;">
                {html.escape(t(lang, "tagline"))}
              </p>
              <p style="color: #cbd5e1; line-height: 1.6; max-width: 560px;">
                {html.escape(t(lang, "login_desc"))}
              </p>
            </div>
            """,
            unsafe_allow_html=True,
        )

        st.markdown(f"#### {t(lang, 'demo_title')}")
        role_cols = st.columns(5)
        role_order = ["patient", "doctor", "staff", "admin", "caregiver"]
        for col, role in zip(role_cols, role_order):
            demo_user = next((u for u in db["users"] if u["role"] == role), None)
            if demo_user and col.button(
                t(lang, f"role_{role}"), key=f"demo_{role}", use_container_width=True
            ):
                safe_user = {k: v for k, v in demo_user.items() if k != "passwordHash"}
                st.session_state["user"] = safe_user
                st.rerun()

        st.markdown(
            f'<div class="cf-disclaimer" style="margin-top:1rem;">{html.escape(t(lang, "disclaimer"))}</div>',
            unsafe_allow_html=True,
        )

    with right:
        st.markdown('<div class="cf-card">', unsafe_allow_html=True)
        st.markdown(f"#### {t(lang, 'sign_in')}")
        with st.form("login_form"):
            email = st.text_input(t(lang, "email"), placeholder="arjun.rao@careflow.demo")
            password = st.text_input(t(lang, "password"), type="password")
            submitted = st.form_submit_button(t(lang, "sign_in"), use_container_width=True, type="primary")
            if submitted:
                match = next(
                    (u for u in db["users"] if u["email"].lower() == email.strip().lower()),
                    None,
                )
                if match and verify_password(password, match.get("passwordHash", "")):
                    st.session_state["user"] = {k: v for k, v in match.items() if k != "passwordHash"}
                    st.rerun()
                else:
                    st.error("Invalid email or password. Use Quick Demo Access buttons on the left.")
        st.markdown("</div>", unsafe_allow_html=True)

        if not get_api_key():
            st.info(
                "Tip: Set `GEMINI_API_KEY` in your environment or `.streamlit/secrets.toml` to enable AI chat, image/PDF report scanning, and voice transcription."
            )


def render_overview(db: Dict[str, Any], user: Dict[str, Any], lang: str) -> None:
    patients = get_visible_patients(db, user)
    reports = get_visible_reports(db, user)
    alerts = get_visible_alerts(db, user)
    open_alerts = [a for a in alerts if a["status"] != "resolved"]
    tasks = [tsk for tsk in db["careTasks"] if tsk["patientId"] in {p["patientId"] for p in patients}]
    done_tasks = sum(1 for tsk in tasks if tsk["completed"])

    st.markdown(
        f"""
        <div class="cf-hero" style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:1rem;">
          <div>
            <div style="color:#67e8f9; font-size:0.82rem; font-weight:600;">
              {html.escape(t(lang, f"role_{user['role']}"))}
              {f" · {html.escape(user['patientId'])}" if user.get("patientId") else ""}
              {f" · {html.escape(user['department'])}" if user.get("department") else ""}
            </div>
            <h2 style="margin:0.2rem 0 0.35rem 0; color:#fff;">{html.escape(user['name'])}</h2>
            <p style="margin:0; color:#cbd5e1; font-size:0.92rem;">{html.escape(t(lang, "subtitle"))}</p>
          </div>
          <div class="cf-caption-pill">{html.escape(t(lang, "caption"))}</div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Patients", len(patients))
    c2.metric("Medical Reports", len(reports))
    c3.metric("Open Alerts", len(open_alerts))
    c4.metric("Tasks Completed", f"{done_tasks}/{len(tasks)}" if tasks else "0/0")

    left, right = st.columns([1.2, 1])
    with left:
        st.markdown("#### Continuity Progress")
        if patients:
            df = pd.DataFrame(
                [{"Patient": f"{p['name']} ({p['patientId']})", "Continuity %": p.get("continuityScore", 0)} for p in patients]
            ).set_index("Patient")
            st.bar_chart(df, color="#22d3ee")
        else:
            st.info("No linked patient records yet.")

    with right:
        st.markdown("#### Active Alerts & Visits")
        for a in open_alerts[:4]:
            st.markdown(
                f"""
                <div class="cf-card">
                  <span class="cf-alert-badge">{html.escape(a['priority'].upper())}</span>
                  <strong style="margin-left:0.5rem;">{html.escape(a['patientName'])}</strong>
                  <div style="color:#cbd5e1; font-size:0.86rem; margin-top:0.3rem;">{html.escape(a['symptoms'])}</div>
                </div>
                """,
                unsafe_allow_html=True,
            )
        if not open_alerts:
            st.success("No open urgent alerts.")


def render_ai_assistant(db: Dict[str, Any], user: Dict[str, Any], lang: str) -> None:
    st.markdown(
        f'<div class="cf-disclaimer">{html.escape(t(lang, "disclaimer"))}</div>',
        unsafe_allow_html=True,
    )
    patients = get_visible_patients(db, user)
    primary_patient = patients[0] if patients else None
    reports = get_visible_reports(db, user)
    can_upload = user["role"] != "caregiver" and primary_patient is not None

    left, right = st.columns([1, 1.1], gap="large")

    with left:
        if can_upload:
            st.markdown(f"#### {t(lang, 'upload_title')}")
            with st.form("report_upload_form", clear_on_submit=True):
                uploaded = st.file_uploader(
                    "Choose PDF, JPG, PNG, WEBP, or TXT",
                    type=["pdf", "jpg", "jpeg", "png", "webp", "txt"],
                )
                r_title = st.text_input(t(lang, "report_title"), placeholder="Complete Blood Count")
                r_cat = st.selectbox(
                    t(lang, "category"),
                    ["Blood Chemistry", "Hematology", "Radiology", "Cardiology", "Prescription"],
                )
                r_text = st.text_area(t(lang, "paste_notes"), height=80)
                if st.form_submit_button(t(lang, "scan_btn"), type="primary", use_container_width=True):
                    if not uploaded and not r_text.strip():
                        st.warning("Upload an image/PDF/TXT file or paste report text.")
                    else:
                        with st.spinner(t(lang, "scanning")):
                            try:
                                file_bytes = uploaded.getvalue() if uploaded else None
                                f_name = uploaded.name if uploaded else "pasted_report.txt"
                                mime = infer_mime_type(f_name, uploaded.type if uploaded else "text/plain")
                                result = scan_medical_report(
                                    title=r_title.strip() or f_name.rsplit(".", 1)[0],
                                    category=r_cat,
                                    language=lang,
                                    file_bytes=file_bytes,
                                    mime_type=mime,
                                    raw_text=r_text,
                                )
                                new_rep = {
                                    "id": f"rep-{uuid.uuid4().hex[:8]}",
                                    "patientId": primary_patient["patientId"],
                                    "patientName": primary_patient["name"],
                                    "title": r_title.strip() or f_name.rsplit(".", 1)[0],
                                    "category": r_cat,
                                    "uploadedBy": user["name"],
                                    "uploadedAt": now_iso(),
                                    "fileName": f_name,
                                    "extractedText": result["extractedText"],
                                    "summary": result["summary"],
                                    "abnormalFindings": result["abnormalFindings"],
                                    "questionsForDoctor": result["questionsForDoctor"],
                                    "nextSteps": result["nextSteps"],
                                    "doctorReviewed": False,
                                    "reviewedBy": "",
                                    "doctorNote": "",
                                }
                                db["reports"].insert(0, new_rep)
                                # Also record friendly summary inside chat history
                                uid = user["id"]
                                db.setdefault("chatHistory", {}).setdefault(uid, []).extend(
                                    [
                                        {
                                            "id": f"msg-{uuid.uuid4().hex[:8]}",
                                            "role": "user",
                                            "text": f"Uploaded {f_name}: {new_rep['title']}",
                                            "createdAt": now_iso(),
                                        },
                                        {
                                            "id": f"msg-{uuid.uuid4().hex[:8]}",
                                            "role": "assistant",
                                            "text": new_rep["summary"],
                                            "createdAt": now_iso(),
                                        },
                                    ]
                                )
                                append_audit(db, user, f"Scanned report ({f_name})", new_rep["patientId"])
                                save_db(db)
                                st.success("Report analyzed and saved!")
                                st.rerun()
                            except Exception as exc:
                                st.error(str(exc))

        active_report = None
        if reports:
            rep_labels = {r["id"]: f"{r['title']} ({r['uploadedAt'][:10]})" for r in reports}
            selected_id = st.selectbox(
                "Active Report",
                options=list(rep_labels.keys()),
                format_func=lambda x: rep_labels[x],
            )
            active_report = next((r for r in reports if r["id"] == selected_id), None)

        if active_report:
            summary_to_show = st.session_state["translated_summaries"].get(
                f"{active_report['id']}_{lang}", active_report["summary"]
            )
            st.markdown(f"#### {t(lang, 'summary')}")
            st.markdown(f'<div class="cf-card">{html.escape(summary_to_show)}</div>', unsafe_allow_html=True)

            b1, b2 = st.columns(2)
            if b1.button(f"🔊 {t(lang, 'listen')}", key="listen_report", use_container_width=True):
                try:
                    audio_bytes = synthesize_speech_mp3(summary_to_show, lang)
                    st.session_state["last_tts_audio"] = audio_bytes
                    st.session_state["last_tts_label"] = active_report["title"]
                except Exception as exc:
                    st.error(str(exc))
            if b2.button(f"🌐 {t(lang, 'translate')}", key="translate_report", use_container_width=True):
                try:
                    with st.spinner("Translating..."):
                        tr = translate_text(active_report["summary"], lang)
                        st.session_state["translated_summaries"][f"{active_report['id']}_{lang}"] = tr
                        st.rerun()
                except Exception as exc:
                    st.error(str(exc))

            if st.session_state.get("last_tts_audio") and st.session_state.get("last_tts_label") == active_report["title"]:
                st.audio(st.session_state["last_tts_audio"], format="audio/mp3")

            if active_report.get("abnormalFindings"):
                st.markdown(f"#### {t(lang, 'findings')}")
                st.dataframe(pd.DataFrame(active_report["abnormalFindings"]), use_container_width=True, hide_index=True)

            if active_report.get("nextSteps"):
                st.markdown(f"#### {t(lang, 'next_steps')}")
                for i, step in enumerate(active_report["nextSteps"], 1):
                    st.write(f"{i}. {step}")

            if active_report.get("questionsForDoctor"):
                st.markdown(f"#### {t(lang, 'questions')}")
                for q in active_report["questionsForDoctor"]:
                    st.write(f"- {q}")

    with right:
        st.markdown(f"#### {t(lang, 'chat_title')}")
        uid = user["id"]
        history = db.setdefault("chatHistory", {}).setdefault(uid, [])

        chat_box = st.container(height=420, border=True)
        with chat_box:
            if not history:
                st.caption(t(lang, "disclaimer"))
            for idx, msg in enumerate(history):
                with st.chat_message(msg["role"]):
                    if msg.get("escalated"):
                        st.error(t(lang, "escalated"))
                    st.write(msg["text"])
                    if msg["role"] == "assistant":
                        if st.button(f"🔊 {t(lang, 'listen')}", key=f"tts_msg_{idx}"):
                            try:
                                audio_bytes = synthesize_speech_mp3(msg["text"], lang)
                                st.audio(audio_bytes, format="audio/mp3", autoplay=True)
                            except Exception as exc:
                                st.error(str(exc))

        # Speak-to-type microphone input (Streamlit native audio_input + Gemini STT)
        audio_rec = st.audio_input(t(lang, "mic_label"), key="chat_audio_recorder")
        if audio_rec is not None:
            if st.button(f"🎙️ {t(lang, 'transcribe_btn')}", use_container_width=True):
                with st.spinner(t(lang, "transcribing")):
                    try:
                        spoken = transcribe_audio_bytes(
                            audio_rec.getvalue(), audio_rec.type or "audio/wav", lang
                        )
                        if spoken:
                            st.session_state["chat_voice_draft"] = spoken
                            st.rerun()
                    except Exception as exc:
                        st.error(str(exc))

        with st.form("chat_send_form", clear_on_submit=True):
            prompt = st.text_input(
                "Message",
                value=st.session_state.get("chat_voice_draft", ""),
                placeholder=t(lang, "chat_placeholder"),
                label_visibility="collapsed",
            )
            send_clicked = st.form_submit_button(t(lang, "send"), type="primary", use_container_width=True)
            if send_clicked and prompt.strip():
                st.session_state["chat_voice_draft"] = ""
                with st.spinner("Thinking..."):
                    try:
                        reply_obj = run_patient_chat(
                            message=prompt.strip(),
                            language=lang,
                            patient=primary_patient,
                            reports=reports,
                            active_report=active_report,
                            history=history,
                        )
                        history.append(
                            {
                                "id": f"msg-{uuid.uuid4().hex[:8]}",
                                "role": "user",
                                "text": prompt.strip(),
                                "createdAt": now_iso(),
                            }
                        )
                        history.append(
                            {
                                "id": f"msg-{uuid.uuid4().hex[:8]}",
                                "role": "assistant",
                                "text": reply_obj["reply"],
                                "escalated": reply_obj["escalated"],
                                "suggestedDepartment": reply_obj["suggestedDepartment"],
                                "createdAt": now_iso(),
                            }
                        )
                        if reply_obj["escalated"] and primary_patient:
                            db["alerts"].insert(
                                0,
                                {
                                    "id": f"alt-{uuid.uuid4().hex[:8]}",
                                    "patientId": primary_patient["patientId"],
                                    "patientName": primary_patient["name"],
                                    "symptoms": prompt.strip(),
                                    "priority": "critical",
                                    "status": "open",
                                    "assignedDoctorName": "Dr. Ananya Reddy",
                                    "createdAt": now_iso(),
                                    "resolutionNote": "",
                                },
                            )
                            append_audit(db, user, "AI escalated urgent alert from chat", primary_patient["patientId"])
                            play_alert_chime("critical")
                        save_db(db)
                        st.rerun()
                    except Exception as exc:
                        st.error(str(exc))


def render_journey(db: Dict[str, Any], user: Dict[str, Any], lang: str) -> None:
    st.markdown(f"### {t(lang, 'nav_journey')}")
    patients = get_visible_patients(db, user)
    for p in patients:
        st.markdown(
            f"""
            <div class="cf-card">
              <strong>{html.escape(p['name'])} ({html.escape(p['patientId'])})</strong>
              — Stage: <span style="color:#67e8f9;font-weight:600;">{html.escape(p['journeyStage'].upper())}</span>
              · Queue #{p['queueNumber']} (~{p['estimatedWaitMinutes']} min)
            </div>
            """,
            unsafe_allow_html=True,
        )
    allowed_ids = {p["patientId"] for p in patients}
    appts = [a for a in db["appointments"] if a["patientId"] in allowed_ids]
    if appts:
        st.dataframe(
            pd.DataFrame(appts)[["date", "time", "patientName", "doctorName", "department", "reason", "status"]],
            use_container_width=True,
            hide_index=True,
        )


def render_tasks(db: Dict[str, Any], user: Dict[str, Any], lang: str) -> None:
    st.markdown(f"### {t(lang, 'nav_tasks')}")
    allowed_ids = {p["patientId"] for p in get_visible_patients(db, user)}
    tasks = [tsk for tsk in db["careTasks"] if tsk["patientId"] in allowed_ids]
    for tsk in tasks:
        checked = st.checkbox(
            f"{tsk['title']} ({tsk['patientId']} · due {tsk['dueDate']})",
            value=bool(tsk["completed"]),
            key=f"task_{tsk['id']}",
        )
        if checked != tsk["completed"]:
            tsk["completed"] = checked
            save_db(db)
            st.rerun()


def render_alerts(db: Dict[str, Any], user: Dict[str, Any], lang: str) -> None:
    st.markdown(f"### {t(lang, 'nav_alerts')}")
    patients = get_visible_patients(db, user)
    if patients:
        with st.expander(f"🚨 {t(lang, 'raise_alert')}", expanded=False):
            with st.form("raise_alert_form"):
                p_map = {p["patientId"]: f"{p['name']} ({p['patientId']})" for p in patients}
                pid = st.selectbox("Patient", list(p_map.keys()), format_func=lambda x: p_map[x])
                priority = st.selectbox("Priority", ["high", "critical", "medium", "low"])
                symptoms = st.text_area("Symptoms / Issue")
                if st.form_submit_button(t(lang, "raise_alert"), type="primary"):
                    if symptoms.strip():
                        p_obj = next(p for p in patients if p["patientId"] == pid)
                        db["alerts"].insert(
                            0,
                            {
                                "id": f"alt-{uuid.uuid4().hex[:8]}",
                                "patientId": pid,
                                "patientName": p_obj["name"],
                                "symptoms": symptoms.strip(),
                                "priority": priority,
                                "status": "open",
                                "assignedDoctorName": "Dr. Ananya Reddy",
                                "createdAt": now_iso(),
                                "resolutionNote": "",
                            },
                        )
                        append_audit(db, user, f"Raised {priority} alert", pid)
                        save_db(db)
                        play_alert_chime(priority)
                        st.success("Alert raised!")
                        st.rerun()

    for alert in get_visible_alerts(db, user):
        with st.container(border=True):
            c1, c2 = st.columns([3, 1])
            with c1:
                st.markdown(
                    f'<span class="cf-alert-badge">{html.escape(alert["priority"].upper())}</span> '
                    f'<strong>{html.escape(alert["patientName"])} ({html.escape(alert["patientId"])})</strong> '
                    f'— {html.escape(alert["status"].upper())}',
                    unsafe_allow_html=True,
                )
                st.write(alert["symptoms"])
            with c2:
                if user["role"] in ("doctor", "staff", "admin"):
                    new_status = st.selectbox(
                        "Status",
                        ["open", "acknowledged", "in_review", "resolved"],
                        index=["open", "acknowledged", "in_review", "resolved"].index(alert["status"]),
                        key=f"astatus_{alert['id']}",
                    )
                    if new_status != alert["status"]:
                        alert["status"] = new_status
                        save_db(db)
                        st.rerun()

            if user["role"] in ("doctor", "staff", "admin"):
                note_val = st.text_input(
                    t(lang, "alert_note"),
                    value=alert.get("resolutionNote", ""),
                    key=f"anote_{alert['id']}",
                )
                if st.button(t(lang, "save_note"), key=f"asave_{alert['id']}"):
                    alert["resolutionNote"] = note_val.strip() or alert.get("resolutionNote", "")
                    append_audit(db, user, "Updated alert note", alert["patientId"])
                    save_db(db)
                    st.success("Alert note saved.")
            elif alert.get("resolutionNote"):
                st.caption(f"Doctor Note: {alert['resolutionNote']}")


def render_handover(db: Dict[str, Any], user: Dict[str, Any], lang: str) -> None:
    st.markdown(f"### {t(lang, 'worklog_title')} & {t(lang, 'handover_title')}")
    tab1, tab2 = st.tabs([t(lang, "worklog_title"), t(lang, "handover_title")])

    with tab1:
        wl_audio = st.audio_input("Dictate worklog note", key="wl_audio_rec")
        if wl_audio is not None and st.button("Convert Worklog Speech to Text"):
            try:
                text = transcribe_audio_bytes(wl_audio.getvalue(), wl_audio.type or "audio/wav", lang)
                if text:
                    st.session_state["worklog_voice_draft"] = text
                    st.rerun()
            except Exception as exc:
                st.error(str(exc))

        with st.form("worklog_form", clear_on_submit=True):
            c1, c2, c3 = st.columns(3)
            pts = c1.number_input("Patients Consulted", 0, 200, 8)
            reps = c2.number_input("Reports Reviewed", 0, 200, 5)
            procs = c3.number_input("Procedures", 0, 50, 1)
            notes = st.text_area("Notes", value=st.session_state.get("worklog_voice_draft", ""))
            if st.form_submit_button("Save Worklog", type="primary"):
                st.session_state["worklog_voice_draft"] = ""
                db["worklogs"].insert(
                    0,
                    {
                        "id": f"wl-{uuid.uuid4().hex[:8]}",
                        "doctorName": user["name"],
                        "date": days_from_now(0),
                        "patientsConsulted": int(pts),
                        "reportsReviewed": int(reps),
                        "proceduresCompleted": int(procs),
                        "notes": notes.strip(),
                        "createdAt": now_iso(),
                    },
                )
                save_db(db)
                st.success("Worklog saved.")
                st.rerun()

        for wl in db["worklogs"][:8]:
            st.markdown(
                f'<div class="cf-card"><strong>{html.escape(wl["date"])} — {html.escape(wl["doctorName"])}</strong>'
                f' · Patients: {wl["patientsConsulted"]}, Reports: {wl["reportsReviewed"]}'
                f'<div style="color:#cbd5e1;margin-top:0.25rem;">{html.escape(wl.get("notes",""))}</div></div>',
                unsafe_allow_html=True,
            )

    with tab2:
        patients = get_visible_patients(db, user)
        if patients:
            pid = st.selectbox(
                "Patient",
                [p["patientId"] for p in patients],
                format_func=lambda x: next(f"{p['name']} ({p['patientId']})" for p in patients if p["patientId"] == x),
                key="ho_patient",
            )
            p_obj = next(p for p in patients if p["patientId"] == pid)
            if st.button(f"✨ {t(lang, 'gen_handover')}"):
                try:
                    with st.spinner("Generating handover summary..."):
                        reps = [r for r in db["reports"] if r["patientId"] == pid]
                        res = generate_handover(p_obj, reps, lang)
                        st.info(res.get("handoverSummary", ""))
                        if res.get("keyRisks"):
                            st.write("**Key Risks:**", ", ".join(res["keyRisks"]))
                except Exception as exc:
                    st.error(str(exc))

            ho_audio = st.audio_input("Dictate handover note", key="ho_audio_rec")
            if ho_audio is not None and st.button("Convert Handover Speech to Text"):
                try:
                    text = transcribe_audio_bytes(ho_audio.getvalue(), ho_audio.type or "audio/wav", lang)
                    if text:
                        st.session_state["handover_voice_draft"] = text
                        st.rerun()
                except Exception as exc:
                    st.error(str(exc))

            ho_note = st.text_area(
                "Handover Note",
                value=st.session_state.get("handover_voice_draft", ""),
                key="ho_note_text",
            )
            if st.button(t(lang, "save_handover"), type="primary") and ho_note.strip():
                st.session_state["handover_voice_draft"] = ""
                db.setdefault("handoverNotes", []).insert(
                    0,
                    {
                        "id": f"ho-{uuid.uuid4().hex[:8]}",
                        "patientId": pid,
                        "author": user["name"],
                        "note": ho_note.strip(),
                        "createdAt": now_iso(),
                    },
                )
                append_audit(db, user, "Saved handover note", pid)
                save_db(db)
                st.success("Handover note saved.")
                st.rerun()

            for h in [x for x in db.get("handoverNotes", []) if x["patientId"] == pid][:6]:
                st.markdown(
                    f'<div class="cf-card"><strong>{html.escape(h["author"])}</strong> · {html.escape(h["createdAt"][:16])}'
                    f'<div style="color:#cbd5e1;margin-top:0.25rem;">{html.escape(h["note"])}</div></div>',
                    unsafe_allow_html=True,
                )


def render_discharge(db: Dict[str, Any], user: Dict[str, Any], lang: str) -> None:
    st.markdown(f"### {t(lang, 'nav_discharge')}")
    patients = get_visible_patients(db, user)
    if user["role"] in ("doctor", "admin") and patients:
        pid = st.selectbox(
            "Patient",
            [p["patientId"] for p in patients],
            format_func=lambda x: next(f"{p['name']} ({p['patientId']})" for p in patients if p["patientId"] == x),
            key="dis_patient",
        )
        if st.button(t(lang, "gen_discharge"), type="primary"):
            try:
                p_obj = next(p for p in patients if p["patientId"] == pid)
                reps = [r for r in db["reports"] if r["patientId"] == pid]
                with st.spinner("Drafting discharge summary..."):
                    draft = generate_discharge_draft(p_obj, reps, lang)
                    draft_obj = {
                        "id": f"dis-{uuid.uuid4().hex[:8]}",
                        "patientId": pid,
                        "patientName": p_obj["name"],
                        "summary": draft.get("summary", ""),
                        "patientInstructions": draft.get("patientInstructions", ""),
                        "medicationSchedule": draft.get("medicationSchedule", ""),
                        "followUpInstructions": draft.get("followUpInstructions", ""),
                        "warningSigns": draft.get("warningSigns", ""),
                        "approved": False,
                        "approvedBy": "",
                        "createdAt": now_iso(),
                    }
                    db["dischargeDrafts"].insert(0, draft_obj)
                    save_db(db)
                    st.rerun()
            except Exception as exc:
                st.error(str(exc))

    for d in db["dischargeDrafts"]:
        with st.container(border=True):
            st.markdown(
                f"**{d['patientName']} ({d['patientId']})** — "
                f"{'✅ APPROVED' if d['approved'] else '⏳ DRAFT'}"
            )
            st.write(d["summary"])
            st.caption(f"Medicines: {d['medicationSchedule']}")
            st.caption(f"Warning signs: {d['warningSigns']}")
            if not d["approved"] and user["role"] in ("doctor", "admin"):
                if st.button(t(lang, "approve_discharge"), key=f"app_{d['id']}"):
                    d["approved"] = True
                    d["approvedBy"] = user["name"]
                    append_audit(db, user, "Approved discharge summary", d["patientId"])
                    save_db(db)
                    st.rerun()


def render_feedback(db: Dict[str, Any], user: Dict[str, Any], lang: str) -> None:
    st.markdown(f"### {t(lang, 'nav_feedback')}")
    with st.form("feedback_form", clear_on_submit=True):
        rating = st.slider("Overall Experience", 1, 5, 5)
        suggestions = st.text_area("Suggestions or Feedback")
        if st.form_submit_button(t(lang, "submit_feedback"), type="primary"):
            db["feedback"].insert(
                0,
                {
                    "id": f"fb-{uuid.uuid4().hex[:8]}",
                    "name": user["name"],
                    "rating": rating,
                    "suggestions": suggestions.strip(),
                    "createdAt": now_iso(),
                },
            )
            save_db(db)
            st.success("Thank you for your feedback!")
            st.rerun()
    for f in db["feedback"][:10]:
        st.markdown(
            f'<div class="cf-card"><strong>{html.escape(f["name"])}</strong> — {"⭐" * f["rating"]}'
            f'<div style="color:#cbd5e1;margin-top:0.2rem;">{html.escape(f.get("suggestions",""))}</div></div>',
            unsafe_allow_html=True,
        )


def render_audit(db: Dict[str, Any], lang: str) -> None:
    st.markdown(f"### {t(lang, 'nav_audit')}")
    if db.get("auditLogs"):
        st.dataframe(pd.DataFrame(db["auditLogs"]), use_container_width=True, hide_index=True)


def main() -> None:
    init_state()
    db = load_db()

    user = st.session_state["user"]
    if not user:
        render_login(db)
        return

    lang = st.session_state["lang"]
    role = user["role"]

    with st.sidebar:
        st.markdown(f"## 🏥 {t(lang, 'brand_name')}")
        render_caption_pill(lang)
        st.write("")

        lang_choice = st.selectbox(
            "Language",
            options=["en", "te", "hi"],
            index=["en", "te", "hi"].index(lang),
            format_func=lambda x: {"en": "English", "te": "తెలుగు", "hi": "हिंदी"}[x],
            key="sidebar_lang_select",
        )
        if lang_choice != lang:
            st.session_state["lang"] = lang_choice
            st.rerun()

        nav_items = ["overview", "assistant", "journey", "tasks", "alerts"]
        if role in ("doctor", "staff", "admin"):
            nav_items.append("handover")
        if role in ("doctor", "admin", "patient", "caregiver"):
            nav_items.append("discharge")
        nav_items.append("feedback")
        if role == "admin":
            nav_items.append("audit")

        selected = st.radio(
            "Navigation",
            options=nav_items,
            format_func=lambda k: t(lang, f"nav_{k}"),
            label_visibility="collapsed",
        )

        st.divider()
        st.session_state["sound_enabled"] = st.toggle(
            t(lang, "sound_on") if st.session_state["sound_enabled"] else t(lang, "sound_off"),
            value=st.session_state["sound_enabled"],
        )
        if st.button(t(lang, "sign_out"), use_container_width=True):
            st.session_state["user"] = None
            st.session_state["last_tts_audio"] = None
            st.rerun()

    if selected == "overview":
        render_overview(db, user, lang)
    elif selected == "assistant":
        render_ai_assistant(db, user, lang)
    elif selected == "journey":
        render_journey(db, user, lang)
    elif selected == "tasks":
        render_tasks(db, user, lang)
    elif selected == "alerts":
        render_alerts(db, user, lang)
    elif selected == "handover":
        render_handover(db, user, lang)
    elif selected == "discharge":
        render_discharge(db, user, lang)
    elif selected == "feedback":
        render_feedback(db, user, lang)
    elif selected == "audit":
        render_audit(db, lang)


if __name__ == "__main__":
    main()
