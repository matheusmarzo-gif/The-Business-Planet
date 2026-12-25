import { getResidenceDefinition, type ResidenceType } from './residence.js';
import {
  BASIC_BASKET_PRODUCT_IDS,
  CONSUMPTION_PRODUCT_IDS,
  ADVANCED_BASKET_PRODUCT_IDS,
  GOODS_BASKET_PRODUCT_IDS,
  INTERMEDIATE_BASKET_PRODUCT_IDS,
  NOBLE_BASKET_PRODUCT_IDS,
  INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS,
  ADVANCED_GOODS_BASKET_PRODUCT_IDS,
  NOBLE_GOODS_BASKET_PRODUCT_IDS,
} from './commerceDemand.js';
import { isCurrencyAmount, roundCurrency } from './currency.js';
import { GAME_RULES } from '../generated/gameConfig.js';

export const DEFAULT_SHOP_PRICE = 10;
export const MIN_SHOP_PRICE = 0.01;
export const MAX_SHOP_PRICE = 100000;
export const SHOP_SALES_WORK_POINTS_PER_UNIT =
  GAME_RULES.consumption.salesCapacity.unitWorkPointsPerSale;
export const MILK_SALES_WORK_POINTS_PER_LITER =
  GAME_RULES.consumption.salesCapacity.literWorkPointsPerSale;
const MAX_DIAGNOSTIC_VALUE = Number.MAX_SAFE_INTEGER;
export type BasketType =
  | 'basic'
  | 'intermediate'
  | 'advanced'
  | 'goods'
  | 'noble'
  | 'goodsIntermediate'
  | 'goodsAdvanced'
  | 'goodsNoble';
const BASKET_TYPES: readonly BasketType[] = [
  'basic',
  'intermediate',
  'advanced',
  'goods',
  'noble',
  'goodsIntermediate',
  'goodsAdvanced',
  'goodsNoble',
];
type BasketCostInputs = {
  intermediateBasketCost?: number;
  advancedBasketCost?: number;
  goodsBasketCost?: number;
  nobleBasketCost?: number;
  goodsIntermediateBasketCost?: number;
  goodsAdvancedBasketCost?: number;
  goodsNobleBasketCost?: number;
};

function getCumulativeBasketCosts(
  referenceBasketCost: number,
  inputs: BasketCostInputs,
): Record<BasketType, number> {
  const costs = {
    intermediate: inputs.intermediateBasketCost ?? 0,
    advanced: inputs.advancedBasketCost ?? 0,
    goods: inputs.goodsBasketCost ?? 0,
    noble: inputs.nobleBasketCost ?? 0,
    goodsIntermediate: inputs.goodsIntermediateBasketCost ?? 0,
    goodsAdvanced: inputs.goodsAdvancedBasketCost ?? 0,
    goodsNoble: inputs.goodsNobleBasketCost ?? 0,
  };
  if (Object.values(costs).some((cost) => !Number.isFinite(cost) || cost < 0)) {
    throw new RangeError('O custo total das cestas básicas é inválido.');
  }
  const cumulativeCosts: Record<BasketType, number> = {
    basic: referenceBasketCost,
    intermediate: referenceBasketCost + costs.intermediate,
    goods: referenceBasketCost + costs.intermediate + costs.goods,
    advanced:
      referenceBasketCost + costs.intermediate + costs.goods + costs.advanced,
    goodsIntermediate:
      referenceBasketCost +
      costs.intermediate +
      costs.goods +
      costs.advanced +
      costs.goodsIntermediate,
    noble:
      referenceBasketCost +
      costs.intermediate +
      costs.goods +
      costs.advanced +
      costs.goodsIntermediate +
      costs.noble,
    goodsAdvanced:
      referenceBasketCost +
      costs.intermediate +
      costs.goods +
      costs.advanced +
      costs.goodsIntermediate +
      costs.noble +
      costs.goodsAdvanced,
    goodsNoble:
      referenceBasketCost +
      costs.intermediate +
      costs.goods +
      costs.advanced +
      costs.goodsIntermediate +
      costs.noble +
      costs.goodsAdvanced +
      costs.goodsNoble,
  };
  if (Object.values(cumulativeCosts).some((cost) => !Number.isFinite(cost))) {
    throw new RangeError('O custo total das cestas básicas é inválido.');
  }
  return cumulativeCosts;
}

export function getInitialShopPrice(
  nearbyAverage: number | null,
  cityAverage: number | null,
): number {
  for (const referencePrice of [nearbyAverage, cityAverage]) {
    if (
      referencePrice !== null &&
      Number.isFinite(referencePrice) &&
      referencePrice >= MIN_SHOP_PRICE
    ) {
      return roundCurrency(referencePrice);
    }
  }
  return DEFAULT_SHOP_PRICE;
}

export interface SalesShop {
  id: string;
  ownerId?: string;
  cityId: string;
  productId: string;
  type: ResidenceType;
  x: number;
  y: number;
  price: number;
  stock: number;
  capacity: number;
}

export interface SalesResidence {
  id: string;
  ownerId?: string;
  cityId: string;
  type: ResidenceType;
  x: number;
  y: number;
  consumers: number;
  averageIncome: number;
  wellbeing: number;
}

export interface CompetitionShop extends SalesShop {
  buildingNumber: number;
  ownerName: string;
}

export interface CompetitionResidence {
  id: string;
  ownerId?: string;
  cityId: string;
  type: ResidenceType;
  x: number;
  y: number;
  consumers: number;
  averageIncome: number;
}

export interface ShopCompetitionRow {
  id: string;
  type: ResidenceType;
  buildingNumber: number;
  ownerName: string;
  price: number;
  stockAvailable: number;
  capacityAvailable: number;
  offer: number;
  averageAssociatedBenefit: number;
  associatedBenefitVariance: number;
  associatedBenefitVarianceAroundCenter: number;
  potentialDemand: number;
}

export interface ShopCompetitionSummary {
  productId: string;
  shops: ShopCompetitionRow[];
  dynamicPricePreview?: DynamicPricePreview;
  availabilityPricePreview?: AvailabilityPricePreview;
}

export type DynamicPricePreview =
  | { nextPrice: number; reason: null }
  | { nextPrice: null; reason: 'unit_cost_unavailable' };

export interface AvailabilityPricePreview {
  nextPrice: number;
}

export function getDynamicShopPrice(
  currentPrice: number,
  unitCost: number,
  potentialSalesAtPrice: (price: number) => number,
): number {
  if (
    !isCurrencyAmount(currentPrice) ||
    currentPrice < MIN_SHOP_PRICE ||
    currentPrice > MAX_SHOP_PRICE ||
    !Number.isFinite(unitCost) ||
    unitCost < 0
  ) {
    throw new RangeError('O preço atual ou o custo estimado para a precificação dinâmica é inválido.');
  }

  const minimumPrice = Math.max(MIN_SHOP_PRICE, currentPrice * 0.8);
  const maximumPrice = Math.min(MAX_SHOP_PRICE, currentPrice * 1.2);
  let samplePrices = [
    Math.max(minimumPrice, currentPrice * 0.8),
    Math.min(maximumPrice, Math.max(minimumPrice, currentPrice)),
    Math.min(maximumPrice, currentPrice * 1.2),
  ];
  if (new Set(samplePrices).size < 3) {
    samplePrices = [
      minimumPrice,
      minimumPrice + (maximumPrice - minimumPrice) / 2,
      maximumPrice,
    ];
  }

  const points = samplePrices.map((price) => {
    const potentialSales = potentialSalesAtPrice(price);
    if (!Number.isFinite(potentialSales) || potentialSales < 0) {
      throw new RangeError('A demanda potencial para a precificação dinâmica é inválida.');
    }
    const profit = potentialSales * (price - unitCost);
    if (!Number.isFinite(profit)) {
      throw new RangeError('O lucro potencial para a precificação dinâmica é inválido.');
    }
    return { price, profit };
  });

  const [first, middle, last] = points;
  const firstSlope = (middle.profit - first.profit) / (middle.price - first.price);
  const secondSlope = (last.profit - middle.profit) / (last.price - middle.price);
  const quadratic = (secondSlope - firstSlope) / (last.price - first.price);
  const linear = firstSlope - quadratic * (first.price + middle.price);
  const candidates = [...points];
  if (quadratic < 0) {
    const vertex = -linear / (2 * quadratic);
    if (Number.isFinite(vertex) && vertex >= minimumPrice && vertex <= maximumPrice) {
      candidates.push({
        price: vertex,
        profit: quadratic * vertex ** 2 + linear * vertex +
          (first.profit - quadratic * first.price ** 2 - linear * first.price),
      });
    }
  }

  const best = candidates.reduce((currentBest, candidate) => {
    if (
      candidate.profit > currentBest.profit ||
      (candidate.profit === currentBest.profit &&
        Math.abs(candidate.price - currentPrice) < Math.abs(currentBest.price - currentPrice))
    ) {
      return candidate;
    }
    return currentBest;
  });
  return Math.min(
    MAX_SHOP_PRICE,
    Math.max(MIN_SHOP_PRICE, roundCurrency(Math.min(maximumPrice, Math.max(minimumPrice, best.price)))),
  );
}

export function getAvailabilityOptimizedShopPrice(
  currentPrice: number,
  varianceAroundCenterAtPrice: (price: number) => number,
): number {
  if (
    !isCurrencyAmount(currentPrice) ||
    currentPrice < MIN_SHOP_PRICE ||
    currentPrice > MAX_SHOP_PRICE
  ) {
    throw new RangeError('O preço atual para maximizar a disponibilidade é inválido.');
  }

  const minimumPrice = Math.max(MIN_SHOP_PRICE, currentPrice * 0.8);
  const maximumPrice = Math.min(MAX_SHOP_PRICE, currentPrice * 1.2);
  let samplePrices = [
    Math.max(minimumPrice, currentPrice * 0.8),
    Math.min(maximumPrice, Math.max(minimumPrice, currentPrice)),
    Math.min(maximumPrice, currentPrice * 1.2),
  ];
  if (new Set(samplePrices).size < 3) {
    samplePrices = [
      minimumPrice,
      minimumPrice + (maximumPrice - minimumPrice) / 2,
      maximumPrice,
    ];
  }

  const points = samplePrices.map((price) => {
    const variance = varianceAroundCenterAtPrice(price);
    if (!Number.isFinite(variance) || variance < 0) {
      throw new RangeError('A variância de disponibilidade para a loja é inválida.');
    }
    return { price, variance };
  });

  const [first, middle, last] = points;
  const firstSlope = (middle.variance - first.variance) / (middle.price - first.price);
  const secondSlope = (last.variance - middle.variance) / (last.price - middle.price);
  const quadratic = (secondSlope - firstSlope) / (last.price - first.price);
  const linear = firstSlope - quadratic * (first.price + middle.price);
  const candidates = [...points];
  if (quadratic > 0) {
    const vertex = -linear / (2 * quadratic);
    if (Number.isFinite(vertex) && vertex >= minimumPrice && vertex <= maximumPrice) {
      candidates.push({
        price: vertex,
        variance: quadratic * vertex ** 2 + linear * vertex +
          (first.variance - quadratic * first.price ** 2 - linear * first.price),
      });
    }
  }

  const best = candidates.reduce((currentBest, candidate) => {
    if (
      candidate.variance < currentBest.variance ||
      (candidate.variance === currentBest.variance &&
        Math.abs(candidate.price - currentPrice) < Math.abs(currentBest.price - currentPrice))
    ) {
      return candidate;
    }
    return currentBest;
  });
  return Math.min(
    MAX_SHOP_PRICE,
    Math.max(MIN_SHOP_PRICE, roundCurrency(Math.min(maximumPrice, Math.max(minimumPrice, best.price)))),
  );
}

export interface StorePurchase {
  shopId: string;
  residenceId: string;
  productId: string;
  quantity: number;
}

export interface CityProductSale {
  cityId: string;
  productId: string;
  unitsSold: number;
  price: number;
}

export interface ShopTransactionCandidate {
  shopId: string;
  price: number;
  distance: number;
  distanceFactor?: number;
  desiredQuantity: number;
  benefit: number;
  rank: number;
  stockAvailable: number;
  capacityAvailable: number;
  available: number;
  demandBefore: number;
  purchased: number;
  demandAfter: number;
  basicNeedPerPerson?: number;
  referenceBasketCost?: number;
  intermediateBasketCost?: number;
  advancedBasketCost?: number;
  goodsBasketCost?: number;
  nobleBasketCost?: number;
  goodsIntermediateBasketCost?: number;
  goodsAdvancedBasketCost?: number;
  goodsNobleBasketCost?: number;
  calculationBasketCost?: number;
  productAveragePrice?: number;
  pf?: number;
  q?: number;
  w?: number;
  errorBenefit?: number;
  idealBenefit?: number;
  associatedBenefit?: number;
  resultShare?: number;
  allocatedResidents?: number;
  expectedQuantity?: number;
  valuesSaturated?: boolean;
  outcome:
    | 'purchased'
    | 'negative_benefit'
    | 'no_stock'
    | 'no_capacity'
    | 'no_stock_or_capacity'
    | 'demand_fulfilled';
}

export interface ShopResidenceTransaction {
  residenceId: string;
  occupants: number;
  averageIncome: number;
  areaAveragePrice: number;
  expectedDemand: number;
  desiredQuantity: number;
  productId?: string;
  basketType?: BasketType;
  basicNeedPerPerson?: number;
  referenceBasketCost?: number;
  intermediateBasketCost?: number;
  advancedBasketCost?: number;
  goodsBasketCost?: number;
  nobleBasketCost?: number;
  goodsIntermediateBasketCost?: number;
  goodsAdvancedBasketCost?: number;
  goodsNobleBasketCost?: number;
  calculationBasketCost?: number;
  basketBreakdown?: BasketProductBreakdown[];
  productAveragePrice?: number;
  candidate: ShopTransactionCandidate;
}

export interface BasketProductBreakdown {
  productId: string;
  dailyNeedPerPerson: number;
  averagePrice: number | null;
  priceSource: 'weighted_sales' | 'current_shop_prices' | 'unavailable';
  historicalUnitsSold: number;
  historicalRevenue: number;
  currentShopCount: number;
  basketContribution: number | null;
  basketType?: BasketType;
}

export interface CommerceDiagnosticsUpdate {
  type: 'commerce_diagnostics';
  buildingId: string;
  day: string;
  transactions: ShopResidenceTransaction[];
}

export interface ShopSalesSimulation {
  unitsSold: number;
  revenue: number;
  employeeExpense: number;
  profitLoss: number;
}

export function simulateShopSales(
  shopId: string,
  residences: readonly SalesResidence[],
  shops: readonly SalesShop[],
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  settings: {
    price: number;
    dailyCapacity: number;
    wage: number;
    workers: number;
  },
  random: () => number = Math.random,
  history: readonly CityProductSale[] = [],
): ShopSalesSimulation {
  const targetShop = shops.find((shop) => shop.id === shopId);
  if (!targetShop) {
    throw new RangeError(`A loja ${shopId} não está disponível para simular vendas.`);
  }
  if (
    !isCurrencyAmount(settings.price) ||
    settings.price < MIN_SHOP_PRICE ||
    settings.price > MAX_SHOP_PRICE ||
    !Number.isFinite(settings.dailyCapacity) ||
    settings.dailyCapacity < 0 ||
    !isCurrencyAmount(settings.wage) ||
    settings.wage < 0 ||
    !Number.isInteger(settings.workers) ||
    settings.workers < 0
  ) {
    throw new RangeError('As configurações enviadas são inválidas para simular vendas.');
  }

  const cityShops = shops
    .filter((shop) => shop.cityId === targetShop.cityId)
    .map((shop) =>
      shop.id === shopId
        ? { ...shop, price: settings.price, capacity: settings.dailyCapacity }
        : shop,
    );
  const nearbyResidences = residences.filter(
    (residence) =>
      residence.cityId === targetShop.cityId &&
      residence.consumers > 0 &&
      getDistanceBetweenBuildings(targetShop, residence) <=
        GAME_RULES.consumption.distance.radiusTiles,
  );
  const salesPlan = planShopSalesDetailed(
    nearbyResidences,
    cityShops,
    demandByProduct,
    averagePrices,
    random,
    history.filter((sale) => sale.cityId === targetShop.cityId),
    { competingShopType: targetShop.type },
  );
  const unitsSold = salesPlan.purchases.reduce(
    (total, purchase) => total + (purchase.shopId === shopId ? purchase.quantity : 0),
    0,
  );
  const revenue = roundCurrency(unitsSold * settings.price);
  const employeeExpense = roundCurrency(settings.wage * settings.workers);
  return {
    unitsSold,
    revenue,
    employeeExpense,
    profitLoss: roundCurrency(revenue - employeeExpense),
  };
}

const SHOP_TRANSACTION_OUTCOMES = new Set<ShopTransactionCandidate['outcome']>([
  'purchased',
  'negative_benefit',
  'no_stock',
  'no_capacity',
  'no_stock_or_capacity',
  'demand_fulfilled',
]);

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

export function isShopResidenceTransaction(value: unknown): value is ShopResidenceTransaction {
  if (typeof value !== 'object' || value === null) return false;
  const transaction = value as Record<string, unknown>;
  if (
    typeof transaction.residenceId !== 'string' ||
    !isNonNegativeInteger(transaction.occupants) ||
    !isNonNegativeNumber(transaction.averageIncome) ||
    !isNonNegativeNumber(transaction.areaAveragePrice) ||
    !isNonNegativeNumber(transaction.expectedDemand) ||
    !isNonNegativeNumber(transaction.desiredQuantity) ||
    (transaction.productId !== undefined && typeof transaction.productId !== 'string') ||
    (transaction.basketType !== undefined &&
      !BASKET_TYPES.some((basketType) => basketType === transaction.basketType)) ||
    (transaction.basicNeedPerPerson !== undefined &&
      !isNonNegativeNumber(transaction.basicNeedPerPerson)) ||
    (transaction.referenceBasketCost !== undefined &&
      !isNonNegativeNumber(transaction.referenceBasketCost)) ||
    (transaction.intermediateBasketCost !== undefined &&
      !isNonNegativeNumber(transaction.intermediateBasketCost)) ||
    (transaction.advancedBasketCost !== undefined &&
      !isNonNegativeNumber(transaction.advancedBasketCost)) ||
    (transaction.goodsBasketCost !== undefined &&
      !isNonNegativeNumber(transaction.goodsBasketCost)) ||
    (transaction.nobleBasketCost !== undefined &&
      !isNonNegativeNumber(transaction.nobleBasketCost)) ||
    (transaction.goodsIntermediateBasketCost !== undefined &&
      !isNonNegativeNumber(transaction.goodsIntermediateBasketCost)) ||
    (transaction.goodsAdvancedBasketCost !== undefined &&
      !isNonNegativeNumber(transaction.goodsAdvancedBasketCost)) ||
    (transaction.goodsNobleBasketCost !== undefined &&
      !isNonNegativeNumber(transaction.goodsNobleBasketCost)) ||
    (transaction.calculationBasketCost !== undefined &&
      !isNonNegativeNumber(transaction.calculationBasketCost)) ||
    (transaction.basketBreakdown !== undefined &&
      (!Array.isArray(transaction.basketBreakdown) ||
        !transaction.basketBreakdown.every(isBasketProductBreakdown))) ||
    (transaction.productAveragePrice !== undefined &&
      !isNonNegativeNumber(transaction.productAveragePrice)) ||
    typeof transaction.candidate !== 'object' ||
    transaction.candidate === null
  ) {
    return false;
  }

  const candidate = transaction.candidate as Record<string, unknown>;
  return (
    typeof candidate.shopId === 'string' &&
    isCurrencyAmount(candidate.price) &&
    candidate.price >= MIN_SHOP_PRICE &&
    isNonNegativeNumber(candidate.distance) &&
    (candidate.distanceFactor === undefined ||
      (isFiniteNumber(candidate.distanceFactor) && candidate.distanceFactor > 0)) &&
    isNonNegativeNumber(candidate.desiredQuantity) &&
    isFiniteNumber(candidate.benefit) &&
    isPositiveInteger(candidate.rank) &&
    isNonNegativeInteger(candidate.stockAvailable) &&
    isNonNegativeInteger(candidate.capacityAvailable) &&
    isNonNegativeInteger(candidate.available) &&
    isNonNegativeInteger(candidate.demandBefore) &&
    isNonNegativeInteger(candidate.purchased) &&
    isNonNegativeInteger(candidate.demandAfter) &&
    (candidate.basicNeedPerPerson === undefined ||
      isNonNegativeNumber(candidate.basicNeedPerPerson)) &&
    (candidate.referenceBasketCost === undefined ||
      isNonNegativeNumber(candidate.referenceBasketCost)) &&
    (candidate.intermediateBasketCost === undefined ||
      isNonNegativeNumber(candidate.intermediateBasketCost)) &&
    (candidate.advancedBasketCost === undefined ||
      isNonNegativeNumber(candidate.advancedBasketCost)) &&
    (candidate.goodsBasketCost === undefined ||
      isNonNegativeNumber(candidate.goodsBasketCost)) &&
    (candidate.nobleBasketCost === undefined ||
      isNonNegativeNumber(candidate.nobleBasketCost)) &&
    (candidate.goodsIntermediateBasketCost === undefined ||
      isNonNegativeNumber(candidate.goodsIntermediateBasketCost)) &&
    (candidate.goodsAdvancedBasketCost === undefined ||
      isNonNegativeNumber(candidate.goodsAdvancedBasketCost)) &&
    (candidate.goodsNobleBasketCost === undefined ||
      isNonNegativeNumber(candidate.goodsNobleBasketCost)) &&
    (candidate.calculationBasketCost === undefined ||
      isNonNegativeNumber(candidate.calculationBasketCost)) &&
    (candidate.productAveragePrice === undefined ||
      isNonNegativeNumber(candidate.productAveragePrice)) &&
    (candidate.pf === undefined || isNonNegativeNumber(candidate.pf)) &&
    (candidate.q === undefined || isFiniteNumber(candidate.q)) &&
    (candidate.w === undefined || isFiniteNumber(candidate.w)) &&
    (candidate.errorBenefit === undefined || isFiniteNumber(candidate.errorBenefit)) &&
    (candidate.idealBenefit === undefined || isFiniteNumber(candidate.idealBenefit)) &&
    (candidate.associatedBenefit === undefined ||
      isNonNegativeNumber(candidate.associatedBenefit)) &&
    (candidate.resultShare === undefined ||
      isNonNegativeNumber(candidate.resultShare)) &&
    (candidate.allocatedResidents === undefined ||
      isNonNegativeInteger(candidate.allocatedResidents)) &&
    (candidate.expectedQuantity === undefined ||
      isNonNegativeNumber(candidate.expectedQuantity)) &&
    (candidate.valuesSaturated === undefined ||
      typeof candidate.valuesSaturated === 'boolean') &&
    typeof candidate.outcome === 'string' &&
    SHOP_TRANSACTION_OUTCOMES.has(candidate.outcome as ShopTransactionCandidate['outcome'])
  );
}

function isBasketProductBreakdown(value: unknown): value is BasketProductBreakdown {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.productId === 'string' &&
    isNonNegativeNumber(item.dailyNeedPerPerson) &&
    (item.averagePrice === null || isNonNegativeNumber(item.averagePrice)) &&
    (item.priceSource === 'weighted_sales' ||
      item.priceSource === 'current_shop_prices' ||
      item.priceSource === 'unavailable') &&
    isNonNegativeInteger(item.historicalUnitsSold) &&
    isNonNegativeNumber(item.historicalRevenue) &&
    isNonNegativeInteger(item.currentShopCount) &&
    (item.basketContribution === null || isNonNegativeNumber(item.basketContribution)) &&
    (item.basketType === undefined ||
      BASKET_TYPES.some((basketType) => basketType === item.basketType))
  );
}

export function isCommerceDiagnosticsUpdate(value: unknown): value is CommerceDiagnosticsUpdate {
  if (typeof value !== 'object' || value === null) return false;
  const update = value as Record<string, unknown>;
  return (
    update.type === 'commerce_diagnostics' &&
    typeof update.buildingId === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(update.day)) &&
    Array.isArray(update.transactions) &&
    update.transactions.every(isShopResidenceTransaction)
  );
}

export interface StoreSalesPlan {
  purchases: StorePurchase[];
  transactionsByShop: Map<string, ShopResidenceTransaction[]>;
  desiredConsumption: {
    residenceId: string;
    productId: string;
    quantity: number;
  }[];
}

export interface ShopDailyFinancials {
  employeeExpense: number;
  productExpense: number;
  unitsSold: number;
  salePrice: number;
  revenue: number;
  profitLoss: number;
}

export function getShopProfitLoss(
  unitsSold: number,
  salePrice: number,
  employeeExpense: number,
  productExpense: number,
): { revenue: number; profitLoss: number } {
  if (
    !Number.isInteger(unitsSold) ||
    unitsSold < 0 ||
    !isCurrencyAmount(salePrice) ||
    salePrice < MIN_SHOP_PRICE ||
    !isCurrencyAmount(employeeExpense) ||
    employeeExpense < 0 ||
    !isCurrencyAmount(productExpense) ||
    productExpense < 0
  ) {
    throw new RangeError('Os valores financeiros diários do comércio são inválidos.');
  }
  const revenue = roundCurrency(unitsSold * salePrice);
  return {
    revenue,
    profitLoss: roundCurrency(revenue - employeeExpense - productExpense),
  };
}

export function getShopDailyFinancials(
  wage: number,
  workers: number,
  unitsSold: number,
  salePrice: number,
): ShopDailyFinancials {
  if (
    !isCurrencyAmount(wage) ||
    wage < 0 ||
    !Number.isInteger(workers) ||
    workers < 0 ||
    !Number.isInteger(unitsSold) ||
    unitsSold < 0 ||
    !isCurrencyAmount(salePrice) ||
    salePrice < MIN_SHOP_PRICE
  ) {
    throw new RangeError('Os valores financeiros diários do comércio são inválidos.');
  }
  const employeeExpense = roundCurrency(wage * workers);
  // Reposição pelo armazém ligado é uma transferência interna sem cobrança.
  const productExpense = 0;
  const { revenue, profitLoss } = getShopProfitLoss(
    unitsSold,
    salePrice,
    employeeExpense,
    productExpense,
  );
  return {
    employeeExpense,
    productExpense,
    unitsSold,
    salePrice,
    revenue,
    profitLoss,
  };
}

export function parsePrice(value: unknown): number | null {
  if (typeof value !== 'object' || value === null) return null;
  const { price } = value as Record<string, unknown>;
  if (
    !isCurrencyAmount(price) ||
    price < MIN_SHOP_PRICE ||
    price > MAX_SHOP_PRICE
  ) {
    return null;
  }
  return roundCurrency(price);
}

export function getShopSalesCapacity(
  type: ResidenceType,
  dailyWorkPoints: number,
  workers = 0,
): number {
  if (!Number.isFinite(dailyWorkPoints) || dailyWorkPoints < 0) {
    throw new RangeError('Work Points diários inválidos para calcular a capacidade de vendas.');
  }
  const definition = getResidenceDefinition(type);
  if (definition?.salesPerWorkerPerDay !== undefined) {
    if (!Number.isInteger(workers) || workers < 0) {
      throw new RangeError('Quantidade de funcionários inválida para calcular a capacidade de vendas.');
    }
    return workers * definition.salesPerWorkerPerDay;
  }
  const workPointsPerUnit = definition?.salesWorkPointsPerUnit ?? (() => {
    switch (type) {
      case 'shop_rice':
      case 'shop_potato':
      case 'shop_corn':
      case 'shop_barley':
      case 'shop_wheat':
      case 'shop_butcher':
      case 'shop_fish':
      case 'shop_sugar':
      case 'shop_vegetables':
      case 'shop_salt':
      case 'shop_spices':
        return SHOP_SALES_WORK_POINTS_PER_UNIT;
      case 'shop_milk':
        return MILK_SALES_WORK_POINTS_PER_LITER;
      default:
        throw new RangeError('Tipo inválido para calcular a capacidade diária de vendas.');
    }
  })();
  return Math.floor(dailyWorkPoints / workPointsPerUnit);
}

export function getCityProductKey(cityId: string, productId: string): string {
  return `${cityId}\u0000${productId}`;
}

export function getCityProductAveragePrices(
  shops: Pick<SalesShop, 'cityId' | 'productId' | 'price'>[],
  history: CityProductSale[],
): Map<string, number> {
  const weightedSales = new Map<string, { revenue: number; units: number }>();
  for (const sale of history) {
    if (
      !Number.isInteger(sale.unitsSold) ||
      sale.unitsSold < 0 ||
      !isCurrencyAmount(sale.price) ||
      sale.price < MIN_SHOP_PRICE
    ) {
      throw new RangeError('O histórico mensal de preços contém uma venda inválida.');
    }
    if (sale.unitsSold === 0) continue;
    const key = getCityProductKey(sale.cityId, sale.productId);
    const totals = weightedSales.get(key) ?? { revenue: 0, units: 0 };
    totals.revenue += sale.unitsSold * sale.price;
    totals.units += sale.unitsSold;
    weightedSales.set(key, totals);
  }

  const currentPrices = new Map<string, { total: number; count: number }>();
  for (const shop of shops) {
    if (!isCurrencyAmount(shop.price) || shop.price < MIN_SHOP_PRICE) {
      throw new RangeError('Uma loja possui um preço inválido ao calcular a média da cidade.');
    }
    const key = getCityProductKey(shop.cityId, shop.productId);
    const totals = currentPrices.get(key) ?? { total: 0, count: 0 };
    totals.total += shop.price;
    totals.count += 1;
    currentPrices.set(key, totals);
  }

  const averagePrices = new Map<string, number>();
  for (const [key, totals] of weightedSales) {
    averagePrices.set(key, totals.revenue / totals.units);
  }
  for (const [key, totals] of currentPrices) {
    if (!averagePrices.has(key)) averagePrices.set(key, totals.total / totals.count);
  }
  return averagePrices;
}

export function getBasicBasketCost(
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
): number {
  return getBasicBasketBreakdown(cityId, demandByProduct, averagePrices, [], []).reduce(
    (total, item) => total + (item.basketContribution ?? 0),
    0,
  );
}

export function getIntermediateBasketCost(
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
): number {
  return getIntermediateBasketBreakdown(cityId, demandByProduct, averagePrices, [], []).reduce(
    (total, item) => total + (item.basketContribution ?? 0),
    0,
  );
}

function getBasketBreakdownForProducts(
  productIds: readonly string[],
  basketType: BasketType,
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  shops: Pick<SalesShop, 'cityId' | 'productId' | 'price'>[],
  history: CityProductSale[],
): BasketProductBreakdown[] {
  const breakdown = productIds.map((productId) => {
    const demand = demandByProduct.get(productId);
    if (demand === undefined) {
      throw new Error(`A demanda não está configurada para ${productId}.`);
    }
    const key = getCityProductKey(cityId, productId);
    const sales = history.filter((sale) => getCityProductKey(sale.cityId, sale.productId) === key);
    const historicalUnitsSold = sales.reduce((total, sale) => total + sale.unitsSold, 0);
    const historicalRevenue = sales.reduce(
      (total, sale) => total + sale.unitsSold * sale.price,
      0,
    );
    const currentProductShops = shops.filter(
      (shop) => getCityProductKey(shop.cityId, shop.productId) === key,
    );
    const averagePrice = averagePrices.get(key);
    const priceSource: BasketProductBreakdown['priceSource'] =
      historicalUnitsSold > 0
        ? 'weighted_sales'
        : currentProductShops.length > 0
          ? 'current_shop_prices'
          : 'unavailable';
    const availablePrice = averagePrice ?? null;

    return {
      productId,
      dailyNeedPerPerson: demand,
      averagePrice: availablePrice,
      priceSource,
      historicalUnitsSold,
      historicalRevenue,
      currentShopCount: currentProductShops.length,
      basketContribution: availablePrice === null ? null : demand * availablePrice,
      basketType,
    };
  });
  const offeredContributions = breakdown.filter(
    (item) => item.basketContribution !== null,
  );
  if (offeredContributions.length === 0) return breakdown;

  const estimatedContribution =
    offeredContributions.reduce(
      (total, item) => total + (item.basketContribution ?? 0),
      0,
    ) / offeredContributions.length;
  return breakdown.map((item) =>
    item.basketContribution === null
      ? { ...item, basketContribution: estimatedContribution }
      : item,
  );
}

export function getBasicBasketBreakdown(
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  shops: Pick<SalesShop, 'cityId' | 'productId' | 'price'>[],
  history: CityProductSale[],
): BasketProductBreakdown[] {
  return getBasketBreakdownForProducts(
    BASIC_BASKET_PRODUCT_IDS,
    'basic',
    cityId,
    demandByProduct,
    averagePrices,
    shops,
    history,
  );
}

export function getIntermediateBasketBreakdown(
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  shops: Pick<SalesShop, 'cityId' | 'productId' | 'price'>[],
  history: CityProductSale[],
): BasketProductBreakdown[] {
  return getBasketBreakdownForProducts(
    INTERMEDIATE_BASKET_PRODUCT_IDS,
    'intermediate',
    cityId,
    demandByProduct,
    averagePrices,
    shops,
    history,
  );
}

export function getAdvancedBasketBreakdown(
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  shops: Pick<SalesShop, 'cityId' | 'productId' | 'price'>[],
  history: CityProductSale[],
): BasketProductBreakdown[] {
  return getBasketBreakdownForProducts(
    ADVANCED_BASKET_PRODUCT_IDS,
    'advanced',
    cityId,
    demandByProduct,
    averagePrices,
    shops,
    history,
  );
}

export function getGoodsBasketBreakdown(
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  shops: Pick<SalesShop, 'cityId' | 'productId' | 'price'>[],
  history: CityProductSale[],
): BasketProductBreakdown[] {
  return getBasketBreakdownForProducts(
    GOODS_BASKET_PRODUCT_IDS,
    'goods',
    cityId,
    demandByProduct,
    averagePrices,
    shops,
    history,
  );
}

function getAdditionalBasketBreakdown(
  productIds: readonly string[],
  basketType: BasketType,
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  shops: Pick<SalesShop, 'cityId' | 'productId' | 'price'>[],
  history: CityProductSale[],
): BasketProductBreakdown[] {
  return getBasketBreakdownForProducts(
    productIds,
    basketType,
    cityId,
    demandByProduct,
    averagePrices,
    shops,
    history,
  );
}

export function getBasketBreakdown(
  cityId: string,
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  shops: Pick<SalesShop, 'cityId' | 'productId' | 'price'>[],
  history: CityProductSale[],
): BasketProductBreakdown[] {
  return [
    ...getBasicBasketBreakdown(cityId, demandByProduct, averagePrices, shops, history),
    ...getIntermediateBasketBreakdown(cityId, demandByProduct, averagePrices, shops, history),
    ...getAdvancedBasketBreakdown(cityId, demandByProduct, averagePrices, shops, history),
    ...getGoodsBasketBreakdown(cityId, demandByProduct, averagePrices, shops, history),
    ...getAdditionalBasketBreakdown(
      NOBLE_BASKET_PRODUCT_IDS,
      'noble',
      cityId,
      demandByProduct,
      averagePrices,
      shops,
      history,
    ),
    ...getAdditionalBasketBreakdown(
      INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS,
      'goodsIntermediate',
      cityId,
      demandByProduct,
      averagePrices,
      shops,
      history,
    ),
    ...getAdditionalBasketBreakdown(
      ADVANCED_GOODS_BASKET_PRODUCT_IDS,
      'goodsAdvanced',
      cityId,
      demandByProduct,
      averagePrices,
      shops,
      history,
    ),
    ...getAdditionalBasketBreakdown(
      NOBLE_GOODS_BASKET_PRODUCT_IDS,
      'goodsNoble',
      cityId,
      demandByProduct,
      averagePrices,
      shops,
      history,
    ),
  ];
}

export interface PurchaseBenefitCalculation {
  pf: number;
  distanceFactor: number;
  q: number;
  w: number;
  errorBenefit: number;
  idealBenefit: number;
  associatedBenefit: number;
  logAssociatedBenefit: number;
  valuesSaturated: boolean;
}

function boundedDiagnosticValue(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(-MAX_DIAGNOSTIC_VALUE, Math.min(MAX_DIAGNOSTIC_VALUE, value));
}

function boundedExponential(log: number): number {
  if (log >= Math.log(MAX_DIAGNOSTIC_VALUE)) return MAX_DIAGNOSTIC_VALUE;
  if (log <= Math.log(Number.MIN_VALUE)) return 0;
  return Math.exp(log);
}

function logMagnitude(value: number): number {
  if (value === 0) return Number.NEGATIVE_INFINITY;
  if (!Number.isFinite(value)) return Math.log(MAX_DIAGNOSTIC_VALUE);
  return Math.min(Math.log(MAX_DIAGNOSTIC_VALUE), Math.log(Math.abs(value)));
}

function boundedPower(value: number, exponent: number): number {
  if (value === 0) return 0;
  const magnitude = boundedExponential(exponent * logMagnitude(value));
  return Number.isInteger(exponent) && exponent % 2 === 1 ? Math.sign(value) * magnitude : magnitude;
}

function logAbsolutePositiveSum(logPositiveTerm: number, other: number): number {
  if (other === 0) return logPositiveTerm;
  const logOther = Math.log(Math.abs(other));
  if (other > 0) {
    const max = Math.max(logPositiveTerm, logOther);
    const min = Math.min(logPositiveTerm, logOther);
    return max + Math.log1p(Math.exp(min - max));
  }
  if (logPositiveTerm === logOther) return Number.NEGATIVE_INFINITY;
  const max = Math.max(logPositiveTerm, logOther);
  const min = Math.min(logPositiveTerm, logOther);
  return max + Math.log1p(-Math.exp(min - max));
}

export function getBasketCost(
  breakdown: readonly BasketProductBreakdown[],
  basketType: BasketType,
): number {
  return breakdown.reduce(
    (total, item) =>
      total + (item.basketType === basketType ? item.basketContribution ?? 0 : 0),
    0,
  );
}

function getExpectedStoreDemand(
  allocatedResidents: number,
  basicNeedPerPerson: number,
  logAssociatedBenefit: number,
): number {
  if (
    allocatedResidents === 0 ||
    basicNeedPerPerson === 0 ||
    logAssociatedBenefit === Number.NEGATIVE_INFINITY
  ) {
    return 0;
  }
  return boundedExponential(
    Math.log(allocatedResidents) +
      Math.log(basicNeedPerPerson) +
      logAssociatedBenefit,
  );
}

function getBenefitOfferShares(
  candidates: readonly { available: number; logAssociatedBenefit: number }[],
): number[] {
  const shares = candidates.map(() => 0);
  const infiniteCandidates = candidates
    .map((candidate, index) => ({ ...candidate, index }))
    .filter(
      (candidate) =>
        candidate.available > 0 &&
        candidate.logAssociatedBenefit === Number.POSITIVE_INFINITY,
    );
  if (infiniteCandidates.length > 0) {
    const totalAvailable = infiniteCandidates.reduce(
      (total, candidate) => total + candidate.available,
      0,
    );
    for (const candidate of infiniteCandidates) {
      shares[candidate.index] = candidate.available / totalAvailable;
    }
    return shares;
  }

  const weightedLogBenefits = candidates.map(({ logAssociatedBenefit, available }) =>
    available > 0 && logAssociatedBenefit !== Number.NEGATIVE_INFINITY
      ? logAssociatedBenefit + Math.log(available)
      : Number.NEGATIVE_INFINITY,
  );
  const maxLog = Math.max(...weightedLogBenefits);
  if (Number.isFinite(maxLog)) {
    const weights = weightedLogBenefits.map((logBenefit) =>
      logBenefit === Number.NEGATIVE_INFINITY ? 0 : Math.exp(logBenefit - maxLog),
    );
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    if (totalWeight > 0) {
      weights.forEach((weight, index) => {
        shares[index] = weight / totalWeight;
      });
    }
  }
  return shares;
}

export function getPurchaseBenefitCalculation(
  income: number,
  price: number,
  basicNeedPerPerson: number,
  referenceBasketCost: number,
  distance: number,
  options: BasketCostInputs & { basketType?: BasketType } = {},
): PurchaseBenefitCalculation {
  if (
    !Number.isFinite(income) ||
    income < 0 ||
    !Number.isFinite(price) ||
    price < MIN_SHOP_PRICE ||
    !Number.isFinite(basicNeedPerPerson) ||
    basicNeedPerPerson < 0 ||
    !Number.isFinite(referenceBasketCost) ||
    referenceBasketCost < 0 ||
    !Number.isFinite(distance) ||
    distance < 0
  ) {
    throw new RangeError('Os valores da cesta básica para calcular o benefício são inválidos.');
  }

  const pf = price * basicNeedPerPerson;
  const { radiusTiles, radicandNumerator } = GAME_RULES.consumption.distance;
  const distanceFactor = Math.sqrt(radicandNumerator / (radiusTiles + distance));
  const cumulativeBasketCosts = getCumulativeBasketCosts(referenceBasketCost, options);
  const basketCosts = {
    intermediate: options.intermediateBasketCost ?? 0,
    advanced: options.advancedBasketCost ?? 0,
  };
  if (options.basketType === 'goods') {
    const formula = GAME_RULES.consumption.goods;
    const combinedBasketCost = cumulativeBasketCosts.goods;
    if (income === 0 || combinedBasketCost === 0) {
      return {
        pf,
        distanceFactor,
        q: 0,
        w: 0,
        errorBenefit: 0,
        idealBenefit: 0,
        associatedBenefit: 0,
        logAssociatedBenefit: Number.NEGATIVE_INFINITY,
        valuesSaturated: false,
      };
    }

    const w = (1 - pf / combinedBasketCost) ** formula.wExponent;
    const rawQ = Math.expm1(w * Math.log(formula.discountBase)) * income;
    const q = boundedDiagnosticValue(rawQ);
    const idealBase =
      income / combinedBasketCost -
      1 / (formula.idealBasketIncomeOffsetDivisor * combinedBasketCost) +
      formula.idealConstantOffset;
    const idealBenefit = boundedPower(idealBase, formula.idealExponent);
    const errorBase =
      income <= combinedBasketCost / formula.incomeBasketThresholdDivisor
        ? 0
        : (income - pf - q) / combinedBasketCost;
    const errorBenefit = boundedDiagnosticValue(
      distanceFactor * boundedPower(errorBase, formula.errorExponent),
    );
    const logAssociatedBenefit =
      errorBase === 0 || idealBase === 0
        ? Number.NEGATIVE_INFINITY
        : formula.associatedBenefitExponent *
          (Math.log(distanceFactor) +
            formula.errorExponent * logMagnitude(errorBase) -
            formula.idealExponent * logMagnitude(idealBase));
    const associatedBenefit = boundedExponential(logAssociatedBenefit);
    const valuesSaturated =
      !Number.isFinite(rawQ) ||
      Math.abs(rawQ) >= MAX_DIAGNOSTIC_VALUE ||
      Math.abs(w) >= MAX_DIAGNOSTIC_VALUE ||
      Math.abs(errorBenefit) >= MAX_DIAGNOSTIC_VALUE ||
      Math.abs(idealBenefit) >= MAX_DIAGNOSTIC_VALUE ||
      associatedBenefit === MAX_DIAGNOSTIC_VALUE;
    return {
      pf,
      distanceFactor,
      q,
      w: boundedDiagnosticValue(w),
      errorBenefit,
      idealBenefit,
      associatedBenefit,
      logAssociatedBenefit,
      valuesSaturated,
    };
  }

  if (
    options.basketType === 'noble' ||
    options.basketType === 'goodsIntermediate' ||
    options.basketType === 'goodsAdvanced' ||
    options.basketType === 'goodsNoble'
  ) {
    const basketType = options.basketType;
    const formula = GAME_RULES.consumption[basketType];
    const combinedBasketCost = cumulativeBasketCosts[basketType];
    if (income === 0 || combinedBasketCost === 0) {
      return {
        pf,
        distanceFactor,
        q: 0,
        w: 0,
        errorBenefit: 0,
        idealBenefit: 0,
        associatedBenefit: 0,
        logAssociatedBenefit: Number.NEGATIVE_INFINITY,
        valuesSaturated: false,
      };
    }

    const w = (1 - pf / combinedBasketCost) ** formula.wExponent;
    const rawQ = Math.expm1(w * Math.log(formula.discountBase)) * income;
    const q = boundedDiagnosticValue(rawQ);
    const idealBase =
      basketType === 'noble'
        ? (income - GAME_RULES.consumption.noble.idealIncomeOffset) / combinedBasketCost
        : income / combinedBasketCost -
          1 /
            (GAME_RULES.consumption.goodsIntermediate.idealBasketIncomeOffsetDivisor *
              combinedBasketCost) +
          GAME_RULES.consumption[basketType].idealConstantOffset;
    const idealBenefit = boundedPower(idealBase, formula.idealExponent);
    const errorBase = (income - pf - q) / combinedBasketCost;
    const errorBenefit = boundedDiagnosticValue(
      distanceFactor * boundedPower(errorBase, formula.errorExponent),
    );
    const logAssociatedBenefit =
      errorBase === 0 || idealBase === 0
        ? Number.NEGATIVE_INFINITY
        : formula.associatedBenefitExponent *
          (Math.log(distanceFactor) +
            formula.errorExponent * logMagnitude(errorBase) -
            formula.idealExponent * logMagnitude(idealBase));
    const associatedBenefit = boundedExponential(logAssociatedBenefit);
    const valuesSaturated =
      !Number.isFinite(rawQ) ||
      Math.abs(rawQ) >= MAX_DIAGNOSTIC_VALUE ||
      Math.abs(w) >= MAX_DIAGNOSTIC_VALUE ||
      Math.abs(errorBenefit) >= MAX_DIAGNOSTIC_VALUE ||
      Math.abs(idealBenefit) >= MAX_DIAGNOSTIC_VALUE ||
      associatedBenefit === MAX_DIAGNOSTIC_VALUE;
    return {
      pf,
      distanceFactor,
      q,
      w: boundedDiagnosticValue(w),
      errorBenefit,
      idealBenefit,
      associatedBenefit,
      logAssociatedBenefit,
      valuesSaturated,
    };
  }

  if (options.basketType === 'intermediate' || options.basketType === 'advanced') {
    const isAdvanced = options.basketType === 'advanced';
    const formula = isAdvanced
      ? GAME_RULES.consumption.advanced
      : GAME_RULES.consumption.intermediate;
    const combinedBasketCost = cumulativeBasketCosts[options.basketType];
    if (income === 0 || combinedBasketCost === 0) {
      return {
        pf,
        distanceFactor,
        q: 0,
        w: 0,
        errorBenefit: 0,
        idealBenefit: 0,
        associatedBenefit: 0,
        logAssociatedBenefit: Number.NEGATIVE_INFINITY,
        valuesSaturated: false,
      };
    }

    const w = (1 - pf / combinedBasketCost) ** formula.wExponent;
    const rawQ = Math.expm1(w * Math.log(formula.discountBase)) * income;
    const q = boundedDiagnosticValue(rawQ);
    const idealBasketOffset = (isAdvanced ? 1 : -1) / formula.idealBasketDivisor;
    const idealBase =
      (income - formula.idealIncomeOffset) / combinedBasketCost + idealBasketOffset;
    const idealBenefit = boundedPower(idealBase, formula.idealExponent);
    const advancedThreshold =
      isAdvanced
        ? basketCosts.advanced / GAME_RULES.consumption.advanced.advancedBasketThresholdDivisor
        : 0;
    const threshold =
      referenceBasketCost / formula.basicBasketThresholdDivisor +
      basketCosts.intermediate / formula.intermediateBasketThresholdDivisor +
      advancedThreshold;
    const eligible =
      income > pf + formula.minimumIncomeAboveProductCost && income > threshold;
    const errorBase = eligible
      ? (income - pf - q) / combinedBasketCost
      : 0;
    const errorBenefit = boundedDiagnosticValue(
      distanceFactor * boundedPower(errorBase, formula.errorExponent),
    );
    const logAssociatedBenefit =
      errorBase === 0 || idealBase === 0
        ? Number.NEGATIVE_INFINITY
        : GAME_RULES.consumption.associatedBenefitExponent *
          (Math.log(distanceFactor) +
            formula.errorExponent * logMagnitude(errorBase) -
            formula.idealExponent * logMagnitude(idealBase));
    const associatedBenefit = boundedExponential(logAssociatedBenefit);
    const valuesSaturated =
      !Number.isFinite(rawQ) ||
      Math.abs(rawQ) >= MAX_DIAGNOSTIC_VALUE ||
      Math.abs(w) >= MAX_DIAGNOSTIC_VALUE ||
      Math.abs(errorBenefit) >= MAX_DIAGNOSTIC_VALUE ||
      Math.abs(idealBenefit) >= MAX_DIAGNOSTIC_VALUE ||
      associatedBenefit === MAX_DIAGNOSTIC_VALUE;
    return {
      pf,
      distanceFactor,
      q,
      w: boundedDiagnosticValue(w),
      errorBenefit,
      idealBenefit,
      associatedBenefit,
      logAssociatedBenefit,
      valuesSaturated,
    };
  }

  if (income === 0 || referenceBasketCost === 0) {
    return {
      pf,
      distanceFactor,
      q: 0,
      w: 0,
      errorBenefit: 0,
      idealBenefit: 0,
      associatedBenefit: 0,
      logAssociatedBenefit: Number.NEGATIVE_INFINITY,
      valuesSaturated: false,
    };
  }

  const formula = GAME_RULES.consumption.basic;
  const associatedExponent = GAME_RULES.consumption.associatedBenefitExponent;
  const w = (1 - pf / referenceBasketCost) ** formula.wExponent;
  const idealNumerator = income - formula.idealIncomeOffset;
  const idealBase = idealNumerator / referenceBasketCost;
  const logIdealBase =
    idealNumerator === 0
      ? Number.NEGATIVE_INFINITY
      : Math.log(Math.abs(idealNumerator)) - Math.log(referenceBasketCost);
  const directIdealBenefit = Math.abs(idealBase) ** formula.idealExponent;
  const idealBenefit =
    Number.isFinite(directIdealBenefit) && directIdealBenefit <= MAX_DIAGNOSTIC_VALUE
      ? directIdealBenefit
      : boundedExponential(formula.idealExponent * logIdealBase);
  const q = Math.expm1(w * Math.log(formula.discountBase)) * income;
  const qSaturated =
    !Number.isFinite(q) || Math.abs(q) >= MAX_DIAGNOSTIC_VALUE;
  const wSaturated = !Number.isFinite(w) || Math.abs(w) >= MAX_DIAGNOSTIC_VALUE;
  if (
    income < pf * formula.minimumIncomePriceMultiplier ||
    logIdealBase === Number.NEGATIVE_INFINITY ||
    idealBenefit === 0
  ) {
    return {
      pf,
      distanceFactor,
      q: boundedDiagnosticValue(q),
      w: boundedDiagnosticValue(w),
      errorBenefit: 0,
      idealBenefit,
      associatedBenefit: 0,
      logAssociatedBenefit: Number.NEGATIVE_INFINITY,
      valuesSaturated: qSaturated || wSaturated || idealBenefit === MAX_DIAGNOSTIC_VALUE,
    };
  }

  const preAdjustment = income - pf;
  const logRawErrorBase =
    preAdjustment === 0
      ? q === 0
        ? Number.NEGATIVE_INFINITY
        : Math.log(-q)
      : logAbsolutePositiveSum(Math.log(preAdjustment), -q);
  const logErrorBase =
    logRawErrorBase === Number.NEGATIVE_INFINITY
      ? Number.NEGATIVE_INFINITY
      : logRawErrorBase - Math.log(referenceBasketCost);
  const logDistanceFactor = Math.log(distanceFactor);
  const errorBenefit = boundedExponential(
    logDistanceFactor + formula.errorExponent * logErrorBase,
  );
  const logAssociatedBenefit =
    logErrorBase === Number.NEGATIVE_INFINITY
      ? Number.NEGATIVE_INFINITY
      : associatedExponent *
        (logDistanceFactor +
          formula.errorExponent * logErrorBase -
          formula.idealExponent * logIdealBase);
  const associatedBenefit =
    logAssociatedBenefit === Number.POSITIVE_INFINITY
      ? MAX_DIAGNOSTIC_VALUE
      : logAssociatedBenefit === Number.NEGATIVE_INFINITY
        ? 0
        : boundedExponential(logAssociatedBenefit);
  const valuesSaturated =
    qSaturated ||
    wSaturated ||
    errorBenefit === MAX_DIAGNOSTIC_VALUE ||
    idealBenefit === MAX_DIAGNOSTIC_VALUE ||
    associatedBenefit === MAX_DIAGNOSTIC_VALUE;

  return {
    pf,
    distanceFactor,
    q: boundedDiagnosticValue(q),
    w: boundedDiagnosticValue(w),
    errorBenefit,
    idealBenefit,
    associatedBenefit,
    logAssociatedBenefit,
    valuesSaturated,
  };
}

export function getDistanceBetweenBuildings(
  first: Pick<SalesShop, 'type' | 'x' | 'y'>,
  second: Pick<SalesResidence, 'type' | 'x' | 'y'>,
): number {
  const firstDefinition = getResidenceDefinition(first.type);
  const secondDefinition = getResidenceDefinition(second.type);
  if (!firstDefinition || !secondDefinition) {
    throw new RangeError('Tipo de construção inválido ao calcular a distância de compra.');
  }
  const dx =
    first.x +
    firstDefinition.width / 2 -
    (second.x + secondDefinition.width / 2);
  const dy =
    first.y +
    firstDefinition.height / 2 -
    (second.y + secondDefinition.height / 2);
  return Math.hypot(dx, dy);
}

export function applySameOwnerPurchaseBenefit(
  calculation: PurchaseBenefitCalculation,
  sameOwner: boolean,
): PurchaseBenefitCalculation {
  if (!sameOwner) return calculation;
  const logAssociatedBenefit = calculation.logAssociatedBenefit + Math.log(1.1);
  const associatedBenefit = boundedExponential(logAssociatedBenefit);
  return {
    ...calculation,
    associatedBenefit,
    logAssociatedBenefit,
    valuesSaturated:
      calculation.valuesSaturated || associatedBenefit === MAX_DIAGNOSTIC_VALUE,
  };
}

export function getProductBasketType(productId: string): BasketType {
  if ((NOBLE_GOODS_BASKET_PRODUCT_IDS as readonly string[]).includes(productId)) return 'goodsNoble';
  if ((ADVANCED_GOODS_BASKET_PRODUCT_IDS as readonly string[]).includes(productId)) return 'goodsAdvanced';
  if ((INTERMEDIATE_GOODS_BASKET_PRODUCT_IDS as readonly string[]).includes(productId)) return 'goodsIntermediate';
  if ((NOBLE_BASKET_PRODUCT_IDS as readonly string[]).includes(productId)) return 'noble';
  if ((GOODS_BASKET_PRODUCT_IDS as readonly string[]).includes(productId)) return 'goods';
  if ((ADVANCED_BASKET_PRODUCT_IDS as readonly string[]).includes(productId)) return 'advanced';
  if ((INTERMEDIATE_BASKET_PRODUCT_IDS as readonly string[]).includes(productId)) return 'intermediate';
  return 'basic';
}

export function calculateShopCompetition(
  anchorShopId: string,
  shops: readonly CompetitionShop[],
  residences: readonly CompetitionResidence[],
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  history: readonly CityProductSale[] = [],
): ShopCompetitionSummary {
  const anchorShop = shops.find((shop) => shop.id === anchorShopId);
  if (!anchorShop) throw new Error(`A loja ${anchorShopId} não está disponível para concorrência.`);
  const radius = GAME_RULES.consumption.distance.radiusTiles;
  const competingShops = shops
    .filter(
      (shop) =>
        shop.cityId === anchorShop.cityId &&
        shop.productId === anchorShop.productId &&
        getDistanceBetweenBuildings(anchorShop, shop) <= radius,
    )
    .sort((first, second) => {
      const firstIsAnchor = first.id === anchorShopId;
      const secondIsAnchor = second.id === anchorShopId;
      if (firstIsAnchor !== secondIsAnchor) return firstIsAnchor ? -1 : 1;
      return getDistanceBetweenBuildings(anchorShop, first) -
        getDistanceBetweenBuildings(anchorShop, second) ||
        first.id.localeCompare(second.id);
    });
  const rowsByShop = calculateShopCompetitionRows(
    new Set(competingShops.map((shop) => shop.id)),
    shops,
    residences,
    demandByProduct,
    averagePrices,
    history,
  );
  return {
    productId: anchorShop.productId,
    shops: competingShops.map((shop) => {
      const row = rowsByShop.get(shop.id);
      if (!row) throw new Error(`A loja ${shop.id} não tem agregação de concorrência.`);
      return row;
    }),
  };
}

function calculateShopCompetitionMetrics(
  targetShopIds: ReadonlySet<string>,
  shops: readonly SalesShop[],
  residences: readonly CompetitionResidence[],
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  history: readonly CityProductSale[] = [],
  basketShops: readonly Pick<SalesShop, 'cityId' | 'productId' | 'price'>[] = shops,
  includeBenefitVariances = false,
): Map<string, {
  offer: number;
  averageAssociatedBenefit: number;
  associatedBenefitVariance: number;
  associatedBenefitVarianceAroundCenter: number;
  potentialDemand: number;
}> {
  const targetShops = shops.filter((shop) => targetShopIds.has(shop.id));
  if (targetShops.length !== targetShopIds.size) {
    throw new Error('Uma ou mais lojas-alvo não estão disponíveis para concorrência.');
  }
  if (targetShops.length === 0) return new Map();

  const radius = GAME_RULES.consumption.distance.radiusTiles;
  const targetProductsByCity = new Map<string, Set<string>>();
  for (const shop of targetShops) {
    const products = targetProductsByCity.get(shop.cityId) ?? new Set<string>();
    products.add(shop.productId);
    targetProductsByCity.set(shop.cityId, products);
    if (!demandByProduct.has(shop.productId)) {
      throw new Error(`A demanda básica não está configurada para ${shop.productId}.`);
    }
  }

  const cellKey = (cityId: string, productId: string, x: number, y: number) =>
    `${cityId}\u0000${productId}\u0000${x}\u0000${y}`;
  const shopsByCell = new Map<string, SalesShop[]>();
  for (const shop of shops) {
    if (!targetProductsByCity.get(shop.cityId)?.has(shop.productId)) continue;
    const definition = getResidenceDefinition(shop.type);
    if (!definition) {
      throw new RangeError('Tipo de loja inválido ao calcular a concorrência.');
    }
    const cellX = Math.floor((shop.x + definition.width / 2) / radius);
    const cellY = Math.floor((shop.y + definition.height / 2) / radius);
    const key = cellKey(shop.cityId, shop.productId, cellX, cellY);
    const cellShops = shopsByCell.get(key) ?? [];
    cellShops.push(shop);
    shopsByCell.set(key, cellShops);
  }

  const summaries = new Map(
    targetShops.map((shop) => [
      shop.id,
      { weightedBenefit: 0, employed: 0, residenceBenefits: [] as number[], potentialDemand: 0 },
    ]),
  );
  const costsByCity = new Map<
    string,
    {
      referenceBasketCost: number;
      intermediateBasketCost: number;
      advancedBasketCost: number;
      goodsBasketCost: number;
      nobleBasketCost: number;
      goodsIntermediateBasketCost: number;
      goodsAdvancedBasketCost: number;
      goodsNobleBasketCost: number;
    }
  >();

  for (const residence of residences) {
    if (residence.consumers <= 0 && !includeBenefitVariances) continue;
    const products = targetProductsByCity.get(residence.cityId);
    if (!products) continue;
    const residenceDefinition = getResidenceDefinition(residence.type);
    if (!residenceDefinition) {
      throw new RangeError('Tipo de residência inválido ao calcular a concorrência.');
    }
    const cellX = Math.floor((residence.x + residenceDefinition.width / 2) / radius);
    const cellY = Math.floor((residence.y + residenceDefinition.height / 2) / radius);

    for (const productId of products) {
      const basicNeedPerPerson = demandByProduct.get(productId);
      if (basicNeedPerPerson === undefined) {
        throw new Error(`A demanda básica não está configurada para ${productId}.`);
      }
      const candidates: {
        shop: SalesShop;
        available: number;
        calculation: PurchaseBenefitCalculation;
      }[] = [];
      for (let x = cellX - 1; x <= cellX + 1; x += 1) {
        for (let y = cellY - 1; y <= cellY + 1; y += 1) {
          const cellShops = shopsByCell.get(cellKey(residence.cityId, productId, x, y));
          if (!cellShops) continue;
          for (const shop of cellShops) {
            const distance = getDistanceBetweenBuildings(shop, residence);
            if (distance > radius) continue;
            let costs = costsByCity.get(residence.cityId);
            if (!costs) {
              const breakdown = getBasketBreakdown(
                residence.cityId,
                demandByProduct,
                averagePrices,
                [...basketShops],
                [...history],
              );
              costs = {
                referenceBasketCost: getBasketCost(breakdown, 'basic'),
                intermediateBasketCost: getBasketCost(breakdown, 'intermediate'),
                advancedBasketCost: getBasketCost(breakdown, 'advanced'),
                goodsBasketCost: getBasketCost(breakdown, 'goods'),
                nobleBasketCost: getBasketCost(breakdown, 'noble'),
                goodsIntermediateBasketCost: getBasketCost(breakdown, 'goodsIntermediate'),
                goodsAdvancedBasketCost: getBasketCost(breakdown, 'goodsAdvanced'),
                goodsNobleBasketCost: getBasketCost(breakdown, 'goodsNoble'),
              };
              costsByCity.set(residence.cityId, costs);
            }
            const calculation = applySameOwnerPurchaseBenefit(
              getPurchaseBenefitCalculation(
                residence.averageIncome,
                shop.price,
                basicNeedPerPerson,
                costs.referenceBasketCost,
                distance,
                {
                  intermediateBasketCost: costs.intermediateBasketCost,
                  advancedBasketCost: costs.advancedBasketCost,
                  goodsBasketCost: costs.goodsBasketCost,
                  nobleBasketCost: costs.nobleBasketCost,
                  goodsIntermediateBasketCost: costs.goodsIntermediateBasketCost,
                  goodsAdvancedBasketCost: costs.goodsAdvancedBasketCost,
                  goodsNobleBasketCost: costs.goodsNobleBasketCost,
                  basketType: getProductBasketType(productId),
                },
              ),
              residence.ownerId !== undefined && residence.ownerId === shop.ownerId,
            );
            candidates.push({
              shop,
              available: Math.min(shop.stock, shop.capacity),
              calculation,
            });
          }
        }
      }

      if (candidates.length === 0) continue;
      for (const candidate of candidates) {
        const summary = summaries.get(candidate.shop.id);
        if (!summary) continue;
        if (includeBenefitVariances) {
          summary.residenceBenefits.push(candidate.calculation.associatedBenefit);
        }
        summary.weightedBenefit +=
          candidate.calculation.associatedBenefit * residence.consumers;
        summary.employed += residence.consumers;
      }
      if (residence.consumers <= 0) continue;

      const shares = getBenefitOfferShares(
        candidates.map(({ available, calculation }) => ({
          available,
          logAssociatedBenefit: calculation.logAssociatedBenefit,
        })),
      );
      candidates.forEach((candidate, index) => {
        const summary = summaries.get(candidate.shop.id);
        if (!summary) return;
        const benefit = candidate.calculation.associatedBenefit;
        summary.potentialDemand +=
          residence.consumers *
          (shares[index] ?? 0) *
          basicNeedPerPerson *
          benefit;
      });
    }
  }

  return new Map(
    targetShops.map((shop) => {
      const summary = summaries.get(shop.id);
      if (!summary) throw new Error(`A loja ${shop.id} não tem agregação de concorrência.`);
      const averageAssociatedBenefit =
        summary.employed > 0 ? summary.weightedBenefit / summary.employed : 0;
      return [
        shop.id,
        {
          offer: Math.min(shop.stock, shop.capacity),
          averageAssociatedBenefit,
          associatedBenefitVariance: summary.residenceBenefits.reduce(
            (total, benefit) => total + (benefit - averageAssociatedBenefit) ** 2,
            0,
          ),
          associatedBenefitVarianceAroundCenter: summary.residenceBenefits.reduce(
            (total, benefit) => total + (benefit - 1) ** 2,
            0,
          ),
          potentialDemand: summary.potentialDemand,
        },
      ];
    }),
  );
}

export function calculateShopCompetitionRows(
  targetShopIds: ReadonlySet<string>,
  shops: readonly CompetitionShop[],
  residences: readonly CompetitionResidence[],
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  history: readonly CityProductSale[] = [],
  basketShops: readonly Pick<SalesShop, 'cityId' | 'productId' | 'price'>[] = shops,
): Map<string, ShopCompetitionRow> {
  const metrics = calculateShopCompetitionMetrics(
    targetShopIds,
    shops,
    residences,
    demandByProduct,
    averagePrices,
    history,
    basketShops,
    true,
  );
  const targetShops = shops.filter((shop) => targetShopIds.has(shop.id));
  return new Map(
    targetShops.map((shop) => {
      const summary = metrics.get(shop.id);
      if (!summary) throw new Error(`A loja ${shop.id} não tem agregação de concorrência.`);
      return [
        shop.id,
        {
          id: shop.id,
          type: shop.type,
          buildingNumber: shop.buildingNumber,
          ownerName: shop.ownerName,
          price: shop.price,
          stockAvailable: shop.stock,
          capacityAvailable: shop.capacity,
          ...summary,
        },
      ];
    }),
  );
}

export function estimateShopDynamicPrice(
  targetShopId: string,
  unitCost: number,
  shops: readonly SalesShop[],
  residences: readonly CompetitionResidence[],
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  history: readonly CityProductSale[] = [],
): number {
  const targetShop = shops.find((shop) => shop.id === targetShopId);
  if (!targetShop) {
    throw new Error(`A loja ${targetShopId} não está disponível para precificação dinâmica.`);
  }

  return getDynamicShopPrice(targetShop.price, unitCost, (price) => {
    const scenarioShops = shops.map((shop) =>
      shop.id === targetShopId ? { ...shop, price } : shop,
    );
    const metrics = calculateShopCompetitionMetrics(
      new Set([targetShopId]),
      scenarioShops,
      residences,
      demandByProduct,
      averagePrices,
      history,
      scenarioShops,
    );
    const summary = metrics.get(targetShopId);
    if (!summary) {
      throw new Error(`Não foi possível estimar a demanda potencial da loja ${targetShopId}.`);
    }
    return Math.min(summary.offer, summary.potentialDemand);
  });
}

export function estimateShopAvailabilityPrice(
  targetShopId: string,
  shops: readonly SalesShop[],
  residences: readonly CompetitionResidence[],
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  history: readonly CityProductSale[] = [],
): number {
  const targetShop = shops.find((shop) => shop.id === targetShopId);
  if (!targetShop) {
    throw new Error(`A loja ${targetShopId} não está disponível para maximizar a disponibilidade.`);
  }

  return getAvailabilityOptimizedShopPrice(targetShop.price, (price) => {
    const scenarioShops = shops.map((shop) =>
      shop.id === targetShopId ? { ...shop, price } : shop,
    );
    const metrics = calculateShopCompetitionMetrics(
      new Set([targetShopId]),
      scenarioShops,
      residences,
      demandByProduct,
      averagePrices,
      history,
      scenarioShops,
      true,
    );
    const summary = metrics.get(targetShopId);
    if (!summary) {
      throw new Error(`Não foi possível estimar a variância para a loja ${targetShopId}.`);
    }
    return summary.associatedBenefitVarianceAroundCenter;
  });
}

/**
 * Distribui moradores entre lojas por produto, proporcionalmente ao benefício
 * associado, e limita as compras pelo estoque e capacidade diários.
 */
export function planShopSales(
  residences: SalesResidence[],
  shops: SalesShop[],
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  random: () => number = Math.random,
  history: CityProductSale[] = [],
): StorePurchase[] {
  return planShopSalesDetailed(
    residences,
    shops,
    demandByProduct,
    averagePrices,
    random,
    history,
  ).purchases;
}

export function planShopSalesDetailed(
  residences: SalesResidence[],
  shops: SalesShop[],
  demandByProduct: ReadonlyMap<string, number>,
  averagePrices: ReadonlyMap<string, number>,
  random: () => number = Math.random,
  history: CityProductSale[] = [],
  options: {
    competingShopType?: ResidenceType;
    maximumConsumptionPerPersonByCity?: ReadonlyMap<string, ReadonlyMap<string, number>>;
  } = {},
): StoreSalesPlan {
  const remainingStock = new Map(shops.map((shop) => [shop.id, shop.stock]));
  const remainingCapacity = new Map(shops.map((shop) => [shop.id, shop.capacity]));
  const purchases: StorePurchase[] = [];
  const desiredConsumption: StoreSalesPlan['desiredConsumption'] = [];
  const transactionsByShop = new Map<string, ShopResidenceTransaction[]>(
    shops.map((shop) => [shop.id, []]),
  );
  const sortedResidences = [...residences].sort(
    (a, b) => b.wellbeing - a.wellbeing || a.id.localeCompare(b.id),
  );
  const basketBreakdownByCity = new Map<string, BasketProductBreakdown[]>();
  for (const residence of sortedResidences) {
    if (!basketBreakdownByCity.has(residence.cityId)) {
      basketBreakdownByCity.set(
        residence.cityId,
        getBasketBreakdown(
          residence.cityId,
          demandByProduct,
          averagePrices,
          shops,
          history,
        ),
      );
    }
  }
  for (const productId of CONSUMPTION_PRODUCT_IDS) {
    const basicNeedPerPerson = demandByProduct.get(productId);
    if (basicNeedPerPerson === undefined) {
      throw new Error(`A demanda básica não está configurada para ${productId}.`);
    }
    const productShops = shops.filter(
      (shop) =>
        shop.productId === productId &&
        (options.competingShopType === undefined ||
          shop.type === options.competingShopType),
    );
    for (const residence of sortedResidences) {
      if (residence.consumers <= 0) continue;
      const nearby = productShops.filter(
        (shop) =>
          shop.cityId === residence.cityId &&
          getDistanceBetweenBuildings(shop, residence) <=
          GAME_RULES.consumption.distance.radiusTiles,
      );
      if (nearby.length === 0) continue;

      const basketBreakdown = basketBreakdownByCity.get(residence.cityId);
      if (!basketBreakdown) {
        throw new Error(`Não foi possível calcular a cesta da cidade ${residence.cityId}.`);
      }
      const referenceBasketCost = getBasketCost(basketBreakdown, 'basic');
      const intermediateBasketCost = getBasketCost(basketBreakdown, 'intermediate');
      const advancedBasketCost = getBasketCost(basketBreakdown, 'advanced');
      const goodsBasketCost = getBasketCost(basketBreakdown, 'goods');
      const nobleBasketCost = getBasketCost(basketBreakdown, 'noble');
      const goodsIntermediateBasketCost = getBasketCost(basketBreakdown, 'goodsIntermediate');
      const goodsAdvancedBasketCost = getBasketCost(basketBreakdown, 'goodsAdvanced');
      const goodsNobleBasketCost = getBasketCost(basketBreakdown, 'goodsNoble');
      const basketType = getProductBasketType(productId);
      const calculationBasketCost = getCumulativeBasketCosts(referenceBasketCost, {
        intermediateBasketCost,
        advancedBasketCost,
        goodsBasketCost,
        nobleBasketCost,
        goodsIntermediateBasketCost,
        goodsAdvancedBasketCost,
        goodsNobleBasketCost,
      })[basketType];
      const productAveragePrice =
        averagePrices.get(getCityProductKey(residence.cityId, productId)) ?? 0;
      const configuredMaximum = options.maximumConsumptionPerPersonByCity
        ?.get(residence.cityId)
        ?.get(productId);
      if (
        configuredMaximum !== undefined &&
        (!Number.isFinite(configuredMaximum) || configuredMaximum < basicNeedPerPerson)
      ) {
        throw new RangeError(
          `O limite de consumo de ${productId} não pode ficar abaixo da demanda básica.`,
        );
      }
      const maximumConsumptionPerPerson = configuredMaximum ?? Number.POSITIVE_INFINITY;
      const candidates = nearby.map((shop) => {
        const distance = getDistanceBetweenBuildings(shop, residence);
        const calculation = applySameOwnerPurchaseBenefit(
          getPurchaseBenefitCalculation(
            residence.averageIncome,
            shop.price,
            basicNeedPerPerson,
            referenceBasketCost,
            distance,
            {
              basketType,
              intermediateBasketCost,
              advancedBasketCost,
              goodsBasketCost,
              nobleBasketCost,
              goodsIntermediateBasketCost,
              goodsAdvancedBasketCost,
              goodsNobleBasketCost,
            },
          ),
          residence.ownerId !== undefined && residence.ownerId === shop.ownerId,
        );
        const available = Math.min(
          remainingStock.get(shop.id) ?? 0,
          remainingCapacity.get(shop.id) ?? 0,
        );
        return { shop, distance, calculation, available, resultShare: 0, allocatedResidents: 0 };
      });

      const shares = getBenefitOfferShares(
        candidates.map(({ calculation, available }) => ({
          available,
          logAssociatedBenefit: calculation.logAssociatedBenefit,
        })),
      );
      candidates.forEach((candidate, index) => {
        candidate.resultShare = shares[index] ?? 0;
      });

      const eligible = candidates.filter((candidate) => candidate.resultShare > 0);
      const effectiveNeedPerPerson =
        Math.min(
          maximumConsumptionPerPerson,
          basicNeedPerPerson *
            candidates.reduce(
              (total, candidate) =>
                total + candidate.resultShare * candidate.calculation.associatedBenefit,
              0,
            ),
        );
      desiredConsumption.push({
        residenceId: residence.id,
        productId,
        quantity: Math.min(
          MAX_DIAGNOSTIC_VALUE,
          residence.consumers * effectiveNeedPerPerson,
        ),
      });
      if (eligible.length > 0) {
        let allocated = 0;
        const fractions = eligible
          .map((candidate) => {
            const exact = residence.consumers * candidate.resultShare;
            candidate.allocatedResidents = Math.floor(exact);
            allocated += candidate.allocatedResidents;
            return { candidate, fraction: exact - candidate.allocatedResidents };
          })
          .sort(
            (a, b) =>
              b.fraction - a.fraction ||
              a.candidate.shop.id.localeCompare(b.candidate.shop.id),
          );
        for (let index = 0; index < residence.consumers - allocated; index += 1) {
          fractions[index % fractions.length].candidate.allocatedResidents += 1;
        }
      }

      const ranked = [...candidates].sort(
        (a, b) =>
          b.resultShare - a.resultShare ||
          a.shop.id.localeCompare(b.shop.id),
      );
      let totalDesired = 0;
      let remainingExpectedConsumption = residence.consumers * maximumConsumptionPerPerson;
      const residenceTransactions: {
        shopId: string;
        transaction: ShopResidenceTransaction;
      }[] = [];
      for (const [index, candidate] of ranked.entries()) {
        const expectedQuantity = Math.min(
          remainingExpectedConsumption,
          MAX_DIAGNOSTIC_VALUE,
          getExpectedStoreDemand(
            candidate.allocatedResidents,
            basicNeedPerPerson,
            candidate.calculation.logAssociatedBenefit,
          ),
        );
        remainingExpectedConsumption = Math.max(
          0,
          remainingExpectedConsumption - expectedQuantity,
        );
        const whole = Math.floor(expectedQuantity);
        const fractional = expectedQuantity - whole;
        const randomValue = fractional > 0 ? random() : 1;
        if (!Number.isFinite(randomValue) || randomValue < 0 || randomValue > 1) {
          throw new RangeError('A fonte de arredondamento da demanda retornou um valor inválido.');
        }
        const desiredQuantity = whole + (randomValue < fractional ? 1 : 0);
        totalDesired += desiredQuantity;
        const stockAvailable = remainingStock.get(candidate.shop.id) ?? 0;
        const capacityAvailable = remainingCapacity.get(candidate.shop.id) ?? 0;
        const available = Math.min(stockAvailable, capacityAvailable);
        const purchased = Math.min(desiredQuantity, available);
        const demandAfter = desiredQuantity - purchased;
        if (purchased > 0) {
          remainingStock.set(candidate.shop.id, stockAvailable - purchased);
          remainingCapacity.set(candidate.shop.id, capacityAvailable - purchased);
          purchases.push({
            shopId: candidate.shop.id,
            residenceId: residence.id,
            productId,
            quantity: purchased,
          });
        }
        const outcome =
          purchased > 0
            ? 'purchased'
            : candidate.calculation.associatedBenefit === 0
              ? 'negative_benefit'
              : desiredQuantity === 0
                ? 'demand_fulfilled'
                : stockAvailable <= 0 && capacityAvailable <= 0
                  ? 'no_stock_or_capacity'
                  : stockAvailable <= 0
                    ? 'no_stock'
                    : 'no_capacity';
        const boundedAssociated = candidate.calculation.associatedBenefit;
        const transaction: ShopResidenceTransaction = {
          residenceId: residence.id,
          occupants: candidate.allocatedResidents,
          averageIncome: residence.averageIncome,
          areaAveragePrice: productAveragePrice,
          expectedDemand: residence.consumers * basicNeedPerPerson,
          desiredQuantity: totalDesired,
          productId,
          basketType,
          basicNeedPerPerson,
          referenceBasketCost,
          intermediateBasketCost,
          advancedBasketCost,
          goodsBasketCost,
          nobleBasketCost,
          goodsIntermediateBasketCost,
          goodsAdvancedBasketCost,
          goodsNobleBasketCost,
          calculationBasketCost,
          basketBreakdown,
          productAveragePrice,
          candidate: {
            shopId: candidate.shop.id,
            price: candidate.shop.price,
            distance: candidate.distance,
            distanceFactor: candidate.calculation.distanceFactor,
            desiredQuantity: expectedQuantity,
            benefit: boundedAssociated,
            rank: index + 1,
            stockAvailable,
            capacityAvailable,
            available,
            demandBefore: desiredQuantity,
            purchased,
            demandAfter,
            basicNeedPerPerson,
            referenceBasketCost,
            intermediateBasketCost,
            advancedBasketCost,
            goodsBasketCost,
            nobleBasketCost,
            goodsIntermediateBasketCost,
            goodsAdvancedBasketCost,
            goodsNobleBasketCost,
            calculationBasketCost,
            productAveragePrice,
            pf: candidate.calculation.pf,
            q: candidate.calculation.q,
            w: candidate.calculation.w,
            errorBenefit: candidate.calculation.errorBenefit,
            idealBenefit: candidate.calculation.idealBenefit,
            associatedBenefit: boundedAssociated,
            resultShare: candidate.resultShare,
            allocatedResidents: candidate.allocatedResidents,
            expectedQuantity,
            valuesSaturated: candidate.calculation.valuesSaturated,
            outcome,
          },
        };
        residenceTransactions.push({ shopId: candidate.shop.id, transaction });
      }
      for (const { shopId, transaction } of residenceTransactions) {
        const shopTransactions = transactionsByShop.get(shopId);
        if (!shopTransactions) {
          throw new Error(`Não foi possível associar o diagnóstico à loja ${shopId}.`);
        }
        shopTransactions.push({ ...transaction, desiredQuantity: totalDesired });
      }
    }
  }
  return { purchases, transactionsByShop, desiredConsumption };
}
