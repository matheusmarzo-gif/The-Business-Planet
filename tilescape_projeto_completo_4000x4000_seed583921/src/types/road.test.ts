import assert from 'node:assert/strict';
import test from 'node:test';
import { hasRoadConnectedToAssembly } from './road.js';

const city = { id: 'city-a', centerX: 20, centerY: 20 };

test('detects roads connected to the assembly and ignores isolated or other-city roads', () => {
  assert.equal(
    hasRoadConnectedToAssembly(city, [{ x: 22, y: 20, cityId: 'city-a' }]),
    true,
  );
  assert.equal(
    hasRoadConnectedToAssembly(city, [{ x: 23, y: 20, cityId: 'city-a' }]),
    false,
  );
  assert.equal(
    hasRoadConnectedToAssembly(city, [{ x: 22, y: 20, cityId: 'city-b' }]),
    false,
  );
});
