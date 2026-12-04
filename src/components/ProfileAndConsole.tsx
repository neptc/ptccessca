import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Eye, EyeOff, ImagePlus, KeyRound, LogOut, Trash2 } from 'lucide-react';
import { api, LIVE_REFRESH_INTERVAL_MS } from '../lib/api';
import { DEFAULT_MISSION_TEXT, DEFAULT_VISION_TEXT } from '../lib/siteDefaults';
import {
  ADMIN_DEPARTMENTS,
  INSTITUTIONAL_EMAIL_DOMAIN,
  isInstitutionalEmail,
  type AdminDepartment,
  type AppointmentStatus,
  type BootstrapStatus,
  type EmailNotificationResult,
  type ServiceSubmission,
  type SiteSettings,
  type UserProfile,
} from '../types/portal';

interface ProfileAndConsoleProps {
  user: UserProfile;
  token: string;
  bootstrapStatus: BootstrapStatus;
  siteSettings: SiteSettings;
  onProfileUpdated: (user: UserProfile) => void;
  onSiteSettingsUpdated: (settings: SiteSettings) => void;
  onSignOut: () => void;
}

type ConsoleTab = 'profile' | 'queue' | 'accounts' | 'site';

const ADMIN_ACCOUNT_SLOTS = 10;

export function ProfileAndConsole({
  user,
  token,
  bootstrapStatus,
  siteSettings,
  onProfileUpdated,
  onSiteSettingsUpdated,
  onSignOut,
}: ProfileAndConsoleProps) {
  const isSuperAdmin = user.role === 'super_admin';
  const isAdminOrSuper = user.role === 'admin' || user.role === 'super_admin';

  const [consoleTab, setConsoleTab] = useState<ConsoleTab>('profile');

  // Profile editor state
  const [fullName, setFullName] = useState(user.fullName);
  const [notificationEmail, setNotificationEmail] = useState(user.email);
  const [title, setTitle] = useState(user.title);
  const [studentOrEmployeeId, setStudentOrEmployeeId] = useState(user.studentOrEmployeeId);
  const [section, setSection] = useState(user.section);
  const [officeHours, setOfficeHours] = useState(user.officeHours);
  const [bio, setBio] = useState(user.bio);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [emailMsg, setEmailMsg] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  // Appointments state
  const [appointments, setAppointments] = useState<ServiceSubmission[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
  const dirtyAppointmentNotesRef = useRef(new Set<string>());
  const [statusEmailMessages, setStatusEmailMessages] = useState<Record<string, EmailNotificationResult>>({});

  // Super Admin Users state
  const [accounts, setAccounts] = useState<UserProfile[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [acctError, setAcctError] = useState('');
  const [acctMessage, setAcctMessage] = useState('');
  const [passwordResetAccount, setPasswordResetAccount] = useState<UserProfile | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showConfirmResetPassword, setShowConfirmResetPassword] = useState(false);
  const [resetPasswordError, setResetPasswordError] = useState('');
  const [resetPasswordSaving, setResetPasswordSaving] = useState(false);
  const [inviteRole, setInviteRole] = useState<'admin' | 'user'>('admin');
  const [inviteDepartment, setInviteDepartment] = useState<AdminDepartment>('Guidance');
  const [registrationInviteUrl, setRegistrationInviteUrl] = useState('');
  const [registrationInviteExpiresAt, setRegistrationInviteExpiresAt] = useState('');
  const [registrationInviteError, setRegistrationInviteError] = useState('');
  const [registrationInviteMessage, setRegistrationInviteMessage] = useState('');

  // Site settings state (Super Admin)
  const [bannerCaption, setBannerCaption] = useState(siteSettings.ptcBannerCaption);
  const [missionText, setMissionText] = useState(
    siteSettings.missionText || DEFAULT_MISSION_TEXT
  );
  const [visionText, setVisionText] = useState(
    siteSettings.visionText || DEFAULT_VISION_TEXT
  );
  const [siteMsg, setSiteMsg] = useState('');

  const departmentAdminAccounts = accounts
    .filter((account) => account.role === 'admin')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const superAdminAccounts = accounts.filter((account) => account.role === 'super_admin');

  useEffect(() => {
    setFullName(user.fullName);
    setNotificationEmail(user.email);
    setTitle(user.title);
    setStudentOrEmployeeId(user.studentOrEmployeeId);
    setSection(user.section);
    setOfficeHours(user.officeHours);
    setBio(user.bio);
    setAvatarUrl(user.avatarUrl);
  }, [user]);

  useEffect(() => {
    setBannerCaption(siteSettings.ptcBannerCaption);
    setMissionText(siteSettings.missionText || DEFAULT_MISSION_TEXT);
    setVisionText(siteSettings.visionText || DEFAULT_VISION_TEXT);
  }, [siteSettings]);

  useEffect(() => {
    if (!registrationInviteUrl) return;
    const inviteCode = registrationInviteUrl.split('#')[1];
    if (!inviteCode) return;

    let active = true;
    let checking = false;
    const checkInvite = async () => {
      if (checking) return;
      checking = true;
      try {
        const result = await api.isRegistrationInviteAvailable(token, inviteCode);
        if (active && !result.available) {
          setRegistrationInviteUrl('');
          setRegistrationInviteExpiresAt('');
          setRegistrationInviteMessage('This link was used or expired. Generate a new link when needed.');
        }
      } catch (error) {
        if (active) setRegistrationInviteError((error as Error).message);
      } finally {
        checking = false;
      }
    };

    void checkInvite();
    const intervalId = window.setInterval(
      () => void checkInvite(),
      LIVE_REFRESH_INTERVAL_MS
    );
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [registrationInviteUrl, token]);

  useEffect(() => {
    if (consoleTab !== 'queue') return;

    let active = true;
    let inFlight = false;
    let initialLoad = true;
    async function refreshAppointments() {
      if (inFlight) return;
      inFlight = true;
      try {
        const result = await api.listAppointments(token);
        if (!active) return;
        setAppointments(result.appointments);
        setEditingNotes((current) => {
          const next = { ...current };
          for (const appointment of result.appointments) {
            if (!dirtyAppointmentNotesRef.current.has(appointment.id)) {
              next[appointment.id] = appointment.adminNotes;
            }
          }
          return next;
        });
      } catch (error) {
        if (active) setProfileErr((error as Error).message);
      } finally {
        inFlight = false;
        if (active && initialLoad) {
          initialLoad = false;
          setLoadingQueue(false);
        }
      }
    }

    setLoadingQueue(true);
    void refreshAppointments();
    const intervalId = window.setInterval(
      () => void refreshAppointments(),
      LIVE_REFRESH_INTERVAL_MS
    );
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [consoleTab, token]);

  useEffect(() => {
    if (consoleTab !== 'accounts' || !isSuperAdmin) return;

    let active = true;
    let inFlight = false;
    let initialLoad = true;
    async function refreshAccounts() {
      if (inFlight) return;
      inFlight = true;
      try {
        const result = await api.listUsers(token);
        if (active) setAccounts(result.users);
      } catch (error) {
        if (active) setProfileErr((error as Error).message);
      } finally {
        inFlight = false;
        if (active && initialLoad) {
          initialLoad = false;
          setLoadingAccounts(false);
        }
      }
    }

    setLoadingAccounts(true);
    void refreshAccounts();
    const intervalId = window.setInterval(
      () => void refreshAccounts(),
      LIVE_REFRESH_INTERVAL_MS
    );
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [consoleTab, isSuperAdmin, token]);

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setProfileErr('');
    try {
      const uploaded = await api.uploadFile(token, file, 'avatars');
      setAvatarUrl(uploaded.url);
      const updated = await api.updateProfile(token, { avatarUrl: uploaded.url });
      onProfileUpdated(updated.user);
      setProfileMsg('Profile photo saved.');
    } catch (err) {
      setProfileErr((err as Error).message);
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    try {
      const res = await api.updateProfile(token, {
        fullName,
        title,
        studentOrEmployeeId,
        section,
        officeHours,
        bio,
        avatarUrl,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      onProfileUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setProfileMsg('Profile updated.');
    } catch (err) {
      setProfileErr((err as Error).message);
    }
  }

  async function handleSaveNotificationEmail() {
    setEmailMsg('');
    setEmailErr('');
    const normalizedEmail = notificationEmail.trim().toLowerCase();
    const emailIsValid =
      user.role === 'user'
        ? isInstitutionalEmail(normalizedEmail)
        : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);
    if (
      normalizedEmail.length > 254 ||
      !emailIsValid
    ) {
      setEmailErr(
        user.role === 'user'
          ? `Use your institutional email ending in @${INSTITUTIONAL_EMAIL_DOMAIN}.`
          : 'Enter a valid email address (maximum 254 characters).'
      );
      return;
    }

    setSavingEmail(true);
    try {
      const res = await api.updateProfile(token, { email: normalizedEmail });
      onProfileUpdated(res.user);
      setNotificationEmail(res.user.email);
      setAccounts((previous) =>
        previous.map((account) => (account.id === res.user.id ? res.user : account))
      );
      setEmailMsg('Notification and login email updated.');
    } catch (err) {
      setEmailErr((err as Error).message);
    } finally {
      setSavingEmail(false);
    }
  }

  async function handleUpdateAppointment(id: string, status: AppointmentStatus) {
    try {
      const res = await api.updateAppointment(token, id, {
        status,
        adminNotes: editingNotes[id] ?? '',
      });
      setAppointments((prev) => prev.map((a) => (a.id === id ? res.appointment : a)));
      dirtyAppointmentNotesRef.current.delete(id);
      setEditingNotes((prev) => ({ ...prev, [id]: res.appointment.adminNotes }));
      const emailNotification = res.emailNotification;
      if (emailNotification) {
        setStatusEmailMessages((prev) => ({ ...prev, [id]: emailNotification }));
      }
    } catch (err) {
      setProfileErr((err as Error).message);
    }
  }

  async function handleDeleteAccount(id: string) {
    setAcctError('');
    try {
      await api.deleteUserAccount(token, id);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setAcctError((err as Error).message);
    }
  }

  async function handleResetAccountPassword(event: FormEvent) {
    event.preventDefault();
    if (!passwordResetAccount) return;
    setResetPasswordError('');
    if (resetPassword.length < 8) {
      setResetPasswordError('Password must be at least 8 characters.');
      return;
    }
    if (resetPassword !== confirmResetPassword) {
      setResetPasswordError('Passwords do not match.');
      return;
    }

    setResetPasswordSaving(true);
    try {
      await api.resetUserPassword(token, passwordResetAccount.id, resetPassword);
      setAcctMessage(`Password updated for ${passwordResetAccount.fullName}.`);
      setPasswordResetAccount(null);
      setResetPassword('');
      setConfirmResetPassword('');
    } catch (err) {
      setResetPasswordError((err as Error).message);
    } finally {
      setResetPasswordSaving(false);
    }
  }

  async function handleCreateRegistrationInvite(e: FormEvent) {
    e.preventDefault();
    setRegistrationInviteError('');
    setRegistrationInviteMessage('');
    setRegistrationInviteUrl('');
    try {
      const result = await api.createRegistrationInvite(token, {
        role: inviteRole,
        department: inviteDepartment,
      });
      setRegistrationInviteUrl(`${window.location.origin}/register#${result.inviteCode}`);
      setRegistrationInviteExpiresAt(result.expiresAt);
    } catch (err) {
      setRegistrationInviteError((err as Error).message);
    }
  }

  async function handleBannerUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSiteMsg('');
    try {
      const uploaded = await api.uploadFile(token, file, 'ptc-banner');
      const res = await api.saveSiteSettings(token, { ptcBannerUrl: uploaded.url });
      onSiteSettingsUpdated(res.settings);
      setSiteMsg('PTC Banner Picture updated.');
    } catch (err) {
      setSiteMsg((err as Error).message);
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveSiteSettings(e: FormEvent) {
    e.preventDefault();
    setSiteMsg('');
    try {
      const res = await api.saveSiteSettings(token, {
        ptcBannerCaption: bannerCaption,
        missionText,
        visionText,
      });
      onSiteSettingsUpdated(res.settings);
      setSiteMsg('Site Mission, Vision, and Banner caption saved.');
    } catch (err) {
      setSiteMsg((err as Error).message);
    }
  }

  const filteredAppointments =
    deptFilter === 'All'
      ? appointments
      : appointments.filter((a) => a.department === deptFilter);

  const roleLabel =
    user.role === 'super_admin'
      ? 'CESSCA Super Admin'
      : user.role === 'admin'
        ? `${user.department} Admin`
        : 'PTC User';

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Identity Header Banner */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex min-w-0 items-center gap-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={user.fullName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border border-stone-200 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-emerald-900 text-white flex items-center justify-center font-display text-2xl font-semibold shrink-0">
              {user.fullName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="break-words text-xs font-medium text-stone-500">
              {roleLabel} · <span className="break-all">{user.email}</span>
            </p>
            <h2 className="break-words font-display text-2xl sm:text-3xl font-semibold text-stone-900 mt-0.5">
              {user.fullName}
            </h2>
            <p className="text-xs text-stone-600 mt-1">
              {user.title || roleLabel}
              {user.officeHours ? ` · ${user.officeHours}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-lg">
            <div className="flex w-max items-center gap-1 rounded-lg bg-stone-100 p-1">
              <button
                type="button"
                onClick={() => setConsoleTab('profile')}
                className={`min-h-11 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  consoleTab === 'profile'
                    ? 'bg-white text-stone-900 border border-stone-200'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Profile
              </button>
              <button
                type="button"
                onClick={() => setConsoleTab('queue')}
                className={`min-h-11 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  consoleTab === 'queue'
                    ? 'bg-white text-stone-900 border border-stone-200'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {isAdminOrSuper ? 'Service Queue' : 'My Appointments'}
              </button>
              {isSuperAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => setConsoleTab('accounts')}
                    className={`min-h-11 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      consoleTab === 'accounts'
                        ? 'bg-white text-stone-900 border border-stone-200'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Accounts &amp; Invitations
                  </button>
                  <button
                    type="button"
                    onClick={() => setConsoleTab('site')}
                    className={`min-h-11 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      consoleTab === 'site'
                        ? 'bg-white text-stone-900 border border-stone-200'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    PTC Media &amp; Charter
                  </button>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Profile Editor */}
      {consoleTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200">
            <div>
              <h3 className="font-display text-xl font-semibold text-stone-900">
                Account Profile Details
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Update your profile photo, official title, office hours, and credentials.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-stone-800 bg-stone-100 border border-stone-200 rounded-lg cursor-pointer hover:bg-stone-200 transition-colors shrink-0">
              <ImagePlus className="w-4 h-4" />
              <span>{uploadingAvatar ? 'Uploading...' : 'Upload Profile Picture'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarUpload}
                disabled={uploadingAvatar}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Official Title / Designation
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Guidance Counselor, CESSCA Director"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Student or Employee ID
              </label>
              <input
                type="text"
                value={studentOrEmployeeId}
                onChange={(e) => setStudentOrEmployeeId(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Section
              </label>
              <input
                type="text"
                maxLength={80}
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Office / Consultation Hours
              </label>
              <input
                type="text"
                value={officeHours}
                onChange={(e) => setOfficeHours(e.target.value)}
                placeholder="Mon–Fri, 8:00 AM – 5:00 PM"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          <div className="rounded-lg border border-stone-200 bg-stone-50 p-4">
            <label className="block text-xs font-medium text-stone-700 mb-1.5" htmlFor="notification-email">
              {user.role === 'user' ? 'Institutional Gmail' : 'Notification and login email'}
            </label>
            <p className="mb-3 text-xs text-stone-500">
              {user.role === 'user'
                ? `Use your PTC institutional email ending in @${INSTITUTIONAL_EMAIL_DOMAIN}.`
                : isSuperAdmin
                ? 'New request alerts and account login use this email address.'
                : 'Use this email address to sign in. New request alerts go to the CESSCA Super Admin.'}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="notification-email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                placeholder={user.role === 'user' ? `name@${INSTITUTIONAL_EMAIL_DOMAIN}` : undefined}
                value={notificationEmail}
                onChange={(event) => setNotificationEmail(event.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => void handleSaveNotificationEmail()}
                disabled={savingEmail || notificationEmail.trim().toLowerCase() === user.email.toLowerCase()}
                className="min-h-11 rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingEmail ? 'Saving email...' : 'Save Notification Email'}
              </button>
            </div>
            {emailMsg && <p className="mt-2 text-xs font-medium text-emerald-900" role="status">{emailMsg}</p>}
            {emailErr && <p className="mt-2 text-xs text-red-700" role="alert">{emailErr}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              Bio / Office Note
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
            />
          </div>

          <div className="pt-4 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Current Password (only to change password)
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                New Password (min. 6 characters)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          {profileMsg && <p className="text-xs text-emerald-900 font-medium">{profileMsg}</p>}
          {profileErr && <p className="text-xs text-red-700">{profileErr}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 transition-colors"
            >
              Save Profile Changes
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Appointments & Submissions Queue */}
      {consoleTab === 'queue' && (
        <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200">
            <div>
              <h3 className="font-display text-xl font-semibold text-stone-900">
                {isAdminOrSuper ? 'Service Requests & Appointments Queue' : 'My Submitted Appointments'}
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                {isSuperAdmin
                  ? 'Viewing all PTC CESSCA, Sports, Culture, and Organization submissions.'
                  : user.role === 'admin'
                    ? `Filtered for ${user.department}.`
                    : 'Track status updates on your submitted appointments and registrations.'}
              </p>
            </div>
            {isSuperAdmin && (
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                {ADMIN_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Departments' : d}
                  </option>
                ))}
              </select>
            )}
          </div>

          {profileErr && (
            <p className="text-sm text-red-700" role="alert">
              {profileErr}
            </p>
          )}

          {loadingQueue ? (
            <p className="text-xs text-stone-500 py-6">Loading submissions...</p>
          ) : filteredAppointments.length === 0 ? (
            <p className="text-sm text-stone-500 py-6">
              No appointments or submissions recorded yet.
            </p>
          ) : (
            <div className="space-y-4">
              {filteredAppointments.map((apt) => (
                <div
                  key={apt.id}
                  className="p-4 border border-stone-200 rounded-lg space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs text-stone-500">
                      <span className="font-mono tabular-nums font-semibold text-stone-900">
                        {apt.referenceCode}
                      </span>
                      <span className="mx-1.5">·</span>
                      <span>{apt.department}</span>
                      <span className="mx-1.5">·</span>
                      <span>{new Date(apt.createdAt).toLocaleString()}</span>
                    </div>
                    <span className="text-xs font-semibold text-stone-900">
                      Status: {apt.status}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-stone-900">
                      {apt.serviceName}
                      {apt.subOption ? ` — ${apt.subOption}` : ''}
                      {apt.counselorName ? ` (${apt.counselorName})` : ''}
                    </h4>
                    <p className="text-xs text-stone-600 mt-1">
                      Applicant: {apt.applicantName} ({apt.applicantEmail})
                      {apt.studentId ? ` · ID: ${apt.studentId}` : ''}
                      {apt.applicantSection ? ` · Section: ${apt.applicantSection}` : ''}
                      {apt.preferredDate ? ` · Schedule: ${apt.preferredDate} ${apt.preferredTime}` : ''}
                    </p>
                    {apt.submittedByName && (
                      <p className="mt-1 text-xs font-medium text-emerald-800">
                        Submitted by admin: {apt.submittedByName}
                      </p>
                    )}
                    {apt.notes && (
                      <p className="text-xs text-stone-700 mt-2 bg-stone-50 p-2.5 rounded border border-stone-200">
                        {apt.notes}
                      </p>
                    )}
                    {apt.attachmentUrl && (
                      <a
                        href={apt.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block mt-2 text-xs font-medium text-emerald-900 underline"
                      >
                        View Attached Document
                      </a>
                    )}
                  </div>

                  {isAdminOrSuper ? (
                    <>
                      <div className="pt-2 border-t border-stone-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={editingNotes[apt.id] ?? ''}
                          onChange={(e) => {
                            dirtyAppointmentNotesRef.current.add(apt.id);
                            setEditingNotes((prev) => ({ ...prev, [apt.id]: e.target.value }))
                          }}
                          placeholder="Add office / counselor remarks..."
                          className="flex-1 px-3 py-1.5 text-xs border border-stone-300 rounded-lg"
                        />
                        <select
                          value={apt.status}
                          onChange={(e) =>
                            handleUpdateAppointment(apt.id, e.target.value as AppointmentStatus)
                          }
                          className="px-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg font-medium"
                        >
                          <option value="Pending">Pending</option>
                          <option value="Approved">Approved</option>
                          <option value="Scheduled">Scheduled</option>
                          <option value="Completed">Completed</option>
                          <option value="Declined">Declined</option>
                        </select>
                      </div>
                      {statusEmailMessages[apt.id] && (
                        <p
                          className={`text-xs ${statusEmailMessages[apt.id].sent ? 'text-emerald-800' : 'text-amber-800'}`}
                          role="status"
                        >
                          {statusEmailMessages[apt.id].message}
                        </p>
                      )}
                    </>
                  ) : (
                    apt.adminNotes && (
                      <p className="text-xs text-emerald-950 bg-emerald-50 border border-emerald-200 rounded p-2.5">
                        Office Remarks: {apt.adminNotes}
                      </p>
                    )
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Super Admin Accounts & Registration Invitations */}
      {consoleTab === 'accounts' && isSuperAdmin && (
        <div className="space-y-6">
          {profileErr && (
            <p className="text-sm text-red-700" role="alert">
              {profileErr}
            </p>
          )}
          {acctError && (
            <p className="text-sm text-red-700" role="alert">
              {acctError}
            </p>
          )}
          {acctMessage && (
            <p className="text-sm text-emerald-800" role="status">
              {acctMessage}
            </p>
          )}
          <form
            onSubmit={handleCreateRegistrationInvite}
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 space-y-4"
          >
            <div>
              <h3 className="font-display text-xl font-semibold text-stone-900">
                Create a Private Registration Link
              </h3>
              <p className="mt-1 text-xs text-stone-600">
                The link works once and expires in 7 days. Share it privately with the intended person.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-stone-700">
                Account role
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'admin' | 'user')}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="admin">Department Admin</option>
                  <option value="user">User / Student</option>
                </select>
              </label>
              {inviteRole === 'admin' && (
                <label className="block text-xs font-medium text-stone-700">
                  Assigned department
                  <select
                    value={inviteDepartment}
                    onChange={(e) => setInviteDepartment(e.target.value as AdminDepartment)}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    {ADMIN_DEPARTMENTS.filter((department) => department !== 'All').map((department) => (
                      <option key={department} value={department}>
                        {department}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {registrationInviteError && (
              <p className="text-sm text-red-700" role="alert">{registrationInviteError}</p>
            )}
            {registrationInviteMessage && (
              <p className="text-sm text-emerald-800" role="status">{registrationInviteMessage}</p>
            )}
            <button
              type="submit"
              className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Generate single-use link
            </button>
            {registrationInviteUrl && (
              <div>
                <label className="block text-xs font-medium text-stone-700">
                  Private registration link (expires {new Date(registrationInviteExpiresAt).toLocaleString()})
                  <input
                    readOnly
                    value={registrationInviteUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <p className="mt-1 text-xs text-stone-600">
                  Copy this link now; the invitation code is stored only as a hash and cannot be shown again.
                </p>
              </div>
            )}
          </form>
          <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-stone-900">
                  Administrator Profile Slots
                </h3>
                <p className="text-xs text-stone-500 mt-1">
                  10 Department Admin profiles and one separate CESSCA Super Admin profile.
                </p>
              </div>
              <p className="text-sm font-semibold text-stone-700">
                {departmentAdminAccounts.length}/{ADMIN_ACCOUNT_SLOTS} Admin · {superAdminAccounts.length}/1 Super Admin
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Array.from({ length: ADMIN_ACCOUNT_SLOTS }, (_, index) => {
                const account = departmentAdminAccounts[index];
                return (
                  <div
                    key={`admin-slot-${index}`}
                    className="min-w-0 rounded-lg border border-stone-200 bg-stone-50 p-3"
                  >
                    <p className="text-xs font-semibold text-stone-500">
                      Admin Profile {String(index + 1).padStart(2, '0')}
                    </p>
                    {account ? (
                      <>
                        <p className="mt-1 truncate text-sm font-semibold text-stone-900">
                          {account.fullName}
                        </p>
                        <p className="truncate text-xs text-stone-600">
                          {account.department} · {account.email}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-sm text-stone-500">Available</p>
                    )}
                  </div>
                );
              })}
              <div className="min-w-0 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-xs font-semibold text-emerald-900">
                  CESSCA Super Admin Profile
                </p>
                {superAdminAccounts[0] ? (
                  <>
                    <p className="mt-1 truncate text-sm font-semibold text-stone-900">
                      {superAdminAccounts[0].fullName}
                    </p>
                    <p className="truncate text-xs text-stone-600">
                      {superAdminAccounts[0].email}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-stone-500">Available</p>
                )}
              </div>
            </div>
            {(departmentAdminAccounts.length > ADMIN_ACCOUNT_SLOTS || superAdminAccounts.length > 1) && (
              <p className="mt-3 text-xs text-red-700" role="alert">
                More administrator accounts exist than the 10 Admin + 1 Super Admin profile slots.
              </p>
            )}
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6">
            <h3 className="font-display text-xl font-semibold text-stone-900 mb-4">
              Registered Accounts Directory
            </h3>
            {loadingAccounts ? (
              <p className="text-xs text-stone-500">Loading accounts...</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-xs text-stone-500">
                      <th className="py-2 pr-4 font-medium">Name</th>
                      <th className="py-2 pr-4 font-medium">Username</th>
                      <th className="py-2 pr-4 font-medium">Role</th>
                      <th className="py-2 pr-4 font-medium">Department</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((acct) => (
                      <tr key={acct.id} className="border-b border-stone-100">
                        <td className="py-2.5 pr-4 font-medium text-stone-900">
                          {acct.fullName}
                          <div className="text-xs text-stone-500 font-normal">{acct.email}</div>
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-xs text-stone-700">
                          {acct.username}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-stone-700">
                          {acct.role === 'super_admin'
                            ? 'Super Admin'
                            : acct.role === 'admin'
                              ? 'Admin'
                              : 'User'}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-stone-700">{acct.department}</td>
                        <td className="py-2.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {acct.role !== 'super_admin' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPasswordResetAccount(acct);
                                  setResetPassword('');
                                  setConfirmResetPassword('');
                                  setResetPasswordError('');
                                  setAcctMessage('');
                                  setShowResetPassword(false);
                                  setShowConfirmResetPassword(false);
                                }}
                                aria-label={`Change password for ${acct.fullName}`}
                                title="Change password"
                                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-emerald-900"
                              >
                                <KeyRound className="w-4 h-4" />
                              </button>
                            )}
                            {acct.id !== user.id && (
                              <button
                                type="button"
                                onClick={() => handleDeleteAccount(acct.id)}
                                aria-label={`Delete ${acct.fullName}`}
                                title="Delete account"
                                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <p className="text-xs text-stone-500">
            Account records and uploaded media are stored in Turso Cloud.
          </p>

          {passwordResetAccount && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-account-password-title"
            >
              <form
                onSubmit={handleResetAccountPassword}
                className="w-full max-w-md space-y-4 rounded-xl border border-stone-200 bg-white p-5 text-stone-900 sm:p-6"
              >
                <div>
                  <h3 id="reset-account-password-title" className="font-display text-xl font-semibold">
                    Change account password
                  </h3>
                  <p className="mt-1 break-words text-sm text-stone-600">
                    Set a new password for {passwordResetAccount.fullName}.
                  </p>
                </div>

                <label className="block text-sm font-medium text-stone-700">
                  New password (minimum 8 characters)
                  <span className="relative mt-1 block">
                    <input
                      type={showResetPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={resetPassword}
                      onChange={(event) => setResetPassword(event.target.value)}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 pr-12 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((visible) => !visible)}
                      aria-label={showResetPassword ? 'Hide new password' : 'Show new password'}
                      aria-pressed={showResetPassword}
                      className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                    >
                      {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>

                <label className="block text-sm font-medium text-stone-700">
                  Confirm new password
                  <span className="relative mt-1 block">
                    <input
                      type={showConfirmResetPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={confirmResetPassword}
                      onChange={(event) => setConfirmResetPassword(event.target.value)}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 pr-12 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmResetPassword((visible) => !visible)}
                      aria-label={showConfirmResetPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                      aria-pressed={showConfirmResetPassword}
                      className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                    >
                      {showConfirmResetPassword
                        ? <EyeOff className="h-4 w-4" />
                        : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                </label>

                {resetPasswordError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
                    {resetPasswordError}
                  </p>
                )}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setPasswordResetAccount(null)}
                    disabled={resetPasswordSaving}
                    className="min-h-11 rounded-lg border border-stone-300 px-4 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetPasswordSaving}
                    className="min-h-11 rounded-lg bg-emerald-900 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {resetPasswordSaving ? 'Saving password...' : 'Save new password'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Super Admin Media & Charter */}
      {consoleTab === 'site' && isSuperAdmin && (
        <form
          onSubmit={handleSaveSiteSettings}
          className="bg-white border border-stone-200 rounded-xl p-4 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200">
            <div>
              <h3 className="font-display text-xl font-semibold text-stone-900">
                PTC Picture &amp; Institutional Charter
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Upload the official PTC Picture for the homepage and manage PTC’s Mission &amp; Vision.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg cursor-pointer hover:bg-emerald-800 shrink-0">
              <ImagePlus className="w-4 h-4" />
              <span>Upload PTC Banner Picture</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleBannerUpload}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              PTC Banner Sub-caption (Optional)
            </label>
            <input
              type="text"
              value={bannerCaption}
              onChange={(e) => setBannerCaption(e.target.value)}
              placeholder="e.g. Pateros Technological College — Main Campus"
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Mission Statement
              </label>
              <textarea
                rows={5}
                value={missionText}
                onChange={(e) => setMissionText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Vision Statement
              </label>
              <textarea
                rows={5}
                value={visionText}
                onChange={(e) => setVisionText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          {siteMsg && <p className="text-xs text-emerald-900 font-medium">{siteMsg}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
            >
              Save Media &amp; Charter
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
