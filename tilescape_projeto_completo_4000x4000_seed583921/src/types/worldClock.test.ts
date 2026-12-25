import assert from 'node:assert/strict';
import test from 'node:test';
import { isPastDynamicPricingTime } from './worldClock.js';

test('dynamic pricing becomes due at 23:30 game time', () => {
  assert.equal(isPastDynamicPricingTime(23, 29), false);
  assert.equal(isPastDynamicPricingTime(23, 30), true);
  assert.equal(isPastDynamicPricingTime(23, 59), true);
  assert.equal(isPastDynamicPricingTime(0, 0), false);
});

test('dynamic pricing rejects invalid clock values', () => {
  assert.equal(isPastDynamicPricingTime(24, 0), false);
  assert.equal(isPastDynamicPricingTime(23, 60), false);
  assert.equal(isPastDynamicPricingTime(23.5, 30), false);
});
