import { createRequire } from 'node:module';
import {
  ExtractionConfidence,
  ExtractionMethod,
  ReportCategory,
  ReportResultStatus,
} from '@prisma/client';
import { z } from 'zod';
import {
  generateHealthAssistantCompletion,
  getAIProviderStatus,
} from './aiProviderService.js';

const require = createRequire(import.meta.url);

export const REPORT_DISCLAIMER =
  'Educational Summary Only: This AI-assisted explanation is for informational purposes and does not constitute a medical diagnosis, clinical judgment, or prescription. Laboratory reference ranges vary by lab, age, and clinical context. Always review your original report with a qualified physician.';

export const ReportAIItemSchema = z.object({
  testName: z.string().trim().min(1).max(150),
  measuredValue: z.string().trim().min(1).max(60),
  numericValue: z.number().nullable().optional(),
  unit: z.string().trim().max(40).optional().default(''),
  referenceRange: z.string().trim().max(100).optional().default(''),
  refMin: z.number().nullable().optional(),
  refMax: z.number().nullable().optional(),
  status: z.enum(['NORMAL', 'HIGH', 'LOW', 'BORDERLINE', 'UNKNOWN']).default('UNKNOWN'),
  whatItMeasures: z.string().trim().max(600).optional().default(''),
  englishExplanation: z.string().trim().max(1000).optional().default(''),
  hindiExplanation: z.string().trim().max(1000).optional().default(''),
  doctorQuestions: z.array(z.string().trim().min(1).max(250)).max(5).optional().default([]),
});

export const ReportAIResponseSchema = z.object({
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']).default('MEDIUM'),
  detectedCategory: z
    .enum([
      'CBC',
      'LIPID_PROFILE',
      'THYROID_PROFILE',
      'BLOOD_GLUCOSE',
      'HBA1C',
      'LFT',
      'KFT',
      'VITAMIN_B12',
      'VITAMIN_D',
      'GENERAL',
    ])
    .optional(),
  overallSummaryEnglish: z.string().trim().min(1).max(2000),
  overallSummaryHindi: z.string().trim().min(1).max(2000),
  questionsForDoctor: z.array(z.string().trim().min(1).max(250)).max(8).optional().default([]),
  results: z.array(ReportAIItemSchema).max(60),
});

export type ReportAIItem = z.infer<typeof ReportAIItemSchema>;
export type ReportAIResponse = z.infer<typeof ReportAIResponseSchema>;

export interface AnalyzedReportOutput {
  extractionMethod: ExtractionMethod;
  extractionConfidence: ExtractionConfidence;
  needsManualConfirmation: boolean;
  extractedText: string | null;
  provider: string;
  model: string;
  overallSummaryEnglish: string;
  overallSummaryHindi: string;
  questionsForDoctor: string[];
  results: ReportAIItem[];
}

interface ClinicalParameterReference {
  aliases: string[];
  whatItMeasures: string;
  englishNormal: string;
  englishAbnormal: string;
  hindiNormal: string;
  hindiAbnormal: string;
  questions: string[];
}

const PARAMETER_KNOWLEDGE: ClinicalParameterReference[] = [
  {
    aliases: ['hemoglobin', 'hb', 'hgb'],
    whatItMeasures: 'Measures the oxygen-carrying protein in red blood cells.',
    englishNormal: 'Your hemoglobin value is within the laboratory reference range shown on your report.',
    englishAbnormal: 'Your hemoglobin value is outside the laboratory reference range. A doctor can evaluate nutrition, hydration, or red blood cell health.',
    hindiNormal: 'आपका हीमोग्लोबिन स्तर लैब की सामान्य सीमा के भीतर है।',
    hindiAbnormal: 'आपका हीमोग्लोबिन स्तर लैब की सामान्य सीमा से बाहर है। इसके कारण जानने के लिए डॉक्टर से सलाह लें।',
    questions: ['Could this hemoglobin level explain any fatigue or weakness?', 'Should we check iron, ferritin, or vitamin B12 levels?'],
  },
  {
    aliases: ['wbc', 'white blood cell', 'total leukocyte count', 'tlc'],
    whatItMeasures: 'Measures immune cells that help the body respond to infection and inflammation.',
    englishNormal: 'Your white blood cell count falls within the printed laboratory range.',
    englishAbnormal: 'Your white blood cell count is outside the printed range, which can happen with recent infections, stress, or medications.',
    hindiNormal: 'आपकी श्वेत रक्त कोशिका (WBC) संख्या लैब की सामान्य सीमा में है।',
    hindiAbnormal: 'आपकी WBC संख्या सामान्य सीमा से बाहर है। संक्रमण या सूजन की जांच के लिए डॉक्टर से बात करें।',
    questions: ['Could a recent infection or medication affect my WBC count?', 'Do I need a repeat CBC?'],
  },
  {
    aliases: ['platelet', 'plt', 'platelet count'],
    whatItMeasures: 'Measures blood cells that help form clots and stop bleeding.',
    englishNormal: 'Your platelet count is within the reference range printed on the report.',
    englishAbnormal: 'Your platelet count is outside the printed reference range and should be reviewed by your doctor.',
    hindiNormal: 'आपकी प्लेटलेट संख्या रिपोर्ट की सामान्य सीमा के अंदर है।',
    hindiAbnormal: 'आपकी प्लेटलेट संख्या सामान्य सीमा से बाहर है। कृपया अपने डॉक्टर से इसकी समीक्षा कराएं।',
    questions: ['Is this platelet change temporary or worth rechecking?'],
  },
  {
    aliases: ['total cholesterol', 'cholesterol', 'ldl', 'hdl', 'triglycerides'],
    whatItMeasures: 'Measures blood lipids (fats) related to cardiovascular and metabolic health.',
    englishNormal: 'This lipid measurement is within the reference range listed on your report.',
    englishAbnormal: 'This lipid value is outside the laboratory reference range. Diet, physical activity, and family history are often reviewed together.',
    hindiNormal: 'यह कोलेस्ट्रॉल/लिपिड मान रिपोर्ट की सामान्य सीमा में है।',
    hindiAbnormal: 'यह लिपिड मान सामान्य सीमा से बाहर है। खान-पान और जीवनशैली पर डॉक्टर से चर्चा करें।',
    questions: ['What lifestyle or dietary adjustments do you recommend for my lipid profile?'],
  },
  {
    aliases: ['tsh', 'thyroid stimulating hormone', 't3', 't4', 'free t4', 'ft4'],
    whatItMeasures: 'Measures thyroid hormone regulation, which influences metabolism and energy.',
    englishNormal: 'Your thyroid hormone level is within the reference range shown on the report.',
    englishAbnormal: 'Your thyroid value is outside the laboratory reference range. Doctors interpret TSH alongside T3/T4 and symptoms.',
    hindiNormal: 'आपका थायरॉइड हार्मोन स्तर लैब की सामान्य सीमा में है।',
    hindiAbnormal: 'आपका थायरॉइड मान सामान्य सीमा से बाहर है। डॉक्टर लक्षणों और अन्य थायरॉइड जांच के साथ इसे देखेंगे।',
    questions: ['Do I need follow-up thyroid testing or a dose review?'],
  },
  {
    aliases: ['fasting blood glucose', 'blood glucose', 'fasting glucose', 'fbs', 'rbs', 'ppbs', 'glucose'],
    whatItMeasures: 'Measures blood sugar concentration at the time the sample was taken.',
    englishNormal: 'Your blood glucose result is within the laboratory reference range.',
    englishAbnormal: 'Your blood glucose result is outside the printed range. Fasting status, recent meals, and HbA1c help provide context.',
    hindiNormal: 'आपका ब्लड शुगर स्तर लैब की सामान्य सीमा के भीतर है।',
    hindiAbnormal: 'आपका ब्लड शुगर स्तर सामान्य सीमा से बाहर है। फास्टिंग और HbA1c के साथ डॉक्टर से सलाह लें।',
    questions: ['Should we also review HbA1c or repeat a fasting glucose test?'],
  },
  {
    aliases: ['hba1c', 'a1c', 'glycated hemoglobin'],
    whatItMeasures: 'Estimates average blood sugar control over the past 2 to 3 months.',
    englishNormal: 'Your HbA1c is within the reference range printed on your laboratory report.',
    englishAbnormal: 'Your HbA1c is outside the printed reference range, reflecting higher average blood sugar over recent months.',
    hindiNormal: 'आपका HbA1c स्तर रिपोर्ट की सामान्य सीमा के भीतर है।',
    hindiAbnormal: 'आपका HbA1c सामान्य सीमा से बाहर है, जो पिछले 2-3 महीनों के औसत शुगर स्तर को दर्शाता है।',
    questions: ['What target HbA1c range is appropriate for me?'],
  },
  {
    aliases: ['alt', 'sgpt', 'ast', 'sgot', 'bilirubin', 'alkaline phosphatase', 'alp'],
    whatItMeasures: 'Measures liver enzymes or bilirubin to help assess liver function.',
    englishNormal: 'This liver function marker is within the printed laboratory reference range.',
    englishAbnormal: 'This liver marker is outside the printed range. Medications, supplements, and hydration can influence results.',
    hindiNormal: 'यह लिवर फंक्शन जांच लैब की सामान्य सीमा में है।',
    hindiAbnormal: 'यह लिवर मान सामान्य सीमा से बाहर है। दवाइयों या अन्य कारणों के लिए डॉक्टर से पूछें।',
    questions: ['Could any current medications or supplements affect my liver enzymes?'],
  },
  {
    aliases: ['creatinine', 'urea', 'bun', 'egfr', 'uric acid'],
    whatItMeasures: 'Helps assess kidney filtration and waste clearance.',
    englishNormal: 'This kidney function marker is within the laboratory reference range.',
    englishAbnormal: 'This kidney marker is outside the printed reference range. Hydration, muscle mass, and blood pressure are often considered.',
    hindiNormal: 'यह किडनी फंक्शन मान लैब की सामान्य सीमा के भीतर है।',
    hindiAbnormal: 'यह किडनी मान सामान्य सीमा से बाहर है। डॉक्टर पानी की मात्रा और अन्य जांच के साथ इसकी समीक्षा करेंगे।',
    questions: ['Do my kidney function results need repeat testing or hydration review?'],
  },
  {
    aliases: ['vitamin b12', 'b12', 'cobalamin', 'vitamin d', '25-oh vitamin d', '25 hydroxy vitamin d'],
    whatItMeasures: 'Measures essential vitamin levels needed for nerve, blood, or bone health.',
    englishNormal: 'Your vitamin level is within the laboratory reference range on the report.',
    englishAbnormal: 'Your vitamin level is outside the printed reference range. Dietary intake or supplementation may be discussed by your doctor.',
    hindiNormal: 'आपका विटामिन स्तर रिपोर्ट की सामान्य सीमा के अंदर है।',
    hindiAbnormal: 'आपका विटामिन स्तर सामान्य सीमा से बाहर है। आहार या सप्लीमेंट के लिए डॉक्टर से परामर्श लें।',
    questions: ['Would dietary changes or a supplement be helpful for this vitamin level?'],
  },
];

function findParameterKnowledge(testName: string): ClinicalParameterReference | null {
  const lower = testName.toLowerCase();
  return (
    PARAMETER_KNOWLEDGE.find((entry) =>
      entry.aliases.some((alias) => lower.includes(alias))
    ) ?? null
  );
}

export function redactPersonalIdentifiers(rawText: string): string {
  return rawText
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/(\+?\d[\d\s().-]{7,18}\d)/g, (match) => {
      // Preserve short numeric ranges like "12.0 - 15.5", redact phone-like numbers (8+ digits)
      const digits = match.replace(/\D/g, '');
      return digits.length >= 8 && !match.includes('.') ? '[REDACTED_PHONE]' : match;
    })
    .replace(/^(patient\s*name|name|address|mobile|phone|email|uhid|mrn)\s*[:\-].*$/gim, '$1: [REDACTED]')
    .slice(0, 14000);
}

export async function extractPdfText(buffer: Buffer): Promise<string> {
  try {
    const pdfParse = require('pdf-parse') as (data: Buffer) => Promise<{ text?: string }>;
    const parsed = await pdfParse(buffer);
    return (parsed.text ?? '').trim();
  } catch {
    return '';
  }
}

export function evaluateNumericStatus(
  numericValue: number | null | undefined,
  refMin: number | null | undefined,
  refMax: number | null | undefined
): ReportResultStatus {
  if (numericValue === null || numericValue === undefined || Number.isNaN(numericValue)) {
    return ReportResultStatus.UNKNOWN;
  }
  if (refMin !== null && refMin !== undefined && numericValue < refMin) {
    return ReportResultStatus.LOW;
  }
  if (refMax !== null && refMax !== undefined && numericValue > refMax) {
    return ReportResultStatus.HIGH;
  }
  if (
    (refMin !== null && refMin !== undefined) ||
    (refMax !== null && refMax !== undefined)
  ) {
    return ReportResultStatus.NORMAL;
  }
  return ReportResultStatus.UNKNOWN;
}

export function parseReferenceBounds(referenceRange: string): {
  refMin: number | null;
  refMax: number | null;
} {
  const rangeMatch = referenceRange.match(/(-?\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(-?\d+(?:\.\d+)?)/i);
  if (rangeMatch) {
    return {
      refMin: Number(rangeMatch[1]),
      refMax: Number(rangeMatch[2]),
    };
  }
  const upperMatch = referenceRange.match(/^(?:<|<=|below|under)\s*(-?\d+(?:\.\d+)?)/i);
  if (upperMatch) {
    return { refMin: null, refMax: Number(upperMatch[1]) };
  }
  const lowerMatch = referenceRange.match(/^(?:>|>=|above|over)\s*(-?\d+(?:\.\d+)?)/i);
  if (lowerMatch) {
    return { refMin: Number(lowerMatch[1]), refMax: null };
  }
  return { refMin: null, refMax: null };
}

export function extractDeterministicLabResults(text: string): ReportAIItem[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 4 && l.length <= 180);

  const results: ReportAIItem[] = [];
  const seen = new Set<string>();

  // Matches e.g. "Hemoglobin: 11.2 g/dL (12.0 - 15.5)" or "TSH 6.4 mIU/L [0.4 - 4.0]"
  const lineRegex =
    /^([A-Za-z][A-Za-z0-9\s/().-]{1,48}?)[\s:]+(-?\d+(?:\.\d+)?)\s*([A-Za-z%/µμ0-9^]{0,18})?(?:\s*[(\[]\s*([^)\]]{2,40})\s*[)\]])?/;

  for (const line of lines) {
    if (/^(date|age|page|report|patient|doctor|lab|ref)/i.test(line)) continue;
    const match = line.match(lineRegex);
    if (!match) continue;

    const testName = match[1].trim().replace(/[:\-]+$/, '').trim();
    const numStr = match[2];
    const unit = (match[3] ?? '').trim();
    const referenceRange = (match[4] ?? '').trim();

    if (testName.length < 2 || seen.has(testName.toLowerCase())) continue;
    seen.add(testName.toLowerCase());

    const numericValue = Number(numStr);
    const { refMin, refMax } = parseReferenceBounds(referenceRange);
    const status = evaluateNumericStatus(numericValue, refMin, refMax);
    const knowledge = findParameterKnowledge(testName);

    const isAbnormal = status === 'HIGH' || status === 'LOW' || status === 'BORDERLINE';

    results.push({
      testName,
      measuredValue: numStr,
      numericValue,
      unit,
      referenceRange,
      refMin,
      refMax,
      status,
      whatItMeasures:
        knowledge?.whatItMeasures ||
        `${testName} is a laboratory biomarker measured from your sample.`,
      englishExplanation: knowledge
        ? isAbnormal
          ? knowledge.englishAbnormal
          : knowledge.englishNormal
        : referenceRange
          ? `Your reported value is ${numStr}${unit ? ` ${unit}` : ''} compared against the lab reference range (${referenceRange}).`
          : `Your reported value is ${numStr}${unit ? ` ${unit}` : ''}. Discuss this result with your doctor.`,
      hindiExplanation: knowledge
        ? isAbnormal
          ? knowledge.hindiAbnormal
          : knowledge.hindiNormal
        : `आपका ${testName} मान ${numStr}${unit ? ` ${unit}` : ''} है। कृपया अपने डॉक्टर से इस रिपोर्ट की समीक्षा करें।`,
      doctorQuestions: knowledge?.questions ?? [
        `How should I interpret my ${testName} result in context of my health?`,
      ],
    });

    if (results.length >= 40) break;
  }

  return results;
}

function buildFallbackSummary(results: ReportAIItem[]): {
  overallSummaryEnglish: string;
  overallSummaryHindi: string;
  questionsForDoctor: string[];
} {
  if (results.length === 0) {
    return {
      overallSummaryEnglish:
        'We could not automatically read laboratory parameters with high confidence. Please confirm or enter your test values below.',
      overallSummaryHindi:
        'हम इस रिपोर्ट से जांच के मान स्वतः स्पष्ट रूप से नहीं पढ़ सके। कृपया नीचे अपने जांच मानों की पुष्टि या प्रविष्टि करें।',
      questionsForDoctor: [
        'Could you walk me through each result on this laboratory report?',
        'Are any follow-up tests recommended?',
      ],
    };
  }

  const abnormal = results.filter(
    (r) => r.status === 'HIGH' || r.status === 'LOW' || r.status === 'BORDERLINE'
  );
  const normalCount = results.filter((r) => r.status === 'NORMAL').length;

  const overallSummaryEnglish =
    abnormal.length > 0
      ? `Extracted ${results.length} laboratory parameter(s): ${normalCount} within the printed reference range and ${abnormal.length} outside the printed range (${abnormal.map((a) => a.testName).join(', ')}). Please review these findings with your doctor.`
      : `Extracted ${results.length} laboratory parameter(s), and the values with printed ranges appear within their reference limits. Please review the complete report with your doctor.`;

  const overallSummaryHindi =
    abnormal.length > 0
      ? `इस रिपोर्ट से ${results.length} जांच मान निकाले गए हैं: ${normalCount} सामान्य सीमा में हैं और ${abnormal.length} सामान्य सीमा से बाहर हैं (${abnormal.map((a) => a.testName).join(', ')})। कृपया अपने डॉक्टर से सलाह लें।`
      : `इस रिपोर्ट से ${results.length} जांच मान निकाले गए हैं और उपलब्ध संदर्भ सीमा के भीतर हैं। कृपया पूर्ण रिपोर्ट अपने डॉक्टर को दिखाएं।`;

  const questions = Array.from(
    new Set(results.flatMap((r) => r.doctorQuestions ?? []))
  ).slice(0, 6);

  return {
    overallSummaryEnglish,
    overallSummaryHindi,
    questionsForDoctor:
      questions.length > 0
        ? questions
        : ['Are there any lifestyle or follow-up steps recommended based on these results?'],
  };
}

function parseAIJsonSafely(rawContent: string): ReportAIResponse | null {
  try {
    const cleaned = rawContent
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    const validated = ReportAIResponseSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

const REPORT_ANALYZER_SYSTEM_PROMPT = `You are MediSmart AI's Medical Report Explainer.
Strictly return ONLY valid JSON matching this schema:
{
  "confidence": "HIGH" | "MEDIUM" | "LOW",
  "detectedCategory": "CBC" | "LIPID_PROFILE" | "THYROID_PROFILE" | "BLOOD_GLUCOSE" | "HBA1C" | "LFT" | "KFT" | "VITAMIN_B12" | "VITAMIN_D" | "GENERAL",
  "overallSummaryEnglish": "Clear, patient-friendly educational summary in simple English.",
  "overallSummaryHindi": "Clear, patient-friendly educational summary in simple Hindi (Devanagari).",
  "questionsForDoctor": ["Question 1", "Question 2"],
  "results": [
    {
      "testName": "string",
      "measuredValue": "string",
      "numericValue": number | null,
      "unit": "string",
      "referenceRange": "exact printed range from report or empty string",
      "refMin": number | null,
      "refMax": number | null,
      "status": "NORMAL" | "HIGH" | "LOW" | "BORDERLINE" | "UNKNOWN",
      "whatItMeasures": "string",
      "englishExplanation": "string",
      "hindiExplanation": "string",
      "doctorQuestions": ["string"]
    }
  ]
}

CRITICAL SAFETY RULES:
1. NEVER invent, guess, or fabricate laboratory values. If unreadable or blurry, set "confidence": "LOW" and return only clearly visible items (or empty array).
2. NEVER provide a definitive diagnosis or prescribe medications.
3. Use ONLY the reference ranges printed on the report when provided; do not assume universal lab ranges.
4. Keep explanations empathetic, educational, and easy to understand in both simple English and simple Hindi.`;

export async function analyzeMedicalReportFile(params: {
  buffer: Buffer;
  mimeType: string;
  reportType: ReportCategory;
}): Promise<AnalyzedReportOutput> {
  const aiStatus = getAIProviderStatus();
  let extractionMethod: ExtractionMethod =
    params.mimeType === 'application/pdf' ? ExtractionMethod.PDF_TEXT : ExtractionMethod.OCR;
  let rawText = '';

  if (params.mimeType === 'application/pdf') {
    rawText = await extractPdfText(params.buffer);
  }

  const sanitizedText = rawText ? redactPersonalIdentifiers(rawText) : '';
  const hasRichPdfText = sanitizedText.replace(/\s+/g, '').length >= 30;
  const deterministicResults = hasRichPdfText ? extractDeterministicLabResults(sanitizedText) : [];

  // Attempt AI extraction/explanation when configured (or test override active)
  const canUseAI = aiStatus.configured || process.env.NODE_ENV === 'test';
  if (canUseAI && (hasRichPdfText || params.mimeType !== 'application/pdf')) {
    try {
      const promptText = hasRichPdfText
        ? `Report Category Hint: ${params.reportType}\n\nRedacted Laboratory Report Text:\n${sanitizedText}`
        : `Report Category Hint: ${params.reportType}\nPlease extract clearly readable laboratory test values from this scanned report image and explain them in simple English and simple Hindi. If unreadable, set confidence to LOW.`;

      const aiRes = await generateHealthAssistantCompletion({
        systemPrompt: REPORT_ANALYZER_SYSTEM_PROMPT,
        temperature: 0.15,
        maxOutputTokens: 2048,
        responseMimeType: 'application/json',
        messages: [
          {
            role: 'user',
            content: promptText,
            ...(!hasRichPdfText && params.mimeType !== 'application/pdf'
              ? {
                  inlineData: {
                    mimeType: params.mimeType,
                    dataBase64: params.buffer.toString('base64'),
                  },
                }
              : {}),
          },
        ],
      });

      const parsedAI = parseAIJsonSafely(aiRes.content);
      if (parsedAI) {
        if (!hasRichPdfText) {
          extractionMethod = ExtractionMethod.AI_VISION;
        }
        const lowConfidence = parsedAI.confidence === 'LOW' || parsedAI.results.length === 0;
        return {
          extractionMethod,
          extractionConfidence: parsedAI.confidence as ExtractionConfidence,
          needsManualConfirmation: lowConfidence,
          extractedText: sanitizedText || null,
          provider: aiRes.provider,
          model: aiRes.model,
          overallSummaryEnglish: parsedAI.overallSummaryEnglish,
          overallSummaryHindi: parsedAI.overallSummaryHindi,
          questionsForDoctor: parsedAI.questionsForDoctor,
          results: parsedAI.results,
        };
      }
    } catch {
      // Fall through cleanly to deterministic parser or manual confirmation
    }
  }

  // Deterministic fallback when AI is unconfigured, timed out, or returned malformed JSON
  if (deterministicResults.length > 0) {
    const fallback = buildFallbackSummary(deterministicResults);
    return {
      extractionMethod,
      extractionConfidence: ExtractionConfidence.MEDIUM,
      needsManualConfirmation: false,
      extractedText: sanitizedText || null,
      provider: 'deterministic-parser',
      model: 'clinical-reference-v1',
      overallSummaryEnglish: fallback.overallSummaryEnglish,
      overallSummaryHindi: fallback.overallSummaryHindi,
      questionsForDoctor: fallback.questionsForDoctor,
      results: deterministicResults,
    };
  }

  // Low confidence / scanned image without AI vision -> request manual confirmation
  const lowFallback = buildFallbackSummary([]);
  return {
    extractionMethod,
    extractionConfidence: ExtractionConfidence.LOW,
    needsManualConfirmation: true,
    extractedText: sanitizedText || null,
    provider: 'manual-confirmation-required',
    model: 'none',
    overallSummaryEnglish: lowFallback.overallSummaryEnglish,
    overallSummaryHindi: lowFallback.overallSummaryHindi,
    questionsForDoctor: lowFallback.questionsForDoctor,
    results: [],
  };
}

export async function analyzeConfirmedResults(params: {
  reportType: ReportCategory;
  confirmedResults: Array<{
    testName: string;
    measuredValue: string;
    unit?: string;
    referenceRange?: string;
  }>;
}): Promise<AnalyzedReportOutput> {
  const enriched: ReportAIItem[] = params.confirmedResults.map((item) => {
    const numericVal = Number(item.measuredValue);
    const numericValue = Number.isFinite(numericVal) ? numericVal : null;
    const { refMin, refMax } = parseReferenceBounds(item.referenceRange ?? '');
    const status = evaluateNumericStatus(numericValue, refMin, refMax);
    const knowledge = findParameterKnowledge(item.testName);
    const isAbnormal = status === 'HIGH' || status === 'LOW' || status === 'BORDERLINE';

    return {
      testName: item.testName.trim(),
      measuredValue: item.measuredValue.trim(),
      numericValue,
      unit: (item.unit ?? '').trim(),
      referenceRange: (item.referenceRange ?? '').trim(),
      refMin,
      refMax,
      status,
      whatItMeasures:
        knowledge?.whatItMeasures ||
        `${item.testName.trim()} is a laboratory biomarker measured from your sample.`,
      englishExplanation: knowledge
        ? isAbnormal
          ? knowledge.englishAbnormal
          : knowledge.englishNormal
        : item.referenceRange
          ? `Your confirmed value is ${item.measuredValue}${item.unit ? ` ${item.unit}` : ''} compared against the reference range (${item.referenceRange}).`
          : `Your confirmed value is ${item.measuredValue}${item.unit ? ` ${item.unit}` : ''}. Discuss this result with your doctor.`,
      hindiExplanation: knowledge
        ? isAbnormal
          ? knowledge.hindiAbnormal
          : knowledge.hindiNormal
        : `आपका ${item.testName.trim()} मान ${item.measuredValue}${item.unit ? ` ${item.unit}` : ''} है। कृपया डॉक्टर से इसकी समीक्षा कराएं।`,
      doctorQuestions: knowledge?.questions ?? [
        `How should I interpret my ${item.testName.trim()} result?`,
      ],
    };
  });

  const aiStatus = getAIProviderStatus();
  if (aiStatus.configured || process.env.NODE_ENV === 'test') {
    try {
      const aiRes = await generateHealthAssistantCompletion({
        systemPrompt: REPORT_ANALYZER_SYSTEM_PROMPT,
        temperature: 0.15,
        maxOutputTokens: 2048,
        responseMimeType: 'application/json',
        messages: [
          {
            role: 'user',
            content: `Report Category: ${params.reportType}\nPatient-confirmed laboratory values (do not alter numbers, only explain in simple English and simple Hindi):\n${JSON.stringify(enriched.map((e) => ({ testName: e.testName, measuredValue: e.measuredValue, unit: e.unit, referenceRange: e.referenceRange, status: e.status })))}`,
          },
        ],
      });
      const parsedAI = parseAIJsonSafely(aiRes.content);
      if (parsedAI && parsedAI.results.length > 0) {
        return {
          extractionMethod: ExtractionMethod.MANUAL,
          extractionConfidence: ExtractionConfidence.HIGH,
          needsManualConfirmation: false,
          extractedText: null,
          provider: aiRes.provider,
          model: aiRes.model,
          overallSummaryEnglish: parsedAI.overallSummaryEnglish,
          overallSummaryHindi: parsedAI.overallSummaryHindi,
          questionsForDoctor: parsedAI.questionsForDoctor,
          results: parsedAI.results,
        };
      }
    } catch {
      // Fall back to deterministic bilingual explanation
    }
  }

  const fallback = buildFallbackSummary(enriched);
  return {
    extractionMethod: ExtractionMethod.MANUAL,
    extractionConfidence: ExtractionConfidence.HIGH,
    needsManualConfirmation: false,
    extractedText: null,
    provider: 'deterministic-parser',
    model: 'clinical-reference-v1',
    overallSummaryEnglish: fallback.overallSummaryEnglish,
    overallSummaryHindi: fallback.overallSummaryHindi,
    questionsForDoctor: fallback.questionsForDoctor,
    results: enriched,
  };
}
