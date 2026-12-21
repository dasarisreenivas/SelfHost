import type { ConfigOptions, GeneratedFile } from '../types';
import { normalizePort, sanitizeSlug } from './planner';

function generateDockerfile(slug: string, options: ConfigOptions, port: number): GeneratedFile {
  if (options.runtime === 'python') {
    return {
      filename: 'Dockerfile',
      language: 'dockerfile',
      purpose: 'Multi-stage slim Python container running as a non-root user.',
      content: `FROM python:3.12-slim AS base
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \\
    PYTHONUNBUFFERED=1 \\
    PORT=${port}

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN adduser --disabled-password --gecos "" appuser && chown -R appuser /app
USER appuser

EXPOSE ${port}
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${port}"]`,
    };
  }

  const startCmd =
    options.runtime === 'react-fullstack'
      ? 'CMD ["node", "server.js"]'
      : 'CMD ["node", "index.js"]';

  return {
    filename: 'Dockerfile',
    language: 'dockerfile',
    purpose: `Minimal Node.js 22 Alpine image for ${slug} with non-root runtime user.`,
    content: `FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build --if-present

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=${port}

COPY --from=builder /app/package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app ./

RUN addgroup -S appgroup && adduser -S appuser -G appgroup && chown -R appuser:appgroup /app
USER appuser

EXPOSE ${port}
${startCmd}`,
  };
}

function generateEnvExample(slug: string, options: ConfigOptions, port: number): GeneratedFile {
  const dbName = slug.replace(/-/g, '_');
  const lines = [
    `# ${slug} environment variables (copy to .env — never commit .env to Git)`,
    `NODE_ENV=production`,
    `PORT=${port}`,
    '',
  ];

  if (options.dbEngine === 'postgres') {
    if (options.blueprintId === 'render-neon') {
      lines.push('# Paste your Neon pooled connection string from console.neon.tech');
      lines.push(`DATABASE_URL=postgresql://USER:PASSWORD@ep-your-project.ap-southeast-1.aws.neon.tech/${dbName}?sslmode=require`);
    } else {
      lines.push('# Self-hosted PostgreSQL inside Docker Compose');
      lines.push(`POSTGRES_DB=${dbName}`);
      lines.push(`POSTGRES_USER=app_admin`);
      lines.push(`POSTGRES_PASSWORD=replace_with_32_char_random_password`);
      lines.push(`DATABASE_URL=postgresql://app_admin:replace_with_32_char_random_password@db:5432/${dbName}`);
    }
  } else if (options.dbEngine === 'libsql') {
    lines.push('# From: turso db show --url ' + slug);
    lines.push(`TURSO_DATABASE_URL=libsql://${slug}-yourname.turso.io`);
    lines.push('# From: turso db tokens create ' + slug);
    lines.push(`TURSO_AUTH_TOKEN=replace_with_turso_token`);
  } else if (options.dbEngine === 'd1') {
    lines.push('# Cloudflare D1 binds directly via wrangler.toml (env.DB).');
    lines.push('# Use APP_SECRET for sessions or signed tokens.');
    lines.push(`APP_SECRET=replace_with_random_secret`);
  } else {
    lines.push('# Persistent local SQLite file path (mount /app/data as a Docker volume)');
    lines.push(`SQLITE_PATH=/app/data/${dbName}.db`);
  }

  return {
    filename: '.env.example',
    language: 'bash',
    purpose: 'Template for all required secrets and database URLs without leaking credentials.',
    content: lines.join('\n'),
  };
}

function generateCompose(slug: string, options: ConfigOptions, port: number): GeneratedFile {
  const needsPostgres = options.dbEngine === 'postgres' && options.blueprintId !== 'render-neon';
  const needsCaddy = options.domainMethod === 'duckdns' || options.domainMethod === 'custom';
  const domain = getDomainString(slug, options);

  const appDepends = needsPostgres
    ? `\n    depends_on:\n      db:\n        condition: service_healthy`
    : '';
  const appVolumes =
    options.dbEngine === 'sqlite' ? `\n    volumes:\n      - app_data:/app/data` : '';

  const services: string[] = [
    `  app:
    build: .
    container_name: ${slug}-app
    restart: unless-stopped
    env_file:
      - .env
    ports:
      - "127.0.0.1:${port}:${port}"${appVolumes}${appDepends}`,
  ];

  const volumes: string[] = [];
  if (options.dbEngine === 'sqlite') {
    volumes.push('  app_data:');
  }

  if (needsPostgres) {
    services.push(`  db:
    image: postgres:16-alpine
    container_name: ${slug}-db
    restart: unless-stopped
    environment:
      POSTGRES_DB: \${POSTGRES_DB}
      POSTGRES_USER: \${POSTGRES_USER}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}
    volumes:
      - pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER} -d \${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5`);
    volumes.push('  pg_data:');
  }

  if (needsCaddy) {
    services.push(`  caddy:
    image: caddy:2-alpine
    container_name: ${slug}-caddy
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
    depends_on:
      - app`);
    volumes.push('  caddy_data:');
    volumes.push('  caddy_config:');
  }

  const volumeBlock = volumes.length > 0 ? `\nvolumes:\n${volumes.join('\n')}` : '';

  return {
    filename: 'docker-compose.yml',
    language: 'yaml',
    purpose: `Self-hosting orchestration for ${slug} (keeps DB private on internal network${needsCaddy ? ' and handles HTTPS via Caddy for ' + domain : ''}).`,
    content: `services:\n${services.join('\n\n')}${volumeBlock}`,
  };
}

function getDomainString(slug: string, options: ConfigOptions): string {
  const handle = sanitizeSlug(options.domainHandle, slug);
  if (options.domainMethod === 'duckdns') {
    return `${handle}.duckdns.org`;
  }
  if (options.domainMethod === 'custom') {
    const cleanHost = options.domainHandle
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    return cleanHost && cleanHost.includes('.') ? cleanHost : `${handle}.example.com`;
  }
  if (options.domainMethod === 'tailscale') {
    return `${handle}.your-tailnet.ts.net`;
  }
  return options.blueprintId === 'cloudflare-d1'
    ? `${slug}.workers.dev`
    : `${slug}.onrender.com`;
}

function generatePlatformConfig(slug: string, options: ConfigOptions, port: number): GeneratedFile {
  const domain = getDomainString(slug, options);

  if (options.blueprintId === 'cloudflare-d1') {
    return {
      filename: 'wrangler.toml',
      language: 'toml',
      purpose: 'Cloudflare Workers + D1 SQLite deployment configuration.',
      content: `name = "${slug}"
main = "src/index.ts"
compatibility_date = "2025-01-01"

[[d1_databases]]
binding = "DB"
database_name = "${slug}-db"
database_id = "PASTE_UUID_FROM_WRANGLER_D1_CREATE"

[vars]
APP_NAME = "${slug}"`,
    };
  }

  if (options.blueprintId === 'render-neon' || options.blueprintId === 'render-turso') {
    const buildCmd =
      options.runtime === 'python'
        ? 'pip install -r requirements.txt'
        : 'npm ci && npm run build --if-present';
    const startCmd =
      options.runtime === 'python'
        ? `uvicorn main:app --host 0.0.0.0 --port ${port}`
        : 'npm start';
    const envVars =
      options.dbEngine === 'libsql'
        ? `      - key: TURSO_DATABASE_URL\n        sync: false\n      - key: TURSO_AUTH_TOKEN\n        sync: false`
        : `      - key: DATABASE_URL\n        sync: false`;

    return {
      filename: 'render.yaml',
      language: 'yaml',
      purpose: 'One-click Render Blueprint manifest (free tier, zero credit card).',
      content: `services:
  - type: web
    name: ${slug}
    runtime: ${options.runtime === 'python' ? 'python' : options.runtime === 'docker' ? 'docker' : 'node'}
    plan: free
    buildCommand: ${buildCmd}
    startCommand: ${startCmd}
    healthCheckPath: /health
    envVars:
      - key: NODE_ENV
        value: production
${envVars}`,
    };
  }

  return {
    filename: 'Caddyfile',
    language: 'nginx',
    purpose: `Automatic free Let's Encrypt HTTPS reverse proxy for ${domain}.`,
    content: `${domain} {
  encode zstd gzip
  reverse_proxy app:${port}

  header {
    X-Content-Type-Options nosniff
    X-Frame-Options DENY
    Referrer-Policy strict-origin-when-cross-origin
  }
}`,
  };
}

function generateBackupScript(slug: string, options: ConfigOptions): GeneratedFile {
  const dbName = slug.replace(/-/g, '_');

  let body: string;
  if (options.dbEngine === 'd1') {
    body = `wrangler d1 export ${slug}-db --remote --output="$BACKUP_DIR/${dbName}-$STAMP.sql"`;
  } else if (options.dbEngine === 'libsql') {
    body = `turso db shell ${slug} .dump > "$BACKUP_DIR/${dbName}-$STAMP.sql"`;
  } else if (options.dbEngine === 'sqlite') {
    body = `docker exec ${slug}-app sqlite3 /app/data/${dbName}.db ".backup '/app/data/backup-$STAMP.db'"
docker cp ${slug}-app:/app/data/backup-$STAMP.db "$BACKUP_DIR/${dbName}-$STAMP.db"
docker exec ${slug}-app rm -f /app/data/backup-$STAMP.db`;
  } else if (options.blueprintId === 'render-neon') {
    body = `pg_dump "$DATABASE_URL" --format=custom --file="$BACKUP_DIR/${dbName}-$STAMP.dump"`;
  } else {
    body = `docker exec -t ${slug}-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$BACKUP_DIR/${dbName}-$STAMP.dump"`;
  }

  return {
    filename: 'backup.sh',
    language: 'bash',
    purpose: 'Automated daily backup script with 14-day retention rotation.',
    content: `#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="\${HOME}/backups/${slug}"
STAMP="$(date +%F-%H%M)"
mkdir -p "$BACKUP_DIR"

${body}

# Keep only the most recent 14 days of backups
find "$BACKUP_DIR" -type f -mtime +14 -delete
echo "Backup saved under $BACKUP_DIR ($STAMP)"`,
  };
}

function generateStarterCode(slug: string, options: ConfigOptions, port: number): GeneratedFile {
  if (options.runtime === 'python') {
    return {
      filename: 'main.py',
      language: 'python',
      purpose: 'Minimal FastAPI server exposing /health and persistent database check.',
      content: `import os
from fastapi import FastAPI

app = FastAPI(title="${slug}")

@app.get("/health")
def health():
    return {"status": "ok", "service": "${slug}"}

@app.get("/")
def root():
    return {"message": "${slug} is running at zero cost"}

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", "${port}"))
    uvicorn.run("main:app", host="0.0.0.0", port=port)`,
    };
  }

  if (options.blueprintId === 'cloudflare-d1') {
    return {
      filename: 'src/index.ts',
      language: 'typescript',
      purpose: 'Cloudflare Worker entry point connected to D1 SQLite via env.DB.',
      content: `export interface Env {
  DB: D1Database;
  APP_NAME: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return Response.json({ status: 'ok', service: env.APP_NAME });
    }

    if (url.pathname === '/items' && request.method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT id, title, created_at FROM items ORDER BY id DESC LIMIT 50'
      ).all();
      return Response.json(results);
    }

    if (url.pathname === '/items' && request.method === 'POST') {
      const body = (await request.json()) as { title?: string };
      if (!body.title?.trim()) {
        return Response.json({ error: 'title is required' }, { status: 400 });
      }
      await env.DB.prepare('INSERT INTO items (title) VALUES (?)')
        .bind(body.title.trim())
        .run();
      return Response.json({ created: true }, { status: 201 });
    }

    return Response.json({ message: '${slug} on Cloudflare Workers + D1' });
  },
};`,
    };
  }

  return {
    filename: 'server.js',
    language: 'javascript',
    purpose: `Minimal zero-bloat Express health & startup scaffold listening on port ${port}.`,
    content: `import express from 'express';

const app = express();
const PORT = Number(process.env.PORT || ${port});

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: '${slug}' });
});

app.get('/', (_req, res) => {
  res.json({
    service: '${slug}',
    database: '${options.dbEngine}',
    message: 'Running on a ₹0 self-hosting stack',
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(\`${slug} listening on http://0.0.0.0:\${PORT}\`);
});`,
  };
}

export function generateConfigBundle(options: ConfigOptions): GeneratedFile[] {
  const slug = sanitizeSlug(options.projectName);
  const port = normalizePort(options.port, 3000);

  const compose = generateCompose(slug, options, port);
  const dockerfile = generateDockerfile(slug, options, port);
  const envExample = generateEnvExample(slug, options, port);
  const platformConfig = generatePlatformConfig(slug, options, port);
  const backupScript = generateBackupScript(slug, options);
  const starterCode = generateStarterCode(slug, options, port);

  if (options.blueprintId === 'cloudflare-d1') {
    return [platformConfig, starterCode, envExample, backupScript];
  }

  if (options.blueprintId === 'render-neon' || options.blueprintId === 'render-turso') {
    return [platformConfig, dockerfile, envExample, starterCode, backupScript, compose];
  }

  return [compose, dockerfile, envExample, platformConfig, backupScript, starterCode];
}
