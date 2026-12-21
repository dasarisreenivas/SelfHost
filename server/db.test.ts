import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ZeroHostStore } from './db.ts';
import {
  hashPassword,
  isValidSlug,
  resolveSafeChildPath,
  verifyPassword,
} from './security.ts';

function createTempStore(): { store: ZeroHostStore; dir: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zerohost-test-'));
  return { store: new ZeroHostStore(dir), dir };
}

test('security helpers validate slugs, password hashes, and reject path traversal', () => {
  assert.equal(isValidSlug('my-live-site'), true);
  assert.equal(isValidSlug('../etc/passwd'), false);
  assert.equal(isValidSlug('UPPER'), false);

  const hash = hashPassword('super-secret-123');
  assert.equal(verifyPassword('super-secret-123', hash), true);
  assert.equal(verifyPassword('wrong-password', hash), false);

  const base = path.resolve(os.tmpdir(), 'zh-safe-base');
  assert.ok(resolveSafeChildPath(base, 'app-one', 'index.html').startsWith(base + path.sep));
  assert.throws(() => resolveSafeChildPath(base, '..', 'secret.txt'));
});

test('first-run admin setup, session verification, and login flow work securely', () => {
  const { store, dir } = createTempStore();
  try {
    assert.equal(store.isAdminConfigured(), false);
    const token = store.setupFirstAdmin('strong-pass-99');
    assert.equal(store.isAdminConfigured(), true);
    assert.equal(store.validateSession(token), true);
    assert.equal(store.validateSession('fake-token'), false);

    assert.throws(() => store.setupFirstAdmin('another-pass-88'));

    assert.equal(store.loginAdmin('wrong'), null);
    const secondToken = store.loginAdmin('strong-pass-99');
    assert.ok(secondToken);
    assert.equal(store.validateSession(secondToken), true);

    store.revokeSession(secondToken);
    assert.equal(store.validateSession(secondToken), false);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('app lifecycle, live file deploys, env masking, and isolated SQLite database console', () => {
  const { store, dir } = createTempStore();
  try {
    const db = store.createDatabase('Orders DB', 'orders-db');
    store.runUserSql(db.id, 'CREATE TABLE orders (id INTEGER PRIMARY KEY, item TEXT NOT NULL)');
    store.runUserSql(db.id, "INSERT INTO orders (item) VALUES ('Laptop')");
    const queryResult = store.runUserSql(db.id, 'SELECT id, item FROM orders');
    assert.equal(queryResult.rows.length, 1);
    assert.equal(queryResult.rows[0].item, 'Laptop');

    assert.throws(() => store.runUserSql(db.id, "ATTACH DATABASE '../zerohost.db' AS pwn"));

    const backup = store.backupDatabase(db.id);
    assert.ok(backup.bytes > 0);
    assert.ok(store.getBackupList().some((item) => item.filename === backup.filename));

    const created = store.createApp({
      name: 'Invoice Portal',
      slug: 'invoice-portal',
      runtime: 'static',
      port: 4050,
      databaseId: db.id,
      files: { 'index.html': '<h1>v1</h1>' },
    });
    assert.equal(created.version, 1);
    assert.deepEqual(created.envKeys, []);

    store.updateAppEnv(created.id, { API_SECRET: 'hidden-value', PORT_MODE: 'production' });
    const masked = store.getAppById(created.id, false);
    assert.deepEqual(masked?.envKeys, ['API_SECRET', 'PORT_MODE']);
    assert.equal(masked?.envVars, undefined);

    const deployed = store.deployAppVersion(created.id, {
      note: 'Updated hero heading',
      files: { 'index.html': '<h1>v2</h1>' },
    });
    assert.equal(deployed.version, 2);
    assert.equal(store.readAppFiles('invoice-portal')['index.html'], '<h1>v2</h1>');
    assert.equal(store.listDeployments(created.id).length, 2);

    const stopped = store.setAppStatus(created.id, 'stopped');
    assert.equal(stopped.status, 'stopped');

    store.deleteApp(created.id);
    assert.equal(store.getAppById(created.id), null);
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
