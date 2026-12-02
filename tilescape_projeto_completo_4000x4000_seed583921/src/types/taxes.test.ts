import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateCurrencyByWeight,
  calculateAnnualTaxes,
  calculateCapitalTax,
  calculateTerritoryAndProfitTax,
  exceedsOwnedTileLimits,
} from './taxes.js';

test('applies capital tax progressively to wallet balance above the one-million exemption', () => {
  assert.equal(calculateCapitalTax(1_000_000), 0);
  assert.equal(calculateCapitalTax(5_000_000), 20_000);
  assert.equal(calculateCapitalTax(6_000_000), 28_000);
  assert.equal(calculateCapitalTax(-1), 0);
});

test('taxes only tiles inside each territory band and uses the highest reached profit rate', () => {
  assert.deepEqual(calculateTerritoryAndProfitTax(300, 10_000_000), {
    territoryTax: 0,
    profitTax: 0,
    profitTaxRate: 0,
  });
  assert.deepEqual(calculateTerritoryAndProfitTax(600, 10_000_000), {
    territoryTax: 30_000,
    profitTax: 0,
    profitTaxRate: 0,
  });
  assert.deepEqual(calculateTerritoryAndProfitTax(16_000, 10_000_000), {
    territoryTax: 58_470_000,
    profitTax: 100_000,
    profitTaxRate: 0.01,
  });
  assert.deepEqual(calculateTerritoryAndProfitTax(16_001, 10_000_000), {
    territoryTax: 58_486_000,
    profitTax: 100_000,
    profitTaxRate: 0.01,
  });
  assert.equal(calculateTerritoryAndProfitTax(16_001, -1_000).profitTax, 0);
  assert.deepEqual(calculateTerritoryAndProfitTax(850_000, 1_000), {
    territoryTax: 309_638_470_000,
    profitTax: 900,
    profitTaxRate: 0.9,
  });
});

test('combines all annual taxes and allocates every cent proportionally', () => {
  assert.deepEqual(calculateAnnualTaxes({
    walletBalance: 6_000_000,
    ownedTiles: 600,
    previousYearProfit: 10_000,
  }), {
    capitalTax: 28_000,
    territoryTax: 30_000,
    profitTax: 0,
    totalTax: 58_000,
    profitTaxRate: 0,
  });
  const allocations = allocateCurrencyByWeight(100, [
    { id: 'city-a', weight: 80 },
    { id: 'city-b', weight: 20 },
  ]);
  assert.deepEqual([...allocations], [['city-a', 80], ['city-b', 20]]);
  assert.equal(
    [...allocateCurrencyByWeight(1, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]).values()].reduce((total, share) => total + share, 0),
    1,
  );
  assert.deepEqual(
    [...allocateCurrencyByWeight(0.01, [
      { id: 'a', weight: 1 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 0 },
    ])],
    [['a', 0.01], ['b', 0], ['c', 0]],
  );
});

test('charges capital and territory taxes for an owner with 1,286 tiles and over one million in cash', () => {
  assert.deepEqual(calculateAnnualTaxes({
    walletBalance: 1_100_000,
    ownedTiles: 1_286,
    previousYearProfit: 0,
  }), {
    capitalTax: 500,
    territoryTax: 184_400,
    profitTax: 0,
    totalTax: 184_900,
    profitTaxRate: 0,
  });
});

test('enforces per-player city and world tile limits', () => {
  assert.equal(
    exceedsOwnedTileLimits({ cityTiles: 14_999, playerTiles: 20_000, additionalTiles: 1 }),
    null,
  );
  assert.equal(
    exceedsOwnedTileLimits({ cityTiles: 15_000, playerTiles: 20_000, additionalTiles: 1 }),
    'city_tile_limit',
  );
  assert.equal(
    exceedsOwnedTileLimits({ cityTiles: 10_000, playerTiles: 850_000, additionalTiles: 1 }),
    'world_tile_limit',
  );
  assert.equal(
    exceedsOwnedTileLimits({ cityTiles: 15_000, playerTiles: 850_000, additionalTiles: 0 }),
    null,
  );
});
