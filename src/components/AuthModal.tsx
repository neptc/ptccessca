import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import type { BootstrapStatus, UserProfile } from '../types/portal';

interface AuthModalProps {
  open: boolean;
  bootstrapStatus: BootstrapStatus;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserProfile) => void;
}

type AuthMode = 'login' | 'register' | 'claim_super_admin';

export function AuthModal({
  open,
  bootstrapStatus,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(
    bootstrapStatus.hasSuperAdmin ? 'login' : 'claim_super_admin'
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [title, setTitle] = useState('CESSCA Super Administrator');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ identifier, password });
        onAuthenticated(res.token, res.user);
      } else if (mode === 'register') {
        const res = await api.registerUser({
          fullName,
          username,
          email,
          password,
          studentOrEmployeeId: studentId,
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await api.claimSuperAdmin({
          fullName,
          username,
          email,
          password,
          title,
        });
        onAuthenticated(res.token, res.user);
      }
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-stone-200 rounded-xl p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-stone-200">
          <div>
            <p className="text-xs font-medium text-stone-500">
              Pateros Technological College · CESSCA
            </p>
            <h2 id="auth-modal-title" className="font-display text-2xl font-semibold text-stone-900 mt-0.5">
              {mode === 'login' && 'Portal Sign In'}
              {mode === 'register' && 'Student & User Registration'}
              {mode === 'claim_super_admin' && 'Claim CESSCA Super Admin'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 text-stone-500 hover:text-stone-900 rounded-lg hover:bg-stone-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg mt-4">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white text-stone-900 border border-stone-200'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-white text-stone-900 border border-stone-200'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            User Sign Up
          </button>
          {!bootstrapStatus.hasSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                setMode('claim_super_admin');
                setError('');
              }}
              className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'claim_super_admin'
                  ? 'bg-white text-stone-900 border border-stone-200'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Super Admin Setup
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'claim_super_admin' && (
            <p className="text-xs leading-relaxed text-stone-600 bg-stone-50 border border-stone-200 rounded-lg p-3">
              First-run setup: Create the official CESSCA Super Admin account. Once claimed, this setup locks and additional department admins can be created from the Super Admin profile.
            </p>
          )}

          {mode === 'login' ? (
            <>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Email or Username
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="username or @paterostechnologicalcollege.edu.ph"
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
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Juan Dela Cruz"
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ptc_username"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                  />
                </div>
                {mode === 'register' ? (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Student ID (Optional)
                    </label>
                    <input
                      type="text"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="2026-0001"
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Official Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="CESSCA Super Admin"
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@paterostechnologicalcollege.edu.ph"
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Password {mode === 'claim_super_admin' ? '(min. 8 characters)' : '(min. 6 characters)'}
                </label>
                <input
                  type="password"
                  required
                  minLength={mode === 'claim_super_admin' ? 8 : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a secure password"
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                />
              </div>
            </>
          )}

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
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In to PTC CESSCA'
                : mode === 'register'
                  ? 'Create User Account'
                  : 'Create CESSCA Super Admin'}
          </button>
        </form>
      </div>
    </div>
  );
}
