export type ConsultationMode = 'Video & In-Person' | 'Video Only' | 'In-Person';

export interface Doctor {
  id: string;
  name: string;
  specialization: string;
  experienceYears: number;
  qualification: string;
  sampleRating: number;
  sampleReviewCount: number;
  consultationMode: ConsultationMode;
  nextAvailable: string;
  location: string;
  languages: string[];
  bio: string;
  avatarInitials: string;
  avatarTone: 'teal' | 'navy' | 'emerald' | 'slate';
  focusAreas: string[];
  isSampleData: true;
}

export interface ServiceItem {
  id: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  iconName:
    | 'Sparkles'
    | 'CalendarCheck'
    | 'FolderHeart'
    | 'FileSearch'
    | 'Stethoscope'
    | 'BellRing';
  highlights: string[];
  phaseTwoNote: string;
  category: 'Intelligence' | 'Care Access' | 'Records';
  actionRoute?: string;
}

export interface Testimonial {
  id: string;
  quote: string;
  author: string;
  role: string;
  context: string;
  isSampleData: true;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  department: string;
  bio: string;
  initials: string;
  isPlaceholder: true;
}

export interface PatientRegistrationForm {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export interface DoctorRegistrationForm extends PatientRegistrationForm {
  specialization: string;
  qualification: string;
  medicalRegistrationNumber: string;
}
