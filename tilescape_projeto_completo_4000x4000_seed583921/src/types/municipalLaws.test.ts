import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyMunicipalTerritorialLaw,
  describeMunicipalLawChanges,
  applyMunicipalFoodRestrictionWellbeing,
  applyMunicipalIncomeSupplementWellbeing,
  createDefaultMunicipalLaws,
  getMunicipalFoodRestrictionDailyCost,
  getMunicipalIncomeSupplement,
  getMunicipalIncomeSupplementEstimate,
  getMunicipalLocalFestivalActivationCost,
  getMunicipalLocalFestivalDaysRemaining,
  getMunicipalLawProposalCost,
  getMunicipalSubsidizedBooksDailyCost,
  getMunicipalStudyIncentiveDailyCost,
  getMunicipalStudyIncentiveHouseholdIncome,
  getMunicipalStudyPromotionRate,
  getMunicipalWorkplaceCategory,
  isMunicipalIncentiveEnabled,
  isMunicipalSalaryTaxEnabled,
  expireMunicipalTerritorialLaws,
  expireMunicipalLaws,
  isMunicipalLocalFestivalActiveOnDay,
  parseMunicipalLaws,
  prepareMunicipalLawPromulgation,
} from './municipalLaws.js';
import { BASIC_BASKET_PRODUCT_IDS } from './commerceDemand.js';

const baseDemand = new Map(
  BASIC_BASKET_PRODUCT_IDS.map((productId) => [productId, 0.5] as const),
);

test('defaults all municipal laws to inactive and uses base demand as food minimums', () => {
  const laws = createDefaultMunicipalLaws(baseDemand);

  assert.equal(laws.incomeSupplement.active, false);
  assert.equal(laws.foodRestriction.active, false);
  assert.equal(laws.industryIncentive, false);
  assert.equal(laws.farmIncentive, false);
  assert.equal(laws.commerceIncentive, false);
  assert.equal(laws.salaryTax.active, false);
  assert.equal(laws.territorialExemption.active, false);
  assert.equal(laws.territorialTaxExtra.active, false);
  assert.equal(laws.studyIncentive.active, false);
  assert.equal(laws.studyIncentive.level, 'low');
  assert.equal(laws.subsidizedChildrenBooks, false);
  assert.deepEqual(laws.localFestival, {
    active: false,
    startsAtDay: null,
    endsAtDay: null,
  });
  assert.equal(laws.foodRestriction.maximumConsumptionPerPerson.rice, 0.5);
});

test('accepts territorial laws and keeps old law JSON compatible', () => {
  const laws = createDefaultMunicipalLaws(baseDemand);
  laws.territorialExemption = {
    active: true,
    threshold: 500,
    refundRate: 0.75,
    expiresAtYear: null,
  };
  laws.territorialTaxExtra = {
    active: true,
    extraRate: 3,
    expiresAtYear: null,
  };

  assert.deepEqual(parseMunicipalLaws(laws, baseDemand), laws);

  const oldLawJson = JSON.parse(JSON.stringify(laws));
  delete oldLawJson.territorialExemption;
  delete oldLawJson.territorialTaxExtra;
  delete oldLawJson.subsidizedChildrenBooks;
  delete oldLawJson.localFestival;
  const parsedOld = parseMunicipalLaws(oldLawJson, baseDemand);
  assert.equal(parsedOld?.territorialExemption.active, false);
  assert.equal(parsedOld?.territorialTaxExtra.active, false);
  assert.equal(parsedOld?.subsidizedChildrenBooks, false);
  assert.equal(parsedOld?.localFestival.active, false);
});

test('calculates study incentive costs and dependent promotion rates for each level', () => {
  assert.ok(Math.abs(getMunicipalStudyPromotionRate('low') - 0.063) < 1e-12);
  assert.ok(Math.abs(getMunicipalStudyPromotionRate('medium') - 0.027) < 1e-12);
  assert.equal(getMunicipalStudyPromotionRate('high'), 0);
  assert.equal(getMunicipalStudyIncentiveDailyCost(20, 10, 'low'), 100);
  assert.equal(getMunicipalStudyIncentiveDailyCost(20, 10, 'medium'), 400);
  assert.equal(getMunicipalStudyIncentiveDailyCost(20, 10, 'high'), 2_400);
});

test('calculates subsidized books and local festival costs from the requested formulas', () => {
  assert.equal(getMunicipalSubsidizedBooksDailyCost(20, 12), 240);
  assert.equal(getMunicipalLocalFestivalActivationCost(20), 4_320_000);
  assert.throws(() => getMunicipalSubsidizedBooksDailyCost(20, -1), RangeError);
});

test('starts a 60-day festival on promulgation and expires it on the exclusive end date', () => {
  const current = createDefaultMunicipalLaws(baseDemand);
  const proposed = {
    ...current,
    localFestival: { active: true, startsAtDay: null, endsAtDay: null },
  };
  const promulgated = prepareMunicipalLawPromulgation(
    current,
    proposed,
    1100,
    '1100-01-01',
  );

  assert.equal(promulgated.localFestival.startsAtDay, '1100-01-01');
  assert.equal(promulgated.localFestival.endsAtDay, '1100-03-02');
  assert.equal(getMunicipalLocalFestivalDaysRemaining('1100-01-01', '1100-03-02'), 60);
  assert.equal(isMunicipalLocalFestivalActiveOnDay(promulgated.localFestival, '1100-01-01'), true);
  assert.equal(isMunicipalLocalFestivalActiveOnDay(promulgated.localFestival, '1100-03-01'), true);
  assert.equal(isMunicipalLocalFestivalActiveOnDay(promulgated.localFestival, '1100-03-02'), false);
  assert.equal(expireMunicipalLaws(promulgated, 1100, '1100-03-01').localFestival.active, true);
  assert.deepEqual(expireMunicipalLaws(promulgated, 1100, '1100-03-02').localFestival, {
    active: false,
    startsAtDay: null,
    endsAtDay: null,
  });
});

test('adds study benefits and counts only enrolled dependents as consumers', () => {
  assert.deepEqual(
    getMunicipalStudyIncentiveHouseholdIncome(40, 2, 2, 100, 'low'),
    { averageIncome: 45, consumers: 4 },
  );
  assert.deepEqual(
    getMunicipalStudyIncentiveHouseholdIncome(40, 2, 2, 100, 'medium'),
    { averageIncome: 120, consumers: 4 },
  );
});

test('charges proposal costs and expires territorial laws four years after promulgation', () => {
  const current = createDefaultMunicipalLaws(baseDemand);
  const proposed = createDefaultMunicipalLaws(baseDemand);
  proposed.territorialExemption = {
    active: true,
    threshold: 500,
    refundRate: 0.75,
    expiresAtYear: null,
  };
  proposed.territorialTaxExtra = {
    active: true,
    extraRate: 1,
    expiresAtYear: null,
  };
  assert.equal(getMunicipalLawProposalCost(10, 20), 20_000);

  const promulgated = prepareMunicipalLawPromulgation(current, proposed, 1100);
  assert.equal(promulgated.territorialExemption.expiresAtYear, 1104);
  assert.equal(promulgated.territorialTaxExtra.expiresAtYear, 1104);
  assert.equal(expireMunicipalTerritorialLaws(promulgated, 1103).territorialTaxExtra.active, true);
  const expired = expireMunicipalTerritorialLaws(promulgated, 1104);
  assert.equal(expired.territorialExemption.active, false);
  assert.equal(expired.territorialTaxExtra.active, false);
  assert.equal(expired.territorialExemption.expiresAtYear, null);
});

test('preserves a territorial law deadline for unrelated proposals and resets it after a law change', () => {
  const defaults = createDefaultMunicipalLaws(baseDemand);
  const active = prepareMunicipalLawPromulgation(defaults, {
    ...defaults,
    territorialExemption: {
      active: true,
      threshold: 500,
      refundRate: 0.75,
      expiresAtYear: null,
    },
  }, 1100);
  const unrelatedChange = prepareMunicipalLawPromulgation(active, {
    ...active,
    industryIncentive: true,
  }, 1101);
  assert.equal(unrelatedChange.territorialExemption.expiresAtYear, 1104);

  const changedTerms = prepareMunicipalLawPromulgation(active, {
    ...active,
    territorialExemption: {
      ...active.territorialExemption,
      threshold: 600,
    },
  }, 1101);
  assert.equal(changedTerms.territorialExemption.expiresAtYear, 1105);
});

test('parses law settings only when food limits are at least the base demand', () => {
  const laws = createDefaultMunicipalLaws(baseDemand);
  laws.foodRestriction.active = true;
  laws.foodRestriction.maximumConsumptionPerPerson.rice = 0.75;

  assert.deepEqual(parseMunicipalLaws(laws, baseDemand), laws);
  laws.foodRestriction.maximumConsumptionPerPerson.rice = 0.49;
  assert.equal(parseMunicipalLaws(laws, baseDemand), null);
});

test('calculates income supplements per occupant, including dependents', () => {
  assert.equal(getMunicipalIncomeSupplement(20, 60, 4), 20);
  assert.equal(getMunicipalIncomeSupplement(20, 100, 4), 0);
  assert.equal(getMunicipalIncomeSupplement(20, 0, 4), 80);
});

test('estimates income supplements using selected salary taxes and household payroll', () => {
  const laws = createDefaultMunicipalLaws(baseDemand);
  const households = [{
    occupants: 4,
    fixedDailyIncome: 0,
    otherGrossDailyIncome: 0,
    grossDailySalaryByCategory: {
      industrias: 0,
      comerciais: 60,
      fazendas: 0,
      artesanais: 0,
    },
  }];

  assert.equal(getMunicipalIncomeSupplementEstimate(20, laws.salaryTax, households), 20);
  laws.salaryTax.active = true;
  laws.salaryTax.categories.comerciais = true;
  assert.equal(getMunicipalIncomeSupplementEstimate(20, laws.salaryTax, households), 26);
});

test('food restriction applies the percentage reduction and fixed benefit to every residence', () => {
  assert.equal(applyMunicipalFoodRestrictionWellbeing(80, true), 82.5);
  assert.equal(applyMunicipalFoodRestrictionWellbeing(160, true), 152.5);
  assert.equal(applyMunicipalFoodRestrictionWellbeing(80, false), 80);
});

test('income supplement rewards residences that receive it and reduces wellbeing for the rest', () => {
  assert.equal(applyMunicipalIncomeSupplementWellbeing(80, true, true), 84);
  assert.equal(applyMunicipalIncomeSupplementWellbeing(80, true, false), 76.8);
  assert.equal(applyMunicipalIncomeSupplementWellbeing(80, false, false), 80);
  assert.equal(applyMunicipalIncomeSupplementWellbeing(200, true, true), 200);
});

test('maps salary laws and incentives only to their selected workplace categories', () => {
  const laws = createDefaultMunicipalLaws(baseDemand);
  laws.salaryTax.active = true;
  laws.salaryTax.categories.artesanais = true;
  laws.industryIncentive = true;
  laws.farmIncentive = true;
  laws.commerceIncentive = true;

  assert.equal(getMunicipalWorkplaceCategory('fishery'), 'artesanais');
  assert.equal(getMunicipalWorkplaceCategory('school'), null);
  assert.equal(isMunicipalSalaryTaxEnabled(laws, 'workshop'), true);
  assert.equal(isMunicipalSalaryTaxEnabled(laws, 'industry'), false);
  assert.equal(isMunicipalIncentiveEnabled(laws, 'warehouse'), true);
  assert.equal(isMunicipalIncentiveEnabled(laws, 'farm'), true);
  assert.equal(isMunicipalIncentiveEnabled(laws, 'shop'), true);
  assert.equal(isMunicipalIncentiveEnabled(laws, 'workshop'), false);
});

test('calculates the daily food restriction cost from average salary and population', () => {
  assert.equal(getMunicipalFoodRestrictionDailyCost(20, 100), 100);
});

test('describes the changed municipal laws for voting', () => {
  const current = createDefaultMunicipalLaws(baseDemand);
  const proposed = createDefaultMunicipalLaws(baseDemand);
  proposed.territorialExemption.active = true;
  proposed.territorialExemption.threshold = 500;
  proposed.territorialExemption.refundRate = 0.25;
  proposed.industryIncentive = true;
  proposed.subsidizedChildrenBooks = true;
  proposed.localFestival.active = true;

  const description = describeMunicipalLawChanges(current, proposed);
  assert.ok(description.some((change) => change.includes('Isenção Territorial')));
  assert.ok(description.some((change) => change.includes('Incentivo à Indústria')));
  assert.ok(description.some((change) => change.includes('Livros Infantis Subsidiados')));
  assert.ok(description.some((change) => change.includes('Festa Local da Cidade')));
});

test('applies territorial exemption and extra taxation around the same threshold', () => {
  const laws = createDefaultMunicipalLaws(baseDemand);
  laws.territorialExemption = {
    active: true,
    threshold: 100,
    refundRate: 0.5,
    expiresAtYear: null,
  };
  laws.territorialTaxExtra = {
    active: true,
    extraRate: 1,
    expiresAtYear: null,
  };

  assert.deepEqual(applyMunicipalTerritorialLaw(80, laws), {
    baseTerritoryTax: 80,
    adjustedTerritoryTax: 40,
    refundAmount: 40,
    extraTaxAmount: 0,
  });
  assert.deepEqual(applyMunicipalTerritorialLaw(100, laws), {
    baseTerritoryTax: 100,
    adjustedTerritoryTax: 50,
    refundAmount: 50,
    extraTaxAmount: 0,
  });
  assert.deepEqual(applyMunicipalTerritorialLaw(120, laws), {
    baseTerritoryTax: 120,
    adjustedTerritoryTax: 240,
    refundAmount: 0,
    extraTaxAmount: 120,
  });
});
