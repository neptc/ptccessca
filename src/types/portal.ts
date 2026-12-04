export type UserRole = 'super_admin' | 'admin' | 'user';

export const INSTITUTIONAL_EMAIL_DOMAIN = 'paterostechnologicalcollege.edu.ph';

export function isInstitutionalEmail(value: string): boolean {
  const email = value.trim().toLowerCase();
  return (
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
    email.endsWith(`@${INSTITUTIONAL_EMAIL_DOMAIN}`)
  );
}

export type AdminDepartment =
  | 'All'
  | 'Admission Center'
  | 'Scholarship Program'
  | 'Guidance'
  | 'Discipline'
  | 'Alumni Center'
  | 'Clinic Center'
  | 'Good Moral'
  | 'Sports'
  | 'Culture and the Arts'
  | 'Organizations'
  | 'SSC'
  | 'JPCS'
  | 'Plumage';

export type AdminPortal = 'cessca' | 'sports' | 'culture' | 'organizations';

const ANNOUNCEMENT_CATEGORY_DEPARTMENTS: Record<string, AdminDepartment[]> = {
  'Admission Center': ['Admission Center'],
  'Scholarship Program': ['Scholarship Program'],
  'Guidance & Discipline': ['Guidance', 'Discipline'],
  'Good Moral': ['Good Moral'],
  'Alumni & Clinic': ['Alumni Center', 'Clinic Center'],
  Sports: ['Sports'],
  'Culture and the Arts': ['Culture and the Arts'],
  'Student Organizations': ['Organizations', 'SSC', 'JPCS', 'Plumage'],
};

export function getAdminPortal(department: AdminDepartment): AdminPortal | null {
  if (
    [
      'Admission Center',
      'Scholarship Program',
      'Guidance',
      'Discipline',
      'Alumni Center',
      'Clinic Center',
      'Good Moral',
    ].includes(department)
  ) {
    return 'cessca';
  }
  if (department === 'Sports') return 'sports';
  if (department === 'Culture and the Arts') return 'culture';
  if (['Organizations', 'SSC', 'JPCS', 'Plumage'].includes(department)) {
    return 'organizations';
  }
  return null;
}

export function canManageAnnouncementCategory(
  role: UserRole,
  department: AdminDepartment,
  category: string
): boolean {
  if (role === 'super_admin') return true;
  const normalizedDepartment = department.trim().toLowerCase();
  return (
    role === 'admin' &&
    normalizedDepartment !== 'all' &&
    (ANNOUNCEMENT_CATEGORY_DEPARTMENTS[category] ?? []).some(
      (assignedDepartment) => assignedDepartment.toLowerCase() === normalizedDepartment
    )
  );
}

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: AdminDepartment;
  title: string;
  studentOrEmployeeId: string;
  section: string;
  avatarUrl: string;
  officeHours: string;
  bio: string;
  createdAt: string;
}

export interface SiteSettings {
  ptcBannerUrl: string;
  ptcBannerCaption: string;
  missionText: string;
  visionText: string;
  updatedAt: string;
  updatedBy: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  imageUrl: string;
  authorId: string;
  authorName: string;
  publishedAt: string;
}

export type AppointmentStatus =
  | 'Pending'
  | 'Approved'
  | 'Scheduled'
  | 'Completed'
  | 'Declined';

export function isAvailableAppointmentTime(time: string): boolean {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return false;
  return time >= '08:00' && time <= '17:00';
}

export interface ServiceSubmission {
  id: string;
  referenceCode: string;
  division: 'CESSCA Services' | 'Sports' | 'Culture and the Arts' | 'Other Services';
  department: AdminDepartment;
  serviceName: string;
  subOption: string;
  counselorName: string;
  applicantUserId: string | null;
  applicantName: string;
  applicantEmail: string;
  studentId: string;
  applicantSection: string;
  submittedByUserId: string;
  submittedByName: string;
  preferredDate: string;
  preferredTime: string;
  notes: string;
  attachmentUrl: string;
  status: AppointmentStatus;
  adminNotes: string;
  createdAt: string;
}

export interface EmailNotificationResult {
  sent: boolean;
  message: string;
}

export interface MedicineItem {
  id: string;
  name: string;
  dosage: string;
  category: string;
  stockCount: number;
  unit: string;
  notes: string;
  updatedAt: string;
  updatedBy: string;
}

export interface PlumagePost {
  id: string;
  postType: 'Report / News' | 'Contribution';
  title: string;
  content: string;
  imageUrl: string;
  authorId: string | null;
  authorName: string;
  status: 'Published' | 'Pending Review' | 'Archived';
  createdAt: string;
}

export interface BootstrapStatus {
  hasSuperAdmin: boolean;
}

export const GUIDANCE_COUNSELORS = [
  'Sir Kim',
  'Sir Jeffrey',
  'Ma’am Charmie',
  'Ma’am Aura',
] as const;

export const SCHOLARSHIP_TYPES = [
  'Non Academic Incentives',
  'Academic Scholarship',
  'Academic Incentives',
] as const;

export const ALUMNI_OPTIONS = [
  'Registration to become alumni',
  'Appointment Scheduler — Seeking for Job',
  'Appointment Scheduler — Network with the company',
] as const;

export const CLINIC_OPTIONS = [
  'Appointment Scheduler — Inpatient',
  'Appointment Scheduler — Outpatient',
] as const;

export const SPORTS_OPTIONS = [
  'Tryouts Appointments (Apply)',
  'Tryouts Appointments (Re-Apply)',
  'E-sports',
] as const;

export const CULTURE_GROUPS = [
  'Drum and Lire',
  'Chambers',
  'Gifted',
  'Grovers (Contemporary)',
] as const;

export const CULTURE_ACTIONS = ['Tryouts', 'Appointments'] as const;

export const ADMIN_DEPARTMENTS: AdminDepartment[] = [
  'All',
  'Admission Center',
  'Scholarship Program',
  'Guidance',
  'Discipline',
  'Alumni Center',
  'Clinic Center',
  'Good Moral',
  'Sports',
  'Culture and the Arts',
  'Organizations',
  'SSC',
  'JPCS',
  'Plumage',
];
