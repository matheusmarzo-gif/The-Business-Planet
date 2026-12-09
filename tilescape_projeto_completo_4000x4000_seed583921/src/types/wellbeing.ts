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

const WELLBEING_BASKETS = [
  BASIC_BASKET_PRODUCT_IDS,
  INTERMEDIATE_BASKET_PRODUCT_IDS,
  ADVANCED_BASKET_PRODUCT_IDS,
  NOBLE_BASKET_PRODUCT_IDS,
  GOODS_BASKET_PRODUCT_IDS,
  INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS,
  ADVANCED_GOODS_BASKET_PRODUCT_IDS,
  NOBLE_GOODS_BASKET_PRODUCT_IDS,
] as const;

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
    const donors = basket.flatMap((productId) => {
      const support = supportByProduct.get(productId) ?? 0;
      return support > 0 ? [{ productId, support }] : [];
    });
    const deficits = basket.flatMap((productId) => {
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
  return [...calculateResidenceProductWellbeingContributions(consumption, dailyDemandByProduct)
    .values()]
    .reduce((total, contribution) => total + contribution.totalContribution, 0);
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
