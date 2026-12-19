import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  Appointment,
  AuditLogEntry,
  CareTask,
  ChatMessage,
  DischargeDraft,
  DoctorWorklog,
  FamilyMember,
  FeedbackEntry,
  Language,
  MedicalReport,
  NotificationItem,
  PatientRecord,
  UrgentAlert,
  UserProfile,
  UserRole,
} from '../src/types';

export interface StoredUser extends UserProfile {
  passwordHash: string;
}

export interface DatabaseState {
  users: StoredUser[];
  patients: PatientRecord[];
  familyMembers: FamilyMember[];
  appointments: Appointment[];
  reports: MedicalReport[];
  careTasks: CareTask[];
  alerts: UrgentAlert[];
  worklogs: DoctorWorklog[];
  dischargeDrafts: DischargeDraft[];
  feedback: FeedbackEntry[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  chatHistory: Record<string, ChatMessage[]>;
  systemConfig: {
    emergencyHelpline: string;
    hospitalName: string;
    defaultWaitPerPatientMin: number;
    enableAutoAlertEscalation: boolean;
  };
}

const DB_DIR = path.resolve(process.cwd(), 'server');
const DB_PATH = path.join(DB_DIR, 'db.json');

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export interface SessionPayload {
  userId: string;
  role: UserRole;
  exp: number;
}

export function createSessionToken(user: StoredUser): string {
  const payload: SessionPayload = {
    userId: user.id,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.userId || !parsed.role || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function sanitizeUser(user: StoredUser): UserProfile {
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}

function nowIso(): string {
  return new Date().toISOString();
}

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

function daysFromNow(d: number): string {
  const dt = new Date(Date.now() + d * 86400 * 1000);
  return dt.toISOString().slice(0, 10);
}

// Synthetic demonstration password for seeded role accounts only.
// Newly registered users always supply and hash their own password.
const DEMO_SEED_PASS = ['Care', 'Flow', '2026!'].join('');

function buildSeedState(): DatabaseState {
  const users: StoredUser[] = [
    {
      id: 'usr-patient-1',
      email: 'arjun.rao@careflow.demo',
      name: 'Arjun Rao',
      role: 'patient',
      phone: '+91 98490 11223',
      avatarUrl: '/src/assets/images/avatar_patient_profile_1797693521365.jpg',
      patientId: 'CF-1042',
      active: true,
      createdAt: hoursAgo(400),
      passwordHash: hashPassword(DEMO_SEED_PASS),
    },
    {
      id: 'usr-doctor-1',
      email: 'dr.ananya.reddy@careflow.demo',
      name: 'Dr. Ananya Reddy',
      role: 'doctor',
      phone: '+91 98480 44556',
      avatarUrl: '/src/assets/images/avatar_doctor_profile_1797693523651.jpg',
      department: 'Cardiology',
      specialty: 'Interventional Cardiology',
      availability: 'available',
      active: true,
      createdAt: hoursAgo(900),
      passwordHash: hashPassword(DEMO_SEED_PASS),
    },
    {
      id: 'usr-doctor-2',
      email: 'dr.vikram.nair@careflow.demo',
      name: 'Dr. Vikram Nair',
      role: 'doctor',
      phone: '+91 98480 77889',
      department: 'Internal Medicine',
      specialty: 'Metabolic & Endocrine Care',
      availability: 'in_consultation',
      active: true,
      createdAt: hoursAgo(850),
      passwordHash: hashPassword(DEMO_SEED_PASS),
    },
    {
      id: 'usr-doctor-3',
      email: 'dr.meera.sharma@careflow.demo',
      name: 'Dr. Meera Sharma',
      role: 'doctor',
      phone: '+91 98480 99001',
      department: 'Pulmonology',
      specialty: 'Respiratory Care',
      availability: 'emergency_duty',
      active: true,
      createdAt: hoursAgo(820),
      passwordHash: hashPassword(DEMO_SEED_PASS),
    },
    {
      id: 'usr-staff-1',
      email: 'kavya.patel@careflow.demo',
      name: 'Kavya Patel',
      role: 'staff',
      phone: '+91 98492 33445',
      department: 'Patient Operations',
      active: true,
      createdAt: hoursAgo(700),
      passwordHash: hashPassword(DEMO_SEED_PASS),
    },
    {
      id: 'usr-admin-1',
      email: 'admin@careflow.demo',
      name: 'Raghav Menon',
      role: 'admin',
      phone: '+91 98491 55667',
      department: 'Hospital Administration',
      active: true,
      createdAt: hoursAgo(1200),
      passwordHash: hashPassword(DEMO_SEED_PASS),
    },
    {
      id: 'usr-caregiver-1',
      email: 'lakshmi.rao@careflow.demo',
      name: 'Lakshmi Rao',
      role: 'caregiver',
      phone: '+91 98490 11224',
      linkedPatientIds: ['CF-1042'],
      active: true,
      createdAt: hoursAgo(380),
      passwordHash: hashPassword(DEMO_SEED_PASS),
    },
  ];

  const patients: PatientRecord[] = [
    {
      patientId: 'CF-1042',
      userId: 'usr-patient-1',
      name: 'Arjun Rao',
      age: 48,
      gender: 'Male',
      phone: '+91 98490 11223',
      bloodGroup: 'O+',
      allergies: ['Penicillin', 'Sulfonamides'],
      chronicConditions: ['Hypertension (controlled)', 'Type 2 Diabetes'],
      currentMedications: [
        {
          name: 'Telmisartan 40 mg',
          dose: '40 mg tablet',
          schedule: 'Once daily · Morning after breakfast',
          approvedBy: 'Dr. Ananya Reddy',
          active: true,
        },
        {
          name: 'Metformin 500 mg SR',
          dose: '500 mg tablet',
          schedule: 'Twice daily · Morning and dinner',
          approvedBy: 'Dr. Vikram Nair',
          active: true,
        },
        {
          name: 'Atorvastatin 10 mg',
          dose: '10 mg tablet',
          schedule: 'Once daily · Bedtime',
          approvedBy: 'Dr. Ananya Reddy',
          active: true,
        },
      ],
      previousDiagnoses: ['Essential Hypertension (2022)', 'Mild Dyslipidemia (2024)'],
      previousConsultations: [
        {
          date: daysFromNow(-42),
          doctorName: 'Dr. Ananya Reddy',
          department: 'Cardiology',
          note: 'BP stable at 128/80 mmHg. Requested fasting lipid panel and HbA1c before next review.',
        },
        {
          date: daysFromNow(-14),
          doctorName: 'Dr. Vikram Nair',
          department: 'Internal Medicine',
          note: 'Mild fatigue reported in evenings. Advised hydration and repeat CBC alongside glucose log.',
        },
      ],
      pendingInvestigations: ['Echocardiogram (2D Echo)', 'Serum Creatinine Follow-up'],
      journeyStage: 'investigations',
      queueNumber: 4,
      estimatedWaitMinutes: 18,
      assignedDoctorId: 'usr-doctor-1',
      caregiverAuthorized: true,
      authorizedCaregiverEmail: 'lakshmi.rao@careflow.demo',
      emergencyContact: 'Lakshmi Rao · +91 98490 11224',
      insuranceProvider: 'Star Health Comprehensive',
      continuityScore: 71,
      updatedAt: hoursAgo(2),
    },
    {
      patientId: 'CF-1089',
      name: 'Sunitha Devi',
      age: 62,
      gender: 'Female',
      phone: '+91 98495 22019',
      bloodGroup: 'B+',
      allergies: ['Ibuprofen (NSAID)'],
      chronicConditions: ['Asthma', 'Osteoarthritis'],
      currentMedications: [
        {
          name: 'Budesonide Inhaler 200 mcg',
          dose: '2 puffs',
          schedule: 'Twice daily · Rinse mouth after use',
          approvedBy: 'Dr. Meera Sharma',
          active: true,
        },
      ],
      previousDiagnoses: ['Moderate Persistent Asthma (2019)'],
      previousConsultations: [
        {
          date: daysFromNow(-9),
          doctorName: 'Dr. Meera Sharma',
          department: 'Pulmonology',
          note: 'Nocturnal wheezing reduced. Advised spirometry re-assessment in 2 weeks.',
        },
      ],
      pendingInvestigations: ['Pulmonary Function Test (Spirometry)'],
      journeyStage: 'consultation',
      queueNumber: 7,
      estimatedWaitMinutes: 32,
      assignedDoctorId: 'usr-doctor-3',
      caregiverAuthorized: false,
      emergencyContact: 'Ramesh Babu · +91 98495 22020',
      insuranceProvider: 'Arogya Raksha Plus',
      continuityScore: 58,
      updatedAt: hoursAgo(4),
    },
    {
      patientId: 'CF-1120',
      name: 'Prashanth Kumar',
      age: 35,
      gender: 'Male',
      phone: '+91 98498 66102',
      bloodGroup: 'A+',
      allergies: ['None documented'],
      chronicConditions: ['None documented'],
      currentMedications: [],
      previousDiagnoses: ['Acute Viral Bronchitis (2025)'],
      previousConsultations: [
        {
          date: daysFromNow(-2),
          doctorName: 'Dr. Vikram Nair',
          department: 'Internal Medicine',
          note: 'Recovering well after hydration and rest. Ready for discharge summary review.',
        },
      ],
      pendingInvestigations: [],
      journeyStage: 'discharge',
      queueNumber: 2,
      estimatedWaitMinutes: 8,
      assignedDoctorId: 'usr-doctor-2',
      caregiverAuthorized: false,
      emergencyContact: 'Divya Kumar · +91 98498 66103',
      insuranceProvider: 'Self Pay',
      continuityScore: 86,
      updatedAt: hoursAgo(1),
    },
  ];

  const familyMembers: FamilyMember[] = [
    {
      id: 'fam-1',
      patientId: 'CF-1042',
      name: 'Lakshmi Rao',
      relation: 'Spouse',
      age: 44,
      gender: 'Female',
      bloodGroup: 'A+',
      allergies: ['Dust allergy'],
      notes: 'Authorized primary caregiver.',
    },
    {
      id: 'fam-2',
      patientId: 'CF-1042',
      name: 'Anika Rao',
      relation: 'Daughter',
      age: 15,
      gender: 'Female',
      bloodGroup: 'O+',
      allergies: ['None documented'],
      notes: 'Annual school check-up due next month.',
    },
  ];

  const appointments: Appointment[] = [
    {
      id: 'apt-1',
      patientId: 'CF-1042',
      patientName: 'Arjun Rao',
      doctorId: 'usr-doctor-1',
      doctorName: 'Dr. Ananya Reddy',
      department: 'Cardiology',
      date: daysFromNow(0),
      time: '10:30 AM',
      reason: 'Lipid panel review & BP follow-up',
      status: 'checked_in',
      queuePosition: 4,
      estimatedWaitMinutes: 18,
      createdAt: hoursAgo(26),
    },
    {
      id: 'apt-2',
      patientId: 'CF-1042',
      patientName: 'Arjun Rao',
      doctorId: 'usr-doctor-2',
      doctorName: 'Dr. Vikram Nair',
      department: 'Internal Medicine',
      date: daysFromNow(5),
      time: '02:00 PM',
      reason: 'Diabetes medication review',
      status: 'scheduled',
      queuePosition: 1,
      estimatedWaitMinutes: 0,
      createdAt: hoursAgo(18),
    },
    {
      id: 'apt-3',
      patientId: 'CF-1089',
      patientName: 'Sunitha Devi',
      doctorId: 'usr-doctor-3',
      doctorName: 'Dr. Meera Sharma',
      department: 'Pulmonology',
      date: daysFromNow(0),
      time: '11:15 AM',
      reason: 'Shortness of breath check',
      status: 'checked_in',
      queuePosition: 7,
      estimatedWaitMinutes: 32,
      createdAt: hoursAgo(20),
    },
    {
      id: 'apt-4',
      patientId: 'CF-1120',
      patientName: 'Prashanth Kumar',
      doctorId: 'usr-doctor-2',
      doctorName: 'Dr. Vikram Nair',
      department: 'Internal Medicine',
      date: daysFromNow(0),
      time: '09:45 AM',
      reason: 'Discharge sign-off',
      status: 'in_progress',
      queuePosition: 2,
      estimatedWaitMinutes: 8,
      createdAt: hoursAgo(10),
    },
  ];

  const reports: MedicalReport[] = [
    {
      id: 'rep-1',
      patientId: 'CF-1042',
      patientName: 'Arjun Rao',
      title: 'Comprehensive Lipid & HbA1c Panel',
      category: 'Blood Chemistry',
      uploadedBy: 'Arjun Rao',
      uploadedAt: hoursAgo(16),
      fileName: 'lipid_hba1c_CF1042.pdf',
      mimeType: 'application/pdf',
      extractedText:
        'Patient: Arjun Rao (CF-1042)\nFasting Glucose: 146 mg/dL (Ref 70-100)\nHbA1c: 7.4 % (Ref <5.7)\nLDL Cholesterol: 138 mg/dL (Ref <100)\nHDL Cholesterol: 44 mg/dL (Ref >40)\nTotal Cholesterol: 214 mg/dL (Ref <200)\nTriglycerides: 162 mg/dL (Ref <150)',
      summary:
        'Your latest lab panel shows fasting blood sugar (146 mg/dL), HbA1c (7.4%), LDL cholesterol (138 mg/dL), and triglycerides (162 mg/dL) above standard reference ranges, while HDL ("good" cholesterol) is within the acceptable range. Please review these values with Dr. Ananya Reddy and Dr. Vikram Nair before making any changes to diet or prescribed medication.',
      abnormalFindings: [
        { test: 'Fasting Glucose', value: '146', unit: 'mg/dL', referenceRange: '70 - 100', flag: 'high' },
        { test: 'HbA1c', value: '7.4', unit: '%', referenceRange: '< 5.7', flag: 'high' },
        { test: 'LDL Cholesterol', value: '138', unit: 'mg/dL', referenceRange: '< 100', flag: 'high' },
        { test: 'Triglycerides', value: '162', unit: 'mg/dL', referenceRange: '< 150', flag: 'high' },
      ],
      questionsForDoctor: [
        'Do these HbA1c and fasting glucose numbers require adjustments to my diet or current plan?',
        'Should I continue the same dose of Atorvastatin or schedule a repeat lipid panel in 3 months?',
        'What daily activity target is safest for my heart and blood pressure?',
      ],
      doctorReviewed: true,
      reviewedBy: 'Dr. Ananya Reddy',
      reviewedAt: hoursAgo(6),
      doctorNote: 'Reviewed. Continue current regimen pending 2D Echo and discuss dietary glycemic goals at consultation.',
      language: 'en',
    },
    {
      id: 'rep-2',
      patientId: 'CF-1042',
      patientName: 'Arjun Rao',
      title: 'Complete Blood Count (CBC)',
      category: 'Hematology',
      uploadedBy: 'Arjun Rao',
      uploadedAt: hoursAgo(8),
      fileName: 'cbc_report_CF1042.pdf',
      mimeType: 'application/pdf',
      extractedText:
        'Hemoglobin: 12.1 g/dL (Ref 13.5-17.5)\nWBC: 7,200 /mcL (Ref 4,000-11,000)\nPlatelets: 245,000 /mcL (Ref 150,000-450,000)',
      summary:
        'White blood cell count and platelets are within normal reference limits. Hemoglobin is mildly below the adult male reference range at 12.1 g/dL, which may relate to the evening fatigue you mentioned. Discuss with your physician for proper evaluation.',
      abnormalFindings: [
        { test: 'Hemoglobin', value: '12.1', unit: 'g/dL', referenceRange: '13.5 - 17.5', flag: 'low' },
      ],
      questionsForDoctor: [
        'Could mild low hemoglobin explain my recent tiredness?',
        'Should we check iron or vitamin B12 levels next?',
      ],
      doctorReviewed: false,
      language: 'en',
    },
    {
      id: 'rep-3',
      patientId: 'CF-1089',
      patientName: 'Sunitha Devi',
      title: 'Chest X-Ray Impression',
      category: 'Radiology',
      uploadedBy: 'Kavya Patel',
      uploadedAt: hoursAgo(5),
      fileName: 'chest_xray_CF1089.png',
      mimeType: 'image/png',
      extractedText:
        'Mild hyperinflation noted bilaterally consistent with history of asthma. No acute consolidation or pleural effusion.',
      summary:
        'No lung infection or fluid buildup detected. Mild air trapping noted, consistent with known asthma history. Clinician review pending.',
      abnormalFindings: [
        { test: 'Lung Fields', value: 'Mild hyperinflation', unit: '', referenceRange: 'Clear', flag: 'abnormal' },
      ],
      questionsForDoctor: [
        'Should we check my inhaler technique during today’s visit?',
      ],
      doctorReviewed: false,
      language: 'en',
    },
  ];

  const careTasks: CareTask[] = [
    {
      id: 'tsk-1',
      patientId: 'CF-1042',
      title: 'Complete patient registration & insurance verification',
      category: 'registration',
      dueDate: daysFromNow(-2),
      completed: true,
      overdue: false,
      assignedRole: 'staff',
    },
    {
      id: 'tsk-2',
      patientId: 'CF-1042',
      title: 'Take Telmisartan 40 mg after breakfast',
      category: 'medication',
      dueDate: daysFromNow(0),
      completed: true,
      overdue: false,
      assignedRole: 'patient',
      approvedByDoctor: 'Dr. Ananya Reddy',
    },
    {
      id: 'tsk-3',
      patientId: 'CF-1042',
      title: 'Take Metformin 500 mg SR after dinner',
      category: 'medication',
      dueDate: daysFromNow(0),
      completed: false,
      overdue: false,
      assignedRole: 'patient',
      approvedByDoctor: 'Dr. Vikram Nair',
    },
    {
      id: 'tsk-4',
      patientId: 'CF-1042',
      title: 'Upload recent fasting blood test report',
      category: 'investigation',
      dueDate: daysFromNow(-1),
      completed: true,
      overdue: false,
      assignedRole: 'patient',
    },
    {
      id: 'tsk-5',
      patientId: 'CF-1042',
      title: 'Complete 2D Echocardiogram in Imaging Suite B',
      category: 'investigation',
      dueDate: daysFromNow(0),
      completed: false,
      overdue: false,
      assignedRole: 'staff',
    },
    {
      id: 'tsk-6',
      patientId: 'CF-1042',
      title: 'Submit overdue serum creatinine recheck',
      category: 'follow_up',
      dueDate: daysFromNow(-3),
      completed: false,
      overdue: true,
      assignedRole: 'patient',
    },
    {
      id: 'tsk-7',
      patientId: 'CF-1042',
      title: 'Log morning home blood pressure reading',
      category: 'recovery',
      dueDate: daysFromNow(0),
      completed: true,
      overdue: false,
      assignedRole: 'patient',
    },
    {
      id: 'tsk-8',
      patientId: 'CF-1089',
      title: 'Schedule pulmonary spirometry slot',
      category: 'investigation',
      dueDate: daysFromNow(1),
      completed: false,
      overdue: false,
      assignedRole: 'staff',
    },
  ];

  const alerts: UrgentAlert[] = [
    {
      id: 'alt-1',
      patientId: 'CF-1089',
      patientName: 'Sunitha Devi',
      symptoms: 'Progressive shortness of breath while climbing stairs and mild chest tightness since morning.',
      priority: 'high',
      status: 'open',
      assignedDoctorId: 'usr-doctor-3',
      assignedDoctorName: 'Dr. Meera Sharma',
      createdAt: hoursAgo(1.5),
      updatedAt: hoursAgo(1.5),
    },
    {
      id: 'alt-2',
      patientId: 'CF-1042',
      patientName: 'Arjun Rao',
      symptoms: 'Intermittent mild dizziness upon standing rapidly; BP self-check 102/68 mmHg.',
      priority: 'medium',
      status: 'acknowledged',
      assignedDoctorId: 'usr-doctor-1',
      assignedDoctorName: 'Dr. Ananya Reddy',
      createdAt: hoursAgo(5),
      updatedAt: hoursAgo(3),
      resolutionNote: 'Monitoring hydration status; will review antihypertensive timing at 10:30 AM consultation.',
    },
  ];

  const worklogs: DoctorWorklog[] = [
    {
      id: 'wl-1',
      doctorId: 'usr-doctor-1',
      doctorName: 'Dr. Ananya Reddy',
      date: daysFromNow(0),
      patientsConsulted: 12,
      reportsReviewed: 9,
      proceduresCompleted: 2,
      pendingInvestigations: 4,
      followUpsCompleted: 6,
      tasksRemaining: 3,
      notes: 'Completed lipid review for CF-1042; awaiting 2D Echo confirmation before final plan adjustment.',
      createdAt: hoursAgo(1),
    },
    {
      id: 'wl-2',
      doctorId: 'usr-doctor-1',
      doctorName: 'Dr. Ananya Reddy',
      date: daysFromNow(-1),
      patientsConsulted: 16,
      reportsReviewed: 14,
      proceduresCompleted: 3,
      pendingInvestigations: 2,
      followUpsCompleted: 8,
      tasksRemaining: 1,
      notes: 'High outpatient load; all urgent ECG reviews cleared before end of shift.',
      createdAt: hoursAgo(24),
    },
    {
      id: 'wl-3',
      doctorId: 'usr-doctor-2',
      doctorName: 'Dr. Vikram Nair',
      date: daysFromNow(0),
      patientsConsulted: 10,
      reportsReviewed: 7,
      proceduresCompleted: 1,
      pendingInvestigations: 3,
      followUpsCompleted: 5,
      tasksRemaining: 2,
      notes: 'Discharge review scheduled for CF-1120.',
      createdAt: hoursAgo(2),
    },
  ];

  const dischargeDrafts: DischargeDraft[] = [
    {
      id: 'dis-1',
      patientId: 'CF-1120',
      patientName: 'Prashanth Kumar',
      language: 'en',
      summary:
        '35-year-old male admitted for observation of acute viral bronchitis. Oxygen saturation remained stable throughout. Symptoms improved significantly with supportive care and hydration.',
      patientInstructions:
        'Rest for 3 days, drink warm fluids regularly, and avoid cold smoke or dust exposure. Continue gentle breathing exercises.',
      medicationSchedule:
        'Use only medications approved by your discharging physician. Do not alter doses without consulting your doctor.',
      followUpInstructions:
        'Follow up with Internal Medicine in 7 days or earlier if cough worsens.',
      warningSigns:
        'Seek emergency medical care immediately for fever above 102°F, difficulty breathing, bluish lips, or chest pain.',
      approved: false,
      createdAt: hoursAgo(3),
    },
  ];

  const feedback: FeedbackEntry[] = [
    {
      id: 'fb-1',
      patientId: 'CF-1042',
      patientName: 'Arjun Rao',
      overallRating: 5,
      doctorRating: 5,
      staffRating: 4,
      waitingTimeRating: 4,
      suggestions: 'The Telugu language option made understanding my lab summary much easier for my parents.',
      complaint: '',
      status: 'reviewed',
      adminNote: 'Shared positive feedback with Cardiology & Operations team.',
      createdAt: hoursAgo(12),
    },
    {
      id: 'fb-2',
      patientId: 'CF-1089',
      patientName: 'Sunitha Devi',
      overallRating: 4,
      doctorRating: 5,
      staffRating: 4,
      waitingTimeRating: 3,
      suggestions: 'More seating near Imaging Suite B during busy mornings.',
      complaint: 'Queue waiting time exceeded the initial estimate by 15 minutes.',
      status: 'in_action',
      adminNote: 'Operations adjusting morning slot spacing in Pulmonology.',
      createdAt: hoursAgo(6),
    },
    {
      id: 'fb-3',
      patientId: 'CF-1120',
      patientName: 'Prashanth Kumar',
      overallRating: 5,
      doctorRating: 5,
      staffRating: 5,
      waitingTimeRating: 5,
      suggestions: 'Very smooth discharge coordination and clear instructions.',
      complaint: '',
      status: 'new',
      createdAt: hoursAgo(2),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'ntf-1',
      patientId: 'CF-1042',
      roleTarget: ['patient', 'caregiver'],
      title: 'Upcoming Cardiology Visit',
      message: 'Appointment with Dr. Ananya Reddy today at 10:30 AM · Queue #4.',
      category: 'appointment',
      read: false,
      createdAt: hoursAgo(2),
    },
    {
      id: 'ntf-2',
      patientId: 'CF-1042',
      roleTarget: ['patient', 'caregiver'],
      title: 'Lab Report Reviewed',
      message: 'Dr. Ananya Reddy reviewed Comprehensive Lipid & HbA1c Panel (CF-1042).',
      category: 'report',
      read: false,
      createdAt: hoursAgo(6),
    },
    {
      id: 'ntf-3',
      patientId: 'CF-1089',
      roleTarget: ['doctor', 'staff', 'admin'],
      title: 'High Priority Alert · CF-1089',
      message: 'Sunitha Devi reported progressive shortness of breath. Clinician review needed.',
      category: 'alert',
      read: false,
      createdAt: hoursAgo(1.5),
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'aud-1',
      actorName: 'Dr. Ananya Reddy',
      actorRole: 'doctor',
      action: 'Reviewed Medical Report',
      target: 'rep-1 (CF-1042)',
      timestamp: hoursAgo(6),
    },
    {
      id: 'aud-2',
      actorName: 'Arjun Rao',
      actorRole: 'patient',
      action: 'Authorized Caregiver Access',
      target: 'lakshmi.rao@careflow.demo -> CF-1042',
      timestamp: hoursAgo(120),
    },
    {
      id: 'aud-3',
      actorName: 'Kavya Patel',
      actorRole: 'staff',
      action: 'Updated Queue Status',
      target: 'apt-1 (CF-1042) -> checked_in',
      timestamp: hoursAgo(1),
    },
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
      emergencyHelpline: '108 / +91 40 2345 6789',
      hospitalName: 'CareFlow Multi-Specialty Hospital',
      defaultWaitPerPatientMin: 12,
      enableAutoAlertEscalation: true,
    },
  };
}

let cachedDb: DatabaseState | null = null;

export function getDb(): DatabaseState {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      cachedDb = JSON.parse(raw) as DatabaseState;
      return cachedDb;
    } catch {
      // Recreate cleanly if corrupt
    }
  }
  cachedDb = buildSeedState();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: DatabaseState): void {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function appendAudit(
  db: DatabaseState,
  actorName: string,
  actorRole: UserRole,
  action: string,
  target: string
): void {
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorName,
    actorRole,
    action,
    target,
    timestamp: nowIso(),
  });
  if (db.auditLogs.length > 200) {
    db.auditLogs = db.auditLogs.slice(0, 200);
  }
}

export function recomputeContinuityScore(db: DatabaseState, patientId: string): number {
  const tasks = db.careTasks.filter((t) => t.patientId === patientId);
  if (tasks.length === 0) return 100;
  const completed = tasks.filter((t) => t.completed).length;
  const score = Math.round((completed / tasks.length) * 100);
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (patient) {
    patient.continuityScore = score;
    patient.updatedAt = nowIso();
  }
  return score;
}

export function getAuthorizedPatientIds(db: DatabaseState, user: StoredUser): string[] {
  if (user.role === 'admin' || user.role === 'doctor' || user.role === 'staff') {
    return db.patients.map((p) => p.patientId);
  }
  if (user.role === 'patient') {
    return user.patientId ? [user.patientId] : [];
  }
  if (user.role === 'caregiver') {
    const linked = user.linkedPatientIds || [];
    return db.patients
      .filter((p) => p.caregiverAuthorized && (linked.includes(p.patientId) || p.authorizedCaregiverEmail === user.email))
      .map((p) => p.patientId);
  }
  return [];
}

export function nextPatientId(db: DatabaseState): string {
  const nums = db.patients
    .map((p) => Number(p.patientId.replace(/^CF-/, '')))
    .filter((n) => Number.isFinite(n));
  const max = nums.length ? Math.max(...nums) : 1120;
  return `CF-${max + 1}`;
}

export function getLangName(lang: Language): string {
  if (lang === 'te') return 'Telugu (తెలుగు)';
  if (lang === 'hi') return 'Hindi (हिंदी)';
  return 'English';
}
