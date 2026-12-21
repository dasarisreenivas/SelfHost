import {
  ArrowLeft,
  Download,
  ExternalLink,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { api, formatBytes } from '../lib/api';
import { generateConfigBundle } from '../lib/generators';
import { sanitizeSlug } from '../lib/planner';
import type {
  AppLogRecord,
  DatabaseRecord,
  DeploymentRecord,
  HostedApp,
  HostedRuntime,
  SystemInfo,
} from '../types';
import { CopyButton } from './CopyButton';

interface AppsViewProps {
  apps: HostedApp[];
  databases: DatabaseRecord[];
  system: SystemInfo | null;
  showNewAppModal: boolean;
  onCloseNewAppModal: () => void;
  onOpenNewAppModal: () => void;
  onRefresh: () => Promise<void>;
}

type DetailTab = 'files' | 'env' | 'history' | 'docker';

function runtimeLabel(runtime: HostedRuntime): string {
  if (runtime === 'static') return 'Static site (live)';
  if (runtime === 'node-api') return 'Node.js API';
  return 'Python FastAPI';
}

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function AppsView({
  apps,
  databases,
  system,
  showNewAppModal,
  onCloseNewAppModal,
  onOpenNewAppModal,
  onRefresh,
}: AppsViewProps) {
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('files');
  const [detailApp, setDetailApp] = useState<HostedApp | null>(null);
  const [files, setFiles] = useState<Record<string, string>>({});
  const [activeFile, setActiveFile] = useState<string>('index.html');
  const [newFilename, setNewFilename] = useState('');
  const [releaseNote, setReleaseNote] = useState('');
  const [deployments, setDeployments] = useState<DeploymentRecord[]>([]);
  const [logs, setLogs] = useState<AppLogRecord[]>([]);
  const [envDraft, setEnvDraft] = useState<{ key: string; value: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Create form state
  const [createName, setCreateName] = useState('');
  const [createSlug, setCreateSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [createRuntime, setCreateRuntime] = useState<HostedRuntime>('static');
  const [createPort, setCreatePort] = useState(4002);
  const [createDbId, setCreateDbId] = useState<string>('');
  const [createDesc, setCreateDesc] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const loadAppDetail = async (id: string) => {
    setError(null);
    setFeedback(null);
    setConfirmDelete(false);
    try {
      const data = await api.getAppDetail(id);
      setDetailApp(data.app);
      setFiles(data.files);
      const firstFile = Object.keys(data.files).sort()[0] ?? 'index.html';
      setActiveFile(firstFile);
      setDeployments(data.deployments);
      setLogs(data.logs);
      const entries = Object.entries(data.app.envVars ?? {}).map(([key, value]) => ({
        key,
        value,
      }));
      setEnvDraft(entries.length > 0 ? entries : [{ key: '', value: '' }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load app details');
    }
  };

  useEffect(() => {
    if (selectedAppId) {
      void loadAppDetail(selectedAppId);
    }
  }, [selectedAppId]);

  const handleCreateSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError(null);
    const finalSlug = slugEdited ? createSlug.trim().toLowerCase() : sanitizeSlug(createName, 'my-app');
    setBusy(true);
    try {
      const res = await api.createApp({
        name: createName.trim(),
        slug: finalSlug,
        runtime: createRuntime,
        port: Number(createPort) || 4002,
        description: createDesc.trim(),
        databaseId: createDbId || null,
      });
      setCreateName('');
      setCreateSlug('');
      setSlugEdited(false);
      setCreateDesc('');
      setCreateDbId('');
      setCreatePort(4002 + apps.length + 1);
      onCloseNewAppModal();
      await onRefresh();
      setSelectedAppId(res.app.id);
      setDetailTab('files');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create app');
    } finally {
      setBusy(false);
    }
  };

  const handleDeploy = async () => {
    if (!detailApp) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.deployApp(detailApp.id, {
        note: releaseNote.trim() || `Update v${detailApp.version + 1}`,
        files,
      });
      setDetailApp((prev) => (prev ? { ...prev, ...res.app, envVars: prev.envVars } : res.app));
      setDeployments(res.deployments);
      setLogs(res.logs);
      setReleaseNote('');
      setFeedback(`Deployed v${res.app.version} successfully.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deployment failed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (app: HostedApp) => {
    setError(null);
    setFeedback(null);
    const nextStatus = app.status === 'running' ? 'stopped' : 'running';
    try {
      const res = await api.setAppStatus(app.id, nextStatus);
      if (detailApp?.id === app.id) {
        setDetailApp((prev) => (prev ? { ...prev, ...res.app, envVars: prev.envVars } : res.app));
        setLogs(res.logs);
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change app status');
    }
  };

  const handleSaveEnv = async (event: FormEvent) => {
    event.preventDefault();
    if (!detailApp) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const envVars: Record<string, string> = {};
      for (const row of envDraft) {
        const key = row.key.trim().toUpperCase();
        if (key) {
          envVars[key] = row.value;
        }
      }
      const res = await api.updateAppEnv(detailApp.id, envVars);
      setDetailApp(res.app);
      setLogs(res.logs);
      setFeedback('Environment variables saved securely.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save environment variables');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteApp = async () => {
    if (!detailApp) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteApp(detailApp.id);
      setSelectedAppId(null);
      setDetailApp(null);
      setConfirmDelete(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete app');
    } finally {
      setBusy(false);
    }
  };

  const handleAddFile = () => {
    const clean = newFilename.trim();
    if (!clean) return;
    if (files[clean] !== undefined) {
      setActiveFile(clean);
      setNewFilename('');
      return;
    }
    setFiles((prev) => ({ ...prev, [clean]: '' }));
    setActiveFile(clean);
    setNewFilename('');
  };

  const renderNewAppModal = () =>
    showNewAppModal ? (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-app-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      >
        <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 space-y-5 shadow-lg">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="new-app-title" className="text-lg font-semibold text-slate-900">
                Create a new hosted app
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Static sites deploy live right inside ZeroHost at <span className="font-mono">/sites/&lt;slug&gt;/</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseNewAppModal}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Close
            </button>
          </div>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="create-name" className="block text-xs font-medium text-slate-700">
                  App name
                </label>
                <input
                  id="create-name"
                  type="text"
                  required
                  value={createName}
                  onChange={(event) => {
                    const next = event.target.value;
                    setCreateName(next);
                    if (!slugEdited) {
                      setCreateSlug(sanitizeSlug(next, ''));
                    }
                  }}
                  placeholder="Portfolio Site"
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="create-slug" className="block text-xs font-medium text-slate-700">
                  URL slug
                </label>
                <input
                  id="create-slug"
                  type="text"
                  required
                  value={createSlug}
                  onChange={(event) => {
                    setSlugEdited(true);
                    setCreateSlug(event.target.value.toLowerCase());
                  }}
                  placeholder="portfolio-site"
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="create-runtime" className="block text-xs font-medium text-slate-700">
                  Runtime
                </label>
                <select
                  id="create-runtime"
                  value={createRuntime}
                  onChange={(event) => setCreateRuntime(event.target.value as HostedRuntime)}
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
                >
                  <option value="static">Static HTML / CSS / JS (Live URL)</option>
                  <option value="node-api">Node.js Express API (Docker export)</option>
                  <option value="python-api">Python FastAPI (Docker export)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="create-port" className="block text-xs font-medium text-slate-700">
                  Container port
                </label>
                <input
                  id="create-port"
                  type="number"
                  min={1024}
                  max={65535}
                  value={createPort}
                  onChange={(event) => setCreatePort(Number(event.target.value) || 4002)}
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="create-db" className="block text-xs font-medium text-slate-700">
                Attach SQLite database (optional)
              </label>
              <select
                id="create-db"
                value={createDbId}
                onChange={(event) => setCreateDbId(event.target.value)}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
              >
                <option value="">None</option>
                {databases.map((db) => (
                  <option key={db.id} value={db.id}>
                    {db.name} ({db.slug}.db)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="create-desc" className="block text-xs font-medium text-slate-700">
                Description (optional)
              </label>
              <input
                id="create-desc"
                type="text"
                value={createDesc}
                onChange={(event) => setCreateDesc(event.target.value)}
                placeholder="Personal site or backend service"
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
              />
            </div>

            {createError && (
              <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {createError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onCloseNewAppModal}
                className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Creating...' : 'Create & deploy'}
              </button>
            </div>
          </form>
        </div>
      </div>
    ) : null;

  if (selectedAppId && detailApp) {
    const dockerBundle = generateConfigBundle({
      projectName: detailApp.slug,
      runtime: detailApp.runtime === 'python-api' ? 'python' : detailApp.runtime === 'node-api' ? 'node' : 'docker',
      port: detailApp.port,
      dbEngine: detailApp.databaseId ? 'sqlite' : 'postgres',
      blueprintId: 'home-self-host',
      domainMethod: 'duckdns',
      domainHandle: detailApp.slug,
    });

    const sortedFilenames = Object.keys(files).sort();

    return (
      <div className="space-y-6">
        {renderNewAppModal()}

        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                setSelectedAppId(null);
                setDetailApp(null);
                setFeedback(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to all apps</span>
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {detailApp.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span className="font-mono text-slate-700">{detailApp.slug}</span>
              <span aria-hidden="true">·</span>
              <span>{runtimeLabel(detailApp.runtime)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">v{detailApp.version}</span>
              <span aria-hidden="true">·</span>
              <span className={detailApp.status === 'running' ? 'font-semibold text-emerald-800' : 'font-semibold text-amber-800'}>
                {detailApp.status === 'running' ? 'Running' : 'Stopped'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {detailApp.runtime === 'static' && detailApp.status === 'running' && (
              <a
                href={`/sites/${detailApp.slug}/`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <span>Open live site</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleToggleStatus(detailApp)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {detailApp.status === 'running' ? (
                <>
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Start</span>
                </>
              )}
            </button>
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDeleteApp()}
                  disabled={busy}
                  className="rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Delete ${detailApp.name}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:border-red-200 hover:bg-red-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
            {feedback}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
            {error}
          </p>
        )}

        <div role="tablist" aria-label="App management sections" className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {([
            ['files', 'Files & deploy'],
            ['env', `Environment (${detailApp.envKeys.length})`],
            ['history', 'Deployments & logs'],
            ['docker', 'Docker export'],
          ] as [DetailTab, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={detailTab === id}
              onClick={() => setDetailTab(id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                detailTab === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {detailTab === 'files' && (
          <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {sortedFilenames.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setActiveFile(name)}
                    className={`rounded-md border px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                      activeFile === name
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newFilename}
                  onChange={(event) => setNewFilename(event.target.value)}
                  placeholder="style.css"
                  aria-label="New filename"
                  className="h-8 w-36 rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleAddFile}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add file</span>
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="file-editor" className="sr-only">
                Editing {activeFile}
              </label>
              <textarea
                id="file-editor"
                value={files[activeFile] ?? ''}
                onChange={(event) =>
                  setFiles((prev) => ({ ...prev, [activeFile]: event.target.value }))
                }
                spellCheck={false}
                rows={16}
                className="w-full rounded-md border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={releaseNote}
                onChange={(event) => setReleaseNote(event.target.value)}
                placeholder="Release note (optional, e.g. Updated homepage copy)"
                aria-label="Release note"
                className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900"
              />
              <button
                type="button"
                onClick={() => void handleDeploy()}
                disabled={busy}
                className="inline-flex h-9 items-center justify-center rounded-md bg-emerald-700 px-5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {busy ? 'Deploying...' : `Deploy v${detailApp.version + 1}`}
              </button>
            </div>
          </div>
        )}

        {detailTab === 'env' && (
          <form onSubmit={handleSaveEnv} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-600">
              Variables are stored server-side inside your ZeroHost SQLite database. Keys must use uppercase letters, numbers, and underscores.
            </p>
            <div className="space-y-2.5">
              {envDraft.map((row, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <input
                    type="text"
                    value={row.key}
                    onChange={(event) =>
                      setEnvDraft((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, key: event.target.value.toUpperCase() } : item
                        )
                      )
                    }
                    placeholder="VARIABLE_NAME"
                    aria-label={`Environment key ${index + 1}`}
                    className="h-9 rounded-md border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    value={row.value}
                    onChange={(event) =>
                      setEnvDraft((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, value: event.target.value } : item
                        )
                      )
                    }
                    placeholder="value"
                    aria-label={`Environment value ${index + 1}`}
                    className="h-9 rounded-md border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEnvDraft((prev) =>
                        prev.length === 1
                          ? [{ key: '', value: '' }]
                          : prev.filter((_, i) => i !== index)
                      )
                    }
                    className="h-9 rounded-md border border-slate-200 px-3 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEnvDraft((prev) => [...prev, { key: '', value: '' }])}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add variable</span>
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                Save environment
              </button>
            </div>
          </form>
        )}

        {detailTab === 'history' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Deployment history</h2>
              <div className="divide-y divide-slate-100">
                {deployments.map((dep) => (
                  <div key={dep.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">
                        <span className="font-mono text-xs text-emerald-800">v{dep.version}</span>{' '}
                        {dep.note}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {new Date(dep.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-slate-600 tabular-nums shrink-0">
                      {dep.durationMs}ms
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950 p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">Event log</h2>
              <div className="max-h-96 overflow-y-auto space-y-2 font-mono text-xs leading-relaxed">
                {logs.map((entry) => (
                  <div key={entry.id} className="text-slate-300">
                    <span className="text-slate-500 tabular-nums">
                      {new Date(entry.createdAt).toLocaleTimeString()}{' '}
                    </span>
                    <span
                      className={
                        entry.level === 'warn'
                          ? 'text-amber-400'
                          : entry.level === 'error'
                            ? 'text-red-400'
                            : 'text-emerald-400'
                      }
                    >
                      [{entry.level}]
                    </span>{' '}
                    {entry.message}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {detailTab === 'docker' && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Export ready-to-run Docker files to deploy <span className="font-semibold text-slate-900">{detailApp.name}</span> on your own laptop, Raspberry Pi, or Oracle Cloud Always Free VPS.
            </p>
            <div className="space-y-3">
              {dockerBundle.map((file) => (
                <div key={file.filename} className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
                    <div>
                      <p className="font-mono text-xs font-semibold text-white">{file.filename}</p>
                      <p className="text-[11px] text-slate-400">{file.purpose}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <CopyButton
                        text={file.content}
                        label="Copy"
                        className="border-slate-700 bg-slate-900 text-slate-100 hover:border-slate-500 hover:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => downloadText(file.filename.split('/').pop() || file.filename, file.content)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-slate-500 hover:text-white cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                  <pre className="max-h-56 overflow-auto p-4 text-xs leading-6 text-slate-100">
                    <code>{file.content}</code>
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const runningCount = apps.filter((a) => a.status === 'running').length;

  return (
    <div className="space-y-8">
      {renderNewAppModal()}

      <section className="border-b border-slate-200 pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-emerald-800">Self-hosted control panel · ₹0/month</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Your hosted apps
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Deploy and edit live websites right inside ZeroHost, manage environment variables and SQLite databases, or export Docker bundles for your own server.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewAppModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create app</span>
          </button>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-6 border-t border-slate-200 pt-5 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-slate-500">Total apps</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {apps.length}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Running now</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-emerald-800 tabular-nums">
              {runningCount}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">SQLite databases</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {databases.length}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Free host RAM</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {system ? formatBytes(system.freeMemoryBytes) : '—'}
            </dd>
          </div>
        </dl>
      </section>

      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
          {error}
        </p>
      )}

      {apps.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-semibold text-slate-900">No apps deployed yet</p>
          <p className="mt-1 text-sm text-slate-600">
            Create your first static site or API bundle to start self-hosting with ZeroHost.
          </p>
          <button
            type="button"
            onClick={onOpenNewAppModal}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Deploy first app</span>
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {apps.map((app) => {
            const linkedDb = databases.find((db) => db.id === app.databaseId);
            return (
              <article
                key={app.id}
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                    <span className={app.status === 'running' ? 'font-semibold text-emerald-800' : 'font-semibold text-amber-800'}>
                      {app.status === 'running' ? 'Running' : 'Stopped'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{runtimeLabel(app.runtime)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">v{app.version}</span>
                    {linkedDb && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-600">{linkedDb.slug}.db</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900">{app.name}</h2>
                  <p className="text-sm text-slate-600">
                    {app.description || `Served at /sites/${app.slug}/`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {app.runtime === 'static' && app.status === 'running' && (
                    <a
                      href={`/sites/${app.slug}/`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900 whitespace-nowrap shrink-0"
                    >
                      <span>Open site</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(app)}
                    aria-label={`${app.status === 'running' ? 'Stop' : 'Start'} ${app.name}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {app.status === 'running' ? 'Stop' : 'Start'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAppId(app.id);
                      setDetailTab('files');
                    }}
                    className="inline-flex items-center rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
