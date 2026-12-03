import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { api, LIVE_REFRESH_INTERVAL_MS } from '../lib/api';
import type { UserProfile } from '../types/portal';

const ADMIN_LOGIN_SLOTS: Array<{
  label: string;
  departments: UserProfile['department'][];
}> = [
  { label: 'Admission Center Admin', departments: ['Admission Center'] },
  { label: 'Scholarship Program Admin', departments: ['Scholarship Program'] },
  { label: 'Guidance Admin', departments: ['Guidance'] },
  { label: 'Discipline Admin', departments: ['Discipline'] },
  { label: 'Alumni Center Admin', departments: ['Alumni Center'] },
  { label: 'Clinic Center Admin', departments: ['Clinic Center'] },
  { label: 'Good Moral Admin', departments: ['Good Moral'] },
  { label: 'Sports Admin', departments: ['Sports'] },
  { label: 'Culture and the Arts Admin', departments: ['Culture and the Arts'] },
  {
    label: 'Other Services (Organizations) Admin',
    departments: ['Organizations', 'SSC', 'JPCS', 'Plumage'],
  },
];

interface AuthModalProps {
  open: boolean;
  hasSuperAdmin: boolean;
  bootstrapLoading: boolean;
  bootstrapError: string;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserProfile) => void;
}

export function AuthModal({
  open,
  hasSuperAdmin,
  bootstrapLoading,
  bootstrapError,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [setupFullName, setSetupFullName] = useState('');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupPasswordConfirmation, setSetupPasswordConfirmation] = useState('');
  const [error, setError] = useState('');
  const [profiles, setProfiles] = useState<
    Array<Pick<UserProfile, 'fullName' | 'role' | 'department'>>
  >([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profilesError, setProfilesError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !hasSuperAdmin) return;
    let active = true;
    let inFlight = false;
    let initialLoad = true;
    setProfilesLoading(true);
    setProfilesError('');
    async function refreshProfiles() {
      if (inFlight) return;
      inFlight = true;
      try {
        const result = await api.listLoginProfiles();
        if (active) {
          setProfiles(result.profiles);
          setProfilesError('');
        }
      } catch (error) {
        if (active) {
          setProfilesError(
            error instanceof Error ? error.message : 'Could not load admin profiles.'
          );
        }
      } finally {
        inFlight = false;
        if (active && initialLoad) {
          initialLoad = false;
          setProfilesLoading(false);
        }
      }
    }

    void refreshProfiles();
    const intervalId = window.setInterval(
      () => void refreshProfiles(),
      LIVE_REFRESH_INTERVAL_MS
    );

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [open, hasSuperAdmin]);

  if (!open) return null;

  const adminProfiles = profiles.filter((profile) => profile.role === 'admin');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.login({ identifier, password });
      onAuthenticated(res.token, res.user);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateSuperAdmin(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (setupPassword !== setupPasswordConfirmation) {
      setError('The passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.claimSuperAdmin({
        fullName: setupFullName,
        username: setupUsername,
        email: setupEmail,
        password: setupPassword,
      });
      onAuthenticated(result.token, result.user);
      onClose();
    } catch (requestError) {
      setError((requestError as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Portal account access"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white border border-stone-200 rounded-xl p-4 sm:p-7">
        <div className="flex justify-end pb-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login dialog"
            className="p-2 text-stone-500 hover:text-stone-900 rounded-lg hover:bg-stone-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {bootstrapLoading ? (
          <p className="mt-5 text-sm text-stone-600">Checking CESSCA account setup...</p>
        ) : bootstrapError ? (
          <p className="mt-5 text-sm text-red-700" role="alert">
            Could not check CESSCA account setup: {bootstrapError} Reload the page and try again.
          </p>
        ) : !hasSuperAdmin ? (
          <form onSubmit={handleCreateSuperAdmin} className="mt-5 space-y-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-stone-900">
                Set up the CESSCA account
              </h2>
              <p className="mt-1 text-xs text-stone-600">
                This first account becomes the CESSCA Super Admin. Setup closes after it is created.
              </p>
            </div>
            <label className="block text-xs font-medium text-stone-700">
              Full name
              <input
                autoComplete="name"
                required
                maxLength={160}
                value={setupFullName}
                onChange={(event) => setSetupFullName(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-stone-700">
              Username
              <input
                autoComplete="username"
                required
                maxLength={80}
                value={setupUsername}
                onChange={(event) => setSetupUsername(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-stone-700">
              Email
              <input
                type="email"
                autoComplete="email"
                required
                maxLength={160}
                value={setupEmail}
                onChange={(event) => setSetupEmail(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-stone-700">
              Password (minimum 8 characters)
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={setupPassword}
                onChange={(event) => setSetupPassword(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-stone-700">
              Confirm password
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={setupPasswordConfirmation}
                onChange={(event) => setSetupPasswordConfirmation(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>

            {error && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Creating account...' : 'Create CESSCA account'}
            </button>
          </form>
        ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              Email or Username
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Username or email address"
              className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
          >
            {submitting ? 'Please wait...' : 'Login'}
          </button>
        </form>
        )}

        {!bootstrapLoading && !bootstrapError && hasSuperAdmin && (
        <section className="mt-5 border-t border-stone-200 pt-4" aria-label="Administrator profiles">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-stone-900">
              Admin Login Profiles
            </h3>
            <span className="text-xs text-stone-500">10 Admin · 1 CESSCA Super Admin</span>
          </div>
          <p className="mb-3 text-xs text-stone-600">
            Enter your own username and password above. Profiles are listed for reference only.
          </p>
          {profilesError && (
            <p className="mb-2 text-xs text-red-700" role="alert">
              {profilesError}
            </p>
          )}
          <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
            <div className="rounded-md bg-emerald-50 px-3 py-2">
              <span className="text-xs font-semibold text-emerald-900">
                CESSCA Super Admin
              </span>
            </div>
            {ADMIN_LOGIN_SLOTS.map((slot) => {
              const profile = adminProfiles.find((item) =>
                slot.departments.includes(item.department)
              );
              return (
                <div
                  key={slot.label}
                  className="flex items-center justify-between gap-3 rounded-md bg-stone-50 px-3 py-2"
                >
                  <span className="text-xs font-medium text-stone-700">
                    {slot.label}
                  </span>
                  <span className="truncate text-right text-xs text-stone-600">
                    {profilesLoading ? 'Loading...' : profile?.fullName ?? 'Available'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
        )}
      </div>
    </div>
  );
}
