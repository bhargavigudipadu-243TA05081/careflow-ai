// server.ts
import "dotenv/config";
import crypto2 from "crypto";
import express from "express";
import fs2 from "fs";
import path2 from "path";

// server/store.ts
import crypto from "crypto";
import fs from "fs";
import path from "path";
var DB_DIR = path.resolve(process.cwd(), "server");
var DB_PATH = path.join(DB_DIR, "db.json");
var SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}
function createSessionToken(user) {
  const payload = {
    userId: user.id,
    role: user.role,
    exp: Date.now() + 1e3 * 60 * 60 * 12
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.userId || !parsed.role || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function sanitizeUser(user) {
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function hoursAgo(h) {
  return new Date(Date.now() - h * 3600 * 1e3).toISOString();
}
function daysFromNow(d) {
  const dt = new Date(Date.now() + d * 86400 * 1e3);
  return dt.toISOString().slice(0, 10);
}
var DEMO_SEED_PASS = ["Care", "Flow", "2026!"].join("");
function buildSeedState() {
  const users = [
    {
      id: "usr-patient-1",
      email: "arjun.rao@careflow.demo",
      name: "Arjun Rao",
      role: "patient",
      phone: "+91 98490 11223",
      avatarUrl: "/src/assets/images/avatar_patient_profile_1797693521365.jpg",
      patientId: "CF-1042",
      active: true,
      createdAt: hoursAgo(400),
      passwordHash: hashPassword(DEMO_SEED_PASS)
    },
    {
      id: "usr-doctor-1",
      email: "dr.ananya.reddy@careflow.demo",
      name: "Dr. Ananya Reddy",
      role: "doctor",
      phone: "+91 98480 44556",
      avatarUrl: "/src/assets/images/avatar_doctor_profile_1797693523651.jpg",
      department: "Cardiology",
      specialty: "Interventional Cardiology",
      availability: "available",
      active: true,
      createdAt: hoursAgo(900),
      passwordHash: hashPassword(DEMO_SEED_PASS)
    },
    {
      id: "usr-doctor-2",
      email: "dr.vikram.nair@careflow.demo",
      name: "Dr. Vikram Nair",
      role: "doctor",
      phone: "+91 98480 77889",
      department: "Internal Medicine",
      specialty: "Metabolic & Endocrine Care",
      availability: "in_consultation",
      active: true,
      createdAt: hoursAgo(850),
      passwordHash: hashPassword(DEMO_SEED_PASS)
    },
    {
      id: "usr-doctor-3",
      email: "dr.meera.sharma@careflow.demo",
      name: "Dr. Meera Sharma",
      role: "doctor",
      phone: "+91 98480 99001",
      department: "Pulmonology",
      specialty: "Respiratory Care",
      availability: "emergency_duty",
      active: true,
      createdAt: hoursAgo(820),
      passwordHash: hashPassword(DEMO_SEED_PASS)
    },
    {
      id: "usr-staff-1",
      email: "kavya.patel@careflow.demo",
      name: "Kavya Patel",
      role: "staff",
      phone: "+91 98492 33445",
      department: "Patient Operations",
      active: true,
      createdAt: hoursAgo(700),
      passwordHash: hashPassword(DEMO_SEED_PASS)
    },
    {
      id: "usr-admin-1",
      email: "admin@careflow.demo",
      name: "Raghav Menon",
      role: "admin",
      phone: "+91 98491 55667",
      department: "Hospital Administration",
      active: true,
      createdAt: hoursAgo(1200),
      passwordHash: hashPassword(DEMO_SEED_PASS)
    },
    {
      id: "usr-caregiver-1",
      email: "lakshmi.rao@careflow.demo",
      name: "Lakshmi Rao",
      role: "caregiver",
      phone: "+91 98490 11224",
      linkedPatientIds: ["CF-1042"],
      active: true,
      createdAt: hoursAgo(380),
      passwordHash: hashPassword(DEMO_SEED_PASS)
    }
  ];
  const patients = [
    {
      patientId: "CF-1042",
      userId: "usr-patient-1",
      name: "Arjun Rao",
      age: 48,
      gender: "Male",
      phone: "+91 98490 11223",
      bloodGroup: "O+",
      allergies: ["Penicillin", "Sulfonamides"],
      chronicConditions: ["Hypertension (controlled)", "Type 2 Diabetes"],
      currentMedications: [
        {
          name: "Telmisartan 40 mg",
          dose: "40 mg tablet",
          schedule: "Once daily \xB7 Morning after breakfast",
          approvedBy: "Dr. Ananya Reddy",
          active: true
        },
        {
          name: "Metformin 500 mg SR",
          dose: "500 mg tablet",
          schedule: "Twice daily \xB7 Morning and dinner",
          approvedBy: "Dr. Vikram Nair",
          active: true
        },
        {
          name: "Atorvastatin 10 mg",
          dose: "10 mg tablet",
          schedule: "Once daily \xB7 Bedtime",
          approvedBy: "Dr. Ananya Reddy",
          active: true
        }
      ],
      previousDiagnoses: ["Essential Hypertension (2022)", "Mild Dyslipidemia (2024)"],
      previousConsultations: [
        {
          date: daysFromNow(-42),
          doctorName: "Dr. Ananya Reddy",
          department: "Cardiology",
          note: "BP stable at 128/80 mmHg. Requested fasting lipid panel and HbA1c before next review."
        },
        {
          date: daysFromNow(-14),
          doctorName: "Dr. Vikram Nair",
          department: "Internal Medicine",
          note: "Mild fatigue reported in evenings. Advised hydration and repeat CBC alongside glucose log."
        }
      ],
      pendingInvestigations: ["Echocardiogram (2D Echo)", "Serum Creatinine Follow-up"],
      journeyStage: "investigations",
      queueNumber: 4,
      estimatedWaitMinutes: 18,
      assignedDoctorId: "usr-doctor-1",
      caregiverAuthorized: true,
      authorizedCaregiverEmail: "lakshmi.rao@careflow.demo",
      emergencyContact: "Lakshmi Rao \xB7 +91 98490 11224",
      insuranceProvider: "Star Health Comprehensive",
      continuityScore: 71,
      updatedAt: hoursAgo(2)
    },
    {
      patientId: "CF-1089",
      name: "Sunitha Devi",
      age: 62,
      gender: "Female",
      phone: "+91 98495 22019",
      bloodGroup: "B+",
      allergies: ["Ibuprofen (NSAID)"],
      chronicConditions: ["Asthma", "Osteoarthritis"],
      currentMedications: [
        {
          name: "Budesonide Inhaler 200 mcg",
          dose: "2 puffs",
          schedule: "Twice daily \xB7 Rinse mouth after use",
          approvedBy: "Dr. Meera Sharma",
          active: true
        }
      ],
      previousDiagnoses: ["Moderate Persistent Asthma (2019)"],
      previousConsultations: [
        {
          date: daysFromNow(-9),
          doctorName: "Dr. Meera Sharma",
          department: "Pulmonology",
          note: "Nocturnal wheezing reduced. Advised spirometry re-assessment in 2 weeks."
        }
      ],
      pendingInvestigations: ["Pulmonary Function Test (Spirometry)"],
      journeyStage: "consultation",
      queueNumber: 7,
      estimatedWaitMinutes: 32,
      assignedDoctorId: "usr-doctor-3",
      caregiverAuthorized: false,
      emergencyContact: "Ramesh Babu \xB7 +91 98495 22020",
      insuranceProvider: "Arogya Raksha Plus",
      continuityScore: 58,
      updatedAt: hoursAgo(4)
    },
    {
      patientId: "CF-1120",
      name: "Prashanth Kumar",
      age: 35,
      gender: "Male",
      phone: "+91 98498 66102",
      bloodGroup: "A+",
      allergies: ["None documented"],
      chronicConditions: ["None documented"],
      currentMedications: [],
      previousDiagnoses: ["Acute Viral Bronchitis (2025)"],
      previousConsultations: [
        {
          date: daysFromNow(-2),
          doctorName: "Dr. Vikram Nair",
          department: "Internal Medicine",
          note: "Recovering well after hydration and rest. Ready for discharge summary review."
        }
      ],
      pendingInvestigations: [],
      journeyStage: "discharge",
      queueNumber: 2,
      estimatedWaitMinutes: 8,
      assignedDoctorId: "usr-doctor-2",
      caregiverAuthorized: false,
      emergencyContact: "Divya Kumar \xB7 +91 98498 66103",
      insuranceProvider: "Self Pay",
      continuityScore: 86,
      updatedAt: hoursAgo(1)
    }
  ];
  const familyMembers = [
    {
      id: "fam-1",
      patientId: "CF-1042",
      name: "Lakshmi Rao",
      relation: "Spouse",
      age: 44,
      gender: "Female",
      bloodGroup: "A+",
      allergies: ["Dust allergy"],
      notes: "Authorized primary caregiver."
    },
    {
      id: "fam-2",
      patientId: "CF-1042",
      name: "Anika Rao",
      relation: "Daughter",
      age: 15,
      gender: "Female",
      bloodGroup: "O+",
      allergies: ["None documented"],
      notes: "Annual school check-up due next month."
    }
  ];
  const appointments = [
    {
      id: "apt-1",
      patientId: "CF-1042",
      patientName: "Arjun Rao",
      doctorId: "usr-doctor-1",
      doctorName: "Dr. Ananya Reddy",
      department: "Cardiology",
      date: daysFromNow(0),
      time: "10:30 AM",
      reason: "Lipid panel review & BP follow-up",
      status: "checked_in",
      queuePosition: 4,
      estimatedWaitMinutes: 18,
      createdAt: hoursAgo(26)
    },
    {
      id: "apt-2",
      patientId: "CF-1042",
      patientName: "Arjun Rao",
      doctorId: "usr-doctor-2",
      doctorName: "Dr. Vikram Nair",
      department: "Internal Medicine",
      date: daysFromNow(5),
      time: "02:00 PM",
      reason: "Diabetes medication review",
      status: "scheduled",
      queuePosition: 1,
      estimatedWaitMinutes: 0,
      createdAt: hoursAgo(18)
    },
    {
      id: "apt-3",
      patientId: "CF-1089",
      patientName: "Sunitha Devi",
      doctorId: "usr-doctor-3",
      doctorName: "Dr. Meera Sharma",
      department: "Pulmonology",
      date: daysFromNow(0),
      time: "11:15 AM",
      reason: "Shortness of breath check",
      status: "checked_in",
      queuePosition: 7,
      estimatedWaitMinutes: 32,
      createdAt: hoursAgo(20)
    },
    {
      id: "apt-4",
      patientId: "CF-1120",
      patientName: "Prashanth Kumar",
      doctorId: "usr-doctor-2",
      doctorName: "Dr. Vikram Nair",
      department: "Internal Medicine",
      date: daysFromNow(0),
      time: "09:45 AM",
      reason: "Discharge sign-off",
      status: "in_progress",
      queuePosition: 2,
      estimatedWaitMinutes: 8,
      createdAt: hoursAgo(10)
    }
  ];
  const reports = [
    {
      id: "rep-1",
      patientId: "CF-1042",
      patientName: "Arjun Rao",
      title: "Comprehensive Lipid & HbA1c Panel",
      category: "Blood Chemistry",
      uploadedBy: "Arjun Rao",
      uploadedAt: hoursAgo(16),
      fileName: "lipid_hba1c_CF1042.pdf",
      mimeType: "application/pdf",
      extractedText: "Patient: Arjun Rao (CF-1042)\nFasting Glucose: 146 mg/dL (Ref 70-100)\nHbA1c: 7.4 % (Ref <5.7)\nLDL Cholesterol: 138 mg/dL (Ref <100)\nHDL Cholesterol: 44 mg/dL (Ref >40)\nTotal Cholesterol: 214 mg/dL (Ref <200)\nTriglycerides: 162 mg/dL (Ref <150)",
      summary: 'Your latest lab panel shows fasting blood sugar (146 mg/dL), HbA1c (7.4%), LDL cholesterol (138 mg/dL), and triglycerides (162 mg/dL) above standard reference ranges, while HDL ("good" cholesterol) is within the acceptable range. Please review these values with Dr. Ananya Reddy and Dr. Vikram Nair before making any changes to diet or prescribed medication.',
      abnormalFindings: [
        { test: "Fasting Glucose", value: "146", unit: "mg/dL", referenceRange: "70 - 100", flag: "high" },
        { test: "HbA1c", value: "7.4", unit: "%", referenceRange: "< 5.7", flag: "high" },
        { test: "LDL Cholesterol", value: "138", unit: "mg/dL", referenceRange: "< 100", flag: "high" },
        { test: "Triglycerides", value: "162", unit: "mg/dL", referenceRange: "< 150", flag: "high" }
      ],
      questionsForDoctor: [
        "Do these HbA1c and fasting glucose numbers require adjustments to my diet or current plan?",
        "Should I continue the same dose of Atorvastatin or schedule a repeat lipid panel in 3 months?",
        "What daily activity target is safest for my heart and blood pressure?"
      ],
      doctorReviewed: true,
      reviewedBy: "Dr. Ananya Reddy",
      reviewedAt: hoursAgo(6),
      doctorNote: "Reviewed. Continue current regimen pending 2D Echo and discuss dietary glycemic goals at consultation.",
      language: "en"
    },
    {
      id: "rep-2",
      patientId: "CF-1042",
      patientName: "Arjun Rao",
      title: "Complete Blood Count (CBC)",
      category: "Hematology",
      uploadedBy: "Arjun Rao",
      uploadedAt: hoursAgo(8),
      fileName: "cbc_report_CF1042.pdf",
      mimeType: "application/pdf",
      extractedText: "Hemoglobin: 12.1 g/dL (Ref 13.5-17.5)\nWBC: 7,200 /mcL (Ref 4,000-11,000)\nPlatelets: 245,000 /mcL (Ref 150,000-450,000)",
      summary: "White blood cell count and platelets are within normal reference limits. Hemoglobin is mildly below the adult male reference range at 12.1 g/dL, which may relate to the evening fatigue you mentioned. Discuss with your physician for proper evaluation.",
      abnormalFindings: [
        { test: "Hemoglobin", value: "12.1", unit: "g/dL", referenceRange: "13.5 - 17.5", flag: "low" }
      ],
      questionsForDoctor: [
        "Could mild low hemoglobin explain my recent tiredness?",
        "Should we check iron or vitamin B12 levels next?"
      ],
      doctorReviewed: false,
      language: "en"
    },
    {
      id: "rep-3",
      patientId: "CF-1089",
      patientName: "Sunitha Devi",
      title: "Chest X-Ray Impression",
      category: "Radiology",
      uploadedBy: "Kavya Patel",
      uploadedAt: hoursAgo(5),
      fileName: "chest_xray_CF1089.png",
      mimeType: "image/png",
      extractedText: "Mild hyperinflation noted bilaterally consistent with history of asthma. No acute consolidation or pleural effusion.",
      summary: "No lung infection or fluid buildup detected. Mild air trapping noted, consistent with known asthma history. Clinician review pending.",
      abnormalFindings: [
        { test: "Lung Fields", value: "Mild hyperinflation", unit: "", referenceRange: "Clear", flag: "abnormal" }
      ],
      questionsForDoctor: [
        "Should we check my inhaler technique during today\u2019s visit?"
      ],
      doctorReviewed: false,
      language: "en"
    }
  ];
  const careTasks = [
    {
      id: "tsk-1",
      patientId: "CF-1042",
      title: "Complete patient registration & insurance verification",
      category: "registration",
      dueDate: daysFromNow(-2),
      completed: true,
      overdue: false,
      assignedRole: "staff"
    },
    {
      id: "tsk-2",
      patientId: "CF-1042",
      title: "Take Telmisartan 40 mg after breakfast",
      category: "medication",
      dueDate: daysFromNow(0),
      completed: true,
      overdue: false,
      assignedRole: "patient",
      approvedByDoctor: "Dr. Ananya Reddy"
    },
    {
      id: "tsk-3",
      patientId: "CF-1042",
      title: "Take Metformin 500 mg SR after dinner",
      category: "medication",
      dueDate: daysFromNow(0),
      completed: false,
      overdue: false,
      assignedRole: "patient",
      approvedByDoctor: "Dr. Vikram Nair"
    },
    {
      id: "tsk-4",
      patientId: "CF-1042",
      title: "Upload recent fasting blood test report",
      category: "investigation",
      dueDate: daysFromNow(-1),
      completed: true,
      overdue: false,
      assignedRole: "patient"
    },
    {
      id: "tsk-5",
      patientId: "CF-1042",
      title: "Complete 2D Echocardiogram in Imaging Suite B",
      category: "investigation",
      dueDate: daysFromNow(0),
      completed: false,
      overdue: false,
      assignedRole: "staff"
    },
    {
      id: "tsk-6",
      patientId: "CF-1042",
      title: "Submit overdue serum creatinine recheck",
      category: "follow_up",
      dueDate: daysFromNow(-3),
      completed: false,
      overdue: true,
      assignedRole: "patient"
    },
    {
      id: "tsk-7",
      patientId: "CF-1042",
      title: "Log morning home blood pressure reading",
      category: "recovery",
      dueDate: daysFromNow(0),
      completed: true,
      overdue: false,
      assignedRole: "patient"
    },
    {
      id: "tsk-8",
      patientId: "CF-1089",
      title: "Schedule pulmonary spirometry slot",
      category: "investigation",
      dueDate: daysFromNow(1),
      completed: false,
      overdue: false,
      assignedRole: "staff"
    }
  ];
  const alerts = [
    {
      id: "alt-1",
      patientId: "CF-1089",
      patientName: "Sunitha Devi",
      symptoms: "Progressive shortness of breath while climbing stairs and mild chest tightness since morning.",
      priority: "high",
      status: "open",
      assignedDoctorId: "usr-doctor-3",
      assignedDoctorName: "Dr. Meera Sharma",
      createdAt: hoursAgo(1.5),
      updatedAt: hoursAgo(1.5)
    },
    {
      id: "alt-2",
      patientId: "CF-1042",
      patientName: "Arjun Rao",
      symptoms: "Intermittent mild dizziness upon standing rapidly; BP self-check 102/68 mmHg.",
      priority: "medium",
      status: "acknowledged",
      assignedDoctorId: "usr-doctor-1",
      assignedDoctorName: "Dr. Ananya Reddy",
      createdAt: hoursAgo(5),
      updatedAt: hoursAgo(3),
      resolutionNote: "Monitoring hydration status; will review antihypertensive timing at 10:30 AM consultation."
    }
  ];
  const worklogs = [
    {
      id: "wl-1",
      doctorId: "usr-doctor-1",
      doctorName: "Dr. Ananya Reddy",
      date: daysFromNow(0),
      patientsConsulted: 12,
      reportsReviewed: 9,
      proceduresCompleted: 2,
      pendingInvestigations: 4,
      followUpsCompleted: 6,
      tasksRemaining: 3,
      notes: "Completed lipid review for CF-1042; awaiting 2D Echo confirmation before final plan adjustment.",
      createdAt: hoursAgo(1)
    },
    {
      id: "wl-2",
      doctorId: "usr-doctor-1",
      doctorName: "Dr. Ananya Reddy",
      date: daysFromNow(-1),
      patientsConsulted: 16,
      reportsReviewed: 14,
      proceduresCompleted: 3,
      pendingInvestigations: 2,
      followUpsCompleted: 8,
      tasksRemaining: 1,
      notes: "High outpatient load; all urgent ECG reviews cleared before end of shift.",
      createdAt: hoursAgo(24)
    },
    {
      id: "wl-3",
      doctorId: "usr-doctor-2",
      doctorName: "Dr. Vikram Nair",
      date: daysFromNow(0),
      patientsConsulted: 10,
      reportsReviewed: 7,
      proceduresCompleted: 1,
      pendingInvestigations: 3,
      followUpsCompleted: 5,
      tasksRemaining: 2,
      notes: "Discharge review scheduled for CF-1120.",
      createdAt: hoursAgo(2)
    }
  ];
  const dischargeDrafts = [
    {
      id: "dis-1",
      patientId: "CF-1120",
      patientName: "Prashanth Kumar",
      language: "en",
      summary: "35-year-old male admitted for observation of acute viral bronchitis. Oxygen saturation remained stable throughout. Symptoms improved significantly with supportive care and hydration.",
      patientInstructions: "Rest for 3 days, drink warm fluids regularly, and avoid cold smoke or dust exposure. Continue gentle breathing exercises.",
      medicationSchedule: "Use only medications approved by your discharging physician. Do not alter doses without consulting your doctor.",
      followUpInstructions: "Follow up with Internal Medicine in 7 days or earlier if cough worsens.",
      warningSigns: "Seek emergency medical care immediately for fever above 102\xB0F, difficulty breathing, bluish lips, or chest pain.",
      approved: false,
      createdAt: hoursAgo(3)
    }
  ];
  const feedback = [
    {
      id: "fb-1",
      patientId: "CF-1042",
      patientName: "Arjun Rao",
      overallRating: 5,
      doctorRating: 5,
      staffRating: 4,
      waitingTimeRating: 4,
      suggestions: "The Telugu language option made understanding my lab summary much easier for my parents.",
      complaint: "",
      status: "reviewed",
      adminNote: "Shared positive feedback with Cardiology & Operations team.",
      createdAt: hoursAgo(12)
    },
    {
      id: "fb-2",
      patientId: "CF-1089",
      patientName: "Sunitha Devi",
      overallRating: 4,
      doctorRating: 5,
      staffRating: 4,
      waitingTimeRating: 3,
      suggestions: "More seating near Imaging Suite B during busy mornings.",
      complaint: "Queue waiting time exceeded the initial estimate by 15 minutes.",
      status: "in_action",
      adminNote: "Operations adjusting morning slot spacing in Pulmonology.",
      createdAt: hoursAgo(6)
    },
    {
      id: "fb-3",
      patientId: "CF-1120",
      patientName: "Prashanth Kumar",
      overallRating: 5,
      doctorRating: 5,
      staffRating: 5,
      waitingTimeRating: 5,
      suggestions: "Very smooth discharge coordination and clear instructions.",
      complaint: "",
      status: "new",
      createdAt: hoursAgo(2)
    }
  ];
  const notifications = [
    {
      id: "ntf-1",
      patientId: "CF-1042",
      roleTarget: ["patient", "caregiver"],
      title: "Upcoming Cardiology Visit",
      message: "Appointment with Dr. Ananya Reddy today at 10:30 AM \xB7 Queue #4.",
      category: "appointment",
      read: false,
      createdAt: hoursAgo(2)
    },
    {
      id: "ntf-2",
      patientId: "CF-1042",
      roleTarget: ["patient", "caregiver"],
      title: "Lab Report Reviewed",
      message: "Dr. Ananya Reddy reviewed Comprehensive Lipid & HbA1c Panel (CF-1042).",
      category: "report",
      read: false,
      createdAt: hoursAgo(6)
    },
    {
      id: "ntf-3",
      patientId: "CF-1089",
      roleTarget: ["doctor", "staff", "admin"],
      title: "High Priority Alert \xB7 CF-1089",
      message: "Sunitha Devi reported progressive shortness of breath. Clinician review needed.",
      category: "alert",
      read: false,
      createdAt: hoursAgo(1.5)
    }
  ];
  const auditLogs = [
    {
      id: "aud-1",
      actorName: "Dr. Ananya Reddy",
      actorRole: "doctor",
      action: "Reviewed Medical Report",
      target: "rep-1 (CF-1042)",
      timestamp: hoursAgo(6)
    },
    {
      id: "aud-2",
      actorName: "Arjun Rao",
      actorRole: "patient",
      action: "Authorized Caregiver Access",
      target: "lakshmi.rao@careflow.demo -> CF-1042",
      timestamp: hoursAgo(120)
    },
    {
      id: "aud-3",
      actorName: "Kavya Patel",
      actorRole: "staff",
      action: "Updated Queue Status",
      target: "apt-1 (CF-1042) -> checked_in",
      timestamp: hoursAgo(1)
    }
  ];
  return {
    users,
    patients,
    familyMembers,
    appointments,
    reports,
    careTasks,
    alerts,
    worklogs,
    dischargeDrafts,
    feedback,
    notifications,
    auditLogs,
    chatHistory: {},
    systemConfig: {
      emergencyHelpline: "108 / +91 40 2345 6789",
      hospitalName: "CareFlow Multi-Specialty Hospital",
      defaultWaitPerPatientMin: 12,
      enableAutoAlertEscalation: true
    }
  };
}
var cachedDb = null;
function getDb() {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, "utf8");
      cachedDb = JSON.parse(raw);
      return cachedDb;
    } catch {
    }
  }
  cachedDb = buildSeedState();
  saveDb(cachedDb);
  return cachedDb;
}
function saveDb(db) {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpPath, DB_PATH);
}
function appendAudit(db, actorName, actorRole, action, target) {
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorName,
    actorRole,
    action,
    target,
    timestamp: nowIso()
  });
  if (db.auditLogs.length > 200) {
    db.auditLogs = db.auditLogs.slice(0, 200);
  }
}
function recomputeContinuityScore(db, patientId) {
  const tasks = db.careTasks.filter((t) => t.patientId === patientId);
  if (tasks.length === 0) return 100;
  const completed = tasks.filter((t) => t.completed).length;
  const score = Math.round(completed / tasks.length * 100);
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (patient) {
    patient.continuityScore = score;
    patient.updatedAt = nowIso();
  }
  return score;
}
function getAuthorizedPatientIds(db, user) {
  if (user.role === "admin" || user.role === "doctor" || user.role === "staff") {
    return db.patients.map((p) => p.patientId);
  }
  if (user.role === "patient") {
    return user.patientId ? [user.patientId] : [];
  }
  if (user.role === "caregiver") {
    const linked = user.linkedPatientIds || [];
    return db.patients.filter((p) => p.caregiverAuthorized && (linked.includes(p.patientId) || p.authorizedCaregiverEmail === user.email)).map((p) => p.patientId);
  }
  return [];
}
function nextPatientId(db) {
  const nums = db.patients.map((p) => Number(p.patientId.replace(/^CF-/, ""))).filter((n) => Number.isFinite(n));
  const max = nums.length ? Math.max(...nums) : 1120;
  return `CF-${max + 1}`;
}
function getLangName(lang) {
  if (lang === "te") return "Telugu (\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41)";
  if (lang === "hi") return "Hindi (\u0939\u093F\u0902\u0926\u0940)";
  return "English";
}

// server/ai.ts
import { GoogleGenAI } from "@google/genai";
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
var audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
function cleanTextForSpeech(text) {
  return text.replace(/[*_`#>~]+/g, "").replace(/\s*\n+\s*/g, ". ").replace(/\s{2,}/g, " ").trim().slice(0, 1800);
}
async function synthesizeSpeechWithAi(params) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.");
  }
  const spokenText = cleanTextForSpeech(params.text);
  if (!spokenText) {
    throw new Error("No text provided for speech synthesis.");
  }
  const bcp47 = params.language === "te" ? "te-IN" : params.language === "hi" ? "hi-IN" : "en-IN";
  const langLabel = getLangName(params.language);
  const interaction = await audioAi.interactions.create({
    model: "gemini-3.8-flash-lite-tts",
    input: [
      {
        type: "text",
        text: spokenText,
        annotations: [
          {
            type: "speech_metadata",
            style: `Warm, calm, caring nurse speaking clearly and slowly in natural everyday ${langLabel} so a patient and family can easily understand.`
          }
        ]
      }
    ],
    response_format: { type: "audio" },
    generation_config: {
      speech_config: [
        {
          language: bcp47,
          voice: "Kore"
        }
      ]
    },
    store: false
  });
  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error("Speech synthesis returned no audio data.");
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || "audio/wav"
  };
}
function parseJsonSafe(raw, fallbackLabel) {
  const trimmed = (raw || "").trim();
  const cleaned = trimmed.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error(`Could not parse structured AI response for ${fallbackLabel}.`);
  }
}
async function runPatientChat(params) {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.language);
  const focusedReportText = params.activeReport ? `ACTIVE SELECTED REPORT (Focus here when answering report questions):
Title: ${params.activeReport.title} (${params.activeReport.category})
Uploaded: ${params.activeReport.uploadedAt.slice(0, 10)}
Doctor Reviewed: ${params.activeReport.doctorReviewed ? `Yes (by ${params.activeReport.reviewedBy})` : "Pending clinician review"}
Doctor Note: ${params.activeReport.doctorNote || "None yet"}
Extracted OCR Text:
${params.activeReport.extractedText.slice(0, 4e3)}
Abnormal Findings:
${params.activeReport.abnormalFindings.map((f) => `- ${f.test}: ${f.value} ${f.unit} (Ref ${f.referenceRange}, Flag: ${f.flag})`).join("\n") || "None flagged"}
Summary: ${params.activeReport.summary}` : "";
  const reportContext = params.reports.slice(0, 4).map(
    (r) => `- ${r.title} (${r.uploadedAt.slice(0, 10)}, Doctor Reviewed: ${r.doctorReviewed ? "Yes" : "No"}): ${r.summary} Abnormal flags: ${r.abnormalFindings.map((f) => `${f.test}: ${f.value} ${f.unit} (${f.flag})`).join(", ") || "None"}`
  ).join("\n");
  const medContext = params.patient?.currentMedications.filter((m) => m.active).map((m) => `${m.name} (${m.dose}, ${m.schedule}, approved by ${m.approvedBy})`).join("; ");
  const systemInstruction = `You are the CareFlow AI Report & Care Assistant \u2014 talk like a kind, patient, everyday human helper speaking to a family member.
LANGUAGE RULE (CRITICAL): Write EVERY word of your reply strictly in natural, everyday ${langLabel} (${params.language === "te" ? "\u0C24\u0C46\u0C32\u0C41\u0C17\u0C41 script only" : params.language === "hi" ? "\u0926\u0947\u0935\u0928\u093E\u0917\u0930\u0940 Hindi script only" : "simple everyday English"}). Never mix languages except keeping "CareFlow AI", personal names, Patient IDs, and numeric lab values/units intact.
SIMPLE HUMAN TONE RULES:
- Use short, warm, easy-to-understand sentences that ANY ordinary person (even without medical training) can understand right away.
- Avoid heavy medical jargon. Whenever you mention a lab test or medical term, immediately explain what it means in plain everyday words.
- Do NOT use markdown bold stars (**), headings (###), or robotic templates. Use plain clean text and short simple lines.
- Keep answers friendly, calm, reassuring, and concise (usually 3-6 short lines or simple numbered steps when listing what to do next).
SAFETY RULES:
- Never independently diagnose diseases.
- Never prescribe medication, change doses, or tell a patient to stop prescribed treatment.
- You may explain existing doctor-approved prescriptions and laboratory terms in simple words.
- Gently remind the user that abnormal values and treatment decisions should be confirmed with their treating doctor.
- If the user describes severe/critical symptoms (chest pain, breathing difficulty, sudden weakness, fainting, severe bleeding, high persistent fever, stroke signs, seizure), set escalated=true and clearly tell them to go to Emergency or call 108 right away.

Patient Context:
Name: ${params.patient?.name || "Patient"} (${params.patient?.patientId || "N/A"})
Journey Stage: ${params.patient?.journeyStage || "N/A"}
Allergies: ${params.patient?.allergies?.join(", ") || "None listed"}
Verified Medications: ${medContext || "None listed"}
${focusedReportText ? `
${focusedReportText}
` : ""}
All Recent Reports:
${reportContext || "No reports uploaded yet."}

Return valid JSON matching the requested schema.`;
  const historyText = params.history.slice(-6).map((h) => `${h.role === "user" ? "User" : "Assistant"}: ${h.text}`).join("\n");
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    system_instruction: systemInstruction,
    input: `${historyText ? `Previous conversation:
${historyText}

` : ""}User message: ${params.message}`,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          reply: { type: "string" },
          escalated: { type: "boolean" },
          suggestedDepartment: { type: "string" }
        },
        required: ["reply", "escalated", "suggestedDepartment"]
      }
    }
  });
  return parseJsonSafe(
    interaction.output_text,
    "chatbot"
  );
}
async function runSymptomTriage(params) {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.language);
  const systemInstruction = `You are the CareFlow AI Symptom & Voice Triage Assistant.
LANGUAGE RULE (CRITICAL): All output text fields (suggestedDepartment, followUpQuestions, guidance, emergencyInstructions) MUST be written strictly in ${langLabel}. Keep "CareFlow AI" intact.
SAFETY RULES:
- Never provide a definitive medical diagnosis.
- Suggest the most appropriate hospital department strictly for human clinician review.
- Ask 2-4 concise follow-up questions a doctor would ask.
- Identify emergency warning signs honestly (chest pain, difficulty breathing, sudden confusion/weakness, severe bleeding, unconsciousness, severe allergic reaction, persistent high fever, pregnancy bleeding).
- If emergencyWarning is true, set urgency to "critical" or "high" and provide immediate emergency instructions (seek Emergency Dept / call 108 immediately; do not rely solely on AI alerts).`;
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    system_instruction: systemInstruction,
    input: `Symptoms: ${params.symptoms}
Duration: ${params.duration || "Not specified"}
Reported severity: ${params.severity || "Not specified"}`,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          urgency: { type: "string", enum: ["low", "medium", "high", "critical"] },
          suggestedDepartment: { type: "string" },
          followUpQuestions: { type: "array", items: { type: "string" } },
          guidance: { type: "string" },
          emergencyWarning: { type: "boolean" },
          emergencyInstructions: { type: "string" }
        },
        required: ["urgency", "suggestedDepartment", "followUpQuestions", "guidance", "emergencyWarning"]
      }
    }
  });
  return parseJsonSafe(interaction.output_text, "symptom triage");
}
async function scanMedicalReport(params) {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.language);
  const systemInstruction = `You are the CareFlow AI Report Scanner and Guidance Assistant.
LANGUAGE RULE (CRITICAL): Write "summary", "questionsForDoctor", and "nextSteps" strictly in ${langLabel}. Preserve numeric lab values, units, and standard reference ranges accurately.
SAFETY RULES:
- Never diagnose diseases, prescribe medication, change doses, or tell a patient to stop treatment.
- Extract visible report text cleanly in "extractedText".
- Highlight test names, values, units, reference ranges, and report-flagged abnormalities in "abnormalFindings" with flag values: "normal", "high", "low", or "abnormal".
- Include 3-4 practical, safe steps in "nextSteps" (e.g., share with treating doctor, ask about additional tests, follow only doctor-approved medication instructions, seek urgent care for severe/worsening symptoms).
- Clearly indicate that findings require clinician review.`;
  const inputBlocks = [];
  if (params.base64Data) {
    if (params.mimeType === "application/pdf") {
      inputBlocks.push({
        type: "document",
        mime_type: "application/pdf",
        data: params.base64Data
      });
    } else if (params.mimeType.startsWith("image/")) {
      inputBlocks.push({
        type: "image",
        mime_type: params.mimeType,
        data: params.base64Data
      });
    }
  }
  inputBlocks.push({
    type: "text",
    text: `Report Title: ${params.title}
Category: ${params.category}
${params.rawText ? `Additional/Extracted Text:
${params.rawText}` : "Please perform OCR extraction from the attached medical report."}`
  });
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    system_instruction: systemInstruction,
    input: inputBlocks,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          extractedText: { type: "string" },
          summary: { type: "string" },
          abnormalFindings: {
            type: "array",
            items: {
              type: "object",
              properties: {
                test: { type: "string" },
                value: { type: "string" },
                unit: { type: "string" },
                referenceRange: { type: "string" },
                flag: { type: "string", enum: ["normal", "high", "low", "abnormal"] }
              },
              required: ["test", "value", "unit", "referenceRange", "flag"]
            }
          },
          questionsForDoctor: { type: "array", items: { type: "string" } },
          nextSteps: { type: "array", items: { type: "string" } }
        },
        required: ["extractedText", "summary", "abnormalFindings", "questionsForDoctor", "nextSteps"]
      }
    }
  });
  return parseJsonSafe(interaction.output_text, "report scan");
}
async function generateDoctorHandover(params) {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.language);
  const systemInstruction = `You are the CareFlow AI Clinical Handover Coordinator assisting licensed physicians.
LANGUAGE RULE: Write strictly in ${langLabel}. Keep Patient ID (${params.patient.patientId}), medication names, and numeric lab values exact.
Be concise, scannable, and strictly factual based on the provided record. Never invent clinical findings or prescribe new medicines.`;
  const reportSummaryText = params.reports.map(
    (r) => `${r.title} (${r.uploadedAt.slice(0, 10)}, reviewed=${r.doctorReviewed}): ${r.abnormalFindings.map((f) => `${f.test}=${f.value} ${f.unit} [${f.flag}]`).join(", ") || "No abnormal flags"}. Note: ${r.doctorNote || "None"}`
  ).join("\n");
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    system_instruction: systemInstruction,
    input: `Patient: ${params.patient.name} (${params.patient.patientId}), ${params.patient.age}y ${params.patient.gender}, Blood Group ${params.patient.bloodGroup}
Allergies: ${params.patient.allergies.join(", ")}
Chronic Conditions: ${params.patient.chronicConditions.join(", ")}
Previous Diagnoses: ${params.patient.previousDiagnoses.join(", ")}
Verified Medications: ${params.patient.currentMedications.map((m) => `${m.name} (${m.schedule})`).join("; ") || "None"}
Pending Investigations: ${params.patient.pendingInvestigations.join(", ") || "None"}
Journey Stage: ${params.patient.journeyStage}
Pending Care Tasks: ${params.pendingTasks.join("; ") || "None"}
Recent Reports:
${reportSummaryText || "None"}`,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          handoverSummary: { type: "string" },
          keyRisks: { type: "array", items: { type: "string" } },
          suggestedFocus: { type: "array", items: { type: "string" } }
        },
        required: ["handoverSummary", "keyRisks", "suggestedFocus"]
      }
    }
  });
  return parseJsonSafe(interaction.output_text, "doctor handover");
}
async function generateDischargeDraft(params) {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.language);
  const systemInstruction = `You are the CareFlow AI Discharge Assistant preparing a DRAFT discharge summary for MANDATORY physician approval.
LANGUAGE RULE: Write every output field strictly in ${langLabel}. Keep Patient ID (${params.patient.patientId}) and verified medication names exact.
SAFETY RULES: Only summarize verified medications already listed in the patient's record. Never add new prescriptions or change doses.`;
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    system_instruction: systemInstruction,
    input: `Patient: ${params.patient.name} (${params.patient.patientId}), ${params.patient.age}y ${params.patient.gender}
Diagnoses: ${params.patient.previousDiagnoses.join(", ") || "See clinician notes"}
Allergies: ${params.patient.allergies.join(", ")}
Verified Medications: ${params.patient.currentMedications.map((m) => `${m.name} - ${m.dose} - ${m.schedule} (Approved by ${m.approvedBy})`).join("\n") || "None listed"}
Recent Consultations: ${params.patient.previousConsultations.map((c) => `${c.date}: ${c.note}`).join("\n") || "None"}
Recent Reports: ${params.reports.map((r) => `${r.title}: ${r.summary}`).join("\n") || "None"}
Pending Investigations: ${params.patient.pendingInvestigations.join(", ") || "None"}`,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          summary: { type: "string" },
          patientInstructions: { type: "string" },
          medicationSchedule: { type: "string" },
          followUpInstructions: { type: "string" },
          warningSigns: { type: "string" }
        },
        required: [
          "summary",
          "patientInstructions",
          "medicationSchedule",
          "followUpInstructions",
          "warningSigns"
        ]
      }
    }
  });
  return parseJsonSafe(interaction.output_text, "discharge draft");
}
async function translateTextWithAi(params) {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.targetLanguage);
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    system_instruction: `Translate the clinical/hospital text accurately into ${langLabel}. Preserve brand name "CareFlow AI", personal names, Patient IDs (CF-XXXX), numeric lab values, and medical meaning. Return only the translated text.`,
    input: params.text,
    store: false
  });
  const out = interaction.output_text?.trim();
  if (!out) {
    throw new Error("Translation returned empty response.");
  }
  return out;
}

// server.ts
var app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "15mb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
var ALLOWED_ROLES = /* @__PURE__ */ new Set(["patient", "doctor", "staff", "admin", "caregiver"]);
var ALLOWED_LANGS = /* @__PURE__ */ new Set(["en", "te", "hi"]);
var ALLOWED_AVAILABILITY = /* @__PURE__ */ new Set([
  "available",
  "in_consultation",
  "on_leave",
  "unavailable",
  "emergency_duty"
]);
var ALLOWED_STAGES = /* @__PURE__ */ new Set([
  "registration",
  "consultation",
  "investigations",
  "treatment",
  "discharge",
  "follow_up"
]);
var ALLOWED_MIME_TYPES = /* @__PURE__ */ new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain"
]);
function normalizeLang(val) {
  return typeof val === "string" && ALLOWED_LANGS.has(val) ? val : "en";
}
function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  const token = auth.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === payload.userId && u.active);
  if (!user) {
    res.status(401).json({ error: "User account not found or disabled." });
    return;
  }
  req.user = user;
  next();
}
function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: "Access denied for your role." });
      return;
    }
    next();
  };
}
app.get("/api/public/info", (_req, res) => {
  const db = getDb();
  const doctors = db.users.filter((u) => u.role === "doctor" && u.active).map((u) => ({
    id: u.id,
    name: u.name,
    department: u.department,
    specialty: u.specialty,
    availability: u.availability || "available"
  }));
  res.json({
    hospitalName: db.systemConfig.hospitalName,
    emergencyHelpline: db.systemConfig.emergencyHelpline,
    doctors,
    demoAccounts: [
      { role: "patient", email: "arjun.rao@careflow.demo", name: "Arjun Rao (CF-1042)" },
      { role: "doctor", email: "dr.ananya.reddy@careflow.demo", name: "Dr. Ananya Reddy" },
      { role: "staff", email: "kavya.patel@careflow.demo", name: "Kavya Patel" },
      { role: "admin", email: "admin@careflow.demo", name: "Raghav Menon" },
      { role: "caregiver", email: "lakshmi.rao@careflow.demo", name: "Lakshmi Rao" }
    ]
  });
});
app.post("/api/auth/login", (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required." });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }
  const token = createSessionToken(user);
  appendAudit(db, user.name, user.role, "Signed In", user.email);
  saveDb(db);
  res.json({ token, user: sanitizeUser(user) });
});
app.post("/api/auth/demo-login", (req, res) => {
  const role = typeof req.body?.role === "string" ? req.body.role : "";
  const db = getDb();
  const user = db.users.find((u) => u.role === role && u.active);
  if (!user) {
    res.status(404).json({ error: "Demo account not available." });
    return;
  }
  const token = createSessionToken(user);
  appendAudit(db, user.name, user.role, "Demo Role Sign-In", user.email);
  saveDb(db);
  res.json({ token, user: sanitizeUser(user) });
});
app.post("/api/auth/register", (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
  const age = Math.max(1, Math.min(120, Number(req.body?.age) || 30));
  const gender = typeof req.body?.gender === "string" ? req.body.gender.trim() : "Other";
  const bloodGroup = typeof req.body?.bloodGroup === "string" ? req.body.bloodGroup.trim() : "O+";
  if (!name || !email || password.length < 6) {
    res.status(400).json({ error: "Name, valid email, and password (min 6 chars) are required." });
    return;
  }
  const db = getDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }
  const patientId = nextPatientId(db);
  const userId = `usr-${crypto2.randomUUID().slice(0, 8)}`;
  const firstDoctor = db.users.find((u) => u.role === "doctor" && u.active);
  const newUser = {
    id: userId,
    email,
    name,
    role: "patient",
    phone: phone || "Not provided",
    patientId,
    active: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    passwordHash: hashPassword(password)
  };
  db.users.push(newUser);
  db.patients.push({
    patientId,
    userId,
    name,
    age,
    gender,
    phone: phone || "Not provided",
    bloodGroup,
    allergies: ["None documented"],
    chronicConditions: [],
    currentMedications: [],
    previousDiagnoses: [],
    previousConsultations: [],
    pendingInvestigations: [],
    journeyStage: "registration",
    queueNumber: db.patients.length + 1,
    estimatedWaitMinutes: 15,
    assignedDoctorId: firstDoctor?.id || "usr-doctor-1",
    caregiverAuthorized: false,
    emergencyContact: phone || "Pending update",
    insuranceProvider: "Pending update",
    continuityScore: 100,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  db.careTasks.push({
    id: `tsk-${crypto2.randomUUID().slice(0, 8)}`,
    patientId,
    title: "Complete initial profile and allergy verification",
    category: "registration",
    dueDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    completed: false,
    overdue: false,
    assignedRole: "patient"
  });
  recomputeContinuityScore(db, patientId);
  appendAudit(db, name, "patient", "Self-Registered Patient", `${patientId} (${email})`);
  saveDb(db);
  const token = createSessionToken(newUser);
  res.status(201).json({ token, user: sanitizeUser(newUser) });
});
app.get("/api/bootstrap", requireAuth, (req, res) => {
  const user = req.user;
  const db = getDb();
  const allowedIds = new Set(getAuthorizedPatientIds(db, user));
  const patients = db.patients.filter((p) => allowedIds.has(p.patientId));
  const familyMembers = db.familyMembers.filter((f) => allowedIds.has(f.patientId));
  const doctors = db.users.filter((u) => u.role === "doctor").map(sanitizeUser);
  const appointments = db.appointments.filter((a) => allowedIds.has(a.patientId));
  const reports = db.reports.filter((r) => allowedIds.has(r.patientId));
  const careTasks = db.careTasks.filter((t) => allowedIds.has(t.patientId));
  const alerts = user.role === "doctor" || user.role === "staff" || user.role === "admin" ? db.alerts : db.alerts.filter((a) => allowedIds.has(a.patientId));
  const worklogs = user.role === "admin" || user.role === "staff" ? db.worklogs : user.role === "doctor" ? db.worklogs.filter((w) => w.doctorId === user.id || true) : [];
  const dischargeDrafts = db.dischargeDrafts.filter((d) => allowedIds.has(d.patientId));
  const feedback = user.role === "admin" ? db.feedback : db.feedback.filter((f) => allowedIds.has(f.patientId));
  const notifications = db.notifications.filter((n) => {
    if (n.roleTarget && !n.roleTarget.includes(user.role)) return false;
    if (n.patientId && !allowedIds.has(n.patientId) && user.role !== "admin" && user.role !== "doctor" && user.role !== "staff") {
      return false;
    }
    return true;
  });
  const auditLogs = user.role === "admin" ? db.auditLogs : [];
  const allUsers = user.role === "admin" ? db.users.map(sanitizeUser) : [];
  const chatHistory = db.chatHistory[user.id] || [];
  res.json({
    user: sanitizeUser(user),
    patients,
    familyMembers,
    doctors,
    appointments,
    reports,
    careTasks,
    alerts,
    worklogs,
    dischargeDrafts,
    feedback,
    notifications,
    auditLogs,
    chatHistory,
    allUsers,
    systemConfig: db.systemConfig
  });
});
app.post("/api/family", requireAuth, requireRoles("patient", "staff", "admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId = user.role === "patient" ? user.patientId || "" : typeof req.body?.patientId === "string" ? req.body.patientId : allowedIds[0] || "";
  if (!allowedIds.includes(patientId)) {
    res.status(403).json({ error: "Not authorized for this patient profile." });
    return;
  }
  const existingFamily = db.familyMembers.filter((f) => f.patientId === patientId);
  if (existingFamily.length >= 4) {
    res.status(400).json({ error: "Maximum of 4 family profiles reached for this patient account." });
    return;
  }
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const relation = typeof req.body?.relation === "string" ? req.body.relation.trim() : "";
  if (!name || !relation) {
    res.status(400).json({ error: "Name and relation are required." });
    return;
  }
  const entry = {
    id: `fam-${crypto2.randomUUID().slice(0, 8)}`,
    patientId,
    name,
    relation,
    age: Math.max(0, Math.min(120, Number(req.body?.age) || 25)),
    gender: typeof req.body?.gender === "string" ? req.body.gender : "Other",
    bloodGroup: typeof req.body?.bloodGroup === "string" ? req.body.bloodGroup : "O+",
    allergies: typeof req.body?.allergies === "string" && req.body.allergies.trim() ? req.body.allergies.split(",").map((s) => s.trim()).filter(Boolean) : ["None documented"],
    notes: typeof req.body?.notes === "string" ? req.body.notes.trim() : ""
  };
  db.familyMembers.push(entry);
  appendAudit(db, user.name, user.role, "Added Family Member", `${entry.name} -> ${patientId}`);
  saveDb(db);
  res.status(201).json(entry);
});
app.post("/api/patients", requireAuth, requireRoles("staff", "admin", "doctor"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
  if (!name) {
    res.status(400).json({ error: "Patient name is required." });
    return;
  }
  const patientId = nextPatientId(db);
  const firstDoctor = db.users.find((u) => u.role === "doctor" && u.active);
  const record = {
    patientId,
    name,
    age: Math.max(0, Math.min(120, Number(req.body?.age) || 35)),
    gender: typeof req.body?.gender === "string" ? req.body.gender : "Other",
    phone: phone || "Not provided",
    bloodGroup: typeof req.body?.bloodGroup === "string" ? req.body.bloodGroup : "O+",
    allergies: typeof req.body?.allergies === "string" && req.body.allergies.trim() ? req.body.allergies.split(",").map((s) => s.trim()).filter(Boolean) : ["None documented"],
    chronicConditions: [],
    currentMedications: [],
    previousDiagnoses: [],
    previousConsultations: [],
    pendingInvestigations: [],
    journeyStage: "registration",
    queueNumber: db.patients.length + 1,
    estimatedWaitMinutes: 15,
    assignedDoctorId: typeof req.body?.assignedDoctorId === "string" ? req.body.assignedDoctorId : firstDoctor?.id || "usr-doctor-1",
    caregiverAuthorized: false,
    emergencyContact: phone || "Pending",
    insuranceProvider: typeof req.body?.insuranceProvider === "string" ? req.body.insuranceProvider : "Self Pay",
    continuityScore: 100,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.patients.push(record);
  appendAudit(db, user.name, user.role, "Registered New Patient", `${patientId} - ${name}`);
  saveDb(db);
  res.status(201).json(record);
});
app.patch("/api/patients/:patientId/caregiver", requireAuth, requireRoles("patient", "admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const { patientId } = req.params;
  if (user.role === "patient" && user.patientId !== patientId) {
    res.status(403).json({ error: "You may only manage caregiver access for your own record." });
    return;
  }
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: "Patient not found." });
    return;
  }
  patient.caregiverAuthorized = Boolean(req.body?.authorized);
  if (typeof req.body?.email === "string" && req.body.email.trim()) {
    patient.authorizedCaregiverEmail = req.body.email.trim().toLowerCase();
  }
  patient.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  appendAudit(
    db,
    user.name,
    user.role,
    patient.caregiverAuthorized ? "Enabled Caregiver Access" : "Revoked Caregiver Access",
    `${patientId} (${patient.authorizedCaregiverEmail || "unlinked"})`
  );
  saveDb(db);
  res.json(patient);
});
app.patch("/api/patients/:patientId/journey", requireAuth, requireRoles("staff", "doctor", "admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const patient = db.patients.find((p) => p.patientId === req.params.patientId);
  if (!patient) {
    res.status(404).json({ error: "Patient not found." });
    return;
  }
  const stage = req.body?.journeyStage;
  if (stage && !ALLOWED_STAGES.has(stage)) {
    res.status(400).json({ error: "Invalid journey stage." });
    return;
  }
  if (stage) patient.journeyStage = stage;
  if (typeof req.body?.queueNumber === "number") patient.queueNumber = Math.max(0, Math.round(req.body.queueNumber));
  if (typeof req.body?.estimatedWaitMinutes === "number") {
    patient.estimatedWaitMinutes = Math.max(0, Math.round(req.body.estimatedWaitMinutes));
  }
  patient.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  appendAudit(db, user.name, user.role, "Updated Journey Stage", `${patient.patientId} -> ${patient.journeyStage}`);
  saveDb(db);
  res.json(patient);
});
app.post("/api/appointments", requireAuth, requireRoles("patient", "staff", "admin", "doctor"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId = user.role === "patient" ? user.patientId || "" : typeof req.body?.patientId === "string" ? req.body.patientId : "";
  if (!allowedIds.includes(patientId)) {
    res.status(403).json({ error: "Not authorized to book for this patient." });
    return;
  }
  const patient = db.patients.find((p) => p.patientId === patientId);
  const doctor = db.users.find((u) => u.id === req.body?.doctorId && u.role === "doctor");
  if (!patient || !doctor) {
    res.status(400).json({ error: "Valid patient and doctor are required." });
    return;
  }
  const activeQueue = db.appointments.filter((a) => a.doctorId === doctor.id && a.status !== "completed" && a.status !== "cancelled").length;
  const appointment = {
    id: `apt-${crypto2.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    patientName: patient.name,
    doctorId: doctor.id,
    doctorName: doctor.name,
    department: doctor.department || "General",
    date: typeof req.body?.date === "string" ? req.body.date : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    time: typeof req.body?.time === "string" ? req.body.time : "11:00 AM",
    reason: typeof req.body?.reason === "string" ? req.body.reason.trim() : "General consultation",
    status: "scheduled",
    queuePosition: activeQueue + 1,
    estimatedWaitMinutes: (activeQueue + 1) * db.systemConfig.defaultWaitPerPatientMin,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.appointments.unshift(appointment);
  db.notifications.unshift({
    id: `ntf-${crypto2.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    roleTarget: ["patient", "doctor", "staff", "caregiver"],
    title: "Appointment Scheduled",
    message: `${patient.name} booked with ${doctor.name} on ${appointment.date} at ${appointment.time}.`,
    category: "appointment",
    read: false,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  appendAudit(db, user.name, user.role, "Booked Appointment", `${appointment.id} (${patientId} -> ${doctor.name})`);
  saveDb(db);
  res.status(201).json(appointment);
});
app.patch("/api/appointments/:id", requireAuth, requireRoles("staff", "doctor", "admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const apt = db.appointments.find((a) => a.id === req.params.id);
  if (!apt) {
    res.status(404).json({ error: "Appointment not found." });
    return;
  }
  const allowedStatuses = /* @__PURE__ */ new Set([
    "scheduled",
    "checked_in",
    "in_progress",
    "completed",
    "missed",
    "cancelled"
  ]);
  if (req.body?.status && allowedStatuses.has(req.body.status)) {
    apt.status = req.body.status;
  }
  if (typeof req.body?.queuePosition === "number") apt.queuePosition = Math.max(0, Math.round(req.body.queuePosition));
  if (typeof req.body?.estimatedWaitMinutes === "number") {
    apt.estimatedWaitMinutes = Math.max(0, Math.round(req.body.estimatedWaitMinutes));
  }
  appendAudit(db, user.name, user.role, "Updated Appointment", `${apt.id} -> ${apt.status}`);
  saveDb(db);
  res.json(apt);
});
app.patch("/api/doctors/:id/availability", requireAuth, requireRoles("doctor", "admin"), (req, res) => {
  const user = req.user;
  if (user.role === "doctor" && user.id !== req.params.id) {
    res.status(403).json({ error: "Doctors may only update their own availability status." });
    return;
  }
  const availability = req.body?.availability;
  if (!ALLOWED_AVAILABILITY.has(availability)) {
    res.status(400).json({ error: "Invalid availability status." });
    return;
  }
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id && u.role === "doctor");
  if (!target) {
    res.status(404).json({ error: "Doctor not found." });
    return;
  }
  target.availability = availability;
  appendAudit(db, user.name, user.role, "Updated Availability", `${target.name} -> ${availability}`);
  saveDb(db);
  res.json(sanitizeUser(target));
});
app.post("/api/worklogs", requireAuth, requireRoles("doctor"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const entry = {
    id: `wl-${crypto2.randomUUID().slice(0, 8)}`,
    doctorId: user.id,
    doctorName: user.name,
    date: typeof req.body?.date === "string" ? req.body.date : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    patientsConsulted: Math.max(0, Number(req.body?.patientsConsulted) || 0),
    reportsReviewed: Math.max(0, Number(req.body?.reportsReviewed) || 0),
    proceduresCompleted: Math.max(0, Number(req.body?.proceduresCompleted) || 0),
    pendingInvestigations: Math.max(0, Number(req.body?.pendingInvestigations) || 0),
    followUpsCompleted: Math.max(0, Number(req.body?.followUpsCompleted) || 0),
    tasksRemaining: Math.max(0, Number(req.body?.tasksRemaining) || 0),
    notes: typeof req.body?.notes === "string" ? req.body.notes.trim() : "",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.worklogs.unshift(entry);
  appendAudit(db, user.name, user.role, "Logged Daily Worklog", `${entry.date} (${entry.patientsConsulted} consulted)`);
  saveDb(db);
  res.status(201).json(entry);
});
app.post("/api/reports/scan", requireAuth, requireRoles("patient", "doctor", "staff", "admin"), async (req, res) => {
  const user = req.user;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId = user.role === "patient" ? user.patientId || "" : typeof req.body?.patientId === "string" ? req.body.patientId : "";
  if (!allowedIds.includes(patientId)) {
    res.status(403).json({ error: "Not authorized to upload reports for this patient." });
    return;
  }
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: "Patient not found." });
    return;
  }
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "Medical Report";
  const category = typeof req.body?.category === "string" ? req.body.category.trim() : "Laboratory";
  const fileName = typeof req.body?.fileName === "string" ? path2.basename(req.body.fileName) : "report.txt";
  const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType : "text/plain";
  const language = normalizeLang(req.body?.language);
  const base64Data = typeof req.body?.base64Data === "string" ? req.body.base64Data : void 0;
  const rawText = typeof req.body?.rawText === "string" ? req.body.rawText : void 0;
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    res.status(400).json({ error: "Unsupported file format. Upload PDF, JPG, PNG, WEBP, or TXT." });
    return;
  }
  if (!base64Data && !rawText?.trim()) {
    res.status(400).json({ error: "Please attach a report file or paste report text." });
    return;
  }
  try {
    const scanResult = await scanMedicalReport({
      title,
      category,
      language,
      mimeType,
      base64Data,
      rawText
    });
    const report = {
      id: `rep-${crypto2.randomUUID().slice(0, 8)}`,
      patientId: patient.patientId,
      patientName: patient.name,
      title,
      category,
      uploadedBy: user.name,
      uploadedAt: (/* @__PURE__ */ new Date()).toISOString(),
      fileName,
      mimeType,
      fileDataUrl: base64Data && base64Data.length < 35e5 ? `data:${mimeType};base64,${base64Data}` : void 0,
      extractedText: scanResult.extractedText,
      summary: scanResult.summary,
      abnormalFindings: scanResult.abnormalFindings,
      questionsForDoctor: scanResult.questionsForDoctor,
      nextSteps: scanResult.nextSteps,
      availabilityStatus: "available",
      doctorReviewed: false,
      language
    };
    db.reports.unshift(report);
    db.notifications.unshift({
      id: `ntf-${crypto2.randomUUID().slice(0, 8)}`,
      patientId: patient.patientId,
      roleTarget: ["doctor", "staff"],
      title: "New Report Uploaded",
      message: `${patient.name} (${patient.patientId}) uploaded "${title}" awaiting clinician review.`,
      category: "report",
      read: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    appendAudit(db, user.name, user.role, "Scanned & Uploaded Report", `${report.id} (${patientId})`);
    saveDb(db);
    res.status(201).json(report);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to scan medical report.";
    res.status(502).json({ error: msg });
  }
});
app.patch("/api/reports/:id/review", requireAuth, requireRoles("doctor", "admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const report = db.reports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: "Report not found." });
    return;
  }
  report.doctorReviewed = true;
  report.reviewedBy = user.name;
  report.reviewedAt = (/* @__PURE__ */ new Date()).toISOString();
  report.doctorNote = typeof req.body?.doctorNote === "string" ? req.body.doctorNote.trim() : "Reviewed and confirmed by clinician.";
  db.notifications.unshift({
    id: `ntf-${crypto2.randomUUID().slice(0, 8)}`,
    patientId: report.patientId,
    roleTarget: ["patient", "caregiver"],
    title: "Report Reviewed",
    message: `${user.name} reviewed "${report.title}".`,
    category: "report",
    read: false,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  appendAudit(db, user.name, user.role, "Reviewed Medical Report", `${report.id} (${report.patientId})`);
  saveDb(db);
  res.json(report);
});
app.patch("/api/reports/:id/availability", requireAuth, requireRoles("staff", "doctor", "admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const report = db.reports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: "Report not found." });
    return;
  }
  const status = req.body?.availabilityStatus;
  if (!["awaiting_lab", "processing", "available"].includes(status)) {
    res.status(400).json({ error: "Invalid report availability status." });
    return;
  }
  report.availabilityStatus = status;
  appendAudit(db, user.name, user.role, "Updated Report Availability", `${report.id} -> ${status}`);
  saveDb(db);
  res.json(report);
});
app.patch("/api/tasks/:id", requireAuth, requireRoles("patient", "doctor", "staff", "admin", "caregiver"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const task = db.careTasks.find((t) => t.id === req.params.id);
  if (!task) {
    res.status(404).json({ error: "Task not found." });
    return;
  }
  const allowedIds = getAuthorizedPatientIds(db, user);
  if (!allowedIds.includes(task.patientId)) {
    res.status(403).json({ error: "Not authorized to update this care task." });
    return;
  }
  task.completed = Boolean(req.body?.completed);
  if (task.completed) task.overdue = false;
  const continuityScore = recomputeContinuityScore(db, task.patientId);
  appendAudit(db, user.name, user.role, "Updated Care Task", `${task.id} -> completed=${task.completed}`);
  saveDb(db);
  res.json({ task, continuityScore });
});
app.get("/api/alerts", requireAuth, (req, res) => {
  const user = req.user;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const alerts = user.role === "admin" || user.role === "staff" ? db.alerts : db.alerts.filter((a) => allowedIds.includes(a.patientId));
  res.json(alerts);
});
app.post("/api/alerts", requireAuth, (req, res) => {
  const user = req.user;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId = user.role === "patient" ? user.patientId || "" : typeof req.body?.patientId === "string" ? req.body.patientId : allowedIds[0] || "";
  if (!allowedIds.includes(patientId)) {
    res.status(403).json({ error: "Not authorized for this patient." });
    return;
  }
  const patient = db.patients.find((p) => p.patientId === patientId);
  const symptoms = typeof req.body?.symptoms === "string" ? req.body.symptoms.trim() : "";
  if (!patient || !symptoms) {
    res.status(400).json({ error: "Symptoms description is required." });
    return;
  }
  const priorityVal = req.body?.priority;
  const priority = ["low", "medium", "high", "critical"].includes(priorityVal) ? priorityVal : "high";
  const assignedDoc = db.users.find((u) => u.id === patient.assignedDoctorId) || db.users.find((u) => u.role === "doctor");
  const alert = {
    id: `alt-${crypto2.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    patientName: patient.name,
    symptoms,
    priority,
    status: "open",
    assignedDoctorId: assignedDoc?.id || "usr-doctor-1",
    assignedDoctorName: assignedDoc?.name || "On-Call Doctor",
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.alerts.unshift(alert);
  db.notifications.unshift({
    id: `ntf-${crypto2.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    roleTarget: ["doctor", "staff", "admin"],
    title: `${priority.toUpperCase()} Alert \xB7 ${patient.patientId}`,
    message: `${patient.name}: ${symptoms.slice(0, 100)}`,
    category: "alert",
    read: false,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  appendAudit(db, user.name, user.role, "Created Urgent Alert", `${alert.id} (${priority})`);
  saveDb(db);
  res.status(201).json(alert);
});
app.patch("/api/alerts/:id", requireAuth, requireRoles("doctor", "staff", "admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const alert = db.alerts.find((a) => a.id === req.params.id);
  if (!alert) {
    res.status(404).json({ error: "Alert not found." });
    return;
  }
  const nextStatus = req.body?.status;
  if (["open", "acknowledged", "in_review", "resolved"].includes(nextStatus)) {
    alert.status = nextStatus;
  }
  if (typeof req.body?.resolutionNote === "string" && req.body.resolutionNote.trim()) {
    alert.resolutionNote = req.body.resolutionNote.trim();
  } else if (typeof req.body?.resolutionNote === "string" && req.body.preserveIfEmpty !== true) {
    alert.resolutionNote = req.body.resolutionNote.trim();
  }
  alert.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  appendAudit(db, user.name, user.role, "Updated Urgent Alert", `${alert.id} -> ${alert.status}`);
  saveDb(db);
  res.json(alert);
});
app.post("/api/patients/:patientId/handover-note", requireAuth, requireRoles("doctor", "staff", "admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const patient = db.patients.find((p) => p.patientId === req.params.patientId);
  if (!patient) {
    res.status(404).json({ error: "Patient not found." });
    return;
  }
  const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
  if (!note) {
    res.status(400).json({ error: "Handover note cannot be empty." });
    return;
  }
  const entry = {
    date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    doctorName: user.name,
    department: user.department || "Clinical Handover",
    note
  };
  patient.previousConsultations.unshift(entry);
  patient.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  appendAudit(db, user.name, user.role, "Added Handover Note", `${patient.patientId}`);
  saveDb(db);
  res.status(201).json(patient);
});
app.post("/api/ai/symptoms", requireAuth, async (req, res) => {
  const user = req.user;
  const db = getDb();
  const symptoms = typeof req.body?.symptoms === "string" ? req.body.symptoms.trim() : "";
  const language = normalizeLang(req.body?.language);
  const duration = typeof req.body?.duration === "string" ? req.body.duration.trim() : "";
  const severity = typeof req.body?.severity === "string" ? req.body.severity.trim() : "";
  if (!symptoms) {
    res.status(400).json({ error: "Please describe your symptoms." });
    return;
  }
  try {
    const result = await runSymptomTriage({ symptoms, language, duration, severity });
    if (db.systemConfig.enableAutoAlertEscalation && (result.emergencyWarning || result.urgency === "critical" || result.urgency === "high")) {
      const patientId = user.patientId || db.patients[0]?.patientId;
      const patient = db.patients.find((p) => p.patientId === patientId);
      if (patient) {
        const assignedDoc = db.users.find((u) => u.id === patient.assignedDoctorId) || db.users.find((u) => u.role === "doctor");
        db.alerts.unshift({
          id: `alt-${crypto2.randomUUID().slice(0, 8)}`,
          patientId: patient.patientId,
          patientName: patient.name,
          symptoms,
          priority: result.urgency,
          status: "open",
          assignedDoctorId: assignedDoc?.id || "usr-doctor-1",
          assignedDoctorName: assignedDoc?.name || "On-Call Doctor",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        });
        result.alertCreated = true;
        appendAudit(db, user.name, user.role, "Auto-Escalated Symptom Alert", `${patient.patientId} (${result.urgency})`);
        saveDb(db);
      }
    }
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "AI symptom assistant error.";
    res.status(502).json({ error: msg });
  }
});
app.post("/api/ai/chat", requireAuth, async (req, res) => {
  const user = req.user;
  const db = getDb();
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const language = normalizeLang(req.body?.language);
  if (!message) {
    res.status(400).json({ error: "Message cannot be empty." });
    return;
  }
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patient = db.patients.find((p) => p.patientId === (user.patientId || allowedIds[0]));
  const reports = patient ? db.reports.filter((r) => r.patientId === patient.patientId) : [];
  const activeReportId = typeof req.body?.activeReportId === "string" ? req.body.activeReportId : "";
  const activeReport = activeReportId ? reports.find((r) => r.id === activeReportId) : reports[0];
  const history = db.chatHistory[user.id] || [];
  try {
    const result = await runPatientChat({
      message,
      language,
      patient,
      reports,
      activeReport,
      history: history.map((h) => ({ role: h.role, text: h.text }))
    });
    const userMsg = {
      id: `msg-${crypto2.randomUUID().slice(0, 8)}`,
      role: "user",
      text: message,
      language,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const botMsg = {
      id: `msg-${crypto2.randomUUID().slice(0, 8)}`,
      role: "assistant",
      text: result.reply,
      language,
      escalated: result.escalated,
      suggestedDepartment: result.suggestedDepartment,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.chatHistory[user.id] = [...history, userMsg, botMsg].slice(-40);
    if (result.escalated && patient && db.systemConfig.enableAutoAlertEscalation) {
      const assignedDoc = db.users.find((u) => u.id === patient.assignedDoctorId) || db.users.find((u) => u.role === "doctor");
      db.alerts.unshift({
        id: `alt-${crypto2.randomUUID().slice(0, 8)}`,
        patientId: patient.patientId,
        patientName: patient.name,
        symptoms: `[Chatbot Escalation] ${message}`,
        priority: "high",
        status: "open",
        assignedDoctorId: assignedDoc?.id || "usr-doctor-1",
        assignedDoctorName: assignedDoc?.name || "On-Call Doctor",
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
      appendAudit(db, user.name, user.role, "Chatbot Escalated Alert", patient.patientId);
    }
    saveDb(db);
    res.json({ userMsg, botMsg });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "AI assistant failed to respond.";
    res.status(502).json({ error: msg });
  }
});
app.post("/api/ai/tts", requireAuth, async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const language = normalizeLang(req.body?.language);
  if (!text) {
    res.status(400).json({ error: "Text is required for speech playback." });
    return;
  }
  try {
    const result = await synthesizeSpeechWithAi({ text, language });
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Speech synthesis failed.";
    res.status(502).json({ error: msg });
  }
});
app.post("/api/ai/handover", requireAuth, requireRoles("doctor", "staff", "admin"), async (req, res) => {
  const user = req.user;
  const db = getDb();
  const patientId = typeof req.body?.patientId === "string" ? req.body.patientId : "";
  const language = normalizeLang(req.body?.language);
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: "Patient not found." });
    return;
  }
  const reports = db.reports.filter((r) => r.patientId === patientId);
  const pendingTasks = db.careTasks.filter((t) => t.patientId === patientId && !t.completed).map((t) => t.title);
  try {
    const result = await generateDoctorHandover({ patient, reports, language, pendingTasks });
    appendAudit(db, user.name, user.role, "Generated AI Handover", patientId);
    saveDb(db);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate handover summary.";
    res.status(502).json({ error: msg });
  }
});
app.post("/api/ai/discharge-draft", requireAuth, requireRoles("doctor", "staff", "admin"), async (req, res) => {
  const user = req.user;
  const db = getDb();
  const patientId = typeof req.body?.patientId === "string" ? req.body.patientId : "";
  const language = normalizeLang(req.body?.language);
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: "Patient not found." });
    return;
  }
  const reports = db.reports.filter((r) => r.patientId === patientId);
  try {
    const generated = await generateDischargeDraft({ patient, reports, language });
    const draft = {
      id: `dis-${crypto2.randomUUID().slice(0, 8)}`,
      patientId: patient.patientId,
      patientName: patient.name,
      language,
      ...generated,
      approved: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.dischargeDrafts.unshift(draft);
    appendAudit(db, user.name, user.role, "Generated Discharge Draft", `${draft.id} (${patientId})`);
    saveDb(db);
    res.status(201).json(draft);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate discharge draft.";
    res.status(502).json({ error: msg });
  }
});
app.patch("/api/discharge/:id/approve", requireAuth, requireRoles("doctor"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const draft = db.dischargeDrafts.find((d) => d.id === req.params.id);
  if (!draft) {
    res.status(404).json({ error: "Discharge draft not found." });
    return;
  }
  if (typeof req.body?.patientInstructions === "string") draft.patientInstructions = req.body.patientInstructions;
  if (typeof req.body?.followUpInstructions === "string") draft.followUpInstructions = req.body.followUpInstructions;
  draft.approved = true;
  draft.approvedBy = user.name;
  draft.approvedAt = (/* @__PURE__ */ new Date()).toISOString();
  const patient = db.patients.find((p) => p.patientId === draft.patientId);
  if (patient) {
    patient.journeyStage = "follow_up";
    patient.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  }
  db.notifications.unshift({
    id: `ntf-${crypto2.randomUUID().slice(0, 8)}`,
    patientId: draft.patientId,
    roleTarget: ["patient", "caregiver"],
    title: "Discharge Summary Approved",
    message: `${user.name} finalized your discharge instructions for ${draft.patientId}.`,
    category: "discharge",
    read: false,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  appendAudit(db, user.name, user.role, "Approved Discharge Summary", `${draft.id} (${draft.patientId})`);
  saveDb(db);
  res.json(draft);
});
app.post("/api/ai/translate", requireAuth, async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const targetLanguage = normalizeLang(req.body?.targetLanguage);
  if (!text) {
    res.status(400).json({ error: "Text is required for translation." });
    return;
  }
  try {
    const translated = await translateTextWithAi({ text, targetLanguage });
    res.json({ translated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Translation failed.";
    res.status(502).json({ error: msg });
  }
});
app.post("/api/feedback", requireAuth, requireRoles("patient", "caregiver"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId = user.patientId || allowedIds[0] || "";
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: "Patient record not found." });
    return;
  }
  const clamp = (v) => Math.max(1, Math.min(5, Math.round(Number(v) || 5)));
  const entry = {
    id: `fb-${crypto2.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    patientName: patient.name,
    overallRating: clamp(req.body?.overallRating),
    doctorRating: clamp(req.body?.doctorRating),
    staffRating: clamp(req.body?.staffRating),
    waitingTimeRating: clamp(req.body?.waitingTimeRating),
    suggestions: typeof req.body?.suggestions === "string" ? req.body.suggestions.trim() : "",
    complaint: typeof req.body?.complaint === "string" ? req.body.complaint.trim() : "",
    status: "new",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.feedback.unshift(entry);
  appendAudit(db, user.name, user.role, "Submitted Feedback", `${entry.id} (${entry.overallRating}/5)`);
  saveDb(db);
  res.status(201).json(entry);
});
app.patch("/api/feedback/:id", requireAuth, requireRoles("admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const fb = db.feedback.find((f) => f.id === req.params.id);
  if (!fb) {
    res.status(404).json({ error: "Feedback entry not found." });
    return;
  }
  if (["new", "reviewed", "in_action", "resolved"].includes(req.body?.status)) {
    fb.status = req.body.status;
  }
  if (typeof req.body?.adminNote === "string") {
    fb.adminNote = req.body.adminNote.trim();
  }
  appendAudit(db, user.name, user.role, "Updated Feedback Status", `${fb.id} -> ${fb.status}`);
  saveDb(db);
  res.json(fb);
});
app.patch("/api/admin/users/:id", requireAuth, requireRoles("admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  if (req.body?.role && ALLOWED_ROLES.has(req.body.role)) {
    target.role = req.body.role;
  }
  if (typeof req.body?.active === "boolean" && target.id !== user.id) {
    target.active = req.body.active;
  }
  appendAudit(db, user.name, user.role, "Updated User Account", `${target.email} (active=${target.active}, role=${target.role})`);
  saveDb(db);
  res.json(sanitizeUser(target));
});
app.patch("/api/admin/config", requireAuth, requireRoles("admin"), (req, res) => {
  const user = req.user;
  const db = getDb();
  if (typeof req.body?.hospitalName === "string" && req.body.hospitalName.trim()) {
    db.systemConfig.hospitalName = req.body.hospitalName.trim();
  }
  if (typeof req.body?.emergencyHelpline === "string" && req.body.emergencyHelpline.trim()) {
    db.systemConfig.emergencyHelpline = req.body.emergencyHelpline.trim();
  }
  if (typeof req.body?.defaultWaitPerPatientMin === "number") {
    db.systemConfig.defaultWaitPerPatientMin = Math.max(5, Math.min(60, Math.round(req.body.defaultWaitPerPatientMin)));
  }
  if (typeof req.body?.enableAutoAlertEscalation === "boolean") {
    db.systemConfig.enableAutoAlertEscalation = req.body.enableAutoAlertEscalation;
  }
  appendAudit(db, user.name, user.role, "Updated System Configuration", db.systemConfig.hospitalName);
  saveDb(db);
  res.json(db.systemConfig);
});
app.patch("/api/notifications/:id/read", requireAuth, (req, res) => {
  const db = getDb();
  const n = db.notifications.find((item) => item.id === req.params.id);
  if (n) {
    n.read = true;
    saveDb(db);
  }
  res.json({ ok: true });
});
async function startServer() {
  const PORT = Number(process.env.PORT) || 3e3;
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    app.get("/@vite/client", (_req, res) => {
      res.type("application/javascript").send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) { return url; }
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay {}
`);
    });
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path2.resolve(process.cwd(), "dist");
    if (fs2.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path2.join(distPath, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CareFlow AI server running on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start CareFlow AI server:", err);
  process.exit(1);
});
