import { FileCode2, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { getChecklistProgress } from '../lib/planner';
import type { Blueprint } from '../types';
import { CopyButton } from './CopyButton';

interface GuideViewProps {
  blueprints: Blueprint[];
  selectedBlueprint: Blueprint;
  completedSteps: Record<string, boolean>;
  onSelectBlueprintId: (id: string) => void;
  onToggleStep: (stepId: string) => void;
  onResetBlueprintSteps: (blueprint: Blueprint) => void;
  onOpenConfigs: () => void;
}

export function GuideView({
  blueprints,
  selectedBlueprint,
  completedSteps,
  onSelectBlueprintId,
  onToggleStep,
  onResetBlueprintSteps,
  onOpenConfigs,
}: GuideViewProps) {
  const [hideCompleted, setHideCompleted] = useState(false);
  const progress = getChecklistProgress(selectedBlueprint, completedSteps);

  const visibleSteps = hideCompleted
    ? selectedBlueprint.steps.filter((step) => !completedSteps[step.id])
    : selectedBlueprint.steps;

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-emerald-800">Step-by-step deployment guide</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              {selectedBlueprint.name}
            </h1>
          </div>
          <button
            type="button"
            onClick={onOpenConfigs}
            className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <FileCode2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <span>Generate config files</span>
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Choose deployment guide"
          className="flex gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-1"
        >
          {blueprints.map((bp) => {
            const isSelected = bp.id === selectedBlueprint.id;
            return (
              <button
                key={bp.id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => onSelectBlueprintId(bp.id)}
                className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {bp.name.split(' + ')[0]}
                {bp.id === 'render-neon' ? ' + Neon' : bp.id === 'render-turso' ? ' + Turso' : ''}
              </button>
            );
          })}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Deployment progress</h2>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {progress.completed} of {progress.total} steps completed ({progress.percent}%)
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hideCompleted}
                    onChange={(event) => setHideCompleted(event.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                  />
                  <span>Hide completed</span>
                </label>
                {progress.completed > 0 && (
                  <button
                    type="button"
                    onClick={() => onResetBlueprintSteps(selectedBlueprint)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>
            <div
              className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={progress.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Deployment checklist progress"
            >
              <div
                className="h-full bg-emerald-700 transition-[transform] duration-200 origin-left"
                style={{ transform: `scaleX(${progress.percent / 100})` }}
              />
            </div>
          </div>

          {visibleSteps.length === 0 ? (
            <div className="rounded-lg border border-dashed border-emerald-300 bg-emerald-50/40 p-8 text-center">
              <p className="text-base font-semibold text-slate-900">
                Every step for this stack is checked off.
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Turn off “Hide completed” to review your commands or generate fresh config files.
              </p>
              <button
                type="button"
                onClick={() => setHideCompleted(false)}
                className="mt-4 inline-flex items-center rounded-md bg-white px-4 py-2 text-xs font-medium text-slate-800 border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Show all steps
              </button>
            </div>
          ) : (
            <ol className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {visibleSteps.map((step) => {
                const isDone = Boolean(completedSteps[step.id]);
                const inputId = `step-${step.id}`;

                return (
                  <li key={step.id} className={`p-5 sm:p-6 transition-colors ${isDone ? 'bg-slate-50/70' : ''}`}>
                    <div className="flex items-start gap-4">
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={isDone}
                        onChange={() => onToggleStep(step.id)}
                        className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 accent-emerald-700 cursor-pointer"
                      />
                      <div className="min-w-0 flex-1 space-y-3">
                        <div>
                          <span className="text-xs font-medium text-slate-500">{step.phase}</span>
                          <label
                            htmlFor={inputId}
                            className={`mt-0.5 block text-base font-semibold cursor-pointer ${
                              isDone ? 'text-slate-500 line-through' : 'text-slate-900'
                            }`}
                          >
                            {step.title}
                          </label>
                          <p className="mt-1 text-sm leading-relaxed text-slate-600">
                            {step.summary}
                          </p>
                        </div>

                        {step.command && (
                          <div className="overflow-hidden rounded-md border border-slate-800 bg-slate-950">
                            <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-3.5 py-2">
                              <span className="text-xs text-slate-300 truncate">
                                {step.commandLabel ?? 'Terminal commands'}
                              </span>
                              <CopyButton
                                text={step.command}
                                label="Copy"
                                ariaLabel={`Copy command for ${step.title}`}
                                className="border-slate-700 bg-slate-900 text-slate-100 hover:border-slate-500 hover:text-white"
                              />
                            </div>
                            <pre className="overflow-x-auto p-3.5 text-xs leading-6 text-slate-100">
                              <code>{step.command}</code>
                            </pre>
                          </div>
                        )}

                        {step.verifyText && (
                          <p className="text-xs leading-relaxed text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                            <span className="font-semibold">Verify: </span>
                            {step.verifyText}
                          </p>
                        )}

                        {step.note && (
                          <p className="text-xs leading-relaxed text-slate-600">
                            <span className="font-semibold text-slate-800">Note: </span>
                            {step.note}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Cost guarantee breakdown</h2>
            <dl className="divide-y divide-slate-100 text-sm">
              {selectedBlueprint.costBreakdown.map((item) => (
                <div key={item.layer} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <dt className="font-medium text-slate-900">{item.layer}</dt>
                    <dd className="text-xs text-slate-500">{item.provider} · {item.limit}</dd>
                  </div>
                  <dd className="font-mono text-xs font-semibold text-emerald-800 tabular-nums shrink-0">
                    {item.cost}
                  </dd>
                </div>
              ))}
              <div className="flex items-center justify-between pt-3 text-sm font-semibold">
                <dt className="text-slate-900">Total monthly spend</dt>
                <dd className="font-mono text-base text-emerald-800 tabular-nums">₹0</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Before you deploy</h2>
            <p className="text-xs leading-relaxed text-slate-600">
              <span className="font-semibold text-slate-800">Card check: </span>
              {selectedBlueprint.cardDetail}.
            </p>
            <p className="text-xs leading-relaxed text-slate-600">
              <span className="font-semibold text-slate-800">Storage cap: </span>
              {selectedBlueprint.storageLimit}.
            </p>
            <p className="text-xs leading-relaxed text-slate-600">
              <span className="font-semibold text-slate-800">Catch to know: </span>
              {selectedBlueprint.mainCatch}
            </p>
          </div>
        </aside>
      </section>
    </div>
  );
}
