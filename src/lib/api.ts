import type {
  AppLogRecord,
  AuthStatus,
  BackupRecord,
  DatabaseRecord,
  DeploymentRecord,
  HostedApp,
  HostedRuntime,
  SqlResult,
  SqlTableSummary,
  SystemInfo,
} from '../types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const response = await fetch(path, { ...options, headers });
  const isJson = response.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await response.json() : null;

  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${response.status})`;
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return data as T;
}

export const api = {
  getAuthStatus: () => apiRequest<AuthStatus>('/api/auth/status'),
  setupAdmin: async (password: string) => {
    const data = await apiRequest<{ token: string }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setAuthToken(data.token);
    return data.token;
  },
  login: async (password: string) => {
    const data = await apiRequest<{ token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setAuthToken(data.token);
    return data.token;
  },
  logout: async () => {
    await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    setAuthToken(null);
  },
  changePassword: async (currentPassword: string, newPassword: string) => {
    const data = await apiRequest<{ token: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    setAuthToken(data.token);
    return data.token;
  },

  listApps: () => apiRequest<{ apps: HostedApp[] }>('/api/apps'),
  createApp: (input: {
    name: string;
    slug: string;
    runtime: HostedRuntime;
    port: number;
    description: string;
    databaseId: string | null;
  }) =>
    apiRequest<{ app: HostedApp }>('/api/apps', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  getAppDetail: (id: string) =>
    apiRequest<{
      app: HostedApp;
      files: Record<string, string>;
      deployments: DeploymentRecord[];
      logs: AppLogRecord[];
    }>(`/api/apps/${encodeURIComponent(id)}`),
  deployApp: (id: string, payload: { note: string; files: Record<string, string> }) =>
    apiRequest<{
      app: HostedApp;
      deployments: DeploymentRecord[];
      logs: AppLogRecord[];
    }>(`/api/apps/${encodeURIComponent(id)}/deploy`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  setAppStatus: (id: string, status: 'running' | 'stopped') =>
    apiRequest<{ app: HostedApp; logs: AppLogRecord[] }>(
      `/api/apps/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),
  updateAppEnv: (id: string, envVars: Record<string, string>) =>
    apiRequest<{ app: HostedApp; logs: AppLogRecord[] }>(
      `/api/apps/${encodeURIComponent(id)}/env`,
      {
        method: 'PUT',
        body: JSON.stringify({ envVars }),
      }
    ),
  deleteApp: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/apps/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listDatabases: () =>
    apiRequest<{ databases: DatabaseRecord[]; backups: BackupRecord[] }>('/api/databases'),
  createDatabase: (name: string, slug: string) =>
    apiRequest<{ database: DatabaseRecord }>('/api/databases', {
      method: 'POST',
      body: JSON.stringify({ name, slug }),
    }),
  listTables: (id: string) =>
    apiRequest<{ tables: SqlTableSummary[] }>(`/api/databases/${encodeURIComponent(id)}/tables`),
  runSql: (id: string, sql: string) =>
    apiRequest<{ result: SqlResult; database: DatabaseRecord; tables: SqlTableSummary[] }>(
      `/api/databases/${encodeURIComponent(id)}/query`,
      {
        method: 'POST',
        body: JSON.stringify({ sql }),
      }
    ),
  backupDatabase: (id: string) =>
    apiRequest<{ backup: { filename: string; bytes: number }; backups: BackupRecord[] }>(
      `/api/databases/${encodeURIComponent(id)}/backup`,
      { method: 'POST' }
    ),
  downloadDatabase: async (id: string, fallbackName: string) => {
    const headers = new Headers();
    if (inMemoryToken) {
      headers.set('Authorization', `Bearer ${inMemoryToken}`);
    }
    const response = await fetch(`/api/databases/${encodeURIComponent(id)}/download`, {
      headers,
    });
    if (!response.ok) {
      throw new Error('Could not download database backup');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fallbackName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  },
  deleteDatabase: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/databases/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getSystem: () => apiRequest<SystemInfo>('/api/system'),
};

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${Math.max(1, mins)}m`;
}
