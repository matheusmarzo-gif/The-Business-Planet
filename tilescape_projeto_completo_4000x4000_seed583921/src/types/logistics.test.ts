import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyWarehouseStockDelta,
  applyTransferToLinkedBuilding,
  canLinkToWarehouse,
  getMaxManualTransferQuantity,
  getLogisticsLinkProductStock,
  getTransferEndpoints,
  getTransportDemand,
  getWarehouseTradeWorkPointBudget,
  planConstructionMaterialRefunds,
  planWarehouseStockWrites,
  planWarehouseStockWithdrawal,
  planTransfersDetailed,
  planWarehouseExtensionCollection,
  planInactiveGalpaoEvacuation,
  planWarehouseExtensionSupply,
  planWarehouseEqualization,
  planWarehouseTrades,
  type TradeWarehouse,
  type WarehouseEqualizationState,
  type WarehouseLogistics,
} from './logistics.js';
import { canStoreProduct, RESIDENCES } from './residence.js';
import { PRODUCTS } from './product.js';

test('rural residences that produce goods can link to warehouses', () => {
  assert.equal(canLinkToWarehouse('chacara'), true);
  assert.equal(canLinkToWarehouse('casa_rural'), true);
  assert.equal(canLinkToWarehouse('carvoaria_rural'), true);
  assert.equal(canLinkToWarehouse('ferramentaria_rural'), true);
  assert.equal(canLinkToWarehouse('house_poor1'), false);
});

test('reads Galpão inventory from its separate input stock, not its general stock', () => {
  assert.equal(
    getLogisticsLinkProductStock({
      buildingId: 'galpao',
      type: 'galpao',
      stock: 0,
      inputStocks: { wood: 113 },
    }, 'wood'),
    113,
  );
  assert.equal(
    getLogisticsLinkProductStock({
      buildingId: 'galpao',
      type: 'galpao',
      stock: 0,
      inputStocks: { wood: 113 },
    }, 'stone'),
    0,
  );
});

test('Galpão supply audit route ends at the supplied production building', () => {
  assert.deepEqual(
    getTransferEndpoints('warehouse', 'factory', 'in', 'galpao'),
    { sourceId: 'galpao', destinationId: 'factory' },
  );
});

test('inactive Galpão evacuation respects warehouse capacity and Work Points', () => {
  const wood = PRODUCTS.find((product) => product.id === 'wood');
  assert.ok(wood);
  const unitDemand = getTransportDemand('wood', 1);
  const galpao = {
    buildingId: 'galpao',
    type: 'galpao' as const,
    stock: 0,
    inputStocks: { wood: 10 },
  };
  const warehouse: WarehouseLogistics = {
    stock: new Map(),
    minimumStock: new Map(),
    maximumStock: new Map(),
    capacityM3: wood.volumeM3,
    workPoints: unitDemand * 10,
    allowedProductIds: ['wood'],
  };

  assert.deepEqual(planInactiveGalpaoEvacuation(warehouse, galpao), {
    transfers: [{ buildingId: 'galpao', productId: 'wood', quantity: 1, direction: 'out' }],
    attempts: [{
      buildingId: 'galpao',
      productId: 'wood',
      direction: 'out',
      wanted: 10,
      moved: 1,
      reason: 'no_space',
    }],
  });

  const workPointLimited = planInactiveGalpaoEvacuation(
    { ...warehouse, capacityM3: wood.volumeM3 * 10, workPoints: unitDemand * 2 },
    galpao,
  );
  assert.deepEqual(workPointLimited.transfers, [
    { buildingId: 'galpao', productId: 'wood', quantity: 2, direction: 'out' },
  ]);
  assert.equal(workPointLimited.attempts[0]?.reason, 'no_work_points');
});

test('warehouse collection handles selectable and fixed rural residence products', () => {
  const result = planTransfersDetailed(
    {
      stock: new Map(),
      minimumStock: new Map(),
      maximumStock: new Map(),
      capacityM3: 50,
      workPoints: 100_000,
    },
    [
      {
        buildingId: 'rural-house',
        type: 'casa_rural',
        stock: 3,
        selectedOutputProductId: 'stone',
      },
      { buildingId: 'rural-charcoal', type: 'carvoaria_rural', stock: 4 },
      { buildingId: 'rural-tools', type: 'ferramentaria_rural', stock: 5 },
    ],
  );

  assert.deepEqual(result.transfers, [
    { buildingId: 'rural-charcoal', productId: 'charcoal', quantity: 4, direction: 'out' },
    { buildingId: 'rural-house', productId: 'stone', quantity: 3, direction: 'out' },
    { buildingId: 'rural-tools', productId: 'tools', quantity: 5, direction: 'out' },
  ]);
});

function createWarehouse(
  id: string,
  ownerId: string,
  mode: 'buy' | 'sell',
  price: number,
  stock: number,
): TradeWarehouse {
  return {
    id,
    ownerId,
    type: 'warehouse',
    x: 100,
    y: 100,
    capacityM3: 50,
    workPoints: 100000,
    stock: new Map([['rice', stock]]),
    settings: new Map([
      ['rice', { minimumStock: 0, maximumStock: mode === 'buy' ? 10 : null, price, mode }],
    ]),
  };
}

function createEqualizationWarehouse(
  id: string,
  overrides: Partial<WarehouseEqualizationState> = {},
): WarehouseEqualizationState {
  return {
    id,
    ownerId: 'player',
    type: 'warehouse',
    x: 100,
    y: 100,
    enabled: false,
    capacityM3: 1000,
    workPoints: 100000,
    stock: new Map(),
    minimumStock: new Map(),
    maximumStock: new Map(),
    ...overrides,
  };
}

test('manual warehouse supplier search plans trades only for the requested buyer', () => {
  const seller = createWarehouse('seller', 'player-a', 'sell', 5, 10);
  const requestedBuyer = createWarehouse('requested-buyer', 'player-b', 'buy', 20, 0);
  const otherBuyer = createWarehouse('other-buyer', 'player-c', 'buy', 20, 0);

  const trades = planWarehouseTrades([seller, requestedBuyer, otherBuyer], requestedBuyer.id);

  assert.equal(trades.length, 1);
  assert.equal(trades[0].buyerId, requestedBuyer.id);
  assert.equal(trades[0].sellerId, seller.id);
});

test('warehouse equalization redistributes the same-owner nearby stocks evenly', () => {
  const source = createEqualizationWarehouse('source', {
    enabled: true,
    stock: new Map([['rice', 100]]),
  });
  const destination = createEqualizationWarehouse('destination', {
    x: 105,
  });
  const transfers = planWarehouseEqualization([source, destination]);

  assert.deepEqual(
    transfers.map(({ sourceId, destinationId, productId, quantity }) => ({
      sourceId,
      destinationId,
      productId,
      quantity,
    })),
    [{
      sourceId: 'source',
      destinationId: 'destination',
      productId: 'rice',
      quantity: 50,
    }],
  );
  const finalStocks = new Map([
    ['source', 100],
    ['destination', 0],
  ]);
  for (const transfer of transfers) {
    finalStocks.set(
      transfer.sourceId,
      (finalStocks.get(transfer.sourceId) ?? 0) - transfer.quantity,
    );
    finalStocks.set(
      transfer.destinationId,
      (finalStocks.get(transfer.destinationId) ?? 0) + transfer.quantity,
    );
  }
  assert.equal(finalStocks.get('source'), 50);
  assert.equal(finalStocks.get('destination'), 50);
  assert.equal(source.stock.get('rice'), 100);
  assert.equal(destination.stock.get('rice'), undefined);
});

test('warehouse equalization honors source minimum, destination maximum, and source transport budget', () => {
  const source = createEqualizationWarehouse('source', {
    enabled: true,
    stock: new Map([['rice', 100]]),
    minimumStock: new Map([['rice', 90]]),
    workPoints: 100000,
  });
  const destination = createEqualizationWarehouse('destination', {
    x: 105,
    maximumStock: new Map([['rice', 25]]),
  });

  const minimumLimited = planWarehouseEqualization([source, destination]);
  assert.equal(minimumLimited[0]?.quantity, 10);
  assert.equal(minimumLimited[0]?.reason, 'insufficient_stock');

  const workLimited = planWarehouseEqualization([
    createEqualizationWarehouse('source', {
      enabled: true,
      stock: new Map([['rice', 100]]),
      workPoints: 10,
    }),
    createEqualizationWarehouse('destination', { x: 105 }),
  ]);
  assert.equal(workLimited[0]?.quantity, 5);
  assert.equal(workLimited[0]?.workPoints, 10);
  assert.equal(workLimited[0]?.reason, 'no_work_points');

  const maxLimited = planWarehouseEqualization([
    createEqualizationWarehouse('source', {
      enabled: true,
      stock: new Map([['rice', 100]]),
    }),
    createEqualizationWarehouse('destination', {
      x: 105,
      maximumStock: new Map([['rice', 25]]),
    }),
  ]);
  assert.equal(maxLimited[0]?.quantity, 25);
  assert.equal(maxLimited[0]?.reason, 'desired_reached');

  const physicalLimit = planWarehouseEqualization([
    createEqualizationWarehouse('source', {
      enabled: true,
      stock: new Map([['rice', 100]]),
    }),
    createEqualizationWarehouse('destination', {
      x: 105,
      capacityM3: 0,
    }),
  ]);
  assert.deepEqual(physicalLimit, []);
});

test('warehouse equalization sends source excess first across eligible destinations', () => {
  const transfers = planWarehouseEqualization([
    createEqualizationWarehouse('overfull-source', {
      enabled: true,
      stock: new Map([['rice', 80]]),
      maximumStock: new Map([['rice', 50]]),
    }),
    createEqualizationWarehouse('higher-stock-without-maximum', {
      stock: new Map([['rice', 100]]),
    }),
    createEqualizationWarehouse('recipient-a', {
      x: 105,
      maximumStock: new Map([['rice', 10]]),
    }),
    createEqualizationWarehouse('recipient-b', {
      x: 105,
      maximumStock: new Map([['rice', 20]]),
    }),
    createEqualizationWarehouse('recipient-without-space', {
      x: 105,
      capacityM3: 0,
      maximumStock: new Map([['rice', 100]]),
    }),
  ]);

  assert.deepEqual(
    transfers.map(({ sourceId, destinationId, wanted, quantity }) => ({
      sourceId,
      destinationId,
      wanted,
      quantity,
    })),
    [
      {
        sourceId: 'overfull-source',
        destinationId: 'recipient-a',
        wanted: 30,
        quantity: 10,
      },
      {
        sourceId: 'overfull-source',
        destinationId: 'recipient-b',
        wanted: 20,
        quantity: 20,
      },
    ],
  );
});

test('warehouse equalization limits excess transfers to available source Work Points', () => {
  const transfers = planWarehouseEqualization([
    createEqualizationWarehouse('overfull-source', {
      enabled: true,
      stock: new Map([['rice', 100]]),
      maximumStock: new Map([['rice', 80]]),
      workPoints: 10,
    }),
    createEqualizationWarehouse('recipient', {
      x: 105,
      maximumStock: new Map([['rice', 50]]),
    }),
  ]);

  assert.deepEqual(
    transfers.map(({ wanted, quantity, workPoints, workPointsOwnerId, reason }) => ({
      wanted,
      quantity,
      workPoints,
      workPointsOwnerId,
      reason,
    })),
    [{
      wanted: 20,
      quantity: 5,
      workPoints: 10,
      workPointsOwnerId: 'overfull-source',
      reason: 'no_work_points',
    }],
  );
});

test('warehouse equalization uses only enabled centers and same-owner reachable same-type storage', () => {
  const source = createEqualizationWarehouse('source', {
    enabled: true,
    stock: new Map([['rice', 100]]),
  });
  const nearby = createEqualizationWarehouse('nearby', { x: 105 });
  const otherOwner = createEqualizationWarehouse('other-owner', {
    ownerId: 'another-player',
    x: 105,
  });
  const tooFar = createEqualizationWarehouse('too-far', { x: 200 });
  const silo = createEqualizationWarehouse('silo', {
    type: 'silo',
    x: 105,
  });
  const transfers = planWarehouseEqualization([
    source,
    nearby,
    otherOwner,
    tooFar,
    silo,
  ]);

  assert.ok(transfers.some(({ destinationId }) => destinationId === 'nearby'));
  assert.ok(transfers.every(({ destinationId }) => destinationId !== 'silo'));
  assert.ok(transfers.every(({ destinationId }) =>
    destinationId !== 'other-owner' && destinationId !== 'too-far',
  ));

  const disabledCenters = planWarehouseEqualization([
    createEqualizationWarehouse('disabled-source', {
      stock: new Map([['rice', 100]]),
    }),
    createEqualizationWarehouse('disabled-destination', { x: 105 }),
  ]);
  assert.deepEqual(disabledCenters, []);

  const unsupportedSiloProduct = planWarehouseEqualization([
    createEqualizationWarehouse('warehouse-source', {
      enabled: true,
      stock: new Map([['milk', 10]]),
    }),
    createEqualizationWarehouse('silo-destination', {
      type: 'silo',
      x: 105,
    }),
  ]);
  assert.deepEqual(unsupportedSiloProduct, []);
});

test('equalization only transfers stock between the same storage type', () => {
  const transfers = planWarehouseEqualization([
    createEqualizationWarehouse('warehouse-source', {
      enabled: true,
      stock: new Map([['rice', 100]]),
    }),
    createEqualizationWarehouse('warehouse-destination', { x: 105 }),
    createEqualizationWarehouse('silo-source', {
      type: 'silo',
      enabled: true,
      stock: new Map([['rice', 100]]),
    }),
    createEqualizationWarehouse('silo-destination', {
      type: 'silo',
      x: 105,
    }),
    createEqualizationWarehouse('galpao-source', {
      type: 'galpao',
      enabled: true,
      stock: new Map([['wood', 100]]),
    }),
    createEqualizationWarehouse('galpao-destination', {
      type: 'galpao',
      x: 105,
    }),
  ]);

  assert.deepEqual(
    transfers
      .map(({ sourceId, destinationId }) => [sourceId, destinationId])
      .sort(([first], [second]) => first.localeCompare(second)),
    [
      ['galpao-source', 'galpao-destination'],
      ['silo-source', 'silo-destination'],
      ['warehouse-source', 'warehouse-destination'],
    ],
  );
});

test('enabled storage can take all stock from disabled storage and pays its own transport', () => {
  const transfers = planWarehouseEqualization([
    createEqualizationWarehouse('disabled-source', {
      active: false,
      stock: new Map([['rice', 100]]),
      minimumStock: new Map([['rice', 100]]),
      workPoints: 0,
    }),
    createEqualizationWarehouse('active-recipient', {
      enabled: true,
      x: 105,
      workPoints: 10,
      workPointsOwnerId: 'active-recipient',
    }),
  ]);

  assert.deepEqual(
    transfers.map(({ sourceId, destinationId, wanted, quantity, workPointsOwnerId }) => ({
      sourceId,
      destinationId,
      wanted,
      quantity,
      workPointsOwnerId,
    })),
    [{
      sourceId: 'disabled-source',
      destinationId: 'active-recipient',
      wanted: 100,
      quantity: 5,
      workPointsOwnerId: 'active-recipient',
    }],
  );

  const fullyDrained = planWarehouseEqualization([
    createEqualizationWarehouse('disabled-source', {
      active: false,
      stock: new Map([['rice', 100]]),
      minimumStock: new Map([['rice', 100]]),
      workPoints: 0,
    }),
    createEqualizationWarehouse('active-recipient', {
      enabled: true,
      x: 105,
      workPoints: 100_000,
    }),
  ]);
  assert.equal(fullyDrained[0]?.quantity, 100);
});

test('Galpão equalization uses the linked warehouse Work Points budget', () => {
  const transfers = planWarehouseEqualization([
    createEqualizationWarehouse('galpao-source', {
      type: 'galpao',
      enabled: true,
      stock: new Map([['wood', 100]]),
      workPoints: 100_000,
      workPointsOwnerId: 'source-warehouse',
    }),
    createEqualizationWarehouse('galpao-destination', {
      type: 'galpao',
      x: 105,
      workPoints: 100_000,
      workPointsOwnerId: 'destination-warehouse',
    }),
  ]);

  assert.equal(transfers.length, 1);
  assert.equal(transfers[0]?.sourceId, 'galpao-source');
  assert.equal(transfers[0]?.destinationId, 'galpao-destination');
  assert.equal(transfers[0]?.workPointsOwnerId, 'source-warehouse');
});

test('active Galpão pays to retrieve stock from a disabled Galpão', () => {
  const transfers = planWarehouseEqualization([
    createEqualizationWarehouse('disabled-galpao', {
      type: 'galpao',
      active: false,
      stock: new Map([['wood', 100]]),
      workPoints: 0,
      workPointsOwnerId: 'inactive-warehouse',
    }),
    createEqualizationWarehouse('active-galpao', {
      type: 'galpao',
      enabled: true,
      x: 105,
      workPoints: 100_000,
      workPointsOwnerId: 'recipient-warehouse',
    }),
  ]);

  assert.equal(transfers[0]?.quantity, 100);
  assert.equal(transfers[0]?.workPointsOwnerId, 'recipient-warehouse');
});

test('municipal warehouses do not trade with the current mayor in either direction', () => {
  const municipalSeller = createWarehouse(
    'municipal-seller',
    'municipality:city-a',
    'sell',
    5,
    10,
  );
  municipalSeller.municipalityMayorId = 'mayor-a';
  const mayorBuyer = createWarehouse('mayor-buyer', 'mayor-a', 'buy', 20, 0);
  const otherBuyer = createWarehouse('other-buyer', 'player-b', 'buy', 20, 0);
  const municipalSales = planWarehouseTrades([municipalSeller, mayorBuyer, otherBuyer]);
  assert.deepEqual(
    municipalSales.map(({ buyerId, sellerId }) => ({ buyerId, sellerId })),
    [{ buyerId: otherBuyer.id, sellerId: municipalSeller.id }],
  );

  const municipalBuyer = createWarehouse(
    'municipal-buyer',
    'municipality:city-a',
    'buy',
    20,
    0,
  );
  municipalBuyer.municipalityMayorId = 'mayor-a';
  const mayorSeller = createWarehouse('mayor-seller', 'mayor-a', 'sell', 5, 10);
  const otherSeller = createWarehouse('other-seller', 'player-c', 'sell', 5, 10);
  const municipalPurchases = planWarehouseTrades([municipalBuyer, mayorSeller, otherSeller]);
  assert.deepEqual(
    municipalPurchases.map(({ buyerId, sellerId }) => ({ buyerId, sellerId })),
    [{ buyerId: municipalBuyer.id, sellerId: otherSeller.id }],
  );
});

test('warehouse trade budget is limited by the daily remainder and half-day slot', () => {
  assert.equal(getWarehouseTradeWorkPointBudget(1_000, 0), 500);
  assert.equal(getWarehouseTradeWorkPointBudget(1_000, 600), 400);
  assert.equal(getWarehouseTradeWorkPointBudget(1_000, 1_000), 0);
  assert.equal(getWarehouseTradeWorkPointBudget(1_000, 1_200), 0);
});

test('warehouse supplier planning skips purchases when daily work points are exhausted', () => {
  const seller = createWarehouse('seller', 'player-a', 'sell', 5, 10);
  const buyer = createWarehouse('buyer', 'player-b', 'buy', 20, 0);
  buyer.workPoints = getWarehouseTradeWorkPointBudget(1_000, 1_000);

  assert.deepEqual(planWarehouseTrades([seller, buyer], buyer.id), []);
});

test('warehouse sales include linked Galpão stock after warehouse inventory and preserve the minimum', () => {
  const seller = createWarehouse('seller', 'player-a', 'sell', 5, 2);
  seller.settings.clear();
  seller.stock.set('wood', 2);
  seller.settings.set('wood', {
    minimumStock: 5,
    maximumStock: null,
    price: 5,
    mode: 'sell',
  });
  seller.extensionStocks = [{
    buildingId: 'galpao',
    type: 'galpao',
    x: 75,
    y: 100,
    stock: new Map([['wood', 20]]),
  }];
  const buyer = createWarehouse('buyer', 'player-b', 'buy', 20, 0);
  buyer.settings.clear();
  buyer.x = 130;
  buyer.settings.set('wood', {
    minimumStock: 0,
    maximumStock: 20,
    price: 20,
    mode: 'buy',
  });

  const trades = planWarehouseTrades([seller, buyer]);

  assert.deepEqual(trades, [{
    buyerId: 'buyer',
    sellerId: 'seller',
    productId: 'wood',
    quantity: 17,
    price: 5,
    extensionWithdrawals: [{ buildingId: 'galpao', quantity: 15 }],
  }]);
});

test('Galpão sale uses only the linked warehouse-to-buyer distance for the radius', () => {
  const seller = createWarehouse('seller', 'player-a', 'sell', 5, 0);
  seller.settings.set('wood', {
    minimumStock: 0,
    maximumStock: null,
    price: 5,
    mode: 'sell',
  });
  seller.extensionStocks = [{
    buildingId: 'galpao',
    type: 'galpao',
    x: 70,
    y: 100,
    stock: new Map([['wood', 100]]),
  }];
  const buyer = createWarehouse('buyer', 'player-b', 'buy', 20, 0);
  buyer.x = 135;
  buyer.settings.set('wood', {
    minimumStock: 0,
    maximumStock: 20,
    price: 20,
    mode: 'buy',
  });

  assert.deepEqual(planWarehouseTrades([seller, buyer]), [{
    buyerId: 'buyer',
    sellerId: 'seller',
    productId: 'wood',
    quantity: 20,
    price: 5,
    extensionWithdrawals: [{ buildingId: 'galpao', quantity: 20 }],
  }]);

  buyer.x = 165;
  assert.deepEqual(planWarehouseTrades([seller, buyer]), []);
});

test('manual transfer withdrawals use warehouse stock first, then linked Galpões', () => {
  assert.deepEqual(
    planWarehouseStockWithdrawal(4, [
      { buildingId: 'galpao-b', quantity: 3 },
      { buildingId: 'galpao-a', quantity: 5 },
    ], 10),
    {
      warehouseQuantity: 4,
      extensionWithdrawals: [
        { buildingId: 'galpao-a', quantity: 5 },
        { buildingId: 'galpao-b', quantity: 1 },
      ],
    },
  );
  assert.throws(
    () => planWarehouseStockWithdrawal(4, [{ buildingId: 'galpao', quantity: 2 }], 7),
    /excede o estoque disponível/,
  );
});

test('manual transfer limit respects reserved source stock, destination capacity, and transport work points', () => {
  assert.equal(getTransportDemand('rice', 1), 2);
  assert.equal(
    getMaxManualTransferQuantity({
      productId: 'rice',
      sourceStock: 20,
      sourceMinimumStock: 5,
      destinationFreeCapacity: 8,
      availableWorkPoints: 10,
    }),
    5,
  );
  assert.equal(
    getMaxManualTransferQuantity({
      productId: 'rice',
      sourceStock: 20,
      sourceMinimumStock: 20,
      destinationFreeCapacity: 8,
      availableWorkPoints: 100,
    }),
    0,
  );
  assert.equal(
    getMaxManualTransferQuantity({
      productId: 'unknown',
      sourceStock: 20,
      sourceMinimumStock: 0,
      destinationFreeCapacity: 20,
      availableWorkPoints: 100,
    }),
    0,
  );
});

test('silos only hold their configured resources during local transport and warehouse trade', () => {
  const silo: WarehouseLogistics = {
    stock: new Map([['milk', 20]]),
    minimumStock: new Map(),
    maximumStock: new Map(),
    capacityM3: 400,
    workPoints: 10000,
    allowedProductIds: ['wheat', 'barley', 'potato', 'corn', 'rice', 'fruit', 'spices', 'cocoa', 'sugarcane', 'olive', 'grape', 'tobacco_leaf'],
  };
  const localTransfers = planTransfersDetailed(silo, [
    { buildingId: 'dairy-farm', type: 'farm_dairy', stock: 20 },
    { buildingId: 'milk-shop', type: 'shop_milk', stock: 0 },
  ]);
  assert.deepEqual(localTransfers.transfers, []);
  assert.equal(canStoreProduct('silo', 'wheat'), true);
  assert.equal(canStoreProduct('silo', 'fruit'), true);
  assert.equal(canStoreProduct('silo', 'milk'), false);
  const allowedLocalTransfer = planTransfersDetailed(
    {
      ...silo,
      stock: new Map([['wheat', 5]]),
    },
    [{
      buildingId: 'flour-mill',
      type: 'flour_mill',
      stock: 0,
      selectedInputProductId: 'wheat',
      inputStocks: { wheat: 0 },
    }],
  );
  assert.deepEqual(allowedLocalTransfer.transfers, [{
    buildingId: 'flour-mill',
    productId: 'wheat',
    quantity: 5,
    direction: 'in',
  }]);
  const fruitTransfer = planTransfersDetailed(
    {
      ...silo,
      stock: new Map([['fruit', 5]]),
    },
    [{ buildingId: 'fruit-shop', type: 'shop_fruit', stock: 0 }],
  );
  assert.deepEqual(fruitTransfer.transfers, [{
    buildingId: 'fruit-shop',
    productId: 'fruit',
    quantity: 5,
    direction: 'in',
  }]);
});

test('Galpão receives only construction materials and respects its shared 400 m³ capacity', () => {
  const plan = planTransfersDetailed(
    {
      stock: new Map([
        ['wood', 1000],
        ['stone', 1000],
        ['iron', 1000],
        ['steel', 1000],
        ['rice', 100],
      ]),
      minimumStock: new Map(),
      maximumStock: new Map(),
      capacityM3: 1000,
      workPoints: 1_000_000,
    },
    [{
      buildingId: 'galpao',
      type: 'galpao',
      stock: 0,
      inputStocks: {},
    }],
  );

  assert.deepEqual(
    plan.transfers.map(({ productId, quantity }) => [productId, quantity]),
    [
      ['wood', 1000],
      ['stone', 1000],
      ['iron', 1000],
      ['steel', 1000],
    ],
  );
  const volumeByProduct = new Map(PRODUCTS.map((product) => [product.id, product.volumeM3]));
  const usedM3 = plan.transfers.reduce(
    (total, transfer) =>
      total + transfer.quantity * (volumeByProduct.get(transfer.productId) ?? Number.NaN),
    0,
  );
  assert.equal(usedM3, RESIDENCES.galpao.storageCapacityM3);

  const galpao = { buildingId: 'galpao', type: 'galpao' as const, stock: 0, inputStocks: {} };
  applyTransferToLinkedBuilding(galpao, {
    buildingId: 'galpao',
    productId: 'wood',
    quantity: 12,
    direction: 'in',
  });
  assert.deepEqual(galpao.inputStocks, { wood: 12 });
  assert.equal('woodStock' in galpao, false);

  const siloSeller = createWarehouse('silo', 'player-a', 'sell', 5, 20);
  siloSeller.type = 'silo';
  siloSeller.capacityM3 = 400;
  siloSeller.stock.set('milk', 20);
  siloSeller.settings.set('milk', {
    minimumStock: 0,
    maximumStock: null,
    price: 5,
    mode: 'sell',
  });
  const buyer = createWarehouse('buyer', 'player-b', 'buy', 20, 0);
  buyer.settings.set('milk', {
    minimumStock: 0,
    maximumStock: 100,
    price: 20,
    mode: 'buy',
  });
  assert.deepEqual(planWarehouseTrades([siloSeller, buyer]).map((trade) => trade.productId), ['rice']);
});

test('productive material demand is supplied before the Galpão receives the remainder', () => {
  const plan = planTransfersDetailed(
    {
      stock: new Map([['wood', 10]]),
      minimumStock: new Map(),
      maximumStock: new Map(),
      capacityM3: 1_000,
      workPoints: 10_000,
    },
    [
      { buildingId: 'galpao', type: 'galpao', stock: 0, inputStocks: {} },
      {
        buildingId: 'furniture-factory',
        type: 'furniture_factory',
        stock: 0,
        toolStock: 0,
        inputStocks: { wood: 0 },
        stockLevels: { 'input:wood': 4 },
      },
    ],
    { collectProduction: false, supplyDemand: true },
  );
  const factoryWood = plan.transfers.find(
    (transfer) => transfer.buildingId === 'furniture-factory' && transfer.productId === 'wood',
  );
  const galpaoWood = plan.transfers.find(
    (transfer) => transfer.buildingId === 'galpao' && transfer.productId === 'wood',
  );

  assert.equal(factoryWood?.quantity, 8);
  assert.equal(galpaoWood?.quantity, 2);
});

test('a linked Galpão supplies nearby production demand while active collection is enabled', () => {
  const galpao = {
    buildingId: 'galpao',
    type: 'galpao' as const,
    stock: 0,
    inputStocks: { wood: 5, steel: 20 },
    galpaoCollectActive: true,
  };
  const productionBuilding = {
    buildingId: 'furniture-factory',
    type: 'furniture_factory' as const,
    stock: 0,
    inputStocks: { wood: 0 },
    stockLevels: { 'input:wood': 4 },
  };

  const plan = planWarehouseExtensionSupply(
    galpao,
    [productionBuilding],
    10_000,
  );

  assert.deepEqual(plan.transfers, [{
    buildingId: 'furniture-factory',
    productId: 'wood',
    quantity: 5,
    direction: 'in',
  }]);
  assert.equal(plan.attempts[0]?.moved, 5);
  assert.equal(galpao.galpaoCollectActive, true);
});

test('Galpão supply excludes itself and other storage extensions as destinations', () => {
  const sourceGalpao = {
    buildingId: 'source-galpao',
    type: 'galpao' as const,
    stock: 0,
    inputStocks: { wood: 113 },
  };
  const factory = {
    buildingId: 'factory',
    type: 'furniture_factory' as const,
    stock: 0,
    inputStocks: { wood: 0 },
    stockLevels: { 'input:wood': 4 },
  };
  const plan = planWarehouseExtensionSupply(
    sourceGalpao,
    [
      sourceGalpao,
      { buildingId: 'other-galpao', type: 'galpao', stock: 0, inputStocks: { wood: 0 } },
      factory,
    ],
    100_000,
  );

  assert.ok(plan.transfers.some((transfer) => transfer.buildingId === 'factory'));
  assert.ok(plan.attempts.every((attempt) => attempt.buildingId === 'factory'));
});

test('active Galpão collection is limited by its capacity, accepted materials, and warehouse Work Points', () => {
  const plan = planWarehouseExtensionCollection(
    {
      buildingId: 'galpao',
      type: 'galpao',
      stock: 0,
      inputStocks: { wood: 500 },
    },
    [
      { buildingId: 'mill', type: 'lumber_mill', stock: 2_000 },
      { buildingId: 'mine', type: 'iron_mine', stock: 2_000 },
      { buildingId: 'farm', type: 'farm_rice', stock: 2_000 },
    ],
    1_000,
  );
  const volumeByProduct = new Map(PRODUCTS.map((product) => [product.id, product.volumeM3]));
  const addedVolume = plan.transfers.reduce(
    (total, transfer) =>
      total + transfer.quantity * (volumeByProduct.get(transfer.productId) ?? 0),
    0,
  );
  const startingVolume = 500 * (volumeByProduct.get('wood') ?? 0);
  const spentWorkPoints = plan.transfers.reduce(
    (total, transfer) => total + getTransportDemand(transfer.productId, transfer.quantity),
    0,
  );

  assert.ok(plan.transfers.length > 0);
  assert.ok(plan.transfers.every((transfer) =>
    ['wood', 'stone', 'iron', 'steel'].includes(transfer.productId),
  ));
  assert.ok(
    startingVolume + addedVolume <= (RESIDENCES.galpao.storageCapacityM3 ?? 0),
  );
  assert.ok(spentWorkPoints <= 1_000);
  assert.ok(plan.transfers.every((transfer) => transfer.direction === 'out'));
});

test('returns half of each construction material and rounds each quantity down', () => {
  const refunds = planConstructionMaterialRefunds(
    { wood: 5, stone: 3, iron: 1, steel: 8 },
    [{
      buildingId: 'warehouse',
      type: 'warehouse',
      capacityM3: 10,
      stock: {},
      maximumStock: {},
    }],
  );

  assert.deepEqual(refunds, [
    { buildingId: 'warehouse', productId: 'wood', quantity: 2 },
    { buildingId: 'warehouse', productId: 'stone', quantity: 1 },
    { buildingId: 'warehouse', productId: 'steel', quantity: 4 },
  ]);
});

test('limits construction refunds to nearby storage capacity and allowed materials', () => {
  const refunds = planConstructionMaterialRefunds(
    { wood: 10, stone: 4 },
    [
      {
        buildingId: 'silo',
        type: 'silo',
        capacityM3: 10,
        stock: {},
        maximumStock: {},
      },
      {
        buildingId: 'warehouse',
        type: 'warehouse',
        capacityM3: 0.3,
        stock: { wood: 1 },
        maximumStock: { wood: 2, stone: 0 },
      },
      {
        buildingId: 'galpao',
        type: 'galpao',
        capacityM3: 0.2,
        stock: {},
        maximumStock: {},
      },
    ],
  );

  assert.deepEqual(refunds, [
    { buildingId: 'warehouse', productId: 'wood', quantity: 1 },
    { buildingId: 'galpao', productId: 'wood', quantity: 2 },
  ]);
});

test('active Galpão collection can use nearby warehouse stock and inactive Galpões only', () => {
  const plan = planWarehouseExtensionCollection(
    { buildingId: 'target-galpao', type: 'galpao', stock: 0 },
    [
      {
        buildingId: 'active-galpao',
        type: 'galpao',
        stock: 0,
        inputStocks: { wood: 500 },
        galpaoCollectActive: true,
      },
      {
        buildingId: 'inactive-galpao',
        type: 'galpao',
        stock: 0,
        inputStocks: { steel: 10 },
        galpaoCollectActive: false,
      },
      { buildingId: 'other-warehouse', type: 'warehouse', stock: 0 },
    ],
    1_000_000,
    new Map([
      [
        'other-warehouse',
        {
          stock: new Map([['wood', 150]]),
          minimumStock: new Map([['wood', 25]]),
        },
      ],
    ]),
  );
  const warehouseTransfer = plan.transfers.find(
    (transfer) => transfer.buildingId === 'other-warehouse' && transfer.productId === 'wood',
  );
  const inactiveGalpaoTransfer = plan.transfers.find(
    (transfer) => transfer.buildingId === 'inactive-galpao' && transfer.productId === 'steel',
  );

  assert.equal(warehouseTransfer?.quantity, 125);
  assert.equal(inactiveGalpaoTransfer?.quantity, 10);
  assert.ok(!plan.transfers.some((transfer) => transfer.buildingId === 'active-galpao'));

  const inactiveGalpao = {
    buildingId: 'inactive-galpao',
    type: 'galpao' as const,
    stock: 0,
    inputStocks: { steel: 10 },
  };
  applyTransferToLinkedBuilding(inactiveGalpao, {
    buildingId: 'inactive-galpao',
    productId: 'steel',
    quantity: 3,
    direction: 'out',
  });
  assert.deepEqual(inactiveGalpao.inputStocks, { steel: 7 });
});

test('Galpão equalization takes priority over active collection from other Galpões', () => {
  const plan = planWarehouseExtensionCollection(
    {
      buildingId: 'target-galpao',
      type: 'galpao',
      stock: 0,
      galpaoCollectActive: true,
      galpaoEqualizationActive: true,
    },
    [
      {
        buildingId: 'other-galpao',
        type: 'galpao',
        stock: 0,
        inputStocks: { wood: 10 },
        galpaoCollectActive: false,
      },
      { buildingId: 'warehouse', type: 'warehouse', stock: 0 },
    ],
    1_000_000,
    new Map([
      [
        'warehouse',
        {
          stock: new Map([['wood', 10]]),
          minimumStock: new Map(),
        },
      ],
    ]),
  );

  assert.ok(plan.transfers.some((transfer) => transfer.buildingId === 'warehouse'));
  assert.ok(!plan.transfers.some((transfer) => transfer.buildingId === 'other-galpao'));
});

test('Galpão collection reserves source warehouse stock for later automations', () => {
  const workingStock = new Map([['wood', 100]]);
  const deltas = new Map<string, number>();

  applyWarehouseStockDelta('warehouse-a', 'wood', -80, workingStock, deltas);

  assert.equal(workingStock.get('wood'), 20);
  assert.equal(deltas.get('wood'), -80);
  assert.throws(
    () => applyWarehouseStockDelta('warehouse-a', 'wood', -21, workingStock, deltas),
    /Estoque insuficiente no armazém warehouse-a para wood\./,
  );
  assert.equal(workingStock.get('wood'), 20);
  assert.equal(deltas.get('wood'), -80);
});

test('multiple linked warehouses do not overfill a shop in the same transport run', () => {
  const shop = { buildingId: 'milk-shop', type: 'shop_milk' as const, stock: 0 };
  const warehouse = (stock: number): WarehouseLogistics => ({
    stock: new Map([['milk', stock]]),
    minimumStock: new Map(),
    maximumStock: new Map(),
    capacityM3: 50,
    workPoints: 10000,
  });
  const first = planTransfersDetailed(warehouse(50), [shop]).transfers;
  assert.equal(first[0]?.quantity, 50);
  for (const transfer of first) applyTransferToLinkedBuilding(shop, transfer);

  const second = planTransfersDetailed(warehouse(100), [shop]).transfers;
  assert.equal(second[0]?.quantity, 100);
  for (const transfer of second) applyTransferToLinkedBuilding(shop, transfer);
  assert.equal(shop.stock, 150);
});

test('collector and supplier phases can run independently without changing default planning', () => {
  const warehouse: WarehouseLogistics = {
    stock: new Map([['milk', 20]]),
    minimumStock: new Map(),
    maximumStock: new Map(),
    capacityM3: 50,
    workPoints: 10000,
  };
  const links = [
    { buildingId: 'dairy-farm', type: 'farm_dairy' as const, stock: 50 },
    { buildingId: 'milk-shop', type: 'shop_milk' as const, stock: 0 },
  ];

  assert.deepEqual(
    planTransfersDetailed(warehouse, links, { collectProduction: true, supplyDemand: false })
      .transfers.map(({ buildingId, direction }) => ({ buildingId, direction })),
    [{ buildingId: 'dairy-farm', direction: 'out' }],
  );
  assert.deepEqual(
    planTransfersDetailed(warehouse, links, { collectProduction: false, supplyDemand: true })
      .transfers.map(({ buildingId, direction }) => ({ buildingId, direction })),
    [{ buildingId: 'milk-shop', direction: 'in' }],
  );
  assert.deepEqual(
    planTransfersDetailed(warehouse, links).transfers,
    planTransfersDetailed(warehouse, links, { collectProduction: true, supplyDemand: true }).transfers,
  );
});

test('upgraded stock capacity is used when automatically replenishing a linked shop', () => {
  const transfers = planTransfersDetailed(
    {
      stock: new Map([['milk', 300]]),
      minimumStock: new Map(),
      maximumStock: new Map(),
      capacityM3: 50,
      workPoints: 10000,
    },
    [{
      buildingId: 'milk-shop',
      type: 'shop_milk',
      stock: 0,
      stockLevels: { stock: 2 },
    }],
  ).transfers;

  assert.deepEqual(transfers, [{
    buildingId: 'milk-shop',
    productId: 'milk',
    quantity: 300,
    direction: 'in',
  }]);
});

test('furniture factory receives wood through its generic input stock', () => {
  const factory = {
    buildingId: 'furniture-factory',
    type: 'furniture_factory' as const,
    stock: 0,
    toolStock: 0,
    woodStock: 5,
    inputStocks: { wood: 0 },
  };
  const result = planTransfersDetailed(
    {
      stock: new Map([
        ['tools', 10],
        ['wood', 10],
      ]),
      minimumStock: new Map(),
      maximumStock: new Map(),
      capacityM3: 50,
      workPoints: 10000,
    },
    [factory],
  );

  assert.deepEqual(result.transfers, [
    { buildingId: 'furniture-factory', productId: 'tools', quantity: 10, direction: 'in' },
    { buildingId: 'furniture-factory', productId: 'wood', quantity: 2, direction: 'in' },
  ]);
  assert.ok(result.attempts.some(
    (attempt) => attempt.productId === 'wood' && attempt.wanted === 2 && attempt.moved === 2,
  ));
  const woodTransfer = result.transfers.find((transfer) => transfer.productId === 'wood');
  assert.ok(woodTransfer);
  applyTransferToLinkedBuilding(factory, woodTransfer);
  assert.equal(factory.inputStocks.wood, 2);
  assert.equal(factory.woodStock, 5);
});

test('plans negative warehouse stock deltas as updates, never inserts', () => {
  const writes = planWarehouseStockWrites(
    [
      { warehouseId: 'warehouse-a', productId: 'milk', quantity: -21 },
      { warehouseId: 'warehouse-a', productId: 'potato', quantity: 5 },
    ],
    new Map([['warehouse-a', new Set(['milk'])]]),
  );
  assert.deepEqual(writes, {
    updates: [{ warehouseId: 'warehouse-a', productId: 'milk', quantity: -21 }],
    inserts: [{ warehouseId: 'warehouse-a', productId: 'potato', quantity: 5 }],
  });
  assert.throws(
    () =>
      planWarehouseStockWrites(
        [{ warehouseId: 'warehouse-a', productId: 'milk', quantity: -21 }],
        new Map([['warehouse-a', new Set<string>()]]),
      ),
    /sem uma linha de estoque existente/,
  );
});
