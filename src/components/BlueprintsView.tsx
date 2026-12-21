import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { filterBlueprints } from '../lib/planner';
import type {
  AppRuntime,
  Blueprint,
  CardFilter,
  HostingStrategy,
} from '../types';

interface BlueprintsViewProps {
  blueprints: Blueprint[];
  selectedBlueprintId: string;
  onSelectBlueprint: (blueprint: Blueprint, navigateTo: 'guide' | 'configs') => void;
  onOpenCompare: () => void;
}

const RUNTIME_OPTIONS: { value: AppRuntime | 'all'; label: string }[] = [
  { value: 'all', label: 'All runtimes' },
  { value: 'node', label: 'Node.js' },
  { value: 'react-fullstack', label: 'React Full-Stack' },
  { value: 'python', label: 'Python' },
  { value: 'docker', label: 'Docker' },
];

const STRATEGY_OPTIONS: { value: HostingStrategy; label: string }[] = [
  { value: 'all', label: 'All paths' },
  { value: 'cloud-free', label: 'Free cloud tier' },
  { value: 'home-self-host', label: 'Self-host at home' },
];

export function BlueprintsView({
  blueprints,
  selectedBlueprintId,
  onSelectBlueprint,
  onOpenCompare,
}: BlueprintsViewProps) {
  const [strategy, setStrategy] = useState<HostingStrategy>('all');
  const [cardFilter, setCardFilter] = useState<CardFilter>('all');
  const [runtime, setRuntime] = useState<AppRuntime | 'all'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = filterBlueprints(blueprints, {
    strategy,
    cardFilter,
    runtime,
  });

  const noCardCount = blueprints.filter((bp) => !bp.requiresCard).length;
  const alwaysOnCount = blueprints.filter((bp) => bp.alwaysOn).length;

  return (
    <div className="space-y-10">
      <section className="border-b border-slate-200 pb-8">
        <div className="max-w-3xl space-y-4">
          <p className="text-sm font-medium text-emerald-800">
            Zero-cost architecture planner · ₹0/month target
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
            Host your app and database without spending a single paise
          </h1>
          <p className="text-base leading-relaxed text-slate-600 max-w-2xl">
            Pick a verified stack below based on whether you have a credit card, want 24/7 uptime, or prefer self-hosting on your own laptop behind Indian ISP broadband. Every blueprint includes honest limits, step-by-step commands, and ready-to-deploy config files.
          </p>
        </div>

        <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-slate-200 pt-6 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-slate-500">Monthly budget</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">₹0</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Cardless blueprints</dt>
            <dd className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
              {noCardCount} of {blueprints.length}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Zero-sleep options</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {alwaysOnCount}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">HTTPS &amp; domain</dt>
            <dd className="mt-1 text-base font-semibold text-slate-900">Free subdomains</dd>
          </div>
        </dl>
      </section>

      <section aria-label="Filter blueprints" className="space-y-6">
        <div className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-600">Hosting path</span>
            <div className="inline-flex flex-wrap gap-1 rounded-md bg-slate-100 p-1">
              {STRATEGY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStrategy(option.value)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    strategy === option.value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-600">Payment card</span>
            <div className="inline-flex gap-1 rounded-md bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setCardFilter('all')}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cardFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Show all
              </button>
              <button
                type="button"
                onClick={() => setCardFilter('no-card')}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cardFilter === 'no-card'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                No credit card needed
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="runtime-filter" className="block text-xs font-medium text-slate-600">
              Application runtime
            </label>
            <select
              id="runtime-filter"
              value={runtime}
              onChange={(event) => setRuntime(event.target.value as AppRuntime | 'all')}
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700 sm:w-48"
            >
              {RUNTIME_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            Showing {filtered.length} of {blueprints.length} verified ₹0 blueprints
          </span>
          {(strategy !== 'all' || cardFilter !== 'all' || runtime !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setStrategy('all');
                setCardFilter('all');
                setRuntime('all');
              }}
              className="font-medium text-emerald-800 hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-900">
              No blueprints match those exact filters.
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Try allowing all runtimes or switching the hosting path back to All paths.
            </p>
            <button
              type="button"
              onClick={() => {
                setStrategy('all');
                setCardFilter('all');
                setRuntime('all');
              }}
              className="mt-4 inline-flex items-center rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {filtered.map((bp) => {
              const isSelected = bp.id === selectedBlueprintId;
              const isExpanded = expandedId === bp.id;

              return (
                <article
                  key={bp.id}
                  className={`p-5 sm:p-6 transition-colors ${isSelected ? 'bg-emerald-50/40' : ''}`}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">
                          {bp.strategy === 'home-self-host' ? 'Home self-hosting' : 'Free cloud tier'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={bp.requiresCard ? 'text-amber-800 font-medium' : 'text-emerald-800 font-medium'}>
                          {bp.requiresCard ? 'Card verification hold' : 'No card required'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{bp.alwaysOn ? 'Always on' : 'Sleeps when idle'}</span>
                        {isSelected && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-emerald-800">Selected stack</span>
                          </>
                        )}
                      </div>

                      <h2 className="text-xl font-semibold text-slate-900">{bp.name}</h2>
                      <p className="text-sm leading-relaxed text-slate-600">{bp.tagline}</p>

                      <dl className="grid gap-x-6 gap-y-2 pt-2 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-slate-500">Hosting &amp; Compute</dt>
                          <dd className="font-medium text-slate-900">{bp.computeLabel}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Database</dt>
                          <dd className="font-medium text-slate-900">{bp.databaseLabel}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Domain &amp; HTTPS</dt>
                          <dd className="text-slate-700">{bp.domainLabel}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Uptime / sleep</dt>
                          <dd className="text-slate-700">{bp.sleepBehavior}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="flex flex-col items-start gap-3 lg:items-end lg:min-w-[200px]">
                      <div className="lg:text-right">
                        <span className="block text-xs text-slate-500">Estimated cost</span>
                        <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                          ₹{bp.monthlyCostInr}
                          <span className="text-sm font-normal text-slate-500">/mo</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectBlueprint(bp, 'guide')}
                          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                        >
                          <span>Use this blueprint</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectBlueprint(bp, 'configs')}
                          className="inline-flex items-center rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Get configs
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : bp.id)}
                        aria-expanded={isExpanded}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        <span>{isExpanded ? 'Hide cost breakdown' : 'Show cost breakdown & caveats'}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-5 space-y-4 border-t border-slate-200 pt-5">
                      <p className="text-sm text-slate-700">
                        <span className="font-semibold text-slate-900">Honest catch: </span>
                        {bp.mainCatch}
                      </p>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                              <th className="pb-2 pr-4">Layer</th>
                              <th className="pb-2 pr-4">Provider</th>
                              <th className="pb-2 pr-4">Free limit</th>
                              <th className="pb-2 text-right">Monthly cost</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {bp.costBreakdown.map((row) => (
                              <tr key={row.layer}>
                                <td className="py-2 pr-4 font-medium text-slate-900">{row.layer}</td>
                                <td className="py-2 pr-4 text-slate-700">{row.provider}</td>
                                <td className="py-2 pr-4 text-slate-600">{row.limit}</td>
                                <td className="py-2 text-right font-mono font-medium text-emerald-800 tabular-nums">
                                  {row.cost}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                        {bp.strengths.map((point) => (
                          <p key={point} className="leading-snug">
                            • {point}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4 border-t border-slate-200 pt-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Which option should you pick first?
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Match your exact situation to the simplest zero-rupee deployment path.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCompare}
            className="text-sm font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Open full comparison table
          </button>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="px-4 py-3">Your situation</th>
                <th className="px-4 py-3">Best stack</th>
                <th className="px-4 py-3">Credit card?</th>
                <th className="px-4 py-3 text-right">Monthly cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-4 py-3 font-medium text-slate-900">Fastest always-on web app</td>
                <td className="px-4 py-3 text-slate-700">Cloudflare Pages + Workers + D1</td>
                <td className="px-4 py-3 text-emerald-800">Not needed</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">₹0</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-900">Node/Python API with PostgreSQL</td>
                <td className="px-4 py-3 text-slate-700">Render Free + Neon Postgres</td>
                <td className="px-4 py-3 text-emerald-800">Not needed</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">₹0</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-900">True self-hosting from scratch</td>
                <td className="px-4 py-3 text-slate-700">Old laptop + Docker + Tailscale Funnel</td>
                <td className="px-4 py-3 text-emerald-800">Not needed</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">₹0</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-900">Strongest 24/7 cloud VPS (2 OCPU, 12 GB)</td>
                <td className="px-4 py-3 text-slate-700">Oracle Cloud Always Free + Caddy + DuckDNS</td>
                <td className="px-4 py-3 text-amber-800">Temp hold only</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">₹0</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
