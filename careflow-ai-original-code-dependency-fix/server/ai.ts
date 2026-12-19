import { GoogleGenAI } from '@google/genai';
import type { LabFinding, Language, PatientRecord, MedicalReport, SymptomCheckResult } from '../src/types';
import { getLangName } from './store';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Audio TTS requires v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/[*_`#>~]+/g, '')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 1800);
}

export async function synthesizeSpeechWithAi(params: {
  text: string;
  language: Language;
}): Promise<{ audioBase64: string; mimeType: string }> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.');
  }
  const spokenText = cleanTextForSpeech(params.text);
  if (!spokenText) {
    throw new Error('No text provided for speech synthesis.');
  }
  const bcp47 =
    params.language === 'te' ? 'te-IN' : params.language === 'hi' ? 'hi-IN' : 'en-IN';
  const langLabel = getLangName(params.language);

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: spokenText,
        annotations: [
          {
            type: 'speech_metadata',
            style: `Warm, calm, caring nurse speaking clearly and slowly in natural everyday ${langLabel} so a patient and family can easily understand.`,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: bcp47,
          voice: 'Kore',
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Speech synthesis returned no audio data.');
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

function parseJsonSafe<T>(raw: string | undefined, fallbackLabel: string): T {
  const trimmed = (raw || '').trim();
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error(`Could not parse structured AI response for ${fallbackLabel}.`);
  }
}

export async function runPatientChat(params: {
  message: string;
  language: Language;
  patient?: PatientRecord;
  reports: MedicalReport[];
  activeReport?: MedicalReport;
  history: { role: 'user' | 'assistant'; text: string }[];
}): Promise<{ reply: string; escalated: boolean; suggestedDepartment: string }> {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.language);

  const focusedReportText = params.activeReport
    ? `ACTIVE SELECTED REPORT (Focus here when answering report questions):
Title: ${params.activeReport.title} (${params.activeReport.category})
Uploaded: ${params.activeReport.uploadedAt.slice(0, 10)}
Doctor Reviewed: ${params.activeReport.doctorReviewed ? `Yes (by ${params.activeReport.reviewedBy})` : 'Pending clinician review'}
Doctor Note: ${params.activeReport.doctorNote || 'None yet'}
Extracted OCR Text:
${params.activeReport.extractedText.slice(0, 4000)}
Abnormal Findings:
${params.activeReport.abnormalFindings.map((f) => `- ${f.test}: ${f.value} ${f.unit} (Ref ${f.referenceRange}, Flag: ${f.flag})`).join('\n') || 'None flagged'}
Summary: ${params.activeReport.summary}`
    : '';

  const reportContext = params.reports
    .slice(0, 4)
    .map(
      (r) =>
        `- ${r.title} (${r.uploadedAt.slice(0, 10)}, Doctor Reviewed: ${r.doctorReviewed ? 'Yes' : 'No'}): ${r.summary} Abnormal flags: ${
          r.abnormalFindings.map((f) => `${f.test}: ${f.value} ${f.unit} (${f.flag})`).join(', ') || 'None'
        }`
    )
    .join('\n');

  const medContext = params.patient?.currentMedications
    .filter((m) => m.active)
    .map((m) => `${m.name} (${m.dose}, ${m.schedule}, approved by ${m.approvedBy})`)
    .join('; ');

  const systemInstruction = `You are the CareFlow AI Report & Care Assistant — talk like a kind, patient, everyday human helper speaking to a family member.
LANGUAGE RULE (CRITICAL): Write EVERY word of your reply strictly in natural, everyday ${langLabel} (${params.language === 'te' ? 'తెలుగు script only' : params.language === 'hi' ? 'देवनागरी Hindi script only' : 'simple everyday English'}). Never mix languages except keeping "CareFlow AI", personal names, Patient IDs, and numeric lab values/units intact.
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
Name: ${params.patient?.name || 'Patient'} (${params.patient?.patientId || 'N/A'})
Journey Stage: ${params.patient?.journeyStage || 'N/A'}
Allergies: ${params.patient?.allergies?.join(', ') || 'None listed'}
Verified Medications: ${medContext || 'None listed'}
${focusedReportText ? `\n${focusedReportText}\n` : ''}
All Recent Reports:
${reportContext || 'No reports uploaded yet.'}

Return valid JSON matching the requested schema.`;

  const historyText = params.history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: `${historyText ? `Previous conversation:\n${historyText}\n\n` : ''}User message: ${params.message}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          escalated: { type: 'boolean' },
          suggestedDepartment: { type: 'string' },
        },
        required: ['reply', 'escalated', 'suggestedDepartment'],
      },
    },
  });

  return parseJsonSafe<{ reply: string; escalated: boolean; suggestedDepartment: string }>(
    interaction.output_text,
    'chatbot'
  );
}

export async function runSymptomTriage(params: {
  symptoms: string;
  language: Language;
  duration?: string;
  severity?: string;
}): Promise<SymptomCheckResult> {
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
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: `Symptoms: ${params.symptoms}\nDuration: ${params.duration || 'Not specified'}\nReported severity: ${params.severity || 'Not specified'}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          urgency: { type: 'string', enum: ['low', 'medium', 'high', 'critical'] },
          suggestedDepartment: { type: 'string' },
          followUpQuestions: { type: 'array', items: { type: 'string' } },
          guidance: { type: 'string' },
          emergencyWarning: { type: 'boolean' },
          emergencyInstructions: { type: 'string' },
        },
        required: ['urgency', 'suggestedDepartment', 'followUpQuestions', 'guidance', 'emergencyWarning'],
      },
    },
  });

  return parseJsonSafe<SymptomCheckResult>(interaction.output_text, 'symptom triage');
}

export async function scanMedicalReport(params: {
  title: string;
  category: string;
  language: Language;
  mimeType: string;
  base64Data?: string;
  rawText?: string;
}): Promise<{
  extractedText: string;
  summary: string;
  abnormalFindings: LabFinding[];
  questionsForDoctor: string[];
  nextSteps: string[];
}> {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.language);

  const systemInstruction = `You are the CareFlow AI Report Scanner and Guidance Assistant. Speak like a kind, clear, everyday human helper.
LANGUAGE RULE (CRITICAL): Write "summary", "questionsForDoctor", and "nextSteps" strictly in simple, everyday ${langLabel}. Keep "CareFlow AI", numeric lab values, units, and standard reference ranges exact.
SIMPLE HUMAN TONE RULES:
- Explain what the report shows in short, calm, plain words that anyone can understand right away.
- Do NOT use markdown bold stars (**), headings (###), or heavy medical jargon without immediately explaining it in plain words.
SAFETY RULES:
- Never diagnose diseases, prescribe medication, change doses, or tell a patient to stop treatment.
- Extract visible report text accurately in "extractedText".
- List all key test values found in the document in "abnormalFindings" (test name, value, unit, reference range, and flag: "normal", "high", "low", or "abnormal").
- Give 3-4 practical, easy-to-follow steps in "nextSteps" (e.g., share with your doctor, ask if follow-up tests are needed, continue only doctor-approved medicines, seek urgent care for severe/worsening symptoms).
- Gently remind the user that final decisions should be confirmed with their treating doctor.`;

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
  > = [];

  let decodedPlainText = '';
  if (params.base64Data) {
    if (params.mimeType === 'application/pdf') {
      inputBlocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: params.base64Data,
      });
    } else if (params.mimeType.startsWith('image/')) {
      inputBlocks.push({
        type: 'image',
        mime_type: params.mimeType,
        data: params.base64Data,
      });
    } else if (params.mimeType === 'text/plain') {
      decodedPlainText = Buffer.from(params.base64Data, 'base64').toString('utf8').slice(0, 12000);
    }
  }

  const combinedText = [params.rawText?.trim(), decodedPlainText.trim()].filter(Boolean).join('\n\n');

  inputBlocks.push({
    type: 'text',
    text: `Report Title: ${params.title}\nCategory: ${params.category}\n${
      combinedText
        ? `Report Text / Patient Question:\n${combinedText}`
        : 'Please read every visible test, value, unit, reference range, and note from the attached medical image or PDF.'
    }`,
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: inputBlocks,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          extractedText: { type: 'string' },
          summary: { type: 'string' },
          abnormalFindings: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                test: { type: 'string' },
                value: { type: 'string' },
                unit: { type: 'string' },
                referenceRange: { type: 'string' },
                flag: { type: 'string', enum: ['normal', 'high', 'low', 'abnormal'] },
              },
              required: ['test', 'value', 'unit', 'referenceRange', 'flag'],
            },
          },
          questionsForDoctor: { type: 'array', items: { type: 'string' } },
          nextSteps: { type: 'array', items: { type: 'string' } },
        },
        required: ['extractedText', 'summary', 'abnormalFindings', 'questionsForDoctor', 'nextSteps'],
      },
    },
  });

  return parseJsonSafe(interaction.output_text, 'report scan');
}

export async function generateDoctorHandover(params: {
  patient: PatientRecord;
  reports: MedicalReport[];
  language: Language;
  pendingTasks: string[];
}): Promise<{ handoverSummary: string; keyRisks: string[]; suggestedFocus: string[] }> {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.language);

  const systemInstruction = `You are the CareFlow AI Clinical Handover Coordinator assisting licensed physicians.
LANGUAGE RULE: Write strictly in ${langLabel}. Keep Patient ID (${params.patient.patientId}), medication names, and numeric lab values exact.
Be concise, scannable, and strictly factual based on the provided record. Never invent clinical findings or prescribe new medicines.`;

  const reportSummaryText = params.reports
    .map(
      (r) =>
        `${r.title} (${r.uploadedAt.slice(0, 10)}, reviewed=${r.doctorReviewed}): ${r.abnormalFindings
          .map((f) => `${f.test}=${f.value} ${f.unit} [${f.flag}]`)
          .join(', ') || 'No abnormal flags'}. Note: ${r.doctorNote || 'None'}`
    )
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: `Patient: ${params.patient.name} (${params.patient.patientId}), ${params.patient.age}y ${params.patient.gender}, Blood Group ${params.patient.bloodGroup}
Allergies: ${params.patient.allergies.join(', ')}
Chronic Conditions: ${params.patient.chronicConditions.join(', ')}
Previous Diagnoses: ${params.patient.previousDiagnoses.join(', ')}
Verified Medications: ${params.patient.currentMedications.map((m) => `${m.name} (${m.schedule})`).join('; ') || 'None'}
Pending Investigations: ${params.patient.pendingInvestigations.join(', ') || 'None'}
Journey Stage: ${params.patient.journeyStage}
Pending Care Tasks: ${params.pendingTasks.join('; ') || 'None'}
Recent Reports:\n${reportSummaryText || 'None'}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          handoverSummary: { type: 'string' },
          keyRisks: { type: 'array', items: { type: 'string' } },
          suggestedFocus: { type: 'array', items: { type: 'string' } },
        },
        required: ['handoverSummary', 'keyRisks', 'suggestedFocus'],
      },
    },
  });

  return parseJsonSafe(interaction.output_text, 'doctor handover');
}

export async function generateDischargeDraft(params: {
  patient: PatientRecord;
  reports: MedicalReport[];
  language: Language;
}): Promise<{
  summary: string;
  patientInstructions: string;
  medicationSchedule: string;
  followUpInstructions: string;
  warningSigns: string;
}> {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.language);

  const systemInstruction = `You are the CareFlow AI Discharge Assistant preparing a DRAFT discharge summary for MANDATORY physician approval.
LANGUAGE RULE: Write every output field strictly in ${langLabel}. Keep Patient ID (${params.patient.patientId}) and verified medication names exact.
SAFETY RULES: Only summarize verified medications already listed in the patient's record. Never add new prescriptions or change doses.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: `Patient: ${params.patient.name} (${params.patient.patientId}), ${params.patient.age}y ${params.patient.gender}
Diagnoses: ${params.patient.previousDiagnoses.join(', ') || 'See clinician notes'}
Allergies: ${params.patient.allergies.join(', ')}
Verified Medications: ${params.patient.currentMedications.map((m) => `${m.name} - ${m.dose} - ${m.schedule} (Approved by ${m.approvedBy})`).join('\n') || 'None listed'}
Recent Consultations: ${params.patient.previousConsultations.map((c) => `${c.date}: ${c.note}`).join('\n') || 'None'}
Recent Reports: ${params.reports.map((r) => `${r.title}: ${r.summary}`).join('\n') || 'None'}
Pending Investigations: ${params.patient.pendingInvestigations.join(', ') || 'None'}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          patientInstructions: { type: 'string' },
          medicationSchedule: { type: 'string' },
          followUpInstructions: { type: 'string' },
          warningSigns: { type: 'string' },
        },
        required: [
          'summary',
          'patientInstructions',
          'medicationSchedule',
          'followUpInstructions',
          'warningSigns',
        ],
      },
    },
  });

  return parseJsonSafe(interaction.output_text, 'discharge draft');
}

export async function translateTextWithAi(params: {
  text: string;
  targetLanguage: Language;
}): Promise<string> {
  const ai = getGeminiClient();
  const langLabel = getLangName(params.targetLanguage);
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `Translate the clinical/hospital text accurately into ${langLabel}. Preserve brand name "CareFlow AI", personal names, Patient IDs (CF-XXXX), numeric lab values, and medical meaning. Return only the translated text.`,
    input: params.text,
    store: false,
  });
  const out = interaction.output_text?.trim();
  if (!out) {
    throw new Error('Translation returned empty response.');
  }
  return out;
}
