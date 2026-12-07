import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CONSUMPTION_PRODUCT_IDS } from './commerceDemand.js';
import { calculateLocalDemandSummary } from './localDemand.js';

describe('local demand', () => {
  const dailyDemandByProduct = new Map(
    CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 0.03] as const),
  );

  it('scales potential demand and realized purchases by current local employment', () => {
    const summary = calculateLocalDemandSummary(
      [
        {
          id: 'home-a',
          occupants: 10,
          activeResidents: 7,
          dependentResidents: 3,
          employed: 4,
          wageTotal: 40,
        },
        {
          id: 'home-b',
          occupants: 20,
          activeResidents: 10,
          dependentResidents: 10,
          employed: 2,
          wageTotal: 30,
        },
      ],
      [
        {
          residenceId: 'home-a',
          productId: 'rice',
          monthQuantity: 30,
          monthSpent: 90,
          monthConsumedQuantity: 36,
          monthConsumerDays: 12,
          monthDesiredQuantity: 60,
          monthDesiredConsumerDays: 12,
        },
        {
          residenceId: 'home-b',
          productId: 'rice',
          monthQuantity: 20,
          monthSpent: 100,
          monthConsumedQuantity: 6,
          monthConsumerDays: 6,
          monthDesiredQuantity: 18,
          monthDesiredConsumerDays: 6,
        },
      ],
      7,
      dailyDemandByProduct,
    );

    assert.equal(summary.population, 30);
    assert.equal(summary.activeResidents, 17);
    assert.equal(summary.dependentResidents, 13);
    assert.equal(summary.employedResidents, 6);
    assert.equal(summary.openJobOffers, 7);
    assert.equal(summary.averageWage, 70 / 6);
    assert.deepEqual(summary.products[0], {
      productId: 'rice',
      potentialDemandTotal: 26,
      offerTotal: 14,
      fullNeedQuantity: 30 * 0.03,
      weightedPrice: 190 / 50,
    });
    assert.ok(summary.products[0]!.potentialDemandTotal > summary.products[0]!.offerTotal);
    assert.deepEqual(summary.products.map((product) => product.productId), [
      'rice', 'wheat', 'barley', 'corn', 'potato', 'fish', 'red_meat', 'milk',
      'sugar', 'vegetables', 'salt', 'spices', 'bread', 'cheese', 'fruit', 'chocolate',
      'olive_oil', 'tobacco', 'alcohol', 'wine', 'clothing', 'furniture', 'utilities',
      'glass', 'tincture', 'carpet', 'porcelain', 'artwork', 'jewelry', 'rarities',
    ]);
  });

  it('returns zero demand and offer without consumer history and no price without sales', () => {
    const summary = calculateLocalDemandSummary(
      [{
        id: 'home',
        occupants: 1,
        activeResidents: 1,
        dependentResidents: 0,
        employed: 1,
        wageTotal: 0,
      }],
      [],
      0,
      dailyDemandByProduct,
    );

    assert.deepEqual(summary.products[0], {
      productId: 'rice',
      potentialDemandTotal: 0,
      offerTotal: 0,
      fullNeedQuantity: 0.03,
      weightedPrice: null,
    });
  });
});
