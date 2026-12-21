import { Download, Play, Plus, Save, Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { api, formatBytes } from '../lib/api';
import { sanitizeSlug } from '../lib/planner';
import type {
  BackupRecord,
  DatabaseRecord,
  SqlResult,
  SqlTableSummary,
} from '../types';

interface DatabasesViewProps {
  databases: DatabaseRecord[];
  backups: BackupRecord[];
  onRefresh: () => Promise<void>;
}

export function DatabasesView({
  databases,
  backups,
  onRefresh,
}: DatabasesViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(databases[0]?.id ?? null);
  const [tables, setTables] = useState<SqlTableSummary[]>([]);
  const [sql, setSql] = useState('SELECT * FROM notes LIMIT 25;');
  const [result, setResult] = useState<SqlResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedDb = databases.find((db) => db.id === selectedId) ?? databases[0] ?? null;

  useEffect(() => {
    if (!selectedDb) {
      setTables([]);
      return;
    }
    if (selectedDb.id !== selectedId) {
      setSelectedId(selectedDb.id);
    }
    void api
      .listTables(selectedDb.id)
      .then((res) => {
        setTables(res.tables);
        if (res.tables.length > 0 && sql.trim() === 'SELECT * FROM notes LIMIT 25;' && res.tables[0].name !== 'notes') {
          setSql(`SELECT * FROM "${res.tables[0].name}" LIMIT 25;`);
        }
      })
      .catch(() => setTables([]));
  }, [selectedDb?.id]);

  const handleCreateDb = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    const slug = slugEdited ? newSlug.trim().toLowerCase() : sanitizeSlug(newName, 'app-db');
    setBusy(true);
    try {
      const res = await api.createDatabase(newName.trim(), slug);
      setNewName('');
      setNewSlug('');
      setSlugEdited(false);
      await onRefresh();
      setSelectedId(res.database.id);
      setSql('CREATE TABLE items (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  title TEXT NOT NULL,\n  created_at TEXT DEFAULT CURRENT_TIMESTAMP\n);');
      setResult(null);
      setFeedback(`Created persistent database ${res.database.slug}.db`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create database');
    } finally {
      setBusy(false);
    }
  };

  const handleRunSql = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!selectedDb) return;
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await api.runSql(selectedDb.id, sql);
      setResult(res.result);
      setTables(res.tables);
      await onRefresh();
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'SQL execution failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBackup = async (db: DatabaseRecord) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await api.backupDatabase(db.id);
      setFeedback(`Snapshot saved: ${res.backup.filename} (${formatBytes(res.backup.bytes)})`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup failed');
    }
  };

  const handleDownload = async (db: DatabaseRecord) => {
    setError(null);
    try {
      await api.downloadDatabase(db.id, `${db.slug}.db`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setFeedback(null);
    try {
      await api.deleteDatabase(id);
      setConfirmDeleteId(null);
      setResult(null);
      if (selectedId === id) {
        setSelectedId(null);
      }
      await onRefresh();
      setFeedback('Database deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-8">
      <section className="space-y-1.5">
        <p className="text-sm font-medium text-emerald-800">Embedded SQLite engine · ₹0/month</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Your hosted databases
        </h1>
        <p className="max-w-2xl text-sm text-slate-600">
          Create real persistent SQLite database files stored locally on your server, run SQL queries directly in your browser, and download snapshots anytime.
        </p>
      </section>

      <form
        onSubmit={handleCreateDb}
        className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-end"
      >
        <div className="flex-1 space-y-1">
          <label htmlFor="db-name" className="block text-xs font-medium text-slate-700">
            New database name
          </label>
          <input
            id="db-name"
            type="text"
            required
            value={newName}
            onChange={(event) => {
              const next = event.target.value;
              setNewName(next);
              if (!slugEdited) {
                setNewSlug(sanitizeSlug(next, ''));
              }
            }}
            placeholder="Inventory DB"
            className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900"
          />
        </div>
        <div className="flex-1 space-y-1">
          <label htmlFor="db-slug" className="block text-xs font-medium text-slate-700">
            File slug (.db)
          </label>
          <input
            id="db-slug"
            type="text"
            required
            value={newSlug}
            onChange={(event) => {
              setSlugEdited(true);
              setNewSlug(event.target.value.toLowerCase());
            }}
            placeholder="inventory-db"
            className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Create database</span>
        </button>
      </form>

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

      {databases.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No databases yet</p>
          <p className="mt-1 text-xs text-slate-600">
            Use the form above to create your first persistent SQLite database.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <div className="space-y-4">
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {databases.map((db) => {
                const active = selectedDb?.id === db.id;
                return (
                  <div
                    key={db.id}
                    className={`p-4 space-y-2 transition-colors ${active ? 'bg-emerald-50/50' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(db.id);
                        setResult(null);
                        setError(null);
                      }}
                      className="w-full text-left cursor-pointer"
                    >
                      <p className="text-sm font-semibold text-slate-900">{db.name}</p>
                      <p className="font-mono text-xs text-slate-500">{db.slug}.db</p>
                      <p className="mt-1 text-xs text-slate-600 tabular-nums">
                        {db.tableCount} table(s) · {formatBytes(db.fileSizeBytes)}
                      </p>
                    </button>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleBackup(db)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
                      >
                        <Save className="h-3 w-3" aria-hidden="true" />
                        <span>Snapshot</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownload(db)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:underline cursor-pointer"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span>Download</span>
                      </button>
                      {confirmDeleteId === db.id ? (
                        <button
                          type="button"
                          onClick={() => void handleDelete(db.id)}
                          className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                        >
                          Confirm delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(db.id)}
                          aria-label={`Delete ${db.name}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {backups.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
                <h2 className="text-xs font-semibold text-slate-900">Saved snapshots</h2>
                <ul className="divide-y divide-slate-100 text-xs">
                  {backups.slice(0, 6).map((b) => (
                    <li key={b.filename} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="truncate font-mono text-slate-700">{b.filename}</span>
                      <span className="font-mono text-slate-500 tabular-nums shrink-0">
                        {formatBytes(b.bytes)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {selectedDb && (
            <div className="min-w-0 space-y-4">
              <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      SQL console · <span className="font-mono text-sm">{selectedDb.slug}.db</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      {tables.length === 0
                        ? 'No tables yet. Create one using a template below.'
                        : tables.map((t) => `${t.name} (${t.rowCount})`).join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSql("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name;")
                      }
                      className="rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      List tables
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSql(
                          'CREATE TABLE IF NOT EXISTS tasks (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  title TEXT NOT NULL,\n  done INTEGER DEFAULT 0\n);'
                        )
                      }
                      className="rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Create table
                    </button>
                  </div>
                </div>

                <form onSubmit={handleRunSql} className="space-y-3">
                  <label htmlFor="sql-editor" className="sr-only">
                    SQL statement
                  </label>
                  <textarea
                    id="sql-editor"
                    value={sql}
                    onChange={(event) => setSql(event.target.value)}
                    rows={5}
                    spellCheck={false}
                    className="w-full rounded-md border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs leading-6 text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                  />
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-slate-500">
                      Isolated to this app database file. Returns up to 200 rows.
                    </p>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Run query</span>
                    </button>
                  </div>
                </form>
              </div>

              {result && (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                    <span className="tabular-nums">
                      {result.columns.length > 0
                        ? `${result.rows.length} row(s) returned`
                        : `Statement executed · ${result.changes} row(s) changed`}
                    </span>
                    <span className="font-mono tabular-nums">{result.durationMs}ms</span>
                  </div>
                  {result.columns.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/70 font-mono text-slate-600">
                            {result.columns.map((col) => (
                              <th key={col} className="px-4 py-2.5 font-semibold whitespace-nowrap">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono">
                          {result.rows.map((row, rIndex) => (
                            <tr key={rIndex} className="hover:bg-slate-50">
                              {result.columns.map((col) => (
                                <td key={col} className="px-4 py-2.5 text-slate-800 max-w-xs truncate">
                                  {row[col] === null ? 'NULL' : String(row[col])}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
