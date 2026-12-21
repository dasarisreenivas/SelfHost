import { useEffect, useState } from 'react';
import { BLUEPRINTS } from '../data/blueprints';
import type { Blueprint, ConfigOptions, GuideSubTab } from '../types';
import { BlueprintsView } from './BlueprintsView';
import { CompareView } from './CompareView';
import { ConfigsView } from './ConfigsView';
import { GuideView } from './GuideView';

const GUIDE_STORAGE_KEY = 'zerohost-guide-v1';

interface GuideState {
  selectedBlueprintId: string;
  completedSteps: Record<string, boolean>;
  configOptions: ConfigOptions;
}

const DEFAULT_BP = BLUEPRINTS[0];

const DEFAULT_GUIDE_STATE: GuideState = {
  selectedBlueprintId: DEFAULT_BP.id,
  completedSteps: {},
  configOptions: {
    projectName: 'my-zero-app',
    runtime: DEFAULT_BP.defaultRuntime,
    port: DEFAULT_BP.defaultPort,
    dbEngine: DEFAULT_BP.defaultDbEngine,
    blueprintId: DEFAULT_BP.id,
    domainMethod: DEFAULT_BP.defaultDomainMethod,
    domainHandle: 'my-zero-app',
  },
};

function loadGuideState(): GuideState {
  try {
    const raw = localStorage.getItem(GUIDE_STORAGE_KEY);
    if (!raw) return DEFAULT_GUIDE_STATE;
    const parsed = JSON.parse(raw) as Partial<GuideState>;
    const validId = BLUEPRINTS.some((b) => b.id === parsed.selectedBlueprintId)
      ? (parsed.selectedBlueprintId as string)
      : DEFAULT_BP.id;
    return {
      selectedBlueprintId: validId,
      completedSteps:
        parsed.completedSteps && typeof parsed.completedSteps === 'object'
          ? parsed.completedSteps
          : {},
      configOptions: parsed.configOptions
        ? { ...DEFAULT_GUIDE_STATE.configOptions, ...parsed.configOptions }
        : DEFAULT_GUIDE_STATE.configOptions,
    };
  } catch {
    return DEFAULT_GUIDE_STATE;
  }
}

const SUB_TABS: { id: GuideSubTab; label: string }[] = [
  { id: 'blueprints', label: 'Hosting stacks' },
  { id: 'walkthrough', label: 'Deploy checklist' },
  { id: 'configs', label: 'Config generator' },
  { id: 'compare', label: 'Compare limits' },
];

export function GuideHubView() {
  const [subTab, setSubTab] = useState<GuideSubTab>('blueprints');
  const [state, setState] = useState<GuideState>(loadGuideState);

  useEffect(() => {
    try {
      localStorage.setItem(GUIDE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const selectedBlueprint =
    BLUEPRINTS.find((bp) => bp.id === state.selectedBlueprintId) ?? DEFAULT_BP;

  const handleSelectBlueprint = (blueprint: Blueprint, navigateTo: 'guide' | 'configs') => {
    setState((prev) => ({
      ...prev,
      selectedBlueprintId: blueprint.id,
      configOptions: {
        ...prev.configOptions,
        blueprintId: blueprint.id,
        runtime: blueprint.defaultRuntime,
        dbEngine: blueprint.defaultDbEngine,
        domainMethod: blueprint.defaultDomainMethod,
        port: blueprint.defaultPort,
      },
    }));
    setSubTab(navigateTo === 'configs' ? 'configs' : 'walkthrough');
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="space-y-8">
      <div
        role="tablist"
        aria-label="Zero-cost hosting guide sections"
        className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1"
      >
        {SUB_TABS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={subTab === tab.id}
            onClick={() => {
              setSubTab(tab.id);
              window.scrollTo({ top: 0 });
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'blueprints' && (
        <BlueprintsView
          blueprints={BLUEPRINTS}
          selectedBlueprintId={selectedBlueprint.id}
          onSelectBlueprint={handleSelectBlueprint}
          onOpenCompare={() => {
            setSubTab('compare');
            window.scrollTo({ top: 0 });
          }}
        />
      )}

      {subTab === 'walkthrough' && (
        <GuideView
          blueprints={BLUEPRINTS}
          selectedBlueprint={selectedBlueprint}
          completedSteps={state.completedSteps}
          onSelectBlueprintId={(id) => {
            const bp = BLUEPRINTS.find((item) => item.id === id);
            if (!bp) return;
            setState((prev) => ({
              ...prev,
              selectedBlueprintId: bp.id,
              configOptions: {
                ...prev.configOptions,
                blueprintId: bp.id,
                runtime: bp.defaultRuntime,
                dbEngine: bp.defaultDbEngine,
                domainMethod: bp.defaultDomainMethod,
                port: bp.defaultPort,
              },
            }));
          }}
          onToggleStep={(stepId) =>
            setState((prev) => ({
              ...prev,
              completedSteps: {
                ...prev.completedSteps,
                [stepId]: !prev.completedSteps[stepId],
              },
            }))
          }
          onResetBlueprintSteps={(blueprint) =>
            setState((prev) => {
              const next = { ...prev.completedSteps };
              for (const step of blueprint.steps) {
                delete next[step.id];
              }
              return { ...prev, completedSteps: next };
            })
          }
          onOpenConfigs={() => {
            setSubTab('configs');
            window.scrollTo({ top: 0 });
          }}
        />
      )}

      {subTab === 'configs' && (
        <ConfigsView
          blueprints={BLUEPRINTS}
          configOptions={state.configOptions}
          onChangeOptions={(configOptions) =>
            setState((prev) => ({
              ...prev,
              selectedBlueprintId: configOptions.blueprintId,
              configOptions,
            }))
          }
        />
      )}

      {subTab === 'compare' && <CompareView />}
    </div>
  );
}
