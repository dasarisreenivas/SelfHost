/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AppsView } from './components/AppsView';
import { AuthGate } from './components/AuthGate';
import { DatabasesView } from './components/DatabasesView';
import { GuideHubView } from './components/GuideHubView';
import { HostView } from './components/HostView';
import { PanelHeader } from './components/PanelHeader';
import { api, setAuthToken } from './lib/api';
import type {
  AuthStatus,
  BackupRecord,
  DatabaseRecord,
  HostedApp,
  NavView,
  SystemInfo,
} from './types';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<NavView>('apps');
  const [showNewAppModal, setShowNewAppModal] = useState(false);

  const [apps, setApps] = useState<HostedApp[]>([]);
  const [databases, setDatabases] = useState<DatabaseRecord[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [system, setSystem] = useState<SystemInfo | null>(null);

  const refreshData = useCallback(async () => {
    try {
      const [appsRes, dbsRes, sysRes] = await Promise.all([
        api.listApps(),
        api.listDatabases(),
        api.getSystem(),
      ]);
      setApps(appsRes.apps);
      setDatabases(dbsRes.databases);
      setBackups(dbsRes.backups);
      setSystem(sysRes);
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        setAuthToken(null);
        setAuthStatus((prev) =>
          prev ? { ...prev, authenticated: false } : { configured: true, envManaged: false, authenticated: false }
        );
      }
    }
  }, []);

  const checkAuth = useCallback(async () => {
    setBootError(null);
    try {
      const status = await api.getAuthStatus();
      setAuthStatus(status);
      if (status.authenticated) {
        await refreshData();
      }
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to reach ZeroHost server');
    }
  }, [refreshData]);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  const handleAuthenticated = async () => {
    const status = await api.getAuthStatus();
    setAuthStatus(status);
    await refreshData();
  };

  const handleLogout = async () => {
    await api.logout();
    setApps([]);
    setDatabases([]);
    setBackups([]);
    setSystem(null);
    setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : null));
  };

  const handleNavigate = (view: NavView) => {
    setActiveView(view);
    window.scrollTo({ top: 0 });
  };

  if (bootError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-red-200 bg-white p-6 space-y-3">
          <h1 className="text-lg font-semibold text-slate-900">Server connection error</h1>
          <p className="text-sm text-slate-600">{bootError}</p>
          <button
            type="button"
            onClick={() => void checkAuth()}
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-500">Connecting to ZeroHost server...</p>
      </div>
    );
  }

  if (!authStatus.authenticated) {
    return (
      <AuthGate
        configured={authStatus.configured}
        envManaged={authStatus.envManaged}
        onAuthenticated={() => void handleAuthenticated()}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <PanelHeader
        activeView={activeView}
        onNavigate={handleNavigate}
        onNewApp={() => {
          setActiveView('apps');
          setShowNewAppModal(true);
        }}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {activeView === 'apps' && (
          <AppsView
            apps={apps}
            databases={databases}
            system={system}
            showNewAppModal={showNewAppModal}
            onOpenNewAppModal={() => setShowNewAppModal(true)}
            onCloseNewAppModal={() => setShowNewAppModal(false)}
            onRefresh={refreshData}
          />
        )}

        {activeView === 'databases' && (
          <DatabasesView
            databases={databases}
            backups={backups}
            onRefresh={refreshData}
          />
        )}

        {activeView === 'host' && (
          <HostView
            system={system}
            envManaged={authStatus.envManaged}
            onLogout={handleLogout}
          />
        )}

        {activeView === 'guide' && <GuideHubView />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>ZeroHost — your self-hosted application and SQLite database control panel.</p>
          <div className="flex items-center gap-5 shrink-0">
            <button type="button" onClick={() => handleNavigate('apps')} className="hover:text-slate-900 cursor-pointer">
              Apps
            </button>
            <button type="button" onClick={() => handleNavigate('databases')} className="hover:text-slate-900 cursor-pointer">
              Databases
            </button>
            <button type="button" onClick={() => handleNavigate('host')} className="hover:text-slate-900 cursor-pointer">
              Host
            </button>
            <button type="button" onClick={() => handleNavigate('guide')} className="hover:text-slate-900 cursor-pointer">
              Guide
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
