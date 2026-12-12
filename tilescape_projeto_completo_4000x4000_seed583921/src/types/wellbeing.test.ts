import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAverageWellbeing,
  calculateResidenceWellbeing,
  calculateResidenceWellbeingBreakdown,
  calculateResidenceWellbeingConsumptionBreakdown,
  calculateResidenceProductWellbeingContribution,
  calculateResidenceProductWellbeingContributions,
  getWorkerTechnique,
  MAX_RESIDENCE_WELLBEING,
  parseResidenceWellbeingBreakdown,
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

test('groups wellbeing contributions by consumption basket', () => {
  const breakdown = calculateResidenceWellbeingConsumptionBreakdown(
    [
      { productId: 'rice', quantity: 0.03, consumerDays: 1 },
      { productId: 'sugar', quantity: 0.01, consumerDays: 1 },
    ],
    dailyNeeds,
  );

  assert.equal(breakdown.basketContributions.basic, 12.5);
  assert.equal(breakdown.basketContributions.intermediate, 6.25);
  assert.equal(breakdown.consumptionWellbeing, 18.75);
});

test('records the daily wellbeing score and applied municipal law effects', () => {
  const breakdown = calculateResidenceWellbeingBreakdown(
    '1100-01-02',
    [],
    dailyNeeds,
    true,
    true,
    true,
  );

  assert.equal(breakdown.consumptionWellbeing, 0);
  assert.equal(breakdown.foodRestriction.after, 12.5);
  assert.equal(breakdown.incomeSupplement.received, true);
  assert.equal(breakdown.totalWellbeing, 16.5);
  assert.deepEqual(parseResidenceWellbeingBreakdown(breakdown), breakdown);
  assert.equal(parseResidenceWellbeingBreakdown({}), null);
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

test('bread surplus replaces basic grain needs at one target basket share per extra base demand', () => {
  const contributions = calculateResidenceProductWellbeingContributions(
    [
      { productId: 'bread', quantity: 2, consumerDays: 1 },
      ...['wheat', 'barley', 'corn', 'potato'].map((productId) => ({
        productId,
        quantity: dailyNeeds.get(productId) ?? 0,
        consumerDays: 1,
      })),
      ...['cheese', 'fruit', 'chocolate'].map((productId) => ({
        productId,
        quantity: dailyNeeds.get(productId) ?? 0,
        consumerDays: 1,
      })),
    ],
    dailyNeeds,
  );

  assert.deepEqual(contributions.get('bread'), {
    ownContribution: 3,
    totalContribution: 15.5,
    substitutions: [{ productId: 'rice', contribution: 12.5 }],
  });
  assert.equal(contributions.get('rice')?.ownContribution, 0);
});

test('cheese surplus replaces milk needs and never exceeds the milk wellbeing cap', () => {
  const contributions = calculateResidenceProductWellbeingContributions(
    [
      { productId: 'cheese', quantity: 0.3, consumerDays: 1 },
      ...['bread', 'fruit', 'chocolate'].map((productId) => ({
        productId,
        quantity: dailyNeeds.get(productId) ?? 0,
        consumerDays: 1,
      })),
    ],
    dailyNeeds,
  );

  assert.deepEqual(contributions.get('cheese'), {
    ownContribution: 3,
    totalContribution: 15.5,
    substitutions: [{ productId: 'milk', contribution: 12.5 }],
  });
  assert.equal(contributions.get('milk')?.ownContribution, 0);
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
  assert.equal(getWorkerTechnique(50), 15);
  assert.equal(getWorkerTechnique(100), 20);
  assert.equal(getWorkerTechnique(125), 30);
  assert.equal(getWorkerTechnique(150), 40);
  assert.equal(getWorkerTechnique(162), 50);
  assert.equal(getWorkerTechnique(177), 60);
  assert.equal(getWorkerTechnique(189), 70);
  assert.equal(getWorkerTechnique(197), 80);
  assert.ok(Math.abs(getWorkerTechnique(180) - 62.5) < 1e-12);
  assert.equal(getWorkerTechnique(-1), 10);
  assert.equal(getWorkerTechnique(200), 90);
});
