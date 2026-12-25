import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SHOP_PRICE,
  applySameOwnerPurchaseBenefit,
  calculateShopCompetition,
  calculateShopCompetitionRows,
  getAvailabilityOptimizedShopPrice,
  getCityProductKey,
  getDynamicShopPrice,
  getInitialShopPrice,
  getPurchaseBenefitCalculation,
  estimateShopAvailabilityPrice,
  estimateShopDynamicPrice,
  planShopSalesDetailed,
} from './commerce.js';
import {
  CONSUMPTION_PRODUCT_IDS,
  GOODS_BASKET_PRODUCT_IDS,
  NOBLE_BASKET_PRODUCT_IDS,
} from './commerceDemand.js';

test('prefers the nearby market average when initializing a shop price', () => {
  assert.equal(getInitialShopPrice(27.456, 13), 27.46);
});

test('uses the city average when the nearby market has no matching shop', () => {
  assert.equal(getInitialShopPrice(null, 13.456), 13.46);
});

test('uses the city average when the nearby average is invalid', () => {
  assert.equal(getInitialShopPrice(0, 13.456), 13.46);
});

test('uses the default when no completed similar shop exists', () => {
  assert.equal(getInitialShopPrice(null, null), DEFAULT_SHOP_PRICE);
});

test('maximizes the quadratic profit estimate inside the sampled price interval', () => {
  const price = getDynamicShopPrice(15, 5, (candidate) => 50 - 2 * candidate);

  assert.equal(price, 15);
});

test('keeps the current price when all sampled potential sales are zero', () => {
  const price = getDynamicShopPrice(25, 5, () => 0);

  assert.equal(price, 25);
});

test('minimizes the quadratic availability variance estimate inside the sampled interval', () => {
  const price = getAvailabilityOptimizedShopPrice(15, (candidate) => (candidate - 13) ** 2);

  assert.equal(price, 13);
});

test('keeps the current price for a flat availability estimate and rejects invalid variances', () => {
  assert.equal(getAvailabilityOptimizedShopPrice(15, () => 4), 15);
  assert.throws(
    () => getAvailabilityOptimizedShopPrice(15, () => -1),
    /variância de disponibilidade.*inválida/i,
  );
});

test('keeps the current price when availability has no residences to evaluate', () => {
  const price = estimateShopAvailabilityPrice(
    'shop',
    [{
      id: 'shop',
      cityId: 'city',
      productId: 'rice',
      type: 'shop_rice',
      x: 0,
      y: 0,
      price: 25,
      stock: 10,
      capacity: 10,
    }],
    [],
    new Map([['rice', 1]]),
    new Map(),
  );

  assert.equal(price, 25);
});

test('keeps the current price when competition has no consumers', () => {
  const price = estimateShopDynamicPrice(
    'shop',
    5,
    [{
      id: 'shop',
      cityId: 'city',
      productId: 'rice',
      type: 'shop_rice',
      x: 0,
      y: 0,
      price: 25,
      stock: 10,
      capacity: 10,
    }],
    [],
    new Map([['rice', 1]]),
    new Map(),
  );

  assert.equal(price, 25);
});

test('applies a ten percent associated-benefit bonus for the same owner', () => {
  const calculation = getPurchaseBenefitCalculation(100, 1, 0.05, 10, 0);
  const adjusted = applySameOwnerPurchaseBenefit(calculation, true);

  assert.ok(calculation.associatedBenefit > 0);
  assert.ok(Math.abs(adjusted.associatedBenefit - calculation.associatedBenefit * 1.1) < 1e-8);
  assert.ok(Math.abs(
    adjusted.logAssociatedBenefit - calculation.logAssociatedBenefit - Math.log(1.1),
  ) < 1e-12);
  assert.deepEqual(applySameOwnerPurchaseBenefit(calculation, false), calculation);
});

test('uses the cumulative basket order and updated benefit constants', () => {
  const income = 100;
  const price = 1;
  const need = 0.05;
  const referenceBasketCost = 10;
  const costs = {
    intermediateBasketCost: 2,
    advancedBasketCost: 8,
    goodsBasketCost: 4,
    nobleBasketCost: 32,
    goodsIntermediateBasketCost: 16,
    goodsAdvancedBasketCost: 64,
    goodsNobleBasketCost: 128,
  };
  const scenarios = [
    {
      basketType: 'basic' as const,
      total: 10,
      wExponent: 4,
      idealBase: (income - 1 / 8) / 10,
      idealExponent: 4,
      associatedExponent: 4,
    },
    {
      basketType: 'intermediate' as const,
      total: 12,
      wExponent: 3,
      idealBase: (income - 1 / 6) / 12 - 1 / 180,
      idealExponent: 3,
      associatedExponent: 4,
    },
    {
      basketType: 'goods' as const,
      total: 16,
      wExponent: 3,
      idealBase: income / 16 - 1 / (6 * 16) + 1 / 17,
      idealExponent: 3,
      associatedExponent: 6,
    },
    {
      basketType: 'advanced' as const,
      total: 24,
      wExponent: 2,
      idealBase: (income - 1 / 6) / 24 + 1 / 17,
      idealExponent: 2,
      associatedExponent: 4,
    },
    {
      basketType: 'goodsIntermediate' as const,
      total: 40,
      wExponent: 2,
      idealBase: income / 40 - 1 / (6 * 40) + 1 / 20,
      idealExponent: 2,
      associatedExponent: 8,
    },
    {
      basketType: 'noble' as const,
      total: 72,
      wExponent: 2,
      idealBase: (income - 3) / 72,
      idealExponent: 2,
      associatedExponent: 4,
    },
    {
      basketType: 'goodsAdvanced' as const,
      total: 136,
      wExponent: 2,
      idealBase: income / 136 - 1 / (6 * 136) + 1 / 100,
      idealExponent: 2,
      associatedExponent: 5,
    },
    {
      basketType: 'goodsNoble' as const,
      total: 264,
      wExponent: 2,
      idealBase: income / 264 - 1 / (6 * 264) - 1 / 9,
      idealExponent: 2,
      associatedExponent: 3,
    },
  ];

  for (const scenario of scenarios) {
    const calculation = getPurchaseBenefitCalculation(
      income,
      price,
      need,
      referenceBasketCost,
      0,
      { basketType: scenario.basketType, ...costs },
    );
    assert.ok(
      Math.abs(calculation.w - (1 - (price * need) / scenario.total) ** scenario.wExponent) <
        1e-12,
      scenario.basketType,
    );
    assert.ok(
      Math.abs(
        calculation.idealBenefit -
          Math.abs(scenario.idealBase) ** scenario.idealExponent,
      ) < 1e-12,
      scenario.basketType,
    );
    assert.ok(
      Math.abs(
        calculation.associatedBenefit -
          (calculation.errorBenefit / calculation.idealBenefit) **
            scenario.associatedExponent,
      ) < 1e-8,
      scenario.basketType,
    );
  }
});

test('orders the noble basket before the basic goods basket in consumption lists', () => {
  assert.ok(
    CONSUMPTION_PRODUCT_IDS.indexOf(NOBLE_BASKET_PRODUCT_IDS[0]) <
      CONSUMPTION_PRODUCT_IDS.indexOf(GOODS_BASKET_PRODUCT_IDS[0]),
  );
});

test('caps food sales at the configured per-person restriction without lowering base demand', () => {
  const demand = new Map(CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 1]));
  const home = {
    id: 'home',
    cityId: 'city',
    type: 'house_poor1' as const,
    x: 10,
    y: 10,
    consumers: 10,
    averageIncome: 100,
    wellbeing: 80,
  };
  const shop = {
    id: 'shop',
    cityId: 'city',
    productId: 'rice',
    type: 'shop_rice' as const,
    x: 10,
    y: 10,
    price: 1,
    stock: 100,
    capacity: 100,
  };
  const plan = planShopSalesDetailed(
    [home],
    [shop],
    demand,
    new Map(
      CONSUMPTION_PRODUCT_IDS.map((productId) => [
        getCityProductKey('city', productId),
        1,
      ]),
    ),
    () => 0,
    [],
    {
      maximumConsumptionPerPersonByCity: new Map([
        ['city', new Map([['rice', 1.2]])],
      ]),
    },
  );

  assert.equal(
    plan.desiredConsumption.find((entry) => entry.productId === 'rice')?.quantity,
    12,
  );
  assert.ok(
    plan.purchases
      .filter((purchase) => purchase.productId === 'rice')
      .reduce((total, purchase) => total + purchase.quantity, 0) <= 12,
  );
  assert.throws(
    () => planShopSalesDetailed(
      [home],
      [shop],
      demand,
      new Map(),
      () => 0,
      [],
      { maximumConsumptionPerPersonByCity: new Map([['city', new Map([['rice', 0.9]])]]) },
    ),
    /abaixo da demanda básica/,
  );
});

test('calculates weighted benefits and uncapped potential demand from fractional shop shares', () => {
  const shops = [
    {
      id: 'shop-a',
      cityId: 'city-a',
      productId: 'rice',
      type: 'shop_rice' as const,
      buildingNumber: 1,
      ownerName: 'Jogador Um',
      x: 10,
      y: 10,
      price: 1,
      stock: 1,
      capacity: 5,
    },
    {
      id: 'shop-b',
      cityId: 'city-a',
      productId: 'rice',
      type: 'shop_rice' as const,
      buildingNumber: 2,
      ownerName: 'Jogador Dois',
      x: 14,
      y: 10,
      price: 1,
      stock: 4,
      capacity: 3,
    },
    {
      id: 'shop-other-city',
      cityId: 'city-b',
      productId: 'rice',
      type: 'shop_rice' as const,
      buildingNumber: 1,
      ownerName: 'Outro Jogador',
      x: 11,
      y: 10,
      price: 1,
      stock: 5,
      capacity: 5,
    },
  ];
  const residences = [{
    id: 'home-a',
    cityId: 'city-a',
    type: 'house_poor1' as const,
    x: 12,
    y: 12,
    consumers: 1_000,
    averageIncome: 50,
  }, {
    id: 'home-b',
    cityId: 'city-a',
    type: 'house_poor1' as const,
    x: 12,
    y: 12,
    consumers: 9_000,
    averageIncome: 100,
  }, {
    id: 'home-c',
    cityId: 'city-a',
    type: 'house_poor1' as const,
    x: 12,
    y: 12,
    consumers: 0,
    averageIncome: 150,
  }];
  const demand = new Map(CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 0.03]));
  const prices = new Map(
    CONSUMPTION_PRODUCT_IDS.map((productId) => [getCityProductKey('city-a', productId), 1]),
  );

  const competition = calculateShopCompetition(
    'shop-a',
    shops,
    residences,
    demand,
    prices,
  );
  const allShopRows = calculateShopCompetitionRows(
    new Set(competition.shops.map((shop) => shop.id)),
    shops,
    residences,
    demand,
    prices,
  );
  const residenceA = calculateShopCompetition(
    'shop-a',
    [shops[0]!],
    [residences[0]!],
    demand,
    prices,
  ).shops[0]!;
  const residenceB = calculateShopCompetition(
    'shop-a',
    [shops[0]!],
    [residences[1]!],
    demand,
    prices,
  ).shops[0]!;
  const residenceC = calculateShopCompetition(
    'shop-a',
    [shops[0]!],
    [{ ...residences[2]!, consumers: 1 }],
    demand,
    prices,
  ).shops[0]!;

  assert.equal(competition.shops.length, 2);
  assert.equal(competition.shops[0]?.ownerName, 'Jogador Um');
  assert.equal(competition.shops[1]?.ownerName, 'Jogador Dois');
  assert.equal(competition.shops[0]?.offer, 1);
  assert.equal(competition.shops[1]?.offer, 3);
  assert.deepEqual([...allShopRows.values()], competition.shops);
  assert.ok((competition.shops[0]?.potentialDemand ?? 0) > 1);
  assert.ok((competition.shops[0]?.potentialDemand ?? 0) % 1 !== 0);
  assert.ok(
    Math.abs(
      (competition.shops[0]?.averageAssociatedBenefit ?? 0) -
        (residenceA.averageAssociatedBenefit + residenceB.averageAssociatedBenefit * 9) / 10,
    ) < 1e-12,
  );
  const averageBenefit = competition.shops[0]?.averageAssociatedBenefit ?? 0;
  assert.ok(
    Math.abs(
      (competition.shops[0]?.associatedBenefitVariance ?? 0) -
        [residenceA, residenceB, residenceC].reduce(
          (total, residence) =>
            total + (residence.averageAssociatedBenefit - averageBenefit) ** 2,
          0,
        ),
    ) < 1e-12,
  );
  assert.ok(
    Math.abs(
      (competition.shops[0]?.associatedBenefitVarianceAroundCenter ?? 0) -
        [residenceA, residenceB, residenceC].reduce(
          (total, residence) => total + (residence.averageAssociatedBenefit - 1) ** 2,
          0,
        ),
    ) < 1e-12,
  );
  assert.ok(
    Math.abs(
      (competition.shops[0]?.potentialDemand ?? 0) -
        (residenceA.potentialDemand + residenceB.potentialDemand) / 4,
    ) < 1e-10,
  );
  assert.ok(
    Math.abs(
      (competition.shops[1]?.potentialDemand ?? 0) -
        (residenceA.potentialDemand + residenceB.potentialDemand) * 3 / 4,
    ) < 1e-10,
  );
});

test('orders competing shops by distance and keeps the selected shop first', () => {
  const shops = [
    {
      id: 'farther',
      cityId: 'city-a',
      productId: 'rice',
      type: 'shop_rice' as const,
      buildingNumber: 3,
      ownerName: 'Jogador Três',
      x: 30,
      y: 10,
      price: 1,
      stock: 5,
      capacity: 5,
    },
    {
      id: 'selected',
      cityId: 'city-a',
      productId: 'rice',
      type: 'shop_rice' as const,
      buildingNumber: 1,
      ownerName: 'Jogador Um',
      x: 10,
      y: 10,
      price: 1,
      stock: 5,
      capacity: 5,
    },
    {
      id: 'nearer',
      cityId: 'city-a',
      productId: 'rice',
      type: 'shop_rice' as const,
      buildingNumber: 2,
      ownerName: 'Jogador Dois',
      x: 14,
      y: 10,
      price: 1,
      stock: 5,
      capacity: 5,
    },
  ];
  const summary = calculateShopCompetition(
    'selected',
    shops,
    [],
    new Map([['rice', 0.03]]),
    new Map(CONSUMPTION_PRODUCT_IDS.map((productId) => [
      getCityProductKey('city-a', productId),
      1,
    ])),
  );

  assert.deepEqual(summary.shops.map((shop) => shop.id), ['selected', 'nearer', 'farther']);
});
