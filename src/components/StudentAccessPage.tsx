import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import ptcLogo from '../images/ptc logo.png';
import { TopBar } from './TopBar';
import {
  INSTITUTIONAL_EMAIL_DOMAIN,
  isInstitutionalEmail,
  type EmailNotificationResult,
  type UserProfile,
} from '../types/portal';

interface StudentAccessPageProps {
  onOpenLogin: () => void;
  onRegistered: (
    token: string,
    user: UserProfile,
    emailNotification: EmailNotificationResult
  ) => void;
}

export function StudentAccessPage({
  onOpenLogin,
  onRegistered,
}: StudentAccessPageProps) {
  const [fullName, setFullName] = useState('');
  const [section, setSection] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!isInstitutionalEmail(email)) {
      setError(`Use your institutional email ending in @${INSTITUTIONAL_EMAIL_DOMAIN}.`);
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.registerStudent({
        fullName,
        section,
        email,
        studentOrEmployeeId: studentId,
        password,
      });
      onRegistered(result.token, result.user, result.emailNotification);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to register.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0A3933]">
      <TopBar
        activeTab="homepage"
        onSelectTab={() => {}}
        user={null}
        onOpenAuth={onOpenLogin}
        onSignOut={() => {}}
        showLoginButton={false}
      />
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12">
      <section className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="grid md:grid-cols-[0.85fr_1.15fr]">
          <div className="flex flex-col justify-between bg-[#0A3933] p-6 text-white sm:p-10">
            <div>
              <img
                src={ptcLogo}
                alt="Pateros Technological College logo"
                className="h-16 w-16 rounded-full bg-white object-contain p-1"
              />
              <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-100">
                Pateros Technological College
              </p>
              <h1 className="mt-3 font-display text-3xl font-semibold leading-tight sm:text-4xl">
                Student Registration and Login
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-emerald-50">
                Register or sign in to access student services, submit applications, and track request updates.
              </p>
            </div>
            <div className="mt-10 border-t border-white/20 pt-6">
              <p className="text-sm font-semibold">Already have an account?</p>
              <button
                type="button"
                onClick={onOpenLogin}
                className="mt-3 min-h-11 rounded-lg border border-white/70 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white hover:text-[#0A3933]"
              >
                Login as Student or Admin
              </button>
            </div>
          </div>

          <div className="p-5 text-stone-900 sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
              Create a student account
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold">Student Registration</h2>
            <p className="mt-2 text-sm text-stone-600">
              Use your institutional email. Your registered details will be filled in automatically when you apply.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <label className="block text-sm font-medium text-stone-700">
                Full Name
                <input
                  autoComplete="name"
                  required
                  maxLength={160}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-900 focus:outline-none"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-stone-700">
                  Section
                  <input
                    required
                    maxLength={80}
                    value={section}
                    onChange={(event) => setSection(event.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-900 focus:outline-none"
                  />
                </label>
                <label className="block text-sm font-medium text-stone-700">
                  Student ID #
                  <input
                    required
                    maxLength={64}
                    value={studentId}
                    onChange={(event) => setStudentId(event.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-900 focus:outline-none"
                  />
                </label>
              </div>
              <label className="block text-sm font-medium text-stone-700">
                Institutional Gmail
                <input
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={`name@${INSTITUTIONAL_EMAIL_DOMAIN}`}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-900 focus:outline-none"
                />
              </label>
              <label className="block text-sm font-medium text-stone-700">
                Password (minimum 8 characters)
                <span className="relative mt-1.5 block">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="min-h-11 w-full rounded-lg border border-stone-300 px-3 py-2 pr-12 text-sm focus:border-emerald-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-stone-500 hover:bg-stone-100"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </span>
              </label>
              <label className="block text-sm font-medium text-stone-700">
                Confirm Password
                <span className="relative mt-1.5 block">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="min-h-11 w-full rounded-lg border border-stone-300 px-3 py-2 pr-12 text-sm focus:border-emerald-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((visible) => !visible)}
                    aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                    className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-stone-500 hover:bg-stone-100"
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
                className="min-h-11 w-full rounded-lg bg-emerald-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
              >
                {submitting ? 'Creating account...' : 'Register and Continue'}
              </button>
            </form>
          </div>
        </div>
      </section>
      </main>
    </div>
  );
}
