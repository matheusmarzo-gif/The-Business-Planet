import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getNextHiringNoon,
  getTutorialInitialDesiredWorkers,
  getTutorialShopTypeForProduct,
  getTutorialStepState,
  type NewPlayerTutorialProgress,
} from './NewPlayerTutorial.js';
import type { ResidenceType } from '../types/residence.js';

function makeTutorialProgress(
  overrides: Partial<NewPlayerTutorialProgress> = {},
): NewPlayerTutorialProgress {
  return {
    activeCategory: null,
    placementType: null,
    selectedBuildingType: null,
    selectedBuildingStatus: null,
    selectedBuildingId: null,
    selectedBuildingIsOwned: false,
    selectedBuildingOutputProductId: null,
    tutorialOutputProductDraft: null,
    selectedBuildingDesiredWorkers: 0,
    selectedBuildingEmployed: 0,
    isBuildingPanelOpen: false,
    isConstructionDrawerOpen: false,
    isWarehouseOpen: false,
    isInfluenceVisible: false,
    isLinkingWarehouse: false,
    isPlacingRoads: false,
    hasRoadNextToAssembly: false,
    ownedBuildingCounts: {},
    ownedCompletedBuildingCounts: {},
    tutorialChacaraId: null,
    tutorialChacaraProductId: null,
    tutorialShopType: 'shop_rice',
    tutorialShopId: null,
    tutorialShopRequiredWorkPoints: 1_000,
    tutorialFirstCasaRuralId: null,
    tutorialSecondCasaRuralId: null,
    hasLinkedTutorialChacara: false,
    hasLinkedTutorialShop: false,
    isCitySelected: false,
    areCityZonesVisible: false,
    worldTime: null,
    deferredWorkforceExplanationAt: null,
    tutorialPlacementFocusRect: null,
    ...overrides,
  };
}

test('schedules the next hiring noon in the same game day when before noon', () => {
  assert.equal(
    getNextHiringNoon('2026-01-02T10:00:00.000Z'),
    '2026-01-02T12:00:00.000Z',
  );
});

test('schedules the following day when the hiring noon has passed', () => {
  assert.equal(
    getNextHiringNoon('2026-01-02T12:00:01.000Z'),
    '2026-01-03T12:00:00.000Z',
  );
});

test('does not schedule a hiring time for invalid world clock values', () => {
  assert.equal(getNextHiringNoon(null), null);
  assert.equal(getNextHiringNoon('not-a-date'), null);
});

test('matches the compatible shop type to the chosen farm product', () => {
  assert.equal(getTutorialShopTypeForProduct('fish'), 'shop_fish');
  assert.equal(getTutorialShopTypeForProduct('red_meat'), 'shop_butcher');
  assert.equal(getTutorialShopTypeForProduct(null), null);
});

test('sets 40 desired workers only for the five initial tutorial constructions', () => {
  assert.equal(getTutorialInitialDesiredWorkers('chacara-first', 'chacara', 0, 'shop_rice'), 40);
  assert.equal(
    getTutorialInitialDesiredWorkers('chacara-second-place', 'chacara', 1, 'shop_rice'),
    40,
  );
  assert.equal(
    getTutorialInitialDesiredWorkers('casa-rural-first', 'casa_rural', 0, 'shop_rice'),
    40,
  );
  assert.equal(
    getTutorialInitialDesiredWorkers(
      'casa-rural-second-place',
      'casa_rural',
      1,
      'shop_rice',
    ),
    40,
  );
  assert.equal(getTutorialInitialDesiredWorkers('shop-place', 'shop_rice', 0, 'shop_rice'), 40);
  assert.equal(
    getTutorialInitialDesiredWorkers('shop-place', 'shop_fish', 0, 'shop_rice'),
    null,
  );
  assert.equal(
    getTutorialInitialDesiredWorkers('chacara-first', 'chacara', 1, 'shop_rice'),
    null,
  );
  assert.equal(getTutorialInitialDesiredWorkers('warehouse-place', 'warehouse', 0, 'shop_rice'), null);
});

test('requires a different Chácara product to be saved before advancing', () => {
  const selectedChacara = {
    isBuildingPanelOpen: true,
    selectedBuildingType: 'chacara' as ResidenceType,
    selectedBuildingId: 'chacara-1',
    selectedBuildingIsOwned: true,
    selectedBuildingStatus: 'completed' as const,
    selectedBuildingOutputProductId: 'rice',
    tutorialChacaraId: 'chacara-1',
    tutorialChacaraProductId: 'rice',
    ownedBuildingCounts: { chacara: 2 },
    ownedCompletedBuildingCounts: { chacara: 2 },
  };
  const productNotChanged = getTutorialStepState(
    13,
    makeTutorialProgress(selectedChacara),
  );
  assert.equal(productNotChanged.id, 'chacara-production-change');
  assert.equal(productNotChanged.isComplete, false);

  const unsavedProduct = getTutorialStepState(
    13,
    makeTutorialProgress({
      ...selectedChacara,
      tutorialOutputProductDraft: {
        buildingId: 'chacara-1',
        productId: 'fish',
      },
    }),
  );
  assert.equal(unsavedProduct.id, 'chacara-production-save');
  assert.equal(unsavedProduct.isComplete, false);

  const savedProduct = getTutorialStepState(
    13,
    makeTutorialProgress({
      ...selectedChacara,
      selectedBuildingOutputProductId: 'fish',
      tutorialChacaraProductId: 'fish',
      tutorialOutputProductDraft: {
        buildingId: 'chacara-1',
        productId: 'fish',
      },
    }),
  );
  assert.equal(savedProduct.isComplete, true);
  assert.equal(savedProduct.autoAdvance, true);
});
