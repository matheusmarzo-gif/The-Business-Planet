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
    const total = consumedByProduct.get(entry.productId) ?? { quantity: 0, consumerDays: 0 };
    total.quantity += entry.quantity;
    total.consumerDays += entry.consumerDays;
    consumedByProduct.set(entry.productId, total);
  }

  let wellbeing = 0;
  for (const productId of WELLBEING_POINTS_BY_PRODUCT.keys()) {
    const dailyDemand = dailyDemandByProduct.get(productId);
    if (dailyDemand === undefined) {
      throw new Error(`A demanda diária não está configurada para ${productId}.`);
    }
    const totals = consumedByProduct.get(productId);
    wellbeing += calculateResidenceProductWellbeingContribution(
      productId,
      totals?.quantity ?? 0,
      totals?.consumerDays ?? 0,
      dailyDemand,
    );
  }
  return wellbeing;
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
