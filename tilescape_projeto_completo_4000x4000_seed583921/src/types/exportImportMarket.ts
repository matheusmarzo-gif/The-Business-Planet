import { roundCurrency } from './currency.js';
import { getTransportDemand, getBuildingDistance, LINK_RADIUS } from './logistics.js';
import { PRODUCTS } from './product.js';
import type { ResidenceType } from './residence.js';

export const MAX_IMPORT_EXPORT_TARIFF_PERCENT = 30;
export const DEFAULT_IMPORT_EXPORT_TARIFF_PERCENT = 10;
export const MAX_OPEN_MARKET_BUY_OFFERS_PER_CENTER = 4;
export const MAX_AUTOMATIC_MARKET_ORDER_DAYS = 120;

export function getAutomaticMarketOrderWorkPointsShare(
  availableWorkPoints: number,
  orderCount: number,
): number {
  if (
    !Number.isFinite(availableWorkPoints) ||
    availableWorkPoints < 0 ||
    !Number.isSafeInteger(orderCount) ||
    orderCount <= 0
  ) {
    throw new RangeError('O orçamento e a quantidade de ordens automáticas são inválidos.');
  }
  return availableWorkPoints / orderCount;
}

export interface ProductImportExportTariff {
  exportPercent: number;
  importPercent: number;
}

export type ImportExportTariffs = Record<string, ProductImportExportTariff>;

export interface MarketStorageStock {
  buildingId: string;
  type: ResidenceType;
  x: number;
  y: number;
  availableQuantity: number;
}

export interface MarketStockReservation {
  buildingId: string;
  quantity: number;
}

export interface MarketTradeAmounts {
  subtotal: number;
  exportTariff: number;
  importTariff: number;
  buyerTotal: number;
  sellerNet: number;
}

export interface MarketPurchaseQuote extends MarketTradeAmounts {
  quantity: number;
  buyerCashCost: number;
  exportTariffPercent: number;
  importTariffPercent: number;
  sellerTransportWorkPoints: number;
  buyerTransportWorkPoints: number;
  sellerWorkPointsAvailable: number;
  buyerWorkPointsAvailable: number;
  sellerWorkPointsDailyGenerated: number;
  buyerWorkPointsDailyGenerated: number;
  destinationName: string;
}

export function getAutomaticMarketOrderEstimatedDays(
  quote: Pick<
    MarketPurchaseQuote,
    | 'sellerTransportWorkPoints'
    | 'buyerTransportWorkPoints'
    | 'sellerWorkPointsAvailable'
    | 'buyerWorkPointsAvailable'
    | 'sellerWorkPointsDailyGenerated'
    | 'buyerWorkPointsDailyGenerated'
  >,
): number {
  const daysForCenter = (
    required: number,
    availableToday: number,
    generatedDaily: number,
  ) => {
    const remaining = Math.max(0, required - availableToday);
    if (remaining === 0) return 0;
    if (generatedDaily <= 0) return MAX_AUTOMATIC_MARKET_ORDER_DAYS;
    return Math.ceil(remaining / generatedDaily);
  };
  return Math.min(
    MAX_AUTOMATIC_MARKET_ORDER_DAYS,
    Math.max(
      daysForCenter(
        quote.sellerTransportWorkPoints,
        quote.sellerWorkPointsAvailable,
        quote.sellerWorkPointsDailyGenerated,
      ),
      daysForCenter(
        quote.buyerTransportWorkPoints,
        quote.buyerWorkPointsAvailable,
        quote.buyerWorkPointsDailyGenerated,
      ),
    ),
  );
}

export function canMarketOfferBePurchased(
  isSellerAlsoBuyer: boolean,
  sellerCityId: string,
  buyerCityId: string,
): boolean {
  return !isSellerAlsoBuyer || sellerCityId !== buyerCityId;
}

export function getReservedMarketSpoilage(
  stockQuantity: number,
  reservedQuantity: number,
  spoiledQuantity: number,
): number {
  const unreservedQuantity = Math.max(0, stockQuantity - reservedQuantity);
  return Math.min(reservedQuantity, Math.max(0, spoiledQuantity - unreservedQuantity));
}

export function parseImportExportTariffs(value: unknown): ImportExportTariffs | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const knownProducts = new Set(PRODUCTS.map((product) => product.id));
  if (Object.keys(record).some((productId) => !knownProducts.has(productId))) return null;
  const tariffs: ImportExportTariffs = {};
  for (const product of PRODUCTS) {
    const entry = record[product.id] ?? {};
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return null;
    const rates = entry as Record<string, unknown>;
    if (Object.keys(rates).some((key) => key !== 'exportPercent' && key !== 'importPercent')) {
      return null;
    }
    const exportPercent = rates.exportPercent ?? DEFAULT_IMPORT_EXPORT_TARIFF_PERCENT;
    const importPercent = rates.importPercent ?? DEFAULT_IMPORT_EXPORT_TARIFF_PERCENT;
    if (
      typeof exportPercent !== 'number' ||
      !Number.isInteger(exportPercent) ||
      exportPercent < 0 ||
      exportPercent > MAX_IMPORT_EXPORT_TARIFF_PERCENT ||
      typeof importPercent !== 'number' ||
      !Number.isInteger(importPercent) ||
      importPercent < 0 ||
      importPercent > MAX_IMPORT_EXPORT_TARIFF_PERCENT
    ) {
      return null;
    }
    tariffs[product.id] = { exportPercent, importPercent };
  }
  return tariffs;
}

export function planMarketStockReservation(
  stocks: readonly MarketStorageStock[],
  quantity: number,
  center: { type: ResidenceType; x: number; y: number },
): MarketStockReservation[] | null {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) return null;
  const ordered = [...stocks]
    .filter(
      (stock) =>
        Number.isSafeInteger(stock.availableQuantity) && stock.availableQuantity > 0,
    )
    .sort((first, second) => {
      const firstDistance = getBuildingDistance(first, center);
      const secondDistance = getBuildingDistance(second, center);
      return firstDistance - secondDistance || first.buildingId.localeCompare(second.buildingId);
    });
  let remaining = quantity;
  const reservations: MarketStockReservation[] = [];
  for (const stock of ordered) {
    const reserved = Math.min(stock.availableQuantity, remaining);
    if (reserved > 0) reservations.push({ buildingId: stock.buildingId, quantity: reserved });
    remaining -= reserved;
    if (remaining === 0) return reservations;
  }
  return null;
}

export function getMarketTransportWorkPoints(
  productId: string,
  quantity: number,
  distance: number,
): number {
  if (!Number.isFinite(distance) || distance < 0) {
    throw new RangeError('A distância de transporte precisa ser não negativa.');
  }
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError('A quantidade transportada precisa ser um inteiro não negativo.');
  }
  if (quantity === 0 || distance === 0) return 0;
  return getTransportDemand(productId, quantity) * Math.ceil(distance / LINK_RADIUS);
}

export function getMarketOfferTransportWorkPoints(
  productId: string,
  quantity: number,
  stocks: readonly MarketStorageStock[],
  center: Pick<MarketStorageStock, 'type' | 'x' | 'y'>,
): number | null {
  const reservations = planMarketStockReservation(stocks, quantity, center);
  if (!reservations) return null;

  const stocksById = new Map(stocks.map((stock) => [stock.buildingId, stock]));
  return reservations.reduce((total, reservation) => {
    const stock = stocksById.get(reservation.buildingId);
    if (!stock) {
      throw new Error(`O depósito ${reservation.buildingId} não existe na estimativa de transporte.`);
    }
    return total + getMarketTransportWorkPoints(
      productId,
      reservation.quantity,
      getBuildingDistance(stock, center),
    );
  }, 0);
}

export function getMarketTradeAmounts(input: {
  quantity: number;
  unitPrice: number;
  exportTariffPercent: number;
  importTariffPercent: number;
  isCrossCity: boolean;
}): MarketTradeAmounts {
  const { quantity, unitPrice, exportTariffPercent, importTariffPercent, isCrossCity } = input;
  if (
    !Number.isSafeInteger(quantity) ||
    quantity <= 0 ||
    !Number.isFinite(unitPrice) ||
    unitPrice <= 0 ||
    !Number.isInteger(exportTariffPercent) ||
    exportTariffPercent < 0 ||
    exportTariffPercent > MAX_IMPORT_EXPORT_TARIFF_PERCENT ||
    !Number.isInteger(importTariffPercent) ||
    importTariffPercent < 0 ||
    importTariffPercent > MAX_IMPORT_EXPORT_TARIFF_PERCENT
  ) {
    throw new RangeError('Os valores da compra ou das tarifas são inválidos.');
  }
  const subtotal = roundCurrency(quantity * unitPrice);
  const exportTariff = isCrossCity
    ? roundCurrency(subtotal * exportTariffPercent / 100)
    : 0;
  const importTariff = isCrossCity
    ? roundCurrency(subtotal * importTariffPercent / 100)
    : 0;
  return {
    subtotal,
    exportTariff,
    importTariff,
    buyerTotal: roundCurrency(subtotal + importTariff),
    sellerNet: roundCurrency(subtotal - exportTariff),
  };
}

export interface MarketOfferBuyerPrice {
  unitPrice: number;
  quantity: number;
  importTariffPercent: number;
  isCrossCity: boolean;
}

function getMarketOfferBuyerTotal(offer: MarketOfferBuyerPrice): number {
  return getMarketTradeAmounts({
    quantity: offer.quantity,
    unitPrice: offer.unitPrice,
    exportTariffPercent: 0,
    importTariffPercent: offer.importTariffPercent,
    isCrossCity: offer.isCrossCity,
  }).buyerTotal;
}

export function getMarketOfferUnitPriceIncludingImportTax(
  offer: MarketOfferBuyerPrice,
): number {
  return getMarketOfferBuyerTotal(offer) / offer.quantity;
}

export function getQuantityWeightedMarketOfferAverage(
  offers: readonly MarketOfferBuyerPrice[],
): number | null {
  let totalQuantity = 0;
  let totalBuyerCost = 0;
  for (const offer of offers) {
    totalQuantity += offer.quantity;
    totalBuyerCost += getMarketOfferBuyerTotal(offer);
    if (!Number.isSafeInteger(totalQuantity) || !Number.isFinite(totalBuyerCost)) {
      throw new RangeError('O total das ofertas do mercado é inválido.');
    }
  }
  return totalQuantity > 0 ? roundCurrency(totalBuyerCost / totalQuantity) : null;
}

export function getMarketBuyerCashCost(
  amounts: MarketTradeAmounts,
  isSellerAlsoBuyer: boolean,
): number {
  return isSellerAlsoBuyer
    ? roundCurrency(amounts.buyerTotal - amounts.sellerNet)
    : amounts.buyerTotal;
}

export function isMarketBuyOfferPriceWithinLimit(
  buyerTotal: number,
  quantity: number,
  maximumBuyerUnitPrice: number,
): boolean {
  return (
    Number.isFinite(buyerTotal) &&
    Number.isSafeInteger(quantity) &&
    quantity > 0 &&
    Number.isFinite(maximumBuyerUnitPrice) &&
    maximumBuyerUnitPrice > 0 &&
    buyerTotal <= roundCurrency(quantity * maximumBuyerUnitPrice)
  );
}

export function isMarketBuyOfferWorkPointsWithinLimit(
  buyerWorkPoints: number,
  quantity: number,
  maximumBuyerWorkPointsPerUnit: number,
): boolean {
  return (
    Number.isFinite(buyerWorkPoints) &&
    buyerWorkPoints >= 0 &&
    Number.isSafeInteger(quantity) &&
    quantity > 0 &&
    Number.isFinite(maximumBuyerWorkPointsPerUnit) &&
    maximumBuyerWorkPointsPerUnit >= 0 &&
    buyerWorkPoints <= quantity * maximumBuyerWorkPointsPerUnit + 1e-8
  );
}
