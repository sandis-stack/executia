/**
 * BACKLOG-1223 / CTO-D2257 §7 — hero journey reads calculator annualLoss + currency.
 * Never "$0 at risk" from legacy estimatedExecutionLoss default.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHeroJourney, resolveHeroProfileLoss } from '../assets/homepage-hero.js';
import { formatCurrency } from '../assets/execution-value-engine.js';

test('D2257 §7: new calculator shape → NOK at-risk detail; profile complete', () => {
  const ctx = {
    calculator: {
      currency: 'NOK',
      results: { annualLoss: 510000, hoursPerYear: 120 },
    },
    assessment: null,
    engine: null,
  };
  const loss = resolveHeroProfileLoss(ctx);
  assert.deepEqual(loss, { value: 510000, currency: 'NOK' });
  const steps = buildHeroJourney(ctx);
  const profile = steps.find((s) => s.id === 'profile');
  assert.equal(profile.complete, true);
  assert.equal(profile.status, 'complete');
  assert.equal(profile.detail, `${formatCurrency(510000, 'NOK')} at risk`);
  assert.match(profile.detail, /510[\s\u00a0]?000/);
  assert.match(profile.detail, /kr/i);
  assert.doesNotMatch(profile.detail, /\$/);
});

test('D2257 §7: legacy estimatedExecutionLoss with currency still works', () => {
  const ctx = {
    calculator: {
      currency: 'EUR',
      results: { estimatedExecutionLoss: { value: 250000, kind: 'Estimated' } },
    },
    assessment: null,
    engine: null,
  };
  const steps = buildHeroJourney(ctx);
  const profile = steps.find((s) => s.id === 'profile');
  assert.equal(profile.complete, true);
  assert.equal(profile.detail, `${formatCurrency(250000, 'EUR')} at risk`);
  assert.doesNotMatch(profile.detail, /\$/);
});

test('D2257 §7: new shape without estimatedExecutionLoss and annualLoss 0 → not-yet, incomplete', () => {
  const ctx = {
    calculator: {
      currency: 'NOK',
      results: { annualLoss: 0, hoursPerYear: 0 },
    },
    assessment: null,
    engine: null,
  };
  assert.equal(resolveHeroProfileLoss(ctx), null);
  const steps = buildHeroJourney(ctx);
  const profile = steps.find((s) => s.id === 'profile');
  assert.equal(profile.complete, false);
  assert.equal(profile.detail, 'Build your execution profile');
  assert.doesNotMatch(profile.detail, /\$0|\$/);
});

test('D2257 §7: empty / missing calculator → Build your execution profile; no \$0', () => {
  for (const ctx of [
    { calculator: null, assessment: null, engine: null },
    { calculator: { currency: 'USD', results: {} }, assessment: null, engine: null },
    {
      calculator: {
        results: { estimatedExecutionLoss: { value: 0 } },
      },
      assessment: null,
      engine: null,
    },
  ]) {
    const steps = buildHeroJourney(ctx);
    const profile = steps.find((s) => s.id === 'profile');
    assert.equal(profile.complete, false);
    assert.equal(profile.detail, 'Build your execution profile');
    assert.doesNotMatch(JSON.stringify(steps), /\$0/);
  }
});

test('D2257 §7: currency defaults to NOK when calculator omits currency', () => {
  const ctx = {
    calculator: { results: { annualLoss: 510000 } },
    assessment: null,
    engine: null,
  };
  assert.equal(resolveHeroProfileLoss(ctx).currency, 'NOK');
  const profile = buildHeroJourney(ctx).find((s) => s.id === 'profile');
  assert.match(profile.detail, /kr/i);
  assert.doesNotMatch(profile.detail, /\$/);
});
