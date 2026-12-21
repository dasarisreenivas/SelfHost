import test from 'node:test';
import assert from 'node:assert/strict';
import { BLUEPRINTS } from '../data/blueprints';
import { COMPARISON_ITEMS } from '../data/comparison';
import {
  filterBlueprints,
  filterComparisonItems,
  getChecklistProgress,
  normalizePort,
  sanitizeSlug,
} from './planner';

test('filterBlueprints excludes card-required stacks when no-card filter is active', () => {
  const noCard = filterBlueprints(BLUEPRINTS, {
    runtime: 'all',
    cardFilter: 'no-card',
    strategy: 'all',
  });
  assert.ok(noCard.length >= 3);
  assert.equal(noCard.some((bp) => bp.requiresCard), false);
});

test('filterBlueprints filters by home self-hosting strategy and runtime', () => {
  const home = filterBlueprints(BLUEPRINTS, {
    runtime: 'docker',
    cardFilter: 'no-card',
    strategy: 'home-self-host',
  });
  assert.equal(home.length, 1);
  assert.equal(home[0].id, 'home-self-host');
});

test('filterComparisonItems supports category, card filter, and search query', () => {
  const neon = filterComparisonItems(COMPARISON_ITEMS, {
    category: 'database',
    cardFilter: 'no-card',
    query: 'neon',
  });
  assert.ok(neon.length >= 1);
  assert.equal(neon[0].name, 'Neon');

  const cardlessHosts = filterComparisonItems(COMPARISON_ITEMS, {
    category: 'hosting',
    cardFilter: 'no-card',
    query: '',
  });
  assert.equal(cardlessHosts.some((item) => item.requiresCard), false);
});

test('getChecklistProgress computes accurate completion percentage', () => {
  const bp = BLUEPRINTS[0];
  const progress = getChecklistProgress(bp, {
    [bp.steps[0].id]: true,
    [bp.steps[1].id]: true,
  });
  assert.equal(progress.completed, 2);
  assert.equal(progress.total, bp.steps.length);
  assert.equal(progress.percent, Math.round((2 / bp.steps.length) * 100));
});

test('sanitizeSlug and normalizePort guard against invalid inputs', () => {
  assert.equal(sanitizeSlug('  My Invoice API!!  '), 'my-invoice-api');
  assert.equal(sanitizeSlug('   '), 'my-zero-app');
  assert.equal(normalizePort(8080), 8080);
  assert.equal(normalizePort(12, 3000), 3000);
  assert.equal(normalizePort(Number.NaN, 3000), 3000);
});
