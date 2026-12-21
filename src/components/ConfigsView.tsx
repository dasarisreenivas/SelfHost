import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { generateConfigBundle } from '../lib/generators';
import { sanitizeSlug } from '../lib/planner';
import type {
  AppRuntime,
  Blueprint,
  ConfigOptions,
  DatabaseEngine,
  DomainMethod,
} from '../types';
import { CopyButton } from './CopyButton';

interface ConfigsViewProps {
  blueprints: Blueprint[];
  configOptions: ConfigOptions;
  onChangeOptions: (next: ConfigOptions) => void;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.split('/').pop() || filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function ConfigsView({
  blueprints,
  configOptions,
  onChangeOptions,
}: ConfigsViewProps) {
  const files = useMemo(() => generateConfigBundle(configOptions), [configOptions]);
  const [selectedFilename, setSelectedFilename] = useState<string>(files[0]?.filename ?? 'docker-compose.yml');

  const activeFile =
    files.find((file) => file.filename === selectedFilename) ?? files[0];

  const handleBlueprintPreset = (blueprintId: string) => {
    const bp = blueprints.find((item) => item.id === blueprintId);
    if (!bp) {
      return;
    }
    const nextOptions: ConfigOptions = {
      ...configOptions,
      blueprintId: bp.id,
      runtime: bp.defaultRuntime,
      dbEngine: bp.defaultDbEngine,
      domainMethod: bp.defaultDomainMethod,
      port: bp.defaultPort,
    };
    const nextFiles = generateConfigBundle(nextOptions);
    if (nextFiles[0]) {
      setSelectedFilename(nextFiles[0].filename);
    }
    onChangeOptions(nextOptions);
  };

  const handleDownloadBundle = () => {
    const slug = sanitizeSlug(configOptions.projectName);
    const combined = files
      .map(
        (file) =>
          `========================================\nFILE: ${file.filename}\nPURPOSE: ${file.purpose}\n========================================\n${file.content}\n`
      )
      .join('\n');
    downloadTextFile(`${slug}-zerohost-configs.txt`, combined);
  };

  const previewSlug = sanitizeSlug(configOptions.projectName);

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-800">Ready-to-deploy config generator</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Generate your project deployment files
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Customize your project name, runtime, port, and database engine. Every file updates instantly with secure defaults, non-root containers, and private database networking.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadBundle}
          className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Download all files</span>
        </button>
      </section>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <form
          onSubmit={(event) => event.preventDefault()}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 self-start"
          aria-label="Configuration parameters"
        >
          <div className="space-y-1.5">
            <label htmlFor="cfg-blueprint" className="block text-xs font-medium text-slate-700">
              Target blueprint
            </label>
            <select
              id="cfg-blueprint"
              value={configOptions.blueprintId}
              onChange={(event) => handleBlueprintPreset(event.target.value)}
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
            >
              {blueprints.map((bp) => (
                <option key={bp.id} value={bp.id}>
                  {bp.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cfg-project" className="block text-xs font-medium text-slate-700">
              Project name
            </label>
            <input
              id="cfg-project"
              type="text"
              value={configOptions.projectName}
              onChange={(event) =>
                onChangeOptions({ ...configOptions, projectName: event.target.value })
              }
              placeholder="my-zero-app"
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
            />
            <p className="text-xs text-slate-500">
              Container &amp; URL slug: <span className="font-mono text-slate-700">{previewSlug}</span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="cfg-runtime" className="block text-xs font-medium text-slate-700">
                Runtime
              </label>
              <select
                id="cfg-runtime"
                value={configOptions.runtime}
                onChange={(event) =>
                  onChangeOptions({
                    ...configOptions,
                    runtime: event.target.value as AppRuntime,
                  })
                }
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
              >
                <option value="node">Node.js</option>
                <option value="react-fullstack">React + Node</option>
                <option value="python">Python FastAPI</option>
                <option value="docker">Docker custom</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cfg-port" className="block text-xs font-medium text-slate-700">
                App port
              </label>
              <input
                id="cfg-port"
                type="number"
                min={80}
                max={65535}
                value={configOptions.port}
                onChange={(event) =>
                  onChangeOptions({
                    ...configOptions,
                    port: Number(event.target.value) || 3000,
                  })
                }
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cfg-db" className="block text-xs font-medium text-slate-700">
              Database engine
            </label>
            <select
              id="cfg-db"
              value={configOptions.dbEngine}
              onChange={(event) =>
                onChangeOptions({
                  ...configOptions,
                  dbEngine: event.target.value as DatabaseEngine,
                })
              }
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
            >
              <option value="postgres">PostgreSQL (Docker or Neon)</option>
              <option value="sqlite">SQLite (persistent volume)</option>
              <option value="d1">Cloudflare D1 (SQLite)</option>
              <option value="libsql">Turso (libSQL SQLite)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cfg-domain-method" className="block text-xs font-medium text-slate-700">
              Domain &amp; HTTPS method
            </label>
            <select
              id="cfg-domain-method"
              value={configOptions.domainMethod}
              onChange={(event) =>
                onChangeOptions({
                  ...configOptions,
                  domainMethod: event.target.value as DomainMethod,
                })
              }
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
            >
              <option value="platform">Platform free URL (HTTPS)</option>
              <option value="tailscale">Tailscale Funnel (*.ts.net)</option>
              <option value="duckdns">DuckDNS (*.duckdns.org) + Caddy</option>
              <option value="custom">Custom domain + Caddy</option>
            </select>
          </div>

          {(configOptions.domainMethod === 'duckdns' ||
            configOptions.domainMethod === 'tailscale' ||
            configOptions.domainMethod === 'custom') && (
            <div className="space-y-1.5">
              <label htmlFor="cfg-domain-handle" className="block text-xs font-medium text-slate-700">
                {configOptions.domainMethod === 'custom' ? 'Your domain name' : 'Subdomain handle'}
              </label>
              <input
                id="cfg-domain-handle"
                type="text"
                value={configOptions.domainHandle}
                onChange={(event) =>
                  onChangeOptions({ ...configOptions, domainHandle: event.target.value })
                }
                placeholder={
                  configOptions.domainMethod === 'custom' ? 'app.yourdomain.com' : previewSlug
                }
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700"
              />
            </div>
          )}
        </form>

        <div className="min-w-0 space-y-4">
          <div
            role="tablist"
            aria-label="Generated configuration files"
            className="flex gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-1"
          >
            {files.map((file) => {
              const isSelected = file.filename === activeFile.filename;
              return (
                <button
                  key={file.filename}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  onClick={() => setSelectedFilename(file.filename)}
                  className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {file.filename}
                </button>
              );
            })}
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
            <div className="flex flex-col gap-3 border-b border-slate-800 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold text-white">{activeFile.filename}</p>
                <p className="mt-0.5 text-xs text-slate-400">{activeFile.purpose}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <CopyButton
                  text={activeFile.content}
                  label="Copy file"
                  ariaLabel={`Copy ${activeFile.filename}`}
                  className="border-slate-700 bg-slate-900 text-slate-100 hover:border-slate-500 hover:text-white"
                />
                <button
                  type="button"
                  onClick={() => downloadTextFile(activeFile.filename, activeFile.content)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </button>
              </div>
            </div>
            <pre className="max-h-[520px] overflow-auto p-4 text-xs leading-6 text-slate-100">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
