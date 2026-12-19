import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import {
  appendAudit,
  createSessionToken,
  getAuthorizedPatientIds,
  getDb,
  hashPassword,
  nextPatientId,
  recomputeContinuityScore,
  sanitizeUser,
  saveDb,
  verifyPassword,
  verifySessionToken,
  type StoredUser,
} from './server/store';
import {
  generateDischargeDraft,
  generateDoctorHandover,
  runPatientChat,
  runSymptomTriage,
  scanMedicalReport,
  synthesizeSpeechWithAi,
  translateTextWithAi,
} from './server/ai';
import type {
  AlertPriority,
  AlertStatus,
  AppointmentStatus,
  DoctorAvailabilityStatus,
  FeedbackStatus,
  JourneyStage,
  Language,
  UserRole,
} from './src/types';

interface AuthedRequest extends Request {
  user?: StoredUser;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));

// Security headers suitable for AI Studio iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

const ALLOWED_ROLES = new Set<UserRole>(['patient', 'doctor', 'staff', 'admin', 'caregiver']);
const ALLOWED_LANGS = new Set<Language>(['en', 'te', 'hi']);
const ALLOWED_AVAILABILITY = new Set<DoctorAvailabilityStatus>([
  'available',
  'in_consultation',
  'on_leave',
  'unavailable',
  'emergency_duty',
]);
const ALLOWED_STAGES = new Set<JourneyStage>([
  'registration',
  'consultation',
  'investigations',
  'treatment',
  'discharge',
  'follow_up',
]);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
]);

function normalizeLang(val: unknown): Language {
  return typeof val === 'string' && ALLOWED_LANGS.has(val as Language) ? (val as Language) : 'en';
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = auth.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === payload.userId && u.active);
  if (!user) {
    res.status(401).json({ error: 'User account not found or disabled.' });
    return;
  }
  req.user = user;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Access denied for your role.' });
      return;
    }
    next();
  };
}

// Public endpoint: demo account directory (emails & roles only, no passwords exposed)
app.get('/api/public/info', (_req, res) => {
  const db = getDb();
  const doctors = db.users
    .filter((u) => u.role === 'doctor' && u.active)
    .map((u) => ({
      id: u.id,
      name: u.name,
      department: u.department,
      specialty: u.specialty,
      availability: u.availability || 'available',
    }));
  res.json({
    hospitalName: db.systemConfig.hospitalName,
    emergencyHelpline: db.systemConfig.emergencyHelpline,
    doctors,
    demoAccounts: [
      { role: 'patient', email: 'arjun.rao@careflow.demo', name: 'Arjun Rao (CF-1042)' },
      { role: 'doctor', email: 'dr.ananya.reddy@careflow.demo', name: 'Dr. Ananya Reddy' },
      { role: 'staff', email: 'kavya.patel@careflow.demo', name: 'Kavya Patel' },
      { role: 'admin', email: 'admin@careflow.demo', name: 'Raghav Menon' },
      { role: 'caregiver', email: 'lakshmi.rao@careflow.demo', name: 'Lakshmi Rao' },
    ],
  });
});

// Authentication routes
app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const token = createSessionToken(user);
  appendAudit(db, user.name, user.role, 'Signed In', user.email);
  saveDb(db);
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/demo-login', (req, res) => {
  const role = typeof req.body?.role === 'string' ? req.body.role : '';
  const db = getDb();
  const user = db.users.find((u) => u.role === role && u.active);
  if (!user) {
    res.status(404).json({ error: 'Demo account not available.' });
    return;
  }
  const token = createSessionToken(user);
  appendAudit(db, user.name, user.role, 'Demo Role Sign-In', user.email);
  saveDb(db);
  res.json({ token, user: sanitizeUser(user) });
});

app.post('/api/auth/register', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const age = Math.max(1, Math.min(120, Number(req.body?.age) || 30));
  const gender = typeof req.body?.gender === 'string' ? req.body.gender.trim() : 'Other';
  const bloodGroup = typeof req.body?.bloodGroup === 'string' ? req.body.bloodGroup.trim() : 'O+';

  if (!name || !email || password.length < 6) {
    res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required.' });
    return;
  }
  const db = getDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const patientId = nextPatientId(db);
  const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const firstDoctor = db.users.find((u) => u.role === 'doctor' && u.active);

  const newUser: StoredUser = {
    id: userId,
    email,
    name,
    role: 'patient',
    phone: phone || 'Not provided',
    patientId,
    active: true,
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(password),
  };

  db.users.push(newUser);
  db.patients.push({
    patientId,
    userId,
    name,
    age,
    gender,
    phone: phone || 'Not provided',
    bloodGroup,
    allergies: ['None documented'],
    chronicConditions: [],
    currentMedications: [],
    previousDiagnoses: [],
    previousConsultations: [],
    pendingInvestigations: [],
    journeyStage: 'registration',
    queueNumber: db.patients.length + 1,
    estimatedWaitMinutes: 15,
    assignedDoctorId: firstDoctor?.id || 'usr-doctor-1',
    caregiverAuthorized: false,
    emergencyContact: phone || 'Pending update',
    insuranceProvider: 'Pending update',
    continuityScore: 100,
    updatedAt: new Date().toISOString(),
  });

  db.careTasks.push({
    id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
    patientId,
    title: 'Complete initial profile and allergy verification',
    category: 'registration',
    dueDate: new Date().toISOString().slice(0, 10),
    completed: false,
    overdue: false,
    assignedRole: 'patient',
  });
  recomputeContinuityScore(db, patientId);

  appendAudit(db, name, 'patient', 'Self-Registered Patient', `${patientId} (${email})`);
  saveDb(db);

  const token = createSessionToken(newUser);
  res.status(201).json({ token, user: sanitizeUser(newUser) });
});

// Bootstrap endpoint — strictly RBAC scoped on the server
app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const allowedIds = new Set(getAuthorizedPatientIds(db, user));

  const patients = db.patients.filter((p) => allowedIds.has(p.patientId));
  const familyMembers = db.familyMembers.filter((f) => allowedIds.has(f.patientId));
  const doctors = db.users.filter((u) => u.role === 'doctor').map(sanitizeUser);
  const appointments = db.appointments.filter((a) => allowedIds.has(a.patientId));
  const reports = db.reports.filter((r) => allowedIds.has(r.patientId));
  const careTasks = db.careTasks.filter((t) => allowedIds.has(t.patientId));
  const alerts =
    user.role === 'doctor' || user.role === 'staff' || user.role === 'admin'
      ? db.alerts
      : db.alerts.filter((a) => allowedIds.has(a.patientId));
  const worklogs =
    user.role === 'admin' || user.role === 'staff'
      ? db.worklogs
      : user.role === 'doctor'
        ? db.worklogs.filter((w) => w.doctorId === user.id || true)
        : [];
  const dischargeDrafts = db.dischargeDrafts.filter((d) => allowedIds.has(d.patientId));
  const feedback =
    user.role === 'admin'
      ? db.feedback
      : db.feedback.filter((f) => allowedIds.has(f.patientId));
  const notifications = db.notifications.filter((n) => {
    if (n.roleTarget && !n.roleTarget.includes(user.role)) return false;
    if (n.patientId && !allowedIds.has(n.patientId) && user.role !== 'admin' && user.role !== 'doctor' && user.role !== 'staff') {
      return false;
    }
    return true;
  });
  const auditLogs = user.role === 'admin' ? db.auditLogs : [];
  const allUsers = user.role === 'admin' ? db.users.map(sanitizeUser) : [];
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
    systemConfig: db.systemConfig,
  });
});

// Family member management (patient or staff/admin)
app.post('/api/family', requireAuth, requireRoles('patient', 'staff', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId =
    user.role === 'patient'
      ? user.patientId || ''
      : typeof req.body?.patientId === 'string'
        ? req.body.patientId
        : allowedIds[0] || '';

  if (!allowedIds.includes(patientId)) {
    res.status(403).json({ error: 'Not authorized for this patient profile.' });
    return;
  }

  const existingFamily = db.familyMembers.filter((f) => f.patientId === patientId);
  if (existingFamily.length >= 4) {
    res.status(400).json({ error: 'Maximum of 4 family profiles reached for this patient account.' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const relation = typeof req.body?.relation === 'string' ? req.body.relation.trim() : '';
  if (!name || !relation) {
    res.status(400).json({ error: 'Name and relation are required.' });
    return;
  }

  const entry = {
    id: `fam-${crypto.randomUUID().slice(0, 8)}`,
    patientId,
    name,
    relation,
    age: Math.max(0, Math.min(120, Number(req.body?.age) || 25)),
    gender: typeof req.body?.gender === 'string' ? req.body.gender : 'Other',
    bloodGroup: typeof req.body?.bloodGroup === 'string' ? req.body.bloodGroup : 'O+',
    allergies:
      typeof req.body?.allergies === 'string' && req.body.allergies.trim()
        ? req.body.allergies.split(',').map((s: string) => s.trim()).filter(Boolean)
        : ['None documented'],
    notes: typeof req.body?.notes === 'string' ? req.body.notes.trim() : '',
  };

  db.familyMembers.push(entry);
  appendAudit(db, user.name, user.role, 'Added Family Member', `${entry.name} -> ${patientId}`);
  saveDb(db);
  res.status(201).json(entry);
});

// Staff / Admin: Register new patient
app.post('/api/patients', requireAuth, requireRoles('staff', 'admin', 'doctor'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  if (!name) {
    res.status(400).json({ error: 'Patient name is required.' });
    return;
  }
  const patientId = nextPatientId(db);
  const firstDoctor = db.users.find((u) => u.role === 'doctor' && u.active);
  const record = {
    patientId,
    name,
    age: Math.max(0, Math.min(120, Number(req.body?.age) || 35)),
    gender: typeof req.body?.gender === 'string' ? req.body.gender : 'Other',
    phone: phone || 'Not provided',
    bloodGroup: typeof req.body?.bloodGroup === 'string' ? req.body.bloodGroup : 'O+',
    allergies:
      typeof req.body?.allergies === 'string' && req.body.allergies.trim()
        ? req.body.allergies.split(',').map((s: string) => s.trim()).filter(Boolean)
        : ['None documented'],
    chronicConditions: [],
    currentMedications: [],
    previousDiagnoses: [],
    previousConsultations: [],
    pendingInvestigations: [],
    journeyStage: 'registration' as JourneyStage,
    queueNumber: db.patients.length + 1,
    estimatedWaitMinutes: 15,
    assignedDoctorId:
      typeof req.body?.assignedDoctorId === 'string'
        ? req.body.assignedDoctorId
        : firstDoctor?.id || 'usr-doctor-1',
    caregiverAuthorized: false,
    emergencyContact: phone || 'Pending',
    insuranceProvider: typeof req.body?.insuranceProvider === 'string' ? req.body.insuranceProvider : 'Self Pay',
    continuityScore: 100,
    updatedAt: new Date().toISOString(),
  };
  db.patients.push(record);
  appendAudit(db, user.name, user.role, 'Registered New Patient', `${patientId} - ${name}`);
  saveDb(db);
  res.status(201).json(record);
});

// Caregiver authorization toggle (patient or admin)
app.patch('/api/patients/:patientId/caregiver', requireAuth, requireRoles('patient', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const { patientId } = req.params;
  if (user.role === 'patient' && user.patientId !== patientId) {
    res.status(403).json({ error: 'You may only manage caregiver access for your own record.' });
    return;
  }
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  patient.caregiverAuthorized = Boolean(req.body?.authorized);
  if (typeof req.body?.email === 'string' && req.body.email.trim()) {
    patient.authorizedCaregiverEmail = req.body.email.trim().toLowerCase();
  }
  patient.updatedAt = new Date().toISOString();
  appendAudit(
    db,
    user.name,
    user.role,
    patient.caregiverAuthorized ? 'Enabled Caregiver Access' : 'Revoked Caregiver Access',
    `${patientId} (${patient.authorizedCaregiverEmail || 'unlinked'})`
  );
  saveDb(db);
  res.json(patient);
});

// Update patient journey stage & queue (staff / doctor / admin)
app.patch('/api/patients/:patientId/journey', requireAuth, requireRoles('staff', 'doctor', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const patient = db.patients.find((p) => p.patientId === req.params.patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const stage = req.body?.journeyStage as JourneyStage;
  if (stage && !ALLOWED_STAGES.has(stage)) {
    res.status(400).json({ error: 'Invalid journey stage.' });
    return;
  }
  if (stage) patient.journeyStage = stage;
  if (typeof req.body?.queueNumber === 'number') patient.queueNumber = Math.max(0, Math.round(req.body.queueNumber));
  if (typeof req.body?.estimatedWaitMinutes === 'number') {
    patient.estimatedWaitMinutes = Math.max(0, Math.round(req.body.estimatedWaitMinutes));
  }
  patient.updatedAt = new Date().toISOString();
  appendAudit(db, user.name, user.role, 'Updated Journey Stage', `${patient.patientId} -> ${patient.journeyStage}`);
  saveDb(db);
  res.json(patient);
});

// Appointments
app.post('/api/appointments', requireAuth, requireRoles('patient', 'staff', 'admin', 'doctor'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId =
    user.role === 'patient'
      ? user.patientId || ''
      : typeof req.body?.patientId === 'string'
        ? req.body.patientId
        : '';

  if (!allowedIds.includes(patientId)) {
    res.status(403).json({ error: 'Not authorized to book for this patient.' });
    return;
  }
  const patient = db.patients.find((p) => p.patientId === patientId);
  const doctor = db.users.find((u) => u.id === req.body?.doctorId && u.role === 'doctor');
  if (!patient || !doctor) {
    res.status(400).json({ error: 'Valid patient and doctor are required.' });
    return;
  }
  const activeQueue = db.appointments.filter((a) => a.doctorId === doctor.id && a.status !== 'completed' && a.status !== 'cancelled').length;
  const appointment = {
    id: `apt-${crypto.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    patientName: patient.name,
    doctorId: doctor.id,
    doctorName: doctor.name,
    department: doctor.department || 'General',
    date: typeof req.body?.date === 'string' ? req.body.date : new Date().toISOString().slice(0, 10),
    time: typeof req.body?.time === 'string' ? req.body.time : '11:00 AM',
    reason: typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'General consultation',
    status: 'scheduled' as AppointmentStatus,
    queuePosition: activeQueue + 1,
    estimatedWaitMinutes: (activeQueue + 1) * db.systemConfig.defaultWaitPerPatientMin,
    createdAt: new Date().toISOString(),
  };
  db.appointments.unshift(appointment);
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    roleTarget: ['patient', 'doctor', 'staff', 'caregiver'],
    title: 'Appointment Scheduled',
    message: `${patient.name} booked with ${doctor.name} on ${appointment.date} at ${appointment.time}.`,
    category: 'appointment',
    read: false,
    createdAt: new Date().toISOString(),
  });
  appendAudit(db, user.name, user.role, 'Booked Appointment', `${appointment.id} (${patientId} -> ${doctor.name})`);
  saveDb(db);
  res.status(201).json(appointment);
});

app.patch('/api/appointments/:id', requireAuth, requireRoles('staff', 'doctor', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const apt = db.appointments.find((a) => a.id === req.params.id);
  if (!apt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  const allowedStatuses = new Set<AppointmentStatus>([
    'scheduled',
    'checked_in',
    'in_progress',
    'completed',
    'missed',
    'cancelled',
  ]);
  if (req.body?.status && allowedStatuses.has(req.body.status)) {
    apt.status = req.body.status;
  }
  if (typeof req.body?.queuePosition === 'number') apt.queuePosition = Math.max(0, Math.round(req.body.queuePosition));
  if (typeof req.body?.estimatedWaitMinutes === 'number') {
    apt.estimatedWaitMinutes = Math.max(0, Math.round(req.body.estimatedWaitMinutes));
  }
  appendAudit(db, user.name, user.role, 'Updated Appointment', `${apt.id} -> ${apt.status}`);
  saveDb(db);
  res.json(apt);
});

// Doctor availability tracking
app.patch('/api/doctors/:id/availability', requireAuth, requireRoles('doctor', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  if (user.role === 'doctor' && user.id !== req.params.id) {
    res.status(403).json({ error: 'Doctors may only update their own availability status.' });
    return;
  }
  const availability = req.body?.availability as DoctorAvailabilityStatus;
  if (!ALLOWED_AVAILABILITY.has(availability)) {
    res.status(400).json({ error: 'Invalid availability status.' });
    return;
  }
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id && u.role === 'doctor');
  if (!target) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  target.availability = availability;
  appendAudit(db, user.name, user.role, 'Updated Availability', `${target.name} -> ${availability}`);
  saveDb(db);
  res.json(sanitizeUser(target));
});

// Doctor daily worklog
app.post('/api/worklogs', requireAuth, requireRoles('doctor'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const entry = {
    id: `wl-${crypto.randomUUID().slice(0, 8)}`,
    doctorId: user.id,
    doctorName: user.name,
    date: typeof req.body?.date === 'string' ? req.body.date : new Date().toISOString().slice(0, 10),
    patientsConsulted: Math.max(0, Number(req.body?.patientsConsulted) || 0),
    reportsReviewed: Math.max(0, Number(req.body?.reportsReviewed) || 0),
    proceduresCompleted: Math.max(0, Number(req.body?.proceduresCompleted) || 0),
    pendingInvestigations: Math.max(0, Number(req.body?.pendingInvestigations) || 0),
    followUpsCompleted: Math.max(0, Number(req.body?.followUpsCompleted) || 0),
    tasksRemaining: Math.max(0, Number(req.body?.tasksRemaining) || 0),
    notes: typeof req.body?.notes === 'string' ? req.body.notes.trim() : '',
    createdAt: new Date().toISOString(),
  };
  db.worklogs.unshift(entry);
  appendAudit(db, user.name, user.role, 'Logged Daily Worklog', `${entry.date} (${entry.patientsConsulted} consulted)`);
  saveDb(db);
  res.status(201).json(entry);
});

// Medical report upload + AI OCR scan
app.post('/api/reports/scan', requireAuth, requireRoles('patient', 'doctor', 'staff', 'admin'), async (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId =
    user.role === 'patient'
      ? user.patientId || ''
      : typeof req.body?.patientId === 'string'
        ? req.body.patientId
        : '';

  if (!allowedIds.includes(patientId)) {
    res.status(403).json({ error: 'Not authorized to upload reports for this patient.' });
    return;
  }
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }

  const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : 'Medical Report';
  const category = typeof req.body?.category === 'string' && req.body.category.trim() ? req.body.category.trim() : 'Laboratory';
  const fileName = typeof req.body?.fileName === 'string' && req.body.fileName.trim() ? path.basename(req.body.fileName) : 'report.txt';
  const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
  const ext = path.extname(fileName).toLowerCase();
  const mimeType =
    rawMime === 'image/jpg'
      ? 'image/jpeg'
      : ALLOWED_MIME_TYPES.has(rawMime)
        ? rawMime
        : ext === '.pdf'
          ? 'application/pdf'
          : ext === '.jpg' || ext === '.jpeg'
            ? 'image/jpeg'
            : ext === '.png'
              ? 'image/png'
              : ext === '.webp'
                ? 'image/webp'
                : ext === '.txt'
                  ? 'text/plain'
                  : rawMime || 'text/plain';
  const language = normalizeLang(req.body?.language);
  const base64Data = typeof req.body?.base64Data === 'string' && req.body.base64Data.trim() ? req.body.base64Data.trim() : undefined;
  const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : undefined;
  const addToChat = req.body?.addToChat === true;

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    res.status(400).json({ error: 'Unsupported file format. Upload PDF, JPG, PNG, WEBP, or TXT.' });
    return;
  }
  if (!base64Data && !rawText?.trim()) {
    res.status(400).json({ error: 'Please attach a report image/PDF or paste report text.' });
    return;
  }

  try {
    const scanResult = await scanMedicalReport({
      title,
      category,
      language,
      mimeType,
      base64Data,
      rawText,
    });

    const report = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      patientId: patient.patientId,
      patientName: patient.name,
      title,
      category,
      uploadedBy: user.name,
      uploadedAt: new Date().toISOString(),
      fileName,
      mimeType,
      fileDataUrl: base64Data && base64Data.length < 3_500_000 ? `data:${mimeType};base64,${base64Data}` : undefined,
      extractedText: scanResult.extractedText,
      summary: scanResult.summary,
      abnormalFindings: scanResult.abnormalFindings,
      questionsForDoctor: scanResult.questionsForDoctor,
      nextSteps: scanResult.nextSteps,
      availabilityStatus: 'available' as const,
      doctorReviewed: false,
      language,
    };

    db.reports.unshift(report);
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      patientId: patient.patientId,
      roleTarget: ['doctor', 'staff'],
      title: 'New Report Uploaded',
      message: `${patient.name} (${patient.patientId}) uploaded "${title}" awaiting clinician review.`,
      category: 'report',
      read: false,
      createdAt: new Date().toISOString(),
    });

    let userMsg: { id: string; role: 'user'; text: string; language: Language; createdAt: string } | undefined;
    let botMsg: { id: string; role: 'assistant'; text: string; language: Language; escalated: boolean; suggestedDepartment: string; createdAt: string } | undefined;

    if (addToChat) {
      const abnormalLines = scanResult.abnormalFindings
        .filter((f) => f.flag !== 'normal')
        .map((f) => `- ${f.test}: ${f.value} ${f.unit} (${f.flag.toUpperCase()}, normal range: ${f.referenceRange})`);
      const resultLines =
        abnormalLines.length > 0
          ? abnormalLines
          : scanResult.abnormalFindings.slice(0, 6).map((f) => `- ${f.test}: ${f.value} ${f.unit} (${f.flag})`);
      const stepsLines = (scanResult.nextSteps || []).map((s, idx) => `${idx + 1}. ${s}`);
      const resultsHeading =
        language === 'te' ? 'ప్రధాన ఫలితాలు:' : language === 'hi' ? 'मुख्य परिणाम:' : 'Key Results:';
      const nextHeading =
        language === 'te' ? 'తర్వాత ఏమి చేయాలి:' : language === 'hi' ? 'आगे क्या करें:' : 'What to do next:';
      const uploadedPrefix =
        language === 'te' ? 'నివేదిక అప్‌లోడ్ చేశారు' : language === 'hi' ? 'रिपोर्ट अपलोड की गई' : 'Uploaded report';

      const replyParts = [
        scanResult.summary,
        ...(resultLines.length > 0 ? ['', resultsHeading, ...resultLines] : []),
        ...(stepsLines.length > 0 ? ['', nextHeading, ...stepsLines] : []),
      ];

      const now = new Date().toISOString();
      userMsg = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        role: 'user',
        text: rawText?.trim() ? `${uploadedPrefix}: ${fileName}\n${rawText.trim()}` : `${uploadedPrefix}: ${fileName}`,
        language,
        createdAt: now,
      };
      botMsg = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        role: 'assistant',
        text: replyParts.join('\n'),
        language,
        escalated: false,
        suggestedDepartment: category,
        createdAt: now,
      };
      const existing = db.chatHistory[user.id] || [];
      db.chatHistory[user.id] = [...existing, userMsg, botMsg].slice(-40);
    }

    appendAudit(db, user.name, user.role, 'Scanned & Uploaded Report', `${report.id} (${patientId})`);
    saveDb(db);
    res.status(201).json(addToChat ? { ...report, userMsg, botMsg } : report);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to scan medical report.';
    res.status(502).json({ error: msg });
  }
});

// Doctor review & confirmation of report
app.patch('/api/reports/:id/review', requireAuth, requireRoles('doctor', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const report = db.reports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  report.doctorReviewed = true;
  report.reviewedBy = user.name;
  report.reviewedAt = new Date().toISOString();
  report.doctorNote = typeof req.body?.doctorNote === 'string' ? req.body.doctorNote.trim() : 'Reviewed and confirmed by clinician.';
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    patientId: report.patientId,
    roleTarget: ['patient', 'caregiver'],
    title: 'Report Reviewed',
    message: `${user.name} reviewed "${report.title}".`,
    category: 'report',
    read: false,
    createdAt: new Date().toISOString(),
  });
  appendAudit(db, user.name, user.role, 'Reviewed Medical Report', `${report.id} (${report.patientId})`);
  saveDb(db);
  res.json(report);
});

// Staff/Doctor/Admin: update report availability status for test coordination
app.patch('/api/reports/:id/availability', requireAuth, requireRoles('staff', 'doctor', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const report = db.reports.find((r) => r.id === req.params.id);
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  const status = req.body?.availabilityStatus;
  if (!['awaiting_lab', 'processing', 'available'].includes(status)) {
    res.status(400).json({ error: 'Invalid report availability status.' });
    return;
  }
  report.availabilityStatus = status;
  appendAudit(db, user.name, user.role, 'Updated Report Availability', `${report.id} -> ${status}`);
  saveDb(db);
  res.json(report);
});

// Care task toggle
app.patch('/api/tasks/:id', requireAuth, requireRoles('patient', 'doctor', 'staff', 'admin', 'caregiver'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const task = db.careTasks.find((t) => t.id === req.params.id);
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  const allowedIds = getAuthorizedPatientIds(db, user);
  if (!allowedIds.includes(task.patientId)) {
    res.status(403).json({ error: 'Not authorized to update this care task.' });
    return;
  }
  task.completed = Boolean(req.body?.completed);
  if (task.completed) task.overdue = false;
  const continuityScore = recomputeContinuityScore(db, task.patientId);
  appendAudit(db, user.name, user.role, 'Updated Care Task', `${task.id} -> completed=${task.completed}`);
  saveDb(db);
  res.json({ task, continuityScore });
});

// Urgent alerts
app.get('/api/alerts', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const alerts =
    user.role === 'admin' || user.role === 'staff'
      ? db.alerts
      : db.alerts.filter((a) => allowedIds.includes(a.patientId));
  res.json(alerts);
});

app.post('/api/alerts', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId =
    user.role === 'patient'
      ? user.patientId || ''
      : typeof req.body?.patientId === 'string'
        ? req.body.patientId
        : allowedIds[0] || '';
  if (!allowedIds.includes(patientId)) {
    res.status(403).json({ error: 'Not authorized for this patient.' });
    return;
  }
  const patient = db.patients.find((p) => p.patientId === patientId);
  const symptoms = typeof req.body?.symptoms === 'string' ? req.body.symptoms.trim() : '';
  if (!patient || !symptoms) {
    res.status(400).json({ error: 'Symptoms description is required.' });
    return;
  }
  const priorityVal = req.body?.priority as AlertPriority;
  const priority: AlertPriority = ['low', 'medium', 'high', 'critical'].includes(priorityVal) ? priorityVal : 'high';
  const assignedDoc = db.users.find((u) => u.id === patient.assignedDoctorId) || db.users.find((u) => u.role === 'doctor');

  const alert = {
    id: `alt-${crypto.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    patientName: patient.name,
    symptoms,
    priority,
    status: 'open' as AlertStatus,
    assignedDoctorId: assignedDoc?.id || 'usr-doctor-1',
    assignedDoctorName: assignedDoc?.name || 'On-Call Doctor',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.alerts.unshift(alert);
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    roleTarget: ['doctor', 'staff', 'admin'],
    title: `${priority.toUpperCase()} Alert · ${patient.patientId}`,
    message: `${patient.name}: ${symptoms.slice(0, 100)}`,
    category: 'alert',
    read: false,
    createdAt: new Date().toISOString(),
  });
  appendAudit(db, user.name, user.role, 'Created Urgent Alert', `${alert.id} (${priority})`);
  saveDb(db);
  res.status(201).json(alert);
});

app.patch('/api/alerts/:id', requireAuth, requireRoles('doctor', 'staff', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const alert = db.alerts.find((a) => a.id === req.params.id);
  if (!alert) {
    res.status(404).json({ error: 'Alert not found.' });
    return;
  }
  const nextStatus = req.body?.status as AlertStatus;
  if (['open', 'acknowledged', 'in_review', 'resolved'].includes(nextStatus)) {
    alert.status = nextStatus;
  }
  if (typeof req.body?.resolutionNote === 'string' && req.body.resolutionNote.trim()) {
    alert.resolutionNote = req.body.resolutionNote.trim();
  } else if (typeof req.body?.resolutionNote === 'string' && req.body.preserveIfEmpty !== true) {
    alert.resolutionNote = req.body.resolutionNote.trim();
  }
  alert.updatedAt = new Date().toISOString();
  appendAudit(db, user.name, user.role, 'Updated Urgent Alert', `${alert.id} -> ${alert.status}`);
  saveDb(db);
  res.json(alert);
});

// Doctor / Staff / Admin: save clinical handover note on patient record
app.post('/api/patients/:patientId/handover-note', requireAuth, requireRoles('doctor', 'staff', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const patient = db.patients.find((p) => p.patientId === req.params.patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (!note) {
    res.status(400).json({ error: 'Handover note cannot be empty.' });
    return;
  }
  const entry = {
    date: new Date().toISOString().slice(0, 10),
    doctorName: user.name,
    department: user.department || 'Clinical Handover',
    note,
  };
  patient.previousConsultations.unshift(entry);
  patient.updatedAt = new Date().toISOString();
  appendAudit(db, user.name, user.role, 'Added Handover Note', `${patient.patientId}`);
  saveDb(db);
  res.status(201).json(patient);
});

// AI Symptom & Voice Triage
app.post('/api/ai/symptoms', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const symptoms = typeof req.body?.symptoms === 'string' ? req.body.symptoms.trim() : '';
  const language = normalizeLang(req.body?.language);
  const duration = typeof req.body?.duration === 'string' ? req.body.duration.trim() : '';
  const severity = typeof req.body?.severity === 'string' ? req.body.severity.trim() : '';
  if (!symptoms) {
    res.status(400).json({ error: 'Please describe your symptoms.' });
    return;
  }
  try {
    const result = await runSymptomTriage({ symptoms, language, duration, severity });
    if (
      db.systemConfig.enableAutoAlertEscalation &&
      (result.emergencyWarning || result.urgency === 'critical' || result.urgency === 'high')
    ) {
      const patientId = user.patientId || db.patients[0]?.patientId;
      const patient = db.patients.find((p) => p.patientId === patientId);
      if (patient) {
        const assignedDoc =
          db.users.find((u) => u.id === patient.assignedDoctorId) ||
          db.users.find((u) => u.role === 'doctor');
        db.alerts.unshift({
          id: `alt-${crypto.randomUUID().slice(0, 8)}`,
          patientId: patient.patientId,
          patientName: patient.name,
          symptoms,
          priority: result.urgency,
          status: 'open',
          assignedDoctorId: assignedDoc?.id || 'usr-doctor-1',
          assignedDoctorName: assignedDoc?.name || 'On-Call Doctor',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        result.alertCreated = true;
        appendAudit(db, user.name, user.role, 'Auto-Escalated Symptom Alert', `${patient.patientId} (${result.urgency})`);
        saveDb(db);
      }
    }
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI symptom assistant error.';
    res.status(502).json({ error: msg });
  }
});

// AI Patient Chatbot
app.post('/api/ai/chat', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const language = normalizeLang(req.body?.language);
  if (!message) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patient = db.patients.find((p) => p.patientId === (user.patientId || allowedIds[0]));
  const reports = patient ? db.reports.filter((r) => r.patientId === patient.patientId) : [];
  const activeReportId = typeof req.body?.activeReportId === 'string' ? req.body.activeReportId : '';
  const activeReport = activeReportId ? reports.find((r) => r.id === activeReportId) : reports[0];
  const history = db.chatHistory[user.id] || [];

  try {
    const result = await runPatientChat({
      message,
      language,
      patient,
      reports,
      activeReport,
      history: history.map((h) => ({ role: h.role, text: h.text })),
    });

    const userMsg = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      role: 'user' as const,
      text: message,
      language,
      createdAt: new Date().toISOString(),
    };
    const botMsg = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      role: 'assistant' as const,
      text: result.reply,
      language,
      escalated: result.escalated,
      suggestedDepartment: result.suggestedDepartment,
      createdAt: new Date().toISOString(),
    };

    db.chatHistory[user.id] = [...history, userMsg, botMsg].slice(-40);

    if (result.escalated && patient && db.systemConfig.enableAutoAlertEscalation) {
      const assignedDoc =
        db.users.find((u) => u.id === patient.assignedDoctorId) ||
        db.users.find((u) => u.role === 'doctor');
      db.alerts.unshift({
        id: `alt-${crypto.randomUUID().slice(0, 8)}`,
        patientId: patient.patientId,
        patientName: patient.name,
        symptoms: `[Chatbot Escalation] ${message}`,
        priority: 'high',
        status: 'open',
        assignedDoctorId: assignedDoc?.id || 'usr-doctor-1',
        assignedDoctorName: assignedDoc?.name || 'On-Call Doctor',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      appendAudit(db, user.name, user.role, 'Chatbot Escalated Alert', patient.patientId);
    }

    saveDb(db);
    res.json({ userMsg, botMsg });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI assistant failed to respond.';
    res.status(502).json({ error: msg });
  }
});

// Server-side multilingual Text-to-Speech (English, Telugu, Hindi)
app.post('/api/ai/tts', requireAuth, async (req: AuthedRequest, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const language = normalizeLang(req.body?.language);
  if (!text) {
    res.status(400).json({ error: 'Text is required for speech playback.' });
    return;
  }
  try {
    const result = await synthesizeSpeechWithAi({ text, language });
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Speech synthesis failed.';
    res.status(502).json({ error: msg });
  }
});

// AI Doctor Handover Summary
app.post('/api/ai/handover', requireAuth, requireRoles('doctor', 'staff', 'admin'), async (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const patientId = typeof req.body?.patientId === 'string' ? req.body.patientId : '';
  const language = normalizeLang(req.body?.language);
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const reports = db.reports.filter((r) => r.patientId === patientId);
  const pendingTasks = db.careTasks.filter((t) => t.patientId === patientId && !t.completed).map((t) => t.title);
  try {
    const result = await generateDoctorHandover({ patient, reports, language, pendingTasks });
    appendAudit(db, user.name, user.role, 'Generated AI Handover', patientId);
    saveDb(db);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to generate handover summary.';
    res.status(502).json({ error: msg });
  }
});

// AI Discharge Assistant draft generation
app.post('/api/ai/discharge-draft', requireAuth, requireRoles('doctor', 'staff', 'admin'), async (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const patientId = typeof req.body?.patientId === 'string' ? req.body.patientId : '';
  const language = normalizeLang(req.body?.language);
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const reports = db.reports.filter((r) => r.patientId === patientId);
  try {
    const generated = await generateDischargeDraft({ patient, reports, language });
    const draft = {
      id: `dis-${crypto.randomUUID().slice(0, 8)}`,
      patientId: patient.patientId,
      patientName: patient.name,
      language,
      ...generated,
      approved: false,
      createdAt: new Date().toISOString(),
    };
    db.dischargeDrafts.unshift(draft);
    appendAudit(db, user.name, user.role, 'Generated Discharge Draft', `${draft.id} (${patientId})`);
    saveDb(db);
    res.status(201).json(draft);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to generate discharge draft.';
    res.status(502).json({ error: msg });
  }
});

// Mandatory doctor approval for discharge summary
app.patch('/api/discharge/:id/approve', requireAuth, requireRoles('doctor'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const draft = db.dischargeDrafts.find((d) => d.id === req.params.id);
  if (!draft) {
    res.status(404).json({ error: 'Discharge draft not found.' });
    return;
  }
  if (typeof req.body?.patientInstructions === 'string') draft.patientInstructions = req.body.patientInstructions;
  if (typeof req.body?.followUpInstructions === 'string') draft.followUpInstructions = req.body.followUpInstructions;
  draft.approved = true;
  draft.approvedBy = user.name;
  draft.approvedAt = new Date().toISOString();

  const patient = db.patients.find((p) => p.patientId === draft.patientId);
  if (patient) {
    patient.journeyStage = 'follow_up';
    patient.updatedAt = new Date().toISOString();
  }
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    patientId: draft.patientId,
    roleTarget: ['patient', 'caregiver'],
    title: 'Discharge Summary Approved',
    message: `${user.name} finalized your discharge instructions for ${draft.patientId}.`,
    category: 'discharge',
    read: false,
    createdAt: new Date().toISOString(),
  });
  appendAudit(db, user.name, user.role, 'Approved Discharge Summary', `${draft.id} (${draft.patientId})`);
  saveDb(db);
  res.json(draft);
});

// Dynamic translation endpoint with explicit error propagation
app.post('/api/ai/translate', requireAuth, async (req: AuthedRequest, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const targetLanguage = normalizeLang(req.body?.targetLanguage);
  if (!text) {
    res.status(400).json({ error: 'Text is required for translation.' });
    return;
  }
  try {
    const translated = await translateTextWithAi({ text, targetLanguage });
    res.json({ translated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Translation failed.';
    res.status(502).json({ error: msg });
  }
});

// Feedback endpoints
app.post('/api/feedback', requireAuth, requireRoles('patient', 'caregiver'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const allowedIds = getAuthorizedPatientIds(db, user);
  const patientId = user.patientId || allowedIds[0] || '';
  const patient = db.patients.find((p) => p.patientId === patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient record not found.' });
    return;
  }
  const clamp = (v: unknown) => Math.max(1, Math.min(5, Math.round(Number(v) || 5)));
  const entry = {
    id: `fb-${crypto.randomUUID().slice(0, 8)}`,
    patientId: patient.patientId,
    patientName: patient.name,
    overallRating: clamp(req.body?.overallRating),
    doctorRating: clamp(req.body?.doctorRating),
    staffRating: clamp(req.body?.staffRating),
    waitingTimeRating: clamp(req.body?.waitingTimeRating),
    suggestions: typeof req.body?.suggestions === 'string' ? req.body.suggestions.trim() : '',
    complaint: typeof req.body?.complaint === 'string' ? req.body.complaint.trim() : '',
    status: 'new' as FeedbackStatus,
    createdAt: new Date().toISOString(),
  };
  db.feedback.unshift(entry);
  appendAudit(db, user.name, user.role, 'Submitted Feedback', `${entry.id} (${entry.overallRating}/5)`);
  saveDb(db);
  res.status(201).json(entry);
});

app.patch('/api/feedback/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const fb = db.feedback.find((f) => f.id === req.params.id);
  if (!fb) {
    res.status(404).json({ error: 'Feedback entry not found.' });
    return;
  }
  if (['new', 'reviewed', 'in_action', 'resolved'].includes(req.body?.status)) {
    fb.status = req.body.status as FeedbackStatus;
  }
  if (typeof req.body?.adminNote === 'string') {
    fb.adminNote = req.body.adminNote.trim();
  }
  appendAudit(db, user.name, user.role, 'Updated Feedback Status', `${fb.id} -> ${fb.status}`);
  saveDb(db);
  res.json(fb);
});

// Admin user management & system config
app.patch('/api/admin/users/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (req.body?.role && ALLOWED_ROLES.has(req.body.role as UserRole)) {
    target.role = req.body.role as UserRole;
  }
  if (typeof req.body?.active === 'boolean' && target.id !== user.id) {
    target.active = req.body.active;
  }
  appendAudit(db, user.name, user.role, 'Updated User Account', `${target.email} (active=${target.active}, role=${target.role})`);
  saveDb(db);
  res.json(sanitizeUser(target));
});

app.patch('/api/admin/config', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const db = getDb();
  if (typeof req.body?.hospitalName === 'string' && req.body.hospitalName.trim()) {
    db.systemConfig.hospitalName = req.body.hospitalName.trim();
  }
  if (typeof req.body?.emergencyHelpline === 'string' && req.body.emergencyHelpline.trim()) {
    db.systemConfig.emergencyHelpline = req.body.emergencyHelpline.trim();
  }
  if (typeof req.body?.defaultWaitPerPatientMin === 'number') {
    db.systemConfig.defaultWaitPerPatientMin = Math.max(5, Math.min(60, Math.round(req.body.defaultWaitPerPatientMin)));
  }
  if (typeof req.body?.enableAutoAlertEscalation === 'boolean') {
    db.systemConfig.enableAutoAlertEscalation = req.body.enableAutoAlertEscalation;
  }
  appendAudit(db, user.name, user.role, 'Updated System Configuration', db.systemConfig.hospitalName);
  saveDb(db);
  res.json(db.systemConfig);
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const n = db.notifications.find((item) => item.id === req.params.id);
  if (n) {
    n.read = true;
    saveDb(db);
  }
  res.json({ ok: true });
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    // Prevent Vite's dev client from attempting a failing HMR WebSocket connection in preview proxies.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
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
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareFlow AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CareFlow AI server:', err);
  process.exit(1);
});
