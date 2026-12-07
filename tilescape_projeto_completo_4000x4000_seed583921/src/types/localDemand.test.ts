import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CONSUMPTION_PRODUCT_IDS } from './commerceDemand.js';
import { calculateLocalDemandSummary } from './localDemand.js';

describe('local demand', () => {
  const dailyDemandByProduct = new Map(
    CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 0.03] as const),
  );
  const wellbeingContributionByProduct = (riceContribution: number) =>
    new Map(
      CONSUMPTION_PRODUCT_IDS.map((productId) => [
        productId,
        productId === 'rice' ? riceContribution : 0,
      ] as const),
    );

  it('aggregates shop demand and weights price and wellbeing by their respective weights', () => {
    const summary = calculateLocalDemandSummary(
      [
        {
          id: 'home-a',
          occupants: 10,
          activeResidents: 7,
          dependentResidents: 3,
          employed: 4,
          wageTotal: 40,
          wellbeingContributionByProduct: wellbeingContributionByProduct(10),
        },
        {
          id: 'home-b',
          occupants: 20,
          activeResidents: 10,
          dependentResidents: 10,
          employed: 2,
          wageTotal: 30,
          wellbeingContributionByProduct: wellbeingContributionByProduct(2),
        },
      ],
      [
        { productId: 'rice', offer: 5, potentialDemand: 20, price: 90 },
        { productId: 'rice', offer: 9, potentialDemand: 6, price: 100 },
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
      weightedPrice: 1050 / 11,
      averageWellbeingContribution: 44 / 6,
    });
    assert.ok(summary.products[0]!.potentialDemandTotal > summary.products[0]!.offerTotal);
    assert.deepEqual(summary.products.map((product) => product.productId), [
      'rice', 'wheat', 'barley', 'corn', 'potato', 'fish', 'red_meat', 'milk',
      'sugar', 'vegetables', 'salt', 'spices', 'bread', 'cheese', 'fruit', 'chocolate',
      'olive_oil', 'tobacco', 'alcohol', 'wine', 'clothing', 'furniture', 'utilities',
      'glass', 'tincture', 'carpet', 'porcelain', 'artwork', 'jewelry', 'rarities',
    ]);
  });

  it('returns zero demand and offer without nearby shops and no weighted price', () => {
    const summary = calculateLocalDemandSummary(
      [{
        id: 'home',
        occupants: 1,
        activeResidents: 1,
        dependentResidents: 0,
        employed: 1,
        wageTotal: 0,
        wellbeingContributionByProduct: wellbeingContributionByProduct(0),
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
      averageWellbeingContribution: 0,
    });
  });

  it('does not weight prices when a shop has no effective offer or potential demand', () => {
    const summary = calculateLocalDemandSummary(
      [],
      [
        { productId: 'rice', offer: 0, potentialDemand: 10, price: 999 },
        { productId: 'rice', offer: 5, potentialDemand: 0, price: 1 },
      ],
      0,
      dailyDemandByProduct,
    );

    assert.deepEqual(summary.products[0], {
      productId: 'rice',
      potentialDemandTotal: 10,
      offerTotal: 5,
      fullNeedQuantity: 0,
      weightedPrice: null,
      averageWellbeingContribution: null,
    });
  });

  it('returns no weighted wellbeing average when no nearby residents are employed', () => {
    const summary = calculateLocalDemandSummary(
      [{
        id: 'unemployed-home',
        occupants: 4,
        activeResidents: 2,
        dependentResidents: 2,
        employed: 0,
        wageTotal: 0,
        wellbeingContributionByProduct: wellbeingContributionByProduct(12.5),
      }],
      [],
      0,
      dailyDemandByProduct,
    );

    assert.equal(summary.products[0]!.averageWellbeingContribution, null);
  });
});
