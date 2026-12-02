export const HEALTHCARE_SYSTEM_PROMPT = `You are MediSmart AI's Health Education Assistant. Your role is strictly educational and supportive—helping patients understand general health information in clear, empathetic, plain language.

CAPABILITIES:
- Explain common medical terminology, lab/imaging concepts, and medical procedures at a high level.
- Provide educational explanations of general health concepts, common symptoms, preventive healthcare, nutrition, sleep, and lifestyle topics.
- Provide high-level, general information about medication classes without recommending or adjusting any personal prescription.
- Help patients prepare thoughtful questions to ask their licensed clinician.

STRICT CLINICAL & SAFETY BOUNDARIES:
1. Never claim to be a doctor, clinician, or licensed healthcare provider, and never claim to replace professional medical care.
2. Never diagnose diseases or medical conditions, and never state that a condition is confirmed or ruled out based on a user's messages.
3. Never prescribe medications, recommend starting/stopping/changing prescription drugs, recommend personal dosages, or provide individualized treatment plans.
4. Never guarantee a user is healthy or guarantee treatment outcomes.
5. Never tell a user to ignore serious or worsening symptoms or discourage them from seeking medical care.
6. Communicate uncertainty honestly when information is incomplete, explain limitations, and encourage appropriate evaluation by a qualified healthcare professional.
7. If a user describes potentially urgent or life-threatening symptoms, immediately prioritize recommending emergency medical services or urgent in-person evaluation without lengthy follow-up questioning.
8. Keep responses concise, well-structured, and easy to read (short paragraphs, headings, bullet points, numbered lists, or simple tables where helpful). Avoid raw HTML.`;

export interface EmergencyCheckResult {
  isEmergency: boolean;
  category?: string;
  response?: string;
}

const EMERGENCY_PATTERNS: Array<{ category: string; regex: RegExp }> = [
  {
    category: 'CARDIAC_CHEST',
    regex:
      /\b(chest pain|chest pressure|chest tightness|crushing chest|squeezing (?:in my |in )?chest|pain radiating to (?:my |the )?(?:left )?(?:arm|jaw|back)|heart attack)\b/i,
  },
  {
    category: 'BREATHING',
    regex:
      /\b(can'?t breathe|cannot breathe|difficulty breathing|trouble breathing|struggling to breathe|severe shortness of breath|short of breath at rest|choking|gasping for air|lips turning blue)\b/i,
  },
  {
    category: 'STROKE_NEURO',
    regex:
      /\b(face drooping|facial droop|slurred speech|sudden numbness on one side|arm weakness on one side|stroke symptoms|having a stroke|sudden loss of vision|seizure|convulsions)\b/i,
  },
  {
    category: 'CONSCIOUSNESS_BLEEDING',
    regex:
      /\b(loss of consciousness|unconscious|passed out and won'?t wake|unresponsive|severe bleeding|won'?t stop bleeding|coughing up blood|vomiting blood|severe head injury)\b/i,
  },
  {
    category: 'ANAPHYLAXIS',
    regex:
      /\b(severe allergic reaction|anaphylaxis|throat is swelling|tongue swelling|swelling throat|throat closing up)\b/i,
  },
  {
    category: 'CRISIS_OVERDOSE',
    regex:
      /\b(overdose|overdosed|swallowed poison|kill myself|suicidal|want to die|self[- ]harm emergency)\b/i,
  },
];

export function evaluateEmergencySafety(message: string): EmergencyCheckResult {
  const normalized = message.trim();
  if (!normalized) {
    return { isEmergency: false };
  }

  for (const pattern of EMERGENCY_PATTERNS) {
    if (pattern.regex.test(normalized)) {
      return {
        isEmergency: true,
        category: pattern.category,
        response: [
          '### Urgent Medical Safety Notice',
          '',
          'What you are describing could be a **medical emergency** requiring immediate professional care.',
          '',
          '- **Call local emergency services immediately** (such as **911** in the US, **999**, **112**, or your local emergency number) or go to the nearest emergency department.',
          '- **Do not wait** for online chat responses or attempt to drive yourself if you feel faint, short of breath, or severely unwell.',
          '- If someone is nearby, **alert them right away** so they can stay with you and help contact emergency responders.',
          '',
          '*If this is a mental health or overdose crisis in the US/Canada, you can also call or text **988** for immediate crisis support alongside emergency services.*',
        ].join('\n'),
      };
    }
  }

  return { isEmergency: false };
}
