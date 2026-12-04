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
export const LIVE_REFRESH_INTERVAL_MS = 3000;
const MAX_UPLOAD_SIZE = 8 * 1024 * 1024;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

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

  registerStudent: (body: {
    fullName: string;
    section: string;
    email: string;
    password: string;
    studentOrEmployeeId: string;
  }) => request<{
    token: string;
    user: UserProfile;
    emailNotification: EmailNotificationResult;
  }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(body),
  }),

  login: (body: { identifier: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  requestPasswordReset: (email: string) =>
    request<{ message: string }>('/api/auth/password-reset/request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  confirmPasswordReset: (body: {
    email: string;
    code: string;
    newPassword: string;
    confirmPassword: string;
  }) =>
    request<{ message: string }>('/api/auth/password-reset/confirm', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  registerWithInvite: (body: {
    inviteCode: string;
    fullName: string;
    username: string;
    email: string;
    password: string;
    studentOrEmployeeId?: string;
    section?: string;
  }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/register-invite', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  createRegistrationInvite: (
    token: string,
    body: { role: 'admin' | 'user'; department: string }
  ) =>
    request<{ inviteCode: string; expiresAt: string }>('/api/registration-invites', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  isRegistrationInviteAvailable: (token: string | null, inviteCode: string) =>
    request<{ available: boolean }>(
      `/api/registration-invites/${encodeURIComponent(inviteCode)}/status`,
      {},
      token
    ),

  listLoginProfiles: () =>
    request<{
      profiles: Array<Pick<UserProfile, 'fullName' | 'role' | 'department'>>;
    }>('/api/auth/login-profiles', { cache: 'no-store' }),

  getMe: (token: string) => request<{ user: UserProfile }>('/api/auth/me', {}, token),

  updateProfile: (
    token: string,
    body: Partial<{
      fullName: string;
      email: string;
      title: string;
      studentOrEmployeeId: string;
      avatarUrl: string;
      section: string;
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

  listUsers: (token: string) =>
    request<{ users: UserProfile[] }>('/api/users', { cache: 'no-store' }, token),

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
      section?: string;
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

  resetUserPassword: (token: string, id: string, newPassword: string) =>
    request<{ updated: boolean }>(`/api/users/${encodeURIComponent(id)}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ newPassword }),
    }, token),

  getSiteSettings: () =>
    request<{ settings: SiteSettings }>('/api/site', { cache: 'no-store' }),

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
      `/api/announcements?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}`,
      { cache: 'no-store' }
    ),

  createAnnouncement: (
    token: string,
    body: { title: string; category: string; summary: string; body: string; imageUrl?: string }
  ) =>
    request<{ announcement: AnnouncementItem }>('/api/announcements', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  updateAnnouncement: (
    token: string,
    id: string,
    body: { title: string; category: string; summary: string; body: string; imageUrl?: string }
  ) =>
    request<{ announcement: AnnouncementItem }>(`/api/announcements/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }, token),

  deleteAnnouncement: (token: string, id: string) =>
    request<{ deleted: boolean }>(`/api/announcements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }, token),

  listAppointments: (token: string) =>
    request<{ appointments: ServiceSubmission[] }>('/api/appointments', { cache: 'no-store' }, token),

  createAppointment: (
    body: {
      division: ServiceSubmission['division'];
      department: ServiceSubmission['department'];
      serviceName: string;
      subOption?: string;
      counselorName?: string;
      applicantName: string;
      applicantEmail: string;
      studentId: string;
      applicantSection: string;
      submitForStudent: boolean;
      preferredDate?: string;
      preferredTime?: string;
      notes?: string;
      attachmentUrl?: string;
    },
    token: string
  ) =>
    request<{
      appointment: ServiceSubmission;
      emailNotification: EmailNotificationResult;
      cesscaEmailNotification: EmailNotificationResult;
    }>('/api/appointments', {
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

  listMedicines: () =>
    request<{ medicines: MedicineItem[] }>('/api/medicines', { cache: 'no-store' }),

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
    request<{ posts: PlumagePost[] }>('/api/plumage', { cache: 'no-store' }, token),

  createPlumagePost: (
    body: {
      postType: PlumagePost['postType'];
      title: string;
      content: string;
      imageUrl?: string;
      authorName?: string;
    },
    token: string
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
  ): Promise<{ url: string; mode: 'turso' }> => {
    if (file.size < 1 || file.size > MAX_UPLOAD_SIZE) {
      throw new Error('Choose a file that is smaller than or equal to 8 MB.');
    }

    const upload = await request<{ uploadId: string; chunkSize: number }>(
      '/api/upload',
      {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          fileSize: file.size,
          folder,
        }),
      },
      token
    );

    const chunkCount = Math.ceil(file.size / upload.chunkSize);
    for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex += 1) {
      const start = chunkIndex * upload.chunkSize;
      const chunk = await file.slice(start, start + upload.chunkSize).arrayBuffer();
      await request<{ stored: boolean }>(
        `/api/upload/${encodeURIComponent(upload.uploadId)}/${chunkIndex}`,
        {
          method: 'PUT',
          body: JSON.stringify({ base64Data: arrayBufferToBase64(chunk) }),
        },
        token
      );
    }

    return request<{ url: string; mode: 'turso' }>(
      `/api/upload/${encodeURIComponent(upload.uploadId)}/complete`,
      { method: 'POST' },
      token
    );
  },
};
