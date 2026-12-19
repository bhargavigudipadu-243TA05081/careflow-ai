
import streamlit as st
import sqlite3, json, uuid, os, io, random, hashlib, secrets
from datetime import datetime, date, timedelta
import pandas as pd
import numpy as np
import streamlit.components.v1 as components
try:
    from streamlit_mic_recorder import speech_to_text
    MIC_RECORDER_AVAILABLE = True
except ModuleNotFoundError:
    # Keep the app usable if the optional microphone package is unavailable.
    MIC_RECORDER_AVAILABLE = False
    speech_to_text = None

APP_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(APP_DIR, "careflow.db")

st.set_page_config(page_title="CareFlow AI", page_icon="🏥", layout="wide")


st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&display=swap');
:root { --bg:#080d18; --panel:#101a2b; --ink:#f4f8ff; --muted:#c0cee0; --blue:#48a7ff; --green:#39d98a; --line:#29435f; }
html, body, [class*="css"] { font-family:'DM Sans',sans-serif; color:var(--ink)!important; }
.stApp { background:radial-gradient(circle at 80% 0%,#102b48 0%,#080d18 45%); color:var(--ink)!important; }
[data-testid="stHeader"] { background:rgba(8,13,24,.94); }
.block-container { padding-top:1.8rem; padding-bottom:3rem; max-width:1450px; }
h1,h2,h3,h4,h5,h6 { font-family:'Manrope',sans-serif!important; color:#f5f9ff!important; letter-spacing:-.025em; }
h1 {font-size:2.1rem!important;font-weight:800!important}
h2 {font-size:1.45rem!important;font-weight:750!important}
h3 {font-size:1.12rem!important;font-weight:700!important}
[data-testid="stMarkdownContainer"],[data-testid="stMarkdownContainer"] p,
[data-testid="stMarkdownContainer"] li,[data-testid="stCaptionContainer"],
.stCaption,small {color:#c0cee0!important}
[data-testid="stSidebar"] {background:#0d1727;border-right:1px solid #263b56}
[data-testid="stSidebar"] * {color:#edf5ff!important}
[data-testid="stSidebar"] [data-testid="stMarkdownContainer"] h2 {color:#55b4ff!important}
[data-testid="stMetric"] {background:linear-gradient(145deg,#14243a,#101a2b);border:1px solid #294766;padding:17px 18px;border-radius:18px;box-shadow:0 7px 22px rgba(0,0,0,.22)}
[data-testid="stMetricLabel"] {color:#c0cee0!important;font-weight:600}
[data-testid="stMetricValue"] {color:#57b4ff!important;font-family:'Manrope',sans-serif}
[data-testid="stMetricDelta"] {color:#39d98a!important}
.stButton>button,.stDownloadButton>button {border:1px solid #3295e8;border-radius:12px;padding:.58rem 1rem;background:linear-gradient(110deg,#176bb2,#168b79);color:#fff!important;font-weight:700;box-shadow:0 5px 14px rgba(20,125,180,.2)}
.stButton>button:hover,.stDownloadButton>button:hover {border-color:#54e2a0;background:linear-gradient(110deg,#2187d5,#16a078);color:#fff!important;transform:translateY(-1px)}
.stButton>button:disabled {background:#26364a!important;color:#91a2b8!important}
.stTextInput label,.stTextArea label,.stNumberInput label,.stDateInput label,.stSelectbox label,.stMultiSelect label,.stRadio label,.stCheckbox label,.stFileUploader label {color:#e4efff!important}
.stTextInput input,.stTextArea textarea,.stNumberInput input,.stDateInput input,[data-baseweb="select"]>div {color:#f5f9ff!important;-webkit-text-fill-color:#f5f9ff!important;background:#111f33!important;border:1px solid #385574!important;border-radius:11px!important}
.stTextInput input::placeholder,.stTextArea textarea::placeholder {color:#a9bbd0!important;-webkit-text-fill-color:#a9bbd0!important}
[data-baseweb="select"] * {color:#f5f9ff!important}
[data-baseweb="popover"],[data-baseweb="menu"],[role="listbox"] {background:#14243a!important;color:#f5f9ff!important}
[role="option"] {color:#f5f9ff!important}
[data-testid="stDataFrame"],[data-testid="stTable"] {border:1px solid #2b4562;border-radius:14px;overflow:hidden}
[data-testid="stDataFrame"] * {color:#eaf3ff!important}
div[data-testid="stExpander"] {background:#101d30;border:1px solid #2a4562;border-radius:14px}
div[data-testid="stExpander"] summary {color:#f4f8ff!important}
[data-testid="stForm"] {background:#101d30;padding:18px;border:1px solid #2a4562;border-radius:18px}
.stAlert {border-radius:14px}
hr {border-color:#2a405b!important}
a {color:#66bdff!important}
a:hover {color:#52e2a0!important}
[data-testid="stFileUploader"] {background:#101d30;border:1px dashed #3c668b;border-radius:14px;padding:10px}
[data-testid="stFileUploader"] * {color:#eaf3ff!important}
[data-testid="stProgressBar"]>div>div {background:#39d98a!important}
</style>
""", unsafe_allow_html=True)


def db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS patients(
            patient_id TEXT PRIMARY KEY, name TEXT, age INTEGER, gender TEXT,
            phone TEXT, address TEXT, medical_history TEXT, created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS appointments(
            id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id TEXT, appt_date TEXT,
            department TEXT, status TEXT, notes TEXT
        );
        CREATE TABLE IF NOT EXISTS records(
            id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id TEXT, record_type TEXT,
            title TEXT, details TEXT, created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS queue(
            id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id TEXT, department TEXT,
            priority TEXT, arrival_time TEXT, wait_minutes INTEGER, status TEXT
        );
        CREATE TABLE IF NOT EXISTS tasks(
            id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id TEXT, task TEXT,
            category TEXT, due_date TEXT, status TEXT, owner TEXT
        );
        CREATE TABLE IF NOT EXISTS handovers(
            id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id TEXT, summary TEXT,
            pending_items TEXT, acknowledged INTEGER DEFAULT 0, created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS alerts(
            id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id TEXT, message TEXT,
            severity TEXT, status TEXT, created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS caregivers(
            id INTEGER PRIMARY KEY AUTOINCREMENT, patient_id TEXT, name TEXT,
            relationship TEXT, phone TEXT, access_notes TEXT
        );
        CREATE TABLE IF NOT EXISTS family_members(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            owner_username TEXT NOT NULL,
            patient_id TEXT NOT NULL UNIQUE,
            member_label TEXT NOT NULL,
            created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS auth_users(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            patient_id TEXT,
            email TEXT,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS dataset_imports(
            id INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT, table_name TEXT,
            rows_imported INTEGER, imported_at TEXT
        );
        CREATE TABLE IF NOT EXISTS doctor_presence(
            username TEXT PRIMARY KEY, display_name TEXT, status TEXT DEFAULT 'Available',
            location_note TEXT DEFAULT '', updated_at TEXT
        );
        CREATE TABLE IF NOT EXISTS doctor_worklog(
            id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, work_date TEXT,
            activity TEXT, status TEXT, notes TEXT, created_at TEXT
        );
        CREATE TABLE IF NOT EXISTS feedback(
            id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, role TEXT,
            rating INTEGER, category TEXT, comments TEXT, created_at TEXT
        );
        """)
        count = c.execute("SELECT COUNT(*) FROM patients").fetchone()[0]
        if count == 0:
            seed_demo(c)

def seed_demo(c):
    names = ["Ravi Kumar","Anita Sharma","Suresh Reddy","Meena Rao","Arjun Das",
             "Lakshmi Devi","Kiran Patel","Fatima Khan","Vikram Singh","Priya Nair",
             "Manoj Gupta","Divya Iyer","Rahul Verma","Sita Kumari","Naveen Raju"]
    depts = ["General Medicine","Cardiology","Orthopedics","Dermatology","Neurology"]
    for i, name in enumerate(names, 1):
        pid = f"CF{1000+i}"
        c.execute("INSERT INTO patients VALUES(?,?,?,?,?,?,?,?)",
                  (pid,name,random.randint(18,78),random.choice(["Female","Male","Other"]),
                   f"9{random.randint(100000000,999999999)}","Demo City",
                   random.choice(["Hypertension","No major history recorded","Type 2 diabetes","Asthma"]),
                   datetime.now().isoformat(timespec="seconds")))
        c.execute("INSERT INTO appointments(patient_id,appt_date,department,status,notes) VALUES(?,?,?,?,?)",
                  (pid,(date.today()+timedelta(days=random.randint(-5,10))).isoformat(),
                   random.choice(depts),random.choice(["Scheduled","Completed","Missed"]),"Demo appointment"))
        c.execute("INSERT INTO tasks(patient_id,task,category,due_date,status,owner) VALUES(?,?,?,?,?,?)",
                  (pid,"Follow-up appointment","Follow-up",(date.today()+timedelta(days=random.randint(-3,8))).isoformat(),
                   random.choice(["Pending","Completed"]), "Hospital staff"))
        c.execute("INSERT INTO records(patient_id,record_type,title,details,created_at) VALUES(?,?,?,?,?)",
                  (pid,"Encounter","Consultation record","Synthetic demonstration encounter",datetime.now().isoformat(timespec="seconds")))
        if i % 3 == 0:
            c.execute("INSERT INTO queue(patient_id,department,priority,arrival_time,wait_minutes,status) VALUES(?,?,?,?,?,?)",
                      (pid,random.choice(depts),random.choice(["Normal","Urgent"]),
                       datetime.now().isoformat(timespec="minutes"),random.randint(5,90),"Waiting"))
    c.commit()

def q(sql, params=()):
    with db() as c:
        return pd.read_sql_query(sql, c, params=params)

def execute(sql, params=()):
    with db() as c:
        cur = c.execute(sql, params)
        c.commit()
        return cur.lastrowid

def patient_options():
    df = q("SELECT patient_id, name FROM patients ORDER BY name")
    return {f"{r.patient_id} — {r.name}": r.patient_id for r in df.itertuples()}

def continuity(patient_id):
    tasks = q("SELECT status FROM tasks WHERE patient_id=?", (patient_id,))
    if tasks.empty:
        return 0, 0, 0
    total = len(tasks)
    completed = int((tasks["status"] == "Completed").sum())
    return round(100*completed/total), completed, total

def page_header(title, desc):
    st.title(title)
    st.caption(desc)


# A visual banner changes whenever a different CareFlow module is selected.
DOMAIN_VISUALS = {
    "Overview Dashboard": ("Care journey overview", "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1600&q=85"),
    "1. Patient Registration": ("Patient registration", "https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fit=crop&w=1600&q=85"),
    "2. Symptom & Voice Assistant": ("Voice-enabled patient support", "https://images.unsplash.com/photo-1559757175-0eb30cd8c063?auto=format&fit=crop&w=1600&q=85"),
    "3. Medical Records & Report Scanner": ("Digital medical records", "https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1600&q=85"),
    "4. Hospital Journey Tracker": ("Hospital journey tracking", "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1600&q=85"),
    "5. Doctor Handover & Care Coordination": ("Care team coordination", "https://images.unsplash.com/photo-1551601651-2a8555f1a136?auto=format&fit=crop&w=1600&q=85"),
    "6. Discharge Assistant": ("Safe discharge planning", "https://images.unsplash.com/photo-1584982751601-97dcc096659c?auto=format&fit=crop&w=1600&q=85"),
    "7. Post-Discharge & Caregiver": ("Recovery and caregiver support", "https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?auto=format&fit=crop&w=1600&q=85"),
    "8. Continuity Score & Alerts": ("Continuity of care", "https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=1600&q=85"),
    "Synthea Dataset Management": ("Healthcare data management", "https://images.unsplash.com/photo-1559757148-5c350d0d3c56?auto=format&fit=crop&w=1600&q=85"),
    "ML Model Training": ("AI and healthcare analytics", "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1600&q=85"),
    "Reports & Settings": ("Reports and insights", "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1600&q=85"),
}

DOMAIN_COPY = {
    "Overview Dashboard": "Welcome to CareFlow AI. Review the patient journey, hospital activity, and continuity of care.",
    "1. Patient Registration": "Patient registration. Create and manage patient profiles and appointments.",
    "2. Symptom & Voice Assistant": "Symptom and voice assistant. Share symptoms using your voice or by typing. A department suggestion is for human review only.",
    "3. Medical Records & Report Scanner": "Medical records. Upload and review patient reports and linked records.",
    "4. Hospital Journey Tracker": "Hospital journey tracker. Follow queues, consultations, investigations, treatment, and discharge.",
    "5. Doctor Handover & Care Coordination": "Doctor handover. Review pending tasks and coordinate the care team.",
    "6. Discharge Assistant": "Discharge assistant. Prepare a draft summary and care checklist for clinician approval.",
    "7. Post-Discharge & Caregiver": "Post-discharge care. Follow reminders, appointments, and caregiver updates.",
    "8. Continuity Score & Alerts": "Continuity score and alerts. Review incomplete care activities and workflow alerts.",
    "Synthea Dataset Management": "Dataset management. Import and inspect synthetic healthcare data.",
    "ML Model Training": "Machine learning. Explore demonstration models and workflow analytics.",
    "Reports & Settings": "Reports and settings. Review reports and configure the demonstration."
}

def render_domain_banner(selected_page, spoken_language):
    title, image_url = DOMAIN_VISUALS.get(selected_page, ("CareFlow AI", DOMAIN_VISUALS["Overview Dashboard"][1]))
    voice_copy = DOMAIN_COPY.get(selected_page, "Welcome to CareFlow AI.")
    try:
        from deep_translator import GoogleTranslator
        target = {"English":"en", "Telugu":"te", "Hindi":"hi"}.get(spoken_language, "en")
        if target != "en":
            title = GoogleTranslator(source="auto", target=target).translate(title)
            voice_copy = GoogleTranslator(source="auto", target=target).translate(voice_copy)
    except Exception:
        pass
    lang = {"English": "en-US", "Telugu": "te-IN", "Hindi": "hi-IN"}.get(spoken_language, "en-US")
    banner = f"""
    <div style="position:relative;min-height:190px;border-radius:20px;overflow:hidden;margin:4px 0 22px;
      background:linear-gradient(90deg,rgba(4,12,25,.94),rgba(4,12,25,.48)),url('{image_url}') center/cover;">
      <div style="padding:25px 28px;max-width:850px;">
        <div style="color:#65dca5;font-size:12px;font-weight:800;letter-spacing:2px;">CAREFLOW AI • YOUR CARE JOURNEY</div>
        <div style="color:white;font-size:27px;font-weight:800;margin:8px 0;">{title}</div>
        <div style="color:#e4efff;font-size:14px;">{voice_copy}</div>
        <button onclick="const u=new SpeechSynthesisUtterance({json.dumps(voice_copy)});u.lang='{lang}';window.speechSynthesis.cancel();window.speechSynthesis.speak(u);"
          style="margin-top:15px;background:linear-gradient(100deg,#176bb2,#168b79);border:1px solid #67c7ff;
          color:white;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer;">🔊 Listen to this section</button>
      </div>
    </div>
    """
    components.html(banner, height=220)

init_db()

# Hospital-issued demo accounts for non-patient roles. In production, provision these
# credentials through an administrator and replace this demo authentication layer.
DEMO_ACCOUNTS = {
    "admin": ("admin123", "Admin"),
    "doctor": ("doctor123", "Doctor"),
    "staff": ("staff123", "Hospital Staff"),
    "caregiver": ("caregiver123", "Caregiver"),
}

def _password_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 200000).hex()
    return f"{salt}${digest}"

def _password_matches(password, stored):
    try:
        salt, expected = stored.split("$", 1)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 200000).hex()
        return secrets.compare_digest(actual, expected)
    except Exception:
        return False

if "authenticated" not in st.session_state:
    st.session_state.authenticated = False

if not st.session_state.authenticated:
    st.markdown("""
    <style>
    [data-testid="stAppViewContainer"] {background:radial-gradient(circle at 8% 8%,#203c70 0%,#101b38 38%,#080f20 78%);}
    .login-shell {max-width:1120px;margin:2vh auto 1rem;border:1px solid rgba(255,255,255,.18);border-radius:30px;overflow:hidden;background:rgba(13,24,48,.86);box-shadow:0 28px 90px rgba(0,0,0,.48);backdrop-filter:blur(18px);}
    .login-hero {min-height:330px;padding:38px;position:relative;overflow:hidden;background:linear-gradient(105deg,rgba(5,14,31,.94) 0%,rgba(8,16,35,.75) 48%,rgba(8,16,35,.28) 100%),url('https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1600&q=90') center/cover;display:flex;flex-direction:column;justify-content:center;}
    .login-kicker {display:inline-block;padding:8px 13px;border-radius:30px;background:rgba(83,205,171,.18);border:1px solid rgba(110,240,204,.4);color:#a8ffe0;font-size:12px;font-weight:800;letter-spacing:2px;}
    .login-title {font-family:Manrope,sans-serif;font-size:clamp(32px,4vw,48px);line-height:1.12;font-weight:850;color:#fff;margin-top:18px;text-shadow:0 3px 18px rgba(0,0,0,.35);}
    .login-sub {font-size:16px;line-height:1.7;color:#e4efff;max-width:650px;margin-top:14px;}
    .care-motion {position:absolute;right:5%;bottom:22px;width:min(410px,42%);height:115px;overflow:hidden;}
    .care-road {position:absolute;left:0;right:0;bottom:13px;height:4px;border-radius:8px;background:linear-gradient(90deg,transparent,#8bdcff,#8bdcff,transparent);box-shadow:0 0 16px #55c9ff;}
    .care-vehicle {position:absolute;bottom:20px;left:-90px;font-size:62px;filter:drop-shadow(0 8px 8px #0008);animation:careDrive 7s ease-in-out infinite;}
    .care-cross {position:absolute;right:16%;top:0;font-size:30px;color:#8df5d0;animation:careFloat 3s ease-in-out infinite;}
    .care-pulse {position:absolute;right:2%;top:23px;font-size:42px;color:#8bdcff;animation:carePulse 1.7s ease-in-out infinite;}
    @keyframes careDrive {0%{transform:translateX(0) translateY(0)}45%{transform:translateX(260px) translateY(-5px)}70%{transform:translateX(300px) translateY(0)}100%{transform:translateX(500px) translateY(0)}}
    @keyframes careFloat {0%,100%{transform:translateY(0) rotate(-8deg)}50%{transform:translateY(-13px) rotate(8deg)}}
    @keyframes carePulse {0%,100%{transform:scale(.9);opacity:.65}50%{transform:scale(1.18);opacity:1}}
    .journey-strip {max-width:1120px;margin:0 auto 16px;padding:14px 18px;border:1px solid #2d5575;border-radius:18px;background:linear-gradient(100deg,#10243a,#12334a);display:flex;justify-content:space-around;gap:10px;flex-wrap:wrap;color:#eaf7ff;font-weight:700;}
    .journey-strip span {white-space:nowrap}.journey-strip b {color:#62e5b1;margin-right:6px}
    .example-card {background:linear-gradient(145deg,#142943,#102033);border:1px solid #315474;border-radius:16px;padding:15px 16px;min-height:125px;}
    .example-card strong {color:#8deac8;font-size:15px}.example-card p {color:#d8e7f7;font-size:13px;line-height:1.55;margin:7px 0 0}
    @media(max-width:700px){.care-motion{opacity:.35;width:75%;right:0}.login-hero{padding:25px;min-height:300px}.journey-strip{justify-content:flex-start}}
    @media(prefers-reduced-motion:reduce){.care-vehicle,.care-cross,.care-pulse{animation:none!important}}
    </style>
    <div class="login-shell"><div class="login-hero">
      <div><div class="login-kicker">CARE • CONNECT • CONTINUE</div>
      <div class="login-title">Care that moves with you.</div>
      <div class="login-sub">One connected journey from your first hospital visit to your recovery at home. Choose your access type to get started.</div></div>
      <div class="care-motion" aria-hidden="true"><div class="care-cross">✚</div><div class="care-pulse">♡</div><div class="care-road"></div><div class="care-vehicle">🚑</div></div>
    </div></div>
    <div class="journey-strip"><span><b>01</b> Register</span><span>→</span><span><b>02</b> Consult</span><span>→</span><span><b>03</b> Treatment</span><span>→</span><span><b>04</b> Discharge</span><span>→</span><span><b>05</b> Recovery</span></div>
    """, unsafe_allow_html=True)
    col1, col2, col3 = st.columns([0.6, 1.2, 0.6])
    with col2:
        selected_role = st.selectbox("Choose your domain", ["Patient", "Doctor", "Admin", "Hospital Staff", "Caregiver"], key="entry_role")
        if selected_role == "Patient":
            login_mode = st.radio("Patient access", ["Login", "Create account"], horizontal=True, key="patient_access_mode")
            if login_mode == "Create account":
                with st.form("patient_signup_form"):
                    patient_name = st.text_input("Full name", placeholder="Enter your full name")
                    patient_email = st.text_input("Email (optional, recommended for recovery)", placeholder="name@example.com")
                    patient_password = st.text_input("Create password", type="password")
                    patient_confirm = st.text_input("Confirm password", type="password")
                    signup = st.form_submit_button("Create patient account", use_container_width=True)
                if signup:
                    clean_name = patient_name.strip()
                    if not clean_name or len(patient_password) < 8:
                        st.error("Enter your name and a password with at least 8 characters.")
                    elif patient_password != patient_confirm:
                        st.error("The passwords do not match.")
                    else:
                        username = clean_name.lower()
                        with db() as conn:
                            exists = conn.execute("SELECT id FROM auth_users WHERE username=? AND role='Patient'", (username,)).fetchone()
                            if exists:
                                st.error("An account with this name already exists. Please log in or contact the hospital for help.")
                            else:
                                pid = "CF" + uuid.uuid4().hex[:8].upper()
                                conn.execute("INSERT INTO patients(patient_id,name,age,gender,phone,address,medical_history,created_at) VALUES(?,?,?,?,?,?,?,?)",
                                             (pid, clean_name, None, "Not specified", "", "", "No medical history added yet", datetime.now().isoformat(timespec="seconds")))
                                conn.execute("INSERT INTO auth_users(username,password_hash,role,patient_id,email,created_at) VALUES(?,?,?,?,?,?)",
                                             (username, _password_hash(patient_password), "Patient", pid, patient_email.strip() or None, datetime.now().isoformat(timespec="seconds")))
                                conn.execute("INSERT INTO family_members(owner_username,patient_id,member_label,created_at) VALUES(?,?,?,?)",
                                             (username, pid, "Primary profile", datetime.now().isoformat(timespec="seconds")))
                                conn.commit()
                        st.success(f"Account created. Your Patient ID is {pid}. Please log in.")
            else:
                with st.form("patient_login_form"):
                    patient_name_login = st.text_input("Full name", placeholder="Enter the name used during registration")
                    patient_pass_login = st.text_input("Password", type="password")
                    patient_login = st.form_submit_button("Login to Patient Dashboard", use_container_width=True)
                if patient_login:
                    username = patient_name_login.strip().lower()
                    with db() as conn:
                        account = conn.execute("SELECT username,password_hash,role,patient_id FROM auth_users WHERE username=? AND role='Patient'", (username,)).fetchone()
                    if account and _password_matches(patient_pass_login, account["password_hash"]):
                        st.session_state.authenticated = True
                        st.session_state.logged_in_role = "Patient"
                        st.session_state.logged_in_username = account["username"]
                        st.session_state.active_patient_id = account["patient_id"]
                        st.rerun()
                    else:
                        st.error("We couldn't verify that patient account. Check your name and password, or create an account first.")
        else:
            st.markdown(f"### {selected_role} login")
            st.caption("This account and its login credentials must be provided by the hospital administrator.")
            with st.form("hospital_role_login_form"):
                username = st.text_input("Hospital-issued username", placeholder="Enter your assigned username")
                password = st.text_input("Password", type="password")
                submitted = st.form_submit_button("Continue securely  →", use_container_width=True)
            if submitted:
                account = DEMO_ACCOUNTS.get(username.strip().lower())
                if account and password == account[0] and account[1] == selected_role:
                    st.session_state.authenticated = True
                    st.session_state.logged_in_role = account[1]
                    st.session_state.logged_in_username = username.strip().lower()
                    st.rerun()
                else:
                    st.error("Invalid hospital-issued credentials for the selected role. Please contact your hospital administrator.")
            with st.expander("Demo credentials for testing only"):
                demo = {"Admin":"admin / admin123", "Doctor":"doctor / doctor123", "Hospital Staff":"staff / staff123", "Caregiver":"caregiver / caregiver123"}
                st.code(demo.get(selected_role, ""))
        st.markdown("### See how CareFlow AI helps patients")
        ex1, ex2, ex3 = st.columns(3)
        with ex1:
            st.markdown("<div class='example-card'><strong>🗣️ Example 1 · Tell us how you feel</strong><p>Patient says: “I have had a fever since yesterday.” The assistant collects basic details and suggests a department for hospital review.</p></div>", unsafe_allow_html=True)
        with ex2:
            st.markdown("<div class='example-card'><strong>🧾 Example 2 · Understand your next step</strong><p>After consultation, the patient can see tests, appointments and instructions in a simple step-by-step journey.</p></div>", unsafe_allow_html=True)
        with ex3:
            st.markdown("<div class='example-card'><strong>🏡 Example 3 · Continue care at home</strong><p>After discharge, patients can view follow-up dates and reminders. An authorised caregiver can help track pending tasks.</p></div>", unsafe_allow_html=True)
        with st.expander("▶ Watch a sample patient journey"):
            st.markdown("**Sample:** Lakshmi registers → reports a cough → meets the doctor → receives a test request → gets doctor-approved discharge instructions → sees a follow-up reminder.")
            st.info("This is an illustrative demo journey, not a real patient record or medical advice.")
    st.stop()

# Role-specific navigation. These are demonstration roles; production authentication
# and server-side authorization must be added before using real patient information.
ALL_PAGES = [
    "Overview Dashboard", "1. Patient Registration", "2. Symptom & Voice Assistant",
    "3. Medical Records & Report Scanner", "4. Hospital Journey Tracker",
    "5. Doctor Handover & Care Coordination", "6. Discharge Assistant",
    "7. Post-Discharge & Caregiver", "8. Continuity Score & Alerts",
    "Synthea Dataset Management", "ML Model Training", "Reports & Settings",
    "AI Care Assistant", "Doctor Availability & Worklog", "Feedback"
]
ROLE_PAGES = {
    "Admin": ALL_PAGES,
    "Doctor": ["Overview Dashboard", "2. Symptom & Voice Assistant", "3. Medical Records & Report Scanner",
               "4. Hospital Journey Tracker", "5. Doctor Handover & Care Coordination",
               "6. Discharge Assistant", "8. Continuity Score & Alerts", "Doctor Availability & Worklog"],
    "Hospital Staff": ["Overview Dashboard", "1. Patient Registration", "4. Hospital Journey Tracker",
                       "5. Doctor Handover & Care Coordination", "7. Post-Discharge & Caregiver",
                       "8. Continuity Score & Alerts", "Doctor Availability & Worklog"],
    "Patient": ["Overview Dashboard", "Family Members", "2. Symptom & Voice Assistant", "3. Medical Records & Report Scanner",
                "4. Hospital Journey Tracker", "7. Post-Discharge & Caregiver", "AI Care Assistant", "Doctor Availability & Worklog", "Feedback"],
    "Caregiver": ["Overview Dashboard", "3. Medical Records & Report Scanner",
                  "4. Hospital Journey Tracker", "7. Post-Discharge & Caregiver",
                  "8. Continuity Score & Alerts", "AI Care Assistant",
                  "Doctor Availability & Worklog", "Feedback"]
}

with st.sidebar:
    st.markdown("## 🏥 CareFlow AI")
    st.caption("Hospital Journey & Continuity of Care")
    role = st.session_state.logged_in_role
    st.success(f"Signed in as {role}")
    if st.button("Log out", use_container_width=True):
        for _key in ["authenticated", "logged_in_role", "logged_in_username", "active_patient_id"]:
            st.session_state.pop(_key, None)
        st.session_state.authenticated = False
        st.rerun()
    voice_language = st.selectbox("🌐 Language / భాష / भाषा", ["English", "Telugu", "Hindi"], key="assistant_voice_language")

    # Whole-app translation layer. Static interface text is translated at runtime and cached.
    # Patient-entered content and database values are not intentionally translated.
    try:
        from deep_translator import GoogleTranslator
    except Exception:
        GoogleTranslator = None

    _LANG_CODES = {"English": "en", "Telugu": "te", "Hindi": "hi"}
    _TARGET_LANG = _LANG_CODES.get(voice_language, "en")

    @st.cache_data(show_spinner=False, ttl=86400)
    def _cf_translate_cached(text, target):
        if target == "en" or not text or not text.strip() or GoogleTranslator is None:
            return text
        try:
            return GoogleTranslator(source="auto", target=target).translate(text)
        except Exception:
            return text

    def _cf_translate(value):
        if isinstance(value, str):
            # Leave HTML/CSS/JS blocks intact; translate ordinary UI copy.
            if "<style" in value or "<script" in value or "data:image" in value:
                return value
            return _cf_translate_cached(value, _TARGET_LANG)
        if isinstance(value, (list, tuple)):
            return type(value)(_cf_translate(v) for v in value)
        return value

    # Wrap Streamlit UI functions so headings, messages, controls and navigation
    # are translated consistently after the language selector is chosen.
    def _cf_wrap_ui(name, positional_text=(), keyword_text=(), option_keys=()):
        original = getattr(st, name)
        def wrapped(*args, **kwargs):
            args = list(args)
            for idx in positional_text:
                if idx < len(args):
                    args[idx] = _cf_translate(args[idx])
            for key in keyword_text:
                if key in kwargs:
                    kwargs[key] = _cf_translate(kwargs[key])
            for key in option_keys:
                if key in kwargs:
                    kwargs[key] = _cf_translate(kwargs[key])
            return original(*args, **kwargs)
        setattr(st, name, wrapped)

    for _name in ("title", "header", "subheader", "caption", "success", "error",
                  "warning", "info", "write", "markdown", "button",
                  "form_submit_button", "expander", "tabs"):
        _cf_wrap_ui(_name, positional_text=(0,), keyword_text=("label", "help", "placeholder"))

    for _name in ("selectbox", "radio", "multiselect"):
        if hasattr(st, _name):
            _cf_wrap_ui(_name, positional_text=(0,), keyword_text=("label", "help"),
                        option_keys=("options",))

    for _name in ("text_input", "text_area", "number_input", "date_input",
                  "file_uploader", "checkbox"):
        if hasattr(st, _name):
            _cf_wrap_ui(_name, positional_text=(0,), keyword_text=("label", "help", "placeholder"))

    # Translate all common Streamlit text-producing controls, including status,
    # chat, forms, links and chart labels. Translation is cached per phrase.
    for _name in ("metric", "text", "code", "json", "exception", "balloons",
                  "toast", "status", "chat_message", "chat_input", "page_link", "link_button",
                  "download_button", "progress", "help"):
        if hasattr(st, _name):
            _cf_wrap_ui(_name, positional_text=(0,), keyword_text=("label", "help", "placeholder"))
    _cf_wrap_ui("dataframe", keyword_text=("column_config",))
    _cf_wrap_ui("data_editor", keyword_text=("column_config",))
    _cf_wrap_ui("table", positional_text=(0,))
    # Translate dataframe column labels and common workflow values without
    # altering names, free-text clinical notes, identifiers or report contents.
    _original_dataframe = st.dataframe
    def _cf_dataframe(data=None, *args, **kwargs):
        if isinstance(data, pd.DataFrame) and _TARGET_LANG != "en":
            data = data.rename(columns={c: _cf_translate(str(c)) for c in data.columns})
            common = {"Pending", "Completed", "Overdue", "Scheduled", "Missed",
                      "Waiting", "Urgent", "Normal", "Resolved", "Open",
                      "Available", "In consultation", "On leave", "Unavailable",
                      "In progress"}
            data = data.copy()
            for col in data.columns:
                if data[col].dtype == object:
                    data[col] = data[col].map(lambda v: _cf_translate(v) if isinstance(v, str) and v in common else v)
        return _original_dataframe(data, *args, **kwargs)
    st.dataframe = _cf_dataframe
    all_patient_options = patient_options()
    if role == "Patient":
        owner = st.session_state.get("logged_in_username", "patient")
        with db() as conn:
            linked = conn.execute("SELECT patient_id, member_label FROM family_members WHERE owner_username=? ORDER BY id", (owner,)).fetchall()
            if not linked:
                first = q("SELECT patient_id, name FROM patients ORDER BY created_at LIMIT 1")
                if not first.empty:
                    pid = str(first.iloc[0]["patient_id"])
                    conn.execute("INSERT OR IGNORE INTO family_members(owner_username,patient_id,member_label,created_at) VALUES(?,?,?,?)", (owner,pid,"Primary profile",datetime.now().isoformat(timespec="seconds")))
                    linked = conn.execute("SELECT patient_id, member_label FROM family_members WHERE owner_username=? ORDER BY id", (owner,)).fetchall()
        family_options = {r["member_label"]: r["patient_id"] for r in linked}
        if family_options:
            chosen_label = st.selectbox("Active family profile", list(family_options.keys()), key="family_profile_switcher")
            st.session_state["active_patient_id"] = family_options[chosen_label]
        else:
            st.session_state.pop("active_patient_id", None)
    elif role == "Caregiver" and all_patient_options:
        selected_account = st.selectbox("Linked patient", list(all_patient_options.keys()), key="caregiver_account")
        st.session_state["active_patient_id"] = all_patient_options[selected_account]
    else:
        st.session_state.pop("active_patient_id", None)
    st.divider()
    st.markdown("**Your workspace**")
    page = st.radio("Navigation", ROLE_PAGES[role], key=f"navigation_{role}")
    st.divider()
    st.caption(f"Signed-in account: {st.session_state.get('logged_in_username', 'demo')}")
    st.caption("Demo authentication only. Use synthetic data until secure authentication is configured.")

# Apply a full-page photographic background that changes with the selected module.
# A dark overlay keeps all text and controls readable over the image.
_active_visual = DOMAIN_VISUALS.get(page, DOMAIN_VISUALS["Overview Dashboard"])
_active_bg = _active_visual[1]
st.markdown(f"""
<style>
.stApp {{
  background: linear-gradient(115deg, rgba(3,10,22,.91) 0%, rgba(5,16,31,.78) 52%, rgba(3,12,24,.86) 100%),
              url('{_active_bg}') center center / cover fixed no-repeat !important;
}}
[data-testid="stAppViewContainer"] {{
  background: transparent !important;
}}
[data-testid="stMain"] {{
  background: transparent !important;
}}
.block-container {{
  background: rgba(5, 13, 26, .48);
  border: 1px solid rgba(126, 183, 225, .12);
  border-radius: 22px;
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
  margin-top: 1rem;
  padding: 1.8rem 2rem 3rem;
}}
[data-testid="stSidebar"] {{
  background: rgba(5, 13, 26, .94) !important;
  backdrop-filter: blur(14px);
}}
</style>
""", unsafe_allow_html=True)


# Premium glassmorphism dashboard styling inspired by the supplied reference.
st.markdown("""
<style>
:root { --cf-blue:#28a8ff; --cf-cyan:#37d7ff; --cf-green:#36e0a0; }
.stApp {
 background: linear-gradient(112deg,rgba(2,8,22,.70) 0%,rgba(4,15,34,.55) 48%,rgba(2,10,24,.68) 100%),
             url('{_active_bg}') center center / cover fixed no-repeat !important;
}
[data-testid="stAppViewContainer"] { background:transparent!important; }
[data-testid="stMain"] { background:transparent!important; }
.block-container {
 max-width:1600px!important; padding:1.4rem 1.7rem 2.8rem!important;
 background:rgba(3,9,22,.38)!important;
 border:1px solid rgba(112,184,255,.22)!important;
 border-radius:26px!important;
 box-shadow:0 24px 80px rgba(0,0,0,.48),inset 0 1px 0 rgba(255,255,255,.08)!important;
 backdrop-filter:blur(18px)!important; -webkit-backdrop-filter:blur(18px)!important;
}
[data-testid="stSidebar"] {
 background:linear-gradient(180deg,rgba(7,15,32,.98),rgba(10,25,53,.96))!important;
 border-right:1px solid rgba(87,166,255,.25)!important;
}
[data-testid="stSidebar"] > div:first-child { background:transparent!important; }
[data-testid="stSidebar"] [data-testid="stMarkdownContainer"] h2 { color:#f6fbff!important; letter-spacing:-.04em; }
[data-testid="stSidebar"] [data-testid="stRadio"] label { padding:7px 10px!important; border-radius:12px!important; }
[data-testid="stSidebar"] [data-testid="stRadio"] label:hover { background:rgba(48,151,255,.16)!important; }
[data-testid="stMetric"] {
 background:linear-gradient(145deg,rgba(26,48,83,.78),rgba(8,20,42,.78))!important;
 border:1px solid rgba(91,169,255,.32)!important; border-radius:20px!important;
 box-shadow:0 12px 30px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.09)!important;
 padding:18px!important; min-height:112px;
}
[data-testid="stMetricLabel"] { color:#c4d8f3!important; }
[data-testid="stMetricValue"] { color:#57c5ff!important; font-weight:800!important; }
[data-testid="stMetricDelta"] { color:#49e4a8!important; }
[data-testid="stVerticalBlockBorderWrapper"] > div {
 background:linear-gradient(145deg,rgba(22,39,69,.74),rgba(7,17,36,.78))!important;
 border:1px solid rgba(113,174,235,.22)!important; border-radius:19px!important;
 box-shadow:0 10px 28px rgba(0,0,0,.18),inset 0 1px 0 rgba(255,255,255,.05)!important;
}
[data-testid="stExpander"] { background:rgba(12,27,51,.78)!important; border:1px solid rgba(92,157,221,.28)!important; border-radius:16px!important; }
.stButton>button,.stDownloadButton>button {
 border:1px solid rgba(83,190,255,.65)!important; border-radius:999px!important;
 background:linear-gradient(105deg,#087bd0,#087e83)!important; color:#fff!important;
 padding:.62rem 1.15rem!important; font-weight:750!important;
 box-shadow:0 7px 22px rgba(0,132,220,.24)!important; transition:all .2s ease!important;
}
.stButton>button:hover,.stDownloadButton>button:hover { transform:translateY(-2px)!important; box-shadow:0 10px 28px rgba(0,174,255,.34)!important; }
.stTextInput input,.stTextArea textarea,.stNumberInput input,.stDateInput input,[data-baseweb="select"]>div {
 background:rgba(5,16,35,.92)!important; border:1px solid rgba(103,169,231,.42)!important;
 border-radius:12px!important; color:#f5f9ff!important; -webkit-text-fill-color:#f5f9ff!important;
}
[data-testid="stDataFrame"],[data-testid="stTable"] { border:1px solid rgba(103,169,231,.32)!important; border-radius:15px!important; overflow:hidden!important; }
[data-testid="stHeader"] { background:rgba(3,9,22,.15)!important; }
h1,h2,h3 { text-shadow:0 3px 18px rgba(26,153,255,.15); }
hr { border-color:rgba(105,170,230,.22)!important; }
/* Reduce excess empty space and keep the interface readable. */
[data-testid="stMarkdownContainer"] p,[data-testid="stCaptionContainer"] { color:#c4d4e9!important; }
</style>
""", unsafe_allow_html=True)

render_domain_banner(page, voice_language)

opts = patient_options()
# Patient and caregiver demo views are limited to the selected linked patient.
if role in ["Patient", "Caregiver"]:
    active_pid = st.session_state.get("active_patient_id")
    opts = {label: pid for label, pid in opts.items() if pid == active_pid}
pids = list(opts.values())

if page == "Family Members":
    page_header("My Family", "Manage up to four separate patient profiles under one family account.")
    owner = st.session_state.get("logged_in_username", "patient")
    with db() as conn:
        members = conn.execute("SELECT fm.patient_id, fm.member_label, p.name, p.age, p.gender FROM family_members fm LEFT JOIN patients p ON p.patient_id=fm.patient_id WHERE fm.owner_username=? ORDER BY fm.id", (owner,)).fetchall()
    st.caption(f"{len(members)} of 4 profiles used. Each profile keeps its own medical records and appointments.")
    cols = st.columns(4)
    for i, member in enumerate(members):
        with cols[i % 4]:
            st.markdown(f"<div style='background:linear-gradient(145deg,#172e4b,#102033);border:1px solid #315779;border-radius:16px;padding:16px;margin-bottom:12px'><div style='font-size:25px'>👤</div><b>{member['member_label']}</b><div style='color:#b8cce2;font-size:12px'>{member['name'] or 'Profile'} · ID: {member['patient_id']}</div></div>", unsafe_allow_html=True)
    if len(members) < 4:
        st.subheader("＋ Add a family member")
        with st.form("add_family_member_form"):
            label = st.text_input("Profile name or label", placeholder="Enter a name")
            full_name = st.text_input("Patient full name")
            age = st.number_input("Age", min_value=0, max_value=120, value=18)
            gender = st.selectbox("Gender", ["Prefer not to say", "Female", "Male", "Other"])
            phone = st.text_input("Phone number (optional)")
            address = st.text_input("Address (optional)")
            add = st.form_submit_button("Add member", use_container_width=True)
        if add:
            if not label.strip() or not full_name.strip():
                st.error("Please enter both a profile label and patient name.")
            else:
                new_pid = "CF-" + uuid.uuid4().hex[:8].upper()
                with db() as conn:
                    conn.execute("INSERT INTO patients(patient_id,name,age,gender,phone,address,medical_history,created_at) VALUES(?,?,?,?,?,?,?,?)", (new_pid,full_name.strip(),int(age),gender,phone.strip(),address.strip(),"",datetime.now().isoformat(timespec="seconds")))
                    conn.execute("INSERT INTO family_members(owner_username,patient_id,member_label,created_at) VALUES(?,?,?,?)", (owner,new_pid,label.strip(),datetime.now().isoformat(timespec="seconds")))
                st.success(f"Family profile created. Patient ID: {new_pid}")
                st.rerun()
    else:
        st.info("You have reached the maximum of four family profiles.")
    st.warning("For this prototype, family profiles are grouped under the signed-in demo account. Before using real patient data, add verified authentication, adult-member consent, and server-side access checks.")
elif page == "Overview Dashboard":
    if role in ["Patient", "Caregiver"]:
        page_header("My Care Dashboard" if role == "Patient" else "Caregiver Dashboard",
                    "A personal view of the selected patient's care journey and follow-up activities.")
        if opts:
            own_pid = list(opts.values())[0]
            own = q("SELECT * FROM patients WHERE patient_id=?", (own_pid,))
            if not own.empty:
                person = own.iloc[0]
                st.subheader(f"Welcome, {person['name']}")
                tasks_own = q("SELECT * FROM tasks WHERE patient_id=?", (own_pid,))
                appts_own = q("SELECT * FROM appointments WHERE patient_id=? ORDER BY appt_date", (own_pid,))
                score_own, done_own, total_own = continuity(own_pid)
                c1,c2,c3 = st.columns(3)
                c1.metric("Care continuity", f"{score_own}%")
                c2.metric("Pending care tasks", int((tasks_own.status == "Pending").sum()) if not tasks_own.empty else 0)
                c3.metric("Appointments", len(appts_own))
                st.subheader("My upcoming and recent appointments")
                st.dataframe(appts_own, use_container_width=True, hide_index=True)
                st.subheader("My care reminders")
                st.dataframe(tasks_own, use_container_width=True, hide_index=True)
        else:
            st.info("Select a patient account in the sidebar to continue.")
    else:
        page_header("CareFlow AI Dashboard","A connected view of the patient journey from registration through post-discharge care.")
        patients = q("SELECT * FROM patients")
        waiting = q("SELECT * FROM queue WHERE status='Waiting'")
        pending = q("SELECT * FROM tasks WHERE status='Pending'")
        discharged = q("SELECT * FROM records WHERE record_type='Discharge'")
        followups = q("SELECT * FROM appointments WHERE status='Scheduled'")
        avgwait = int(waiting["wait_minutes"].mean()) if not waiting.empty else 0
        cols = st.columns(5)
        for col, label, val in zip(cols,["Registered patients","Waiting patients","Pending care tasks","Scheduled appointments","Avg. wait (min)"],
                                   [len(patients),len(waiting),len(pending),len(followups),avgwait]):
            col.metric(label, val)
        st.subheader("Patient journey overview")
        a,b = st.columns(2)
        with a:
            if not patients.empty:
                st.bar_chart(patients.groupby("gender").size())
                st.caption("Patient distribution by recorded gender")
        with b:
            status_counts = q("SELECT status, COUNT(*) n FROM tasks GROUP BY status")
            if not status_counts.empty:
                st.bar_chart(status_counts.set_index("status")["n"])
                st.caption("Care-task completion status")
        st.subheader("Recent patients")
        st.dataframe(patients[["patient_id","name","age","gender","phone"]].head(10), use_container_width=True, hide_index=True)
        st.info("Select a dashboard metric or use the sidebar to open the corresponding detailed workflow.")
        if role in ["Doctor", "Admin", "Hospital Staff"]:
            st.subheader("Urgent patient alerts")
            urgent_cases = q("SELECT id,patient_id,message,created_at FROM alerts WHERE severity='Urgent' AND status='Open' ORDER BY id DESC")
            if urgent_cases.empty: st.success("No open urgent alerts.")
            else: st.dataframe(urgent_cases, use_container_width=True, hide_index=True)
elif page == "1. Patient Registration":
    page_header("Smart Patient Registration & Management","Create and manage patient profiles shared across all CareFlow modules.")
    with st.form("new_patient"):
        st.subheader("Register a patient")
        c1,c2,c3 = st.columns(3)
        name = c1.text_input("Full name")
        age = c2.number_input("Age", min_value=0, max_value=120, value=25)
        gender = c3.selectbox("Gender",["Female","Male","Other","Prefer not to say"])
        phone = c1.text_input("Phone number")
        address = c2.text_input("Address")
        history = c3.text_area("Medical history")
        submitted = st.form_submit_button("Register patient")
        if submitted:
            if not name.strip():
                st.error("Please enter the patient's name.")
            else:
                pid = "CF" + uuid.uuid4().hex[:8].upper()
                execute("INSERT INTO patients VALUES(?,?,?,?,?,?,?,?)",
                        (pid,name.strip(),int(age),gender,phone,address,history,datetime.now().isoformat(timespec="seconds")))
                st.success(f"Patient registered successfully. Patient ID: {pid}")
    st.subheader("Patient directory")
    search = st.text_input("Search by patient ID, name or phone")
    data = q("SELECT * FROM patients ORDER BY created_at DESC")
    if search:
        data = data[data.astype(str).apply(lambda col: col.str.contains(search,case=False,na=False)).any(axis=1)]
    st.dataframe(data, use_container_width=True, hide_index=True)
    if not data.empty:
        selected = st.selectbox("Open patient profile", data["patient_id"].tolist(),
                                format_func=lambda x: f"{x} — {data.loc[data.patient_id==x,'name'].iloc[0]}")
        if st.button("Open selected patient"):
            st.session_state["selected_patient"] = selected
            st.session_state["open_profile"] = True
        if st.session_state.get("open_profile") and st.session_state.get("selected_patient")==selected:
            p = q("SELECT * FROM patients WHERE patient_id=?", (selected,))
            st.subheader("Patient profile")
            st.json(p.iloc[0].to_dict())
            st.write("Related records")
            st.dataframe(q("SELECT record_type,title,details,created_at FROM records WHERE patient_id=?", (selected,)), use_container_width=True)
            st.dataframe(q("SELECT task,category,due_date,status,owner FROM tasks WHERE patient_id=?", (selected,)), use_container_width=True)

elif page == "2. Symptom & Voice Assistant":
    page_header("AI Symptom & Voice Assistant","A demonstration symptom intake tool that suggests a department for human review. It does not diagnose.")
    if not opts: st.warning("Register or import a patient first.")
    else:
        chosen = st.selectbox("Select patient", list(opts.keys()), key="sym_patient")
        pid = opts[chosen]
        language = st.selectbox("Preferred language",["English","Telugu","Hindi"], key="symptom_language")
        speech_code = {"English": "en-US", "Telugu": "te-IN", "Hindi": "hi-IN"}[language]
        st.markdown("#### 🎙️ Speak or type your symptoms")
        if MIC_RECORDER_AVAILABLE:
            spoken_text = speech_to_text(
                language=speech_code,
                start_prompt="🎙️ Start speaking",
                stop_prompt="⏹️ Stop recording",
                just_once=True,
                use_container_width=True,
                key=f"symptom_voice_{language}"
            )
            if spoken_text:
                st.session_state["symptoms_text"] = spoken_text
                st.success("Voice captured. Please check the text before submitting.")
        else:
            st.info("Microphone input is unavailable in this deployment. You can still type your symptoms below.")
        symptoms = st.text_area(
            "Your symptoms",
            placeholder="Example: headache and fever since yesterday",
            key="symptoms_text"
        )
        st.caption("Voice recognition depends on browser support and microphone permission. Please review the captured text. This tool does not diagnose.")
        if st.button("Assess symptoms for department suggestion"):
            s = symptoms.lower()
            if any(x in s for x in ["chest pain","difficulty breathing","unconscious","severe bleeding"]):
                dept, urgency = "Emergency Department","Immediate human assessment required"
            elif any(x in s for x in ["heart","palpitation"]): dept, urgency = "Cardiology","Prompt clinical review"
            elif any(x in s for x in ["bone","joint","knee","fracture"]): dept, urgency = "Orthopedics","Routine department review"
            elif any(x in s for x in ["skin","rash","itch"]): dept, urgency = "Dermatology","Routine department review"
            elif any(x in s for x in ["headache","dizziness","seizure"]): dept, urgency = "Neurology","Clinical review"
            else: dept, urgency = "General Medicine","Clinical review"
            st.warning(f"Suggested department: {dept}")
            st.write("Priority:", urgency)
            spoken_reply = f"Thank you for sharing your symptoms. The suggested department is {dept}. {urgency}. A healthcare professional must review this information. This is not a diagnosis."
            reply_lang = {"English": "en-US", "Telugu": "te-IN", "Hindi": "hi-IN"}.get(language, "en-US")
            components.html(
                f"<button onclick=\"const u=new SpeechSynthesisUtterance({json.dumps(spoken_reply)});u.lang='{reply_lang}';window.speechSynthesis.cancel();window.speechSynthesis.speak(u);\" style='background:linear-gradient(100deg,#087bd0,#087e83);color:white;border:1px solid #53beff;border-radius:20px;padding:10px 16px;font-weight:700;cursor:pointer'>🔊 Hear assistant response</button>",
                height=55
            )
            execute("INSERT INTO records(patient_id,record_type,title,details,created_at) VALUES(?,?,?,?,?)",
                    (pid,"Symptom Intake","Patient-reported symptoms",f"{symptoms} | Language: {language} | Suggested: {dept}",datetime.now().isoformat(timespec="seconds")))
            if dept == "Emergency Department":
                execute("INSERT INTO alerts(patient_id,message,severity,status,created_at) VALUES(?,?,?,?,?)",
                        (pid, f"Urgent symptom report requires immediate human assessment: {symptoms[:500]}", "Urgent", "Open", datetime.now().isoformat(timespec="seconds")))
                st.error("An urgent alert has been added to the doctor/staff urgent-case queue. Do not wait for an app response in a real emergency; seek emergency care immediately.")
            st.caption("This is a rule-based demonstration, not a medical diagnosis or triage decision.")

elif page == "3. Medical Records & Report Scanner":
    page_header("Smart Medical Records & Report Scanner","View linked patient records and upload reports for review.")
    if opts:
        chosen = st.selectbox("Select patient",list(opts.keys()),key="med_patient"); pid=opts[chosen]
        uploaded = st.file_uploader("Upload medical report (PDF, PNG, JPG, TXT)", type=["pdf","png","jpg","jpeg","txt"])
        title = st.text_input("Report title", "Uploaded medical report")
        if uploaded and st.button("Save uploaded report"):
            safe_name = f"{pid}_{uuid.uuid4().hex[:8]}_{uploaded.name}"
            path = os.path.join(APP_DIR,"uploads"); os.makedirs(path,exist_ok=True)
            with open(os.path.join(path,safe_name),"wb") as f: f.write(uploaded.getbuffer())
            execute("INSERT INTO records(patient_id,record_type,title,details,created_at) VALUES(?,?,?,?,?)",
                    (pid,"Report",title,f"File stored locally: uploads/{safe_name}",datetime.now().isoformat(timespec="seconds")))
            st.success("Report saved to this prototype.")
        st.subheader("Synthea and manually added clinical records")
        rec = q("SELECT record_type,title,details,created_at FROM records WHERE patient_id=? ORDER BY id DESC",(pid,))
        st.dataframe(rec,use_container_width=True,hide_index=True)
        st.caption("OCR extraction is not enabled in this starter build. Uploaded files are stored locally and linked to the patient.")
    else: st.info("Import or register patients first.")

elif page == "4. Hospital Journey Tracker":
    page_header("Intelligent Hospital Journey Tracker","Track queue, consultation, investigations, treatment and discharge status.")
    if opts:
        chosen=st.selectbox("Patient",list(opts.keys()),key="journey_patient"); pid=opts[chosen]
        c1,c2=st.columns(2)
        with c1:
            dept=st.selectbox("Department",["General Medicine","Cardiology","Orthopedics","Dermatology","Neurology"])
            priority=st.selectbox("Priority",["Normal","Urgent"])
            wait=st.number_input("Estimated waiting time (minutes)",0,600,30)
            if st.button("Add to queue"):
                execute("INSERT INTO queue(patient_id,department,priority,arrival_time,wait_minutes,status) VALUES(?,?,?,?,?,?)",
                        (pid,dept,priority,datetime.now().isoformat(timespec="minutes"),int(wait),"Waiting"))
                st.success("Patient added to queue.")
        with c2:
            status=st.selectbox("Journey status",["Registered","Waiting","Consultation","Investigation","Treatment","Discharged"])
            if st.button("Update journey status"):
                execute("INSERT INTO records(patient_id,record_type,title,details,created_at) VALUES(?,?,?,?,?)",
                        (pid,"Journey Status",status,f"Status updated to {status}",datetime.now().isoformat(timespec="seconds")))
                st.success("Journey status recorded.")
        st.subheader("Queue")
        st.dataframe(q("SELECT * FROM queue ORDER BY id DESC"),use_container_width=True,hide_index=True)
        st.subheader("Patient journey events")
        st.dataframe(q("SELECT title,details,created_at FROM records WHERE patient_id=? AND record_type='Journey Status' ORDER BY id DESC",(pid,)),use_container_width=True)
    else: st.info("Register/import patients first.")

elif page == "5. Doctor Handover & Care Coordination":
    page_header("AI Doctor Handover & Care Coordination","Prepare a structured handover from available patient records.")
    if opts:
        chosen=st.selectbox("Patient",list(opts.keys()),key="hand_patient"); pid=opts[chosen]
        p=q("SELECT * FROM patients WHERE patient_id=?",(pid,)).iloc[0]
        records=q("SELECT record_type,title,details FROM records WHERE patient_id=?",(pid,))
        tasks=q("SELECT task,status,due_date FROM tasks WHERE patient_id=?",(pid,))
        summary=st.text_area("Handover summary",f"Patient: {p['name']} ({pid})\nAge: {p['age']}\nMedical history: {p['medical_history']}\nRecent records:\n{records.to_string(index=False)}")
        pending=st.text_area("Pending items",tasks[tasks.status=="Pending"].to_string(index=False) if not tasks.empty else "No pending tasks recorded")
        if st.button("Save handover"):
            execute("INSERT INTO handovers(patient_id,summary,pending_items,acknowledged,created_at) VALUES(?,?,?,?,?)",
                    (pid,summary,pending,0,datetime.now().isoformat(timespec="seconds")))
            st.success("Handover saved for doctor review.")
        hs=q("SELECT id,summary,pending_items,acknowledged,created_at FROM handovers WHERE patient_id=? ORDER BY id DESC",(pid,))
        st.dataframe(hs,use_container_width=True,hide_index=True)
        if not hs.empty:
            hid=st.selectbox("Handover ID",hs.id.tolist())
            if st.button("Acknowledge selected handover"):
                execute("UPDATE handovers SET acknowledged=1 WHERE id=?",(int(hid),)); st.success("Handover acknowledged.")
    else: st.info("Register/import patients first.")

elif page == "6. Discharge Assistant":
    page_header("AI Discharge Assistant","Create a draft discharge summary and checklist for doctor approval.")
    if opts:
        chosen=st.selectbox("Patient",list(opts.keys()),key="dis_patient"); pid=opts[chosen]
        p=q("SELECT * FROM patients WHERE patient_id=?",(pid,)).iloc[0]
        diagnosis=st.text_input("Doctor-recorded diagnosis / reason for visit")
        treatment=st.text_area("Treatment provided")
        instructions=st.text_area("Discharge instructions")
        follow_date=st.date_input("Recommended follow-up date",date.today()+timedelta(days=7))
        if st.button("Generate discharge draft"):
            draft=f"Patient: {p['name']} ({pid})\nReason: {diagnosis}\nTreatment: {treatment}\nInstructions: {instructions}\nFollow-up: {follow_date}\n\nDRAFT — requires doctor verification."
            st.session_state["discharge_draft"]=draft
        if st.session_state.get("discharge_draft"):
            st.text_area("Discharge draft",st.session_state["discharge_draft"],height=220)
            approved=st.checkbox("I confirm this draft has been reviewed by an authorized clinician.")
            if st.button("Approve and save discharge",disabled=not approved):
                execute("INSERT INTO records(patient_id,record_type,title,details,created_at) VALUES(?,?,?,?,?)",
                        (pid,"Discharge","Approved discharge summary",st.session_state["discharge_draft"],datetime.now().isoformat(timespec="seconds")))
                execute("INSERT INTO tasks(patient_id,task,category,due_date,status,owner) VALUES(?,?,?,?,?,?)",
                        (pid,"Attend post-discharge follow-up","Follow-up",follow_date.isoformat(),"Pending","Hospital staff"))
                execute("INSERT INTO appointments(patient_id,appt_date,department,status,notes) VALUES(?,?,?,?,?)",
                        (pid,follow_date.isoformat(),"Follow-up","Scheduled","Created from discharge workflow"))
                st.success("Discharge record and follow-up task saved.")
    else: st.info("Register/import patients first.")

elif page == "7. Post-Discharge & Caregiver":
    page_header("Post-Discharge & Caregiver Management","Manage follow-ups, medication reminders and authorized caregiver details.")
    if opts:
        chosen=st.selectbox("Patient",list(opts.keys()),key="post_patient"); pid=opts[chosen]
        st.subheader("Add care task / reminder")
        task=st.text_input("Task or reminder", "Take prescribed medication")
        cat=st.selectbox("Category",["Medication","Follow-up","Investigation","Care instruction"])
        due=st.date_input("Due date",date.today()+timedelta(days=1))
        owner=st.text_input("Responsible person","Patient")
        if st.button("Save reminder"):
            execute("INSERT INTO tasks(patient_id,task,category,due_date,status,owner) VALUES(?,?,?,?,?,?)",
                    (pid,task,cat,due.isoformat(),"Pending",owner)); st.success("Reminder saved.")
        st.subheader("Care tasks")
        tasks=q("SELECT * FROM tasks WHERE patient_id=? ORDER BY due_date",(pid,))
        st.dataframe(tasks,use_container_width=True,hide_index=True)
        if not tasks.empty:
            tid=st.selectbox("Select task to update",tasks.id.tolist())
            new_status=st.selectbox("New status",["Pending","Completed","Overdue"])
            if st.button("Update task"):
                execute("UPDATE tasks SET status=? WHERE id=?",(new_status,int(tid))); st.success("Task updated.")
        st.subheader("Caregiver")
        with st.form("caregiver"):
            cn=st.text_input("Caregiver name"); rel=st.text_input("Relationship"); ph=st.text_input("Phone"); notes=st.text_input("Authorized access notes")
            if st.form_submit_button("Save caregiver"):
                execute("INSERT INTO caregivers(patient_id,name,relationship,phone,access_notes) VALUES(?,?,?,?,?)",(pid,cn,rel,ph,notes))
                st.success("Caregiver details saved.")
        st.dataframe(q("SELECT name,relationship,phone,access_notes FROM caregivers WHERE patient_id=?",(pid,)),use_container_width=True)
    else: st.info("Register/import patients first.")

elif page == "8. Continuity Score & Alerts":
    page_header("CareFlow Continuity Score & Intelligent Alerts","Identify incomplete care activities and notify responsible staff.")
    if opts:
        chosen=st.selectbox("Patient",list(opts.keys()),key="score_patient"); pid=opts[chosen]
        score,done,total=continuity(pid)
        c1,c2,c3=st.columns(3); c1.metric("Continuity score",f"{score}/100"); c2.metric("Completed tasks",done); c3.metric("Total tasks",total)
        tasks=q("SELECT * FROM tasks WHERE patient_id=? ORDER BY due_date",(pid,))
        st.subheader("Care-gap review")
        st.dataframe(tasks,use_container_width=True,hide_index=True)
        overdue = tasks[(tasks.status=="Pending") & (pd.to_datetime(tasks.due_date,errors="coerce").dt.date < date.today())] if not tasks.empty else tasks
        if not tasks.empty:
            pending=tasks[tasks.status!="Completed"]
            for row in pending.itertuples():
                st.warning(f"Pending: {row.task} — due {row.due_date}")
                if st.button(f"Create alert for task #{row.id}",key=f"alert_{row.id}"):
                    execute("INSERT INTO alerts(patient_id,message,severity,status,created_at) VALUES(?,?,?,?,?)",
                            (pid,f"Pending care activity: {row.task}","Medium","Open",datetime.now().isoformat(timespec="seconds")))
                    st.success("Alert created.")
        st.subheader("Alerts")
        alerts=q("SELECT * FROM alerts WHERE patient_id=? ORDER BY id DESC",(pid,))
        st.dataframe(alerts,use_container_width=True,hide_index=True)
        if not alerts.empty:
            aid=st.selectbox("Select alert",alerts.id.tolist())
            if st.button("Resolve alert"):
                execute("UPDATE alerts SET status='Resolved' WHERE id=?",(int(aid),)); st.success("Alert resolved.")
        st.caption("Score formula: completed required tasks ÷ all recorded required tasks × 100. It measures workflow completion, not health.")
    else: st.info("Register/import patients first.")


elif page == "AI Care Assistant":
    page_header("AI Care Assistant", "Ask questions, review report text and understand safe next steps.")
    st.warning("This assistant is not a doctor. It cannot diagnose, prescribe, change doses or decide treatment. For emergencies, contact local emergency services or go to the nearest emergency department.")
    if opts:
        chosen = st.selectbox("Patient", list(opts.keys()), key="ai_patient")
        pid = opts[chosen]
        uploaded = st.file_uploader("Upload a medical report (PDF or TXT)", type=["pdf", "txt"], key="ai_report")
        if uploaded and st.button("Read and summarize report"):
            report_text = ""
            try:
                if uploaded.name.lower().endswith(".txt"):
                    report_text = uploaded.getvalue().decode("utf-8", errors="ignore")
                else:
                    try:
                        from pypdf import PdfReader
                        reader = PdfReader(io.BytesIO(uploaded.getvalue()))
                        report_text = "\n".join((pg.extract_text() or "") for pg in reader.pages)
                    except Exception as ex:
                        st.error("Could not extract PDF text. This may be a scanned image PDF; OCR is not enabled in this deployment.")
                if report_text.strip():
                    st.session_state["cf_report_text"] = report_text[:30000]
                    st.session_state["cf_report_summary"] = "Report text extracted for review. Key content:\n\n" + report_text[:5000]
                    execute("INSERT INTO records(patient_id,record_type,title,details,created_at) VALUES(?,?,?,?,?)",
                            (pid, "Uploaded Report", uploaded.name, report_text[:30000], datetime.now().isoformat(timespec="seconds")))
            except Exception as ex:
                st.error(f"Report reading failed: {ex}")
        if st.session_state.get("cf_report_summary"):
            st.subheader("Report content for review")
            st.text_area("Extracted report summary / text", st.session_state["cf_report_summary"], height=220)
            st.caption("This is text extraction, not clinical interpretation. Ask the treating doctor to explain abnormal values and their significance.")
    st.subheader("Chat with CareFlow AI")
    if "cf_chat" not in st.session_state: st.session_state.cf_chat = []
    for item in st.session_state.cf_chat:
        with st.chat_message(item["role"]): st.write(item["content"])
    prompt = st.chat_input("Ask about appointments, report terminology or how to contact your care team")
    if prompt:
        st.session_state.cf_chat.append({"role":"user","content":prompt})
        low = prompt.lower()
        emergency_terms = ["chest pain", "difficulty breathing", "cannot breathe", "unconscious", "stroke", "severe bleeding", "seizure", "చాతి నొప్పి", "శ్వాస", "बेहोश", "सीने में दर्द"]
        if any(t in low for t in emergency_terms):
            answer = "This may be an emergency. Do not wait for a chat response. Contact local emergency services or go to the nearest emergency department now. If possible, ask someone to stay with you."
        elif any(t in low for t in ["medicine", "medication", "tablet", "dose", " మందు", "दवा"]):
            answer = "I cannot recommend a medicine or dose. Follow the latest prescription and contact your treating doctor or pharmacist before starting, stopping or changing any medication."
        else:
            answer = "I can help explain general medical words, find the next workflow step, and prepare questions for your doctor. I cannot diagnose or prescribe. If symptoms are worsening, contact your care team. For appointments, check the Hospital Journey Tracker and Doctor Availability."
        st.session_state.cf_chat.append({"role":"assistant","content":answer})
        st.rerun()
elif page == "Doctor Availability & Worklog":
    page_header("Doctor Availability & Daily Worklog", "Doctors can publish availability and record completed work. Patients can check current status.")
    if role == "Doctor":
        username = st.session_state.get("logged_in_username", "doctor")
        current = q("SELECT * FROM doctor_presence WHERE username=?", (username,))
        current_status = current.iloc[0]["status"] if not current.empty else "Available"
        current_note = current.iloc[0]["location_note"] if not current.empty else ""
        with st.form("doctor_presence_form"):
            status = st.selectbox("Your status", ["Available", "In consultation", "On leave", "Unavailable"], index=["Available","In consultation","On leave","Unavailable"].index(current_status))
            note = st.text_input("Location / availability note", current_note, help="Do not enter sensitive patient details.")
            if st.form_submit_button("Update my availability"):
                execute("""INSERT INTO doctor_presence(username,display_name,status,location_note,updated_at)
                         VALUES(?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET status=excluded.status,
                         location_note=excluded.location_note, updated_at=excluded.updated_at""",
                        (username, username, status, note, datetime.now().isoformat(timespec="seconds")))
                st.success("Availability updated.")
        st.subheader("Record today's work")
        with st.form("doctor_worklog_form"):
            activity = st.text_input("Work completed / activity")
            work_status = st.selectbox("Work status", ["Completed", "In progress", "Pending"])
            notes = st.text_area("Notes (avoid unnecessary identifying details)")
            if st.form_submit_button("Save work update"):
                if activity.strip():
                    execute("INSERT INTO doctor_worklog(username,work_date,activity,status,notes,created_at) VALUES(?,?,?,?,?,?)",
                            (username, date.today().isoformat(), activity, work_status, notes, datetime.now().isoformat(timespec="seconds")))
                    st.success("Work update saved.")
        st.subheader("My daily work summary")
        st.dataframe(q("SELECT work_date,activity,status,notes FROM doctor_worklog WHERE username=? ORDER BY id DESC", (username,)), use_container_width=True, hide_index=True)
    else:
        st.subheader("Doctor availability")
        presence = q("SELECT display_name,status,location_note,updated_at FROM doctor_presence ORDER BY display_name")
        if presence.empty: st.info("No doctor availability has been published yet.")
        else: st.dataframe(presence, use_container_width=True, hide_index=True)
    if role in ["Admin", "Hospital Staff", "Doctor"]:
        st.subheader("Urgent cases requiring doctor attention")
        urgent = q("SELECT id,patient_id,message,severity,status,created_at FROM alerts WHERE severity='Urgent' AND status='Open' ORDER BY id DESC")
        if urgent.empty: st.success("No open urgent workflow alerts.")
        else: st.dataframe(urgent, use_container_width=True, hide_index=True)
elif page == "Feedback":
    page_header("Feedback", "Share feedback about your CareFlow AI experience.")
    with st.form("cf_feedback_form"):
        rating = st.select_slider("How was your experience?", options=[1,2,3,4,5], value=4)
        category = st.selectbox("Feedback category", ["Ease of use", "Language translation", "Appointments", "Doctor availability", "AI assistant", "Other"])
        comments = st.text_area("Your feedback")
        if st.form_submit_button("Submit feedback"):
            execute("INSERT INTO feedback(username,role,rating,category,comments,created_at) VALUES(?,?,?,?,?,?)",
                    (st.session_state.get("logged_in_username","guest"), st.session_state.get("logged_in_role","Guest"),
                     int(rating), category, comments, datetime.now().isoformat(timespec="seconds")))
            st.success("Thank you. Your feedback has been saved.")
    if role == "Admin":
        st.subheader("Submitted feedback")
        st.dataframe(q("SELECT * FROM feedback ORDER BY id DESC"), use_container_width=True, hide_index=True)

elif page == "Synthea Dataset Management":
    page_header("Synthea Dataset Management","Import synthetic healthcare CSV files and connect them to patient records.")
    st.markdown("Download CSV exports from [MITRE Synthea](https://synthea.mitre.org/downloads). Upload patients.csv first, then related CSV files.")
    files=st.file_uploader("Upload Synthea CSV files",type=["csv"],accept_multiple_files=True)
    if files:
        for f in files:
            try:
                df=pd.read_csv(f)
                st.write(f"**{f.name}** — {len(df)} rows, {len(df.columns)} columns")
                st.dataframe(df.head(5),use_container_width=True)
            except Exception as e:
                st.error(f"Could not read {f.name}: {e}")
        if st.button("Import uploaded Synthea files"):
            imported=[]
            for f in files:
                try:
                    df=pd.read_csv(f)
                    lower={str(c).lower():c for c in df.columns}
                    fname=f.name.lower()
                    if "patient" in fname:
                        idcol=lower.get("id") or lower.get("patient")
                        namecol=lower.get("name")
                        if idcol:
                            for _,r in df.iterrows():
                                sid=str(r[idcol])
                                if not sid or sid=="nan": continue
                                pid="SY_"+sid[:30]
                                exists=q("SELECT patient_id FROM patients WHERE patient_id=?",(pid,))
                                if exists.empty:
                                    nm=str(r[namecol]) if namecol else "Synthea Patient"
                                    birthcol=lower.get("birthdate")
                                    age=35
                                    if birthcol:
                                        try: age=max(0, date.today().year-pd.to_datetime(r[birthcol]).year)
                                        except: pass
                                    gender=str(r[lower.get("gender")]) if lower.get("gender") else "Unknown"
                                    execute("INSERT INTO patients VALUES(?,?,?,?,?,?,?,?)",(pid,nm,age,gender,"","", "Imported from Synthea",datetime.now().isoformat(timespec="seconds")))
                            imported.append((f.name,len(df)))
                    else:
                        # Preserve raw data as linked clinical record when a patient UUID column exists.
                        patient_col=lower.get("patient") or lower.get("patient_id")
                        type_name=os.path.splitext(f.name)[0].title()
                        if patient_col:
                            for _,r in df.iterrows():
                                sid=str(r[patient_col]); pid="SY_"+sid[:30]
                                exists=q("SELECT patient_id FROM patients WHERE patient_id=?",(pid,))
                                if exists.empty: continue
                                title=str(r[lower.get("description")]) if lower.get("description") else type_name
                                details=json.dumps({str(k): (None if pd.isna(v) else str(v)) for k,v in r.to_dict().items()},ensure_ascii=False)
                                execute("INSERT INTO records(patient_id,record_type,title,details,created_at) VALUES(?,?,?,?,?)",
                                        (pid,type_name,title,details,datetime.now().isoformat(timespec="seconds")))
                        imported.append((f.name,len(df)))
                    execute("INSERT INTO dataset_imports(filename,table_name,rows_imported,imported_at) VALUES(?,?,?,?)",
                            (f.name,os.path.splitext(f.name)[0],len(df),datetime.now().isoformat(timespec="seconds")))
                except Exception as e:
                    st.error(f"Import failed for {f.name}: {e}")
            st.success(f"Import processing finished for {len(imported)} file(s).")
            st.dataframe(pd.DataFrame(imported,columns=["File","Rows processed"]),use_container_width=True)
    st.subheader("Import history")
    st.dataframe(q("SELECT * FROM dataset_imports ORDER BY id DESC"),use_container_width=True,hide_index=True)
    st.metric("Patients currently available",len(q("SELECT * FROM patients")))

elif page == "ML Model Training":
    page_header("ML Model Training","Train prototype models using generated operational data and evaluate them honestly.")
    st.warning("Synthea contains clinical records, not actual hospital queue waiting-time labels. Waiting-time training below uses separately generated synthetic operational data.")
    st.subheader("Waiting-time prediction experiment")
    if st.button("Generate synthetic queue data and train model"):
        try:
            from sklearn.ensemble import RandomForestRegressor, RandomForestClassifier
            from sklearn.model_selection import train_test_split
            from sklearn.metrics import mean_absolute_error, mean_squared_error, accuracy_score, classification_report
            from sklearn.preprocessing import OneHotEncoder
            from sklearn.compose import ColumnTransformer
            from sklearn.pipeline import Pipeline
            from sklearn.impute import SimpleImputer
            rng=np.random.default_rng(42); n=1200
            df=pd.DataFrame({
                "department":rng.choice(["General Medicine","Cardiology","Orthopedics","Dermatology","Neurology"],n),
                "priority":rng.choice(["Normal","Urgent"],n,p=[.75,.25]),
                "queue_length":rng.integers(0,35,n),
                "hour":rng.integers(0,24,n),
                "service_minutes":rng.integers(5,60,n)
            })
            df["waiting_minutes"]=np.maximum(0,df.queue_length*4 + df.service_minutes*.35 + (df.hour.between(9,16))*12 - (df.priority=="Urgent")*15 + rng.normal(0,8,n)).round(1)
            X=df.drop(columns="waiting_minutes"); y=df["waiting_minutes"]
            Xtr,Xte,ytr,yte=train_test_split(X,y,test_size=.2,random_state=42)
            prep=ColumnTransformer([("cat",OneHotEncoder(handle_unknown="ignore"),["department","priority"]),
                                    ("num",SimpleImputer(strategy="median"),["queue_length","hour","service_minutes"])])
            model=Pipeline([("prep",prep),("model",RandomForestRegressor(n_estimators=120,random_state=42))])
            model.fit(Xtr,ytr); pred=model.predict(Xte)
            mae=mean_absolute_error(yte,pred); rmse=float(np.sqrt(mean_squared_error(yte,pred)))
            os.makedirs(os.path.join(APP_DIR,"models"),exist_ok=True)
            import joblib
            joblib.dump(model,os.path.join(APP_DIR,"models","waiting_time_model.joblib"))
            st.session_state["wait_model"]=model
            st.success("Model trained and saved.")
            c1,c2,c3=st.columns(3); c1.metric("Training rows",len(Xtr)); c2.metric("MAE",f"{mae:.2f} min"); c3.metric("RMSE",f"{rmse:.2f} min")
            st.caption("Results are from generated synthetic queue data and are not evidence of real-world hospital performance.")
            st.dataframe(pd.DataFrame({"Actual":yte.values[:20],"Predicted":pred[:20]}),use_container_width=True)
        except Exception as e: st.error(f"Training failed. Install requirements.txt and retry. Details: {e}")
    st.divider()
    st.subheader("Care-gap classification experiment")
    if st.button("Generate synthetic care-task data and train classifier"):
        try:
            from sklearn.ensemble import RandomForestClassifier
            from sklearn.model_selection import train_test_split
            from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, confusion_matrix
            from sklearn.compose import ColumnTransformer
            from sklearn.preprocessing import OneHotEncoder
            from sklearn.pipeline import Pipeline
            rng=np.random.default_rng(7); n=1200
            d=pd.DataFrame({
                "days_since_discharge":rng.integers(0,45,n),
                "followup_scheduled":rng.integers(0,2,n),
                "pending_investigation":rng.integers(0,2,n),
                "handover_acknowledged":rng.integers(0,2,n),
                "medication_acknowledged":rng.integers(0,2,n)
            })
            # Transparent synthetic label rule plus noise; not a clinical ground truth.
            risk=(d.days_since_discharge>14).astype(int)+(1-d.followup_scheduled)+(d.pending_investigation)+(1-d.handover_acknowledged)+(1-d.medication_acknowledged)
            d["care_gap"]=((risk>=2) ^ (rng.random(n)<.06)).astype(int)
            X=d.drop(columns="care_gap"); y=d.care_gap
            Xtr,Xte,ytr,yte=train_test_split(X,y,test_size=.2,random_state=7,stratify=y)
            clf=RandomForestClassifier(n_estimators=120,random_state=7,class_weight="balanced")
            clf.fit(Xtr,ytr); pred=clf.predict(Xte)
            os.makedirs(os.path.join(APP_DIR,"models"),exist_ok=True)
            import joblib
            joblib.dump(clf,os.path.join(APP_DIR,"models","care_gap_model.joblib"))
            c1,c2,c3,c4=st.columns(4)
            c1.metric("Accuracy",f"{accuracy_score(yte,pred):.2f}")
            c2.metric("Precision",f"{precision_score(yte,pred,zero_division=0):.2f}")
            c3.metric("Recall",f"{recall_score(yte,pred,zero_division=0):.2f}")
            c4.metric("F1",f"{f1_score(yte,pred,zero_division=0):.2f}")
            st.write("Confusion matrix")
            st.dataframe(pd.DataFrame(confusion_matrix(yte,pred),index=["Actual no gap","Actual gap"],columns=["Predicted no gap","Predicted gap"]))
            st.caption("This is a demonstration classifier trained on transparently generated synthetic labels, not validated clinical evidence.")
        except Exception as e: st.error(f"Training failed. Install requirements.txt and retry. Details: {e}")

elif page == "Reports & Settings":
    page_header("Reports & Settings","Export prototype data and manage the local demonstration environment.")
    st.subheader("Export data")
    for table in ["patients","appointments","records","queue","tasks","handovers","alerts","caregivers"]:
        df=q(f"SELECT * FROM {table}")
        st.download_button(f"Download {table}.csv",df.to_csv(index=False).encode("utf-8"),file_name=f"{table}.csv",mime="text/csv")
    st.subheader("Reset demonstration data")
    st.warning("Reset removes locally stored prototype records and recreates the initial synthetic demo data.")
    if st.button("Reset all demo data"):
        with db() as c:
            c.executescript("""
            DELETE FROM patients; DELETE FROM appointments; DELETE FROM records;
            DELETE FROM queue; DELETE FROM tasks; DELETE FROM handovers;
            DELETE FROM alerts; DELETE FROM caregivers; DELETE FROM dataset_imports;
            """)
            seed_demo(c)
        st.success("Demo data reset.")
    st.subheader("About")
    st.write("CareFlow AI is a hackathon prototype. It uses synthetic records and is not intended for real clinical decisions.")

st.sidebar.caption("CareFlow AI prototype • Synthetic data only")
