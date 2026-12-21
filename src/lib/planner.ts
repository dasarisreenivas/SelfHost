import type {
  AppRuntime,
  Blueprint,
  CardFilter,
  CompareCategory,
  ComparisonItem,
  HostingStrategy,
} from '../types';

export interface BlueprintFilterState {
  runtime: AppRuntime | 'all';
  cardFilter: CardFilter;
  strategy: HostingStrategy;
}

export function filterBlueprints(
  blueprints: Blueprint[],
  filters: BlueprintFilterState
): Blueprint[] {
  return blueprints.filter((bp) => {
    if (filters.cardFilter === 'no-card' && bp.requiresCard) {
      return false;
    }
    if (filters.strategy !== 'all' && bp.strategy !== filters.strategy) {
      return false;
    }
    if (
      filters.runtime !== 'all' &&
      !bp.supportedRuntimes.includes(filters.runtime)
    ) {
      return false;
    }
    return true;
  });
}

export function filterComparisonItems(
  items: ComparisonItem[],
  options: {
    category: CompareCategory;
    cardFilter: CardFilter;
    query: string;
  }
): ComparisonItem[] {
  const normalized = options.query.trim().toLowerCase();

  const matched = items.filter((item) => {
    if (options.category !== 'all' && item.category !== options.category) {
      return false;
    }
    if (options.cardFilter === 'no-card' && item.requiresCard) {
      return false;
    }
    if (!normalized) {
      return true;
    }
    const haystack = [
      item.name,
      item.typeLabel,
      item.freeAllowance,
      item.bestUseCase,
      item.watchOut,
      item.inactivityRule,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });

  if (!normalized) {
    return matched;
  }

  return matched.sort((a, b) => {
    const aName = a.name.toLowerCase().includes(normalized) ? 0 : 1;
    const bName = b.name.toLowerCase().includes(normalized) ? 0 : 1;
    return aName - bName;
  });
}

export function getChecklistProgress(
  blueprint: Blueprint,
  completedIds: Record<string, boolean>
): { completed: number; total: number; percent: number } {
  const total = blueprint.steps.length;
  if (total === 0) {
    return { completed: 0, total: 0, percent: 0 };
  }
  const completed = blueprint.steps.reduce(
    (count, step) => count + (completedIds[step.id] ? 1 : 0),
    0
  );
  const percent = Math.round((completed / total) * 100);
  return { completed, total, percent };
}

export function calculateMonthlySpendInr(blueprint: Blueprint): number {
  return blueprint.monthlyCostInr;
}

export function sanitizeSlug(raw: string, fallback = 'my-zero-app'): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || fallback;
}

export function normalizePort(raw: number, fallback = 3000): number {
  if (!Number.isFinite(raw)) {
    return fallback;
  }
  const intPort = Math.round(raw);
  if (intPort < 80 || intPort > 65535) {
    return fallback;
  }
  return intPort;
}
