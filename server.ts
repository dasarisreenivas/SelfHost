import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ZeroHostStore } from './server/db.ts';
import {
  getSafeContentType,
  isValidSlug,
  resolveSafeChildPath,
} from './server/security.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const store = new ZeroHostStore();

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice(7).trim() || null;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!store.validateSession(token)) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unexpected server error';
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// ---- Health ----
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'zerohost-panel' });
});

// ---- Authentication ----
app.get('/api/auth/status', (req, res) => {
  const token = extractBearerToken(req);
  res.json({
    configured: store.isAdminConfigured(),
    envManaged: store.hasEnvPassword(),
    authenticated: store.validateSession(token),
  });
});

app.post('/api/auth/setup', (req, res) => {
  try {
    const password = String(req.body?.password ?? '');
    const token = store.setupFirstAdmin(password);
    res.status(201).json({ token });
  } catch (error) {
    res.status(400).json({ error: getErrorMessage(error) });
  }
});

app.post('/api/auth/login', (req, res) => {
  const password = String(req.body?.password ?? '');
  const token = store.loginAdmin(password);
  if (!token) {
    res.status(401).json({ error: 'Invalid admin password' });
    return;
  }
  res.json({ token });
});

app.post('/api/auth/logout', (req, res) => {
  store.revokeSession(extractBearerToken(req));
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    store.changeAdminPassword(currentPassword, newPassword);
    const token = store.createSession();
    res.json({ token });
  } catch (error) {
    res.status(400).json({ error: getErrorMessage(error) });
  }
});

// ---- Live Hosted Static Sites (Isolated Sandbox) ----
app.get('/sites/:slug', (req, res, next) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug)) {
    res.status(404).send('Not found');
    return;
  }
  const pathname = req.originalUrl.split('?')[0] ?? '';
  if (!pathname.endsWith('/')) {
    res.redirect(301, `/sites/${slug}/`);
    return;
  }
  next();
});

app.get('/sites/:slug/*', (req, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug)) {
    res.status(404).send('Site not found');
    return;
  }
  const hosted = store.getAppBySlug(slug);
  if (!hosted) {
    res.status(404).send('Site not found');
    return;
  }
  if (hosted.status !== 'running') {
    res
      .status(503)
      .setHeader('Content-Type', 'text/plain; charset=utf-8')
      .send(`${hosted.name} is currently stopped. Start it from your ZeroHost control panel.`);
    return;
  }
  const rawSubPath = String((req.params as Record<string, string>)[0] || '').trim();
  const safeSubPath = rawSubPath === '' ? 'index.html' : rawSubPath;
  const contentType = getSafeContentType(safeSubPath);
  if (!contentType) {
    res.status(403).send('File type not served');
    return;
  }
  try {
    const appDir = resolveSafeChildPath(store.paths.hostedAppsDir, slug);
    const filePath = resolveSafeChildPath(appDir, safeSubPath);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.status(404).send('File not found');
      return;
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-forms');
    res.sendFile(filePath);
  } catch {
    res.status(400).send('Invalid path');
  }
});

// ---- Protected Apps API ----
app.get('/api/apps', requireAuth, (_req, res) => {
  res.json({ apps: store.listApps() });
});

app.post('/api/apps', requireAuth, (req, res) => {
  try {
    const created = store.createApp({
      name: String(req.body?.name ?? ''),
      slug: String(req.body?.slug ?? ''),
      runtime: req.body?.runtime,
      port: Number(req.body?.port ?? 4000),
      description: String(req.body?.description ?? ''),
      databaseId: req.body?.databaseId ? String(req.body.databaseId) : null,
      files: req.body?.files && typeof req.body.files === 'object' ? req.body.files : undefined,
    });
    res.status(201).json({ app: created });
  } catch (error) {
    const message = getErrorMessage(error);
    const status = /UNIQUE constraint/i.test(message) ? 409 : 400;
    res.status(status).json({
      error: status === 409 ? 'An app with that slug already exists' : message,
    });
  }
});

app.get('/api/apps/:id', requireAuth, (req, res) => {
  const hosted = store.getAppById(req.params.id, true);
  if (!hosted) {
    res.status(404).json({ error: 'App not found' });
    return;
  }
  const files = store.readAppFiles(hosted.slug);
  const deployments = store.listDeployments(hosted.id);
  const logs = store.listLogs(hosted.id);
  res.json({ app: hosted, files, deployments, logs });
});

app.post('/api/apps/:id/deploy', requireAuth, (req, res) => {
  try {
    const updated = store.deployAppVersion(req.params.id, {
      note: req.body?.note ? String(req.body.note) : undefined,
      files: req.body?.files && typeof req.body.files === 'object' ? req.body.files : undefined,
    });
    res.json({
      app: updated,
      deployments: store.listDeployments(updated.id),
      logs: store.listLogs(updated.id),
    });
  } catch (error) {
    res.status(400).json({ error: getErrorMessage(error) });
  }
});

app.patch('/api/apps/:id/status', requireAuth, (req, res) => {
  try {
    const status = req.body?.status === 'stopped' ? 'stopped' : 'running';
    const updated = store.setAppStatus(req.params.id, status);
    res.json({ app: updated, logs: store.listLogs(updated.id) });
  } catch (error) {
    res.status(400).json({ error: getErrorMessage(error) });
  }
});

app.put('/api/apps/:id/env', requireAuth, (req, res) => {
  try {
    const envVars =
      req.body?.envVars && typeof req.body.envVars === 'object' ? req.body.envVars : {};
    const updated = store.updateAppEnv(req.params.id, envVars);
    res.json({ app: store.getAppById(updated.id, true), logs: store.listLogs(updated.id) });
  } catch (error) {
    res.status(400).json({ error: getErrorMessage(error) });
  }
});

app.delete('/api/apps/:id', requireAuth, (req, res) => {
  try {
    store.deleteApp(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    res.status(404).json({ error: getErrorMessage(error) });
  }
});

// ---- Protected Per-App Databases API ----
app.get('/api/databases', requireAuth, (_req, res) => {
  res.json({
    databases: store.listDatabases(),
    backups: store.getBackupList(),
  });
});

app.post('/api/databases', requireAuth, (req, res) => {
  try {
    const created = store.createDatabase(
      String(req.body?.name ?? ''),
      String(req.body?.slug ?? '')
    );
    res.status(201).json({ database: created });
  } catch (error) {
    const message = getErrorMessage(error);
    const status = /UNIQUE constraint/i.test(message) ? 409 : 400;
    res.status(status).json({
      error: status === 409 ? 'A database with that slug already exists' : message,
    });
  }
});

app.get('/api/databases/:id/tables', requireAuth, (req, res) => {
  try {
    res.json({ tables: store.listDatabaseTables(req.params.id) });
  } catch (error) {
    res.status(400).json({ error: getErrorMessage(error) });
  }
});

app.post('/api/databases/:id/query', requireAuth, (req, res) => {
  try {
    const result = store.runUserSql(req.params.id, String(req.body?.sql ?? ''));
    const database = store.getDatabaseById(req.params.id);
    const tables = store.listDatabaseTables(req.params.id);
    res.json({ result, database, tables });
  } catch (error) {
    res.status(400).json({ error: getErrorMessage(error) });
  }
});

app.post('/api/databases/:id/backup', requireAuth, (req, res) => {
  try {
    const backup = store.backupDatabase(req.params.id);
    res.status(201).json({
      backup: { filename: backup.filename, bytes: backup.bytes },
      backups: store.getBackupList(),
    });
  } catch (error) {
    res.status(400).json({ error: getErrorMessage(error) });
  }
});

app.get('/api/databases/:id/download', requireAuth, (req, res) => {
  try {
    const file = store.getDatabaseFilePath(req.params.id);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.sendFile(file.fullPath);
  } catch (error) {
    res.status(404).json({ error: getErrorMessage(error) });
  }
});

app.delete('/api/databases/:id', requireAuth, (req, res) => {
  try {
    store.deleteDatabase(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    res.status(404).json({ error: getErrorMessage(error) });
  }
});

// ---- Real Server Host Metrics ----
app.get('/api/system', requireAuth, (_req, res) => {
  const apps = store.listApps();
  const dbs = store.listDatabases();
  const totalDbBytes = dbs.reduce((sum, db) => sum + db.fileSizeBytes, 0);
  const backups = store.getBackupList();

  res.json({
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    nodeVersion: process.version,
    cpuCores: os.cpus().length,
    uptimeSeconds: Math.round(os.uptime()),
    totalMemoryBytes: os.totalmem(),
    freeMemoryBytes: os.freemem(),
    appCount: apps.length,
    runningAppCount: apps.filter((a) => a.status === 'running').length,
    databaseCount: dbs.length,
    totalDatabaseBytes: totalDbBytes,
    backupCount: backups.length,
    dataDir: store.paths.dataDir,
  });
});

// ---- Vite Dev Middleware / Production Static Serve ----
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZeroHost control panel listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ZeroHost server:', err);
  process.exit(1);
});
