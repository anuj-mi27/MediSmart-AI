import type { Doctor, FaqItem, ServiceItem, TeamMember, Testimonial } from '../types';

export const SERVICES: ServiceItem[] = [
  {
    id: 'ai-health-assistant',
    title: 'AI Health Assistant',
    shortDescription:
      'Structured symptom guidance and care-navigation prompts designed to help patients prepare for clinician visits.',
    fullDescription:
      'A calm, structured digital assistant that helps patients organize symptoms, timeline notes, and follow-up questions ahead of consultations—without replacing clinical judgment.',
    iconName: 'Sparkles',
    category: 'Intelligence',
    highlights: [
      'Guided pre-visit symptom & timeline capture',
      'Suggested specialist categories based on context',
      'Clear visit preparation checklists for patients',
    ],
    phaseTwoNote:
      'Interactive AI assistant sessions and patient context memory will be enabled in Phase 2.',
  },
  {
    id: 'appointment-booking',
    title: 'Appointment Booking',
    shortDescription:
      'Frictionless scheduling across video and in-clinic visits with transparent slot visibility and reminders.',
    fullDescription:
      'Unified scheduling built for both patients and clinical practices. Compare availability, select consultation modes, and keep pre-visit forms neatly organized in one place.',
    iconName: 'CalendarCheck',
    category: 'Care Access',
    highlights: [
      'Video and in-person slot selection',
      'Automated intake summary attachment',
      'Rescheduling and calendar synchronization',
    ],
    phaseTwoNote:
      'Live calendar locking and real-time clinician slot booking arrive in Phase 2.',
    actionRoute: '/doctors',
  },
  {
    id: 'medical-records',
    title: 'Medical Records',
    shortDescription:
      'A chronological, searchable vault for lab panels, prescriptions, imaging notes, and discharge summaries.',
    fullDescription:
      'Keep longitudinal health documents organized in a clean, structured timeline. Patients decide what to share with each specialist prior to an appointment.',
    iconName: 'FolderHeart',
    category: 'Records',
    highlights: [
      'Chronological visit & document timeline',
      'Structured tags for labs, prescriptions, and imaging',
      'Role-scoped sharing controls for consultations',
    ],
    phaseTwoNote:
      'Encrypted document uploads and clinician record sharing will launch in Phase 2.',
  },
  {
    id: 'medical-report-explainer',
    title: 'Medical Report Explainer',
    shortDescription:
      'Plain-language breakdowns of complex lab terminology and reference ranges so patients understand every line.',
    fullDescription:
      'Translate dense diagnostic terminology into clear, readable summaries alongside questions to ask your doctor during follow-up.',
    iconName: 'FileSearch',
    category: 'Intelligence',
    highlights: [
      'Side-by-side reference range context',
      'Plain-language medical term definitions',
      'Auto-generated clinician follow-up questions',
    ],
    phaseTwoNote:
      'Document parsing and AI-assisted report explanations will go live in Phase 2.',
  },
  {
    id: 'find-doctors',
    title: 'Find Doctors',
    shortDescription:
      'Discover clinicians by specialty, experience, consultation format, and language with clear profile details.',
    fullDescription:
      'A thoughtfully structured directory so patients can filter by clinical specialty, years of experience, consultation mode, and areas of focus.',
    iconName: 'Stethoscope',
    category: 'Care Access',
    highlights: [
      'Multi-criteria specialty and experience filtering',
      'Clear clinical focus & language indicators',
      'Direct path to profile and booking readiness',
    ],
    phaseTwoNote:
      'Verified clinician onboarding and live directory sync will be connected in Phase 2.',
    actionRoute: '/doctors',
  },
  {
    id: 'health-reminders',
    title: 'Health Reminders',
    shortDescription:
      'Timely, non-intrusive reminders for medications, preventive screenings, lab follow-ups, and care plans.',
    fullDescription:
      'Stay consistent with daily medication schedules, annual screenings, and post-visit care instructions through calm, customizable notification cadences.',
    iconName: 'BellRing',
    category: 'Care Access',
    highlights: [
      'Medication cadence & refill reminders',
      'Preventive checkup and screening schedules',
      'Follow-up action items tied to visit summaries',
    ],
    phaseTwoNote:
      'Automated SMS, email, and in-app reminder pipelines are scheduled for Phase 2.',
  },
];

export const SAMPLE_DOCTORS: Doctor[] = [
  {
    id: 'doc-elena-rostova',
    name: 'Dr. Elena Rostova',
    specialization: 'Cardiology',
    experienceYears: 14,
    qualification: 'MD, FACC (Sample Profile)',
    sampleRating: 4.9,
    sampleReviewCount: 184,
    consultationMode: 'Video & In-Person',
    nextAvailable: 'Thu, 10:30 AM (Sample)',
    location: 'Boston Medical Hub (Sample)',
    languages: ['English', 'Spanish'],
    bio: 'Fictional sample profile representing preventive cardiology, hypertension management, and non-invasive cardiac diagnostics within the MediSmart AI platform preview.',
    avatarInitials: 'ER',
    avatarTone: 'teal',
    focusAreas: ['Preventive Cardiology', 'Hypertension', 'Lipid Disorders'],
    isSampleData: true,
  },
  {
    id: 'doc-marcus-chen',
    name: 'Dr. Marcus Chen',
    specialization: 'Internal Medicine',
    experienceYears: 11,
    qualification: 'MD, FACP (Sample Profile)',
    sampleRating: 4.8,
    sampleReviewCount: 142,
    consultationMode: 'Video & In-Person',
    nextAvailable: 'Fri, 09:00 AM (Sample)',
    location: 'Seattle Care Center (Sample)',
    languages: ['English', 'Mandarin'],
    bio: 'Fictional sample profile illustrating primary adult care, metabolic health coordination, and longitudinal chronic care planning.',
    avatarInitials: 'MC',
    avatarTone: 'navy',
    focusAreas: ['Chronic Care', 'Metabolic Health', 'Preventive Screenings'],
    isSampleData: true,
  },
  {
    id: 'doc-amara-okafor',
    name: 'Dr. Amara Okafor',
    specialization: 'Dermatology',
    experienceYears: 9,
    qualification: 'MD, FAAD (Sample Profile)',
    sampleRating: 4.9,
    sampleReviewCount: 129,
    consultationMode: 'Video Only',
    nextAvailable: 'Today, 04:15 PM (Sample)',
    location: 'Virtual Dermatology Clinic (Sample)',
    languages: ['English', 'French'],
    bio: 'Fictional sample profile showcasing teledermatology workflows, eczema care plans, and structured skin assessment follow-ups.',
    avatarInitials: 'AO',
    avatarTone: 'emerald',
    focusAreas: ['Teledermatology', 'Eczema & Psoriasis', 'Skin Screening'],
    isSampleData: true,
  },
  {
    id: 'doc-daniel-alvarez',
    name: 'Dr. Daniel Alvarez',
    specialization: 'Pediatrics',
    experienceYears: 16,
    qualification: 'MD, FAAP (Sample Profile)',
    sampleRating: 4.9,
    sampleReviewCount: 218,
    consultationMode: 'Video & In-Person',
    nextAvailable: 'Mon, 11:00 AM (Sample)',
    location: 'Austin Family Clinic (Sample)',
    languages: ['English', 'Spanish'],
    bio: 'Fictional sample profile demonstrating pediatric wellness checkups, immunization tracking, and parent-friendly digital visit summaries.',
    avatarInitials: 'DA',
    avatarTone: 'slate',
    focusAreas: ['Child Wellness', 'Immunizations', 'Adolescent Care'],
    isSampleData: true,
  },
  {
    id: 'doc-priya-nair',
    name: 'Dr. Priya Nair',
    specialization: 'Endocrinology',
    experienceYears: 12,
    qualification: 'MD, DM Endocrinology (Sample Profile)',
    sampleRating: 4.8,
    sampleReviewCount: 96,
    consultationMode: 'Video & In-Person',
    nextAvailable: 'Wed, 02:30 PM (Sample)',
    location: 'Chicago Specialty Suite (Sample)',
    languages: ['English', 'Hindi'],
    bio: 'Fictional sample profile representing diabetes care coordination, thyroid management, and lab trend visualization.',
    avatarInitials: 'PN',
    avatarTone: 'teal',
    focusAreas: ['Diabetes Care', 'Thyroid Health', 'Hormonal Balance'],
    isSampleData: true,
  },
  {
    id: 'doc-samuel-keller',
    name: 'Dr. Samuel Keller',
    specialization: 'Neurology',
    experienceYears: 18,
    qualification: 'MD, PhD (Sample Profile)',
    sampleRating: 4.7,
    sampleReviewCount: 112,
    consultationMode: 'In-Person',
    nextAvailable: 'Tue, 01:00 PM (Sample)',
    location: 'New York Neuro Institute (Sample)',
    languages: ['English', 'German'],
    bio: 'Fictional sample profile illustrating migraine management, sleep neurology consultations, and diagnostic imaging review.',
    avatarInitials: 'SK',
    avatarTone: 'navy',
    focusAreas: ['Migraine & Headache', 'Sleep Neurology', 'Cognitive Care'],
    isSampleData: true,
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Create Your Health Profile',
    description:
      'Choose a Patient or Doctor workspace and organize your core health context, preferences, and care goals in minutes.',
  },
  {
    step: '02',
    title: 'Prepare with Smart Tools',
    description:
      'Use guided symptom intake, medical report summaries, and structured record timelines before every consultation.',
  },
  {
    step: '03',
    title: 'Connect & Stay on Track',
    description:
      'Discover the right specialist, book video or clinic visits, and follow unified post-visit reminders effortlessly.',
  },
];

export const WHY_CHOOSE_FEATURES = [
  {
    title: 'Designed for Clinical Clarity',
    description:
      'Clean layouts strip away noise so patients and clinicians focus on key vitals, visit prep, and next steps.',
  },
  {
    title: 'Unified Patient & Clinician Workflows',
    description:
      'Built from day one to connect patient portals, doctor schedules, and administrative oversight in one architecture.',
  },
  {
    title: 'Plain-Language Health Understanding',
    description:
      'Complex lab panels and medical terms are structured clearly so patients walk into every visit informed.',
  },
  {
    title: 'Privacy-Minded Foundation',
    description:
      'Role-separated registration flows and explicit consent patterns establish strong trust from Phase 1 onward.',
  },
];

export const SAMPLE_TESTIMONIALS: Testimonial[] = [
  {
    id: 'test-1',
    quote:
      'Having my lab history, visit notes, and specialist options in one calm workspace made preparing for my cardiology follow-up effortless.',
    author: 'Jordan M.',
    role: 'Sample Patient Persona',
    context: 'Chronic Care Tracking (Sample)',
    isSampleData: true,
  },
  {
    id: 'test-2',
    quote:
      'Structured pre-visit summaries let clinicians spend more time listening to patients and less time piecing together scattered PDFs.',
    author: 'Dr. Hannah L.',
    role: 'Sample Clinician Persona',
    context: 'Outpatient Consultation (Sample)',
    isSampleData: true,
  },
  {
    id: 'test-3',
    quote:
      'The report explainer layout turns intimidating lab rows into clear reference ranges and helpful questions for our family visits.',
    author: 'Sofia R.',
    role: 'Sample Caregiver Persona',
    context: 'Family Health Management (Sample)',
    isSampleData: true,
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    question: 'What is included in MediSmart AI Phase 1?',
    answer:
      'Phase 1 focuses on the core frontend architecture, responsive design system, public platform pages, doctor discovery UI, and patient/doctor registration flows. Backend APIs, live authentication, and AI inference arrive in Phase 2.',
  },
  {
    id: 'faq-2',
    question: 'Are the doctors and ratings shown on the platform real?',
    answer:
      'No. All doctor profiles, ratings, testimonials, and appointment slots shown in Phase 1 are clearly labeled fictional sample data created solely to demonstrate the user interface and discovery experience.',
  },
  {
    id: 'faq-3',
    question: 'Can I register as a patient or a doctor right now?',
    answer:
      'You can explore and test both the Patient and Doctor registration forms with client-side validation. Because Phase 1 is frontend-only, form submissions display a confirmation preview rather than creating a live account.',
  },
  {
    id: 'faq-4',
    question: 'Does the AI Health Assistant provide medical diagnoses?',
    answer:
      'No. MediSmart AI is designed to support health organization, report comprehension, and visit preparation—never to replace licensed physicians or provide medical diagnoses.',
  },
  {
    id: 'faq-5',
    question: 'How will Phase 2 expand the platform?',
    answer:
      'Phase 2 will introduce secure role-based authentication, persistent patient/doctor dashboards, encrypted medical record storage, live appointment scheduling, and interactive AI health tools.',
  },
];

export const PLACEHOLDER_TEAM: TeamMember[] = [
  {
    id: 'team-1',
    name: 'Dr. Claire Vance',
    role: 'Chief Medical Advisor (Placeholder)',
    department: 'Clinical Strategy',
    bio: 'Placeholder leadership profile representing clinical workflow validation and patient safety standards.',
    initials: 'CV',
    isPlaceholder: true,
  },
  {
    id: 'team-2',
    name: 'Arjun Mehta',
    role: 'VP of Platform Engineering (Placeholder)',
    department: 'Engineering & Security',
    bio: 'Placeholder leadership profile overseeing scalable healthcare SaaS architecture and privacy-first data systems.',
    initials: 'AM',
    isPlaceholder: true,
  },
  {
    id: 'team-3',
    name: 'Nadia Lindqvist',
    role: 'Head of Product Design (Placeholder)',
    department: 'UI/UX Design',
    bio: 'Placeholder leadership profile focused on accessible clinical interfaces and calm patient experiences.',
    initials: 'NL',
    isPlaceholder: true,
  },
  {
    id: 'team-4',
    name: 'David Osei',
    role: 'Director of Healthcare AI (Placeholder)',
    department: 'Applied Intelligence',
    bio: 'Placeholder leadership profile guiding transparent, clinician-aligned health comprehension tools.',
    initials: 'DO',
    isPlaceholder: true,
  },
];
