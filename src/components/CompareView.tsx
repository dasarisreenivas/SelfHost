import { Search } from 'lucide-react';
import { useState } from 'react';
import { COMPARISON_ITEMS, HIDDEN_TRAPS } from '../data/comparison';
import { filterComparisonItems } from '../lib/planner';
import type { CardFilter, CompareCategory } from '../types';

const CATEGORY_TABS: { value: CompareCategory; label: string }[] = [
  { value: 'all', label: 'All providers' },
  { value: 'hosting', label: 'Hosting' },
  { value: 'database', label: 'Databases' },
  { value: 'domain', label: 'Domains & HTTPS' },
];

export function CompareView() {
  const [category, setCategory] = useState<CompareCategory>('all');
  const [cardFilter, setCardFilter] = useState<CardFilter>('all');
  const [query, setQuery] = useState('');

  const filtered = filterComparisonItems(COMPARISON_ITEMS, {
    category,
    cardFilter,
    query,
  });

  return (
    <div className="space-y-10">
      <section className="space-y-2">
        <p className="text-sm font-medium text-emerald-800">Honest limits comparison</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Free hosting, database, and domain limits side by side
        </h1>
        <p className="max-w-2xl text-sm text-slate-600">
          Every allowance, credit card rule, sleep timeout, and deletion trap verified so you never get locked out or surprised by a bill.
        </p>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1 rounded-md bg-slate-100 p-1">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setCategory(tab.value)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === tab.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={cardFilter === 'no-card'}
                onChange={(event) => setCardFilter(event.target.checked ? 'no-card' : 'all')}
                className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
              />
              <span>No card only</span>
            </label>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search providers and limits"
                placeholder="Search Neon, Oracle, SQLite..."
                className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700 sm:w-64"
              />
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 tabular-nums">
          Showing {filtered.length} of {COMPARISON_ITEMS.length} entries
        </p>

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-900">No providers match “{query}”.</p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setCardFilter('all');
                setQuery('');
              }}
              className="mt-3 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
            >
              Reset search and filters
            </button>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto rounded-lg border border-slate-200 bg-white md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="px-4 py-3">Provider</th>
                    <th className="px-4 py-3">Free allowance</th>
                    <th className="px-4 py-3">Card rule</th>
                    <th className="px-4 py-3">Sleep / expiry</th>
                    <th className="px-4 py-3">Watch out for</th>
                    <th className="px-4 py-3 text-right">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => (
                    <tr key={item.id} className="align-top transition-colors hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900 whitespace-nowrap">{item.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{item.typeLabel}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{item.freeAllowance}</td>
                      <td
                        className={`px-4 py-3.5 text-xs font-medium whitespace-nowrap ${
                          item.requiresCard ? 'text-amber-800' : 'text-emerald-800'
                        }`}
                      >
                        {item.cardNote}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">{item.inactivityRule}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">{item.watchOut}</td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {item.monthlyCost.includes('(') ? (
                          <div>
                            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                              {item.monthlyCost.split(' (')[0]}
                            </span>
                            <span className="block text-[11px] font-medium text-amber-800">
                              {item.monthlyCost.split(' (')[1].replace(')', '')}
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {item.monthlyCost}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white md:hidden">
              {filtered.map((item) => (
                <article key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">{item.name}</h2>
                      <p className="text-xs text-slate-500">
                        {item.typeLabel} ·{' '}
                        <span className={item.requiresCard ? 'text-amber-800 font-medium' : 'text-emerald-800 font-medium'}>
                          {item.cardNote}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                      {item.monthlyCost}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">{item.freeAllowance}</p>
                  <p className="text-xs text-slate-600">
                    <span className="font-medium text-slate-800">Sleep/expiry:</span> {item.inactivityRule}
                  </p>
                  <p className="text-xs text-slate-600">
                    <span className="font-medium text-slate-800">Watch out:</span> {item.watchOut}
                  </p>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="space-y-4 border-t border-slate-200 pt-8">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Common free-tier traps to avoid</h2>
          <p className="mt-1 text-sm text-slate-600">
            Save yourself from wiped databases, surprise pauses, and home-router port forwarding dead ends.
          </p>
        </div>

        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {HIDDEN_TRAPS.map((trap) => (
            <div key={trap.id} className="grid gap-3 p-5 md:grid-cols-[220px_1fr_1fr]">
              <p className="text-sm font-semibold text-slate-900">{trap.provider}</p>
              <p className="text-sm text-slate-700">
                <span className="font-medium text-amber-800">Trap: </span>
                {trap.trap}
              </p>
              <p className="text-sm text-slate-700">
                <span className="font-medium text-emerald-800">Safe move: </span>
                {trap.safeAlternative}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
