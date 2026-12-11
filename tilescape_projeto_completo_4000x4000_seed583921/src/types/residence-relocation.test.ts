import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateResidentsByAssociatedBenefit,
  calculateResidenceAppealsFromIncome,
  calculateResidenceAppeals,
  calculateResidenceBenefit,
  calculateResidenceBenefits,
  getResidenceBenefitIncome,
  planResidenceRelocations,
} from './residence-relocation.js';
import { RESIDENCES } from './residence.js';

const residence = (overrides: Partial<Parameters<typeof planResidenceRelocations>[0][number]>) => ({
  id: 'source',
  cityId: 'city',
  type: 'house_poor1' as const,
  rent: 10,
  occupants: 10,
  capacity: 10,
  monthlyCost: 100,
  dailyIncome: 20,
  internalAppeal: 50,
  ...overrides,
});

function offerAtDistance(distance: number, wage: number, vacancies: number) {
  const home = RESIDENCES.house_poor1;
  const workplace = RESIDENCES.shop_rice;
  return {
    cityId: 'city',
    type: 'shop_rice' as const,
    x: home.width / 2 + distance - workplace.width / 2,
    y: home.height / 2 - workplace.height / 2,
    wage,
    vacancies,
  };
}

test('calculates employability and regional appeal from completed homes in the same city and radius', () => {
  const appeals = calculateResidenceAppeals([
    {
      id: 'home',
      cityId: 'city',
      type: 'house_poor1',
      x: 0,
      y: 0,
      occupants: 10,
      employed: 5,
      capacity: 10,
      salaryAverage: 10,
      cityAverageSalary: 20,
      ownerPatrimony: 500_000,
      constructionAppeal: 40,
    },
    {
      id: 'neighbor',
      cityId: 'city',
      type: 'house_poor1',
      x: 10,
      y: 0,
      occupants: 10,
      employed: 5,
      capacity: 10,
      salaryAverage: 30,
      cityAverageSalary: 20,
      ownerPatrimony: 500_000,
      constructionAppeal: 80,
    },
    {
      id: 'far',
      cityId: 'city',
      type: 'house_poor1',
      x: 21,
      y: 0,
      occupants: 10,
      employed: 5,
      capacity: 10,
      salaryAverage: 100,
      cityAverageSalary: 20,
      ownerPatrimony: 500_000,
      constructionAppeal: 100,
    },
    {
      id: 'other-city',
      cityId: 'other',
      type: 'house_poor1',
      x: 1,
      y: 0,
      occupants: 10,
      employed: 5,
      capacity: 10,
      salaryAverage: 100,
      cityAverageSalary: 20,
      ownerPatrimony: 500_000,
      constructionAppeal: 100,
    },
  ], [
    { cityId: 'city', type: 'shop_rice', x: 0, y: 0, wage: 100, vacancies: 10 },
  ]);
  assert.deepEqual(appeals.get('home'), {
    employabilityAppeal: 0.5,
    regionalAppeal: 1,
    constructionAppeal: 40,
    internalAppeal: 40,
  });
  assert.equal(appeals.get('neighbor')?.regionalAppeal, 1);
  assert.equal(appeals.get('neighbor')?.internalAppeal, 80);
});

test('keeps internal appeal at least 10', () => {
  const [appeal] = calculateResidenceAppeals([
    {
      id: 'home',
      cityId: 'city',
      type: 'house_poor1',
      x: 0,
      y: 0,
      occupants: 0,
      employed: 0,
      capacity: 10,
      salaryAverage: 0,
      cityAverageSalary: 20,
      ownerPatrimony: 500_000,
      constructionAppeal: 40,
    },
  ]).values();
  assert.equal(appeal.internalAppeal, 10);
});

test('adds 80 construction appeal only below the 500000 patrimony threshold', () => {
  const appeals = calculateResidenceAppeals(
    [499_999, 500_000, 500_001].map((ownerPatrimony, index) => ({
      id: `home-${index}`,
      cityId: `city-${index}`,
      type: 'house_poor1' as const,
      x: 0,
      y: 0,
      occupants: 4,
      employed: 2,
      capacity: 10,
      salaryAverage: 10,
      cityAverageSalary: 20,
      ownerPatrimony,
      constructionAppeal: 40,
    })),
  );

  assert.equal(appeals.get('home-0')?.constructionAppeal, 120);
  assert.equal(appeals.get('home-0')?.internalAppeal, 60);
  assert.equal(appeals.get('home-1')?.constructionAppeal, 40);
  assert.equal(appeals.get('home-1')?.internalAppeal, 20);
  assert.equal(appeals.get('home-2')?.constructionAppeal, 40);
  assert.equal(appeals.get('home-2')?.internalAppeal, 20);
});

test('weights city salary by employed residents and includes vacant homes in regional appeal', () => {
  const appeals = calculateResidenceAppealsFromIncome([
    {
      id: 'home-a',
      cityId: 'city',
      type: 'house_poor1',
      x: 0,
      y: 0,
      salaryAverage: 10,
      occupants: 2,
      employed: 2,
      capacity: 10,
      ownerPatrimony: 500_000,
      constructionAppeal: 10,
    },
    {
      id: 'home-b',
      cityId: 'city',
      type: 'house_poor1',
      x: 1,
      y: 0,
      salaryAverage: 30,
      occupants: 1,
      employed: 1,
      capacity: 10,
      ownerPatrimony: 500_000,
      constructionAppeal: 10,
    },
    {
      id: 'vacant-home',
      cityId: 'city',
      type: 'house_poor1',
      x: 2,
      y: 0,
      salaryAverage: 0,
      occupants: 0,
      employed: 0,
      capacity: 10,
      ownerPatrimony: 500_000,
      constructionAppeal: 10,
    },
  ]);

  assert.ok(Math.abs((appeals.get('home-a')?.employabilityAppeal ?? 0) - 0.6) < 1e-12);
  assert.ok(Math.abs((appeals.get('home-a')?.regionalAppeal ?? 0) - 0.8) < 1e-12);
  assert.ok(Math.abs((appeals.get('vacant-home')?.regionalAppeal ?? 0) - 0.8) < 1e-12);
});

test('uses the vacancy-weighted local wage when less than half the home is employed', () => {
  const appeals = calculateResidenceAppeals([
    {
      id: 'home',
      cityId: 'city',
      type: 'house_poor1',
      x: RESIDENCES.house_poor1.width / 2,
      y: RESIDENCES.house_poor1.height / 2,
      occupants: 4,
      employed: 1,
      capacity: 10,
      salaryAverage: 10,
      cityAverageSalary: 26,
      ownerPatrimony: 500_000,
      constructionAppeal: 10,
    },
  ], [
    offerAtDistance(5, 20, 2),
    offerAtDistance(5, 60, 8),
    { cityId: 'city', type: 'shop_rice', x: 200, y: 0, wage: 100, vacancies: 100 },
    { ...offerAtDistance(5, 200, 100), cityId: 'other-city' },
  ]);

  assert.equal(appeals.get('home')?.employabilityAppeal, 2);
});

test('falls back to the home salary when local vacancies do not cover capacity', () => {
  const [appeal] = calculateResidenceAppeals([
    {
      id: 'home',
      cityId: 'city',
      type: 'house_poor1',
      x: 0,
      y: 0,
      occupants: 4,
      employed: 1,
      capacity: 10,
      salaryAverage: 10,
      cityAverageSalary: 20,
      ownerPatrimony: 500_000,
      constructionAppeal: 10,
    },
  ], [
    { cityId: 'city', type: 'shop_rice', x: 0, y: 0, wage: 100, vacancies: 9 },
  ]).values();

  assert.equal(appeal.employabilityAppeal, 0.5);
});

test('uses local job offers for homes with two or fewer residents', () => {
  const [appeal] = calculateResidenceAppeals([
    {
      id: 'home',
      cityId: 'city',
      type: 'house_poor1',
      x: RESIDENCES.house_poor1.width / 2,
      y: RESIDENCES.house_poor1.height / 2,
      occupants: 2,
      employed: 2,
      capacity: 10,
      salaryAverage: 20,
      cityAverageSalary: 20,
      ownerPatrimony: 500_000,
      constructionAppeal: 10,
    },
  ], [offerAtDistance(5, 80, 10)]).values();

  assert.equal(appeal.employabilityAppeal, 4);
});

test('weights offered wages by vacancies and distance bands through 60 tiles', () => {
  const [appeal] = calculateResidenceAppeals([
    {
      id: 'home',
      cityId: 'city',
      type: 'house_poor1',
      x: RESIDENCES.house_poor1.width / 2,
      y: RESIDENCES.house_poor1.height / 2,
      occupants: 3,
      employed: 0,
      capacity: 10,
      salaryAverage: 5,
      cityAverageSalary: 1,
      ownerPatrimony: 500_000,
      constructionAppeal: 10,
    },
  ], [
    offerAtDistance(10, 10, 4),
    offerAtDistance(30, 20, 4),
    offerAtDistance(60, 40, 4),
  ]).values();

  assert.equal(appeal.employabilityAppeal, 20);
});

test('allocates residents using the benefit threshold and sends the remainder to highest benefits', () => {
  const targets = allocateResidentsByAssociatedBenefit([
    { id: 'four-a', cityId: 'city', capacity: 4, occupants: 0, associatedBenefit: 0.25 },
    { id: 'four-b', cityId: 'city', capacity: 4, occupants: 0, associatedBenefit: 0.5 },
    { id: 'thirty-two', cityId: 'city', capacity: 32, occupants: 0, associatedBenefit: 0.125 },
    { id: 'one-twenty-eight', cityId: 'city', capacity: 128, occupants: 82, associatedBenefit: 0.05 },
  ]);

  assert.deepEqual([...targets], [
    ['four-a', 4],
    ['four-b', 4],
    ['thirty-two', 32],
    ['one-twenty-eight', 42],
  ]);
});

test('does not reallocate when capacity equals population or is below it', () => {
  const residences = [
    { id: 'full', cityId: 'city', capacity: 10, occupants: 10, associatedBenefit: 0 },
    { id: 'over-capacity', cityId: 'other-city', capacity: 5, occupants: 8, associatedBenefit: 1 },
  ];

  assert.deepEqual(
    [...allocateResidentsByAssociatedBenefit(residences)],
    [['full', 10], ['over-capacity', 8]],
  );
});

test('uses stable residence ordering when all associated benefits are zero', () => {
  const targets = allocateResidentsByAssociatedBenefit([
    { id: 'b-home', cityId: 'city', capacity: 10, occupants: 0, associatedBenefit: 0 },
    { id: 'a-home', cityId: 'city', capacity: 10, occupants: 5, associatedBenefit: 0 },
  ]);

  assert.deepEqual([...targets], [['b-home', 0], ['a-home', 5]]);
});

test('moves residents to higher associated benefits while respecting capacity', () => {
  const moves = planResidenceRelocations([
    residence({ id: 'source', occupants: 10, capacity: 10, rent: 40 }),
    residence({ id: 'destination', occupants: 0, capacity: 3, rent: 1 }),
  ]);
  assert.equal(moves.length, 1);
  assert.equal(moves[0].quantity, 3);
  assert.ok(moves[0].associatedDestination > moves[0].associatedSource);
});

test('recalculates the complete city when a residence rent changes', () => {
  const moves = planResidenceRelocations(
    [
      residence({ id: 'other-source', occupants: 10, capacity: 10, rent: 40 }),
      residence({ id: 'target-source', occupants: 10, capacity: 10, rent: 40 }),
      residence({ id: 'destination', occupants: 0, capacity: 10, rent: 1 }),
      residence({
        id: 'another-city-home',
        cityId: 'another-city',
        occupants: 10,
        capacity: 10,
        rent: 40,
      }),
      residence({
        id: 'another-city-destination',
        cityId: 'another-city',
        occupants: 0,
        capacity: 10,
        rent: 1,
      }),
    ],
    'target-source',
  );
  assert.ok(moves.length > 0);
  assert.ok(
    moves.every(
      (move) =>
        !move.sourceId.startsWith('another-city') &&
        !move.destinationId.startsWith('another-city'),
    ),
  );
});

test('does not move residents between cities or when the destination is not better', () => {
  assert.deepEqual(
    planResidenceRelocations([
      residence({ id: 'source', occupants: 10, rent: 10 }),
      residence({ id: 'other-city', cityId: 'other', occupants: 0, capacity: 10, rent: 1 }),
      residence({ id: 'same-city', occupants: 0, capacity: 10, rent: 50 }),
    ]),
    [],
  );
});

test('uses the recalculated internal appeal when comparing residences', () => {
  const moves = planResidenceRelocations([
    residence({ id: 'source', occupants: 10, rent: 10, internalAppeal: 20 }),
    residence({
      id: 'destination',
      occupants: 0,
      capacity: 10,
      rent: 10,
      internalAppeal: 80,
    }),
  ]);
  assert.equal(moves.length, 1);
  assert.ok(moves[0].associatedDestination > moves[0].associatedSource);
});

test('returns the associated benefit and its tooltip components', () => {
  const calculation = calculateResidenceBenefit({
    rent: 10,
    monthlyCost: 100,
    dailyIncome: 20,
    employabilityAppeal: 1,
    regionalAppeal: 1,
    constructionAppeal: 50,
  });
  assert.equal(calculation.monthlyCost, 100);
  assert.equal(calculation.internalAppeal, 50);
  assert.deepEqual(calculation.productContributions, []);
  assert.ok(calculation.errorBenefit > 0);
  assert.ok(calculation.idealBenefit > 0);
  assert.ok(calculation.associatedBenefit > 0);
});

test('uses city average income for empty homes and residence average otherwise', () => {
  const emptyHomeIncome = getResidenceBenefitIncome(0, 0, 20);
  assert.equal(emptyHomeIncome, 20);
  assert.equal(getResidenceBenefitIncome(3, 10, 20), 10);
  const calculation = calculateResidenceBenefit({
    rent: 1,
    monthlyCost: 20,
    dailyIncome: emptyHomeIncome,
    employabilityAppeal: 1,
    regionalAppeal: 1,
    constructionAppeal: 50,
  });
  assert.ok(calculation.errorBenefit > 0);
  assert.ok(calculation.idealBenefit > 0);
});

test('calculates accounting benefits using city average income for empty residences', () => {
  const residences = [
    {
      id: 'empty-home',
      cityId: 'city',
      type: 'house_poor1' as const,
      x: 1,
      y: 1,
      occupants: 0,
      employed: 0,
      capacity: 10,
      salaryAverage: 0,
      ownerPatrimony: 500_000,
      constructionAppeal: 40,
    },
    {
      id: 'occupied-home',
      cityId: 'city',
      type: 'house_poor1' as const,
      x: 2,
      y: 1,
      occupants: 4,
      employed: 2,
      capacity: 10,
      salaryAverage: 20,
      ownerPatrimony: 500_000,
      constructionAppeal: 40,
    },
  ];
  const benefits = calculateResidenceBenefits(residences, [], [
    { ...residences[0], rent: 10, monthlyProductsCost: 50, dailyIncome: 0 },
  ]);
  const calculation = benefits.get('empty-home');

  assert.equal(calculation?.monthlyCost, 60);
  assert.ok(calculation?.associatedBenefit && calculation.associatedBenefit > 0);
});
