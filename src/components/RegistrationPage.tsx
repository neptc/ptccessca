import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import type { UserProfile } from '../types/portal';

interface RegistrationPageProps {
  inviteCode: string;
  onRegistered: (token: string, user: UserProfile) => void;
}

export function RegistrationPage({ inviteCode, onRegistered }: RegistrationPageProps) {
  const [inviteStatus, setInviteStatus] = useState<'checking' | 'available' | 'unavailable' | 'error'>('checking');
  const [inviteStatusError, setInviteStatusError] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [section, setSection] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [studentOrEmployeeId, setStudentOrEmployeeId] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setInviteStatus('checking');
    setInviteStatusError('');

    if (!/^[A-Za-z0-9_-]{40,50}$/.test(inviteCode)) {
      setInviteStatus('unavailable');
      return () => {
        active = false;
      };
    }

    api.isRegistrationInviteAvailable(null, inviteCode)
      .then(({ available }) => {
        if (active) setInviteStatus(available ? 'available' : 'unavailable');
      })
      .catch((statusError: unknown) => {
        if (!active) return;
        setInviteStatusError(
          statusError instanceof Error
            ? statusError.message
            : 'Could not verify this registration link. Try again later.'
        );
        setInviteStatus('error');
      });

    return () => {
      active = false;
    };
  }, [inviteCode]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await api.registerWithInvite({
        inviteCode,
        fullName,
        username,
        email,
        password,
        studentOrEmployeeId,
        section,
      });
      window.history.replaceState(null, '', '/');
      onRegistered(result.token, result.user);
    } catch (requestError) {
      setError((requestError as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#0A3933] px-4 py-10">
      <section className="w-full max-w-lg rounded-xl border border-stone-200 bg-white p-4 text-stone-900 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
          PTC CESSCA Portal
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold">Create your account</h1>
        <p className="mt-2 text-sm text-stone-600">
          This private invitation sets your role and department. It expires after one use or seven days.
        </p>

        {inviteStatus === 'checking' ? (
          <p className="mt-5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-700" role="status">
            Checking this registration link...
          </p>
        ) : inviteStatus === 'error' ? (
          <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            {inviteStatusError}
          </p>
        ) : inviteStatus === 'unavailable' ? (
          <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            This registration link is invalid, expired, or has already been used. Ask the Super Admin for a new link.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block text-sm font-medium text-stone-700">
              Full name
              <input
                autoComplete="name"
                required
                maxLength={160}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Username
              <input
                autoComplete="username"
                required
                maxLength={80}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Email
              <input
                type="email"
                autoComplete="email"
                required
                maxLength={160}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Section (for student accounts)
              <input
                maxLength={80}
                value={section}
                onChange={(event) => setSection(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Student or employee ID (optional)
              <input
                maxLength={64}
                value={studentOrEmployeeId}
                onChange={(event) => setStudentOrEmployeeId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Password (minimum 8 characters)
              <span className="relative mt-1 block">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 pr-12 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>
            <label className="block text-sm font-medium text-stone-700">
              Confirm password
              <span className="relative mt-1 block">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 pr-12 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((visible) => !visible)}
                  aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                  aria-pressed={showConfirmPassword}
                  className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                >
                  {showConfirmPassword
                    ? <EyeOff className="h-4 w-4" />
                    : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>
            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-emerald-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {submitting ? 'Creating account...' : 'Create account'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
