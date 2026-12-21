import { Lock } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { api } from '../lib/api';

interface AuthGateProps {
  configured: boolean;
  envManaged: boolean;
  onAuthenticated: () => void;
}

export function AuthGate({ configured, envManaged, onAuthenticated }: AuthGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSetup = !configured;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (isSetup) {
      if (password.trim().length < 8) {
        setError('Use at least 8 characters for your admin password.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password.trim()) {
      setError('Enter your admin password.');
      return;
    }

    setSubmitting(true);
    try {
      if (isSetup) {
        await api.setupAdmin(password);
      } else {
        await api.login(password);
      }
      setPassword('');
      setConfirmPassword('');
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-15 max-w-6xl items-center px-4 sm:px-6 lg:px-8">
          <span className="text-lg font-bold tracking-tight text-slate-900">ZeroHost</span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-emerald-700">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {isSetup ? 'Set up your ZeroHost panel' : 'Sign in to ZeroHost'}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              {isSetup
                ? 'Create an admin password to lock your self-hosted apps, databases, and environment variables. It is hashed and stored locally inside your own SQLite database.'
                : envManaged
                  ? 'Sign in with the admin password configured on your server environment.'
                  : 'Enter your admin password to manage your hosted apps, SQLite databases, and server settings.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-xs font-medium text-slate-700">
                {isSetup ? 'New admin password (min 8 chars)' : 'Admin password'}
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isSetup ? 'Create a strong password' : 'Enter admin password'}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
              />
            </div>

            {isSetup && (
              <div className="space-y-1.5">
                <label htmlFor="confirm-password" className="block text-xs font-medium text-slate-700">
                  Confirm admin password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter your password"
                  className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
                />
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="h-10 w-full rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              {submitting
                ? isSetup
                  ? 'Creating admin...'
                  : 'Signing in...'
                : isSetup
                  ? 'Create admin & open panel'
                  : 'Sign in'}
            </button>
          </form>

          <p className="border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
            Zero external accounts required. Runs locally on Node.js and SQLite at ₹0/month.
          </p>
        </div>
      </main>
    </div>
  );
}
