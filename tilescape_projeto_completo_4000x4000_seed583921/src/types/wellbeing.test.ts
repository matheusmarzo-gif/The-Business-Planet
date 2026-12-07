import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAverageWellbeing,
  calculateResidenceWellbeing,
  calculateResidenceProductWellbeingContribution,
  calculateResidenceProductWellbeingContributions,
  getWorkerTechnique,
  MAX_RESIDENCE_WELLBEING,
} from './wellbeing.js';

test('calculates city wellbeing weighted by residential population', () => {
  assert.equal(
    getAverageWellbeing([
      { occupants: 2, wellbeing: 100 },
      { occupants: 6, wellbeing: 50 },
    ]),
    62.5,
  );
  assert.equal(getAverageWellbeing([{ occupants: 0, wellbeing: 100 }]), 0);
});

const dailyNeeds = new Map([
  ['rice', 0.03],
  ['wheat', 0.03],
  ['barley', 0.03],
  ['corn', 0.03],
  ['potato', 0.03],
  ['fish', 0.03],
  ['red_meat', 0.03],
  ['milk', 1],
  ['sugar', 0.01],
  ['vegetables', 0.05],
  ['salt', 0.04],
  ['spices', 0.01],
  ['bread', 1],
  ['cheese', 0.1],
  ['fruit', 0.02],
  ['chocolate', 0.025],
  ['clothing', 0.01],
  ['furniture', 0.01],
  ['utilities', 0.01],
  ['glass', 0.01],
  ['olive_oil', 0.05],
  ['tobacco', 0.05],
  ['alcohol', 0.055],
  ['wine', 0.04],
  ['tincture', 0.1],
  ['carpet', 0.1],
  ['porcelain', 0.1],
  ['artwork', 0.05],
  ['jewelry', 0.05],
  ['rarities', 0.05],
]);

test('calculates a household product wellbeing contribution with the same cap as the total score', () => {
  assert.equal(calculateResidenceProductWellbeingContribution('rice', 0.015, 1, 0.03), 6.25);
  assert.equal(calculateResidenceProductWellbeingContribution('rice', 0.06, 1, 0.03), 12.5);
  assert.equal(calculateResidenceProductWellbeingContribution('rice', 1, 0, 0.03), 0);
});

test('scores consumption proportionally, capped at each product need', () => {
  const score = calculateResidenceWellbeing(
    [
      { productId: 'rice', quantity: 0.015, consumerDays: 1 },
      { productId: 'sugar', quantity: 0.01, consumerDays: 1 },
      { productId: 'bread', quantity: 0.5, consumerDays: 1 },
      { productId: 'clothing', quantity: 0.01, consumerDays: 1 },
    ],
    dailyNeeds,
  );
  assert.equal(score, 6.25 + 6.25 + 1.5 + 6.25);
});

test('allows fulfilled basket items to cover missing wellbeing points at incremental cost', () => {
  const consumption = [
    { productId: 'rice', quantity: 0.09, consumerDays: 1 },
    ...['wheat', 'barley', 'corn', 'potato', 'fish', 'milk'].map((productId) => ({
      productId,
      quantity: dailyNeeds.get(productId) ?? 0,
      consumerDays: 1,
    })),
  ];
  const contributions = calculateResidenceProductWellbeingContributions(
    consumption,
    dailyNeeds,
  );

  assert.equal(calculateResidenceWellbeing(consumption, dailyNeeds), 100);
  assert.deepEqual(contributions.get('rice'), {
    ownContribution: 12.5,
    totalContribution: 25,
    substitutions: [{ productId: 'red_meat', contribution: 12.5 }],
  });
  assert.equal(contributions.get('red_meat')?.totalContribution, 0);
});

test('distributes surplus proportionally across missing products and caps each basket', () => {
  const contributions = calculateResidenceProductWellbeingContributions(
    [
      { productId: 'rice', quantity: 0.09, consumerDays: 1 },
      { productId: 'wheat', quantity: 0.09, consumerDays: 1 },
      ...['potato', 'fish', 'red_meat', 'milk'].map((productId) => ({
        productId,
        quantity: dailyNeeds.get(productId) ?? 0,
        consumerDays: 1,
      })),
    ],
    dailyNeeds,
  );
  const rice = contributions.get('rice');
  const wheat = contributions.get('wheat');
  assert.equal(rice?.totalContribution, 25);
  assert.equal(wheat?.totalContribution, 25);
  assert.deepEqual(rice?.substitutions, [
    { productId: 'barley', contribution: 6.25 },
    { productId: 'corn', contribution: 6.25 },
  ]);
  assert.equal(contributions.get('barley')?.totalContribution, 0);

  const oneItemCoversBasket = calculateResidenceWellbeing(
    [{ productId: 'rice', quantity: 0.45, consumerDays: 1 }],
    dailyNeeds,
  );
  assert.equal(oneItemCoversBasket, 100);
});

test('scores the maximum of 200 and does not award points without consumers', () => {
  const completeConsumption = [...dailyNeeds].map(([productId, quantity]) => ({
    productId,
    quantity,
    consumerDays: 1,
  }));
  assert.equal(MAX_RESIDENCE_WELLBEING, 200);
  assert.equal(calculateResidenceWellbeing(completeConsumption, dailyNeeds), 200);
  assert.equal(
    calculateResidenceWellbeing(
      [{ productId: 'rice', quantity: 1, consumerDays: 0 }],
      dailyNeeds,
    ),
    0,
  );
});

test('maps residence wellbeing to worker technique across every formula boundary', () => {
  assert.equal(getWorkerTechnique(0), 10);
  assert.equal(getWorkerTechnique(100), 15);
  assert.equal(getWorkerTechnique(125), 20);
  assert.equal(getWorkerTechnique(150), 30);
  assert.equal(getWorkerTechnique(162), 40);
  assert.equal(getWorkerTechnique(177), 50);
  assert.equal(getWorkerTechnique(189), 60);
  assert.equal(getWorkerTechnique(197), 70);
  assert.ok(Math.abs(getWorkerTechnique(180) - 52.5) < 1e-12);
  assert.equal(getWorkerTechnique(-1), 10);
  assert.equal(getWorkerTechnique(200), 80);
});
