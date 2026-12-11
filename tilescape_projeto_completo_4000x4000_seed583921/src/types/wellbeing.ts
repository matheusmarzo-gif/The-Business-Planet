import {
  ADVANCED_BASKET_PRODUCT_IDS,
  BASIC_BASKET_PRODUCT_IDS,
  ADVANCED_GOODS_BASKET_PRODUCT_IDS,
  GOODS_BASKET_PRODUCT_IDS,
  INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS,
  INTERMEDIATE_BASKET_PRODUCT_IDS,
  NOBLE_BASKET_PRODUCT_IDS,
  NOBLE_GOODS_BASKET_PRODUCT_IDS,
} from './commerceDemand.js';
import {
  applyMunicipalFoodRestrictionWellbeing,
  applyMunicipalIncomeSupplementWellbeing,
} from './municipalLaws.js';

export const RESIDENCE_WELLBEING_BASKET_LABELS = {
  basic: 'Cesta básica',
  intermediate: 'Cesta intermediária',
  advanced: 'Cesta avançada',
  goods: 'Cesta de bens',
  noble: 'Cesta nobre',
  intermediateGoods: 'Cesta de bens intermediários',
  advancedGoods: 'Cesta de bens avançados',
  nobleGoods: 'Cesta de bens nobres',
} as const;

export type ResidenceWellbeingBasketId = keyof typeof RESIDENCE_WELLBEING_BASKET_LABELS;

const WELLBEING_BASKETS: {
  id: ResidenceWellbeingBasketId;
  productIds: readonly string[];
}[] = [
  { id: 'basic', productIds: BASIC_BASKET_PRODUCT_IDS },
  { id: 'intermediate', productIds: INTERMEDIATE_BASKET_PRODUCT_IDS },
  { id: 'advanced', productIds: ADVANCED_BASKET_PRODUCT_IDS },
  { id: 'goods', productIds: GOODS_BASKET_PRODUCT_IDS },
  { id: 'noble', productIds: NOBLE_BASKET_PRODUCT_IDS },
  { id: 'intermediateGoods', productIds: INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS },
  { id: 'advancedGoods', productIds: ADVANCED_GOODS_BASKET_PRODUCT_IDS },
  { id: 'nobleGoods', productIds: NOBLE_GOODS_BASKET_PRODUCT_IDS },
];

const SPECIAL_SUBSTITUTIONS_BY_PRODUCT: ReadonlyMap<string, readonly string[]> = new Map([
  ['bread', ['rice', 'wheat', 'barley', 'corn', 'potato']],
  ['cheese', ['milk']],
]);

const WELLBEING_POINTS_BY_PRODUCT = new Map<string, number>([
  ...BASIC_BASKET_PRODUCT_IDS.map((productId) => [productId, 12.5] as const),
  ...INTERMEDIATE_BASKET_PRODUCT_IDS.map((productId) => [productId, 6.25] as const),
  ...ADVANCED_BASKET_PRODUCT_IDS.map((productId) => [productId, 3] as const),
  ...GOODS_BASKET_PRODUCT_IDS.map((productId) => [productId, 6.25] as const),
  ...NOBLE_BASKET_PRODUCT_IDS.map((productId) => [productId, 3] as const),
  ...INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS.map((productId) => [productId, 5] as const),
  ...ADVANCED_GOODS_BASKET_PRODUCT_IDS.map((productId) => [productId, 4] as const),
  ...NOBLE_GOODS_BASKET_PRODUCT_IDS.map((productId) => [productId, 3] as const),
]);

export function calculateResidenceProductWellbeingContribution(
  productId: string,
  quantity: number,
  consumerDays: number,
  dailyDemand: number,
): number {
  if (
    !Number.isFinite(quantity) ||
    quantity < 0 ||
    !Number.isFinite(consumerDays) ||
    consumerDays < 0
  ) {
    throw new RangeError('O histórico de consumo residencial contém valores inválidos.');
  }
  if (!Number.isFinite(dailyDemand) || dailyDemand < 0) {
    throw new RangeError(`A demanda diária de ${productId} é inválida.`);
  }

  const points = WELLBEING_POINTS_BY_PRODUCT.get(productId);
  if (points === undefined || dailyDemand === 0 || consumerDays === 0) return 0;

  const fulfilledRatio = Math.min(1, quantity / (consumerDays * dailyDemand));
  return points * fulfilledRatio;
}

export const MAX_RESIDENCE_WELLBEING = [...WELLBEING_POINTS_BY_PRODUCT.values()]
  .reduce((total, points) => total + points, 0);

export interface ResidenceProductConsumption {
  productId: string;
  quantity: number;
  consumerDays: number;
}

export interface ResidenceProductWellbeingContribution {
  ownContribution: number;
  totalContribution: number;
  substitutions: { productId: string; contribution: number }[];
}

export type ResidenceWellbeingBasketContributions = Record<ResidenceWellbeingBasketId, number>;

export interface ResidenceWellbeingConsumptionBreakdown {
  basketContributions: ResidenceWellbeingBasketContributions;
  consumptionWellbeing: number;
}

export interface ResidenceWellbeingAdjustment {
  active: boolean;
  before: number;
  after: number;
}

export interface ResidenceWellbeingBreakdown extends ResidenceWellbeingConsumptionBreakdown {
  processedDay: string;
  foodRestriction: ResidenceWellbeingAdjustment;
  incomeSupplement: ResidenceWellbeingAdjustment & { received: boolean };
  totalWellbeing: number;
}

export function calculateResidenceProductWellbeingContributions(
  consumption: readonly ResidenceProductConsumption[],
  dailyDemandByProduct: ReadonlyMap<string, number>,
): Map<string, ResidenceProductWellbeingContribution> {
  const consumedByProduct = new Map<string, { quantity: number; consumerDays: number }>();
  for (const entry of consumption) {
    if (
      !Number.isFinite(entry.quantity) ||
      entry.quantity < 0 ||
      !Number.isFinite(entry.consumerDays) ||
      entry.consumerDays < 0
    ) {
      throw new RangeError('O histórico de consumo residencial contém valores inválidos.');
    }
    const totals = consumedByProduct.get(entry.productId) ?? { quantity: 0, consumerDays: 0 };
    totals.quantity += entry.quantity;
    totals.consumerDays += entry.consumerDays;
    consumedByProduct.set(entry.productId, totals);
  }

  const contributions = new Map<string, ResidenceProductWellbeingContribution>();
  const supportByProduct = new Map<string, number>();
  for (const [productId, points] of WELLBEING_POINTS_BY_PRODUCT) {
    const dailyDemand = dailyDemandByProduct.get(productId);
    if (dailyDemand === undefined) {
      throw new Error(`A demanda diária não está configurada para ${productId}.`);
    }
    const totals = consumedByProduct.get(productId) ?? { quantity: 0, consumerDays: 0 };
    const ownContribution = calculateResidenceProductWellbeingContribution(
      productId,
      totals.quantity,
      totals.consumerDays,
      dailyDemand,
    );
    const averageDailyQuantity = totals.consumerDays > 0
      ? totals.quantity / totals.consumerDays
      : 0;
    const surplusQuantity = dailyDemand > 0
      ? Math.max(0, averageDailyQuantity - dailyDemand)
      : 0;
    contributions.set(productId, {
      ownContribution,
      totalContribution: ownContribution,
      substitutions: [],
    });
    supportByProduct.set(
      productId,
      dailyDemand > 0
        ? Math.min(MAX_RESIDENCE_WELLBEING, surplusQuantity / (2 * dailyDemand) * points)
        : 0,
    );
  }

  for (const basket of WELLBEING_BASKETS) {
    const donors = basket.productIds.flatMap((productId) => {
      const support = supportByProduct.get(productId) ?? 0;
      return support > 0 ? [{ productId, support }] : [];
    });
    const deficits = basket.productIds.flatMap((productId) => {
      const points = WELLBEING_POINTS_BY_PRODUCT.get(productId);
      const contribution = contributions.get(productId);
      if (points === undefined || !contribution) {
        throw new Error(`O bem-estar do produto ${productId} não está configurado.`);
      }
      const deficit = points - contribution.ownContribution;
      return deficit > 0 ? [{ productId, deficit }] : [];
    });
    const totalSupport = donors.reduce((total, donor) => total + donor.support, 0);
    const totalDeficit = deficits.reduce((total, item) => total + item.deficit, 0);
    const allocatedPoints = Math.min(totalSupport, totalDeficit);
    if (allocatedPoints <= 0 || totalSupport <= 0 || totalDeficit <= 0) continue;

    for (const donor of donors) {
      const contribution = contributions.get(donor.productId);
      if (!contribution) {
        throw new Error(`O bem-estar do produto ${donor.productId} não está configurado.`);
      }
      const donorPoints = allocatedPoints * donor.support / totalSupport;
      for (const deficit of deficits) {
        const substitutedPoints = donorPoints * deficit.deficit / totalDeficit;
        if (substitutedPoints <= 0) continue;
        contribution.totalContribution += substitutedPoints;
        contribution.substitutions.push({
          productId: deficit.productId,
          contribution: substitutedPoints,
        });
      }
    }
  }

  for (const [donorProductId, targetProductIds] of SPECIAL_SUBSTITUTIONS_BY_PRODUCT) {
    const donorDemand = dailyDemandByProduct.get(donorProductId);
    if (donorDemand === undefined) {
      throw new Error(`A demanda diária não está configurada para ${donorProductId}.`);
    }
    if (donorDemand <= 0) continue;

    const donor = consumedByProduct.get(donorProductId) ?? { quantity: 0, consumerDays: 0 };
    const averageDailyQuantity = donor.consumerDays > 0
      ? donor.quantity / donor.consumerDays
      : 0;
    const surplusRatio = Math.max(0, averageDailyQuantity / donorDemand - 1);
    const targetPoints = Math.max(
      ...targetProductIds.map((productId) => {
        const points = WELLBEING_POINTS_BY_PRODUCT.get(productId);
        if (points === undefined) {
          throw new Error(`O bem-estar do produto ${productId} não está configurado.`);
        }
        return points;
      }),
    );
    const targets = targetProductIds.flatMap((productId) => {
      const points = WELLBEING_POINTS_BY_PRODUCT.get(productId);
      const contribution = contributions.get(productId);
      if (points === undefined || !contribution) {
        throw new Error(`O bem-estar do produto ${productId} não está configurado.`);
      }
      const deficit = Math.max(0, points - contribution.totalContribution);
      return deficit > 0 ? [{ productId, deficit }] : [];
    });
    const totalDeficit = targets.reduce((total, target) => total + target.deficit, 0);
    const allocatedPoints = Math.min(surplusRatio * targetPoints, totalDeficit);
    if (allocatedPoints <= 0 || totalDeficit <= 0) continue;

    const donorContribution = contributions.get(donorProductId);
    if (!donorContribution) {
      throw new Error(`O bem-estar do produto ${donorProductId} não está configurado.`);
    }
    for (const target of targets) {
      const substitutedPoints = allocatedPoints * target.deficit / totalDeficit;
      if (substitutedPoints <= 0) continue;
      donorContribution.totalContribution += substitutedPoints;
      donorContribution.substitutions.push({
        productId: target.productId,
        contribution: substitutedPoints,
      });
    }
  }

  return contributions;
}

export function calculateResidenceWellbeingConsumptionBreakdown(
  consumption: readonly ResidenceProductConsumption[],
  dailyDemandByProduct: ReadonlyMap<string, number>,
): ResidenceWellbeingConsumptionBreakdown {
  const contributions = calculateResidenceProductWellbeingContributions(
    consumption,
    dailyDemandByProduct,
  );
  const basketContributions: ResidenceWellbeingBasketContributions = {
    basic: 0,
    intermediate: 0,
    advanced: 0,
    goods: 0,
    noble: 0,
    intermediateGoods: 0,
    advancedGoods: 0,
    nobleGoods: 0,
  };
  for (const basket of WELLBEING_BASKETS) {
    basketContributions[basket.id] = basket.productIds.reduce(
      (total, productId) =>
        total + (contributions.get(productId)?.totalContribution ?? 0),
      0,
    );
  }
  return {
    basketContributions,
    consumptionWellbeing: Object.values(basketContributions).reduce(
      (total, contribution) => total + contribution,
      0,
    ),
  };
}

export function calculateResidenceWellbeingBreakdown(
  processedDay: string,
  consumption: readonly ResidenceProductConsumption[],
  dailyDemandByProduct: ReadonlyMap<string, number>,
  foodRestrictionActive: boolean,
  incomeSupplementActive: boolean,
  receivedIncomeSupplement: boolean,
): ResidenceWellbeingBreakdown {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(processedDay)) {
    throw new RangeError('A data de processamento do bem-estar é inválida.');
  }
  const consumptionBreakdown = calculateResidenceWellbeingConsumptionBreakdown(
    consumption,
    dailyDemandByProduct,
  );
  const foodRestrictionAfter = applyMunicipalFoodRestrictionWellbeing(
    consumptionBreakdown.consumptionWellbeing,
    foodRestrictionActive,
  );
  const incomeSupplementReceived = incomeSupplementActive && receivedIncomeSupplement;
  const totalWellbeing = applyMunicipalIncomeSupplementWellbeing(
    foodRestrictionAfter,
    incomeSupplementActive,
    incomeSupplementReceived,
  );
  return {
    processedDay,
    ...consumptionBreakdown,
    foodRestriction: {
      active: foodRestrictionActive,
      before: consumptionBreakdown.consumptionWellbeing,
      after: foodRestrictionAfter,
    },
    incomeSupplement: {
      active: incomeSupplementActive,
      received: incomeSupplementReceived,
      before: foodRestrictionAfter,
      after: totalWellbeing,
    },
    totalWellbeing,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isWellbeingScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function parseResidenceWellbeingBreakdown(
  value: unknown,
): ResidenceWellbeingBreakdown | null {
  if (
    !isRecord(value) ||
    typeof value.processedDay !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.processedDay)
  ) {
    return null;
  }
  const rawBaskets = value.basketContributions;
  const foodRestriction = value.foodRestriction;
  const incomeSupplement = value.incomeSupplement;
  if (
    !isRecord(rawBaskets) ||
    !isRecord(foodRestriction) ||
    typeof foodRestriction.active !== 'boolean' ||
    !isWellbeingScore(foodRestriction.before) ||
    !isWellbeingScore(foodRestriction.after) ||
    !isRecord(incomeSupplement) ||
    typeof incomeSupplement.active !== 'boolean' ||
    typeof incomeSupplement.received !== 'boolean' ||
    !isWellbeingScore(incomeSupplement.before) ||
    !isWellbeingScore(incomeSupplement.after) ||
    !isWellbeingScore(value.consumptionWellbeing) ||
    !isWellbeingScore(value.totalWellbeing)
  ) {
    return null;
  }
  const basketContributions: ResidenceWellbeingBasketContributions = {
    basic: 0,
    intermediate: 0,
    advanced: 0,
    goods: 0,
    noble: 0,
    intermediateGoods: 0,
    advancedGoods: 0,
    nobleGoods: 0,
  };
  for (const basket of WELLBEING_BASKETS) {
    const contribution = rawBaskets[basket.id];
    if (!isWellbeingScore(contribution)) return null;
    basketContributions[basket.id] = contribution;
  }
  return {
    processedDay: value.processedDay,
    basketContributions,
    consumptionWellbeing: value.consumptionWellbeing,
    foodRestriction: {
      active: foodRestriction.active,
      before: foodRestriction.before,
      after: foodRestriction.after,
    },
    incomeSupplement: {
      active: incomeSupplement.active,
      received: incomeSupplement.received,
      before: incomeSupplement.before,
      after: incomeSupplement.after,
    },
    totalWellbeing: value.totalWellbeing,
  };
}

export function getAverageWellbeing(
  residences: readonly { occupants: number; wellbeing: number }[],
): number {
  let totalOccupants = 0;
  let weightedWellbeing = 0;
  for (const residence of residences) {
    if (
      !Number.isFinite(residence.occupants) ||
      residence.occupants < 0 ||
      !Number.isFinite(residence.wellbeing)
    ) {
      throw new RangeError('A população ou o bem-estar residencial é inválido.');
    }
    totalOccupants += residence.occupants;
    weightedWellbeing += residence.occupants * residence.wellbeing;
  }
  return totalOccupants > 0 ? weightedWellbeing / totalOccupants : 0;
}

export function calculateResidenceWellbeing(
  consumption: readonly ResidenceProductConsumption[],
  dailyDemandByProduct: ReadonlyMap<string, number>,
): number {
  return calculateResidenceWellbeingConsumptionBreakdown(
    consumption,
    dailyDemandByProduct,
  ).consumptionWellbeing;
}

export function getWorkerTechnique(wellbeing: number): number {
  if (!Number.isFinite(wellbeing)) {
    throw new RangeError('O bem-estar residencial precisa ser um número finito.');
  }
  const score = Math.max(0, Math.min(MAX_RESIDENCE_WELLBEING, wellbeing));
  if (score <= 100) return 10 * (1 + score / 200);
  if (score <= 125) return 10 * (1.5 + (score - 100) / 50);
  if (score <= 150) return 10 * (2 + (score - 125) / 25);
  if (score <= 162) return 10 * (3 + (score - 150) / 12);
  if (score <= 177) return 10 * (4 + (score - 162) / 15);
  if (score <= 189) return 10 * (5 + (score - 177) / 12);
  if (score <= 197) return 10 * (6 + (score - 189) / 8);
  return 10 * (7 + (score - 197) / 3);
}
