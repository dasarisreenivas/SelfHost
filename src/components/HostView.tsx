import { LogOut } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { api, formatBytes, formatUptime } from '../lib/api';
import type { SystemInfo } from '../types';
import { CopyButton } from './CopyButton';

interface HostViewProps {
  system: SystemInfo | null;
  envManaged: boolean;
  onLogout: () => Promise<void>;
}

const DOCKER_RUN_CMD = `docker compose up -d --build
# ZeroHost panel now listens on http://127.0.0.1:3000`;

const TAILSCALE_CMD = `curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
sudo tailscale funnel --bg 3000`;

const BACKUP_CMD = `docker cp zerohost-panel:/app/data ./zerohost-backup-$(date +%F)`;

export function HostView({ system, envManaged, onLogout }: HostViewProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const usedMemoryBytes = system ? Math.max(0, system.totalMemoryBytes - system.freeMemoryBytes) : 0;
  const usedMemoryPct =
    system && system.totalMemoryBytes > 0
      ? Math.round((usedMemoryBytes / system.totalMemoryBytes) * 100)
      : 0;

  const handlePasswordChange = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    if (newPassword.trim().length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setFeedback('Admin password updated and other sessions cleared.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-6">
        <div>
          <p className="text-sm font-medium text-emerald-800">Server status &amp; self-install</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Host machine &amp; security
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Live metrics read directly from the Node.js host running this ZeroHost control panel, plus exact commands to self-host this software anywhere for ₹0.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </section>

      {system && (
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Hardware &amp; runtime</h2>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Hostname</dt>
                <dd className="font-mono text-xs text-slate-900 truncate">{system.hostname}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Operating system</dt>
                <dd className="font-mono text-xs text-slate-900">{system.platform}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Architecture &amp; CPUs</dt>
                <dd className="font-mono text-xs text-slate-900 tabular-nums">
                  {system.arch} · {system.cpuCores} cores
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Node.js runtime</dt>
                <dd className="font-mono text-xs text-slate-900">{system.nodeVersion}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Host uptime</dt>
                <dd className="font-mono text-xs text-slate-900 tabular-nums">
                  {formatUptime(system.uptimeSeconds)}
                </dd>
              </div>
              <div className="py-2.5 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Memory usage</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {formatBytes(usedMemoryBytes)} / {formatBytes(system.totalMemoryBytes)} ({usedMemoryPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-emerald-700 origin-left"
                    style={{ transform: `scaleX(${usedMemoryPct / 100})` }}
                  />
                </div>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Admin access &amp; storage</h2>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Control-plane data directory</dt>
                <dd className="font-mono text-slate-800 truncate max-w-[240px]" title={system.dataDir}>
                  {system.dataDir}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Total app SQLite size</dt>
                <dd className="font-mono text-slate-900 tabular-nums">
                  {formatBytes(system.totalDatabaseBytes)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-slate-500">Saved snapshots</dt>
                <dd className="font-mono text-slate-900 tabular-nums">{system.backupCount}</dd>
              </div>
            </dl>

            {envManaged ? (
              <p className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                Your admin password is managed by the <span className="font-mono">ZEROHOST_ADMIN_PASSWORD</span> environment variable. Update it on your server to change your login password.
              </p>
            ) : (
              <form onSubmit={handlePasswordChange} className="space-y-3 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-slate-800">Change admin password</p>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  placeholder="Current password"
                  aria-label="Current admin password"
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-900"
                />
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="New password (min 8 chars)"
                  aria-label="New admin password"
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-900"
                />
                {feedback && <p className="text-xs font-medium text-emerald-800">{feedback}</p>}
                {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  Update password
                </button>
              </form>
            )}
          </div>
        </section>
      )}

      <section className="space-y-4 border-t border-slate-200 pt-8">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Install ZeroHost on your own hardware for ₹0
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            This repository already includes <span className="font-mono text-xs">Dockerfile</span>, <span className="font-mono text-xs">docker-compose.yml</span>, and <span className="font-mono text-xs">Caddyfile</span>. Run these commands on an old laptop, Raspberry Pi, or Oracle Cloud Always Free VPS.
          </p>
        </div>

        <div className="space-y-4">
          {[
            {
              title: '01. Start ZeroHost panel with Docker',
              desc: 'Builds ZeroHost with persistent SQLite and hosted apps stored in /app/data.',
              cmd: DOCKER_RUN_CMD,
            },
            {
              title: '02. Expose a free public HTTPS URL (no port forwarding)',
              desc: 'Works behind home broadband CGNAT using Tailscale Funnel, or use Caddyfile with DuckDNS on a free VPS.',
              cmd: TAILSCALE_CMD,
            },
            {
              title: '03. Back up every hosted app and SQLite database',
              desc: 'Copy your entire /app/data directory off the server to a laptop or USB drive anytime.',
              cmd: BACKUP_CMD,
            },
          ].map((item) => (
            <div key={item.title} className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
              <div className="flex flex-col gap-3 border-b border-slate-800 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-400">{item.desc}</p>
                </div>
                <CopyButton
                  text={item.cmd}
                  label="Copy"
                  ariaLabel={`Copy commands for ${item.title}`}
                  className="border-slate-700 bg-slate-900 text-slate-100 hover:border-slate-500 hover:text-white self-start sm:self-auto"
                />
              </div>
              <pre className="overflow-x-auto p-4 text-xs leading-6 text-slate-100">
                <code>{item.cmd}</code>
              </pre>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
