import test from 'node:test';
import assert from 'node:assert/strict';
import { generateConfigBundle } from './generators';

test('generateConfigBundle produces Cloudflare wrangler.toml and D1 Worker code', () => {
  const files = generateConfigBundle({
    projectName: 'Expense Tracker',
    runtime: 'react-fullstack',
    port: 8787,
    dbEngine: 'd1',
    blueprintId: 'cloudflare-d1',
    domainMethod: 'platform',
    domainHandle: 'expense-tracker',
  });

  const wrangler = files.find((f) => f.filename === 'wrangler.toml');
  const worker = files.find((f) => f.filename === 'src/index.ts');
  assert.ok(wrangler);
  assert.ok(worker);
  assert.match(wrangler.content, /name = "expense-tracker"/);
  assert.match(wrangler.content, /database_name = "expense-tracker-db"/);
  assert.match(worker.content, /env\.DB\.prepare/);
});

test('generateConfigBundle produces self-hosted Postgres + Caddy compose stack', () => {
  const files = generateConfigBundle({
    projectName: 'My App!!',
    runtime: 'docker',
    port: 4000,
    dbEngine: 'postgres',
    blueprintId: 'oracle-vps',
    domainMethod: 'duckdns',
    domainHandle: 'my-live-app',
  });

  const compose = files.find((f) => f.filename === 'docker-compose.yml');
  const caddy = files.find((f) => f.filename === 'Caddyfile');
  const backup = files.find((f) => f.filename === 'backup.sh');
  assert.ok(compose);
  assert.ok(caddy);
  assert.ok(backup);
  assert.match(compose.content, /postgres:16-alpine/);
  assert.match(compose.content, /caddy:2-alpine/);
  assert.match(compose.content, /127\.0\.0\.1:4000:4000/);
  assert.match(caddy.content, /my-live-app\.duckdns\.org/);
  assert.match(backup.content, /pg_dump/);
});

test('generateConfigBundle produces Python FastAPI Dockerfile and Render blueprint', () => {
  const files = generateConfigBundle({
    projectName: 'Orders API',
    runtime: 'python',
    port: 8000,
    dbEngine: 'postgres',
    blueprintId: 'render-neon',
    domainMethod: 'platform',
    domainHandle: 'orders-api',
  });

  const dockerfile = files.find((f) => f.filename === 'Dockerfile');
  const renderYaml = files.find((f) => f.filename === 'render.yaml');
  assert.ok(dockerfile);
  assert.ok(renderYaml);
  assert.match(dockerfile.content, /uvicorn main:app --host 0\.0\.0\.0 --port 8000/);
  assert.match(renderYaml.content, /plan: free/);
});
