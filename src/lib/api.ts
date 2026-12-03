import type {
  AnnouncementItem,
  AppointmentStatus,
  EmailNotificationResult,
  BootstrapStatus,
  MedicineItem,
  PlumagePost,
  ServiceSubmission,
  SiteSettings,
  UserProfile,
} from '../types/portal';

export const ANNOUNCEMENTS_PAGE_SIZE = 12;

async function request<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getBootstrapStatus: () => request<BootstrapStatus>('/api/bootstrap/status'),

  claimSuperAdmin: (body: {
    fullName: string;
    username: string;
    email: string;
    password: string;
    title?: string;
  }) => request<{ token: string; user: UserProfile }>('/api/auth/claim-super-admin', {
    method: 'POST',
    body: JSON.stringify(body),
  }),

  registerUser: (body: {
    fullName: string;
    username: string;
    email: string;
    password: string;
    studentOrEmployeeId?: string;
  }) => request<{ token: string; user: UserProfile }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(body),
  }),

  login: (body: { identifier: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listLoginProfiles: () =>
    request<{
      profiles: Array<Pick<UserProfile, 'fullName' | 'role' | 'department'>>;
    }>('/api/auth/login-profiles'),

  getMe: (token: string) => request<{ user: UserProfile }>('/api/auth/me', {}, token),

  updateProfile: (
    token: string,
    body: Partial<{
      fullName: string;
      title: string;
      studentOrEmployeeId: string;
      avatarUrl: string;
      officeHours: string;
      bio: string;
      currentPassword: string;
      newPassword: string;
    }>
  ) =>
    request<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }, token),

  listUsers: (token: string) => request<{ users: UserProfile[] }>('/api/users', {}, token),

  createUserAccount: (
    token: string,
    body: {
      fullName: string;
      username: string;
      email: string;
      password: string;
      role: 'super_admin' | 'admin' | 'user';
      department: string;
      title?: string;
      studentOrEmployeeId?: string;
      officeHours?: string;
    }
  ) =>
    request<{ user: UserProfile }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  deleteUserAccount: (token: string, id: string) =>
    request<{ deleted: boolean }>(`/api/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }, token),

  getSiteSettings: () => request<{ settings: SiteSettings }>('/api/site'),

  saveSiteSettings: (
    token: string,
    body: Partial<Pick<SiteSettings, 'ptcBannerUrl' | 'ptcBannerCaption' | 'missionText' | 'visionText'>>
  ) =>
    request<{ settings: SiteSettings }>('/api/site', {
      method: 'PUT',
      body: JSON.stringify(body),
    }, token),

  listAnnouncements: ({ limit, offset }: { limit: number; offset: number }) =>
    request<{ announcements: AnnouncementItem[]; total: number; hasMore: boolean }>(
      `/api/announcements?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}`
    ),

  createAnnouncement: (
    token: string,
    body: { title: string; category: string; summary: string; body: string; imageUrl?: string }
  ) =>
    request<{ announcement: AnnouncementItem }>('/api/announcements', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  deleteAnnouncement: (token: string, id: string) =>
    request<{ deleted: boolean }>(`/api/announcements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }, token),

  listAppointments: (token: string) =>
    request<{ appointments: ServiceSubmission[] }>('/api/appointments', {}, token),

  createAppointment: (
    body: {
      division: ServiceSubmission['division'];
      department: ServiceSubmission['department'];
      serviceName: string;
      subOption?: string;
      counselorName?: string;
      applicantName: string;
      applicantEmail: string;
      studentId?: string;
      preferredDate?: string;
      preferredTime?: string;
      notes?: string;
      attachmentUrl?: string;
    },
    token?: string | null
  ) =>
    request<{ appointment: ServiceSubmission; emailNotification: EmailNotificationResult }>('/api/appointments', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  updateAppointment: (
    token: string,
    id: string,
    body: { status: AppointmentStatus; adminNotes: string }
  ) =>
    request<{
      appointment: ServiceSubmission;
      emailNotification: EmailNotificationResult | null;
    }>(`/api/appointments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }, token),

  listMedicines: () => request<{ medicines: MedicineItem[] }>('/api/medicines'),

  createMedicine: (
    token: string,
    body: {
      name: string;
      dosage: string;
      category: string;
      stockCount: number;
      unit: string;
      notes: string;
    }
  ) =>
    request<{ medicine: MedicineItem }>('/api/medicines', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  updateMedicine: (
    token: string,
    id: string,
    body: Partial<Omit<MedicineItem, 'id' | 'updatedAt' | 'updatedBy'>>
  ) =>
    request<{ medicine: MedicineItem }>(`/api/medicines/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }, token),

  deleteMedicine: (token: string, id: string) =>
    request<{ deleted: boolean }>(`/api/medicines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }, token),

  listPlumagePosts: (token?: string | null) =>
    request<{ posts: PlumagePost[] }>('/api/plumage', {}, token),

  createPlumagePost: (
    body: {
      postType: PlumagePost['postType'];
      title: string;
      content: string;
      imageUrl?: string;
      authorName?: string;
    },
    token?: string | null
  ) =>
    request<{ post: PlumagePost }>('/api/plumage', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  updatePlumageStatus: (token: string, id: string, status: PlumagePost['status']) =>
    request<{ post: PlumagePost }>(`/api/plumage/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, token),

  uploadFile: async (
    token: string,
    file: File,
    folder: string
  ): Promise<{ url: string; mode: 'vercel-blob' | 'localhost-uploads' }> => {
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read selected file.'));
      reader.readAsDataURL(file);
    });

    return request<{ url: string; mode: 'vercel-blob' | 'localhost-uploads' }>(
      '/api/upload',
      {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          base64Data,
          folder,
        }),
      },
      token
    );
  },

  getSqlSchema: (token: string) => request<{ sql: string }>('/api/sql-schema', {}, token),
};
