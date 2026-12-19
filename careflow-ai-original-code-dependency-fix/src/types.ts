export type Language = 'en' | 'te' | 'hi';

export type UserRole = 'patient' | 'doctor' | 'staff' | 'admin' | 'caregiver';

export type DoctorAvailabilityStatus =
  | 'available'
  | 'in_consultation'
  | 'on_leave'
  | 'unavailable'
  | 'emergency_duty';

export type JourneyStage =
  | 'registration'
  | 'consultation'
  | 'investigations'
  | 'treatment'
  | 'discharge'
  | 'follow_up';

export type AlertPriority = 'low' | 'medium' | 'high' | 'critical';
export type AlertStatus = 'open' | 'acknowledged' | 'in_review' | 'resolved';

export type AppointmentStatus = 'scheduled' | 'checked_in' | 'in_progress' | 'completed' | 'missed' | 'cancelled';

export type FeedbackStatus = 'new' | 'reviewed' | 'in_action' | 'resolved';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone: string;
  avatarUrl?: string;
  patientId?: string;
  department?: string;
  specialty?: string;
  availability?: DoctorAvailabilityStatus;
  linkedPatientIds?: string[];
  active: boolean;
  createdAt: string;
}

export interface FamilyMember {
  id: string;
  patientId: string;
  name: string;
  relation: string;
  age: number;
  gender: string;
  bloodGroup: string;
  allergies: string[];
  notes: string;
}

export interface PatientRecord {
  patientId: string;
  userId?: string;
  name: string;
  age: number;
  gender: string;
  phone: string;
  bloodGroup: string;
  allergies: string[];
  chronicConditions: string[];
  currentMedications: {
    name: string;
    dose: string;
    schedule: string;
    approvedBy: string;
    active: boolean;
  }[];
  previousDiagnoses: string[];
  previousConsultations: {
    date: string;
    doctorName: string;
    department: string;
    note: string;
  }[];
  pendingInvestigations: string[];
  journeyStage: JourneyStage;
  queueNumber: number;
  estimatedWaitMinutes: number;
  assignedDoctorId: string;
  caregiverAuthorized: boolean;
  authorizedCaregiverEmail?: string;
  emergencyContact: string;
  insuranceProvider: string;
  continuityScore: number; // Care-process completion % (NOT medical health)
  updatedAt: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  department: string;
  date: string;
  time: string;
  reason: string;
  status: AppointmentStatus;
  queuePosition: number;
  estimatedWaitMinutes: number;
  createdAt: string;
}

export interface LabFinding {
  test: string;
  value: string;
  unit: string;
  referenceRange: string;
  flag: 'normal' | 'high' | 'low' | 'abnormal';
}

export interface MedicalReport {
  id: string;
  patientId: string;
  patientName: string;
  title: string;
  category: string;
  uploadedBy: string;
  uploadedAt: string;
  fileName: string;
  mimeType: string;
  fileDataUrl?: string;
  extractedText: string;
  summary: string;
  abnormalFindings: LabFinding[];
  questionsForDoctor: string[];
  nextSteps?: string[];
  availabilityStatus?: 'awaiting_lab' | 'processing' | 'available';
  doctorReviewed: boolean;
  reviewedBy?: string;
  reviewedAt?: string;
  doctorNote?: string;
  language: Language;
}

export interface CareTask {
  id: string;
  patientId: string;
  title: string;
  category: 'medication' | 'follow_up' | 'investigation' | 'registration' | 'discharge' | 'recovery';
  dueDate: string;
  completed: boolean;
  overdue: boolean;
  assignedRole: UserRole;
  approvedByDoctor?: string;
}

export interface UrgentAlert {
  id: string;
  patientId: string;
  patientName: string;
  symptoms: string;
  priority: AlertPriority;
  status: AlertStatus;
  assignedDoctorId: string;
  assignedDoctorName: string;
  createdAt: string;
  updatedAt: string;
  resolutionNote?: string;
}

export interface DoctorWorklog {
  id: string;
  doctorId: string;
  doctorName: string;
  date: string;
  patientsConsulted: number;
  reportsReviewed: number;
  proceduresCompleted: number;
  pendingInvestigations: number;
  followUpsCompleted: number;
  tasksRemaining: number;
  notes: string;
  createdAt: string;
}

export interface DischargeDraft {
  id: string;
  patientId: string;
  patientName: string;
  language: Language;
  summary: string;
  patientInstructions: string;
  medicationSchedule: string;
  followUpInstructions: string;
  warningSigns: string;
  approved: boolean;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
}

export interface FeedbackEntry {
  id: string;
  patientId: string;
  patientName: string;
  overallRating: number;
  doctorRating: number;
  staffRating: number;
  waitingTimeRating: number;
  suggestions: string;
  complaint: string;
  status: FeedbackStatus;
  adminNote?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId?: string;
  patientId?: string;
  roleTarget?: UserRole[];
  title: string;
  message: string;
  category: 'reminder' | 'alert' | 'appointment' | 'report' | 'discharge' | 'system';
  read: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: Language;
  escalated?: boolean;
  suggestedDepartment?: string;
  createdAt: string;
}

export interface SymptomCheckResult {
  urgency: AlertPriority;
  suggestedDepartment: string;
  followUpQuestions: string[];
  guidance: string;
  emergencyWarning: boolean;
  emergencyInstructions?: string;
  alertCreated?: boolean;
}

export interface BootstrapPayload {
  user: UserProfile;
  patients: PatientRecord[];
  familyMembers: FamilyMember[];
  doctors: UserProfile[];
  appointments: Appointment[];
  reports: MedicalReport[];
  careTasks: CareTask[];
  alerts: UrgentAlert[];
  worklogs: DoctorWorklog[];
  dischargeDrafts: DischargeDraft[];
  feedback: FeedbackEntry[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  chatHistory: ChatMessage[];
  allUsers: UserProfile[];
  systemConfig: {
    emergencyHelpline: string;
    hospitalName: string;
    defaultWaitPerPatientMin: number;
    enableAutoAlertEscalation: boolean;
  };
}
