import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  isValidEnvKey,
  isValidSlug,
  isValidStaticFilename,
  resolveSafeChildPath,
  verifyPassword,
  verifyPlainSecret,
} from './security.ts';

export type HostedRuntime = 'static' | 'node-api' | 'python-api';

export interface HostedAppRecord {
  id: string;
  name: string;
  slug: string;
  runtime: HostedRuntime;
  status: 'running' | 'stopped';
  port: number;
  description: string;
  databaseId: string | null;
  version: number;
  envKeys: string[];
  envVars?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface DeploymentRecord {
  id: number;
  appId: string;
  version: number;
  note: string;
  status: 'live' | 'failed';
  durationMs: number;
  createdAt: string;
}

export interface AppLogRecord {
  id: number;
  appId: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  createdAt: string;
}

export interface DatabaseRecord {
  id: string;
  name: string;
  slug: string;
  engine: 'sqlite';
  fileSizeBytes: number;
  tableCount: number;
  createdAt: string;
}

export interface SqlResult {
  columns: string[];
  rows: Record<string, unknown>[];
  changes: number;
  durationMs: number;
}

export interface ZeroHostPaths {
  dataDir: string;
  controlDbPath: string;
  hostedAppsDir: string;
  databasesDir: string;
  backupsDir: string;
}

export function createPaths(rootDataDir: string): ZeroHostPaths {
  const dataDir = path.resolve(rootDataDir);
  return {
    dataDir,
    controlDbPath: path.join(dataDir, 'zerohost.db'),
    hostedAppsDir: path.join(dataDir, 'hosted-apps'),
    databasesDir: path.join(dataDir, 'databases'),
    backupsDir: path.join(dataDir, 'backups'),
  };
}

export class ZeroHostStore {
  public readonly paths: ZeroHostPaths;
  private readonly db: DatabaseSync;

  constructor(rootDataDir = path.resolve(process.cwd(), 'data')) {
    this.paths = createPaths(rootDataDir);
    fs.mkdirSync(this.paths.dataDir, { recursive: true });
    fs.mkdirSync(this.paths.hostedAppsDir, { recursive: true });
    fs.mkdirSync(this.paths.databasesDir, { recursive: true });
    fs.mkdirSync(this.paths.backupsDir, { recursive: true });

    this.db = new DatabaseSync(this.paths.controlDbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.migrate();
    this.seedDemoIfEmpty();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS databases (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        engine TEXT NOT NULL DEFAULT 'sqlite',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS apps (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        runtime TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'running',
        port INTEGER NOT NULL DEFAULT 4000,
        description TEXT NOT NULL DEFAULT '',
        database_id TEXT,
        env_json TEXT NOT NULL DEFAULT '{}',
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (database_id) REFERENCES databases(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS deployments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        app_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        note TEXT NOT NULL,
        status TEXT NOT NULL,
        duration_ms INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS app_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        app_id TEXT NOT NULL,
        level TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
      );
    `);
  }

  private seedDemoIfEmpty(): void {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM apps').get() as { count: number };
    if (row.count > 0) {
      return;
    }

    const demoDb = this.createDatabase('Welcome Notes DB', 'welcome-notes');
    const starterDb = this.openUserDatabase(demoDb.slug);
    try {
      starterDb.exec(`
        CREATE TABLE IF NOT EXISTS notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          body TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
      `);
      const insert = starterDb.prepare('INSERT INTO notes (title, body) VALUES (?, ?)');
      insert.run('ZeroHost is running', 'Your own hosting software is live with embedded SQLite storage.');
      insert.run('Self-host anywhere for ₹0', 'Export the Docker bundle to run this panel on an old laptop or Oracle Cloud Always Free VPS.');
    } finally {
      starterDb.close();
    }

    const starterHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome Site — Hosted by ZeroHost</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 640px; margin: 64px auto; padding: 0 24px; color: #0f172a; background: #f8fafc; }
    main { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 32px; }
    h1 { margin: 0 0 12px; font-size: 28px; letter-spacing: -0.02em; }
    p { line-height: 1.6; color: #475569; margin: 0 0 16px; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 13px; }
  </style>
</head>
<body>
  <main>
    <h1>Hosted live on ZeroHost</h1>
    <p>This static web app is served directly from your self-hosted control panel at <code>/sites/welcome-site/</code>.</p>
    <p>Edit its HTML, CSS, or JavaScript from the <strong>Apps</strong> panel and click <strong>Deploy version</strong> to update it instantly.</p>
  </main>
</body>
</html>`;

    this.createApp({
      name: 'Welcome Site',
      slug: 'welcome-site',
      runtime: 'static',
      port: 4001,
      description: 'Live starter static website served straight from your own ZeroHost panel.',
      databaseId: demoDb.id,
      files: { 'index.html': starterHtml },
    });
  }

  // ---- Auth ----
  public hasEnvPassword(): boolean {
    return Boolean(process.env.ZEROHOST_ADMIN_PASSWORD?.trim());
  }

  public isAdminConfigured(): boolean {
    if (this.hasEnvPassword()) {
      return true;
    }
    const row = this.db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get('admin_password_hash') as { value: string } | undefined;
    return Boolean(row?.value);
  }

  public setupFirstAdmin(password: string): string {
    if (this.isAdminConfigured()) {
      throw new Error('Admin password is already configured');
    }
    if (password.trim().length < 8) {
      throw new Error('Admin password must be at least 8 characters');
    }
    const hash = hashPassword(password);
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
      .run('admin_password_hash', hash);
    return this.createSession();
  }

  public loginAdmin(password: string): string | null {
    const envPass = process.env.ZEROHOST_ADMIN_PASSWORD?.trim();
    if (envPass) {
      return verifyPlainSecret(password, envPass) ? this.createSession() : null;
    }
    const row = this.db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get('admin_password_hash') as { value: string } | undefined;
    if (!row?.value) {
      return null;
    }
    return verifyPassword(password, row.value) ? this.createSession() : null;
  }

  public changeAdminPassword(currentPassword: string, newPassword: string): void {
    if (this.hasEnvPassword()) {
      throw new Error('Admin password is managed by the ZEROHOST_ADMIN_PASSWORD environment variable');
    }
    if (newPassword.trim().length < 8) {
      throw new Error('New password must be at least 8 characters');
    }
    const row = this.db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get('admin_password_hash') as { value: string } | undefined;
    if (!row?.value || !verifyPassword(currentPassword, row.value)) {
      throw new Error('Current password is incorrect');
    }
    const nextHash = hashPassword(newPassword);
    this.db
      .prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
      .run('admin_password_hash', nextHash);
    this.db.prepare('DELETE FROM sessions').run();
  }

  public createSession(): string {
    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const now = new Date();
    const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7);
    this.db
      .prepare('INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)')
      .run(tokenHash, now.toISOString(), expires.toISOString());
    return token;
  }

  public validateSession(token: string | null | undefined): boolean {
    if (!token) {
      return false;
    }
    const tokenHash = hashSessionToken(token);
    const row = this.db
      .prepare('SELECT expires_at FROM sessions WHERE token_hash = ?')
      .get(tokenHash) as { expires_at: string } | undefined;
    if (!row) {
      return false;
    }
    if (Date.parse(row.expires_at) <= Date.now()) {
      this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return false;
    }
    return true;
  }

  public revokeSession(token: string | null | undefined): void {
    if (!token) {
      return;
    }
    this.db
      .prepare('DELETE FROM sessions WHERE token_hash = ?')
      .run(hashSessionToken(token));
  }

  // ---- Apps ----
  public listApps(): HostedAppRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM apps ORDER BY updated_at DESC')
      .all() as Record<string, unknown>[];
    return rows.map((row) => this.mapAppRow(row, false));
  }

  public getAppById(id: string, includeEnvValues = false): HostedAppRecord | null {
    const row = this.db
      .prepare('SELECT * FROM apps WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapAppRow(row, includeEnvValues) : null;
  }

  public getAppBySlug(slug: string): HostedAppRecord | null {
    if (!isValidSlug(slug)) {
      return null;
    }
    const row = this.db
      .prepare('SELECT * FROM apps WHERE slug = ?')
      .get(slug) as Record<string, unknown> | undefined;
    return row ? this.mapAppRow(row, false) : null;
  }

  private mapAppRow(row: Record<string, unknown>, includeEnvValues: boolean): HostedAppRecord {
    let parsedEnv: Record<string, string> = {};
    try {
      parsedEnv = JSON.parse(String(row.env_json || '{}')) as Record<string, string>;
    } catch {
      parsedEnv = {};
    }
    const record: HostedAppRecord = {
      id: String(row.id),
      name: String(row.name),
      slug: String(row.slug),
      runtime: String(row.runtime) as HostedRuntime,
      status: String(row.status) as 'running' | 'stopped',
      port: Number(row.port),
      description: String(row.description || ''),
      databaseId: row.database_id ? String(row.database_id) : null,
      version: Number(row.version),
      envKeys: Object.keys(parsedEnv).sort(),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
    if (includeEnvValues) {
      record.envVars = parsedEnv;
    }
    return record;
  }

  public createApp(input: {
    name: string;
    slug: string;
    runtime: HostedRuntime;
    port?: number;
    description?: string;
    databaseId?: string | null;
    files?: Record<string, string>;
  }): HostedAppRecord {
    const started = Date.now();
    const name = input.name.trim();
    const slug = input.slug.trim().toLowerCase();
    if (name.length < 2) {
      throw new Error('App name must be at least 2 characters');
    }
    if (!isValidSlug(slug)) {
      throw new Error('Slug must use lowercase letters, numbers, and hyphens (2–40 chars)');
    }
    if (!['static', 'node-api', 'python-api'].includes(input.runtime)) {
      throw new Error('Unsupported runtime');
    }
    const port = Math.min(65535, Math.max(1024, Math.round(Number(input.port) || 4000)));
    const id = `app_${slug}_${Date.now().toString(36)}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO apps (id, name, slug, runtime, status, port, description, database_id, env_json, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'running', ?, ?, ?, '{}', 1, ?, ?)`
      )
      .run(
        id,
        name,
        slug,
        input.runtime,
        port,
        (input.description ?? '').trim().slice(0, 280),
        input.databaseId || null,
        now,
        now
      );

    const files =
      input.files && Object.keys(input.files).length > 0
        ? input.files
        : this.getDefaultFilesForRuntime(name, slug, input.runtime, port);
    this.writeAppFiles(slug, files);

    const durationMs = Math.max(12, Date.now() - started);
    this.recordDeployment(id, 1, 'Initial deployment', 'live', durationMs);
    this.appendLog(id, 'info', `Created app "${name}" (${input.runtime}) at /sites/${slug}/`);
    this.appendLog(id, 'info', `Deployed v1 in ${durationMs}ms`);

    return this.getAppById(id, false)!;
  }

  private getDefaultFilesForRuntime(
    name: string,
    slug: string,
    runtime: HostedRuntime,
    port: number
  ): Record<string, string> {
    if (runtime === 'python-api') {
      return {
        'main.py': `import os\nfrom fastapi import FastAPI\n\napp = FastAPI(title="${name.replace(/"/g, '')}")\n\n@app.get("/health")\ndef health():\n    return {"status": "ok", "app": "${slug}"}\n\n@app.get("/")\ndef root():\n    return {"message": "${name.replace(/"/g, '')} is running on port ${port}"}\n`,
        'requirements.txt': 'fastapi==0.115.6\nuvicorn==0.34.0\n',
      };
    }
    if (runtime === 'node-api') {
      return {
        'server.js': `import express from 'express';\n\nconst app = express();\nconst PORT = Number(process.env.PORT || ${port});\n\napp.get('/health', (_req, res) => {\n  res.json({ status: 'ok', app: '${slug}' });\n});\n\napp.get('/', (_req, res) => {\n  res.json({ message: '${name.replace(/'/g, '')} running on ZeroHost' });\n});\n\napp.listen(PORT, '0.0.0.0', () => {\n  console.log('${slug} listening on ' + PORT);\n});\n`,
      };
    }
    return {
      'index.html': `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${name.replace(/</g, '&lt;')}</title>\n  <style>\n    body { font-family: system-ui, sans-serif; max-width: 640px; margin: 64px auto; padding: 0 24px; background: #f8fafc; color: #0f172a; }\n    main { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 32px; }\n  </style>\n</head>\n<body>\n  <main>\n    <h1>${name.replace(/</g, '&lt;')}</h1>\n    <p>Deployed live using your own ZeroHost server.</p>\n  </main>\n</body>\n</html>`,
    };
  }

  public writeAppFiles(slug: string, files: Record<string, string>): string[] {
    if (!isValidSlug(slug)) {
      throw new Error('Invalid app slug');
    }
    const appDir = resolveSafeChildPath(this.paths.hostedAppsDir, slug);
    fs.mkdirSync(appDir, { recursive: true });
    const written: string[] = [];

    for (const [filename, content] of Object.entries(files)) {
      if (!isValidStaticFilename(filename) && filename !== 'main.py' && filename !== 'requirements.txt') {
        throw new Error(`Unsupported filename: ${filename}`);
      }
      if (typeof content !== 'string' || content.length > 500_000) {
        throw new Error(`File ${filename} exceeds 500 KB limit`);
      }
      const filePath = resolveSafeChildPath(appDir, filename);
      fs.writeFileSync(filePath, content, 'utf8');
      written.push(filename);
    }
    return written;
  }

  public readAppFiles(slug: string): Record<string, string> {
    if (!isValidSlug(slug)) {
      throw new Error('Invalid app slug');
    }
    const appDir = resolveSafeChildPath(this.paths.hostedAppsDir, slug);
    if (!fs.existsSync(appDir)) {
      return {};
    }
    const result: Record<string, string> = {};
    for (const entry of fs.readdirSync(appDir, { withFileTypes: true })) {
      if (!entry.isFile()) {
        continue;
      }
      if (!isValidStaticFilename(entry.name) && entry.name !== 'main.py' && entry.name !== 'requirements.txt') {
        continue;
      }
      const fullPath = resolveSafeChildPath(appDir, entry.name);
      result[entry.name] = fs.readFileSync(fullPath, 'utf8');
    }
    return result;
  }

  public deployAppVersion(
    id: string,
    payload: { note?: string; files?: Record<string, string> }
  ): HostedAppRecord {
    const started = Date.now();
    const existing = this.getAppById(id, false);
    if (!existing) {
      throw new Error('App not found');
    }
    if (payload.files && Object.keys(payload.files).length > 0) {
      const written = this.writeAppFiles(existing.slug, payload.files);
      this.appendLog(id, 'info', `Updated ${written.length} file(s): ${written.join(', ')}`);
    }
    const nextVersion = existing.version + 1;
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE apps SET version = ?, status = ?, updated_at = ? WHERE id = ?')
      .run(nextVersion, 'running', now, id);
    const durationMs = Math.max(15, Date.now() - started);
    const note = (payload.note || `Deploy v${nextVersion}`).trim().slice(0, 140);
    this.recordDeployment(id, nextVersion, note, 'live', durationMs);
    this.appendLog(id, 'info', `Release v${nextVersion} is live (${durationMs}ms): ${note}`);
    return this.getAppById(id, false)!;
  }

  public setAppStatus(id: string, status: 'running' | 'stopped'): HostedAppRecord {
    const existing = this.getAppById(id, false);
    if (!existing) {
      throw new Error('App not found');
    }
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE apps SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, now, id);
    this.appendLog(id, status === 'running' ? 'info' : 'warn', `App status changed to ${status}`);
    return this.getAppById(id, false)!;
  }

  public updateAppEnv(id: string, envVars: Record<string, string>): HostedAppRecord {
    const existing = this.getAppById(id, false);
    if (!existing) {
      throw new Error('App not found');
    }
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(envVars)) {
      const key = k.trim().toUpperCase();
      if (!key) {
        continue;
      }
      if (!isValidEnvKey(key)) {
        throw new Error(`Invalid environment variable key: ${key}`);
      }
      if (typeof v !== 'string' || v.length > 4096) {
        throw new Error(`Environment variable ${key} value is invalid`);
      }
      clean[key] = v;
    }
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE apps SET env_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(clean), now, id);
    this.appendLog(id, 'info', `Saved ${Object.keys(clean).length} environment variable(s)`);
    return this.getAppById(id, false)!;
  }

  public deleteApp(id: string): void {
    const existing = this.getAppById(id, false);
    if (!existing) {
      throw new Error('App not found');
    }
    this.db.prepare('DELETE FROM apps WHERE id = ?').run(id);
    const appDir = resolveSafeChildPath(this.paths.hostedAppsDir, existing.slug);
    if (fs.existsSync(appDir)) {
      fs.rmSync(appDir, { recursive: true, force: true });
    }
  }

  public listDeployments(appId: string): DeploymentRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM deployments WHERE app_id = ? ORDER BY id DESC LIMIT 20')
      .all(appId) as Record<string, unknown>[];
    return rows.map((row) => ({
      id: Number(row.id),
      appId: String(row.app_id),
      version: Number(row.version),
      note: String(row.note),
      status: String(row.status) as 'live' | 'failed',
      durationMs: Number(row.duration_ms),
      createdAt: String(row.created_at),
    }));
  }

  public listLogs(appId: string): AppLogRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM app_logs WHERE app_id = ? ORDER BY id DESC LIMIT 60')
      .all(appId) as Record<string, unknown>[];
    return rows.map((row) => ({
      id: Number(row.id),
      appId: String(row.app_id),
      level: String(row.level) as 'info' | 'warn' | 'error',
      message: String(row.message),
      createdAt: String(row.created_at),
    }));
  }

  private recordDeployment(
    appId: string,
    version: number,
    note: string,
    status: 'live' | 'failed',
    durationMs: number
  ): void {
    this.db
      .prepare(
        `INSERT INTO deployments (app_id, version, note, status, duration_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(appId, version, note, status, durationMs, new Date().toISOString());
  }

  private appendLog(appId: string, level: 'info' | 'warn' | 'error', message: string): void {
    this.db
      .prepare(
        `INSERT INTO app_logs (app_id, level, message, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(appId, level, message, new Date().toISOString());
  }

  // ---- Per-App SQLite Databases ----
  public listDatabases(): DatabaseRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM databases ORDER BY created_at DESC')
      .all() as Record<string, unknown>[];
    return rows.map((row) => this.enrichDatabaseRecord(row));
  }

  public getDatabaseById(id: string): DatabaseRecord | null {
    const row = this.db
      .prepare('SELECT * FROM databases WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.enrichDatabaseRecord(row) : null;
  }

  private enrichDatabaseRecord(row: Record<string, unknown>): DatabaseRecord {
    const slug = String(row.slug);
    const dbPath = resolveSafeChildPath(this.paths.databasesDir, `${slug}.db`);
    let fileSizeBytes = 0;
    let tableCount = 0;
    if (fs.existsSync(dbPath)) {
      fileSizeBytes = fs.statSync(dbPath).size;
      const userDb = new DatabaseSync(dbPath, { readOnly: true });
      try {
        const countRow = userDb
          .prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
          .get() as { count: number };
        tableCount = countRow.count;
      } catch {
        tableCount = 0;
      } finally {
        userDb.close();
      }
    }
    return {
      id: String(row.id),
      name: String(row.name),
      slug,
      engine: 'sqlite',
      fileSizeBytes,
      tableCount,
      createdAt: String(row.created_at),
    };
  }

  public createDatabase(name: string, slugRaw: string): DatabaseRecord {
    const cleanName = name.trim();
    const slug = slugRaw.trim().toLowerCase();
    if (cleanName.length < 2) {
      throw new Error('Database name must be at least 2 characters');
    }
    if (!isValidSlug(slug)) {
      throw new Error('Database slug must use lowercase letters, numbers, and hyphens (2–40 chars)');
    }
    const id = `db_${slug}_${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const dbPath = resolveSafeChildPath(this.paths.databasesDir, `${slug}.db`);
    const userDb = new DatabaseSync(dbPath);
    try {
      userDb.exec('PRAGMA journal_mode = WAL;');
    } finally {
      userDb.close();
    }

    this.db
      .prepare('INSERT INTO databases (id, name, slug, engine, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, cleanName, slug, 'sqlite', now);
    return this.getDatabaseById(id)!;
  }

  public deleteDatabase(id: string): void {
    const existing = this.getDatabaseById(id);
    if (!existing) {
      throw new Error('Database not found');
    }
    this.db.prepare('DELETE FROM databases WHERE id = ?').run(id);
    for (const suffix of ['.db', '.db-wal', '.db-shm']) {
      const target = resolveSafeChildPath(this.paths.databasesDir, `${existing.slug}${suffix}`);
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }
  }

  public openUserDatabase(slug: string): DatabaseSync {
    if (!isValidSlug(slug)) {
      throw new Error('Invalid database slug');
    }
    const dbPath = resolveSafeChildPath(this.paths.databasesDir, `${slug}.db`);
    return new DatabaseSync(dbPath);
  }

  public listDatabaseTables(id: string): { name: string; rowCount: number }[] {
    const existing = this.getDatabaseById(id);
    if (!existing) {
      throw new Error('Database not found');
    }
    const userDb = this.openUserDatabase(existing.slug);
    try {
      const tables = userDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC")
        .all() as { name: string }[];
      return tables.map((table) => {
        const quoted = `"${table.name.replace(/"/g, '""')}"`;
        const row = userDb.prepare(`SELECT COUNT(*) AS count FROM ${quoted}`).get() as { count: number };
        return { name: table.name, rowCount: row.count };
      });
    } finally {
      userDb.close();
    }
  }

  public runUserSql(id: string, sql: string): SqlResult {
    const existing = this.getDatabaseById(id);
    if (!existing) {
      throw new Error('Database not found');
    }
    const trimmed = sql.trim();
    if (!trimmed) {
      throw new Error('SQL statement cannot be empty');
    }
    if (trimmed.length > 20_000) {
      throw new Error('SQL query exceeds 20,000 character limit');
    }
    if (/\bATTACH\b/i.test(trimmed)) {
      throw new Error('ATTACH DATABASE is disabled for isolation safety');
    }

    const started = Date.now();
    const userDb = this.openUserDatabase(existing.slug);
    try {
      const isQuery = /^\s*(SELECT|PRAGMA|EXPLAIN|WITH)\b/i.test(trimmed);
      if (isQuery) {
        const stmt = userDb.prepare(trimmed);
        const rows = stmt.all().slice(0, 200) as Record<string, unknown>[];
        const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
        return {
          columns,
          rows,
          changes: 0,
          durationMs: Math.max(1, Date.now() - started),
        };
      }
      const stmt = userDb.prepare(trimmed);
      const info = stmt.run();
      return {
        columns: [],
        rows: [],
        changes: Number(info.changes ?? 0),
        durationMs: Math.max(1, Date.now() - started),
      };
    } finally {
      userDb.close();
    }
  }

  public backupDatabase(id: string): { filename: string; bytes: number; path: string } {
    const existing = this.getDatabaseById(id);
    if (!existing) {
      throw new Error('Database not found');
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `${existing.slug}-${stamp}.db`;
    const sourcePath = resolveSafeChildPath(this.paths.databasesDir, `${existing.slug}.db`);
    const backupPath = resolveSafeChildPath(this.paths.backupsDir, filename);
    fs.copyFileSync(sourcePath, backupPath);
    return {
      filename,
      bytes: fs.statSync(backupPath).size,
      path: backupPath,
    };
  }

  public getDatabaseFilePath(id: string): { filename: string; fullPath: string } {
    const existing = this.getDatabaseById(id);
    if (!existing) {
      throw new Error('Database not found');
    }
    const fullPath = resolveSafeChildPath(this.paths.databasesDir, `${existing.slug}.db`);
    if (!fs.existsSync(fullPath)) {
      throw new Error('Database file not found on disk');
    }
    return { filename: `${existing.slug}.db`, fullPath };
  }

  public getBackupList(): { filename: string; bytes: number; createdAt: string }[] {
    if (!fs.existsSync(this.paths.backupsDir)) {
      return [];
    }
    return fs
      .readdirSync(this.paths.backupsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.db'))
      .map((entry) => {
        const fullPath = resolveSafeChildPath(this.paths.backupsDir, entry.name);
        const stat = fs.statSync(fullPath);
        return {
          filename: entry.name,
          bytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public close(): void {
    this.db.close();
  }
}
