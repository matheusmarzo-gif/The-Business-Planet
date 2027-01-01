import { MAX_CITY_WELLBEING, type ConstructionCategory } from './city.js';
import { BASIC_BASKET_PRODUCT_IDS } from './commerceDemand.js';
import { roundCurrency } from './currency.js';
import type { BuildingKind } from './residence.js';

export const MUNICIPAL_TAXABLE_CATEGORIES = [
  'industrias',
  'comerciais',
  'fazendas',
  'artesanais',
] as const satisfies readonly ConstructionCategory[];

export type MunicipalTaxableCategory = (typeof MUNICIPAL_TAXABLE_CATEGORIES)[number];
export type MunicipalFoodProductId = (typeof BASIC_BASKET_PRODUCT_IDS)[number];

export interface MunicipalIncomeEstimateHousehold {
  occupants: number;
  fixedDailyIncome: number;
  otherGrossDailyIncome: number;
  grossDailySalaryByCategory: Record<MunicipalTaxableCategory, number>;
}

export interface MunicipalLawEstimateData {
  grossDailySalaryByCategory: Record<MunicipalTaxableCategory, number>;
  incomeSupplementHouseholds: MunicipalIncomeEstimateHousehold[];
  averageNetDailySalary: number;
  population: number;
  studyingPopulation: number;
  schoolIStudentCount: number;
  studyIncentiveDailyCost: number;
  subsidizedBooksDailyCost: number;
  localFestivalActivationCost: number;
  proposalPromulgationCost: number;
  foodRestrictionDailyCost: number;
  territorialExemptionRefundExpense: number;
  territorialTaxExtraRevenue: number;
  territorialLawNetEstimate: number;
  territorialLawBaseTerritoryTaxes: number[];
}

export const MUNICIPAL_LAW_MAX_INCOME_THRESHOLD = 100_000;
export const MUNICIPAL_LAW_MAX_FOOD_LIMIT = 1_000;
export const MUNICIPAL_SALARY_TAX_RATE = 0.1;
export const MUNICIPAL_BUSINESS_INCENTIVE_RATE = 0.1;
export const MUNICIPAL_FOOD_RESTRICTION_COST_RATE = 0.05;
export const MUNICIPAL_TERRITORIAL_EXEMPTION_MAX_THRESHOLD = 1_000_000_000_000;
export const MUNICIPAL_TERRITORIAL_EXEMPTION_MAX_REFUND_RATE = 1;
export const MUNICIPAL_TERRITORIAL_EXTRA_MAX_RATE = 3;
export const MUNICIPAL_TERRITORIAL_LAW_DURATION_YEARS = 4;
export const MUNICIPAL_LAW_PROPOSAL_COST_MULTIPLIER = 100;
export const MUNICIPAL_LOCAL_FESTIVAL_DURATION_DAYS = 60;
export const MUNICIPAL_LOCAL_FESTIVAL_COOLDOWN_YEARS = 1;
export const MUNICIPAL_SUBSIDIZED_BOOKS_QA_PER_CYCLE = 1;
export const MUNICIPAL_DEPENDENT_PROMOTION_RATE = 0.09;

export type MunicipalStudyIncentiveLevel = 'low' | 'medium' | 'high';

const STUDY_PROMOTION_RATE_REDUCTION: Record<MunicipalStudyIncentiveLevel, number> = {
  low: 0.3,
  medium: 0.7,
  high: 1,
};

const STUDY_INCENTIVE_DAILY_COST_MULTIPLIER: Record<MunicipalStudyIncentiveLevel, number> = {
  low: 0.5,
  medium: 2,
  high: 12,
};

export function createZeroMunicipalCategoryAmounts(): Record<MunicipalTaxableCategory, number> {
  return {
    industrias: 0,
    comerciais: 0,
    fazendas: 0,
    artesanais: 0,
  };
}

export interface MunicipalLaws {
  incomeSupplement: {
    active: boolean;
    dailyIncomeThreshold: number;
  };
  foodRestriction: {
    active: boolean;
    maximumConsumptionPerPerson: Record<MunicipalFoodProductId, number>;
  };
  industryIncentive: boolean;
  farmIncentive: boolean;
  commerceIncentive: boolean;
  salaryTax: {
    active: boolean;
    categories: Record<MunicipalTaxableCategory, boolean>;
  };
  territorialExemption: {
    active: boolean;
    threshold: number;
    refundRate: number;
    expiresAtYear: number | null;
  };
  territorialTaxExtra: {
    active: boolean;
    extraRate: number;
    expiresAtYear: number | null;
  };
  studyIncentive: {
    active: boolean;
    level: MunicipalStudyIncentiveLevel;
  };
  subsidizedChildrenBooks: boolean;
  localFestival: {
    active: boolean;
    startsAtDay: string | null;
    endsAtDay: string | null;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidNonNegativeAmount(value: unknown, maximum: number): value is number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= maximum &&
    Number.isSafeInteger(Math.round(value * 100));
}

function isValidGameDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addGameDays(day: string, days: number): string {
  if (!isValidGameDay(day)) throw new RangeError('A data da lei municipal é inválida.');
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function createDefaultMunicipalLaws(
  baseDemandByProduct: ReadonlyMap<string, number>,
): MunicipalLaws {
  const maximumConsumptionPerPerson = {} as Record<MunicipalFoodProductId, number>;
  for (const productId of BASIC_BASKET_PRODUCT_IDS) {
    const demand = baseDemandByProduct.get(productId);
    if (demand === undefined || !Number.isFinite(demand) || demand < 0) {
      throw new Error(`A demanda-base de ${productId} não está configurada.`);
    }
    maximumConsumptionPerPerson[productId] = demand;
  }

  return {
    incomeSupplement: { active: false, dailyIncomeThreshold: 0 },
    foodRestriction: { active: false, maximumConsumptionPerPerson },
    industryIncentive: false,
    farmIncentive: false,
    commerceIncentive: false,
    salaryTax: {
      active: false,
      categories: {
        industrias: false,
        comerciais: false,
        fazendas: false,
        artesanais: false,
      },
    },
    territorialExemption: {
      active: false,
      threshold: 0,
      refundRate: 0,
      expiresAtYear: null,
    },
    territorialTaxExtra: {
      active: false,
      extraRate: 0,
      expiresAtYear: null,
    },
    studyIncentive: { active: false, level: 'low' },
    subsidizedChildrenBooks: false,
    localFestival: { active: false, startsAtDay: null, endsAtDay: null },
  };
}

export function parseMunicipalLaws(
  value: unknown,
  baseDemandByProduct: ReadonlyMap<string, number>,
): MunicipalLaws | null {
  if (!isRecord(value)) return null;
  const defaults = createDefaultMunicipalLaws(baseDemandByProduct);
  if (Object.keys(value).length === 0) return defaults;

  const incomeSupplement = value.incomeSupplement;
  const foodRestriction = value.foodRestriction;
  const salaryTax = value.salaryTax;
  const territorialExemption = isRecord(value.territorialExemption)
    ? value.territorialExemption
    : defaults.territorialExemption;
  const territorialTaxExtra = isRecord(value.territorialTaxExtra)
    ? value.territorialTaxExtra
    : defaults.territorialTaxExtra;
  const studyIncentive = value.studyIncentive === undefined
    ? defaults.studyIncentive
    : isRecord(value.studyIncentive)
      ? value.studyIncentive
      : null;
  const localFestival = value.localFestival === undefined
    ? defaults.localFestival
    : isRecord(value.localFestival)
      ? value.localFestival
      : null;
  if (
    !isRecord(incomeSupplement) ||
    typeof incomeSupplement.active !== 'boolean' ||
    !isValidNonNegativeAmount(
      incomeSupplement.dailyIncomeThreshold,
      MUNICIPAL_LAW_MAX_INCOME_THRESHOLD,
    ) ||
    !isRecord(foodRestriction) ||
    typeof foodRestriction.active !== 'boolean' ||
    !isRecord(foodRestriction.maximumConsumptionPerPerson) ||
    typeof value.industryIncentive !== 'boolean' ||
    typeof value.farmIncentive !== 'boolean' ||
    typeof value.commerceIncentive !== 'boolean' ||
    !isRecord(salaryTax) ||
    typeof salaryTax.active !== 'boolean' ||
    !isRecord(salaryTax.categories) ||
    !isRecord(territorialExemption) ||
    typeof territorialExemption.active !== 'boolean' ||
    !isValidNonNegativeAmount(
      territorialExemption.threshold,
      MUNICIPAL_TERRITORIAL_EXEMPTION_MAX_THRESHOLD,
    ) ||
    typeof territorialExemption.refundRate !== 'number' ||
    !Number.isFinite(territorialExemption.refundRate) ||
    territorialExemption.refundRate < 0 ||
    territorialExemption.refundRate > MUNICIPAL_TERRITORIAL_EXEMPTION_MAX_REFUND_RATE ||
    !isRecord(territorialTaxExtra) ||
    typeof territorialTaxExtra.active !== 'boolean' ||
    typeof territorialTaxExtra.extraRate !== 'number' ||
    !Number.isFinite(territorialTaxExtra.extraRate) ||
    territorialTaxExtra.extraRate < 0 ||
    territorialTaxExtra.extraRate > MUNICIPAL_TERRITORIAL_EXTRA_MAX_RATE ||
    (territorialExemption.expiresAtYear !== undefined &&
      territorialExemption.expiresAtYear !== null &&
      (typeof territorialExemption.expiresAtYear !== 'number' ||
        !Number.isSafeInteger(territorialExemption.expiresAtYear) ||
        territorialExemption.expiresAtYear < 1100)) ||
    (territorialTaxExtra.expiresAtYear !== undefined &&
      territorialTaxExtra.expiresAtYear !== null &&
      (typeof territorialTaxExtra.expiresAtYear !== 'number' ||
        !Number.isSafeInteger(territorialTaxExtra.expiresAtYear) ||
        territorialTaxExtra.expiresAtYear < 1100)) ||
    !studyIncentive ||
    typeof studyIncentive.active !== 'boolean' ||
    !['low', 'medium', 'high'].includes(String(studyIncentive.level)) ||
    (value.subsidizedChildrenBooks !== undefined &&
      typeof value.subsidizedChildrenBooks !== 'boolean') ||
    !localFestival ||
    typeof localFestival.active !== 'boolean' ||
    (localFestival.startsAtDay !== undefined &&
      localFestival.startsAtDay !== null &&
      !isValidGameDay(localFestival.startsAtDay)) ||
    (localFestival.endsAtDay !== undefined &&
      localFestival.endsAtDay !== null &&
      !isValidGameDay(localFestival.endsAtDay)) ||
    ((localFestival.startsAtDay ?? null) === null) !==
      ((localFestival.endsAtDay ?? null) === null) ||
    (localFestival.startsAtDay !== undefined &&
      localFestival.startsAtDay !== null &&
      localFestival.endsAtDay !== undefined &&
      localFestival.endsAtDay !== null &&
      localFestival.endsAtDay <= localFestival.startsAtDay)
  ) {
    return null;
  }

  const maximumConsumptionPerPerson = {} as Record<MunicipalFoodProductId, number>;
  for (const productId of BASIC_BASKET_PRODUCT_IDS) {
    const maximum = foodRestriction.maximumConsumptionPerPerson[productId];
    const baseDemand = baseDemandByProduct.get(productId);
    if (
      baseDemand === undefined ||
      typeof maximum !== 'number' ||
      !Number.isFinite(maximum) ||
      maximum < baseDemand ||
      maximum > MUNICIPAL_LAW_MAX_FOOD_LIMIT ||
      !Number.isSafeInteger(Math.round(maximum * 100))
    ) {
      return null;
    }
    maximumConsumptionPerPerson[productId] = maximum;
  }

  const categories = {} as Record<MunicipalTaxableCategory, boolean>;
  for (const category of MUNICIPAL_TAXABLE_CATEGORIES) {
    const active = salaryTax.categories[category];
    if (typeof active !== 'boolean') return null;
    categories[category] = active;
  }

  return {
    incomeSupplement: {
      active: incomeSupplement.active,
      dailyIncomeThreshold: incomeSupplement.dailyIncomeThreshold,
    },
    foodRestriction: {
      active: foodRestriction.active,
      maximumConsumptionPerPerson,
    },
    industryIncentive: value.industryIncentive,
    farmIncentive: value.farmIncentive,
    commerceIncentive: value.commerceIncentive,
    salaryTax: { active: salaryTax.active, categories },
    territorialExemption: {
      active: territorialExemption.active,
      threshold: territorialExemption.threshold,
      refundRate: territorialExemption.refundRate,
      expiresAtYear: typeof territorialExemption.expiresAtYear === 'number'
        ? territorialExemption.expiresAtYear
        : null,
    },
    territorialTaxExtra: {
      active: territorialTaxExtra.active,
      extraRate: territorialTaxExtra.extraRate,
      expiresAtYear: typeof territorialTaxExtra.expiresAtYear === 'number'
        ? territorialTaxExtra.expiresAtYear
        : null,
    },
    studyIncentive: {
      active: studyIncentive.active,
      level: studyIncentive.level as MunicipalStudyIncentiveLevel,
    },
    subsidizedChildrenBooks: value.subsidizedChildrenBooks === true,
    localFestival: {
      active: localFestival.active,
      startsAtDay: isValidGameDay(localFestival.startsAtDay)
        ? localFestival.startsAtDay
        : null,
      endsAtDay: isValidGameDay(localFestival.endsAtDay)
        ? localFestival.endsAtDay
        : null,
    },
  };
}

export function getMunicipalStudyPromotionRate(
  level: MunicipalStudyIncentiveLevel,
): number {
  return MUNICIPAL_DEPENDENT_PROMOTION_RATE * (1 - STUDY_PROMOTION_RATE_REDUCTION[level]);
}

export function getMunicipalStudyIncentiveDailyCost(
  averageNetDailySalary: number,
  studyingPopulation: number,
  level: MunicipalStudyIncentiveLevel,
): number {
  if (
    !Number.isFinite(averageNetDailySalary) ||
    averageNetDailySalary < 0 ||
    !Number.isSafeInteger(studyingPopulation) ||
    studyingPopulation < 0
  ) {
    throw new RangeError('Os valores do Incentivo ao Estudo são inválidos.');
  }
  return roundCurrency(
    averageNetDailySalary *
      studyingPopulation *
      STUDY_INCENTIVE_DAILY_COST_MULTIPLIER[level],
  );
}

export function getMunicipalStudyIncentiveHouseholdIncome(
  employedAverageIncome: number,
  employedResidents: number,
  studyingDependents: number,
  averageNetDailySalary: number,
  level: MunicipalStudyIncentiveLevel,
): { averageIncome: number; consumers: number } {
  if (
    !Number.isFinite(employedAverageIncome) ||
    employedAverageIncome < 0 ||
    !Number.isFinite(averageNetDailySalary) ||
    averageNetDailySalary < 0 ||
    !Number.isSafeInteger(employedResidents) ||
    employedResidents < 0 ||
    !Number.isSafeInteger(studyingDependents) ||
    studyingDependents < 0
  ) {
    throw new RangeError('Os valores de renda dos moradores são inválidos.');
  }
  const consumers = employedResidents + studyingDependents;
  if (!Number.isSafeInteger(consumers)) {
    throw new RangeError('A quantidade de consumidores excede o limite permitido.');
  }
  if (consumers === 0) {
    return { averageIncome: employedAverageIncome, consumers };
  }
  const studyBenefit = getMunicipalStudyIncentiveDailyCost(
    averageNetDailySalary,
    studyingDependents,
    level,
  );
  return {
    averageIncome:
      (employedAverageIncome * employedResidents + studyBenefit) / consumers,
    consumers,
  };
}

export function getMunicipalLawProposalCost(
  population: number,
  averageNetDailySalary: number,
): number {
  if (
    !Number.isSafeInteger(population) ||
    population < 0 ||
    !Number.isFinite(averageNetDailySalary) ||
    averageNetDailySalary < 0
  ) {
    throw new RangeError('Os valores do custo de promulgação são inválidos.');
  }
  const cost = population * averageNetDailySalary * MUNICIPAL_LAW_PROPOSAL_COST_MULTIPLIER;
  if (!Number.isFinite(cost)) {
    throw new RangeError('O custo de promulgação excede o limite numérico permitido.');
  }
  return roundCurrency(cost);
}

export function getMunicipalSubsidizedBooksDailyCost(
  averageNetDailySalary: number,
  schoolIStudentCount: number,
): number {
  if (
    !Number.isFinite(averageNetDailySalary) ||
    averageNetDailySalary < 0 ||
    !Number.isSafeInteger(schoolIStudentCount) ||
    schoolIStudentCount < 0
  ) {
    throw new RangeError('Os valores do custo dos Livros Infantis Subsidiados são inválidos.');
  }
  return roundCurrency(averageNetDailySalary * schoolIStudentCount);
}

export function getMunicipalLocalFestivalActivationCost(
  averageNetDailySalary: number,
): number {
  if (!Number.isFinite(averageNetDailySalary) || averageNetDailySalary < 0) {
    throw new RangeError('O salário médio da Festa Local da Cidade é inválido.');
  }
  return roundCurrency(
    averageNetDailySalary * MUNICIPAL_LOCAL_FESTIVAL_DURATION_DAYS * 3600,
  );
}

export function getMunicipalLocalFestivalDaysRemaining(
  currentDay: string,
  endsAtDay: string | null,
): number {
  if (!isValidGameDay(currentDay) || (endsAtDay !== null && !isValidGameDay(endsAtDay))) {
    throw new RangeError('O período da Festa Local da Cidade é inválido.');
  }
  if (endsAtDay === null || endsAtDay <= currentDay) return 0;
  return Math.ceil(
    (Date.parse(`${endsAtDay}T00:00:00Z`) - Date.parse(`${currentDay}T00:00:00Z`)) /
      86_400_000,
  );
}

export function isMunicipalLocalFestivalActiveOnDay(
  festival: MunicipalLaws['localFestival'],
  day: string,
): boolean {
  if (!isValidGameDay(day)) throw new RangeError('O dia da Festa Local da Cidade é inválido.');
  return festival.active &&
    festival.startsAtDay !== null &&
    festival.endsAtDay !== null &&
    day >= festival.startsAtDay &&
    day < festival.endsAtDay;
}

function sameTerritorialExemptionSettings(
  first: MunicipalLaws['territorialExemption'],
  second: MunicipalLaws['territorialExemption'],
): boolean {
  return first.active === second.active &&
    first.threshold === second.threshold &&
    first.refundRate === second.refundRate;
}

function sameTerritorialTaxExtraSettings(
  first: MunicipalLaws['territorialTaxExtra'],
  second: MunicipalLaws['territorialTaxExtra'],
): boolean {
  return first.active === second.active && first.extraRate === second.extraRate;
}

export function prepareMunicipalLawPromulgation(
  current: MunicipalLaws,
  proposed: MunicipalLaws,
  year: number,
  day: string = `${year}-01-01`,
): MunicipalLaws {
  if (!Number.isSafeInteger(year) || year < 1100) {
    throw new RangeError('O ano de promulgação é inválido.');
  }
  if (!isValidGameDay(day)) throw new RangeError('O dia de promulgação é inválido.');
  const next = structuredClone(proposed);
  if (next.territorialExemption.active) {
    next.territorialExemption.expiresAtYear =
      sameTerritorialExemptionSettings(current.territorialExemption, next.territorialExemption)
        ? current.territorialExemption.expiresAtYear ?? year + MUNICIPAL_TERRITORIAL_LAW_DURATION_YEARS
        : year + MUNICIPAL_TERRITORIAL_LAW_DURATION_YEARS;
  } else {
    next.territorialExemption.expiresAtYear = null;
  }
  if (next.territorialTaxExtra.active) {
    next.territorialTaxExtra.expiresAtYear =
      sameTerritorialTaxExtraSettings(current.territorialTaxExtra, next.territorialTaxExtra)
        ? current.territorialTaxExtra.expiresAtYear ?? year + MUNICIPAL_TERRITORIAL_LAW_DURATION_YEARS
        : year + MUNICIPAL_TERRITORIAL_LAW_DURATION_YEARS;
  } else {
    next.territorialTaxExtra.expiresAtYear = null;
  }
  if (next.localFestival.active) {
    if (current.localFestival.active) {
      next.localFestival.startsAtDay = current.localFestival.startsAtDay;
      next.localFestival.endsAtDay = current.localFestival.endsAtDay;
    } else {
      next.localFestival.startsAtDay = day;
      next.localFestival.endsAtDay = addGameDays(
        day,
        MUNICIPAL_LOCAL_FESTIVAL_DURATION_DAYS,
      );
    }
  } else {
    next.localFestival.startsAtDay = null;
    next.localFestival.endsAtDay = null;
  }
  return next;
}

export function expireMunicipalLaws(
  laws: MunicipalLaws,
  year: number,
  day: string,
): MunicipalLaws {
  if (!isValidGameDay(day)) throw new RangeError('O dia de vigência das leis é inválido.');
  const next = expireMunicipalTerritorialLaws(laws, year);
  if (next.localFestival.active && next.localFestival.endsAtDay !== null &&
      next.localFestival.endsAtDay <= day) {
    next.localFestival.active = false;
    next.localFestival.startsAtDay = null;
    next.localFestival.endsAtDay = null;
  }
  return next;
}

export function expireMunicipalTerritorialLaws(
  laws: MunicipalLaws,
  year: number,
): MunicipalLaws {
  if (!Number.isSafeInteger(year) || year < 1100) {
    throw new RangeError('O ano de vigência das leis municipais é inválido.');
  }
  const next = structuredClone(laws);
  for (const territorialLaw of [
    next.territorialExemption,
    next.territorialTaxExtra,
  ]) {
    if (!territorialLaw.active) {
      territorialLaw.expiresAtYear = null;
      continue;
    }
    territorialLaw.expiresAtYear ??= year + MUNICIPAL_TERRITORIAL_LAW_DURATION_YEARS;
    if (territorialLaw.expiresAtYear <= year) {
      territorialLaw.active = false;
      territorialLaw.expiresAtYear = null;
    }
  }
  return next;
}

export interface MunicipalTerritorialLawAdjustment {
  baseTerritoryTax: number;
  adjustedTerritoryTax: number;
  refundAmount: number;
  extraTaxAmount: number;
}

export function applyMunicipalTerritorialLaw(
  baseTerritoryTax: number,
  laws: Pick<MunicipalLaws, 'territorialExemption' | 'territorialTaxExtra'>,
): MunicipalTerritorialLawAdjustment {
  if (!Number.isFinite(baseTerritoryTax) || baseTerritoryTax < 0) {
    throw new RangeError('O imposto territorial usado pela lei municipal é inválido.');
  }
  const base = roundCurrency(baseTerritoryTax);
  let refundAmount = 0;
  let extraTaxAmount = 0;

  if (
    laws.territorialExemption.active &&
    base <= laws.territorialExemption.threshold
  ) {
    refundAmount = roundCurrency(
      base * laws.territorialExemption.refundRate,
    );
  }
  if (
    laws.territorialTaxExtra.active &&
    base > laws.territorialExemption.threshold
  ) {
    extraTaxAmount = roundCurrency(
      base * laws.territorialTaxExtra.extraRate,
    );
  }

  return {
    baseTerritoryTax: base,
    adjustedTerritoryTax: roundCurrency(base - refundAmount + extraTaxAmount),
    refundAmount,
    extraTaxAmount,
  };
}

export function describeMunicipalLawChanges(
  current: MunicipalLaws,
  proposed: MunicipalLaws,
): string[] {
  const changes: string[] = [];
  if (JSON.stringify(current.incomeSupplement) !== JSON.stringify(proposed.incomeSupplement)) {
    changes.push(
      proposed.incomeSupplement.active
        ? `Ativar Complementação de Renda: C$ ${proposed.incomeSupplement.dailyIncomeThreshold.toFixed(2)} por morador/dia`
        : 'Desativar Complementação de Renda',
    );
  }
  if (JSON.stringify(current.foodRestriction) !== JSON.stringify(proposed.foodRestriction)) {
    changes.push(
      proposed.foodRestriction.active
        ? 'Alterar ou ativar Restrição Alimentar'
        : 'Desativar Restrição Alimentar',
    );
  }
  if (current.industryIncentive !== proposed.industryIncentive) {
    changes.push(`${proposed.industryIncentive ? 'Ativar' : 'Desativar'} Incentivo à Indústria`);
  }
  if (current.farmIncentive !== proposed.farmIncentive) {
    changes.push(`${proposed.farmIncentive ? 'Ativar' : 'Desativar'} Incentivo às Fazendas`);
  }
  if (current.commerceIncentive !== proposed.commerceIncentive) {
    changes.push(`${proposed.commerceIncentive ? 'Ativar' : 'Desativar'} Incentivo ao Comércio`);
  }
  if (JSON.stringify(current.salaryTax) !== JSON.stringify(proposed.salaryTax)) {
    changes.push(
      proposed.salaryTax.active
        ? 'Alterar ou ativar Imposto sobre Salários'
        : 'Desativar Imposto sobre Salários',
    );
  }
  if (JSON.stringify(current.territorialExemption) !== JSON.stringify(proposed.territorialExemption)) {
    changes.push(
      proposed.territorialExemption.active
        ? `Alterar ou ativar Isenção Territorial: até C$ ${proposed.territorialExemption.threshold.toFixed(2)} com reembolso de ${(proposed.territorialExemption.refundRate * 100).toFixed(0)}%`
        : 'Desativar Isenção Territorial',
    );
  }
  if (JSON.stringify(current.territorialTaxExtra) !== JSON.stringify(proposed.territorialTaxExtra)) {
    changes.push(
      proposed.territorialTaxExtra.active
        ? `Alterar ou ativar Taxação Territorial Extra: ${(proposed.territorialTaxExtra.extraRate * 100).toFixed(0)}% acima do patamar`
        : 'Desativar Taxação Territorial Extra',
    );
  }
  if (
    current.studyIncentive.active !== proposed.studyIncentive.active ||
    current.studyIncentive.level !== proposed.studyIncentive.level
  ) {
    changes.push(
      proposed.studyIncentive.active
        ? `Ativar Incentivo ao Estudo: nível ${proposed.studyIncentive.level}`
        : 'Desativar Incentivo ao Estudo',
    );
  }
  if (current.subsidizedChildrenBooks !== proposed.subsidizedChildrenBooks) {
    changes.push(
      proposed.subsidizedChildrenBooks
        ? 'Ativar Livros Infantis Subsidiados: +1 QA por aluno no ciclo da Escola I'
        : 'Desativar Livros Infantis Subsidiados',
    );
  }
  if (current.localFestival.active !== proposed.localFestival.active) {
    changes.push(
      proposed.localFestival.active
        ? `Ativar Festa Local da Cidade: até 1 imigrante por dia durante ${MUNICIPAL_LOCAL_FESTIVAL_DURATION_DAYS} dias`
        : 'Desativar Festa Local da Cidade',
    );
  }
  return changes;
}

export function getMunicipalIncomeSupplement(
  dailyIncomeThreshold: number,
  householdDailyIncome: number,
  occupants: number,
): number {
  if (
    !isValidNonNegativeAmount(dailyIncomeThreshold, MUNICIPAL_LAW_MAX_INCOME_THRESHOLD) ||
    !Number.isFinite(householdDailyIncome) ||
    householdDailyIncome < 0 ||
    !Number.isSafeInteger(occupants) ||
    occupants < 0
  ) {
    throw new RangeError('Os valores da complementação de renda são inválidos.');
  }
  return Math.round(
    Math.max(0, dailyIncomeThreshold * occupants - householdDailyIncome) * 100,
  ) / 100;
}

export function getMunicipalIncomeSupplementEstimate(
  dailyIncomeThreshold: number,
  salaryTax: MunicipalLaws['salaryTax'],
  households: readonly MunicipalIncomeEstimateHousehold[],
): number {
  if (!isValidNonNegativeAmount(dailyIncomeThreshold, MUNICIPAL_LAW_MAX_INCOME_THRESHOLD)) {
    throw new RangeError('O patamar da complementação de renda é inválido.');
  }
  let total = 0;
  for (const household of households) {
    if (
      !Number.isSafeInteger(household.occupants) ||
      household.occupants < 0 ||
      !Number.isFinite(household.fixedDailyIncome) ||
      household.fixedDailyIncome < 0 ||
      !Number.isFinite(household.otherGrossDailyIncome) ||
      household.otherGrossDailyIncome < 0
    ) {
      throw new RangeError('Os dados da estimativa de renda residencial são inválidos.');
    }
    let householdDailyIncome =
      household.fixedDailyIncome + household.otherGrossDailyIncome;
    for (const category of MUNICIPAL_TAXABLE_CATEGORIES) {
      const grossSalary = household.grossDailySalaryByCategory[category];
      if (!Number.isFinite(grossSalary) || grossSalary < 0) {
        throw new RangeError('A folha salarial para estimativa municipal é inválida.');
      }
      householdDailyIncome +=
        grossSalary *
        (salaryTax.active && salaryTax.categories[category]
          ? 1 - MUNICIPAL_SALARY_TAX_RATE
          : 1);
    }
    total = roundCurrency(
      total +
        getMunicipalIncomeSupplement(
          dailyIncomeThreshold,
          householdDailyIncome,
          household.occupants,
        ),
    );
  }
  return total;
}

export function applyMunicipalFoodRestrictionWellbeing(
  wellbeing: number,
  active: boolean,
): number {
  if (!Number.isFinite(wellbeing) || wellbeing < 0) {
    throw new RangeError('O bem-estar residencial é inválido.');
  }
  return active ? wellbeing * 0.875 + 12.5 : wellbeing;
}

export function applyMunicipalIncomeSupplementWellbeing(
  wellbeing: number,
  active: boolean,
  receivedSupplement: boolean,
): number {
  if (!Number.isFinite(wellbeing) || wellbeing < 0) {
    throw new RangeError('O bem-estar residencial é inválido.');
  }
  if (!active) return wellbeing;
  const adjusted = receivedSupplement ? wellbeing + 4 : wellbeing * 0.96;
  return Math.max(0, Math.min(MAX_CITY_WELLBEING, adjusted));
}

export function getMunicipalWorkplaceCategory(
  kind: BuildingKind,
): MunicipalTaxableCategory | null {
  switch (kind) {
    case 'industry':
    case 'warehouse':
      return 'industrias';
    case 'shop':
      return 'comerciais';
    case 'farm':
      return 'fazendas';
    case 'workshop':
    case 'fishery':
      return 'artesanais';
    default:
      return null;
  }
}

export function isMunicipalSalaryTaxEnabled(
  laws: MunicipalLaws,
  kind: BuildingKind,
): boolean {
  const category = getMunicipalWorkplaceCategory(kind);
  return category !== null && laws.salaryTax.active && laws.salaryTax.categories[category];
}

export function isMunicipalIncentiveEnabled(
  laws: MunicipalLaws,
  kind: BuildingKind,
): boolean {
  switch (kind) {
    case 'industry':
    case 'warehouse':
      return laws.industryIncentive;
    case 'farm':
      return laws.farmIncentive;
    case 'shop':
      return laws.commerceIncentive;
    default:
      return false;
  }
}

export function getMunicipalFoodRestrictionDailyCost(
  averageDailySalary: number,
  population: number,
): number {
  if (
    !Number.isFinite(averageDailySalary) ||
    averageDailySalary < 0 ||
    !Number.isSafeInteger(population) ||
    population < 0
  ) {
    throw new RangeError('Os valores do custo diário da Restrição Alimentar são inválidos.');
  }
  return roundCurrency(
    MUNICIPAL_FOOD_RESTRICTION_COST_RATE * averageDailySalary * population,
  );
}
