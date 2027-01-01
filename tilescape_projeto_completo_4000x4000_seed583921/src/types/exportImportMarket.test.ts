import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canMarketOfferBePurchased,
  getAutomaticMarketOrderEstimatedDays,
  getAutomaticMarketOrderWorkPointsShare,
  getMarketOfferUnitPriceIncludingImportTax,
  getQuantityWeightedMarketOfferAverage,
  getMarketBuyerCashCost,
  getMarketOfferTransportWorkPoints,
  getMarketTradeAmounts,
  getMarketTransportWorkPoints,
  getReservedMarketSpoilage,
  isMarketBuyOfferPriceWithinLimit,
  isMarketBuyOfferWorkPointsWithinLimit,
  MAX_AUTOMATIC_MARKET_ORDER_DAYS,
  parseImportExportTariffs,
  planMarketStockReservation,
} from './exportImportMarket';

test('divides each center Work Point budget evenly among pending automatic orders', () => {
  assert.equal(getAutomaticMarketOrderWorkPointsShare(90, 3), 30);
  assert.equal(getAutomaticMarketOrderWorkPointsShare(15, 2), 7.5);
  assert.throws(
    () => getAutomaticMarketOrderWorkPointsShare(90, 0),
    RangeError,
  );
});

test('calculates tax-inclusive offer prices and a quantity-weighted average', () => {
  const offers = [
    { unitPrice: 10, quantity: 2, importTariffPercent: 10, isCrossCity: true },
    { unitPrice: 20, quantity: 3, importTariffPercent: 10, isCrossCity: false },
  ];

  assert.equal(getMarketOfferUnitPriceIncludingImportTax(offers[0]), 11);
  assert.equal(getMarketOfferUnitPriceIncludingImportTax(offers[1]), 20);
  assert.equal(getQuantityWeightedMarketOfferAverage(offers), 16.4);
  assert.equal(getQuantityWeightedMarketOfferAverage([]), null);
});

test('estimates automatic market order days from remaining Work Points at both centers', () => {
  assert.equal(
    getAutomaticMarketOrderEstimatedDays({
      sellerTransportWorkPoints: 250,
      buyerTransportWorkPoints: 500,
      sellerWorkPointsAvailable: 50,
      buyerWorkPointsAvailable: 100,
      sellerWorkPointsDailyGenerated: 100,
      buyerWorkPointsDailyGenerated: 200,
    }),
    2,
  );
  assert.equal(
    getAutomaticMarketOrderEstimatedDays({
      sellerTransportWorkPoints: 100,
      buyerTransportWorkPoints: 100,
      sellerWorkPointsAvailable: 100,
      buyerWorkPointsAvailable: 100,
      sellerWorkPointsDailyGenerated: 0,
      buyerWorkPointsDailyGenerated: 0,
    }),
    0,
  );
  assert.equal(
    getAutomaticMarketOrderEstimatedDays({
      sellerTransportWorkPoints: 100,
      buyerTransportWorkPoints: 100,
      sellerWorkPointsAvailable: 0,
      buyerWorkPointsAvailable: 0,
      sellerWorkPointsDailyGenerated: 0,
      buyerWorkPointsDailyGenerated: 0,
    }),
    MAX_AUTOMATIC_MARKET_ORDER_DAYS,
  );
});

test('reserved market stock spoils only after unreserved stock is exhausted', () => {
  assert.equal(getReservedMarketSpoilage(20, 8, 7), 0);
  assert.equal(getReservedMarketSpoilage(20, 8, 15), 3);
  assert.equal(getReservedMarketSpoilage(20, 8, 24), 8);
});

test('tariff parser defaults omitted rates to ten percent and rejects invalid rates', () => {
  const tariffs = parseImportExportTariffs({ rice: { exportPercent: 30 } });
  assert.deepEqual(tariffs?.rice, { exportPercent: 30, importPercent: 10 });
  assert.deepEqual(tariffs?.wheat, { exportPercent: 10, importPercent: 10 });
  assert.deepEqual(
    parseImportExportTariffs({ rice: { exportPercent: 0 } })?.rice,
    { exportPercent: 0, importPercent: 10 },
  );
  assert.equal(parseImportExportTariffs({ rice: { exportPercent: 31 } }), null);
  assert.equal(parseImportExportTariffs({ unknown: 1 }), null);
});

test('market reservation takes stock from the nearest storage first', () => {
  const plan = planMarketStockReservation(
    [
      { buildingId: 'far', type: 'warehouse', x: 100, y: 0, availableQuantity: 8 },
      { buildingId: 'near', type: 'warehouse', x: 1, y: 0, availableQuantity: 3 },
    ],
    6,
    { type: 'export_import_center', x: 0, y: 0 },
  );
  assert.deepEqual(plan, [
    { buildingId: 'near', quantity: 3 },
    { buildingId: 'far', quantity: 3 },
  ]);
  assert.equal(
    planMarketStockReservation(
      [{ buildingId: 'near', type: 'warehouse', x: 1, y: 0, availableQuantity: 3 }],
      4,
      { type: 'export_import_center', x: 0, y: 0 },
    ),
    null,
  );
});

test('market transportation charges a full extra leg for each 60-tile fraction', () => {
  const oneUnitDemand = getMarketTransportWorkPoints('wood', 1, 1);
  assert.equal(getMarketTransportWorkPoints('wood', 1, 60), oneUnitDemand);
  assert.equal(getMarketTransportWorkPoints('wood', 1, 61), oneUnitDemand * 2);
  assert.equal(getMarketTransportWorkPoints('wood', 1, 0), 0);
});

test('offer transport estimate follows the nearest-stock reservation plan', () => {
  const stocks = [
    { buildingId: 'far', type: 'warehouse' as const, x: 61, y: 0, availableQuantity: 5 },
    { buildingId: 'near', type: 'warehouse' as const, x: 30, y: 0, availableQuantity: 2 },
  ];
  const estimated = getMarketOfferTransportWorkPoints(
    'wood',
    3,
    stocks,
    { type: 'export_import_center', x: 0, y: 0 },
  );

  assert.equal(
    estimated,
    getMarketTransportWorkPoints('wood', 2, 30) +
      getMarketTransportWorkPoints('wood', 1, 61),
  );
  assert.equal(
    getMarketOfferTransportWorkPoints(
      'wood',
      8,
      stocks,
      { type: 'export_import_center', x: 0, y: 0 },
    ),
    null,
  );
});

test('cross-city tariffs are charged to the buyer and deducted from the seller', () => {
  const result = getMarketTradeAmounts({
    quantity: 10,
    unitPrice: 12.5,
    exportTariffPercent: 10,
    importTariffPercent: 20,
    isCrossCity: true,
  });
  assert.deepEqual(result, {
    subtotal: 125,
    exportTariff: 12.5,
    importTariff: 25,
    buyerTotal: 150,
    sellerNet: 112.5,
  });
  assert.equal(
    getMarketTradeAmounts({
      quantity: 10,
      unitPrice: 12.5,
      exportTariffPercent: 10,
      importTariffPercent: 20,
      isCrossCity: false,
    }).buyerTotal,
    125,
  );
});

test('buying your own offer charges only the net cash lost to tariffs', () => {
  const amounts = getMarketTradeAmounts({
    quantity: 10,
    unitPrice: 12.5,
    exportTariffPercent: 10,
    importTariffPercent: 20,
    isCrossCity: true,
  });

  assert.equal(getMarketBuyerCashCost(amounts, true), 37.5);
  assert.equal(getMarketBuyerCashCost(amounts, false), 150);
});

test('buy offers cap the buyer total including tariffs and buyer transport per unit', () => {
  const amounts = getMarketTradeAmounts({
    quantity: 10,
    unitPrice: 12.5,
    exportTariffPercent: 10,
    importTariffPercent: 20,
    isCrossCity: true,
  });
  assert.equal(isMarketBuyOfferPriceWithinLimit(amounts.buyerTotal, 10, 15), true);
  assert.equal(isMarketBuyOfferPriceWithinLimit(amounts.buyerTotal, 10, 14.99), false);
  assert.equal(isMarketBuyOfferWorkPointsWithinLimit(20, 10, 2), true);
  assert.equal(isMarketBuyOfferWorkPointsWithinLimit(20.1, 10, 2), false);
});

test('a player can buy their own offer only from another city', () => {
  assert.equal(canMarketOfferBePurchased(true, 'city-a', 'city-a'), false);
  assert.equal(canMarketOfferBePurchased(true, 'city-a', 'city-b'), true);
  assert.equal(canMarketOfferBePurchased(false, 'city-a', 'city-a'), true);
});
