import hashlib
import hmac
import json
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = Path(__file__).parent / "careflow_db.json"

# Synthetic demonstration password only for seeded role accounts.
DEMO_SEED_PASS = "".join(["Care", "Flow", "2026!"])


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def days_from_now(days: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).strftime("%Y-%m-%d")


def hours_ago(hours: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1, dklen=32).hex()
    return f"{salt}:{derived}"


def verify_password(password: str, stored_hash: str) -> bool:
    if ":" not in stored_hash:
        return False
    salt, expected = stored_hash.split(":", 1)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt.encode("utf-8"), n=16384, r=8, p=1, dklen=32).hex()
    return hmac.compare_digest(derived, expected)


def build_seed_db() -> Dict[str, Any]:
    users = [
        {
            "id": "usr-patient-1",
            "email": "arjun.rao@careflow.demo",
            "name": "Arjun Rao",
            "role": "patient",
            "phone": "+91 98490 11223",
            "patientId": "CF-1042",
            "passwordHash": hash_password(DEMO_SEED_PASS),
        },
        {
            "id": "usr-doctor-1",
            "email": "dr.ananya.reddy@careflow.demo",
            "name": "Dr. Ananya Reddy",
            "role": "doctor",
            "phone": "+91 98480 44556",
            "department": "Cardiology",
            "specialty": "Interventional Cardiology",
            "availability": "available",
            "passwordHash": hash_password(DEMO_SEED_PASS),
        },
        {
            "id": "usr-staff-1",
            "email": "kiran.staff@careflow.demo",
            "name": "Kiran Kumar",
            "role": "staff",
            "phone": "+91 98490 77889",
            "department": "Diagnostics & Front Desk",
            "passwordHash": hash_password(DEMO_SEED_PASS),
        },
        {
            "id": "usr-admin-1",
            "email": "admin@careflow.demo",
            "name": "Meera Sharma",
            "role": "admin",
            "phone": "+91 98490 00112",
            "department": "Hospital Operations",
            "passwordHash": hash_password(DEMO_SEED_PASS),
        },
        {
            "id": "usr-caregiver-1",
            "email": "lakshmi.care@careflow.demo",
            "name": "Lakshmi Rao",
            "role": "caregiver",
            "phone": "+91 98490 33445",
            "linkedPatientIds": ["CF-1042"],
            "passwordHash": hash_password(DEMO_SEED_PASS),
        },
    ]

    patients = [
        {
            "patientId": "CF-1042",
            "name": "Arjun Rao",
            "age": 48,
            "gender": "Male",
            "phone": "+91 98490 11223",
            "bloodGroup": "O+",
            "allergies": ["Penicillin"],
            "chronicConditions": ["Hypertension", "Mild Type 2 Diabetes"],
            "currentMedications": [
                {"name": "Amlodipine", "dose": "5 mg", "schedule": "Once daily morning", "approvedBy": "Dr. Ananya Reddy", "active": True},
                {"name": "Metformin", "dose": "500 mg", "schedule": "After dinner", "approvedBy": "Dr. Ananya Reddy", "active": True},
            ],
            "previousDiagnoses": ["Essential Hypertension"],
            "previousConsultations": [
                {"date": days_from_now(-7), "doctorName": "Dr. Ananya Reddy", "department": "Cardiology", "note": "BP slightly elevated; ordered fasting lipid & HbA1c panel."},
            ],
            "pendingInvestigations": ["ECG Repeat Follow-up"],
            "journeyStage": "investigations",
            "queueNumber": 12,
            "estimatedWaitMinutes": 18,
            "assignedDoctorId": "usr-doctor-1",
            "continuityScore": 78,
            "updatedAt": hours_ago(2),
        },
        {
            "patientId": "CF-1088",
            "name": "Kavitha Devi",
            "age": 62,
            "gender": "Female",
            "phone": "+91 98490 55667",
            "bloodGroup": "B+",
            "allergies": ["None listed"],
            "chronicConditions": ["Osteoarthritis"],
            "currentMedications": [
                {"name": "Vitamin D3", "dose": "60000 IU", "schedule": "Weekly", "approvedBy": "Dr. Ananya Reddy", "active": True},
            ],
            "previousDiagnoses": ["Knee Osteoarthritis"],
            "previousConsultations": [
                {"date": days_from_now(-3), "doctorName": "Dr. Ananya Reddy", "department": "General Medicine", "note": "Recommended physiotherapy and follow-up blood count."},
            ],
            "pendingInvestigations": [],
            "journeyStage": "follow_up",
            "queueNumber": 4,
            "estimatedWaitMinutes": 10,
            "assignedDoctorId": "usr-doctor-1",
            "continuityScore": 92,
            "updatedAt": hours_ago(5),
        },
    ]

    reports = [
        {
            "id": "rep-1001",
            "patientId": "CF-1042",
            "patientName": "Arjun Rao",
            "title": "Fasting Lipid & HbA1c Panel",
            "category": "Blood Chemistry",
            "uploadedBy": "Kiran Kumar",
            "uploadedAt": hours_ago(6),
            "fileName": "lipid_hba1c_cf1042.txt",
            "extractedText": "HbA1c: 7.4 % (Ref 4.0-5.6 %)\nLDL Cholesterol: 148 mg/dL (Ref <100 mg/dL)\nHDL Cholesterol: 44 mg/dL (Ref >40 mg/dL)\nFasting Glucose: 136 mg/dL (Ref 70-99 mg/dL)",
            "summary": "Your average blood sugar (HbA1c) and fasting sugar are slightly above the usual healthy range. Your LDL (bad) cholesterol is also a bit high, while your HDL (good) cholesterol looks okay. Please review these values with Dr. Ananya Reddy at your follow-up visit.",
            "abnormalFindings": [
                {"test": "HbA1c", "value": "7.4", "unit": "%", "referenceRange": "4.0 - 5.6 %", "flag": "high"},
                {"test": "LDL Cholesterol", "value": "148", "unit": "mg/dL", "referenceRange": "< 100 mg/dL", "flag": "high"},
                {"test": "HDL Cholesterol", "value": "44", "unit": "mg/dL", "referenceRange": "> 40 mg/dL", "flag": "normal"},
                {"test": "Fasting Glucose", "value": "136", "unit": "mg/dL", "referenceRange": "70 - 99 mg/dL", "flag": "high"},
            ],
            "questionsForDoctor": [
                "Should I adjust my diet or walking routine before my next blood test?",
                "Do I need any change in my current sugar or blood pressure medicine?",
                "When should I repeat my HbA1c and cholesterol test?",
            ],
            "nextSteps": [
                "Bring this report to your upcoming visit with Dr. Ananya Reddy.",
                "Continue taking your doctor-approved medicines on time.",
                "Focus on balanced meals and light daily walking as cleared by your doctor.",
                "If you feel dizzy, very weak, or have chest pain, seek urgent care right away.",
            ],
            "doctorReviewed": False,
            "reviewedBy": "",
            "doctorNote": "",
        }
    ]

    appointments = [
        {
            "id": "apt-1",
            "patientId": "CF-1042",
            "patientName": "Arjun Rao",
            "doctorName": "Dr. Ananya Reddy",
            "department": "Cardiology",
            "date": days_from_now(1),
            "time": "10:30 AM",
            "reason": "Review HbA1c and Lipid Panel results",
            "status": "scheduled",
            "queuePosition": 12,
            "estimatedWaitMinutes": 18,
        },
        {
            "id": "apt-2",
            "patientId": "CF-1088",
            "patientName": "Kavitha Devi",
            "doctorName": "Dr. Ananya Reddy",
            "department": "General Medicine",
            "date": days_from_now(2),
            "time": "11:15 AM",
            "reason": "Routine blood pressure & recovery follow-up",
            "status": "checked_in",
            "queuePosition": 4,
            "estimatedWaitMinutes": 10,
        },
    ]

    care_tasks = [
        {"id": "tsk-1", "patientId": "CF-1042", "title": "Complete ECG Repeat Follow-up", "category": "investigation", "dueDate": days_from_now(1), "completed": False, "assignedRole": "staff"},
        {"id": "tsk-2", "patientId": "CF-1042", "title": "Take Amlodipine 5 mg after breakfast", "category": "medication", "dueDate": days_from_now(0), "completed": True, "assignedRole": "patient"},
        {"id": "tsk-3", "patientId": "CF-1042", "title": "Review Lipid & HbA1c Panel with patient", "category": "follow_up", "dueDate": days_from_now(1), "completed": False, "assignedRole": "doctor"},
    ]

    alerts = [
        {
            "id": "alt-1",
            "patientId": "CF-1042",
            "patientName": "Arjun Rao",
            "symptoms": "Mild dizziness reported after morning walk",
            "priority": "medium",
            "status": "open",
            "assignedDoctorName": "Dr. Ananya Reddy",
            "createdAt": hours_ago(1),
            "resolutionNote": "",
        }
    ]

    worklogs = [
        {
            "id": "wl-1",
            "doctorName": "Dr. Ananya Reddy",
            "date": days_from_now(0),
            "patientsConsulted": 14,
            "reportsReviewed": 9,
            "proceduresCompleted": 2,
            "notes": "Morning OPD completed. Prioritizing CF-1042 HbA1c review and ECG check tomorrow.",
            "createdAt": hours_ago(3),
        }
    ]

    discharge_drafts: List[Dict[str, Any]] = []
    feedback: List[Dict[str, Any]] = []
    audit_logs = [
        {"id": "aud-1", "actorName": "System", "actorRole": "admin", "action": "Initialized CareFlow AI Streamlit seed database", "target": "DB", "timestamp": now_iso()},
    ]
    chat_history: Dict[str, List[Dict[str, Any]]] = {}

    return {
        "users": users,
        "patients": patients,
        "reports": reports,
        "appointments": appointments,
        "careTasks": care_tasks,
        "alerts": alerts,
        "worklogs": worklogs,
        "dischargeDrafts": discharge_drafts,
        "feedback": feedback,
        "auditLogs": audit_logs,
        "chatHistory": chat_history,
        "handoverNotes": [],
    }


def load_db() -> Dict[str, Any]:
    if not DB_PATH.exists():
        data = build_seed_db()
        save_db(data)
        return data
    try:
        return json.loads(DB_PATH.read_text(encoding="utf-8"))
    except Exception:
        data = build_seed_db()
        save_db(data)
        return data


def save_db(data: Dict[str, Any]) -> None:
    tmp = DB_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, DB_PATH)


def append_audit(db: Dict[str, Any], user: Dict[str, Any], action: str, target: str) -> None:
    db.setdefault("auditLogs", []).insert(
        0,
        {
            "id": f"aud-{uuid.uuid4().hex[:8]}",
            "actorName": user.get("name", "User"),
            "actorRole": user.get("role", "patient"),
            "action": action,
            "target": target,
            "timestamp": now_iso(),
        },
    )
    db["auditLogs"] = db["auditLogs"][:150]
