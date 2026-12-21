export type NavView = 'apps' | 'databases' | 'host' | 'guide';

export type GuideSubTab = 'blueprints' | 'walkthrough' | 'configs' | 'compare';

export type HostedRuntime = 'static' | 'node-api' | 'python-api';

export interface AuthStatus {
  configured: boolean;
  envManaged: boolean;
  authenticated: boolean;
}

export interface HostedApp {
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

export interface BackupRecord {
  filename: string;
  bytes: number;
  createdAt: string;
}

export interface SqlTableSummary {
  name: string;
  rowCount: number;
}

export interface SqlResult {
  columns: string[];
  rows: Record<string, unknown>[];
  changes: number;
  durationMs: number;
}

export interface SystemInfo {
  hostname: string;
  platform: string;
  arch: string;
  nodeVersion: string;
  cpuCores: number;
  uptimeSeconds: number;
  totalMemoryBytes: number;
  freeMemoryBytes: number;
  appCount: number;
  runningAppCount: number;
  databaseCount: number;
  totalDatabaseBytes: number;
  backupCount: number;
  dataDir: string;
}

// Guide / Blueprint planner types
export type AppRuntime = 'node' | 'react-fullstack' | 'python' | 'docker';
export type HostingStrategy = 'all' | 'cloud-free' | 'home-self-host';
export type CardFilter = 'all' | 'no-card';
export type CompareCategory = 'all' | 'hosting' | 'database' | 'domain';
export type DatabaseEngine = 'postgres' | 'sqlite' | 'd1' | 'libsql';
export type DomainMethod = 'platform' | 'tailscale' | 'duckdns' | 'custom';

export interface GuideStep {
  id: string;
  phase: string;
  title: string;
  summary: string;
  commandLabel?: string;
  command?: string;
  note?: string;
  verifyText?: string;
}

export interface Blueprint {
  id: string;
  name: string;
  tagline: string;
  strategy: Exclude<HostingStrategy, 'all'>;
  bestFor: string;
  monthlyCostInr: number;
  requiresCard: boolean;
  cardDetail: string;
  alwaysOn: boolean;
  sleepBehavior: string;
  computeLabel: string;
  databaseLabel: string;
  domainLabel: string;
  supportedRuntimes: AppRuntime[];
  defaultRuntime: AppRuntime;
  defaultDbEngine: DatabaseEngine;
  defaultDomainMethod: DomainMethod;
  defaultPort: number;
  storageLimit: string;
  bandwidthLimit: string;
  mainCatch: string;
  strengths: string[];
  costBreakdown: {
    layer: string;
    provider: string;
    limit: string;
    cost: string;
  }[];
  steps: GuideStep[];
}

export interface ComparisonItem {
  id: string;
  name: string;
  category: Exclude<CompareCategory, 'all'>;
  typeLabel: string;
  freeAllowance: string;
  requiresCard: boolean;
  cardNote: string;
  inactivityRule: string;
  monthlyCost: string;
  bestUseCase: string;
  watchOut: string;
}

export interface TrapItem {
  id: string;
  provider: string;
  trap: string;
  safeAlternative: string;
}

export interface ConfigOptions {
  projectName: string;
  runtime: AppRuntime;
  port: number;
  dbEngine: DatabaseEngine;
  blueprintId: string;
  domainMethod: DomainMethod;
  domainHandle: string;
}

export interface GeneratedFile {
  filename: string;
  language: string;
  purpose: string;
  content: string;
}
