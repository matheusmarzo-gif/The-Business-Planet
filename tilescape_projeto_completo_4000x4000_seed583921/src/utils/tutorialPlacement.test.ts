import assert from 'node:assert/strict';
import test from 'node:test';
import { getResidencePlacementError, type ResidentialBuilding } from '../types/residence.js';
import type { CityAssembly } from '../types/city.js';
import { findTutorialPlacementPosition } from './tutorialPlacement.js';

const city: CityAssembly = {
  id: 'tutorial-city',
  name: 'Tutorial',
  centerX: 20,
  centerY: 20,
  minimumWage: 1,
  population: 0,
  wellbeing: 0,
  economy: 0,
  zones: [
    {
      id: 'rural-zone',
      cityId: 'tutorial-city',
      type: 'rural',
      minX: 10,
      minY: 10,
      maxX: 30,
      maxY: 30,
    },
    {
      id: 'urban-zone',
      cityId: 'tutorial-city',
      type: 'urban',
      minX: 22,
      minY: 10,
      maxX: 34,
      maxY: 30,
    },
  ],
};

const land = () => true;
const map = { width: 40, height: 40 };

test('finds the nearest valid rural warehouse location beside a road', () => {
  const roads = [{ x: 18, y: 20 }];
  const position = findTutorialPlacementPosition(
    'warehouse',
    city,
    [city],
    [],
    roads,
    land,
    map,
    { x: city.centerX, y: city.centerY },
  );

  assert.ok(position);
  assert.equal(
    getResidencePlacementError('warehouse', position, [city], [], roads, land, map),
    null,
  );
  assert.equal(
    Math.abs(position.x + 2 - city.centerX) +
      Math.abs(position.y + 2 - city.centerY),
    4,
  );
});

test('returns no tutorial location when no eligible road-adjacent land is available', () => {
  const position = findTutorialPlacementPosition(
    'house_poor1',
    city,
    [city],
    [],
    [],
    land,
    map,
    { x: 20, y: 20 },
  );

  assert.equal(position, null);
});

test('finds an urban residence near the warehouse without overlapping it', () => {
  const warehouse: Pick<ResidentialBuilding, 'type' | 'x' | 'y'> = {
    type: 'warehouse',
    x: 14,
    y: 16,
  };
  const roads = [{ x: 21, y: 20 }];
  const position = findTutorialPlacementPosition(
    'house_poor1',
    city,
    [city],
    [warehouse],
    roads,
    land,
    map,
    { x: warehouse.x + 2, y: warehouse.y + 2 },
  );

  assert.ok(position);
  assert.equal(
    getResidencePlacementError('house_poor1', position, [city], [warehouse], roads, land, map),
    null,
  );
  assert.ok(position.x >= 22);
});
