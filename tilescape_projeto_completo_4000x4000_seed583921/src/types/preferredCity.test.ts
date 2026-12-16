import assert from 'node:assert/strict';
import test from 'node:test';
import { selectPreferredCity } from './preferredCity.js';

test('selects the city with the most patrimony', () => {
  assert.deepEqual(
    selectPreferredCity([
      { cityId: 'city-a', patrimony: 100 },
      { cityId: 'city-b', patrimony: 250 },
      { cityId: 'city-c', patrimony: 50 },
    ]),
    { cityId: 'city-b', patrimony: 250 },
  );
});

test('breaks patrimony ties by city ID and handles an empty city list', () => {
  assert.deepEqual(
    selectPreferredCity([
      { cityId: 'city-b', patrimony: 100 },
      { cityId: 'city-a', patrimony: 100 },
    ]),
    { cityId: 'city-a', patrimony: 100 },
  );
  assert.equal(selectPreferredCity([]), null);
});

test('rejects invalid city patrimony', () => {
  assert.throws(
    () => selectPreferredCity([{ cityId: 'city-a', patrimony: Number.NaN }]),
    RangeError,
  );
});
